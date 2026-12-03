import { Router } from "express";
import { requireAuth, requireAdmin, requireSales } from "../../core/middleware/auth-guard";
import { salesController } from "./sales-controller";

const router = Router();

// =========================================================================
// SALES PARTNER SELF-PORTAL ENDPOINTS
// =========================================================================
router.get("/me/dashboard", requireAuth, requireSales, (req, res, next) =>
  salesController.getMyDashboard(req, res, next)
);

router.get("/me/students", requireAuth, requireSales, (req, res, next) =>
  salesController.getMyStudents(req, res, next)
);

router.put("/me/bank-details", requireAuth, requireSales, (req, res, next) =>
  salesController.updateMyBankDetails(req, res, next)
);

// =========================================================================
// ADMIN SALES PARTNER MANAGEMENT, TRACKING & PAYOUT ENDPOINTS
// =========================================================================
router.get("/agents", requireAuth, requireAdmin, (req, res, next) =>
  salesController.listAgents(req, res, next)
);

router.post("/agents", requireAuth, requireAdmin, (req, res, next) =>
  salesController.createAgent(req, res, next)
);

router.put("/agents/:id", requireAuth, requireAdmin, (req, res, next) =>
  salesController.updateAgent(req, res, next)
);

router.post("/agents/:id/association", requireAuth, requireAdmin, (req, res, next) =>
  salesController.updateAssociation(req, res, next)
);

router.get("/agents/:id/students", requireAuth, requireAdmin, (req, res, next) =>
  salesController.getAgentStudents(req, res, next)
);

router.post("/agents/:id/payouts", requireAuth, requireAdmin, (req, res, next) =>
  salesController.recordPayout(req, res, next)
);

router.get("/agents/:id/payouts", requireAuth, requireAdmin, (req, res, next) =>
  salesController.listPayouts(req, res, next)
);

router.get("/payouts", requireAuth, requireAdmin, (req, res, next) =>
  salesController.listPayouts(req, res, next)
);

export const salesRoutes = router;
