import { Router, Request, Response, NextFunction } from "express";
import multer from "multer";
import { eq } from "drizzle-orm";
import { activitiesController } from "./activities-controller";
import { requireAuth, requireAdmin } from "../../../core/middleware/auth-guard";
import { BadRequestError, UnauthorizedError } from "../../../core/errors/app-error";
import { verifyActivityToken } from "./activity-token";
import { db } from "../../../core/database/connection";
import { users } from "../../../core/database/schema/index";

async function requireAuthOrActivityToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const queryToken = typeof req.query.token === "string" ? req.query.token.trim() : null;
  const rawToken = bearerToken || queryToken;

  if (rawToken) {
    try {
      const payload = verifyActivityToken(rawToken);
      if (!payload) {
        throw new UnauthorizedError("Invalid or expired activity token");
      }

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, payload.userId))
        .limit(1);

      if (!user || !user.is_active) {
        throw new UnauthorizedError("Account is inactive or not found");
      }

      req.user = {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        mobileNumber: user.mobile_number,
        classGrade: user.class_grade,
        schoolName: user.school_name,
        city: user.city,
        state: user.state,
        preferredLanguage: user.preferred_language || "en",
        isActive: user.is_active,
        referralCode: user.referral_code,
        referredByCode: user.referred_by_code,
        rewardWalletBalance: user.reward_wallet_balance,
        sessionId: "activity_token",
        deviceId: null,
      };
      next();
      return;
    } catch (err) {
      next(err);
      return;
    }
  }

  return requireAuth(req, res, next);
}

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB max ZIP file
  },
  fileFilter: (_req, file, cb) => {
    const isZip =
      file.mimetype === "application/zip" ||
      file.mimetype === "application/x-zip-compressed" ||
      file.mimetype === "application/octet-stream" ||
      file.originalname.toLowerCase().endsWith(".zip");

    if (isZip) {
      cb(null, true);
    } else {
      cb(new BadRequestError("Only .zip archive packages are allowed"));
    }
  },
});

const router = Router();

// --- Student Journey Endpoints ---
router.get("/my-journey", requireAuth, (req, res, next) =>
  activitiesController.getMyJourney(req, res, next)
);

router.post("/my-journey/checkpoint", requireAuth, (req, res, next) =>
  activitiesController.advanceCheckpoint(req, res, next)
);

router.patch("/my-journey/language", requireAuth, (req, res, next) =>
  activitiesController.setPreferredLanguage(req, res, next)
);

// --- SCORM / External Activity Read & Save State APIs (Cookie OR Activity Token Auth) ---
router.get("/scorm/state", requireAuthOrActivityToken, (req, res, next) =>
  activitiesController.getScormState(req, res, next)
);

router.post("/scorm/state", requireAuthOrActivityToken, (req, res, next) =>
  activitiesController.saveScormState(req, res, next)
);

// --- Admin Activity Management Endpoints ---
router.get("/admin", requireAuth, requireAdmin, (req, res, next) =>
  activitiesController.listAdminActivities(req, res, next)
);

router.post("/admin/links", requireAuth, requireAdmin, (req, res, next) =>
  activitiesController.upsertLinkActivity(req, res, next)
);

router.post(
  "/upload",
  requireAuth,
  requireAdmin,
  upload.single("file"),
  (req, res, next) => activitiesController.uploadPackage(req, res, next)
);

router.patch("/admin/:id", requireAuth, requireAdmin, (req, res, next) =>
  activitiesController.updateActivityConfig(req, res, next)
);

router.delete("/:id", requireAuth, requireAdmin, (req, res, next) =>
  activitiesController.deleteActivity(req, res, next)
);

export const activitiesRoutes = router;
