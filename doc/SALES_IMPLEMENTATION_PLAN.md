# Sales Team Referral, Commission & Payout Plan (Technical Implementation Plan)

> **Status:** Updated with Client Feedback (Ready for Implementation)  
> **Client Requirements Source:** [sales.txt](file:///Users/manasrai/Documents/game_platform/doc/sales.txt)  
> **Client-Facing Overview:** [CLIENT_SALES_PARTNER_PLAN.md](file:///Users/manasrai/Documents/game_platform/doc/CLIENT_SALES_PARTNER_PLAN.md)

Complete technical plan covering all 7 original requirements **plus the 4 Client Feedback controls**:
1. **Admin connects Salespersons** (With or without portal login — Admin-controlled)
2. **Unique Refer Code + Shareable Link** (`/register?ref=CODE`)
3. **Admin Tracking of Converted Students** (Full student drill-down for Admin)
4. **Fixed Commission per Student — Triggered Strictly on Paid Subscription** (`PAID` order verification)
5. **Admin-Controlled Partner Portal Access & Permissions:**
   - Default **`portal_access_enabled = false`** (partner does not get login access unless Admin explicitly grants it, e.g., for large 1000+ subscription partners).
   - Granular **`can_view_student_details = false`** (standard partners see **Converted Count + Total Commission `₹` only**; Admin can enable full visibility for major partners when needed).
6. **No Lifetime Lock-in (Withdraw Association Anytime):**
   - Admin can pause or permanently **withdraw** a partner's association at any time: instantly revokes portal sessions, disables their referral/coupon code(s) for future conversions, and preserves or cancels unpaid commission records as chosen by Admin.
7. **Flexible Commission Rate Changes Anytime (`₹20` ↔ `₹100`):**
   - Admin can alter `fixed_commission_inr` anytime with an explicit scope option: **New conversions only** OR **Update all `PENDING` (unpaid) conversions too** (already `PAID` payout receipts remain immutable).
8. **Bank / UPI Details + Direct Payout & Payment History Ledger:**
   - Partner (if portal enabled) or Admin can save Bank/UPI details; marking commission paid updates balances immediately and records a permanent payout transaction.

---

## 1. Existing System Reuse & Changes Needed

Existing codebase modules/tables to extend:
- **`users`** (`backend/src/core/database/schema/users.ts`): Currently `role` enum is `["STUDENT", "ADMIN"]` -> extend to `["STUDENT", "ADMIN", "SALES"]`.
- **`promo_referral_codes`** (`backend/src/core/database/schema/monetization.ts`): Add `sales_agent_id` and `coupon_category ('PROMO' | 'SALES')`.
- **`referrals-service.ts`** (`backend/src/modules/referrals/referrals-service.ts`): Extend `validateInviteCode` & `attributeRegistrationReferral` so `/register?ref=CODE` recognizes active `SALES` codes in `promo_referral_codes`.
- **`payments-service.ts`** (`backend/src/modules/payments/payments-service.ts`): On `PAID` order verification & Razorpay webhook -> call `salesCommissionService.recordConversionCommission(...)` (only if partner association & code are active).
- **`device-repository.ts`** (`backend/src/modules/devices/infrastructure/device-repository.ts`): Exempt `SALES` alongside `ADMIN` from single-device lock so authorized partners can check their portal from phone or laptop.

---

## 2. Database Schema (`backend/src/core/database/schema/`)

### A. Extend `users`
- `role`: `mysqlEnum("role", ["STUDENT", "ADMIN", "SALES"])`

### B. New Table: `sales_agents`
Stores partner profile, portal access flags, association status, commission rate, and bank details:
- `id` (PK)
- `user_id` (`bigint unsigned`, **nullable** Unique FK -> `users.id`, `ON DELETE SET NULL`) — *Nullable so Admin can onboard small partners without creating a login account until Admin enables portal access!*
- `full_name` (`varchar(150)`), `email` (`varchar(255)` nullable), `phone` (`varchar(20)`), `territory` (`varchar(120)`)
- `fixed_commission_inr` (`int`, not null, default `20`) — Editable anytime (`₹20` -> `₹100`, etc.)
- `portal_access_enabled` (`boolean`, not null, default `false`) — **Admin toggle**: partner can log in to `/sales` only when `true`
- `can_view_student_details` (`boolean`, not null, default `false`) — **Admin toggle**: for high-volume (1000+) partners when Admin wants to grant full student conversion visibility
- `association_status` (`mysqlEnum('association_status', ['ACTIVE', 'PAUSED', 'WITHDRAWN'])`, not null, default `'ACTIVE'`)
- `withdrawn_at` (`datetime(3)` nullable), `withdrawal_reason` (`varchar(500)` nullable)
- `bank_account_holder` (`varchar(150)` nullable)
- `bank_name` (`varchar(150)` nullable)
- `bank_account_number` (`varchar(64)` nullable)
- `bank_ifsc_code` (`varchar(20)` nullable)
- `upi_id` (`varchar(100)` nullable)
- `bank_updated_at` (`datetime(3)` nullable)
- `created_at`, `updated_at`

### C. Extend `promo_referral_codes`
- `sales_agent_id` (`bigint unsigned`, nullable FK -> `sales_agents.id`, `ON DELETE SET NULL`)
- `coupon_category` (`mysqlEnum('coupon_category', ['PROMO', 'SALES'])`, default `'PROMO'`)
*(Allows `0` discount for tracking-only refer codes, or a student discount when configured by Admin.)*

### D. New Table: `sales_commissions` (Commission Ledger)
Created strictly when a student completes a `PAID` subscription order:
- `id` (PK)
- `sales_agent_id` (FK -> `sales_agents.id`)
- `student_user_id` (Unique FK -> `users.id`) — Guarantees 1 conversion commission per unique converted student
- `order_id` (Unique FK -> `orders.id`)
- `referral_code` (`varchar(32)`)
- `commission_amount_inr` (`int`) — Snapshot of `fixed_commission_inr` at payment time (can optionally be updated on `PENDING` rows if Admin chooses retroactive recalculation)
- `status` (`mysqlEnum('status', ['PENDING', 'PAID', 'CANCELLED'])`, default `'PENDING'`)
- `payout_id` (`bigint unsigned`, nullable FK -> `sales_payouts.id`)
- `earned_at` (`datetime(3)`)

### E. New Table: `sales_payouts` (Payment History Ledger)
Created when Admin marks commissions paid after direct bank/UPI transfer:
- `id` (PK)
- `sales_agent_id` (FK -> `sales_agents.id`)
- `amount_inr` (`int`)
- `converted_students_count` (`int`)
- `payment_method` (`mysqlEnum('payment_method', ['BANK_TRANSFER', 'UPI', 'CASH', 'OTHER'])`)
- `transaction_reference` (`varchar(120)`) — UTR / Bank Ref / UPI Ref No.
- `bank_details_snapshot` (`text`) — JSON snapshot (Account Holder, Masked Account No / IFSC / UPI)
- `notes` (`varchar(500)` nullable)
- `paid_by_admin_id` (FK -> `users.id`)
- `paid_at` (`datetime(3)`)
- `created_at` (`datetime(3)`)

---

## 3. Critical Client Business Rules

1. **Optional / Graduated Partner Portal Access:**
   - Default for new partners: `portal_access_enabled = false`. Admin shares referral code/link with them directly; Admin tracks everything in Admin Panel.
   - When Admin chooses to enable portal access (`portal_access_enabled = true`), a `SALES` login account is created/activated.
   - Unless `can_view_student_details = true` (intended for 1000+ major partners), the partner portal strictly shows **Converted Count & Commission Totals only (zero student PII)**.
2. **Withdrawing Partner Association Anytime (No Lifetime Lock-in):**
   - Admin can click **Withdraw Association** (or **Pause** temporarily) on any partner:
     - Immediately revokes partner's active sessions & disables `portal_access_enabled`.
     - Deactivates all `promo_referral_codes` linked to that partner (`is_active = false`) so future signups/checkouts no longer credit that partner.
     - Lets Admin choose what happens to unpaid `PENDING` commissions: keep payable for final settlement, or mark `CANCELLED`.
3. **Flexible Commission Rate Alteration (`₹20` ↔ `₹100`):**
   - Admin can update `fixed_commission_inr` at any time.
   - UI offers a clear toggle when changing the rate:
     - **"New Conversions Only"** (default — protects past rates), OR
     - **"Also Update All Unpaid (`PENDING`) Conversions"** (recalculates unsettled `PENDING` ledger rows; already `PAID` payout records stay untouched for financial accuracy).
4. **Paid-Only Commission Trigger:**
   - Free signups and demo plays yield `₹0` commission. Commission triggers only on `PAID` subscription orders (`order.referral_code_used || student.referred_by_code`), provided the partner's `association_status === 'ACTIVE'`.

---

## 4. Backend APIs (`backend/src/modules/sales/` & Auth)

### Auth & Middleware
- `backend/src/core/middleware/auth-guard.ts`:
  - Update `AuthenticatedUser.role` to `"STUDENT" | "ADMIN" | "SALES"`.
  - Add `requireSales`: verifies `req.user.role === "SALES"` **AND** checks live `sales_agents` row (`association_status === 'ACTIVE'` and `portal_access_enabled === true`).
- `backend/src/composition-root.ts`: Mount `/api/v1/sales`.

### Admin Endpoints (`requireAuth`, `requireAdmin`)
- `GET /api/v1/sales/agents` — All partners + live metrics (`convertedCount`, `registeredCount`, `fixedCommissionInr`, `portalAccessEnabled`, `canViewStudentDetails`, `associationStatus`, `totalEarnedInr`, `paidInr`, `pendingInr`, `hasBankDetails`, `referCode`).
- `POST /api/v1/sales/agents` — Onboard partner (`fullName`, `phone`, `email`, `territory`, `fixedCommissionInr`, `referCode`, `studentDiscount`, optional `portalAccessEnabled` + password).
- `PUT /api/v1/sales/agents/:id` — Edit profile, bank details (Admin can also enter/edit bank details if partner has no portal access!), toggle `portalAccessEnabled` / `canViewStudentDetails`, reset password, or update `fixedCommissionInr` (`applyToPending?: boolean`).
- `POST /api/v1/sales/agents/:id/association` — Change `association_status` (`ACTIVE` | `PAUSED` | `WITHDRAWN`), revoke sessions, deactivate referral codes, and optionally cancel `PENDING` commissions.
- `GET /api/v1/sales/agents/:id/students` — Admin drill-down (`Paid Converted` & `Registered / Unpaid` filter + CSV export).
- `POST /api/v1/sales/agents/:id/payouts` — Record bank/UPI transfer (UTR/ref, mode, amount) -> atomic insert into `sales_payouts` + update `sales_commissions` to `PAID`.
- `GET /api/v1/sales/agents/:id/payouts` & `GET /api/v1/sales/payouts` — Payout history ledger.

### Partner Portal Endpoints (`requireAuth`, `requireSales`)
- `GET /api/v1/sales/me/dashboard` — Refer code, shareable link, `fixedCommissionInr`, `convertedStudentsCount`, `registeredLeadsCount`, `totalCommissionInr`, `paidCommissionInr`, `pendingCommissionInr`.
- `GET /api/v1/sales/me/students` — Only returns student list if `agent.can_view_student_details === true`; otherwise returns `403 Forbidden` (preserving strict privacy by default).
- `GET /api/v1/sales/me/bank-details` & `PUT /api/v1/sales/me/bank-details` — Partner adds/updates Bank & UPI details.
- `GET /api/v1/sales/me/payouts` — Partner's payout history ledger.

---

## 5. Frontend UI Changes

1. **Role Routing** (`login/page.tsx`, `page.tsx`, `dashboard/page.tsx`): Redirect `SALES` users to `/sales` (only if `portalAccessEnabled` is active; otherwise show clear message at login).
2. **Partner Portal (`frontend/src/app/sales/page.tsx`):**
   - KPI Cards (Converted Count, Commission Rate, Total Earned, Paid vs Pending).
   - Refer Code & Shareable Link card (Copy + WhatsApp Share).
   - Bank & UPI Details form.
   - Commission Payment History table.
   - Conditional **Converted Students** tab shown *only* if `canViewStudentDetails === true` (for large 1000+ partners).
3. **Admin Panel Tab: `Sales Team & Payouts` (`frontend/src/app/admin/page.tsx`):**
   - KPI Cards + Partners Table with status badges (`ACTIVE` / `PAUSED` / `WITHDRAWN`), Portal Access badge, Bank Details indicator.
   - Onboard Partner modal (Portal access optional).
   - Edit Commission modal (includes **"New conversions only"** vs **"Update unpaid PENDING conversions too"** option).
   - Withdraw / Pause Association confirmation modal (with option to cancel or keep pending commissions).
   - View Converted Students modal + CSV export.
   - Pay Commission modal (shows saved Bank/UPI details, UTR input, updates both portals & saves history).

---

## 6. Verification Checklist
1. Apply Drizzle migration & verify `backend` (`npm run build`) + `frontend` (`npm run build`).
2. Test Partner **without** portal access (login blocked cleanly, Admin still tracks conversions & pays out using Admin-entered/saved bank details).
3. Test Partner **with** portal access: verify default hides all student PII (`can_view_student_details = false`), and toggling `can_view_student_details = true` unlocks student list.
4. Test Commission Rate change (`₹20` -> `₹100`) both ways (`new only` vs `update PENDING`).
5. Test **Withdraw Association**: confirms partner sessions killed immediately, refer code rejected at registration/checkout, and history intact.
