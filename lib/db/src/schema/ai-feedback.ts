import { pgTable, serial, integer, varchar, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { aiSolutionsTable } from "./ai-solutions";
import { submissionsTable } from "./submissions";

export const aiFeedbackTable = pgTable("ai_feedback", {
  id: serial("id").primaryKey(),
  aiSolutionId: integer("ai_solution_id").notNull().references(() => aiSolutionsTable.id, { onDelete: "cascade" }),
  submissionId: integer("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  rating: varchar("rating", { length: 20 }).notNull(),
  staffComment: text("staff_comment"),
  resolvedBy: varchar("resolved_by", { length: 100 }),
  ratedAt: timestamp("rated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAiFeedbackSchema = createInsertSchema(aiFeedbackTable).omit({ id: true, ratedAt: true });
export type InsertAiFeedback = z.infer<typeof insertAiFeedbackSchema>;
export type AiFeedback = typeof aiFeedbackTable.$inferSelect;
