import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { salesService } from "./sales-service";

const bankFieldsSchema = {
  bankAccountHolder: z.string().max(150).nullable().optional(),
  bankName: z.string().max(150).nullable().optional(),
  bankAccountNumber: z.string().max(64).nullable().optional(),
  bankIfscCode: z.string().max(20).nullable().optional(),
  upiId: z.string().max(100).nullable().optional(),
};

const createAgentSchema = z.object({
  fullName: z.string().min(2).max(150),
  phone: z.string().max(20).default(""),
  email: z.string().email().nullable().optional().or(z.literal("")),
  territory: z.string().max(120).nullable().optional(),
  fixedCommissionInr: z.coerce.number().int().min(0).max(50000).default(20),
  portalAccessEnabled: z.boolean().optional().default(false),
  canViewStudentDetails: z.boolean().optional().default(false),
  password: z.string().optional(),
  referCode: z.string().max(32).optional(),
  discountPercent: z.coerce.number().int().min(0).max(95).optional().default(0),
  discountFlatInr: z.coerce.number().int().min(0).max(50000).optional().default(0),
  maxUses: z.coerce.number().int().min(1).nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  ...bankFieldsSchema,
});

const updateAgentSchema = z.object({
  fullName: z.string().min(2).max(150).optional(),
  phone: z.string().max(20).optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  territory: z.string().max(120).nullable().optional(),
  fixedCommissionInr: z.coerce.number().int().min(0).max(50000).optional(),
  applyCommissionScope: z.enum(["NEW_ONLY", "INCLUDE_PENDING"]).optional(),
  portalAccessEnabled: z.boolean().optional(),
  canViewStudentDetails: z.boolean().optional(),
  password: z.string().optional(),
  discountPercent: z.coerce.number().int().min(0).max(95).optional(),
  discountFlatInr: z.coerce.number().int().min(0).max(50000).optional(),
  maxUses: z.coerce.number().int().min(1).nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  referCodeActive: z.boolean().optional(),
  ...bankFieldsSchema,
});

const associationSchema = z.object({
  status: z.enum(["ACTIVE", "PAUSED", "WITHDRAWN"]),
  reason: z.string().max(500).optional(),
  pendingCommissionAction: z.enum(["KEEP_PENDING", "CANCEL_PENDING"]).optional(),
});

const recordPayoutSchema = z.object({
  paymentMethod: z.enum(["BANK_TRANSFER", "UPI", "CASH", "OTHER"]).default("BANK_TRANSFER"),
  transactionReference: z.string().min(2, "UTR / Transaction Reference is required").max(120),
  notes: z.string().max(500).optional(),
  commissionIds: z.array(z.coerce.number().int().positive()).optional(),
});

const updateBankSchema = z.object(bankFieldsSchema);

export class SalesController {
  // --- Admin Handlers ---
  async listAgents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const search = req.query.search ? String(req.query.search) : undefined;
      const status = req.query.status ? String(req.query.status) : undefined;
      const data = await salesService.listSalesAgentsAdmin({ search, status });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createAgent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user!.id;
      const parsed = createAgentSchema.parse(req.body);
      const data = await salesService.createSalesAgent(adminId, {
        ...parsed,
        email: parsed.email || null,
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateAgent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const agentId = Number(req.params.id);
      const parsed = updateAgentSchema.parse(req.body);
      const data = await salesService.updateSalesAgent(agentId, {
        ...parsed,
        email: parsed.email === "" ? null : parsed.email,
      });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateAssociation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const agentId = Number(req.params.id);
      const parsed = associationSchema.parse(req.body);
      const data = await salesService.updateAssociationStatus(agentId, parsed);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getAgentStudents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const agentId = Number(req.params.id);
      const filterParam = String(req.query.filter || "ALL").toUpperCase();
      const filter =
        filterParam === "CONVERTED" || filterParam === "REGISTERED_ONLY"
          ? filterParam
          : "ALL";
      const data = await salesService.getAgentStudentsAdmin(agentId, filter);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async recordPayout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user!.id;
      const agentId = Number(req.params.id);
      const parsed = recordPayoutSchema.parse(req.body);
      const data = await salesService.recordPayout(adminId, agentId, parsed);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listPayouts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const agentId = req.params.id ? Number(req.params.id) : undefined;
      const data = await salesService.getPayoutHistoryAdmin(agentId);
      res.status(200).json({ success: true, data: { payouts: data } });
    } catch (err) {
      next(err);
    }
  }

  // --- Sales Partner Self Handlers ---
  async getMyDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await salesService.getMyDashboard(req.salesAgent!);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getMyStudents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await salesService.getMyStudentsIfAllowed(req.salesAgent!);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateMyBankDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = updateBankSchema.parse(req.body);
      const data = await salesService.updateMyBankDetails(req.salesAgent!.id, parsed);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
}

export const salesController = new SalesController();
