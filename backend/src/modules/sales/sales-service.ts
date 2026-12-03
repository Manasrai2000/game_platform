import { eq, and, desc, inArray, sql } from "drizzle-orm";
import { db } from "../../core/database/connection";
import {
  users,
  sessions,
  orders,
  plans,
  promo_referral_codes,
  sales_agents,
  sales_commissions,
  sales_payouts,
  SalesAgentModel,
} from "../../core/database/schema/index";
import { hashPassword } from "../../core/security/argon2";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../core/errors/app-error";

export type AssociationStatus = "ACTIVE" | "PAUSED" | "WITHDRAWN";
export type PaymentMethod = "BANK_TRANSFER" | "UPI" | "CASH" | "OTHER";

export interface BankDetailsInput {
  bankAccountHolder?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  upiId?: string | null;
}

export interface CreateSalesAgentInput extends BankDetailsInput {
  fullName: string;
  phone: string;
  email?: string | null;
  territory?: string | null;
  fixedCommissionInr: number;
  portalAccessEnabled?: boolean;
  canViewStudentDetails?: boolean;
  password?: string;
  referCode?: string;
  discountPercent?: number;
  discountFlatInr?: number;
  maxUses?: number | null;
  expiresAt?: string | null;
}

export interface UpdateSalesAgentInput extends BankDetailsInput {
  fullName?: string;
  phone?: string;
  email?: string | null;
  territory?: string | null;
  fixedCommissionInr?: number;
  applyCommissionScope?: "NEW_ONLY" | "INCLUDE_PENDING";
  portalAccessEnabled?: boolean;
  canViewStudentDetails?: boolean;
  password?: string;
  discountPercent?: number;
  discountFlatInr?: number;
  maxUses?: number | null;
  expiresAt?: string | null;
  referCodeActive?: boolean;
}

function maskAccountNumber(accountNumber: string | null): string | null {
  if (!accountNumber || !accountNumber.trim()) return null;
  const clean = accountNumber.trim();
  if (clean.length <= 4) return "••••";
  return `${"•".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

function hasSavedBankOrUpi(agent: Pick<
  SalesAgentModel,
  "bank_account_number" | "bank_ifsc_code" | "upi_id"
>): boolean {
  const hasBank = Boolean(agent.bank_account_number?.trim() && agent.bank_ifsc_code?.trim());
  const hasUpi = Boolean(agent.upi_id?.trim());
  return hasBank || hasUpi;
}

function normalizeBankInput(input: BankDetailsInput) {
  const ifsc = input.bankIfscCode !== undefined
    ? (input.bankIfscCode || "").trim().toUpperCase() || null
    : undefined;
  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    throw new BadRequestError("Invalid IFSC code format (expected e.g. HDFC0001234).");
  }

  return {
    ...(input.bankAccountHolder !== undefined
      ? { bank_account_holder: (input.bankAccountHolder || "").trim() || null }
      : {}),
    ...(input.bankName !== undefined
      ? { bank_name: (input.bankName || "").trim() || null }
      : {}),
    ...(input.bankAccountNumber !== undefined
      ? { bank_account_number: (input.bankAccountNumber || "").trim() || null }
      : {}),
    ...(ifsc !== undefined ? { bank_ifsc_code: ifsc } : {}),
    ...(input.upiId !== undefined
      ? { upi_id: (input.upiId || "").trim() || null }
      : {}),
  };
}

/**
 * Sales Partners refer code prefix (keeps partner identity anonymous to students).
 */
const SALES_CODE_PREFIX = "XYZ";

function formatSalesReferCode(seqNum: number): string {
  return `${SALES_CODE_PREFIX}${String(seqNum).padStart(3, "0")}`;
}

export class SalesService {
  /**
   * Generates sequential anonymous Sales Partner code (XYZ001, XYZ002, ...)
   * or validates a custom requested code, avoiding collisions with both promo_referral_codes & users.
   */
  private async ensureUniqueReferCode(requestedCode?: string): Promise<string> {
    if (requestedCode && requestedCode.trim()) {
      const clean = requestedCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      if (clean.length < 3 || clean.length > 32) {
        throw new BadRequestError("Refer code must be 3–32 alphanumeric characters.");
      }
      const [existingPromo, existingUser] = await Promise.all([
        db.select({ id: promo_referral_codes.id }).from(promo_referral_codes).where(eq(promo_referral_codes.code, clean)).limit(1),
        db.select({ id: users.id }).from(users).where(eq(users.referral_code, clean)).limit(1),
      ]);
      if (existingPromo.length > 0 || existingUser.length > 0) {
        throw new ConflictError(`Referral code '${clean}' is already in use. Please pick another code.`);
      }
      return clean;
    }

    const existingXyzRows = await db
      .select({ code: promo_referral_codes.code })
      .from(promo_referral_codes)
      .where(sql`${promo_referral_codes.code} LIKE ${`${SALES_CODE_PREFIX}%`}`);

    let maxNum = 0;
    for (const row of existingXyzRows) {
      const match = /^XYZ(\d+)$/i.exec(row.code.trim());
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }

    let nextNum = maxNum + 1;
    for (let attempt = 0; attempt < 50; attempt++) {
      const candidate = formatSalesReferCode(nextNum);
      const [existingPromo, existingUser] = await Promise.all([
        db.select({ id: promo_referral_codes.id }).from(promo_referral_codes).where(eq(promo_referral_codes.code, candidate)).limit(1),
        db.select({ id: users.id }).from(users).where(eq(users.referral_code, candidate)).limit(1),
      ]);
      if (existingPromo.length === 0 && existingUser.length === 0) {
        return candidate;
      }
      nextNum += 1;
    }

    return `${SALES_CODE_PREFIX}${Date.now().toString().slice(-6)}`;
  }

  /**
   * Admin: List all sales partners with live conversion funnel, payout totals, and bank status.
   */
  async listSalesAgentsAdmin(filters?: { search?: string; status?: string }) {
    const [agents, codes, commissions, payouts, studentRefCounts] = await Promise.all([
      db.select().from(sales_agents).orderBy(desc(sales_agents.created_at)),
      db
        .select()
        .from(promo_referral_codes)
        .where(eq(promo_referral_codes.coupon_category, "SALES")),
      db.select().from(sales_commissions),
      db.select().from(sales_payouts),
      db
        .select({
          referredByCode: users.referred_by_code,
          count: sql<number>`count(*)`,
        })
        .from(users)
        .where(and(eq(users.role, "STUDENT"), sql`${users.referred_by_code} IS NOT NULL`))
        .groupBy(users.referred_by_code),
    ]);

    const refCountMap = new Map<string, number>();
    for (const row of studentRefCounts) {
      if (row.referredByCode) {
        refCountMap.set(row.referredByCode.toUpperCase(), Number(row.count || 0));
      }
    }

    const search = filters?.search?.trim().toLowerCase() || "";
    const statusFilter = filters?.status?.trim().toUpperCase() || "";

    const items = agents
      .map((agent) => {
        const agentCodes = codes.filter((c) => c.sales_agent_id === agent.id);
        const primaryCode = agentCodes[0] || null;
        const agentCommissions = commissions.filter((c) => c.sales_agent_id === agent.id);
        const agentPayouts = payouts.filter((p) => p.sales_agent_id === agent.id);

        let registeredLeadsCount = 0;
        for (const c of agentCodes) {
          registeredLeadsCount += refCountMap.get(c.code.toUpperCase()) || 0;
        }

        const activeCommissions = agentCommissions.filter((c) => c.status !== "CANCELLED");
        const pendingCommissions = agentCommissions.filter((c) => c.status === "PENDING");
        const paidCommissions = agentCommissions.filter((c) => c.status === "PAID");

        const totalEarnedInr = activeCommissions.reduce((acc, r) => acc + r.commission_amount_inr, 0);
        const pendingInr = pendingCommissions.reduce((acc, r) => acc + r.commission_amount_inr, 0);
        const paidInr = paidCommissions.reduce((acc, r) => acc + r.commission_amount_inr, 0);

        return {
          id: agent.id,
          userId: agent.user_id,
          fullName: agent.full_name,
          email: agent.email,
          phone: agent.phone,
          territory: agent.territory,
          fixedCommissionInr: agent.fixed_commission_inr,
          portalAccessEnabled: agent.portal_access_enabled,
          canViewStudentDetails: agent.can_view_student_details,
          associationStatus: agent.association_status,
          withdrawnAt: agent.withdrawn_at,
          withdrawalReason: agent.withdrawal_reason,
          hasBankDetails: hasSavedBankOrUpi(agent),
          bankDetails: {
            bankAccountHolder: agent.bank_account_holder,
            bankName: agent.bank_name,
            bankAccountNumber: agent.bank_account_number,
            maskedAccountNumber: maskAccountNumber(agent.bank_account_number),
            bankIfscCode: agent.bank_ifsc_code,
            upiId: agent.upi_id,
            bankUpdatedAt: agent.bank_updated_at,
          },
          referCode: primaryCode?.code || null,
          referCodeDetails: primaryCode
            ? {
                id: primaryCode.id,
                code: primaryCode.code,
                discountPercent: primaryCode.discount_percent,
                discountFlatInr: primaryCode.discount_flat_inr,
                maxUses: primaryCode.max_uses,
                usedCount: primaryCode.used_count,
                expiresAt: primaryCode.expires_at,
                isActive: primaryCode.is_active,
              }
            : null,
          registeredLeadsCount,
          convertedCount: activeCommissions.length,
          pendingConversionsCount: pendingCommissions.length,
          paidConversionsCount: paidCommissions.length,
          totalEarnedInr,
          pendingInr,
          paidInr,
          payoutsCount: agentPayouts.length,
          lastPaidAt: agentPayouts[0]?.paid_at || null,
          createdAt: agent.created_at,
        };
      })
      .filter((item) => {
        if (statusFilter && statusFilter !== "ALL" && item.associationStatus !== statusFilter) {
          return false;
        }
        if (search) {
          const hay = [
            item.fullName,
            item.email || "",
            item.phone,
            item.territory,
            item.referCode || "",
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(search);
        }
        return true;
      });

    const summary = {
      totalPartners: agents.length,
      activePartners: agents.filter((a) => a.association_status === "ACTIVE").length,
      portalEnabledPartners: agents.filter(
        (a) => a.association_status === "ACTIVE" && a.portal_access_enabled
      ).length,
      totalConvertedStudents: items.reduce((acc, i) => acc + i.convertedCount, 0),
      totalCommissionEarnedInr: items.reduce((acc, i) => acc + i.totalEarnedInr, 0),
      totalPendingPayoutInr: items.reduce((acc, i) => acc + i.pendingInr, 0),
      totalPaidPayoutInr: items.reduce((acc, i) => acc + i.paidInr, 0),
    };

    return { agents: items, summary };
  }

  /**
   * Admin: Connect a new Sales Partner (optionally creating portal login immediately or keeping portal OFF).
   */
  async createSalesAgent(adminId: number, input: CreateSalesAgentInput) {
    if (!input.fullName?.trim()) {
      throw new BadRequestError("Sales partner full name is required.");
    }
    if (input.fixedCommissionInr < 0 || !Number.isFinite(input.fixedCommissionInr)) {
      throw new BadRequestError("Fixed commission must be a non-negative ₹ amount.");
    }

    const portalAccessEnabled = Boolean(input.portalAccessEnabled);
    const cleanEmail = input.email?.trim().toLowerCase() || null;

    if (portalAccessEnabled) {
      if (!cleanEmail) {
        throw new BadRequestError("Email is required when Portal Access is enabled.");
      }
      if (!input.password || input.password.length < 6) {
        throw new BadRequestError("Password (min 6 characters) is required when Portal Access is enabled.");
      }
    }

    if (cleanEmail) {
      const [existingUser] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);
      if (existingUser) {
        throw new ConflictError(`An account with email '${cleanEmail}' already exists.`);
      }
    }

    const referCode = await this.ensureUniqueReferCode(input.referCode);
    const normalizedBank = normalizeBankInput(input);
    const hasBank = Boolean(
      normalizedBank.bank_account_number || normalizedBank.bank_ifsc_code || normalizedBank.upi_id
    );

    const passwordHash =
      input.password && input.password.length >= 6
        ? await hashPassword(input.password)
        : null;

    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000);

    const createdId = await db.transaction(async (tx) => {
      let userId: number | null = null;

      if (cleanEmail && passwordHash) {
        const [userInsert] = await tx.insert(users).values({
          email: cleanEmail,
          password_hash: passwordHash,
          raw_password: input.password || null,
          full_name: input.fullName.trim(),
          mobile_number: (input.phone || "").trim(),
          class_grade: "N/A",
          school_name: (input.territory || "Sales Partner").trim() || "Sales Partner",
          city: (input.territory || "").trim(),
          state: "",
          preferred_language: "en",
          role: "SALES",
          is_active: portalAccessEnabled,
          email_verified_at: new Date(),
        });
        userId = Number(userInsert.insertId);
      }

      const [agentInsert] = await tx.insert(sales_agents).values({
        user_id: userId,
        full_name: input.fullName.trim(),
        email: cleanEmail,
        phone: (input.phone || "").trim(),
        territory: (input.territory || "").trim(),
        fixed_commission_inr: Math.round(input.fixedCommissionInr),
        portal_access_enabled: portalAccessEnabled,
        can_view_student_details: Boolean(input.canViewStudentDetails),
        association_status: "ACTIVE",
        ...normalizedBank,
        bank_updated_at: hasBank ? new Date() : null,
      });

      const agentId = Number(agentInsert.insertId);

      await tx.insert(promo_referral_codes).values({
        code: referCode,
        label: `Official Partner (${referCode})`,
        discount_percent: Math.max(0, Math.min(95, Number(input.discountPercent ?? 0))),
        discount_flat_inr: Math.max(0, Number(input.discountFlatInr ?? 0)),
        max_uses: input.maxUses ?? null,
        expires_at: expiresAt,
        is_active: true,
        sales_agent_id: agentId,
        coupon_category: "SALES",
        created_by_admin_id: adminId,
      });

      return agentId;
    });

    return { id: createdId, referCode };
  }

  /**
   * Admin: Update partner profile, portal permissions, bank details, refer code,
   * or alter fixed commission rate (New only OR also recalculate unpaid PENDING conversions).
   */
  async updateSalesAgent(agentId: number, input: UpdateSalesAgentInput) {
    const [agent] = await db
      .select()
      .from(sales_agents)
      .where(eq(sales_agents.id, agentId))
      .limit(1);

    if (!agent) throw new NotFoundError("Sales partner not found.");

    const nextEmail =
      input.email !== undefined ? input.email?.trim().toLowerCase() || null : agent.email;
    const nextPortalAccess =
      input.portalAccessEnabled !== undefined
        ? Boolean(input.portalAccessEnabled)
        : agent.portal_access_enabled;

    if (nextPortalAccess && agent.association_status !== "ACTIVE") {
      throw new BadRequestError("Reactivate partner association before enabling Portal Access.");
    }

    // If enabling portal access for an agent without a user login yet, ensure email & password exist
    if (nextPortalAccess && !agent.user_id) {
      if (!nextEmail) {
        throw new BadRequestError("Email is required to enable Portal Access.");
      }
      if (!input.password || input.password.length < 6) {
        throw new BadRequestError(
          "Please set a password (min 6 chars) when enabling Portal Access for the first time."
        );
      }
    }

    if (nextEmail && nextEmail !== agent.email) {
      const [conflict] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, nextEmail))
        .limit(1);
      if (conflict && conflict.id !== agent.user_id) {
        throw new ConflictError(`Email '${nextEmail}' is already registered.`);
      }
    }

    const normalizedBank = normalizeBankInput(input);
    const hasBankFieldChange =
      input.bankAccountHolder !== undefined ||
      input.bankName !== undefined ||
      input.bankAccountNumber !== undefined ||
      input.bankIfscCode !== undefined ||
      input.upiId !== undefined;

    const newPasswordHash =
      input.password && input.password.trim().length > 0
        ? await hashPassword(input.password.trim())
        : null;
    if (input.password && input.password.trim().length > 0 && input.password.trim().length < 6) {
      throw new BadRequestError("Password must be at least 6 characters.");
    }

    let updatedPendingCount = 0;

    await db.transaction(async (tx) => {
      let linkedUserId = agent.user_id;

      if (!linkedUserId && nextPortalAccess && nextEmail && newPasswordHash) {
        const [uInsert] = await tx.insert(users).values({
          email: nextEmail,
          password_hash: newPasswordHash,
          raw_password: input.password!.trim(),
          full_name: (input.fullName || agent.full_name).trim(),
          mobile_number: (input.phone ?? agent.phone).trim(),
          class_grade: "N/A",
          school_name: (input.territory ?? agent.territory) || "Sales Partner",
          city: (input.territory ?? agent.territory) || "",
          state: "",
          preferred_language: "en",
          role: "SALES",
          is_active: true,
          email_verified_at: new Date(),
        });
        linkedUserId = Number(uInsert.insertId);
      } else if (linkedUserId) {
        await tx
          .update(users)
          .set({
            ...(input.fullName !== undefined ? { full_name: input.fullName.trim() } : {}),
            ...(nextEmail ? { email: nextEmail } : {}),
            ...(input.phone !== undefined ? { mobile_number: input.phone.trim() } : {}),
            ...(newPasswordHash
              ? { password_hash: newPasswordHash, raw_password: input.password!.trim() }
              : {}),
            is_active: nextPortalAccess && agent.association_status === "ACTIVE",
          })
          .where(eq(users.id, linkedUserId));

        if (!nextPortalAccess) {
          await tx
            .update(sessions)
            .set({ revoked_at: new Date() })
            .where(and(eq(sessions.user_id, linkedUserId), sql`${sessions.revoked_at} IS NULL`));
        }
      }

      const nextCommissionRate =
        input.fixedCommissionInr !== undefined
          ? Math.max(0, Math.round(input.fixedCommissionInr))
          : agent.fixed_commission_inr;

      await tx
        .update(sales_agents)
        .set({
          user_id: linkedUserId,
          ...(input.fullName !== undefined ? { full_name: input.fullName.trim() } : {}),
          ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
          ...(input.email !== undefined ? { email: nextEmail } : {}),
          ...(input.territory !== undefined ? { territory: (input.territory || "").trim() } : {}),
          fixed_commission_inr: nextCommissionRate,
          portal_access_enabled: nextPortalAccess,
          ...(input.canViewStudentDetails !== undefined
            ? { can_view_student_details: Boolean(input.canViewStudentDetails) }
            : {}),
          ...normalizedBank,
          ...(hasBankFieldChange ? { bank_updated_at: new Date() } : {}),
        })
        .where(eq(sales_agents.id, agentId));

      // Optionally update unpaid PENDING commissions if Admin requested retroactive rate adjustment
      if (
        input.fixedCommissionInr !== undefined &&
        input.applyCommissionScope === "INCLUDE_PENDING"
      ) {
        const [updRes] = await tx
          .update(sales_commissions)
          .set({ commission_amount_inr: nextCommissionRate })
          .where(
            and(
              eq(sales_commissions.sales_agent_id, agentId),
              eq(sales_commissions.status, "PENDING")
            )
          );
        updatedPendingCount = Number(updRes.affectedRows || 0);
      }

      // Sync linked refer code settings if provided
      if (
        input.discountPercent !== undefined ||
        input.discountFlatInr !== undefined ||
        input.maxUses !== undefined ||
        input.expiresAt !== undefined ||
        input.referCodeActive !== undefined
      ) {
        await tx
          .update(promo_referral_codes)
          .set({
            ...(input.discountPercent !== undefined
              ? { discount_percent: Math.max(0, Math.min(95, input.discountPercent)) }
              : {}),
            ...(input.discountFlatInr !== undefined
              ? { discount_flat_inr: Math.max(0, input.discountFlatInr) }
              : {}),
            ...(input.maxUses !== undefined ? { max_uses: input.maxUses } : {}),
            ...(input.expiresAt !== undefined && input.expiresAt
              ? { expires_at: new Date(input.expiresAt) }
              : {}),
            ...(input.referCodeActive !== undefined
              ? { is_active: input.referCodeActive }
              : {}),
          })
          .where(eq(promo_referral_codes.sales_agent_id, agentId));
      }
    });

    return { updated: true, updatedPendingCount };
  }

  /**
   * Admin: Pause, Reactivate, or Withdraw a Sales Partner's association at any time.
   * Immediately revokes login sessions & disables refer codes when paused/withdrawn.
   */
  async updateAssociationStatus(
    agentId: number,
    input: {
      status: AssociationStatus;
      reason?: string;
      pendingCommissionAction?: "KEEP_PENDING" | "CANCEL_PENDING";
    }
  ) {
    const [agent] = await db
      .select()
      .from(sales_agents)
      .where(eq(sales_agents.id, agentId))
      .limit(1);

    if (!agent) throw new NotFoundError("Sales partner not found.");

    const now = new Date();
    let cancelledCommissionsCount = 0;

    await db.transaction(async (tx) => {
      const isStopping = input.status === "PAUSED" || input.status === "WITHDRAWN";

      await tx
        .update(sales_agents)
        .set({
          association_status: input.status,
          ...(isStopping ? { portal_access_enabled: false } : {}),
          withdrawn_at: input.status === "WITHDRAWN" ? now : null,
          withdrawal_reason: input.reason?.trim() || null,
        })
        .where(eq(sales_agents.id, agentId));

      await tx
        .update(promo_referral_codes)
        .set({ is_active: input.status === "ACTIVE" })
        .where(eq(promo_referral_codes.sales_agent_id, agentId));

      if (agent.user_id) {
        if (isStopping) {
          await tx
            .update(users)
            .set({ is_active: false })
            .where(eq(users.id, agent.user_id));

          await tx
            .update(sessions)
            .set({ revoked_at: now })
            .where(and(eq(sessions.user_id, agent.user_id), sql`${sessions.revoked_at} IS NULL`));
        }
      }

      if (input.status === "WITHDRAWN" && input.pendingCommissionAction === "CANCEL_PENDING") {
        const [cancelRes] = await tx
          .update(sales_commissions)
          .set({ status: "CANCELLED" })
          .where(
            and(
              eq(sales_commissions.sales_agent_id, agentId),
              eq(sales_commissions.status, "PENDING")
            )
          );
        cancelledCommissionsCount = Number(cancelRes.affectedRows || 0);
      }
    });

    return { status: input.status, cancelledCommissionsCount };
  }

  /**
   * Admin (and Big Partners with canViewStudentDetails=true): Detailed student conversion drill-down.
   */
  async getAgentStudentsAdmin(
    agentId: number,
    filter: "ALL" | "CONVERTED" | "REGISTERED_ONLY" = "ALL"
  ) {
    const [agent] = await db
      .select()
      .from(sales_agents)
      .where(eq(sales_agents.id, agentId))
      .limit(1);

    if (!agent) throw new NotFoundError("Sales partner not found.");

    const agentCodes = await db
      .select({ code: promo_referral_codes.code })
      .from(promo_referral_codes)
      .where(eq(promo_referral_codes.sales_agent_id, agentId));

    const codeList = agentCodes.map((c) => c.code);

    const commissionRows = await db
      .select({
        commissionId: sales_commissions.id,
        studentUserId: users.id,
        fullName: users.full_name,
        email: users.email,
        mobileNumber: users.mobile_number,
        classGrade: users.class_grade,
        schoolName: users.school_name,
        city: users.city,
        state: users.state,
        signupDate: users.created_at,
        referralCode: sales_commissions.referral_code,
        planTitle: plans.title,
        amountPaidInr: orders.final_amount,
        paidAt: sales_commissions.earned_at,
        commissionAmountInr: sales_commissions.commission_amount_inr,
        commissionStatus: sales_commissions.status,
        payoutId: sales_commissions.payout_id,
      })
      .from(sales_commissions)
      .innerJoin(users, eq(sales_commissions.student_user_id, users.id))
      .innerJoin(orders, eq(sales_commissions.order_id, orders.id))
      .leftJoin(plans, eq(orders.plan_id, plans.id))
      .where(eq(sales_commissions.sales_agent_id, agentId))
      .orderBy(desc(sales_commissions.earned_at));

    const convertedStudentIds = new Set(commissionRows.map((r) => r.studentUserId));

    let registeredOnlyRows: Array<{
      commissionId: number | null;
      studentUserId: number;
      fullName: string;
      email: string;
      mobileNumber: string;
      classGrade: string;
      schoolName: string;
      city: string;
      state: string;
      signupDate: Date;
      referralCode: string;
      planTitle: string | null;
      amountPaidInr: number | null;
      paidAt: Date | null;
      commissionAmountInr: number;
      commissionStatus: string;
      payoutId: number | null;
    }> = [];

    if (codeList.length > 0) {
      const refStudents = await db
        .select()
        .from(users)
        .where(and(eq(users.role, "STUDENT"), inArray(users.referred_by_code, codeList)))
        .orderBy(desc(users.created_at));

      registeredOnlyRows = refStudents
        .filter((s) => !convertedStudentIds.has(s.id))
        .map((s) => ({
          commissionId: null,
          studentUserId: s.id,
          fullName: s.full_name,
          email: s.email,
          mobileNumber: s.mobile_number,
          classGrade: s.class_grade,
          schoolName: s.school_name,
          city: s.city,
          state: s.state,
          signupDate: s.created_at,
          referralCode: s.referred_by_code || codeList[0],
          planTitle: null,
          amountPaidInr: null,
          paidAt: null,
          commissionAmountInr: 0,
          commissionStatus: "REGISTERED_ONLY",
          payoutId: null,
        }));
    }

    const allStudents =
      filter === "CONVERTED"
        ? commissionRows
        : filter === "REGISTERED_ONLY"
          ? registeredOnlyRows
          : [...commissionRows, ...registeredOnlyRows];

    return {
      agent: {
        id: agent.id,
        fullName: agent.full_name,
        fixedCommissionInr: agent.fixed_commission_inr,
      },
      convertedCount: commissionRows.filter((r) => r.commissionStatus !== "CANCELLED").length,
      registeredOnlyCount: registeredOnlyRows.length,
      students: allStudents,
    };
  }

  /**
   * Admin: Record a commission payout after transferring funds to the partner's Bank / UPI.
   */
  async recordPayout(
    adminId: number,
    agentId: number,
    input: {
      paymentMethod: PaymentMethod;
      transactionReference: string;
      notes?: string;
      commissionIds?: number[];
    }
  ) {
    if (!input.transactionReference?.trim()) {
      throw new BadRequestError("Transaction Reference / UTR number is required.");
    }

    const [agent] = await db
      .select()
      .from(sales_agents)
      .where(eq(sales_agents.id, agentId))
      .limit(1);

    if (!agent) throw new NotFoundError("Sales partner not found.");

    const payoutResult = await db.transaction(async (tx) => {
      const pendingRows = await tx
        .select()
        .from(sales_commissions)
        .where(
          and(
            eq(sales_commissions.sales_agent_id, agentId),
            eq(sales_commissions.status, "PENDING")
          )
        );

      const selectedRows =
        input.commissionIds && input.commissionIds.length > 0
          ? pendingRows.filter((r) => input.commissionIds!.includes(r.id))
          : pendingRows;

      if (selectedRows.length === 0) {
        throw new BadRequestError("No pending commissions available to settle for this partner.");
      }

      const amountInr = selectedRows.reduce((sum, row) => sum + row.commission_amount_inr, 0);
      if (amountInr <= 0) {
        throw new BadRequestError("Pending commission total must be greater than ₹0.");
      }

      const bankSnapshot = JSON.stringify({
        bankAccountHolder: agent.bank_account_holder || null,
        bankName: agent.bank_name || null,
        maskedAccountNumber: maskAccountNumber(agent.bank_account_number),
        bankIfscCode: agent.bank_ifsc_code || null,
        upiId: agent.upi_id || null,
      });

      const now = new Date();
      const [payoutInsert] = await tx.insert(sales_payouts).values({
        sales_agent_id: agentId,
        amount_inr: amountInr,
        converted_students_count: selectedRows.length,
        payment_method: input.paymentMethod,
        transaction_reference: input.transactionReference.trim(),
        bank_details_snapshot: bankSnapshot,
        notes: input.notes?.trim() || null,
        paid_by_admin_id: adminId,
        paid_at: now,
      });

      const payoutId = Number(payoutInsert.insertId);
      const selectedIds = selectedRows.map((r) => r.id);

      await tx
        .update(sales_commissions)
        .set({
          status: "PAID",
          payout_id: payoutId,
        })
        .where(inArray(sales_commissions.id, selectedIds));

      return {
        payoutId,
        amountInr,
        convertedStudentsCount: selectedRows.length,
        paidAt: now,
      };
    });

    return payoutResult;
  }

  /**
   * Admin: View Payout History (all partners or single partner).
   */
  async getPayoutHistoryAdmin(agentId?: number) {
    const query = db
      .select({
        id: sales_payouts.id,
        salesAgentId: sales_payouts.sales_agent_id,
        agentName: sales_agents.full_name,
        agentPhone: sales_agents.phone,
        agentEmail: sales_agents.email,
        amountInr: sales_payouts.amount_inr,
        convertedStudentsCount: sales_payouts.converted_students_count,
        paymentMethod: sales_payouts.payment_method,
        transactionReference: sales_payouts.transaction_reference,
        bankDetailsSnapshot: sales_payouts.bank_details_snapshot,
        notes: sales_payouts.notes,
        paidAt: sales_payouts.paid_at,
      })
      .from(sales_payouts)
      .innerJoin(sales_agents, eq(sales_payouts.sales_agent_id, sales_agents.id));

    const rows = agentId
      ? await query.where(eq(sales_payouts.sales_agent_id, agentId)).orderBy(desc(sales_payouts.paid_at))
      : await query.orderBy(desc(sales_payouts.paid_at));

    return rows.map((row) => ({
      ...row,
      bankSnapshot: row.bankDetailsSnapshot ? JSON.parse(row.bankDetailsSnapshot) : null,
    }));
  }

  // =========================================================================
  // SALES PARTNER PORTAL ENDPOINTS (STRICT PRIVACY: COUNTS & TOTALS ONLY)
  // =========================================================================

  /**
   * Sales Partner: Aggregated conversion counts and commission totals only (zero student PII).
   */
  async getMyDashboard(agent: SalesAgentModel) {
    const [codes, commissions, payoutRows] = await Promise.all([
      db
        .select()
        .from(promo_referral_codes)
        .where(
          and(
            eq(promo_referral_codes.sales_agent_id, agent.id),
            eq(promo_referral_codes.coupon_category, "SALES")
          )
        ),
      db
        .select({
          status: sales_commissions.status,
          amount: sales_commissions.commission_amount_inr,
        })
        .from(sales_commissions)
        .where(eq(sales_commissions.sales_agent_id, agent.id)),
      db
        .select()
        .from(sales_payouts)
        .where(eq(sales_payouts.sales_agent_id, agent.id))
        .orderBy(desc(sales_payouts.paid_at)),
    ]);

    const codeStrings = codes.map((c) => c.code);
    let registeredLeadsCount = 0;
    if (codeStrings.length > 0) {
      const [cntRow] = await db
        .select({ count: sql<number>`count(*)` })
        .from(users)
        .where(and(eq(users.role, "STUDENT"), inArray(users.referred_by_code, codeStrings)));
      registeredLeadsCount = Number(cntRow?.count || 0);
    }

    const activeCommissions = commissions.filter((c) => c.status !== "CANCELLED");
    const pendingCommissions = commissions.filter((c) => c.status === "PENDING");
    const paidCommissions = commissions.filter((c) => c.status === "PAID");

    const primaryCode = codes[0] || null;

    return {
      partner: {
        id: agent.id,
        fullName: agent.full_name,
        phone: agent.phone,
        email: agent.email,
        territory: agent.territory,
        fixedCommissionInr: agent.fixed_commission_inr,
        canViewStudentDetails: agent.can_view_student_details,
      },
      referCode: primaryCode?.code || null,
      referDiscountPercent: primaryCode?.discount_percent ?? 0,
      referDiscountFlatInr: primaryCode?.discount_flat_inr ?? 0,
      stats: {
        registeredLeadsCount,
        convertedStudentsCount: activeCommissions.length,
        pendingConversionsCount: pendingCommissions.length,
        paidConversionsCount: paidCommissions.length,
        totalCommissionInr: activeCommissions.reduce((acc, c) => acc + c.amount, 0),
        pendingCommissionInr: pendingCommissions.reduce((acc, c) => acc + c.amount, 0),
        paidCommissionInr: paidCommissions.reduce((acc, c) => acc + c.amount, 0),
      },
      bankDetails: {
        hasBankDetails: hasSavedBankOrUpi(agent),
        bankAccountHolder: agent.bank_account_holder || "",
        bankName: agent.bank_name || "",
        bankAccountNumber: agent.bank_account_number || "",
        maskedAccountNumber: maskAccountNumber(agent.bank_account_number),
        bankIfscCode: agent.bank_ifsc_code || "",
        upiId: agent.upi_id || "",
        bankUpdatedAt: agent.bank_updated_at,
      },
      payoutHistory: payoutRows.map((p) => ({
        id: p.id,
        amountInr: p.amount_inr,
        convertedStudentsCount: p.converted_students_count,
        paymentMethod: p.payment_method,
        transactionReference: p.transaction_reference,
        bankSnapshot: p.bank_details_snapshot ? JSON.parse(p.bank_details_snapshot) : null,
        notes: p.notes,
        paidAt: p.paid_at,
      })),
    };
  }

  async getMyStudentsIfAllowed(agent: SalesAgentModel) {
    if (!agent.can_view_student_details) {
      throw new ForbiddenError(
        "Student personal details are hidden by Administrator policy. Only conversion counts are visible."
      );
    }
    return this.getAgentStudentsAdmin(agent.id, "ALL");
  }

  async updateMyBankDetails(agentId: number, input: BankDetailsInput) {
    const normalizedBank = normalizeBankInput(input);
    const now = new Date();

    await db
      .update(sales_agents)
      .set({
        ...normalizedBank,
        bank_updated_at: now,
      })
      .where(eq(sales_agents.id, agentId));

    const [updated] = await db
      .select()
      .from(sales_agents)
      .where(eq(sales_agents.id, agentId))
      .limit(1);

    return {
      hasBankDetails: updated ? hasSavedBankOrUpi(updated) : false,
      bankAccountHolder: updated?.bank_account_holder || "",
      bankName: updated?.bank_name || "",
      bankAccountNumber: updated?.bank_account_number || "",
      maskedAccountNumber: maskAccountNumber(updated?.bank_account_number || null),
      bankIfscCode: updated?.bank_ifsc_code || "",
      upiId: updated?.upi_id || "",
      bankUpdatedAt: updated?.bank_updated_at || now,
    };
  }

  // =========================================================================
  // PAYMENT FULFILLMENT HOOK (CALLED ONLY WHEN SUBSCRIPTION ORDER IS PAID)
  // =========================================================================

  /**
   * Idempotently records fixed commission for an ACTIVE sales partner when a student buys a subscription.
   * Ensures 1 commission per unique converted student (no duplicate credit on renewals).
   */
  async recordConversionCommission(params: {
    salesAgentId: number;
    studentUserId: number;
    orderId: number;
    referralCode: string;
  }): Promise<void> {
    const [agent] = await db
      .select()
      .from(sales_agents)
      .where(eq(sales_agents.id, params.salesAgentId))
      .limit(1);

    if (!agent || agent.association_status !== "ACTIVE") {
      return;
    }

    const [existingForStudent] = await db
      .select({ id: sales_commissions.id })
      .from(sales_commissions)
      .where(eq(sales_commissions.student_user_id, params.studentUserId))
      .limit(1);

    if (existingForStudent) {
      return;
    }

    await db.insert(sales_commissions).values({
      sales_agent_id: agent.id,
      student_user_id: params.studentUserId,
      order_id: params.orderId,
      referral_code: params.referralCode,
      commission_amount_inr: agent.fixed_commission_inr,
      status: "PENDING",
    });
  }
}

export const salesService = new SalesService();
