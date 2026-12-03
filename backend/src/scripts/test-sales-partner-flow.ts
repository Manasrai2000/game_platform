import http from "http";
import assert from "assert";
import crypto from "crypto";
import { createApp } from "../app";
import { env } from "../core/config/env";
import { db, pool } from "../core/database/connection";
import {
  users,
  plans,
  sales_agents,
  promo_referral_codes,
  orders,
  subscriptions,
  sales_commissions,
  sales_payouts,
} from "../core/database/schema/index";
import { eq, inArray } from "drizzle-orm";
import { hashPassword } from "../core/security/argon2";

async function runSalesPartnerE2E() {
  console.log("===============================================================");
  console.log("🧪 E2E VERIFICATION: SALES PARTNER, PRIVACY, RATE, PAYOUT & WITHDRAW");
  console.log("===============================================================");

  const app = createApp();
  const server = app.listen(0);
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 4000;

  function httpReq(
    path: string,
    method: string,
    body?: unknown,
    cookie?: string
  ): Promise<{ status: number; headers: http.IncomingHttpHeaders; json: any }> {
    return new Promise((resolve, reject) => {
      const payload = body ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port,
          path: `/api/v1${path}`,
          method,
          headers: {
            "Content-Type": "application/json",
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
            ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {}),
            ...(cookie ? { Cookie: cookie } : {}),
          },
        },
        (res) => {
          let data = "";
          res.on("data", (c) => (data += c));
          res.on("end", () => {
            try {
              resolve({ status: res.statusCode || 500, headers: res.headers, json: JSON.parse(data) });
            } catch {
              resolve({ status: res.statusCode || 500, headers: res.headers, json: { raw: data } });
            }
          });
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });
  }

  function extractCookies(headers: http.IncomingHttpHeaders): string {
    const raw = headers["set-cookie"];
    if (!raw) return "";
    return raw.map((c) => c.split(";")[0]).join("; ");
  }

  const ts = Date.now();
  const password = "SalesTestPassword123!";
  const passwordHash = await hashPassword(password);

  const createdUserIds: number[] = [];
  const createdAgentIds: number[] = [];
  const createdCodes: string[] = [];
  let createdPlanId: number | null = null;

  try {
    // 1. Seed Admin, Student & Plan
    const [adminIns] = await db.insert(users).values({
      email: `sales_e2e_admin_${ts}@test.local`,
      password_hash: passwordHash,
      full_name: "E2E Sales Admin",
      mobile_number: "9000000001",
      class_grade: "Admin",
      school_name: "HQ",
      role: "ADMIN",
      is_active: true,
      email_verified_at: new Date(),
    });
    const adminId = Number(adminIns.insertId);
    createdUserIds.push(adminId);

    const planCode = `E2E_SALES_PLAN_${ts}`;
    const [planIns] = await db.insert(plans).values({
      code: planCode,
      title: "E2E Class Pass",
      description: "Test Plan",
      price_inr: 500,
      duration_days: 365,
      is_active: true,
    });
    createdPlanId = Number(planIns.insertId);

    // Login Admin
    const adminLoginRes = await httpReq("/auth/login", "POST", {
      email: `sales_e2e_admin_${ts}@test.local`,
      password,
    });
    assert.strictEqual(adminLoginRes.status, 200, "Admin login should succeed");
    const adminCookie = extractCookies(adminLoginRes.headers);

    // 2. Admin creates Partner A WITHOUT Portal Access & WITHOUT custom code -> expects anonymous XYZ### code
    const createARes = await httpReq(
      "/sales/agents",
      "POST",
      {
        fullName: "No Portal Partner",
        phone: "9111111111",
        territory: "Delhi",
        fixedCommissionInr: 20,
        portalAccessEnabled: false,
      },
      adminCookie
    );
    assert.strictEqual(createARes.status, 201, "Partner A creation should succeed");
    const partnerACode = createARes.json.data.referCode as string;
    assert.match(partnerACode, /^XYZ\d{3,}$/, "Auto-generated partner code must match XYZ001+ format");
    createdCodes.push(partnerACode);
    createdAgentIds.push(createARes.json.data.id);

    const pubARes = await httpReq(`/referrals/public-info/${partnerACode}`, "GET");
    assert.strictEqual(pubARes.json.data.valid, true, "Partner A refer code must be valid publicly");
    assert.strictEqual(
      String(pubARes.json.data.referrerName).includes("No Portal Partner"),
      false,
      "Partner real name must NEVER be exposed on public referral info!"
    );

    // 3. Admin creates Partner B WITH Portal Access (Default privacy: canViewStudentDetails=false)
    const partnerBEmail = `sales_e2e_partnerb_${ts}@test.local`;
    const partnerBCode = `SPYES_${ts}`;
    createdCodes.push(partnerBCode);
    const createBRes = await httpReq(
      "/sales/agents",
      "POST",
      {
        fullName: "Major Partner B",
        phone: "9222222222",
        email: partnerBEmail,
        password,
        territory: "Lucknow",
        fixedCommissionInr: 20,
        portalAccessEnabled: true,
        canViewStudentDetails: false,
        referCode: partnerBCode,
        discountFlatInr: 50,
      },
      adminCookie
    );
    assert.strictEqual(createBRes.status, 201, "Partner B creation should succeed");
    const partnerBId = createBRes.json.data.id as number;
    createdAgentIds.push(partnerBId);

    // 4. Verify NO Device Lock on Partner B: Log in twice from different "devices" with no device cookie
    const bLogin1 = await httpReq("/auth/login", "POST", {
      email: partnerBEmail,
      password,
      deviceLabel: "Mobile Safari",
    });
    assert.strictEqual(bLogin1.status, 200, "Partner B 1st login should succeed");
    assert.strictEqual(bLogin1.json.data.deviceBound, false, "Partner B must NOT be device bound");

    const bLogin2 = await httpReq("/auth/login", "POST", {
      email: partnerBEmail,
      password,
      deviceLabel: "Office Desktop",
    });
    assert.strictEqual(bLogin2.status, 200, "Partner B 2nd login from different device must succeed without DEVICE_LOCKED!");
    const partnerBCookie = extractCookies(bLogin2.headers);

    // Track partner B userId for cleanup
    const [bUser] = await db.select().from(users).where(eq(users.email, partnerBEmail)).limit(1);
    if (bUser) createdUserIds.push(bUser.id);

    // 5. Create Student referred by Partner B (Signup only -> Commission must be ₹0)
    const [stuIns] = await db.insert(users).values({
      email: `sales_e2e_stu_${ts}@test.local`,
      password_hash: passwordHash,
      full_name: "E2E Student One",
      mobile_number: "9333333333",
      class_grade: "Class 5",
      school_name: "City Public School",
      city: "Lucknow",
      role: "STUDENT",
      referred_by_code: partnerBCode,
      is_active: true,
      email_verified_at: new Date(),
    });
    const studentId = Number(stuIns.insertId);
    createdUserIds.push(studentId);

    // Check Partner B dashboard before purchase: 1 lead, 0 converted, ₹0 commission
    const dashBefore = await httpReq("/sales/me/dashboard", "GET", undefined, partnerBCookie);
    assert.strictEqual(dashBefore.status, 200);
    assert.strictEqual(dashBefore.json.data.stats.registeredLeadsCount, 1);
    assert.strictEqual(dashBefore.json.data.stats.convertedStudentsCount, 0);
    assert.strictEqual(dashBefore.json.data.stats.totalCommissionInr, 0);

    // Check privacy block on Partner B viewing students
    const stuForbidden = await httpReq("/sales/me/students", "GET", undefined, partnerBCookie);
    assert.strictEqual(stuForbidden.status, 403, "Partner B must NOT access student PII by default");

    // 6. Student creates order & pays (Sandbox mode)
    const stuLogin = await httpReq("/auth/login", "POST", {
      email: `sales_e2e_stu_${ts}@test.local`,
      password,
    });
    assert.strictEqual(stuLogin.status, 200);
    const stuCookie = extractCookies(stuLogin.headers);

    const orderRes = await httpReq(
      "/payments/create-order",
      "POST",
      { planCode, useWallet: false },
      stuCookie
    );
    assert.strictEqual(orderRes.status, 201, "Order creation should auto-apply referredByCode");
    assert.strictEqual(orderRes.json.data.discountAmount, 50, "Student should receive ₹50 partner discount");

    const paymentId = `pay_e2e_${ts}`;
    const signature =
      orderRes.json.data.gatewayMode === "RAZORPAY" && env.RAZORPAY_KEY_SECRET
        ? crypto
            .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
            .update(`${orderRes.json.data.gatewayOrderId}|${paymentId}`)
            .digest("hex")
        : `sandbox_sig_${ts}`;

    const verifyRes = await httpReq(
      "/payments/verify",
      "POST",
      {
        gatewayOrderId: orderRes.json.data.gatewayOrderId,
        gatewayPaymentId: paymentId,
        signature,
      },
      stuCookie
    );
    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.json.data.unlocked, true);

    // Check Partner B dashboard after purchase: 1 converted, ₹20 pending
    const dashAfterPay = await httpReq("/sales/me/dashboard", "GET", undefined, partnerBCookie);
    assert.strictEqual(dashAfterPay.json.data.stats.convertedStudentsCount, 1);
    assert.strictEqual(dashAfterPay.json.data.stats.pendingCommissionInr, 20);
    assert.strictEqual("students" in dashAfterPay.json.data, false, "No student array leaked in dashboard");

    // Check Admin Drill-down has full student details
    const adminStudents = await httpReq(
      `/sales/agents/${partnerBId}/students`,
      "GET",
      undefined,
      adminCookie
    );
    assert.strictEqual(adminStudents.status, 200);
    assert.strictEqual(adminStudents.json.data.students.length, 1);
    assert.strictEqual(adminStudents.json.data.students[0].fullName, "E2E Student One");
    assert.strictEqual(adminStudents.json.data.students[0].commissionAmountInr, 20);

    // 7. Admin alters commission ₹20 -> ₹100 (Apply to Pending Too)
    const rateUpdateRes = await httpReq(
      `/sales/agents/${partnerBId}`,
      "PUT",
      {
        fixedCommissionInr: 100,
        applyCommissionScope: "INCLUDE_PENDING",
      },
      adminCookie
    );
    assert.strictEqual(rateUpdateRes.status, 200);
    assert.strictEqual(rateUpdateRes.json.data.updatedPendingCount, 1);

    // 8. Partner B adds Bank & UPI details
    const bankSaveRes = await httpReq(
      "/sales/me/bank-details",
      "PUT",
      {
        bankAccountHolder: "Major Partner B",
        bankName: "HDFC Bank",
        bankAccountNumber: "50100123456789",
        bankIfscCode: "HDFC0001234",
        upiId: "partnerb@hdfcbank",
      },
      partnerBCookie
    );
    assert.strictEqual(bankSaveRes.status, 200);
    assert.strictEqual(bankSaveRes.json.data.hasBankDetails, true);

    // 9. Admin records Payout (₹100)
    const payoutRes = await httpReq(
      `/sales/agents/${partnerBId}/payouts`,
      "POST",
      {
        paymentMethod: "UPI",
        transactionReference: `UTR_${ts}`,
        notes: "Test Payout",
      },
      adminCookie
    );
    assert.strictEqual(payoutRes.status, 201);
    assert.strictEqual(payoutRes.json.data.amountInr, 100);

    // Partner B dashboard updates immediately: ₹0 pending, ₹100 paid, 1 history record
    const dashAfterPayout = await httpReq("/sales/me/dashboard", "GET", undefined, partnerBCookie);
    assert.strictEqual(dashAfterPayout.json.data.stats.pendingCommissionInr, 0);
    assert.strictEqual(dashAfterPayout.json.data.stats.paidCommissionInr, 100);
    assert.strictEqual(dashAfterPayout.json.data.payoutHistory.length, 1);
    assert.strictEqual(dashAfterPayout.json.data.payoutHistory[0].transactionReference, `UTR_${ts}`);

    // 10. Admin withdraws Partner B Association -> kills session & disables refer code
    const withdrawRes = await httpReq(
      `/sales/agents/${partnerBId}/association`,
      "POST",
      { status: "WITHDRAWN", reason: "E2E Withdraw Verification" },
      adminCookie
    );
    assert.strictEqual(withdrawRes.status, 200);

    const blockedSession = await httpReq("/sales/me/dashboard", "GET", undefined, partnerBCookie);
    assert.strictEqual(blockedSession.status, 401, "Existing session must be invalidated immediately on Withdraw");

    const blockedLogin = await httpReq("/auth/login", "POST", {
      email: partnerBEmail,
      password,
    });
    assert.strictEqual(blockedLogin.status, 403, "Withdrawn partner cannot log in again");

    const codeAfterWithdraw = await httpReq(`/referrals/public-info/${partnerBCode}`, "GET");
    assert.strictEqual(codeAfterWithdraw.json.data.valid, false, "Withdrawn partner refer code must be rejected");

    console.log("✅ ALL 10 SALES PARTNER E2E ASSERTIONS PASSED!");
  } finally {
    // Clean up test data in reverse FK order
    if (createdAgentIds.length > 0) {
      await db.delete(sales_commissions).where(inArray(sales_commissions.sales_agent_id, createdAgentIds));
      await db.delete(sales_payouts).where(inArray(sales_payouts.sales_agent_id, createdAgentIds));
      await db.delete(promo_referral_codes).where(inArray(promo_referral_codes.sales_agent_id, createdAgentIds));
      await db.delete(sales_agents).where(inArray(sales_agents.id, createdAgentIds));
    }
    if (createdCodes.length > 0) {
      await db.delete(promo_referral_codes).where(inArray(promo_referral_codes.code, createdCodes));
    }
    if (createdUserIds.length > 0) {
      await db.delete(subscriptions).where(inArray(subscriptions.user_id, createdUserIds));
      await db.delete(orders).where(inArray(orders.user_id, createdUserIds));
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    if (createdPlanId) {
      await db.delete(plans).where(eq(plans.id, createdPlanId));
    }
    server.close();
    await pool.end();
  }
}

runSalesPartnerE2E().catch((err) => {
  console.error("❌ Sales Partner E2E failed:", err);
  process.exit(1);
});
