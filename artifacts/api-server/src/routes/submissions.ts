import { Router, type IRouter } from "express";
import { eq, and, sql, gte, lte, desc } from "drizzle-orm";
import { db, submissionsTable } from "@workspace/db";
import { CreateSubmissionBody } from "@workspace/api-zod";
import { isIncident } from "../lib/classify";
import { runIncidentSideEffects } from "../lib/incident-side-effects";

const router: IRouter = Router();

router.get("/submissions", async (req, res): Promise<void> => {
  const branch = (req.query.branch as string) || null;
  const from   = (req.query.from   as string) || null;
  const to     = (req.query.to     as string) || null;
  const limit  = Math.min(500, Number(req.query.limit) || 200);

  const conditions = [];
  if (branch) conditions.push(eq(submissionsTable.branch, branch));
  if (from)   conditions.push(gte(submissionsTable.submittedAt, new Date(from)));
  if (to) {
    const toEnd = new Date(to);
    toEnd.setHours(23, 59, 59, 999);
    conditions.push(lte(submissionsTable.submittedAt, toEnd));
  }

  const rows = await db
    .select({
      id: submissionsTable.id,
      branch: submissionsTable.branch,
      tableNumber: submissionsTable.tableNumber,
      frequency: submissionsTable.frequency,
      scoreProduct: submissionsTable.scoreProduct,
      scoreService: submissionsTable.scoreService,
      waitAcceptable: submissionsTable.waitAcceptable,
      suggestion: submissionsTable.suggestion,
      isIncident: submissionsTable.isIncident,
      sessionOrder: submissionsTable.sessionOrder,
      submittedAt: submissionsTable.submittedAt,
    })
    .from(submissionsTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(submissionsTable.submittedAt))
    .limit(limit);

  res.json(rows);
});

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
