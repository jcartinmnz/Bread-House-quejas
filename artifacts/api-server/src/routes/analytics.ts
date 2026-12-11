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
import { inArray } from "drizzle-orm";
import { generateReportRecommendations, type ReportBranchInput } from "../lib/ai-solutions";
import {
  buildReportPdf,
  type ReportBranchSection,
  type ReportComplaint,
} from "../lib/pdf-report";
import { logger } from "../lib/logger";

const router: IRouter = Router();

function fmtDateCR(d: Date): string {
  const cr = new Date(d.getTime() - 6 * 60 * 60 * 1000);
  const dd = String(cr.getUTCDate()).padStart(2, "0");
  const mm = String(cr.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${cr.getUTCFullYear()}`;
}

router.get("/analytics/daily", async (req, res): Promise<void> => {
  const branch = (req.query.branch as string) || null;
  const from   = (req.query.from   as string) || null;
  const to     = (req.query.to     as string) || null;

  const conditions = [];
  if (branch) conditions.push(eq(analyticsDailyTable.branch, branch));
  if (from)   conditions.push(gte(analyticsDailyTable.date, from));
  if (to)     conditions.push(lte(analyticsDailyTable.date, to));

  const rows = await db
    .select()
    .from(analyticsDailyTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(analyticsDailyTable.date);

  res.json(rows);
});

router.get("/analytics/branch-daily", async (req, res): Promise<void> => {
  const branch = (req.query.branch as string) || null;
  const from   = (req.query.from   as string) || null;
  const to     = (req.query.to     as string) || null;

  const conditions = [];
  if (branch) conditions.push(eq(submissionsTable.branch, branch));
  if (from)   conditions.push(gte(submissionsTable.submittedAt, new Date(from)));
  if (to) {
    const toEnd = new Date(to);
    toEnd.setHours(23, 59, 59, 999);
    conditions.push(lte(submissionsTable.submittedAt, toEnd));
  }

  const day = sql<string>`to_char(${submissionsTable.submittedAt} AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD')`;

  const rows = await db
    .select({
      branch: submissionsTable.branch,
      day,
      total: sql<number>`count(*)`,
      avgProduct: sql<number>`avg(${submissionsTable.scoreProduct})`,
      avgService: sql<number>`avg(${submissionsTable.scoreService})`,
      incidents: sql<number>`sum(case when ${submissionsTable.isIncident} then 1 else 0 end)`,
      waitOk: sql<number>`sum(case when ${submissionsTable.waitAcceptable} then 1 else 0 end)`,
    })
    .from(submissionsTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .groupBy(submissionsTable.branch, day)
    .orderBy(day);

  res.json(
    rows.map((r) => {
      const ap = r.avgProduct != null ? Number(r.avgProduct) : null;
      const as = r.avgService != null ? Number(r.avgService) : null;
      const avgScore = ap != null && as != null ? (ap + as) / 2 : ap ?? as;
      return {
        branch: r.branch,
        date: r.day,
        total: Number(r.total),
        avgProduct: ap,
        avgService: as,
        avgScore,
        incidents: Number(r.incidents),
        waitOk: Number(r.waitOk),
      };
    }),
  );
});

router.get("/analytics/issues", async (req, res): Promise<void> => {
  const query = GetAnalyticsIssuesQueryParams.safeParse(req.query);
  const days = query.success && query.data.days ? Number(query.data.days) : 90;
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
  const days = query.success && query.data.days ? Number(query.data.days) : 90;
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
  const params = query.success ? query.data : {};
  const branch = params.branch;
  const from = (req.query.from as string) || null;
  const to = (req.query.to as string) || null;

  const submissionConditions = [];
  if (branch) submissionConditions.push(eq(submissionsTable.branch, branch));
  if (from) submissionConditions.push(gte(submissionsTable.submittedAt, new Date(from)));
  if (to) submissionConditions.push(lte(submissionsTable.submittedAt, new Date(to)));

  const [counts] = await db
    .select({
      total: sql<number>`count(*)`,
      incidents: sql<number>`sum(case when ${submissionsTable.isIncident} then 1 else 0 end)`,
      avgProduct: sql<number>`avg(${submissionsTable.scoreProduct})`,
      avgService: sql<number>`avg(${submissionsTable.scoreService})`,
      waitAcceptable: sql<number>`sum(case when ${submissionsTable.waitAcceptable} then 1 else 0 end)`,
    })
    .from(submissionsTable)
    .where(submissionConditions.length ? and(...submissionConditions) : undefined);

  const resolvedConditions = [];
  if (branch) resolvedConditions.push(eq(submissionsTable.branch, branch));
  if (from) resolvedConditions.push(gte(resolutionsTable.resolvedAt, new Date(from)));
  if (to) resolvedConditions.push(lte(resolutionsTable.resolvedAt, new Date(to)));

  const [resolvedCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(resolutionsTable)
    .innerJoin(submissionsTable, eq(submissionsTable.id, resolutionsTable.submissionId))
    .where(resolvedConditions.length ? and(...resolvedConditions) : undefined);

  const avgProduct = counts?.avgProduct ? Number(counts.avgProduct) : null;
  const avgService = counts?.avgService ? Number(counts.avgService) : null;
  const avgScore =
    avgProduct && avgService ? (avgProduct + avgService) / 2 : avgProduct ?? avgService;
  const totalNum = Number(counts?.total ?? 0);
  const waitAcceptableRate = totalNum > 0
    ? (Number(counts?.waitAcceptable ?? 0) / totalNum) * 100
    : null;

  res.json({
    totalSubmissions: totalNum,
    totalIncidents: Number(counts?.incidents ?? 0),
    totalResolved: Number(resolvedCount?.count ?? 0),
    avgScore: avgScore ?? null,
    avgScoreProduct: avgProduct,
    avgScoreService: avgService,
    waitAcceptableRate,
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

router.get("/analytics/export-pdf", async (req, res): Promise<void> => {
  try {
    const { branch, from, to } = req.query as Record<string, string>;

    const conditions = [];
    if (branch) conditions.push(eq(submissionsTable.branch, branch));
    if (from) conditions.push(gte(submissionsTable.submittedAt, new Date(from)));
    if (to) {
      const toEnd = new Date(to);
      toEnd.setHours(23, 59, 59, 999);
      conditions.push(lte(submissionsTable.submittedAt, toEnd));
    }

    const rows = await db
      .select({ submission: submissionsTable, resolution: resolutionsTable })
      .from(submissionsTable)
      .leftJoin(resolutionsTable, eq(resolutionsTable.submissionId, submissionsTable.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(submissionsTable.branch, desc(submissionsTable.submittedAt));

    // Tags por submission
    const ids = rows.map((r) => r.submission.id);
    const tagsById = new Map<number, string[]>();
    if (ids.length) {
      const tagRows = await db
        .select({ submissionId: issueTagsTable.submissionId, tag: issueTagsTable.tag })
        .from(issueTagsTable)
        .where(inArray(issueTagsTable.submissionId, ids));
      for (const t of tagRows) {
        const arr = tagsById.get(t.submissionId) ?? [];
        arr.push(t.tag);
        tagsById.set(t.submissionId, arr);
      }
    }

    // Agrupar por sucursal
    const byBranch = new Map<string, ReportComplaint[]>();
    for (const r of rows) {
      const s = r.submission;
      const res2 = r.resolution;
      const complaint: ReportComplaint = {
        id: s.id,
        tableNumber: s.tableNumber,
        frequency: s.frequency,
        scoreProduct: s.scoreProduct,
        scoreService: s.scoreService,
        waitAcceptable: s.waitAcceptable,
        suggestion: s.suggestion,
        isIncident: s.isIncident,
        submittedAt: s.submittedAt,
        tags: tagsById.get(s.id) ?? [],
        resolvedBy: res2?.resolvedBy ?? null,
        resolutionNote: res2?.resolutionNote ?? null,
        resolvedAt: res2?.resolvedAt ?? null,
      };
      const arr = byBranch.get(s.branch) ?? [];
      arr.push(complaint);
      byBranch.set(s.branch, arr);
    }

    const sections: ReportBranchSection[] = [];
    const aiInput: ReportBranchInput[] = [];
    let gProd = 0, gServ = 0, gCount = 0, gInc = 0, gResolved = 0;

    for (const [branchName, complaints] of [...byBranch.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const total = complaints.length;
      const incidents = complaints.filter((c) => c.isIncident).length;
      const resolved = complaints.filter((c) => c.resolvedAt != null).length;
      const waitOk = complaints.filter((c) => c.waitAcceptable).length;
      const sumP = complaints.reduce((a, c) => a + c.scoreProduct, 0);
      const sumS = complaints.reduce((a, c) => a + c.scoreService, 0);
      const avgProduct = total ? sumP / total : null;
      const avgService = total ? sumS / total : null;
      const waitOkRate = total ? (waitOk / total) * 100 : null;

      gProd += sumP; gServ += sumS; gCount += total; gInc += incidents; gResolved += resolved;

      sections.push({ branch: branchName, total, incidents, resolved, avgProduct, avgService, waitOkRate, complaints });
      aiInput.push({
        branch: branchName,
        total,
        incidents,
        avgProduct,
        avgService,
        waitOkRate,
        comments: complaints
          .filter((c) => c.suggestion?.trim() || c.isIncident)
          .map((c) => ({
            text: c.suggestion?.trim() || "(sin comentario)",
            scoreProduct: c.scoreProduct,
            scoreService: c.scoreService,
            isIncident: c.isIncident,
            tags: c.tags,
          })),
      });
    }

    const periodLabel =
      from || to
        ? `${from ? fmtDateCR(new Date(from)) : "inicio"} — ${to ? fmtDateCR(new Date(to)) : "hoy"}`
        : "Todo el histórico";

    const recommendations = await generateReportRecommendations({ periodLabel, branches: aiInput });

    const pdfBytes = await buildReportPdf({
      periodLabel,
      branchFilterLabel: branch || "Todas las sucursales",
      generatedAtLabel: fmtDateCR(new Date()),
      totalSubmissions: gCount,
      totalIncidents: gInc,
      totalResolved: gResolved,
      avgProduct: gCount ? gProd / gCount : null,
      avgService: gCount ? gServ / gCount : null,
      sections,
      recommendations,
    });

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="breadhouse-reporte-quejas-${stamp}.pdf"`,
    );
    res.send(Buffer.from(pdfBytes));
  } catch (err) {
    logger.error({ err }, "Failed to generate PDF report");
    res.status(500).json({ error: "No se pudo generar el reporte PDF" });
  }
});

export default router;
