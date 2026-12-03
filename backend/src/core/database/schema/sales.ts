import {
  mysqlTable,
  bigint,
  varchar,
  int,
  datetime,
  text,
  mysqlEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./users";
import { sales_agents } from "./sales-agents";
import { orders } from "./monetization";

/**
 * Commission Payouts settled by Admin to Sales Partners (Permanent Payment History)
 */
export const sales_payouts = mysqlTable(
  "sales_payouts",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    sales_agent_id: bigint("sales_agent_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => sales_agents.id, { onDelete: "cascade" }),
    amount_inr: int("amount_inr").notNull(),
    converted_students_count: int("converted_students_count").notNull().default(0),
    payment_method: mysqlEnum("payment_method", ["BANK_TRANSFER", "UPI", "CASH", "OTHER"])
      .notNull()
      .default("BANK_TRANSFER"),
    transaction_reference: varchar("transaction_reference", { length: 120 }).notNull(),
    bank_details_snapshot: text("bank_details_snapshot"),
    notes: varchar("notes", { length: 500 }),
    paid_by_admin_id: bigint("paid_by_admin_id", { mode: "number", unsigned: true }).references(
      () => users.id,
      { onDelete: "set null" }
    ),
    paid_at: datetime("paid_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    created_at: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    index("idx_sales_payouts_agent_paid").on(table.sales_agent_id, table.paid_at),
  ]
);

/**
 * Per-Student Conversion Commissions (Generated strictly on PAID subscription)
 */
export const sales_commissions = mysqlTable(
  "sales_commissions",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    sales_agent_id: bigint("sales_agent_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => sales_agents.id, { onDelete: "cascade" }),
    student_user_id: bigint("student_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    order_id: bigint("order_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    referral_code: varchar("referral_code", { length: 32 }).notNull(),
    commission_amount_inr: int("commission_amount_inr").notNull(),
    status: mysqlEnum("status", ["PENDING", "PAID", "CANCELLED"])
      .notNull()
      .default("PENDING"),
    payout_id: bigint("payout_id", { mode: "number", unsigned: true }).references(
      () => sales_payouts.id,
      { onDelete: "set null" }
    ),
    earned_at: datetime("earned_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updated_at: datetime("updated_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    uniqueIndex("uq_sales_comm_student").on(table.student_user_id),
    uniqueIndex("uq_sales_comm_order").on(table.order_id),
    index("idx_sales_comm_agent_status").on(table.sales_agent_id, table.status),
  ]
);

export type SalesPayoutModel = typeof sales_payouts.$inferSelect;
export type SalesCommissionModel = typeof sales_commissions.$inferSelect;
