import { Router, type IRouter } from "express";
import { eq, asc, isNull } from "drizzle-orm";
import { db, submissionsTable, aiSolutionsTable, resolutionsTable, aiFeedbackTable, issueTagsTable } from "@workspace/db";
import { GetIncidentsQueryParams, GetIncidentParams } from "@workspace/api-zod";

const router: IRouter = Router();

async function buildIncident(submission: typeof submissionsTable.$inferSelect, resolved: boolean) {
  const [aiSolution] = await db
    .select()
    .from(aiSolutionsTable)
    .where(eq(aiSolutionsTable.submissionId, submission.id))
    .limit(1);

  const tags = await db
    .select({ tag: issueTagsTable.tag })
    .from(issueTagsTable)
    .where(eq(issueTagsTable.submissionId, submission.id));

  return {
    id: submission.id,
    branch: submission.branch,
    tableNumber: submission.tableNumber,
    frequency: submission.frequency,
    scoreProduct: submission.scoreProduct,
    scoreService: submission.scoreService,
    waitAcceptable: submission.waitAcceptable,
    suggestion: submission.suggestion,
    sessionOrder: submission.sessionOrder,
    submittedAt: submission.submittedAt,
    isResolved: resolved,
    aiSolution: aiSolution
      ? {
          id: aiSolution.id,
          solutionText: aiSolution.solutionText,
          modelUsed: aiSolution.modelUsed,
          generatedAt: aiSolution.generatedAt,
        }
      : null,
    tags: tags.map((t) => t.tag),
  };
}

router.get("/incidents", async (req, res): Promise<void> => {
  const queryParams = GetIncidentsQueryParams.safeParse(req.query);
  const branch = queryParams.success ? queryParams.data.branch : undefined;

  const allIncidents = await db
    .select({ submission: submissionsTable, resolution: resolutionsTable })
    .from(submissionsTable)
    .leftJoin(resolutionsTable, eq(resolutionsTable.submissionId, submissionsTable.id))
    .where(
      eq(submissionsTable.isIncident, true),
    )
    .orderBy(asc(submissionsTable.sessionOrder));

  const filtered = branch
    ? allIncidents.filter((r) => r.submission.branch.toLowerCase() === branch.toLowerCase())
    : allIncidents;

  const incidents = await Promise.all(
    filtered.map((r) => buildIncident(r.submission, r.resolution !== null)),
  );

  res.json(incidents);
});

router.get("/incidents/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetIncidentParams.safeParse({ id: raw });
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [row] = await db
    .select({ submission: submissionsTable, resolution: resolutionsTable })
    .from(submissionsTable)
    .leftJoin(resolutionsTable, eq(resolutionsTable.submissionId, submissionsTable.id))
    .where(eq(submissionsTable.id, params.data.id));

  if (!row) {
    res.status(404).json({ error: "Incident not found" });
    return;
  }

  const base = await buildIncident(row.submission, row.resolution !== null);

  const [feedbackRow] = row.resolution
    ? await db
        .select()
        .from(aiFeedbackTable)
        .where(eq(aiFeedbackTable.submissionId, row.submission.id))
        .limit(1)
    : [null];

  res.json({
    ...base,
    resolution: row.resolution
      ? {
          id: row.resolution.id,
          submissionId: row.resolution.submissionId,
          resolvedBy: row.resolution.resolvedBy,
          resolutionNote: row.resolution.resolutionNote,
          resolvedAt: row.resolution.resolvedAt,
        }
      : null,
    aiFeedback: feedbackRow
      ? {
          id: feedbackRow.id,
          aiSolutionId: feedbackRow.aiSolutionId,
          submissionId: feedbackRow.submissionId,
          rating: feedbackRow.rating,
          staffComment: feedbackRow.staffComment,
          resolvedBy: feedbackRow.resolvedBy,
          ratedAt: feedbackRow.ratedAt,
        }
      : null,
  });
});

export default router;
