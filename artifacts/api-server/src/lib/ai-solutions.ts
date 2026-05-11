import Anthropic from "@anthropic-ai/sdk";
import { logger } from "./logger";

function getClient(): Anthropic {
  const baseURL = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_API_KEY ?? "placeholder";

  if (baseURL) {
    return new Anthropic({ baseURL, apiKey });
  }
  return new Anthropic({ apiKey });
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
Pinares de Curridabat, San Pedro y Tres Ríos. Sirven pizzas, hamburguesas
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

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 600,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userMessage }],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";

  return {
    solutionText: text,
    modelUsed: "claude-sonnet-4-6",
    promptTokens: response.usage.input_tokens,
    completionTokens: response.usage.output_tokens,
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

export async function generateTags(suggestion: string): Promise<string[]> {
  const client = getClient();

  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5",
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

    const text =
      response.content[0].type === "text"
        ? response.content[0].text.trim()
        : "[]";
    const tags = JSON.parse(text);
    return Array.isArray(tags)
      ? tags.filter((t: string) => VALID_TAGS.includes(t))
      : ["otro"];
  } catch (err) {
    logger.warn({ err }, "Failed to generate tags");
    return ["otro"];
  }
}
