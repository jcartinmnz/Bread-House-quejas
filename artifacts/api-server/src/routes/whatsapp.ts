import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  getEvolutionConfig,
  getConnectionState,
  getInstanceInfo,
  requestQr,
  logoutInstance,
  sendText,
} from "../lib/evolution";
import { getRecipients } from "../lib/whatsapp";
import { logger } from "../lib/logger";

// Admin page to link the WhatsApp sender number (QR) and check the connection.
// Page: GET /api/whatsapp. JSON endpoints require the header `x-panel-password`
// to match WHATSAPP_PANEL_PASSWORD.

const router: IRouter = Router();

function sameSecret(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function requirePanelPassword(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.WHATSAPP_PANEL_PASSWORD;
  if (!expected) {
    res.status(503).json({ error: "Falta configurar WHATSAPP_PANEL_PASSWORD en el servidor." });
    return;
  }
  const given = req.header("x-panel-password") ?? "";
  if (!given || !sameSecret(given, expected)) {
    res.status(401).json({ error: "Contraseña incorrecta." });
    return;
  }
  next();
}

function requireEvolution(res: Response) {
  const cfg = getEvolutionConfig();
  if (!cfg) {
    res.status(503).json({ error: "Falta configurar EVOLUTION_API_URL y EVOLUTION_API_KEY en el servidor." });
    return null;
  }
  return cfg;
}

function fail(res: Response, err: unknown, what: string) {
  logger.error({ err }, `WhatsApp panel: ${what} failed`);
  res.status(502).json({ error: `No se pudo comunicar con Evolution API (${what}).` });
}

router.get("/whatsapp/status", requirePanelPassword, async (_req, res): Promise<void> => {
  const cfg = requireEvolution(res);
  if (!cfg) return;
  try {
    const state = await getConnectionState(cfg);
    const info = state === "open" ? await getInstanceInfo(cfg) : { number: null, profileName: null };
    res.json({ state, instance: cfg.instance, ...info, recipients: getRecipients("") });
  } catch (err) {
    fail(res, err, "estado");
  }
});

router.post("/whatsapp/qr", requirePanelPassword, async (_req, res): Promise<void> => {
  const cfg = requireEvolution(res);
  if (!cfg) return;
  try {
    res.json(await requestQr(cfg));
  } catch (err) {
    fail(res, err, "QR");
  }
});

router.post("/whatsapp/logout", requirePanelPassword, async (_req, res): Promise<void> => {
  const cfg = requireEvolution(res);
  if (!cfg) return;
  try {
    await logoutInstance(cfg);
    res.json({ ok: true });
  } catch (err) {
    fail(res, err, "desconectar");
  }
});

router.post("/whatsapp/test", requirePanelPassword, async (_req, res): Promise<void> => {
  const cfg = requireEvolution(res);
  if (!cfg) return;
  const recipients = getRecipients("");
  if (recipients.length === 0) {
    res.status(400).json({ error: "No hay números de administradores configurados (WHATSAPP_ADMIN_NUMBERS)." });
    return;
  }
  const text = "✅ *Bread House*: mensaje de prueba. Las alertas de incidencias por WhatsApp están funcionando.";
  const results = await Promise.allSettled(recipients.map((n) => sendText(cfg, n, text)));
  res.json({
    results: results.map((r, i) => ({
      number: recipients[i],
      ok: r.status === "fulfilled",
      error: r.status === "rejected" ? String((r.reason as Error)?.message ?? r.reason).slice(0, 200) : undefined,
    })),
  });
});

router.get("/whatsapp", (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.send(PAGE);
});

const PAGE = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>WhatsApp · Bread House</title>
<style>
  :root { --bg:#0E0B08; --card:#1A1410; --line:#2A2018; --gold:#C9A227; --text:#E8DCCB; --muted:#8A7A6A; --ok:#4CAF7D; --bad:#E5534B; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width:440px; margin:0 auto; padding:32px 16px; }
  h1 { font-size:15px; letter-spacing:.08em; margin:0 0 4px; color:#fff; }
  .sub { color:var(--muted); font-size:14px; margin:0 0 24px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:20px; margin-bottom:16px; }
  label { display:block; font-size:13px; color:var(--muted); margin-bottom:8px; }
  input { width:100%; padding:12px 14px; border-radius:10px; border:1.5px solid var(--line); background:var(--bg); color:#fff; font-size:15px; outline:none; }
  input:focus { border-color:var(--gold); }
  button { width:100%; padding:12px; border:0; border-radius:10px; font-weight:600; font-size:15px; cursor:pointer; margin-top:10px; background:var(--gold); color:#0E0B08; }
  button.secondary { background:transparent; color:var(--text); border:1px solid var(--line); }
  button.danger { background:transparent; color:var(--bad); border:1px solid #E5534B55; }
  button:disabled { opacity:.6; cursor:default; }
  .state { display:flex; align-items:center; gap:10px; font-weight:600; }
  .dot { width:10px; height:10px; border-radius:50%; background:var(--muted); flex:none; }
  .dot.ok { background:var(--ok); } .dot.wait { background:var(--gold); } .dot.bad { background:var(--bad); }
  .meta { color:var(--muted); font-size:13px; margin-top:6px; line-height:1.5; }
  .qr { display:block; width:100%; max-width:280px; margin:16px auto 8px; background:#fff; border-radius:12px; padding:10px; }
  .steps { color:var(--muted); font-size:13px; line-height:1.6; padding-left:18px; margin:8px 0 0; }
  .msg { font-size:13px; margin-top:10px; line-height:1.5; }
  .msg.err { color:var(--bad); } .msg.ok { color:var(--ok); }
  .code { font-family: ui-monospace, Menlo, monospace; font-size:20px; letter-spacing:.15em; text-align:center; color:var(--gold); margin-top:8px; }
  .hidden { display:none; }
</style>
</head>
<body>
<main>
  <h1>BREAD HOUSE · WHATSAPP</h1>
  <p class="sub">Número emisor de las alertas de incidencias</p>

  <section id="login" class="card">
    <label for="pwd">Contraseña del panel</label>
    <input id="pwd" type="password" autocomplete="current-password" />
    <button id="btnLogin">Ingresar</button>
    <p id="loginMsg" class="msg err"></p>
  </section>

  <section id="panel" class="hidden">
    <div class="card">
      <div class="state"><span id="dot" class="dot"></span><span id="stateText">Consultando…</span></div>
      <div id="meta" class="meta"></div>
      <div id="qrBox" class="hidden">
        <img id="qrImg" class="qr" alt="Código QR para vincular WhatsApp" />
        <div id="pairing" class="code hidden"></div>
        <ol class="steps">
          <li>Abre WhatsApp en el teléfono del número emisor.</li>
          <li>Ve a <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b>.</li>
          <li>Escanea este código. Se renueva solo cada 30 segundos.</li>
        </ol>
      </div>
      <button id="btnQr">Conectar número (mostrar QR)</button>
      <button id="btnTest" class="secondary hidden">Enviar mensaje de prueba</button>
      <button id="btnLogout" class="danger hidden">Desconectar número</button>
      <p id="msg" class="msg"></p>
    </div>
  </section>
</main>
<script>
(function () {
  var KEY = "bh_wa_panel";
  var pwd = null;
  try { pwd = sessionStorage.getItem(KEY); } catch (e) {}
  var $ = function (id) { return document.getElementById(id); };
  var statusTimer = null, qrTimer = null;

  function api(method, path) {
    return fetch(location.pathname.replace(/\\/+$/, "") + "/" + path, { method: method, headers: { "x-panel-password": pwd || "" } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, status: r.status, body: b }; }); });
  }
  function setMsg(text, kind) { $("msg").textContent = text || ""; $("msg").className = "msg " + (kind || ""); }

  function render(s) {
    var dot = $("dot"), meta = [];
    if (s.state === "open") {
      dot.className = "dot ok"; $("stateText").textContent = "Conectado";
      if (s.number) meta.push("Número: +" + s.number + (s.profileName ? " (" + s.profileName + ")" : ""));
      stopQr();
    } else if (s.state === "connecting") {
      dot.className = "dot wait"; $("stateText").textContent = "Esperando que escanees el QR…";
    } else {
      dot.className = "dot bad"; $("stateText").textContent = "Sin número conectado";
    }
    meta.push("Alertas a: " + (s.recipients && s.recipients.length ? s.recipients.map(function (n) { return "+" + n; }).join(", ") : "ningún número configurado"));
    $("meta").innerHTML = meta.map(function (m) { return "<div>" + m.replace(/</g, "&lt;") + "</div>"; }).join("");
    var open = s.state === "open";
    $("btnQr").classList.toggle("hidden", open);
    $("btnTest").classList.toggle("hidden", !open);
    $("btnLogout").classList.toggle("hidden", !open);
  }

  function refresh() {
    return api("GET", "status").then(function (r) {
      if (r.status === 401) { logout(); $("loginMsg").textContent = "Contraseña incorrecta."; return; }
      if (!r.ok) { setMsg(r.body.error || "Error consultando el estado.", "err"); return; }
      render(r.body);
    }).catch(function () { setMsg("Sin conexión con el servidor.", "err"); });
  }

  function loadQr() {
    return api("POST", "qr").then(function (r) {
      if (!r.ok) { setMsg(r.body.error || "No se pudo generar el QR.", "err"); stopQr(); return; }
      if (r.body.state === "open") { refresh(); return; }
      if (r.body.qr) { $("qrImg").src = r.body.qr; $("qrBox").classList.remove("hidden"); setMsg(""); }
      else { setMsg("Generando QR…"); }
      if (r.body.pairingCode) { $("pairing").textContent = r.body.pairingCode; $("pairing").classList.remove("hidden"); }
    });
  }
  function stopQr() { clearInterval(qrTimer); qrTimer = null; $("qrBox").classList.add("hidden"); $("btnQr").disabled = false; }

  function start() {
    $("login").classList.add("hidden"); $("panel").classList.remove("hidden");
    refresh(); clearInterval(statusTimer); statusTimer = setInterval(refresh, 3000);
  }
  function logout() {
    pwd = null; try { sessionStorage.removeItem(KEY); } catch (e) {}
    clearInterval(statusTimer); stopQr();
    $("panel").classList.add("hidden"); $("login").classList.remove("hidden");
  }

  $("btnLogin").onclick = function () {
    pwd = $("pwd").value; $("loginMsg").textContent = "";
    api("GET", "status").then(function (r) {
      if (r.status === 401) { $("loginMsg").textContent = "Contraseña incorrecta."; return; }
      try { sessionStorage.setItem(KEY, pwd); } catch (e) {}
      start();
    }).catch(function () { $("loginMsg").textContent = "Sin conexión con el servidor."; });
  };
  $("pwd").addEventListener("keydown", function (e) { if (e.key === "Enter") $("btnLogin").click(); });

  $("btnQr").onclick = function () {
    $("btnQr").disabled = true; setMsg("Generando QR…");
    loadQr().then(function () { clearInterval(qrTimer); qrTimer = setInterval(loadQr, 30000); })
      .catch(function () { setMsg("No se pudo generar el QR.", "err"); stopQr(); });
  };
  $("btnTest").onclick = function () {
    $("btnTest").disabled = true; setMsg("Enviando…");
    api("POST", "test").then(function (r) {
      $("btnTest").disabled = false;
      if (!r.ok) { setMsg(r.body.error || "No se pudo enviar.", "err"); return; }
      var bad = r.body.results.filter(function (x) { return !x.ok; });
      setMsg(bad.length ? "Falló para: " + bad.map(function (x) { return "+" + x.number; }).join(", ") : "Mensaje de prueba enviado a " + r.body.results.length + " número(s).", bad.length ? "err" : "ok");
    });
  };
  $("btnLogout").onclick = function () {
    if (!confirm("¿Desconectar el número emisor? Las alertas por WhatsApp dejarán de enviarse.")) return;
    api("POST", "logout").then(function (r) { setMsg(r.ok ? "Número desconectado." : (r.body.error || "No se pudo desconectar."), r.ok ? "ok" : "err"); refresh(); });
  };

  if (pwd) start();
})();
</script>
</body>
</html>`;

export default router;
