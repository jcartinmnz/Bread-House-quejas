// Minimal client for Evolution API v2 (https://doc.evolution-api.com).
// Config (env): EVOLUTION_API_URL, EVOLUTION_API_KEY (global AUTHENTICATION_API_KEY), EVOLUTION_INSTANCE.

const REQUEST_TIMEOUT_MS = 15_000;

export type EvolutionConfig = { baseUrl: string; apiKey: string; instance: string };

export type ConnectionState = "open" | "connecting" | "close" | "not_created";

export type QrResult = {
  state: ConnectionState;
  /** data:image/png;base64,... when a QR is available */
  qr: string | null;
  pairingCode: string | null;
};

export function getEvolutionConfig(env: NodeJS.ProcessEnv = process.env): EvolutionConfig | null {
  const baseUrl = env.EVOLUTION_API_URL?.trim();
  const apiKey = env.EVOLUTION_API_KEY?.trim();
  const instance = env.EVOLUTION_INSTANCE?.trim() || "breadhouse";
  if (!baseUrl || !apiKey) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey, instance };
}

export class EvolutionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function evo<T = any>(cfg: EvolutionConfig, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${cfg.baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", apikey: cfg.apiKey },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = typeof data === "object" && data ? JSON.stringify(data.response ?? data.message ?? data) : String(data);
    throw new EvolutionError(`Evolution API ${method} ${path} -> ${res.status}: ${msg.slice(0, 300)}`, res.status);
  }
  return data as T;
}

const inst = (cfg: EvolutionConfig) => encodeURIComponent(cfg.instance);

export async function getConnectionState(cfg: EvolutionConfig): Promise<ConnectionState> {
  try {
    const data = await evo(cfg, "GET", `/instance/connectionState/${inst(cfg)}`);
    const state = data?.instance?.state;
    return state === "open" || state === "connecting" || state === "close" ? state : "not_created";
  } catch (err) {
    if (err instanceof EvolutionError && err.status === 404) return "not_created";
    throw err;
  }
}

export async function getInstanceInfo(cfg: EvolutionConfig): Promise<{ number: string | null; profileName: string | null }> {
  try {
    const data = await evo<any[]>(cfg, "GET", `/instance/fetchInstances?instanceName=${inst(cfg)}`);
    const first = Array.isArray(data) ? data[0] : null;
    const jid: string | undefined = first?.ownerJid ?? first?.instance?.owner;
    return {
      number: jid ? jid.split("@")[0].split(":")[0] : null,
      profileName: first?.profileName ?? first?.instance?.profileName ?? null,
    };
  } catch {
    return { number: null, profileName: null };
  }
}

function toQrResult(state: ConnectionState, data: any): QrResult {
  const q = data?.qrcode ?? data;
  const base64: string | undefined = q?.base64;
  return {
    state,
    qr: base64 ? (base64.startsWith("data:") ? base64 : `data:image/png;base64,${base64}`) : null,
    pairingCode: q?.pairingCode ?? null,
  };
}

/** Creates the instance if needed and returns a fresh QR to link the sender number. */
export async function requestQr(cfg: EvolutionConfig): Promise<QrResult> {
  const state = await getConnectionState(cfg);
  if (state === "open") return { state, qr: null, pairingCode: null };

  if (state === "not_created") {
    const created = await evo(cfg, "POST", "/instance/create", {
      instanceName: cfg.instance,
      qrcode: true,
      integration: "WHATSAPP-BAILEYS",
    });
    const result = toQrResult("connecting", created);
    if (result.qr) return result;
  }

  const data = await evo(cfg, "GET", `/instance/connect/${inst(cfg)}`);
  if (data?.error) throw new EvolutionError(String(data.message ?? "connect failed"), 400);
  return toQrResult(data?.instance?.state === "open" ? "open" : "connecting", data);
}

export async function logoutInstance(cfg: EvolutionConfig): Promise<void> {
  await evo(cfg, "DELETE", `/instance/logout/${inst(cfg)}`);
}

export async function sendText(cfg: EvolutionConfig, number: string, text: string): Promise<void> {
  await evo(cfg, "POST", `/message/sendText/${inst(cfg)}`, { number, text });
}
