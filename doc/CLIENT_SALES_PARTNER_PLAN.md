# Sales Partner Program — Feature Overview & Business Goal

## 1. Clear Goal
The goal of the **Sales Partner Program** is to help the business grow student enrollments through trusted sales representatives while keeping commission tracking **100% transparent, automated, and secure**:
- **For the Admin / Business Owner:** Onboard sales partners, give each partner a unique referral code and link, see exactly which students converted into paid subscribers through each partner, and settle commissions smoothly with a permanent payment history.
- **For the Sales Partner:** Share a personal link or referral code, view live conversion counts and total commission earned, add bank/UPI details for direct payouts, and track every payment received — **without exposing any private student details**.

---

## 2. How the System Works (Step-by-Step)

1. **Admin Connects a Sales Partner**
   - From the Admin Panel, the admin creates a dedicated Sales Partner account (with Name, Phone, Email, City/Zone, Login Password, and a **Fixed Commission per Converted Student**).
2. **Partner Receives a Unique Refer Code & Shareable Link**
   - Every sales partner automatically gets a personal referral code (e.g., `RAHUL15`) and a ready-to-share signup link (e.g., `https://yourdomain.com/register?ref=RAHUL15`).
   - Optional student discount: Admin can choose whether the partner's code also gives students a discount at checkout or works purely as a tracking code.
3. **Students Sign Up & Upgrade to Paid Subscription**
   - When a student registers using the partner's link or enters their referral code at signup or checkout, the student is permanently linked to that sales partner.
   - **Important Rule:** Free signups or demo gameplay do **not** generate a commission. Commission is credited **only when the student actually buys a paid subscription**.
4. **Live Tracking (Different Views for Admin vs. Sales Partner)**
   - **Admin View:** Complete visibility — sees every converted student's details, plan purchased, amount paid, and commission earned.
   - **Sales Partner View (Privacy-Protected):** Sees **only numbers and totals** (how many students converted and how much commission is earned/paid/pending) — **no student names, phone numbers, emails, or school details are ever shown**.
5. **Bank / UPI Setup & Commission Payouts**
   - The sales partner enters their Bank Account or UPI details inside their own dashboard.
   - Once the admin transfers the commission to that bank account/UPI, the admin marks the payout as paid with the transaction reference (UTR). Both dashboards update immediately, and a permanent **Payment History** record is saved.

---

## 3. Features for the Sales Partner (Partner Portal)

Each sales partner gets their own dedicated login dashboard (accessible on both desktop and mobile):

- **Referral Code & 1-Click Share Card**
  - View their personal referral code and shareable registration link.
  - Copy the link/code in one click or share directly via WhatsApp.
- **Live Earnings & Conversion Counter (Privacy-First)**
  - **Students Converted:** Total number of students who purchased a subscription using their code *(count only — zero student personal details displayed)*.
  - **Fixed Commission Rate:** Clearly shows the fixed ₹ amount earned per paid student.
  - **Total Commission Earned (₹):** Automatic calculation based on paid conversions.
  - **Paid vs. Pending Commission (₹):** Clearly separates money already transferred vs. balance pending payout.
- **Bank Account & UPI Details Section**
  - Simple form where the sales partner can add or update:
    - Account Holder Name
    - Bank Name
    - Bank Account Number
    - IFSC Code
    - UPI ID *(optional)*
  - Admin sees these saved details when ready to transfer the commission.
- **Commission Payment History**
  - Clean statement showing every payout received from the admin:
    - Payment Date
    - Amount Paid (`₹`)
    - Number of Converted Students Covered
    - Payment Mode (`Bank Transfer` / `UPI`)
    - Transaction Reference / UTR Number
    - Payment Status (`Paid`) & Remarks

---

## 4. Features for the Admin (Admin Control Center)

A new **Sales Team & Payouts** section inside the existing Admin Panel:

- **Summary Overview Cards**
  - Quick view of **Total Sales Partners**, **Total Paid Student Conversions**, **Total Commission Earned**, **Pending Commission to Pay**, and **Total Commission Paid**.
- **Add & Manage Sales Partners**
  - Create new sales partner accounts, assign/edit their referral code, set their fixed commission per student, activate/deactivate accounts, or reset passwords anytime.
- **Converted Student Tracking (Full Drill-Down)**
  - Click on any sales partner to view the exact list of students converted by them:
    - Student Name, Mobile Number, Email, Class, School, and City
    - Signup Date & Payment Date
    - Subscription Plan Purchased & Amount Paid (`₹`)
    - Commission Earned (`₹`) & Payout Status (`Pending` / `Paid`)
  - Includes a filter to check students who registered with the code but haven't purchased yet, plus **Download CSV** report export.
- **Direct Payout Settlement & Payment History**
  - View the sales partner's saved Bank Account / IFSC / UPI details right inside the payout screen.
  - After transferring money via bank/UPI, click **Mark Commission Paid**, enter the UTR / Transaction Reference number and payment mode, and confirm.
  - Automatically settles the pending commission balance to zero (or remaining balance), updates the sales partner's account instantly, and logs the transaction in both Admin and Sales Partner **Payment History**.

---

## 5. Key Safeguards, Admin Rights & Business Rules

- **Admin Controls Partner Portal Access (No Forced Access):** Not every sales partner gets login access automatically. By default, Admin can track everything internally without giving dashboard login. For large partners (e.g., 1,000+ subscriptions), Admin can enable **Portal Access** and grant full tracking permissions anytime with one click.
- **No Lifetime Lock-In (Withdraw Association Anytime):** Admin retains complete right and flexibility to **Pause or Withdraw** a partner's association at any time. Withdrawing instantly revokes their portal login and deactivates their referral code/link for future signups.
- **Alter Commission Rate Anytime (`₹20` ↔ `₹100`):** Admin can increase or decrease any partner's per-student commission rate at any time — with the option to apply the new rate to **future conversions only** or also recalculate **unpaid pending conversions** (already completed payout receipts remain permanently recorded).
- **Pay Only on Real Revenue:** Free registrations or demo plays never earn commission — commission triggers strictly after verified paid subscription checkout.
- **No Double Counting:** Each converted student counts once toward the sales partner's fixed conversion commission (renewals or duplicate clicks won't double-credit).
- **Student Data Privacy:** By default, sales partners with portal access see only conversion counts and earnings totals without any student personal data (unless Admin explicitly grants extended visibility for a major partner).
- **Full Financial Audit Trail:** Every commission earned and every payout settled (with bank snapshot and UTR reference) is permanently recorded for accounting and reconciliation.
