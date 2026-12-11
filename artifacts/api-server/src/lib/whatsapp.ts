// WhatsApp notifications through Evolution API (https://doc.evolution-api.com).
//
// Required env vars:
//   EVOLUTION_API_URL         Base URL of your Evolution API server, e.g. https://evo.example.com
//   EVOLUTION_API_KEY         API key of the instance (or the global key)
//   EVOLUTION_INSTANCE        Name of the instance connected to the WhatsApp number
//   WHATSAPP_ADMIN_NUMBERS    Comma-separated numbers that receive every incident,
//                             with country code, e.g. "50688887777,50677776666"
// Optional:
//   WHATSAPP_ADMIN_NUMBERS_BY_BRANCH  JSON with extra numbers per branch, e.g.
//                             {"Cartago":"50611112222","Escazú":"50633334444,50655556666"}
//   STAFF_PANEL_URL           Link included in the message, e.g. https://breadhouse-plataforma.vercel.app/staff

import { logger } from "./logger";

export type IncidentNotification = {
  id: number;
  branch: string;
  tableNumber: string | null;
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
};

const SEND_TIMEOUT_MS = 10_000;

function parseNumbers(value: string | undefined | null): string[] {
  if (!value) return [];
  return value
    .split(/[,;\n]+/)
    .map((n) => n.replace(/\D/g, ""))
    .filter((n) => n.length >= 8);
}

export function getRecipients(branch: string, env: NodeJS.ProcessEnv = process.env): string[] {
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

async function sendText(baseUrl: string, apiKey: string, instance: string, number: string, text: string) {
  const url = `${baseUrl.replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(instance)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: apiKey },
    // Evolution API v2 format.
    body: JSON.stringify({ number, text }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Evolution API responded ${res.status}: ${body.slice(0, 300)}`);
  }
}

/** Sends the incident to every admin number. Never throws; failures are logged. */
export async function notifyIncidentWhatsApp(incident: IncidentNotification): Promise<void> {
  const baseUrl = process.env.EVOLUTION_API_URL;
  const apiKey = process.env.EVOLUTION_API_KEY;
  const instance = process.env.EVOLUTION_INSTANCE;
  if (!baseUrl || !apiKey || !instance) {
    logger.warn("WhatsApp notifications disabled: EVOLUTION_API_URL, EVOLUTION_API_KEY or EVOLUTION_INSTANCE missing");
    return;
  }

  const recipients = getRecipients(incident.branch);
  if (recipients.length === 0) {
    logger.warn({ branch: incident.branch }, "WhatsApp notifications: no admin numbers configured");
    return;
  }

  const text = buildIncidentMessage(incident, process.env.STAFF_PANEL_URL);
  const results = await Promise.allSettled(
    recipients.map((number) => sendText(baseUrl, apiKey, instance, number, text)),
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
