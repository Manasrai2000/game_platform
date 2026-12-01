import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { activitiesRepository } from "./activities-repository";
import { activityStorageService } from "./activity-storage-service";
import { classesRepository } from "../../classes/infrastructure/classes-repository";
import { languagesRepository } from "../../languages/infrastructure/languages-repository";
import { authRepository } from "../../auth/infrastructure/auth-repository";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../../core/errors/app-error";
import { trackingService } from "../../tracking/tracking-service";
import { signActivityToken } from "./activity-token";

const uploadInputSchema = z.object({
  classId: z.coerce.number().positive("Valid class is required"),
  title: z.string().min(1, "Title is required").max(255),
  description: z.string().optional(),
  totalCheckpoints: z.coerce.number().int().min(1).default(3),
  demoCheckpointsCount: z.coerce.number().int().min(0).default(1),
  languageCode: z.string().max(32).optional(),
  languageName: z.string().max(80).optional(),
  targetType: z.enum(["demo", "full", "both"]).default("both"),
});

const languageLinkSchema = z.object({
  languageCode: z.string().min(1, "Language code is required").max(32),
  languageName: z.string().min(1, "Language name is required").max(80),
  demoUrl: z.string().max(1000).optional().nullable(),
  fullUrl: z.string().max(1000).optional().nullable(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const upsertLinkActivitySchema = z.object({
  classId: z.coerce.number().positive("Valid class is required"),
  title: z.string().min(1, "Title is required").max(255),
  description: z.string().max(2000).optional().nullable(),
  totalCheckpoints: z.coerce.number().int().min(1).default(3),
  demoCheckpointsCount: z.coerce.number().int().min(0).default(1),
  isActive: z.boolean().default(true),
  languages: z.array(languageLinkSchema).min(1, "Add at least one language variant"),
});

const updateConfigSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  totalCheckpoints: z.coerce.number().int().min(1).optional(),
  demoCheckpointsCount: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const checkpointInputSchema = z.object({
  completedCheckpoint: z.number().int().min(1),
  nextCheckpoint: z.number().int().min(1),
  stateData: z.record(z.string(), z.any()).optional(),
});

const preferredLanguageSchema = z.object({
  languageCode: z.string().min(1).max(32),
});

const scormSaveStateSchema = z.object({
  lastVisitedUrl: z.string().max(1000).optional().nullable(),
  lessonLocation: z.string().max(255).optional().nullable(),
  suspendData: z.string().max(65000).optional().nullable(),
  preferredLanguage: z.string().max(32).optional(),
  score: z.number().optional(),
  completedCheckpoint: z.number().int().min(1).optional(),
  nextCheckpoint: z.number().int().min(1).optional(),
  stateData: z.record(z.string(), z.any()).optional(),
});

function normalizeLinkUrl(raw?: string | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/activities-storage/")
  ) {
    return trimmed;
  }
  throw new BadRequestError(
    `Invalid URL "${trimmed}". Link must start with https://, http://, or /activities-storage/`
  );
}

export class ActivitiesController {
  /**
   * Admin: Create or update Class Activity with multi-language Demo & Full URLs
   */
  async upsertLinkActivity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = upsertLinkActivitySchema.parse(req.body);
      const targetClass = await classesRepository.findById(validated.classId);
      if (!targetClass) {
        throw new NotFoundError("Selected class not found");
      }

      const cleanedLanguages = validated.languages.map((lang) => {
        const code = lang.languageCode
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, "");
        if (!code) {
          throw new BadRequestError("Language code must contain letters or numbers");
        }
        const demoUrl = normalizeLinkUrl(lang.demoUrl);
        const fullUrl = normalizeLinkUrl(lang.fullUrl);
        if (!demoUrl && !fullUrl) {
          throw new BadRequestError(
            `Language "${lang.languageName}" must have at least a Demo URL or Full Version URL.`
          );
        }
        return {
          languageCode: code,
          languageName: lang.languageName.trim(),
          demoUrl,
          fullUrl,
          isDefault: Boolean(lang.isDefault),
          isActive: lang.isActive ?? true,
        };
      });

      const seenCodes = new Set<string>();
      for (const l of cleanedLanguages) {
        if (seenCodes.has(l.languageCode)) {
          throw new BadRequestError(`Duplicate language code "${l.languageCode}" is not allowed.`);
        }
        seenCodes.add(l.languageCode);
      }

      const activity = await activitiesRepository.upsertClassActivity({
        classId: validated.classId,
        title: validated.title.trim(),
        description: validated.description?.trim() || null,
        totalCheckpoints: validated.totalCheckpoints,
        demoCheckpointsCount: validated.demoCheckpointsCount,
        isActive: validated.isActive,
      });

      const languages = await activitiesRepository.replaceLanguageLinks(
        activity.id,
        cleanedLanguages
      );

      res.status(200).json({
        success: true,
        message: `Activity links for ${targetClass.name} saved (${languages.length} language(s))!`,
        data: { activity, languages },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Admin: Upload and extract ZIP journey package for a class (optional fallback or per-language ZIP)
   */
  async uploadPackage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.file) {
        throw new BadRequestError("ZIP package file is required");
      }

      const validated = uploadInputSchema.parse(req.body);

      // Verify class exists
      const targetClass = await classesRepository.findById(validated.classId);
      if (!targetClass) {
        throw new NotFoundError("Selected class not found");
      }

      const langCode = validated.languageCode
        ? validated.languageCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")
        : "en";
      const langName = validated.languageName?.trim() || "English";
      const hasCustomLang = Boolean(validated.languageCode || validated.targetType !== "both");
      const subFolder = hasCustomLang ? `${langCode}_${validated.targetType}` : undefined;

      // Safe extract with Zip Slip & Zip Bomb validation
      const extracted = await activityStorageService.extractPackage(
        req.file.buffer,
        validated.classId,
        subFolder
      );

      // Upsert record in database
      const activity = await activitiesRepository.upsertClassActivity({
        classId: validated.classId,
        title: validated.title,
        description: validated.description,
        storagePath: extracted.storagePath,
        entryFile: extracted.entryFile,
        totalCheckpoints: validated.totalCheckpoints,
        demoCheckpointsCount: validated.demoCheckpointsCount,
      });

      const uploadedUrl = `/activities-storage/${extracted.storagePath}/${extracted.entryFile}`;
      await activitiesRepository.upsertSingleLanguageLink(activity.id, {
        languageCode: langCode || "en",
        languageName: langName,
        ...(validated.targetType === "demo"
          ? { demoUrl: uploadedUrl }
          : validated.targetType === "full"
          ? { fullUrl: uploadedUrl }
          : { demoUrl: uploadedUrl, fullUrl: uploadedUrl }),
      });

      res.status(201).json({
        success: true,
        message: `Journey package for ${targetClass.name} (${langName}) uploaded and extracted successfully!`,
        data: { activity },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Admin: List all uploaded packages
   */
  async listAdminActivities(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const activities = await activitiesRepository.listAllWithClasses();
      res.status(200).json({
        success: true,
        data: { activities },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Admin: Update Demo Checkpoints, Total Checkpoints, Title, or Active status
   */
  async updateActivityConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const validated = updateConfigSchema.parse(req.body);
      const updated = await activitiesRepository.updateActivityConfig(id, validated);

      res.status(200).json({
        success: true,
        message: "Activity demo/premium configuration updated successfully!",
        data: { activity: updated },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Admin: Delete package
   */
  async deleteActivity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      const activity = await activitiesRepository.deleteById(id);
      activityStorageService.deletePackage(activity.class_id);

      res.status(200).json({
        success: true,
        message: "Activity journey package deleted successfully",
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Student: Get the journey package & saved progress for the logged-in student's class
   */
  async getMyJourney(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = req.user!;
      if (!user.classGrade) {
        res.status(200).json({
          success: true,
          data: {
            hasPackage: false,
            message: "No class assigned to your profile",
          },
        });
        return;
      }

      // Find class matching student's classGrade
      const allClasses = await classesRepository.listAll();
      const matchedClass = allClasses.find(
        (c) => c.name.toLowerCase().trim() === user.classGrade!.toLowerCase().trim()
      );

      if (!matchedClass) {
        res.status(200).json({
          success: true,
          data: {
            hasPackage: false,
            message: `Class "${user.classGrade}" has no configured game package yet`,
          },
        });
        return;
      }

      // Find activity package for this class
      const activity = await activitiesRepository.findByClassId(matchedClass.id);
      if (!activity) {
        res.status(200).json({
          success: true,
          data: {
            hasPackage: false,
            className: matchedClass.name,
            message: `Learning journey for ${matchedClass.name} is being prepared by administrators`,
          },
        });
        return;
      }

      // Get or initialize student progress
      const progress = await activitiesRepository.getOrCreateStudentProgress(
        user.id,
        matchedClass.id,
        activity.id
      );

      // Get tracking / subscription validation status
      const tracking = await trackingService.getUserActivityStatus(user.id, user.classGrade);
      const hasActiveSubscription = tracking?.access.hasActiveSubscription ?? false;
      const demoCheckpoints = activity.demo_checkpoints_count ?? 1;
      const isDemoCompleted = progress.max_completed_checkpoint >= demoCheckpoints;
      const subscriptionRequired = !hasActiveSubscription && isDemoCompleted;

      // Resolve active language variants (with legacy ZIP fallback & platform languages fallback for single-link variable mode)
      const dbLangs = await activitiesRepository.listLanguageLinks(activity.id, true);
      const platformLangs = await languagesRepository.listActive();
      const legacyUrl =
        activity.storage_path && activity.entry_file
          ? `/activities-storage/${activity.storage_path}/${activity.entry_file}`
          : null;

      let rawLanguages =
        dbLangs.length > 0
          ? dbLangs.map((l) => ({
              languageCode: l.language_code,
              languageName: l.language_name,
              demoUrl: l.demo_url,
              fullUrl: l.full_url,
              isDefault: l.is_default,
            }))
          : legacyUrl
          ? [
              {
                languageCode: "en",
                languageName: "English",
                demoUrl: legacyUrl,
                fullUrl: legacyUrl,
                isDefault: true,
              },
            ]
          : [];

      // If single-link activity (client handles language via ?lang= variable), expose all Admin active languages
      if (rawLanguages.length <= 1 && platformLangs.length > 0) {
        const baseEntry = rawLanguages[0] || {
          languageCode: platformLangs[0].code,
          languageName: platformLangs[0].name,
          demoUrl: legacyUrl,
          fullUrl: legacyUrl,
          isDefault: true,
        };
        const explicitByCode = new Map(rawLanguages.map((l) => [l.languageCode, l]));
        rawLanguages = platformLangs.map((pl, idx) => {
          const explicit = explicitByCode.get(pl.code);
          return {
            languageCode: pl.code,
            languageName: pl.name,
            demoUrl: explicit?.demoUrl ?? baseEntry.demoUrl,
            fullUrl: explicit?.fullUrl ?? baseEntry.fullUrl,
            isDefault: explicit ? explicit.isDefault : idx === 0,
          };
        });
      }

      // Security: Never expose fullUrl to unsubscribed students!
      const safeLanguages = rawLanguages.map((l) => ({
        languageCode: l.languageCode,
        languageName: l.languageName,
        isDefault: l.isDefault,
        hasDemo: Boolean(l.demoUrl),
        hasFull: Boolean(l.fullUrl),
        playUrl: hasActiveSubscription ? l.fullUrl || l.demoUrl || null : l.demoUrl || null,
      }));

      const requestedLang = typeof req.query.lang === "string" ? req.query.lang.trim().toLowerCase() : null;
      const effectiveUserLang = (progress.preferred_language || user.preferredLanguage || "").trim().toLowerCase();
      const selectedLanguage =
        (requestedLang && safeLanguages.find((l) => l.languageCode === requestedLang)) ||
        (effectiveUserLang && safeLanguages.find((l) => l.languageCode === effectiveUserLang)) ||
        safeLanguages.find((l) => l.isDefault) ||
        safeLanguages[0] ||
        null;

      const activityToken = signActivityToken({
        userId: user.id,
        classId: matchedClass.id,
        activityId: activity.id,
      });

      res.status(200).json({
        success: true,
        data: {
          hasPackage: true,
          activityToken,
          class: {
            id: matchedClass.id,
            name: matchedClass.name,
          },
          activity: {
            id: activity.id,
            title: activity.title,
            description: activity.description,
            version: activity.version,
            storagePath: activity.storage_path,
            entryFile: activity.entry_file,
            totalCheckpoints: activity.total_checkpoints,
            demoCheckpoints,
            // Active playUrl reflects selected language + subscription tier (Demo link vs Full link)
            playUrl: selectedLanguage?.playUrl || null,
            selectedLanguage: selectedLanguage
              ? {
                  languageCode: selectedLanguage.languageCode,
                  languageName: selectedLanguage.languageName,
                }
              : null,
            languages: safeLanguages,
          },
          progress: {
            currentCheckpoint: progress.current_checkpoint,
            maxCompletedCheckpoint: progress.max_completed_checkpoint,
            isCompleted: progress.is_journey_completed,
            preferredLanguage:
              progress.preferred_language ||
              user.preferredLanguage ||
              selectedLanguage?.languageCode ||
              "en",
            lastVisitedUrl: progress.last_visited_url || null,
            lessonLocation: progress.lesson_location || null,
            suspendData: progress.suspend_data || null,
            journeyState: progress.journey_state ? JSON.parse(progress.journey_state) : null,
            lastPlayedAt: progress.last_played_at,
          },
          monetization: {
            hasActiveSubscription,
            subscription: tracking?.access.subscription || null,
            isDemoCompleted,
            subscriptionRequired,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Student: Persist preferred language for their class activity
   */
  async setPreferredLanguage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = req.user!;
      const parsed = preferredLanguageSchema.parse(req.body);
      const code = parsed.languageCode.trim().toLowerCase();

      const platformLangs = await languagesRepository.listActive();
      const matchedPlatformLang = platformLangs.find((l) => l.code === code);

      // Persist on user profile so default language updates across registration/profile/student panel
      await authRepository.updateProfile(user.id, { preferredLanguage: code });

      let activityLangName: string | undefined;
      if (user.classGrade) {
        const allClasses = await classesRepository.listAll();
        const matchedClass = allClasses.find(
          (c) => c.name.toLowerCase().trim() === user.classGrade!.toLowerCase().trim()
        );
        if (matchedClass) {
          const activity = await activitiesRepository.findByClassId(matchedClass.id);
          if (activity) {
            const activeLangs = await activitiesRepository.listLanguageLinks(activity.id, true);
            const existsInActivity = activeLangs.find((l) => l.language_code === code);
            // Enforce strict link validation only if admin configured multiple distinct language URLs and this isn't an active platform language
            if (activeLangs.length > 1 && !existsInActivity && !matchedPlatformLang) {
              throw new BadRequestError("Selected language is not available for this activity");
            }
            activityLangName = existsInActivity?.language_name;
            await activitiesRepository.getOrCreateStudentProgress(user.id, matchedClass.id, activity.id);
            await activitiesRepository.updatePreferredLanguage(user.id, matchedClass.id, code);
          }
        }
      }

      res.status(200).json({
        success: true,
        message: "Preferred language updated",
        data: {
          languageCode: code,
          languageName: activityLangName || matchedPlatformLang?.name || code.toUpperCase(),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Student: Advance to next checkpoint upon completing a level
   * Prevents replaying past activities (monotonically non-decreasing checkpoints)
   */
  async advanceCheckpoint(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = req.user!;
      const validated = checkpointInputSchema.parse(req.body);

      // Find student's class
      const allClasses = await classesRepository.listAll();
      const matchedClass = allClasses.find(
        (c) => c.name.toLowerCase().trim() === user.classGrade!.toLowerCase().trim()
      );

      if (!matchedClass) {
        throw new NotFoundError("Student class not found");
      }

      const activity = await activitiesRepository.findByClassId(matchedClass.id);
      if (!activity) {
        throw new NotFoundError("Class activity journey not found");
      }

      const demoLimit = activity.demo_checkpoints_count ?? 1;
      const tracking = await trackingService.getUserActivityStatus(user.id, user.classGrade);
      const hasActiveSubscription = tracking?.access.hasActiveSubscription ?? false;

      // Enforce Subscription Paywall when trying to complete Premium Stages without subscription
      if (validated.completedCheckpoint > demoLimit && !hasActiveSubscription) {
        throw new ForbiddenError("Subscription required to play premium curriculum stages!");
      }

      const updated = await activitiesRepository.advanceStudentCheckpoint(
        user.id,
        matchedClass.id,
        validated.completedCheckpoint,
        validated.nextCheckpoint,
        activity.total_checkpoints,
        validated.stateData ? JSON.stringify(validated.stateData) : undefined
      );

      const isDemoJustFinished =
        validated.completedCheckpoint >= demoLimit && !hasActiveSubscription;

      if (isDemoJustFinished) {
        await trackingService.trackEvent(user.id, matchedClass.id, "DEMO_STAGE_PASSED", {
          completedCheckpoint: validated.completedCheckpoint,
        });
      }

      res.status(200).json({
        success: true,
        message: isDemoJustFinished
          ? `Demo Stage ${validated.completedCheckpoint} completed! Subscribe to unlock remaining stages.`
          : `Level ${validated.completedCheckpoint} completed! Advancing to Level ${updated.current_checkpoint}`,
        data: {
          progress: {
            currentCheckpoint: updated.current_checkpoint,
            maxCompletedCheckpoint: updated.max_completed_checkpoint,
            isCompleted: updated.is_journey_completed,
            journeyState: updated.journey_state ? JSON.parse(updated.journey_state) : null,
          },
          demoCompleted: updated.max_completed_checkpoint >= demoLimit,
          subscriptionRequired: !hasActiveSubscription && updated.max_completed_checkpoint >= demoLimit,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * SCORM / Activity READ API:
   * Returns variables (`isSubscribed`, `lang`, `demoLimit`, `checkpoint`, `maxCompleted`)
   * plus saved resume data (`lastVisitedUrl`, `lessonLocation`, `suspendData`, `journeyState`).
   * Works with either `lms_sid` session cookie OR `Authorization: Bearer <activityToken>` / `?token=...`.
   */
  async getScormState(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = req.user!;
      if (!user.classGrade) {
        throw new NotFoundError("No class assigned to student");
      }

      const allClasses = await classesRepository.listAll();
      const matchedClass = allClasses.find(
        (c) => c.name.toLowerCase().trim() === user.classGrade!.toLowerCase().trim()
      );
      if (!matchedClass) {
        throw new NotFoundError("Student class not found");
      }

      const activity = await activitiesRepository.findByClassId(matchedClass.id);
      if (!activity) {
        throw new NotFoundError("Class activity journey not found");
      }

      const progress = await activitiesRepository.getOrCreateStudentProgress(
        user.id,
        matchedClass.id,
        activity.id
      );

      const tracking = await trackingService.getUserActivityStatus(user.id, user.classGrade);
      const hasActiveSubscription = tracking?.access.hasActiveSubscription ?? false;
      const demoLimit = activity.demo_checkpoints_count ?? 1;

      const platformLangs = await languagesRepository.listActive();
      const activityLangs = await activitiesRepository.listLanguageLinks(activity.id, true);
      const resolvedLang = (progress.preferred_language || user.preferredLanguage || "en")
        .trim()
        .toLowerCase();
      const matchedLangName =
        activityLangs.find((l) => l.language_code === resolvedLang)?.language_name ||
        platformLangs.find((l) => l.code === resolvedLang)?.name ||
        resolvedLang.toUpperCase();

      res.status(200).json({
        success: true,
        data: {
          student: {
            id: user.id,
            fullName: user.fullName,
            classGrade: user.classGrade,
            preferredLanguage: resolvedLang,
          },
          activity: {
            id: activity.id,
            title: activity.title,
            totalCheckpoints: activity.total_checkpoints,
            demoLimit,
          },
          variables: {
            isSubscribed: hasActiveSubscription,
            hasActiveSubscription,
            lang: resolvedLang,
            languageName: matchedLangName,
            demoLimit,
            checkpoint: progress.current_checkpoint,
            maxCompleted: progress.max_completed_checkpoint,
            totalCheckpoints: activity.total_checkpoints,
          },
          availableLanguages: platformLangs.map((l) => ({
            code: l.code,
            name: l.name,
          })),
          progress: {
            currentCheckpoint: progress.current_checkpoint,
            maxCompletedCheckpoint: progress.max_completed_checkpoint,
            isCompleted: progress.is_journey_completed,
            lastVisitedUrl: progress.last_visited_url || null,
            lessonLocation: progress.lesson_location || null,
            suspendData: progress.suspend_data || null,
            preferredLanguage: resolvedLang,
            journeyState: progress.journey_state ? JSON.parse(progress.journey_state) : null,
            lastPlayedAt: progress.last_played_at,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * SCORM / Activity SAVE API:
   * Saves `lastVisitedUrl`, `lessonLocation`, `suspendData`, `score`, and optional checkpoint completion.
   * Works with either `lms_sid` session cookie OR `Authorization: Bearer <activityToken>` / `?token=...`.
   */
  async saveScormState(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = req.user!;
      const validated = scormSaveStateSchema.parse(req.body);

      if (!user.classGrade) {
        throw new NotFoundError("No class assigned to student");
      }

      const allClasses = await classesRepository.listAll();
      const matchedClass = allClasses.find(
        (c) => c.name.toLowerCase().trim() === user.classGrade!.toLowerCase().trim()
      );
      if (!matchedClass) {
        throw new NotFoundError("Student class not found");
      }

      const activity = await activitiesRepository.findByClassId(matchedClass.id);
      if (!activity) {
        throw new NotFoundError("Class activity journey not found");
      }

      const demoLimit = activity.demo_checkpoints_count ?? 1;
      const tracking = await trackingService.getUserActivityStatus(user.id, user.classGrade);
      const hasActiveSubscription = tracking?.access.hasActiveSubscription ?? false;

      if (
        validated.completedCheckpoint !== undefined &&
        validated.completedCheckpoint > demoLimit &&
        !hasActiveSubscription
      ) {
        throw new ForbiddenError("Subscription required to complete premium curriculum stages!");
      }

      const currentProgress = await activitiesRepository.getOrCreateStudentProgress(
        user.id,
        matchedClass.id,
        activity.id
      );

      let mergedJourneyState: Record<string, any> = {};
      if (currentProgress.journey_state) {
        try {
          mergedJourneyState = JSON.parse(currentProgress.journey_state);
        } catch {
          mergedJourneyState = {};
        }
      }
      if (validated.stateData) {
        mergedJourneyState = { ...mergedJourneyState, ...validated.stateData };
      }
      if (validated.score !== undefined) {
        mergedJourneyState.lastScore = validated.score;
      }
      if (validated.lastVisitedUrl !== undefined) {
        mergedJourneyState.lastVisitedUrl = validated.lastVisitedUrl;
      }

      const normalizedLang = validated.preferredLanguage?.trim().toLowerCase();
      if (normalizedLang) {
        await authRepository.updateProfile(user.id, { preferredLanguage: normalizedLang });
      }

      const updated = await activitiesRepository.saveScormResumeState(
        user.id,
        matchedClass.id,
        activity.id,
        activity.total_checkpoints,
        {
          lastVisitedUrl: validated.lastVisitedUrl,
          lessonLocation: validated.lessonLocation,
          suspendData: validated.suspendData,
          preferredLanguage: normalizedLang,
          journeyState: JSON.stringify(mergedJourneyState),
          completedCheckpoint: validated.completedCheckpoint,
          nextCheckpoint: validated.nextCheckpoint,
        }
      );

      const isDemoJustFinished =
        validated.completedCheckpoint !== undefined &&
        validated.completedCheckpoint >= demoLimit &&
        !hasActiveSubscription;

      if (isDemoJustFinished) {
        await trackingService.trackEvent(user.id, matchedClass.id, "DEMO_STAGE_PASSED", {
          completedCheckpoint: validated.completedCheckpoint,
        });
      }

      res.status(200).json({
        success: true,
        message: "Activity progress saved successfully",
        data: {
          variables: {
            isSubscribed: hasActiveSubscription,
            hasActiveSubscription,
            lang: updated.preferred_language || user.preferredLanguage || "en",
            demoLimit,
            checkpoint: updated.current_checkpoint,
            maxCompleted: updated.max_completed_checkpoint,
            totalCheckpoints: activity.total_checkpoints,
          },
          progress: {
            currentCheckpoint: updated.current_checkpoint,
            maxCompletedCheckpoint: updated.max_completed_checkpoint,
            isCompleted: updated.is_journey_completed,
            lastVisitedUrl: updated.last_visited_url || null,
            lessonLocation: updated.lesson_location || null,
            suspendData: updated.suspend_data || null,
            preferredLanguage: updated.preferred_language || user.preferredLanguage || "en",
            journeyState: updated.journey_state ? JSON.parse(updated.journey_state) : null,
            lastPlayedAt: updated.last_played_at,
          },
          demoCompleted: updated.max_completed_checkpoint >= demoLimit,
          subscriptionRequired: !hasActiveSubscription && updated.max_completed_checkpoint >= demoLimit,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const activitiesController = new ActivitiesController();
