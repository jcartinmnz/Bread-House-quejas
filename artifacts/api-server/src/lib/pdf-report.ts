import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, RGB } from "pdf-lib";
import type { ReportRecommendations } from "./ai-solutions";

// ── Paleta (impresa sobre blanco) ──────────────────────────────────────
const GOLD = rgb(0.788, 0.635, 0.153); // #C9A227
const INK = rgb(0.13, 0.11, 0.09);
const MUTED = rgb(0.42, 0.38, 0.33);
const LINE = rgb(0.85, 0.82, 0.78);
const RED = rgb(0.898, 0.325, 0.294); // #E5534B
const GREEN = rgb(0.298, 0.686, 0.49); // #4CAF7D
const AMBER = rgb(0.941, 0.753, 0.251);
const BG_SOFT = rgb(0.97, 0.955, 0.93);

export type ReportComplaint = {
  id: number;
  tableNumber: string | null;
  frequency: string;
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
  isIncident: boolean;
  submittedAt: Date;
  tags: string[];
  resolvedBy: string | null;
  resolutionNote: string | null;
  resolvedAt: Date | null;
};

export type ReportBranchSection = {
  branch: string;
  total: number;
  incidents: number;
  resolved: number;
  avgProduct: number | null;
  avgService: number | null;
  waitOkRate: number | null;
  complaints: ReportComplaint[];
};

export type ReportData = {
  periodLabel: string;
  branchFilterLabel: string;
  generatedAtLabel: string;
  totalSubmissions: number;
  totalIncidents: number;
  totalResolved: number;
  avgProduct: number | null;
  avgService: number | null;
  sections: ReportBranchSection[];
  recommendations: ReportRecommendations;
};

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 48;
const CONTENT_W = A4.w - MARGIN * 2;

const num = (v: number | null, d = 1) => (v == null ? "N/D" : v.toFixed(d));

function fmtDate(d: Date): string {
  // America/Costa_Rica (UTC-6, sin DST)
  const cr = new Date(d.getTime() - 6 * 60 * 60 * 1000);
  const dd = String(cr.getUTCDate()).padStart(2, "0");
  const mm = String(cr.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = cr.getUTCFullYear();
  const hh = String(cr.getUTCHours()).padStart(2, "0");
  const mi = String(cr.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

// Reemplaza caracteres que WinAnsi (Helvetica estándar) no soporta.
function ascii(s: string): string {
  return (s ?? "")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/[^\x00-\xFF]/g, "");
}

class Doc {
  pdf!: PDFDocument;
  page!: PDFPage;
  font!: PDFFont;
  bold!: PDFFont;
  y = 0;

  static async create() {
    const d = new Doc();
    d.pdf = await PDFDocument.create();
    d.font = await d.pdf.embedFont(StandardFonts.Helvetica);
    d.bold = await d.pdf.embedFont(StandardFonts.HelveticaBold);
    d.addPage();
    return d;
  }

  addPage() {
    this.page = this.pdf.addPage([A4.w, A4.h]);
    this.y = A4.h - MARGIN;
    // banda superior sutil
    this.page.drawRectangle({ x: 0, y: A4.h - 6, width: A4.w, height: 6, color: GOLD });
  }

  ensure(h: number) {
    if (this.y - h < MARGIN + 24) this.addPage();
  }

  wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
    const out: string[] = [];
    for (const raw of ascii(text).split("\n")) {
      const words = raw.split(/\s+/).filter(Boolean);
      if (words.length === 0) { out.push(""); continue; }
      let line = "";
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(test, size) > maxW && line) {
          out.push(line);
          line = w;
        } else {
          line = test;
        }
      }
      if (line) out.push(line);
    }
    return out;
  }

  paragraph(
    text: string,
    opts: { size?: number; font?: PDFFont; color?: RGB; x?: number; maxW?: number; gap?: number; lead?: number } = {},
  ) {
    const size = opts.size ?? 10;
    const font = opts.font ?? this.font;
    const color = opts.color ?? INK;
    const x = opts.x ?? MARGIN;
    const maxW = opts.maxW ?? CONTENT_W - (x - MARGIN);
    const lead = opts.lead ?? size * 1.38;
    for (const line of this.wrap(text, font, size, maxW)) {
      this.ensure(lead);
      this.page.drawText(line, { x, y: this.y - size, size, font, color });
      this.y -= lead;
    }
    if (opts.gap) this.y -= opts.gap;
  }

  bullet(text: string, opts: { color?: RGB; x?: number; size?: number } = {}) {
    const size = opts.size ?? 10;
    const x = opts.x ?? MARGIN;
    const dotX = x + 2;
    const lines = this.wrap(text, this.font, size, CONTENT_W - (x - MARGIN) - 14);
    this.ensure(size * 1.38);
    this.page.drawCircle({ x: dotX + 1.5, y: this.y - size + 3, size: 1.6, color: GOLD });
    lines.forEach((line, i) => {
      this.ensure(size * 1.38);
      this.page.drawText(line, { x: x + 14, y: this.y - size, size, font: this.font, color: INK });
      this.y -= size * 1.38;
    });
  }

  space(h: number) { this.y -= h; }

  rule() {
    this.ensure(10);
    this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: A4.w - MARGIN, y: this.y }, thickness: 0.6, color: LINE });
    this.y -= 10;
  }
}

function priorityColor(p: string): RGB {
  const v = (p || "").toLowerCase();
  if (v.startsWith("alta")) return RED;
  if (v.startsWith("media")) return AMBER;
  return GREEN;
}

export async function buildReportPdf(data: ReportData): Promise<Uint8Array> {
  const d = await Doc.create();

  // ── Portada / encabezado ─────────────────────────────────────────────
  d.page.drawText("BREAD HOUSE", { x: MARGIN, y: d.y - 22, size: 24, font: d.bold, color: INK });
  d.y -= 30;
  d.page.drawText("Reporte de Quejas y Recomendaciones", { x: MARGIN, y: d.y - 14, size: 13, font: d.font, color: GOLD });
  d.y -= 26;
  d.paragraph(`Periodo: ${data.periodLabel}`, { size: 10, color: MUTED });
  d.paragraph(`Sucursal: ${data.branchFilterLabel}`, { size: 10, color: MUTED });
  d.paragraph(`Generado: ${data.generatedAtLabel}`, { size: 10, color: MUTED, gap: 6 });
  d.rule();

  // ── Resumen global ───────────────────────────────────────────────────
  d.paragraph("RESUMEN GENERAL", { size: 12, font: d.bold, color: INK, gap: 4 });
  const kpis = [
    ["Encuestas", String(data.totalSubmissions)],
    ["Incidencias", String(data.totalIncidents)],
    ["Resueltas", String(data.totalResolved)],
    ["Prom. producto", `${num(data.avgProduct)}/10`],
    ["Prom. atención", `${num(data.avgService)}/10`],
  ];
  const cardW = (CONTENT_W - 4 * 8) / 5;
  d.ensure(52);
  kpis.forEach((k, i) => {
    const x = MARGIN + i * (cardW + 8);
    d.page.drawRectangle({ x, y: d.y - 46, width: cardW, height: 46, color: BG_SOFT, borderColor: LINE, borderWidth: 0.6 });
    d.page.drawText(ascii(k[1]), { x: x + 8, y: d.y - 24, size: 15, font: d.bold, color: GOLD });
    d.page.drawText(ascii(k[0]), { x: x + 8, y: d.y - 39, size: 7.5, font: d.font, color: MUTED });
  });
  d.y -= 46 + 12;

  const rec = data.recommendations;
  if (rec.resumenGlobal) d.paragraph(rec.resumenGlobal, { size: 10, color: INK, gap: 6 });
  if (rec.prioridadesGlobales.length) {
    d.paragraph("Prioridades para toda la cadena (IA):", { size: 10, font: d.bold, color: INK, gap: 2 });
    rec.prioridadesGlobales.forEach((p) => d.bullet(p));
    d.space(6);
  }
  d.rule();

  // ── Secciones por sucursal ───────────────────────────────────────────
  const recByBranch = new Map(rec.porSucursal.map((s) => [s.branch, s]));

  for (const sec of data.sections) {
    d.ensure(70);
    // encabezado de sucursal
    d.page.drawRectangle({ x: MARGIN, y: d.y - 24, width: CONTENT_W, height: 24, color: INK });
    d.page.drawText(ascii(sec.branch.toUpperCase()), { x: MARGIN + 10, y: d.y - 17, size: 12, font: d.bold, color: rgb(1, 1, 1) });
    const stat = `${sec.total} enc.  |  ${sec.incidents} inc.  |  ${sec.resolved} resueltas`;
    d.page.drawText(ascii(stat), {
      x: A4.w - MARGIN - 10 - d.font.widthOfTextAtSize(ascii(stat), 8.5),
      y: d.y - 16, size: 8.5, font: d.font, color: GOLD,
    });
    d.y -= 24 + 8;

    d.paragraph(
      `Prom. producto ${num(sec.avgProduct)}/10   ·   Prom. atención ${num(sec.avgService)}/10   ·   Espera aceptable ${num(sec.waitOkRate, 0)}%`,
      { size: 9, color: MUTED, gap: 6 },
    );

    // Recomendaciones IA de la sucursal
    const br = recByBranch.get(sec.branch);
    if (br) {
      if (br.diagnostico) d.paragraph(br.diagnostico, { size: 9.5, font: d.font, color: INK, gap: 4 });
      if (br.puntos.length) {
        d.paragraph("Recomendaciones de mejora (IA):", { size: 10, font: d.bold, color: GOLD, gap: 3 });
        for (const p of br.puntos) {
          d.ensure(30);
          const chip = `${(p.prioridad || "media").toUpperCase()}`;
          const chipW = d.font.widthOfTextAtSize(chip, 7) + 10;
          d.page.drawRectangle({ x: MARGIN, y: d.y - 12, width: chipW, height: 12, color: priorityColor(p.prioridad) });
          d.page.drawText(chip, { x: MARGIN + 5, y: d.y - 9.5, size: 7, font: d.bold, color: rgb(1, 1, 1) });
          d.page.drawText(ascii(p.categoria || "General"), { x: MARGIN + chipW + 8, y: d.y - 10, size: 9.5, font: d.bold, color: INK });
          d.y -= 16;
          if (p.hallazgo) d.paragraph(`Hallazgo: ${p.hallazgo}`, { size: 9, color: MUTED, x: MARGIN + 6, gap: 1 });
          if (p.accion) d.paragraph(`Acción: ${p.accion}`, { size: 9, color: INK, x: MARGIN + 6, gap: 5 });
        }
      }
    }

    // Detalle de quejas
    d.space(2);
    d.paragraph(`Detalle de quejas (${sec.complaints.length})`, { size: 10, font: d.bold, color: INK, gap: 4 });
    if (sec.complaints.length === 0) {
      d.paragraph("Sin quejas registradas en el período.", { size: 9, color: MUTED, gap: 6 });
    }
    sec.complaints.forEach((c, idx) => {
      d.ensure(46);
      // línea meta
      const mesa = c.tableNumber ? `Mesa ${c.tableNumber}` : "Sin mesa";
      const meta = `#${c.id}  ·  ${fmtDate(c.submittedAt)}  ·  ${mesa}  ·  Prod ${c.scoreProduct}/10  ·  Serv ${c.scoreService}/10  ·  Espera ${c.waitAcceptable ? "OK" : "No"}`;
      d.page.drawText(ascii(meta), { x: MARGIN, y: d.y - 9, size: 8.5, font: d.bold, color: INK });
      if (c.isIncident) {
        const t = "INCIDENCIA";
        const w = d.bold.widthOfTextAtSize(t, 7) + 10;
        d.page.drawRectangle({ x: A4.w - MARGIN - w, y: d.y - 11, width: w, height: 11, color: RED });
        d.page.drawText(t, { x: A4.w - MARGIN - w + 5, y: d.y - 9, size: 7, font: d.bold, color: rgb(1, 1, 1) });
      }
      d.y -= 14;
      if (c.suggestion?.trim()) {
        d.paragraph(`"${c.suggestion.trim()}"`, { size: 9, color: INK, x: MARGIN + 4, gap: 1 });
      } else {
        d.paragraph("(sin comentario)", { size: 9, color: MUTED, x: MARGIN + 4, gap: 1 });
      }
      if (c.tags.length) d.paragraph(`Tags: ${c.tags.join(", ")}`, { size: 8, color: MUTED, x: MARGIN + 4, gap: 1 });
      if (c.resolvedAt) {
        const who = c.resolvedBy ? ` por ${c.resolvedBy}` : "";
        const note = c.resolutionNote ? `: ${c.resolutionNote}` : "";
        d.paragraph(`Resuelto${who} (${fmtDate(c.resolvedAt)})${note}`, { size: 8.5, color: GREEN, x: MARGIN + 4, gap: 2 });
      } else {
        d.paragraph("Pendiente de resolución", { size: 8.5, color: RED, x: MARGIN + 4, gap: 2 });
      }
      if (idx < sec.complaints.length - 1) {
        d.ensure(6);
        d.page.drawLine({ start: { x: MARGIN, y: d.y + 1 }, end: { x: A4.w - MARGIN, y: d.y + 1 }, thickness: 0.3, color: LINE });
        d.space(4);
      }
    });
    d.space(10);
  }

  // ── Pie de página con numeración ─────────────────────────────────────
  const pages = d.pdf.getPages();
  pages.forEach((p, i) => {
    const label = `Bread House · Reporte de quejas   —   Página ${i + 1} de ${pages.length}`;
    p.drawText(label, { x: MARGIN, y: 24, size: 7.5, font: d.font, color: MUTED });
  });

  return d.pdf.save();
}
