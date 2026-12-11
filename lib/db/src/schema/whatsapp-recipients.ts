import { pgTable, serial, varchar, boolean, text, timestamp } from "drizzle-orm/pg-core";

// People who receive WhatsApp alerts for new incidents.
// allBranches=true: every restaurant; otherwise only the ones listed in `branches`.
export const whatsappRecipientsTable = pgTable("whatsapp_recipients", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  role: varchar("role", { length: 60 }).notNull(),
  allBranches: boolean("all_branches").notNull().default(true),
  branches: text("branches").array().notNull().default([]),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type WhatsappRecipient = typeof whatsappRecipientsTable.$inferSelect;
