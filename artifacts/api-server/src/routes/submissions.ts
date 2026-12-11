import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, submissionsTable, aiSolutionsTable, issueTagsTable } from "@workspace/db";
import { CreateSubmissionBody } from "@workspace/api-zod";
import { isIncident } from "../lib/classify";
import { generateSolution, generateTags } from "../lib/ai-solutions";
import { notifyIncidentWhatsApp } from "../lib/whatsapp";
import { waitUntil } from "@vercel/functions";

const router: IRouter = Router();

router.post("/submissions", async (req, res): Promise<void> => {
  const parsed = CreateSubmissionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { branch, tableNumber, frequency, scoreProduct, scoreService, waitAcceptable, suggestion } =
    parsed.data;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const countResult = await db
    .select({ count: sql<number>`count(*)` })
    .from(submissionsTable)
    .where(
      and(
        eq(submissionsTable.branch, branch),
        sql`${submissionsTable.submittedAt} >= ${todayStart}`,
        sql`${submissionsTable.submittedAt} <= ${todayEnd}`,
      ),
    );

  const sessionOrder = Number(countResult[0]?.count ?? 0) + 1;

  const incident = isIncident({ scoreProduct, scoreService, waitAcceptable, suggestion });

  const [submission] = await db
    .insert(submissionsTable)
    .values({
      branch,
      tableNumber: tableNumber ?? null,
      frequency,
      scoreProduct,
      scoreService,
      waitAcceptable,
      suggestion,
      isIncident: incident,
      sessionOrder,
    })
    .returning();

  res.status(201).json({ id: submission.id, isIncident: incident });

  if (incident) {
    // On Vercel, waitUntil keeps the function alive until this background work
    // finishes; on a regular Node server the promises simply run to completion.
    waitUntil(
      notifyIncidentWhatsApp({
        id: submission.id,
        branch,
        tableNumber: tableNumber ?? null,
        scoreProduct,
        scoreService,
        waitAcceptable,
        suggestion,
      }),
    );

    waitUntil(Promise.all([
      generateSolution({
        branch,
        tableNumber: tableNumber ?? null,
        scoreProduct,
        scoreService,
        waitAcceptable,
        suggestion,
        minutesPending: 0,
      }).then(async (sol) => {
        if (sol) {
          await db.insert(aiSolutionsTable).values({
            submissionId: submission.id,
            solutionText: sol.solutionText,
            modelUsed: sol.modelUsed,
            promptTokens: sol.promptTokens,
            completionTokens: sol.completionTokens,
          });
        }
      }),
      generateTags(suggestion).then(async (tags) => {
        if (tags.length > 0) {
          await db.insert(issueTagsTable).values(
            tags.map((tag) => ({ submissionId: submission.id, tag, autoTagged: true })),
          );
        }
      }),
    ]).catch((err) => {
      req.log?.error?.({ err }, "Background AI processing failed");
    }));
  }
});

export default router;
