import { pgTable, serial, integer, text, varchar, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { submissionsTable } from "./submissions";

export const aiSolutionsTable = pgTable("ai_solutions", {
  id: serial("id").primaryKey(),
  submissionId: integer("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  solutionText: text("solution_text").notNull(),
  modelUsed: varchar("model_used", { length: 50 }).notNull().default("claude-sonnet-4-5"),
  promptTokens: integer("prompt_tokens"),
  completionTokens: integer("completion_tokens"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAiSolutionSchema = createInsertSchema(aiSolutionsTable).omit({ id: true, generatedAt: true });
export type InsertAiSolution = z.infer<typeof insertAiSolutionSchema>;
export type AiSolution = typeof aiSolutionsTable.$inferSelect;
