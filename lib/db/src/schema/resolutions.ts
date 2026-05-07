import { pgTable, serial, integer, varchar, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { submissionsTable } from "./submissions";

export const resolutionsTable = pgTable("resolutions", {
  id: serial("id").primaryKey(),
  submissionId: integer("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  resolvedBy: varchar("resolved_by", { length: 100 }),
  resolutionNote: text("resolution_note"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertResolutionSchema = createInsertSchema(resolutionsTable).omit({ id: true, resolvedAt: true });
export type InsertResolution = z.infer<typeof insertResolutionSchema>;
export type Resolution = typeof resolutionsTable.$inferSelect;
