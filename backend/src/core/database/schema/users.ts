import {
  mysqlTable,
  bigint,
  varchar,
  int,
  mysqlEnum,
  boolean,
  datetime,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const users = mysqlTable(
  "users",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    password_hash: varchar("password_hash", { length: 255 }).notNull(),
    raw_password: varchar("raw_password", { length: 255 }),
    full_name: varchar("full_name", { length: 150 }).notNull(),
    mobile_number: varchar("mobile_number", { length: 20 }).notNull(),
    class_grade: varchar("class_grade", { length: 50 }).notNull(),
    school_name: varchar("school_name", { length: 200 }).notNull(),
    city: varchar("city", { length: 100 }).notNull().default(""),
    state: varchar("state", { length: 100 }).notNull().default(""),
    preferred_language: varchar("preferred_language", { length: 32 }).notNull().default("en"),
    role: mysqlEnum("role", ["STUDENT", "ADMIN", "SALES"]).notNull().default("STUDENT"),
    is_active: boolean("is_active").notNull().default(true),
    referral_code: varchar("referral_code", { length: 32 }),
    referred_by_code: varchar("referred_by_code", { length: 32 }),
    reward_wallet_balance: int("reward_wallet_balance").notNull().default(0),
    email_verified_at: datetime("email_verified_at", { fsp: 3 }),
    mfa_secret_enc: varchar("mfa_secret_enc", { length: 255 }),
    created_at: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updated_at: datetime("updated_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    uniqueIndex("uq_users_email").on(table.email),
    uniqueIndex("uq_users_referral_code").on(table.referral_code),
    index("idx_users_mobile").on(table.mobile_number),
    index("idx_users_role_active").on(table.role, table.is_active),
  ]
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
