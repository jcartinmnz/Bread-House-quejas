import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, resolutionsTable, submissionsTable, analyticsDailyTable } from "@workspace/db";
import { CreateResolutionBody } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/resolutions", async (req, res): Promise<void> => {
  const parsed = CreateResolutionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { submissionId, resolvedBy, resolutionNote } = parsed.data;

  const [submission] = await db
    .select()
    .from(submissionsTable)
    .where(eq(submissionsTable.id, submissionId));

  if (!submission) {
    res.status(404).json({ error: "Submission not found" });
    return;
  }

  const [resolution] = await db
    .insert(resolutionsTable)
    .values({ submissionId, resolvedBy: resolvedBy ?? null, resolutionNote: resolutionNote ?? null })
    .returning();

  const today = new Date().toISOString().split("T")[0];
  const branch = submission.branch;

  await db
    .insert(analyticsDailyTable)
    .values({
      branch,
      date: today,
      totalSubmissions: 0,
      totalIncidents: 0,
      totalResolved: 1,
      aiUsefulCount: 0,
      aiGenericCount: 0,
      aiNotUsefulCount: 0,
    })
    .onConflictDoUpdate({
      target: [analyticsDailyTable.branch, analyticsDailyTable.date],
      set: { totalResolved: sql`${analyticsDailyTable.totalResolved} + 1` },
    });

  res.status(201).json({
    id: resolution.id,
    submissionId: resolution.submissionId,
    resolvedBy: resolution.resolvedBy,
    resolutionNote: resolution.resolutionNote,
    resolvedAt: resolution.resolvedAt,
  });
});

export default router;
