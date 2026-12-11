import OpenAI from "openai";
import { logger } from "./logger";

function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY ?? "placeholder";
  return new OpenAI({ apiKey });
}

const SYSTEM_PROMPT = `Eres el asistente de resolución de incidencias de Bread House,
una cadena de restaurantes en Costa Rica. Tu rol es ayudar al personal de piso
y administradores — NO al cliente directamente.

Cuando recibes una queja, responde con exactamente tres secciones:

ACCIÓN INMEDIATA
Qué debe hacer el personal en los próximos 2 minutos. Máximo 2 oraciones.
Sé muy específico al problema reportado.

OPCIONES DE SOLUCIÓN
2 o 3 opciones concretas numeradas. Ejemplo:
1. Reemplazar el platillo sin costo.
2. Ofrecer postre de cortesía.
3. Aplicar descuento del 15% en la cuenta.

FRASE SUGERIDA
Una sola oración en español que el mesero puede decir al acercarse a la mesa.
Debe sonar humana y cálida, no robótica.

Reglas: sin asteriscos, sin markdown, texto limpio, español latinoamericano.
Bread House es una cadena en Costa Rica con sucursales en Cartago, Escazú,
Pinares de Curridabat y San Pedro. Sirven pizzas, hamburguesas
y platillos típicos costarricenses.`;

export async function generateSolution(submission: {
  branch: string;
  tableNumber: string | null;
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
  minutesPending: number;
}) {
  const client = getClient();

  const userMessage = `Sucursal: ${submission.branch}
Mesa: ${submission.tableNumber ?? "No especificada"}
Calificación de productos: ${submission.scoreProduct}/10
Calificación de atención: ${submission.scoreService}/10
¿Tiempo de espera aceptable?: ${submission.waitAcceptable ? "Sí" : "No"}
Minutos sin resolución: ${submission.minutesPending}
Comentario del cliente: "${submission.suggestion}"

Genera la recomendación de resolución para el personal.`;

  const response = await client.chat.completions.create({
    model: "gpt-4o-mini",
    max_tokens: 600,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userMessage },
    ],
  });

  const text = response.choices[0]?.message?.content ?? "";

  return {
    solutionText: text,
    modelUsed: "gpt-4o-mini",
    promptTokens: response.usage?.prompt_tokens ?? 0,
    completionTokens: response.usage?.completion_tokens ?? 0,
  };
}

const VALID_TAGS = [
  "comida_fria",
  "orden_incorrecta",
  "tiempo_espera",
  "trato_personal",
  "limpieza",
  "precio",
  "ruido",
  "porcion_pequena",
  "otro",
];

// ── Recomendaciones para el reporte PDF ────────────────────────────────
export type ReportRecPoint = {
  categoria: string;
  hallazgo: string;
  accion: string;
  prioridad: "alta" | "media" | "baja";
};
export type BranchRecommendation = {
  branch: string;
  diagnostico: string;
  puntos: ReportRecPoint[];
};
export type ReportRecommendations = {
  resumenGlobal: string;
  prioridadesGlobales: string[];
  porSucursal: BranchRecommendation[];
};

export type ReportBranchInput = {
  branch: string;
  total: number;
  incidents: number;
  avgProduct: number | null;
  avgService: number | null;
  waitOkRate: number | null;
  comments: Array<{
    text: string;
    scoreProduct: number;
    scoreService: number;
    isIncident: boolean;
    tags: string[];
  }>;
};

const num = (v: number | null, d = 1) => (v == null ? "N/D" : v.toFixed(d));

export async function generateReportRecommendations(input: {
  periodLabel: string;
  branches: ReportBranchInput[];
}): Promise<ReportRecommendations> {
  const fallback: ReportRecommendations = {
    resumenGlobal:
      "No fue posible generar el análisis con IA en este momento. Revise el detalle de quejas por sucursal incluido en este reporte.",
    prioridadesGlobales: [],
    porSucursal: input.branches.map((b) => ({
      branch: b.branch,
      diagnostico: `${b.total} encuestas, ${b.incidents} incidencias. Producto ${num(b.avgProduct)}/10, atención ${num(b.avgService)}/10.`,
      puntos: [],
    })),
  };

  if (!process.env.OPENAI_API_KEY) return fallback;

  const client = getClient();

  const branchBlocks = input.branches
    .map((b) => {
      const sample = b.comments
        .slice()
        .sort((a, c) => Number(c.isIncident) - Number(a.isIncident))
        .slice(0, 30)
        .map((c) => {
          const flag = c.isIncident ? "[INCIDENCIA] " : "";
          const tags = c.tags.length ? ` (tags: ${c.tags.join(", ")})` : "";
          return `- ${flag}P:${c.scoreProduct}/10 A:${c.scoreService}/10${tags} "${c.text}"`;
        })
        .join("\n");
      return `SUCURSAL: ${b.branch}
Encuestas: ${b.total} | Incidencias: ${b.incidents} | Prom. producto: ${num(b.avgProduct)}/10 | Prom. atención: ${num(b.avgService)}/10 | Espera aceptable: ${num(b.waitOkRate, 0)}%
Comentarios de clientes:
${sample || "(sin comentarios)"}`;
    })
    .join("\n\n");

  const prompt = `Eres consultor de operaciones de Bread House, una cadena de restaurantes en Costa Rica.
Analiza las quejas y calificaciones del período ${input.periodLabel} y genera recomendaciones ACCIONABLES para mejorar.

Datos por sucursal:

${branchBlocks}

Responde ÚNICAMENTE con un objeto JSON válido con esta forma exacta:
{
  "resumenGlobal": "2-3 oraciones con el panorama general de toda la cadena",
  "prioridadesGlobales": ["3 a 5 acciones prioritarias que aplican a toda la cadena"],
  "porSucursal": [
    {
      "branch": "nombre exacto de la sucursal",
      "diagnostico": "1-2 oraciones sobre el estado de esta sucursal",
      "puntos": [
        { "categoria": "Comida | Atención | Tiempo de espera | Limpieza | Precio | Otro", "hallazgo": "qué está pasando según los datos y comentarios", "accion": "acción concreta y específica para mejorar", "prioridad": "alta | media | baja" }
      ]
    }
  ]
}
Reglas: incluye TODAS las sucursales listadas. Segmenta los puntos por categoría. Entre 2 y 5 puntos por sucursal. Español latinoamericano, sin markdown, sin asteriscos.`;

  try {
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 2500,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    });
    const text = response.choices[0]?.message?.content?.trim() ?? "{}";
    const parsed = JSON.parse(text) as Partial<ReportRecommendations>;
    return {
      resumenGlobal: parsed.resumenGlobal || fallback.resumenGlobal,
      prioridadesGlobales: Array.isArray(parsed.prioridadesGlobales)
        ? parsed.prioridadesGlobales
        : [],
      porSucursal: Array.isArray(parsed.porSucursal)
        ? parsed.porSucursal.map((s) => ({
            branch: s.branch ?? "",
            diagnostico: s.diagnostico ?? "",
            puntos: Array.isArray(s.puntos) ? s.puntos : [],
          }))
        : fallback.porSucursal,
    };
  } catch (err) {
    logger.warn({ err }, "Failed to generate report recommendations");
    return fallback;
  }
}

export async function generateTags(suggestion: string): Promise<string[]> {
  const client = getClient();

  try {
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 100,
      messages: [
        {
          role: "user",
          content: `Given this restaurant complaint: "${suggestion}"
Return ONLY a JSON array of applicable tags from: ${JSON.stringify(VALID_TAGS)}
Example: ["comida_fria","tiempo_espera"]
JSON only, no other text.`,
        },
      ],
    });

    const text = response.choices[0]?.message?.content?.trim() ?? "[]";
    const tags = JSON.parse(text);
    return Array.isArray(tags)
      ? tags.filter((t: string) => VALID_TAGS.includes(t))
      : ["otro"];
  } catch (err) {
    logger.warn({ err }, "Failed to generate tags");
    return ["otro"];
  }
}
