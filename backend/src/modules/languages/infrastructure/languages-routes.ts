import { Router } from "express";
import { languagesController } from "./languages-controller";
import { requireAuth, requireAdmin } from "../../../core/middleware/auth-guard";

const router = Router();

// Public: for registration dropdown & dynamic language menus
router.get("/active", (req, res, next) =>
  languagesController.getActiveLanguages(req, res, next)
);

// Admin CRUD
router.get("/", requireAuth, requireAdmin, (req, res, next) =>
  languagesController.getAllLanguages(req, res, next)
);
router.post("/", requireAuth, requireAdmin, (req, res, next) =>
  languagesController.createLanguage(req, res, next)
);
router.patch("/reorder", requireAuth, requireAdmin, (req, res, next) =>
  languagesController.reorderLanguages(req, res, next)
);
router.put("/:id", requireAuth, requireAdmin, (req, res, next) =>
  languagesController.updateLanguage(req, res, next)
);
router.delete("/:id", requireAuth, requireAdmin, (req, res, next) =>
  languagesController.deleteLanguage(req, res, next)
);

export const languagesRoutes = router;
