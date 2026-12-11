import { Router, type IRouter } from "express";
import { and, eq, gte, lte, sql, desc } from "drizzle-orm";
import {
  db,
  analyticsDailyTable,
  issueTagsTable,
  aiFeedbackTable,
  submissionsTable,
  resolutionsTable,
} from "@workspace/db";
import {
  GetAnalyticsDailyQueryParams,
  GetAnalyticsIssuesQueryParams,
  GetAnalyticsAiPerformanceQueryParams,
  GetAnalyticsSummaryQueryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/analytics/daily", async (req, res): Promise<void> => {
  // Query-string dates arrive as text: convert them before validating.
  const toDate = (v: unknown) => (typeof v === "string" && v ? new Date(v) : undefined);
  const query = GetAnalyticsDailyQueryParams.safeParse({
    ...req.query,
    from: toDate(req.query.from),
    to: toDate(req.query.to),
  });
  const params = query.success ? query.data : {};
  const toDay = (d: Date) => d.toISOString().slice(0, 10);

  const conditions = [];
  if (params.branch) {
    conditions.push(eq(analyticsDailyTable.branch, params.branch));
  }
  if (params.from) {
    conditions.push(gte(analyticsDailyTable.date, toDay(params.from)));
  }
  if (params.to) {
    conditions.push(lte(analyticsDailyTable.date, toDay(params.to)));
  }

  const rows = await db
    .select()
    .from(analyticsDailyTable)
    .where(conditions.length ? and(...conditions) : undefined);

  res.json(rows);
});

router.get("/analytics/issues", async (req, res): Promise<void> => {
  const query = GetAnalyticsIssuesQueryParams.safeParse(req.query);
  const days = query.success && query.data.days ? Number(query.data.days) : 30;
  const branch = query.success ? query.data.branch : undefined;

  const since = new Date();
  since.setDate(since.getDate() - days);

  const submissionConditions = [
    gte(submissionsTable.submittedAt, since),
    eq(submissionsTable.isIncident, true),
  ];
  if (branch) {
    submissionConditions.push(eq(submissionsTable.branch, branch));
  }

  const tagCounts = await db
    .select({
      tag: issueTagsTable.tag,
      count: sql<number>`count(*)`,
    })
    .from(issueTagsTable)
    .innerJoin(submissionsTable, eq(submissionsTable.id, issueTagsTable.submissionId))
    .where(and(...submissionConditions))
    .groupBy(issueTagsTable.tag)
    .orderBy(desc(sql`count(*)`));

  res.json(tagCounts.map((r) => ({ tag: r.tag, count: Number(r.count) })));
});

router.get("/analytics/ai-performance", async (req, res): Promise<void> => {
  const query = GetAnalyticsAiPerformanceQueryParams.safeParse(req.query);
  const days = query.success && query.data.days ? Number(query.data.days) : 30;
  const branch = query.success ? query.data.branch : undefined;

  const since = new Date();
  since.setDate(since.getDate() - days);

  const submissionConditions = [gte(submissionsTable.submittedAt, since)];
  if (branch) {
    submissionConditions.push(eq(submissionsTable.branch, branch));
  }

  const ratings = await db
    .select({
      rating: aiFeedbackTable.rating,
      count: sql<number>`count(*)`,
    })
    .from(aiFeedbackTable)
    .innerJoin(submissionsTable, eq(submissionsTable.id, aiFeedbackTable.submissionId))
    .where(and(...submissionConditions))
    .groupBy(aiFeedbackTable.rating);

  const result = { useful: 0, generic: 0, notUseful: 0, partiallyUseful: 0, total: 0 };
  for (const r of ratings) {
    const n = Number(r.count);
    result.total += n;
    if (r.rating === "USEFUL") result.useful = n;
    else if (r.rating === "GENERIC") result.generic = n;
    else if (r.rating === "NOT_USEFUL") result.notUseful = n;
    else if (r.rating === "PARTIALLY_USEFUL") result.partiallyUseful = n;
  }

  res.json(result);
});

router.get("/analytics/summary", async (req, res): Promise<void> => {
  const query = GetAnalyticsSummaryQueryParams.safeParse(req.query);
  const branch = query.success ? query.data.branch : undefined;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const submissionConditions = [gte(submissionsTable.submittedAt, todayStart)];
  if (branch) {
    submissionConditions.push(eq(submissionsTable.branch, branch));
  }

  const [counts] = await db
    .select({
      total: sql<number>`count(*)`,
      incidents: sql<number>`sum(case when ${submissionsTable.isIncident} then 1 else 0 end)`,
      avgProduct: sql<number>`avg(${submissionsTable.scoreProduct})`,
      avgService: sql<number>`avg(${submissionsTable.scoreService})`,
    })
    .from(submissionsTable)
    .where(and(...submissionConditions));

  const resolvedConditions = [gte(resolutionsTable.resolvedAt, todayStart)];

  const [resolvedCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(resolutionsTable)
    .innerJoin(submissionsTable, eq(submissionsTable.id, resolutionsTable.submissionId))
    .where(
      and(
        ...resolvedConditions,
        ...(branch ? [eq(submissionsTable.branch, branch)] : []),
      ),
    );

  const avgProduct = counts?.avgProduct ? Number(counts.avgProduct) : null;
  const avgService = counts?.avgService ? Number(counts.avgService) : null;
  const avgScore =
    avgProduct && avgService ? (avgProduct + avgService) / 2 : avgProduct ?? avgService;

  res.json({
    totalSubmissions: Number(counts?.total ?? 0),
    totalIncidents: Number(counts?.incidents ?? 0),
    totalResolved: Number(resolvedCount?.count ?? 0),
    avgScore: avgScore ?? null,
  });
});

router.get("/analytics/export", async (req, res): Promise<void> => {
  const { branch, from, to } = req.query as Record<string, string>;

  const conditions = [];
  if (branch) conditions.push(eq(submissionsTable.branch, branch));
  if (from) conditions.push(gte(submissionsTable.submittedAt, new Date(from)));
  if (to) conditions.push(lte(submissionsTable.submittedAt, new Date(to)));

  const rows = await db
    .select({ submission: submissionsTable, resolution: resolutionsTable })
    .from(submissionsTable)
    .leftJoin(resolutionsTable, eq(resolutionsTable.submissionId, submissionsTable.id))
    .where(conditions.length ? and(...conditions) : undefined);

  const headers = [
    "id", "branch", "table_number", "frequency", "score_product", "score_service",
    "wait_acceptable", "suggestion", "is_incident", "session_order", "submitted_at",
    "resolved_by", "resolution_note", "resolved_at",
  ];

  const csvLines = [
    headers.join(","),
    ...rows.map((r) => {
      const s = r.submission;
      const res2 = r.resolution;
      return [
        s.id, `"${s.branch}"`, `"${s.tableNumber ?? ""}"`, `"${s.frequency}"`,
        s.scoreProduct, s.scoreService, s.waitAcceptable,
        `"${s.suggestion.replace(/"/g, '""')}"`, s.isIncident, s.sessionOrder,
        s.submittedAt.toISOString(),
        `"${res2?.resolvedBy ?? ""}"`, `"${(res2?.resolutionNote ?? "").replace(/"/g, '""')}"`,
        res2?.resolvedAt?.toISOString() ?? "",
      ].join(",");
    }),
  ];

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="breadhouse-export.csv"`);
  res.send(csvLines.join("\n"));
});

export default router;
