import { eq, and, desc, asc, inArray } from "drizzle-orm";
import { db } from "../../../core/database/connection";
import {
  class_activities,
  student_journey_progress,
  activity_language_links,
  classes,
  ClassActivityModel,
  StudentJourneyProgressModel,
  ActivityLanguageLinkModel,
} from "../../../core/database/schema/index";
import { NotFoundError } from "../../../core/errors/app-error";

export interface ActivityLanguageInput {
  languageCode: string;
  languageName: string;
  demoUrl?: string | null;
  fullUrl?: string | null;
  isDefault?: boolean;
  isActive?: boolean;
}

export class ActivitiesRepository {
  async findByClassId(classId: number): Promise<ClassActivityModel | null> {
    const [found] = await db
      .select()
      .from(class_activities)
      .where(and(eq(class_activities.class_id, classId), eq(class_activities.is_active, true)))
      .limit(1);
    return found || null;
  }

  async findAnyByClassId(classId: number): Promise<ClassActivityModel | null> {
    const [found] = await db
      .select()
      .from(class_activities)
      .where(eq(class_activities.class_id, classId))
      .limit(1);
    return found || null;
  }

  async findById(id: number): Promise<ClassActivityModel | null> {
    const [found] = await db
      .select()
      .from(class_activities)
      .where(eq(class_activities.id, id))
      .limit(1);
    return found || null;
  }

  async listLanguageLinks(
    activityId: number,
    activeOnly = false
  ): Promise<ActivityLanguageLinkModel[]> {
    const whereClause = activeOnly
      ? and(
          eq(activity_language_links.activity_id, activityId),
          eq(activity_language_links.is_active, true)
        )
      : eq(activity_language_links.activity_id, activityId);

    return db
      .select()
      .from(activity_language_links)
      .where(whereClause)
      .orderBy(desc(activity_language_links.is_default), asc(activity_language_links.id));
  }

  async replaceLanguageLinks(
    activityId: number,
    languages: ActivityLanguageInput[]
  ): Promise<ActivityLanguageLinkModel[]> {
    const normalized = languages.map((l) => ({
      language_code: l.languageCode
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "")
        .slice(0, 32),
      language_name: l.languageName.trim().slice(0, 80),
      demo_url: l.demoUrl?.trim() || null,
      full_url: l.fullUrl?.trim() || null,
      is_default: Boolean(l.isDefault),
      is_active: l.isActive ?? true,
    }));

    // Ensure exactly one default among active languages
    const hasDefault = normalized.some((l) => l.is_default && l.is_active);
    if (!hasDefault) {
      const firstActive = normalized.find((l) => l.is_active) || normalized[0];
      if (firstActive) firstActive.is_default = true;
    } else {
      let seenDefault = false;
      for (const l of normalized) {
        if (l.is_default && l.is_active && !seenDefault) {
          seenDefault = true;
        } else {
          l.is_default = false;
        }
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(activity_language_links)
        .where(eq(activity_language_links.activity_id, activityId));

      if (normalized.length > 0) {
        await tx.insert(activity_language_links).values(
          normalized.map((l) => ({
            activity_id: activityId,
            ...l,
          }))
        );
      }
    });

    return this.listLanguageLinks(activityId);
  }

  async upsertSingleLanguageLink(
    activityId: number,
    input: {
      languageCode: string;
      languageName: string;
      demoUrl?: string | null;
      fullUrl?: string | null;
      isDefault?: boolean;
    }
  ): Promise<ActivityLanguageLinkModel[]> {
    const code = input.languageCode
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 32);

    const existingList = await this.listLanguageLinks(activityId);
    const existing = existingList.find((l) => l.language_code === code);

    if (existing) {
      await db
        .update(activity_language_links)
        .set({
          language_name: input.languageName.trim(),
          ...(input.demoUrl !== undefined ? { demo_url: input.demoUrl } : {}),
          ...(input.fullUrl !== undefined ? { full_url: input.fullUrl } : {}),
          ...(input.isDefault !== undefined ? { is_default: input.isDefault } : {}),
          is_active: true,
        })
        .where(eq(activity_language_links.id, existing.id));
    } else {
      await db.insert(activity_language_links).values({
        activity_id: activityId,
        language_code: code,
        language_name: input.languageName.trim(),
        demo_url: input.demoUrl || null,
        full_url: input.fullUrl || null,
        is_default: input.isDefault ?? existingList.length === 0,
        is_active: true,
      });
    }

    return this.listLanguageLinks(activityId);
  }

  async upsertClassActivity(data: {
    classId: number;
    title: string;
    description?: string | null;
    storagePath?: string | null;
    entryFile?: string | null;
    totalCheckpoints: number;
    demoCheckpointsCount?: number;
    isActive?: boolean;
  }): Promise<ClassActivityModel> {
    const existing = await this.findAnyByClassId(data.classId);
    const demoCount = Math.min(
      Math.max(0, data.demoCheckpointsCount ?? 1),
      data.totalCheckpoints
    );

    if (existing) {
      await db
        .update(class_activities)
        .set({
          title: data.title,
          ...(data.description !== undefined ? { description: data.description } : {}),
          version: existing.version + 1,
          ...(data.storagePath !== undefined ? { storage_path: data.storagePath } : {}),
          ...(data.entryFile !== undefined ? { entry_file: data.entryFile } : {}),
          total_checkpoints: data.totalCheckpoints,
          demo_checkpoints_count: demoCount,
          is_active: data.isActive ?? true,
        })
        .where(eq(class_activities.id, existing.id));

      const updated = await this.findById(existing.id);
      return updated!;
    }

    const [result] = await db.insert(class_activities).values({
      class_id: data.classId,
      title: data.title,
      description: data.description || null,
      version: 1,
      storage_path: data.storagePath ?? null,
      entry_file: data.entryFile ?? "index.html",
      total_checkpoints: data.totalCheckpoints,
      demo_checkpoints_count: demoCount,
      is_active: data.isActive ?? true,
    });

    const created = await this.findById(Number(result.insertId));
    return created!;
  }

  async updateActivityConfig(
    id: number,
    data: {
      title?: string;
      totalCheckpoints?: number;
      demoCheckpointsCount?: number;
      isActive?: boolean;
    }
  ): Promise<ClassActivityModel> {
    const existing = await this.findById(id);
    if (!existing) throw new NotFoundError("Activity package not found");

    const nextTotal = data.totalCheckpoints ?? existing.total_checkpoints;
    const rawDemo = data.demoCheckpointsCount ?? existing.demo_checkpoints_count;
    const nextDemo = Math.min(Math.max(0, rawDemo), nextTotal);

    await db
      .update(class_activities)
      .set({
        ...(data.title !== undefined ? { title: data.title } : {}),
        total_checkpoints: nextTotal,
        demo_checkpoints_count: nextDemo,
        ...(data.isActive !== undefined ? { is_active: data.isActive } : {}),
      })
      .where(eq(class_activities.id, id));

    const updated = await this.findById(id);
    return updated!;
  }

  async listAllWithClasses() {
    const rows = await db
      .select({
        id: class_activities.id,
        classId: class_activities.class_id,
        className: classes.name,
        title: class_activities.title,
        description: class_activities.description,
        version: class_activities.version,
        storagePath: class_activities.storage_path,
        entryFile: class_activities.entry_file,
        totalCheckpoints: class_activities.total_checkpoints,
        demoCheckpointsCount: class_activities.demo_checkpoints_count,
        isActive: class_activities.is_active,
        createdAt: class_activities.created_at,
        updatedAt: class_activities.updated_at,
      })
      .from(class_activities)
      .innerJoin(classes, eq(class_activities.class_id, classes.id))
      .orderBy(desc(class_activities.created_at));

    const activityIds = rows.map((r) => r.id);
    const langMap = new Map<number, ActivityLanguageLinkModel[]>();

    if (activityIds.length > 0) {
      const allLangs = await db
        .select()
        .from(activity_language_links)
        .where(inArray(activity_language_links.activity_id, activityIds))
        .orderBy(desc(activity_language_links.is_default), asc(activity_language_links.id));

      for (const lang of allLangs) {
        const arr = langMap.get(lang.activity_id) || [];
        arr.push(lang);
        langMap.set(lang.activity_id, arr);
      }
    }

    return rows.map((r) => {
      const dbLangs = langMap.get(r.id) || [];
      const legacyUrl =
        r.storagePath && r.entryFile ? `/activities-storage/${r.storagePath}/${r.entryFile}` : null;

      const languages =
        dbLangs.length > 0
          ? dbLangs.map((l) => ({
              id: l.id,
              languageCode: l.language_code,
              languageName: l.language_name,
              demoUrl: l.demo_url,
              fullUrl: l.full_url,
              isDefault: l.is_default,
              isActive: l.is_active,
            }))
          : legacyUrl
          ? [
              {
                id: 0,
                languageCode: "en",
                languageName: "English",
                demoUrl: legacyUrl,
                fullUrl: legacyUrl,
                isDefault: true,
                isActive: true,
              },
            ]
          : [];

      return {
        ...r,
        languages,
      };
    });
  }

  async updatePreferredLanguage(
    userId: number,
    classId: number,
    languageCode: string
  ): Promise<void> {
    await db
      .update(student_journey_progress)
      .set({ preferred_language: languageCode })
      .where(
        and(
          eq(student_journey_progress.user_id, userId),
          eq(student_journey_progress.class_id, classId)
        )
      );
  }

  /**
   * Saves SCORM / Storyline resume state (`lastVisitedUrl`, `lessonLocation`, `suspendData`)
   * and optionally advances checkpoint progress in one atomic update.
   */
  async saveScormResumeState(
    userId: number,
    classId: number,
    activityId: number,
    totalCheckpoints: number,
    input: {
      lastVisitedUrl?: string | null;
      lessonLocation?: string | null;
      suspendData?: string | null;
      preferredLanguage?: string;
      journeyState?: string;
      completedCheckpoint?: number;
      nextCheckpoint?: number;
    }
  ): Promise<StudentJourneyProgressModel> {
    const current = await this.getOrCreateStudentProgress(userId, classId, activityId);

    const updateSet: Record<string, any> = {
      last_played_at: new Date(),
    };

    if (input.lastVisitedUrl !== undefined) {
      updateSet.last_visited_url = input.lastVisitedUrl;
    }
    if (input.lessonLocation !== undefined) {
      updateSet.lesson_location = input.lessonLocation;
    }
    if (input.suspendData !== undefined) {
      updateSet.suspend_data = input.suspendData;
    }
    if (input.preferredLanguage !== undefined) {
      updateSet.preferred_language = input.preferredLanguage;
    }
    if (input.journeyState !== undefined) {
      updateSet.journey_state = input.journeyState;
    }

    if (input.completedCheckpoint !== undefined && input.completedCheckpoint >= 1) {
      const nextCp = input.nextCheckpoint ?? input.completedCheckpoint + 1;
      const newMaxCompleted = Math.max(
        current.max_completed_checkpoint,
        input.completedCheckpoint
      );
      const newCurrentCheckpoint = Math.max(current.current_checkpoint, nextCp);
      updateSet.max_completed_checkpoint = newMaxCompleted;
      updateSet.current_checkpoint = newCurrentCheckpoint;
      updateSet.is_journey_completed = newMaxCompleted >= totalCheckpoints;
    }

    await db
      .update(student_journey_progress)
      .set(updateSet)
      .where(eq(student_journey_progress.id, current.id));

    const [updated] = await db
      .select()
      .from(student_journey_progress)
      .where(eq(student_journey_progress.id, current.id))
      .limit(1);

    return updated;
  }

  async deleteById(id: number): Promise<ClassActivityModel> {
    const existing = await this.findById(id);
    if (!existing) throw new NotFoundError("Activity package not found");
    await db.delete(class_activities).where(eq(class_activities.id, id));
    return existing;
  }

  /**
   * Retrieves or initializes the single journey progress for a student
   */
  async getOrCreateStudentProgress(
    userId: number,
    classId: number,
    activityId: number
  ): Promise<StudentJourneyProgressModel> {
    const [existing] = await db
      .select()
      .from(student_journey_progress)
      .where(
        and(
          eq(student_journey_progress.user_id, userId),
          eq(student_journey_progress.class_id, classId)
        )
      )
      .limit(1);

    if (existing) {
      return existing;
    }

    const [insertResult] = await db.insert(student_journey_progress).values({
      user_id: userId,
      class_id: classId,
      activity_id: activityId,
      current_checkpoint: 1,
      max_completed_checkpoint: 0,
      journey_state: JSON.stringify({ currentLevel: 1, completedLevels: [] }),
      is_journey_completed: false,
    });

    const [created] = await db
      .select()
      .from(student_journey_progress)
      .where(eq(student_journey_progress.id, Number(insertResult.insertId)))
      .limit(1);

    return created;
  }

  /**
   * Advances student to next checkpoint. Prevents going backward (no replaying past levels).
   */
  async advanceStudentCheckpoint(
    userId: number,
    classId: number,
    completedCheckpoint: number,
    nextCheckpoint: number,
    totalCheckpoints: number,
    stateData?: string
  ): Promise<StudentJourneyProgressModel> {
    const [current] = await db
      .select()
      .from(student_journey_progress)
      .where(
        and(
          eq(student_journey_progress.user_id, userId),
          eq(student_journey_progress.class_id, classId)
        )
      )
      .limit(1);

    if (!current) {
      throw new NotFoundError("Student progress record not found");
    }

    // Client rule: Past activities cannot be replayed. Current checkpoint advances monotonically.
    const newMaxCompleted = Math.max(current.max_completed_checkpoint, completedCheckpoint);
    const newCurrentCheckpoint = Math.max(current.current_checkpoint, nextCheckpoint);
    const isCompleted = newMaxCompleted >= totalCheckpoints;

    await db
      .update(student_journey_progress)
      .set({
        max_completed_checkpoint: newMaxCompleted,
        current_checkpoint: newCurrentCheckpoint,
        journey_state: stateData || current.journey_state,
        is_journey_completed: isCompleted,
        last_played_at: new Date(),
      })
      .where(eq(student_journey_progress.id, current.id));

    const [updated] = await db
      .select()
      .from(student_journey_progress)
      .where(eq(student_journey_progress.id, current.id))
      .limit(1);

    return updated;
  }
}

export const activitiesRepository = new ActivitiesRepository();
