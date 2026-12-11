import { waitUntil } from "@vercel/functions";
import { db, aiSolutionsTable, issueTagsTable } from "@workspace/db";
import { generateSolution, generateTags } from "./ai-solutions";
import { notifyIncidentWhatsApp } from "./whatsapp";
import { logger } from "./logger";

export type NewIncident = {
  id: number;
  branch: string;
  tableNumber: string | null;
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
};

/**
 * Background work for a new incident: WhatsApp alert to admins, AI solution and tags.
 * Call after responding. On Vercel, waitUntil keeps the function alive until it
 * finishes; on a regular Node server the promises simply run to completion.
 */
export function runIncidentSideEffects(incident: NewIncident): void {
  waitUntil(notifyIncidentWhatsApp(incident));

  waitUntil(
    Promise.all([
      generateSolution({ ...incident, minutesPending: 0 }).then(async (sol) => {
        if (sol) {
          await db.insert(aiSolutionsTable).values({
            submissionId: incident.id,
            solutionText: sol.solutionText,
            modelUsed: sol.modelUsed,
            promptTokens: sol.promptTokens,
            completionTokens: sol.completionTokens,
          });
        }
      }),
      generateTags(incident.suggestion).then(async (tags) => {
        if (tags.length > 0) {
          await db.insert(issueTagsTable).values(
            tags.map((tag) => ({ submissionId: incident.id, tag, autoTagged: true })),
          );
        }
      }),
    ]).catch((err) => {
      logger.error({ err, incidentId: incident.id }, "Background AI processing failed");
    }),
  );
}
