import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, submissionsTable } from "@workspace/db";
import { CreateSubmissionBody } from "@workspace/api-zod";
import { isIncident } from "../lib/classify";
import { runIncidentSideEffects } from "../lib/incident-side-effects";

const router: IRouter = Router();

router.post("/webhook/survey", async (req, res): Promise<void> => {
  const parsed = CreateSubmissionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { branch, tableNumber, frequency, scoreProduct, scoreService, waitAcceptable, suggestion, whatsappPhone } =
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
      whatsappPhone: whatsappPhone ?? null,
      isIncident: incident,
      sessionOrder,
    })
    .returning();

  res.status(201).json({ id: submission.id, isIncident: incident });

  if (incident) {
    runIncidentSideEffects({
      id: submission.id,
      branch,
      tableNumber: tableNumber ?? null,
      scoreProduct,
      scoreService,
      waitAcceptable,
      suggestion,
    });
  }
});

export default router;
