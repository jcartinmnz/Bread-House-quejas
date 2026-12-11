import { pgTable, serial, varchar, integer, boolean, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const submissionsTable = pgTable("submissions", {
  id: serial("id").primaryKey(),
  branch: varchar("branch", { length: 100 }).notNull(),
  tableNumber: varchar("table_number", { length: 20 }),
  frequency: varchar("frequency", { length: 50 }).notNull(),
  scoreProduct: integer("score_product").notNull(),
  scoreService: integer("score_service").notNull(),
  waitAcceptable: boolean("wait_acceptable").notNull(),
  suggestion: text("suggestion").notNull(),
  whatsappPhone: varchar("whatsapp_phone", { length: 30 }),
  isIncident: boolean("is_incident").notNull().default(false),
  sessionOrder: integer("session_order").notNull().default(0),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSubmissionSchema = createInsertSchema(submissionsTable).omit({ id: true, submittedAt: true });
export type InsertSubmission = z.infer<typeof insertSubmissionSchema>;
export type Submission = typeof submissionsTable.$inferSelect;
