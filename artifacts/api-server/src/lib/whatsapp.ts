// WhatsApp notifications through Evolution API (https://doc.evolution-api.com).
//
// Required env vars:
//   EVOLUTION_API_URL         Base URL of your Evolution API server, e.g. https://evo.example.com
//   EVOLUTION_API_KEY         Global API key of the Evolution server (AUTHENTICATION_API_KEY)
//   EVOLUTION_INSTANCE        Instance name (default "breadhouse"); link the number at /api/whatsapp
// Recipients are managed in the WhatsApp panel (/api/whatsapp, table whatsapp_recipients).
// Optional extra numbers:
//   WHATSAPP_ADMIN_NUMBERS    Comma-separated numbers that receive every incident,
//                             with country code, e.g. "50688887777,50677776666"
//   WHATSAPP_ADMIN_NUMBERS_BY_BRANCH  JSON with extra numbers per branch, e.g.
//                             {"Cartago":"50611112222","Escazú":"50633334444,50655556666"}
//   STAFF_PANEL_URL           Link included in the message, e.g. https://breadhouse-plataforma.vercel.app/staff

import { logger } from "./logger";
import { getEvolutionConfig, sendText } from "./evolution";
import { recipientsForBranch } from "./recipients";

export type IncidentNotification = {
  id: number;
  branch: string;
  tableNumber: string | null;
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
};

function parseNumbers(value: string | undefined | null): string[] {
  if (!value) return [];
  return value
    .split(/[,;\n]+/)
    .map((n) => n.replace(/\D/g, ""))
    .filter((n) => n.length >= 8);
}

/** Numbers from env vars (optional, kept for compatibility). */
export function getEnvRecipients(branch: string, env: NodeJS.ProcessEnv = process.env): string[] {
  const numbers = parseNumbers(env.WHATSAPP_ADMIN_NUMBERS);
  const byBranchRaw = env.WHATSAPP_ADMIN_NUMBERS_BY_BRANCH;
  if (byBranchRaw) {
    try {
      const map = JSON.parse(byBranchRaw) as Record<string, string | string[]>;
      const entry = map[branch];
      numbers.push(...parseNumbers(Array.isArray(entry) ? entry.join(",") : entry));
    } catch (err) {
      logger.warn({ err }, "WHATSAPP_ADMIN_NUMBERS_BY_BRANCH is not valid JSON; ignoring it");
    }
  }
  return [...new Set(numbers)];
}

/** Registered recipients for the branch (WhatsApp panel) plus env-var numbers. */
export async function getIncidentRecipients(branch: string): Promise<string[]> {
  let fromDb: string[] = [];
  try {
    fromDb = await recipientsForBranch(branch);
  } catch (err) {
    logger.error({ err }, "Could not load WhatsApp recipients from the database");
  }
  return [...new Set([...fromDb, ...getEnvRecipients(branch)])];
}

export function buildIncidentMessage(i: IncidentNotification, panelUrl?: string): string {
  const comment = i.suggestion.trim();
  const shortComment = comment.length > 500 ? `${comment.slice(0, 500)}…` : comment;
  const lines = [
    "🚨 *Nueva incidencia — Bread House*",
    "",
    `📍 *Sucursal:* ${i.branch}`,
    `🪑 *Mesa:* ${i.tableNumber ?? "–"}`,
    `🍞 *Producto:* ${i.scoreProduct}/10`,
    `🙋 *Servicio:* ${i.scoreService}/10`,
    `⏱ *Espera aceptable:* ${i.waitAcceptable ? "Sí" : "No"}`,
  ];
  if (shortComment) lines.push("", `💬 "${shortComment}"`);
  if (panelUrl) lines.push("", `👉 Atender: ${panelUrl}`);
  return lines.join("\n");
}

/** Sends the incident to every admin number. Never throws; failures are logged. */
export async function notifyIncidentWhatsApp(incident: IncidentNotification): Promise<void> {
  const cfg = getEvolutionConfig();
  if (!cfg) {
    logger.warn("WhatsApp notifications disabled: EVOLUTION_API_URL or EVOLUTION_API_KEY missing");
    return;
  }

  const recipients = await getIncidentRecipients(incident.branch);
  if (recipients.length === 0) {
    logger.warn({ branch: incident.branch }, "WhatsApp notifications: no admin numbers configured");
    return;
  }

  const text = buildIncidentMessage(incident, process.env.STAFF_PANEL_URL);
  const results = await Promise.allSettled(
    recipients.map((number) => sendText(cfg, number, text)),
  );

  results.forEach((r, idx) => {
    const to = recipients[idx];
    if (r.status === "rejected") {
      logger.error({ err: r.reason, to, incidentId: incident.id }, "WhatsApp notification failed");
    } else {
      logger.info({ to, incidentId: incident.id }, "WhatsApp notification sent");
    }
  });
}
