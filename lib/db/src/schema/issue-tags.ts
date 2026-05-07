import { pgTable, serial, integer, varchar, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { submissionsTable } from "./submissions";

export const issueTagsTable = pgTable("issue_tags", {
  id: serial("id").primaryKey(),
  submissionId: integer("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  tag: varchar("tag", { length: 100 }).notNull(),
  autoTagged: boolean("auto_tagged").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertIssueTagSchema = createInsertSchema(issueTagsTable).omit({ id: true, createdAt: true });
export type InsertIssueTag = z.infer<typeof insertIssueTagSchema>;
export type IssueTag = typeof issueTagsTable.$inferSelect;
