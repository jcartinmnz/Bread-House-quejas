import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db, aiFeedbackTable, aiSolutionsTable, submissionsTable, analyticsDailyTable } from "@workspace/db";
import { CreateAiFeedbackBody } from "@workspace/api-zod";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

router.post("/ai-feedback", async (req, res): Promise<void> => {
  const parsed = CreateAiFeedbackBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { aiSolutionId, submissionId, rating, staffComment, resolvedBy } = parsed.data;

  const [feedback] = await db
    .insert(aiFeedbackTable)
    .values({
      aiSolutionId,
      submissionId,
      rating,
      staffComment: staffComment ?? null,
      resolvedBy: resolvedBy ?? null,
    })
    .returning();

  const [submission] = await db
    .select()
    .from(submissionsTable)
    .where(eq(submissionsTable.id, submissionId));

  if (submission) {
    const today = new Date().toISOString().split("T")[0];
    const branch = submission.branch;

    const ratingField =
      rating === "USEFUL"
        ? { aiUsefulCount: sql`${analyticsDailyTable.aiUsefulCount} + 1` }
        : rating === "GENERIC"
          ? { aiGenericCount: sql`${analyticsDailyTable.aiGenericCount} + 1` }
          : rating === "NOT_USEFUL"
            ? { aiNotUsefulCount: sql`${analyticsDailyTable.aiNotUsefulCount} + 1` }
            : {};

    if (Object.keys(ratingField).length > 0) {
      await db
        .insert(analyticsDailyTable)
        .values({
          branch,
          date: today,
          totalSubmissions: 0,
          totalIncidents: 0,
          totalResolved: 0,
          aiUsefulCount: rating === "USEFUL" ? 1 : 0,
          aiGenericCount: rating === "GENERIC" ? 1 : 0,
          aiNotUsefulCount: rating === "NOT_USEFUL" ? 1 : 0,
        })
        .onConflictDoUpdate({
          target: [analyticsDailyTable.branch, analyticsDailyTable.date],
          set: ratingField,
        });
    }
  }

  res.status(201).json({
    id: feedback.id,
    aiSolutionId: feedback.aiSolutionId,
    submissionId: feedback.submissionId,
    rating: feedback.rating,
    staffComment: feedback.staffComment,
    resolvedBy: feedback.resolvedBy,
    ratedAt: feedback.ratedAt,
  });
});

export default router;
