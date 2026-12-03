import {
  mysqlTable,
  bigint,
  varchar,
  int,
  boolean,
  datetime,
  mysqlEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./users";

/**
 * Sales Partners / Agents connected by Admin.
 * Portal access is optional and disabled by default unless Admin enables it.
 */
export const sales_agents = mysqlTable(
  "sales_agents",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    user_id: bigint("user_id", { mode: "number", unsigned: true }).references(
      () => users.id,
      { onDelete: "set null" }
    ),
    full_name: varchar("full_name", { length: 150 }).notNull(),
    email: varchar("email", { length: 255 }),
    phone: varchar("phone", { length: 20 }).notNull().default(""),
    territory: varchar("territory", { length: 120 }).notNull().default(""),
    fixed_commission_inr: int("fixed_commission_inr").notNull().default(20),
    portal_access_enabled: boolean("portal_access_enabled").notNull().default(false),
    can_view_student_details: boolean("can_view_student_details").notNull().default(false),
    association_status: mysqlEnum("association_status", ["ACTIVE", "PAUSED", "WITHDRAWN"])
      .notNull()
      .default("ACTIVE"),
    withdrawn_at: datetime("withdrawn_at", { fsp: 3 }),
    withdrawal_reason: varchar("withdrawal_reason", { length: 500 }),
    bank_account_holder: varchar("bank_account_holder", { length: 150 }),
    bank_name: varchar("bank_name", { length: 150 }),
    bank_account_number: varchar("bank_account_number", { length: 64 }),
    bank_ifsc_code: varchar("bank_ifsc_code", { length: 20 }),
    upi_id: varchar("upi_id", { length: 100 }),
    bank_updated_at: datetime("bank_updated_at", { fsp: 3 }),
    created_at: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updated_at: datetime("updated_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    uniqueIndex("uq_sales_agents_user").on(table.user_id),
    index("idx_sales_agents_status").on(table.association_status, table.portal_access_enabled),
  ]
);

export type SalesAgentModel = typeof sales_agents.$inferSelect;
export type NewSalesAgentModel = typeof sales_agents.$inferInsert;
