import { pgTable, serial, varchar, integer, decimal, date, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const analyticsDailyTable = pgTable("analytics_daily", {
  id: serial("id").primaryKey(),
  branch: varchar("branch", { length: 100 }).notNull(),
  date: date("date").notNull(),
  totalSubmissions: integer("total_submissions").notNull().default(0),
  totalIncidents: integer("total_incidents").notNull().default(0),
  totalResolved: integer("total_resolved").notNull().default(0),
  avgProductScore: decimal("avg_product_score", { precision: 3, scale: 1 }),
  avgServiceScore: decimal("avg_service_score", { precision: 3, scale: 1 }),
  avgResolutionMins: integer("avg_resolution_mins"),
  aiUsefulCount: integer("ai_useful_count").notNull().default(0),
  aiGenericCount: integer("ai_generic_count").notNull().default(0),
  aiNotUsefulCount: integer("ai_not_useful_count").notNull().default(0),
  topIssueCategory: varchar("top_issue_category", { length: 100 }),
}, (t) => [uniqueIndex("analytics_daily_branch_date").on(t.branch, t.date)]);

export const insertAnalyticsDailySchema = createInsertSchema(analyticsDailyTable).omit({ id: true });
export type InsertAnalyticsDaily = z.infer<typeof insertAnalyticsDailySchema>;
export type AnalyticsDaily = typeof analyticsDailyTable.$inferSelect;
