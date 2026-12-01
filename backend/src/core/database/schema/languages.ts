import {
  mysqlTable,
  bigint,
  varchar,
  int,
  boolean,
  datetime,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const languages = mysqlTable(
  "languages",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    code: varchar("code", { length: 32 }).notNull(),
    display_order: int("display_order").notNull().default(0),
    is_active: boolean("is_active").notNull().default(true),
    created_at: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updated_at: datetime("updated_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    uniqueIndex("uq_languages_code").on(table.code),
    index("idx_languages_order").on(table.display_order),
    index("idx_languages_active").on(table.is_active),
  ]
);

export type LanguageModel = typeof languages.$inferSelect;
export type NewLanguageModel = typeof languages.$inferInsert;
