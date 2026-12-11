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
import { getEnvRecipients } from "../lib/whatsapp";
import {
  BRANCHES,
  ROLES,
  ValidationError,
  listRecipients,
  createRecipient,
  updateRecipient,
  deleteRecipient,
  validateRecipient,
} from "../lib/recipients";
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

async function activeRecipientCount(): Promise<number | null> {
  try {
    const rows = await listRecipients();
    return rows.filter((r) => r.active).length + getEnvRecipients("").length;
  } catch (err) {
    logger.error({ err }, "WhatsApp panel: could not count recipients");
    return null;
  }
}

router.get("/whatsapp/status", requirePanelPassword, async (_req, res): Promise<void> => {
  const cfg = requireEvolution(res);
  if (!cfg) return;
  try {
    const [state, recipientCount] = await Promise.all([getConnectionState(cfg), activeRecipientCount()]);
    const info = state === "open" ? await getInstanceInfo(cfg) : { number: null, profileName: null };
    res.json({ state, instance: cfg.instance, ...info, recipientCount });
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

const TEST_TEXT = "✅ *Bread House*: mensaje de prueba. Las alertas de incidencias por WhatsApp están funcionando.";

async function sendTest(res: Response, numbers: string[]) {
  const cfg = requireEvolution(res);
  if (!cfg) return;
  const results = await Promise.allSettled(numbers.map((n) => sendText(cfg, n, TEST_TEXT)));
  res.json({
    results: results.map((r, i) => ({
      number: numbers[i],
      ok: r.status === "fulfilled",
      error: r.status === "rejected" ? String((r.reason as Error)?.message ?? r.reason).slice(0, 200) : undefined,
    })),
  });
}

router.post("/whatsapp/test", requirePanelPassword, async (_req, res): Promise<void> => {
  try {
    const rows = await listRecipients();
    const numbers = [...new Set([...rows.filter((r) => r.active).map((r) => r.phone), ...getEnvRecipients("")])];
    if (numbers.length === 0) {
      res.status(400).json({ error: "No hay destinatarios activos. Agrégalos en la pestaña Destinatarios." });
      return;
    }
    await sendTest(res, numbers);
  } catch (err) {
    logger.error({ err }, "WhatsApp panel: test failed");
    res.status(500).json({ error: "No se pudo enviar la prueba." });
  }
});

// ── Recipients ───────────────────────────────────────────────────────────
function recipientError(res: Response, err: unknown) {
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  logger.error({ err }, "WhatsApp panel: recipients operation failed");
  res.status(500).json({ error: "No se pudo guardar. Intenta de nuevo." });
}

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

router.get("/whatsapp/recipients", requirePanelPassword, async (_req, res): Promise<void> => {
  try {
    res.json({ recipients: await listRecipients(), branches: BRANCHES, roles: ROLES });
  } catch (err) {
    recipientError(res, err);
  }
});

router.post("/whatsapp/recipients", requirePanelPassword, async (req, res): Promise<void> => {
  try {
    res.status(201).json(await createRecipient(validateRecipient(req.body)));
  } catch (err) {
    recipientError(res, err);
  }
});

router.put("/whatsapp/recipients/:id", requirePanelPassword, async (req, res): Promise<void> => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: "ID inválido." });
    return;
  }
  try {
    const row = await updateRecipient(id, validateRecipient(req.body));
    if (!row) res.status(404).json({ error: "No existe ese destinatario." });
    else res.json(row);
  } catch (err) {
    recipientError(res, err);
  }
});

router.delete("/whatsapp/recipients/:id", requirePanelPassword, async (req, res): Promise<void> => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(400).json({ error: "ID inválido." });
    return;
  }
  try {
    if (await deleteRecipient(id)) res.json({ ok: true });
    else res.status(404).json({ error: "No existe ese destinatario." });
  } catch (err) {
    recipientError(res, err);
  }
});

router.post("/whatsapp/recipients/:id/test", requirePanelPassword, async (req, res): Promise<void> => {
  const id = parseId(String(req.params.id));
  try {
    const row = id ? (await listRecipients()).find((r) => r.id === id) : undefined;
    if (!row) {
      res.status(404).json({ error: "No existe ese destinatario." });
      return;
    }
    await sendTest(res, [row.phone]);
  } catch (err) {
    recipientError(res, err);
  }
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
  main { max-width:520px; margin:0 auto; padding:32px 16px 96px; }
  h1 { font-size:15px; letter-spacing:.08em; margin:0 0 4px; color:#fff; }
  h2 { font-size:13px; letter-spacing:.08em; margin:0 0 12px; color:var(--muted); font-weight:700; }
  .sub { color:var(--muted); font-size:14px; margin:0 0 24px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:20px; margin-bottom:16px; }
  label { display:block; font-size:13px; color:var(--muted); margin:12px 0 6px; }
  label:first-child { margin-top:0; }
  input[type=text], input[type=tel], input[type=password], select { width:100%; padding:12px 14px; border-radius:10px; border:1.5px solid var(--line); background:var(--bg); color:#fff; font-size:15px; outline:none; }
  input:focus, select:focus { border-color:var(--gold); }
  .check { display:flex; align-items:center; gap:10px; margin:8px 0; font-size:14px; color:var(--text); cursor:pointer; }
  .check input { width:18px; height:18px; accent-color:var(--gold); flex:none; }
  .check.disabled { opacity:.45; }
  .branches { display:grid; grid-template-columns:1fr 1fr; gap:0 12px; padding-left:4px; }
  button { width:100%; padding:12px; border:0; border-radius:10px; font-weight:600; font-size:15px; cursor:pointer; margin-top:10px; background:var(--gold); color:#0E0B08; }
  button.secondary { background:transparent; color:var(--text); border:1px solid var(--line); }
  button.danger { background:transparent; color:var(--bad); border:1px solid #E5534B55; }
  button.small { width:auto; padding:7px 12px; font-size:13px; margin:0; }
  button:disabled { opacity:.6; cursor:default; }
  .row { display:flex; gap:8px; }
  .row > * { flex:1; }
  .state { display:flex; align-items:center; gap:10px; font-weight:600; }
  .dot { width:10px; height:10px; border-radius:50%; background:var(--muted); flex:none; }
  .dot.ok { background:var(--ok); } .dot.wait { background:var(--gold); } .dot.bad { background:var(--bad); }
  .meta { color:var(--muted); font-size:13px; margin-top:6px; line-height:1.5; }
  .qr { display:block; width:100%; max-width:280px; margin:16px auto 8px; background:#fff; border-radius:12px; padding:10px; }
  .steps { color:var(--muted); font-size:13px; line-height:1.6; padding-left:18px; margin:8px 0 0; }
  .msg { font-size:13px; margin-top:10px; line-height:1.5; min-height:1em; }
  .msg.err { color:var(--bad); } .msg.ok { color:var(--ok); }
  .code { font-family: ui-monospace, Menlo, monospace; font-size:20px; letter-spacing:.15em; text-align:center; color:var(--gold); margin-top:8px; }
  .hidden { display:none !important; }
  .person { padding:14px 0; border-top:1px solid var(--line); }
  .person:first-child { border-top:0; padding-top:0; }
  .person-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
  .name { font-weight:600; color:#fff; }
  .person.off .name, .person.off .chips { opacity:.5; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
  .chip { font-size:12px; padding:3px 8px; border-radius:999px; background:#2A2018; color:var(--text); }
  .chip.gold { background:#C9A22725; color:var(--gold); }
  .chip.off { background:#E5534B20; color:var(--bad); }
  .actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; }
  .empty { color:var(--muted); font-size:14px; text-align:center; padding:12px 0; }
  nav.tabs { position:fixed; left:0; right:0; bottom:0; display:flex; background:#120E0A; border-top:1px solid var(--line); padding:8px max(8px, env(safe-area-inset-left)) calc(8px + env(safe-area-inset-bottom)); }
  nav.tabs button { margin:0 4px; background:transparent; color:var(--muted); border:0; font-size:14px; padding:10px; }
  nav.tabs button.active { background:#C9A22720; color:var(--gold); }
  .count { display:inline-block; min-width:18px; padding:0 5px; margin-left:6px; border-radius:999px; background:var(--gold); color:#0E0B08; font-size:11px; line-height:18px; }
</style>
</head>
<body>
<main>
  <h1>BREAD HOUSE · WHATSAPP</h1>
  <p class="sub">Alertas de incidencias por WhatsApp</p>

  <section id="login" class="card">
    <label for="pwd">Contraseña del panel</label>
    <input id="pwd" type="password" autocomplete="current-password" />
    <button id="btnLogin">Ingresar</button>
    <p id="loginMsg" class="msg err"></p>
  </section>

  <section id="tabConn" class="hidden">
    <div class="card">
      <h2>NÚMERO EMISOR</h2>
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
      <button id="btnTest" class="secondary hidden">Enviar prueba a todos los destinatarios</button>
      <button id="btnLogout" class="danger hidden">Desconectar número</button>
      <p id="msg" class="msg"></p>
    </div>
  </section>

  <section id="tabPeople" class="hidden">
    <div id="formCard" class="card hidden">
      <h2 id="formTitle">NUEVO DESTINATARIO</h2>
      <label for="fName">Nombre</label>
      <input id="fName" type="text" maxlength="100" placeholder="Ej. Ana Rodríguez" />
      <label for="fPhone">Número de WhatsApp</label>
      <input id="fPhone" type="tel" placeholder="Ej. 8888 7777 o +506 8888 7777" />
      <label for="fRole">Rol</label>
      <select id="fRole"></select>
      <label>Restaurantes</label>
      <label class="check"><input id="fAll" type="checkbox" checked /> Todos los restaurantes</label>
      <div id="fBranches" class="branches"></div>
      <label class="check" style="margin-top:12px"><input id="fActive" type="checkbox" checked /> Activo (recibe alertas)</label>
      <div class="row"><button id="btnCancel" class="secondary">Cancelar</button><button id="btnSave">Guardar</button></div>
      <p id="formMsg" class="msg err"></p>
    </div>

    <div class="card">
      <h2>DESTINATARIOS</h2>
      <div id="people"></div>
      <button id="btnAdd">+ Agregar destinatario</button>
      <p id="peopleMsg" class="msg"></p>
    </div>
  </section>
</main>

<nav id="tabs" class="tabs hidden">
  <button data-tab="tabConn" class="active">Conexión</button>
  <button data-tab="tabPeople">Destinatarios<span id="peopleCount" class="count hidden"></span></button>
</nav>

<script>
(function () {
  var KEY = "bh_wa_panel", TAB_KEY = "bh_wa_tab";
  var pwd = null;
  try { pwd = sessionStorage.getItem(KEY); } catch (e) {}
  var $ = function (id) { return document.getElementById(id); };
  var statusTimer = null, qrTimer = null;
  var people = [], BRANCHES = [], ROLES = [], editingId = null;
  var base = location.pathname.replace(/\\/+$/, "");

  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function api(method, path, body) {
    var opts = { method: method, headers: { "x-panel-password": pwd || "" } };
    if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(base + "/" + path, opts)
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) {
        if (r.status === 401) { logout(); $("loginMsg").textContent = "Contraseña incorrecta."; }
        return { ok: r.ok, status: r.status, body: b };
      }); });
  }
  function setMsg(id, text, kind) { $(id).textContent = text || ""; $(id).className = "msg " + (kind || ""); }

  // ── Tabs ──
  function showTab(id) {
    ["tabConn", "tabPeople"].forEach(function (t) { $(t).classList.toggle("hidden", t !== id); });
    Array.prototype.forEach.call(document.querySelectorAll("#tabs button"), function (b) { b.classList.toggle("active", b.getAttribute("data-tab") === id); });
    try { sessionStorage.setItem(TAB_KEY, id); } catch (e) {}
    if (id === "tabPeople") loadPeople();
  }
  Array.prototype.forEach.call(document.querySelectorAll("#tabs button"), function (b) { b.onclick = function () { showTab(b.getAttribute("data-tab")); }; });

  // ── Connection ──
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
    if (s.recipientCount != null) meta.push(s.recipientCount ? s.recipientCount + " destinatario(s) activo(s)" : "Sin destinatarios: agrégalos en la pestaña Destinatarios");
    $("meta").innerHTML = meta.map(function (m) { return "<div>" + esc(m) + "</div>"; }).join("");
    var open = s.state === "open";
    $("btnQr").classList.toggle("hidden", open);
    $("btnTest").classList.toggle("hidden", !open);
    $("btnLogout").classList.toggle("hidden", !open);
  }
  function refresh() {
    return api("GET", "status").then(function (r) {
      if (r.status === 401) return;
      if (!r.ok) { setMsg("msg", r.body.error || "Error consultando el estado.", "err"); return; }
      render(r.body);
    }).catch(function () { setMsg("msg", "Sin conexión con el servidor.", "err"); });
  }
  function loadQr() {
    return api("POST", "qr").then(function (r) {
      if (!r.ok) { setMsg("msg", r.body.error || "No se pudo generar el QR.", "err"); stopQr(); return; }
      if (r.body.state === "open") { refresh(); return; }
      if (r.body.qr) { $("qrImg").src = r.body.qr; $("qrBox").classList.remove("hidden"); setMsg("msg", ""); }
      else { setMsg("msg", "Generando QR…"); }
      if (r.body.pairingCode) { $("pairing").textContent = r.body.pairingCode; $("pairing").classList.remove("hidden"); }
    });
  }
  function stopQr() { clearInterval(qrTimer); qrTimer = null; $("qrBox").classList.add("hidden"); $("btnQr").disabled = false; }

  $("btnQr").onclick = function () {
    $("btnQr").disabled = true; setMsg("msg", "Generando QR…");
    loadQr().then(function () { clearInterval(qrTimer); qrTimer = setInterval(loadQr, 30000); })
      .catch(function () { setMsg("msg", "No se pudo generar el QR.", "err"); stopQr(); });
  };
  function reportTest(r, msgId) {
    if (!r.ok) { setMsg(msgId, r.body.error || "No se pudo enviar.", "err"); return; }
    var bad = r.body.results.filter(function (x) { return !x.ok; });
    setMsg(msgId, bad.length ? "Falló para: " + bad.map(function (x) { return "+" + x.number; }).join(", ") + ". ¿Está conectado el número emisor?" : "Mensaje de prueba enviado a " + r.body.results.length + " número(s).", bad.length ? "err" : "ok");
  }
  $("btnTest").onclick = function () {
    $("btnTest").disabled = true; setMsg("msg", "Enviando…");
    api("POST", "test").then(function (r) { $("btnTest").disabled = false; reportTest(r, "msg"); });
  };
  $("btnLogout").onclick = function () {
    if (!confirm("¿Desconectar el número emisor? Las alertas por WhatsApp dejarán de enviarse.")) return;
    api("POST", "logout").then(function (r) { setMsg("msg", r.ok ? "Número desconectado." : (r.body.error || "No se pudo desconectar."), r.ok ? "ok" : "err"); refresh(); });
  };

  // ── Recipients ──
  function renderPeople() {
    var active = people.filter(function (p) { return p.active; }).length;
    $("peopleCount").textContent = active; $("peopleCount").classList.toggle("hidden", !active);
    if (!people.length) { $("people").innerHTML = '<div class="empty">Todavía no hay destinatarios. Agrega a quienes deben recibir las incidencias.</div>'; return; }
    $("people").innerHTML = people.map(function (p) {
      var chips = p.allBranches ? '<span class="chip gold">Todos los restaurantes</span>' : p.branches.map(function (b) { return '<span class="chip">' + esc(b) + "</span>"; }).join("");
      if (!p.active) chips += '<span class="chip off">Pausado</span>';
      return '<div class="person' + (p.active ? "" : " off") + '">' +
        '<div class="person-head"><div><div class="name">' + esc(p.name) + '</div><div class="meta">' + esc(p.role) + " · +" + esc(p.phone) + "</div></div></div>" +
        '<div class="chips">' + chips + "</div>" +
        '<div class="actions">' +
          '<button class="small secondary" data-act="edit" data-id="' + p.id + '">Editar</button>' +
          '<button class="small secondary" data-act="toggle" data-id="' + p.id + '">' + (p.active ? "Pausar" : "Activar") + "</button>" +
          '<button class="small secondary" data-act="test" data-id="' + p.id + '">Probar</button>' +
          '<button class="small danger" data-act="delete" data-id="' + p.id + '">Eliminar</button>' +
        "</div></div>";
    }).join("");
  }
  function loadPeople() {
    return api("GET", "recipients").then(function (r) {
      if (r.status === 401) return;
      if (!r.ok) { setMsg("peopleMsg", r.body.error || "No se pudieron cargar los destinatarios.", "err"); return; }
      people = r.body.recipients; BRANCHES = r.body.branches; ROLES = r.body.roles;
      renderPeople();
    }).catch(function () { setMsg("peopleMsg", "Sin conexión con el servidor.", "err"); });
  }
  function payloadOf(p) { return { name: p.name, phone: p.phone, role: p.role, allBranches: p.allBranches, branches: p.branches, active: p.active }; }

  function syncAll() {
    var all = $("fAll").checked;
    Array.prototype.forEach.call($("fBranches").querySelectorAll("input"), function (i) { i.disabled = all; i.parentNode.classList.toggle("disabled", all); });
  }
  $("fAll").onchange = syncAll;

  function openForm(p) {
    editingId = p ? p.id : null;
    $("formTitle").textContent = p ? "EDITAR DESTINATARIO" : "NUEVO DESTINATARIO";
    $("fName").value = p ? p.name : "";
    $("fPhone").value = p ? "+" + p.phone : "";
    $("fRole").innerHTML = ROLES.map(function (r) { return "<option>" + esc(r) + "</option>"; }).join("");
    if (p) $("fRole").value = p.role;
    $("fAll").checked = p ? p.allBranches : true;
    $("fActive").checked = p ? p.active : true;
    $("fBranches").innerHTML = BRANCHES.map(function (b, i) {
      var on = p && !p.allBranches && p.branches.indexOf(b) >= 0;
      return '<label class="check"><input type="checkbox" value="' + esc(b) + '"' + (on ? " checked" : "") + " /> " + esc(b) + "</label>";
    }).join("");
    syncAll(); setMsg("formMsg", "", "err");
    $("formCard").classList.remove("hidden"); $("btnAdd").classList.add("hidden");
    $("fName").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function closeForm() { editingId = null; $("formCard").classList.add("hidden"); $("btnAdd").classList.remove("hidden"); }

  $("btnAdd").onclick = function () { setMsg("peopleMsg", ""); openForm(null); };
  $("btnCancel").onclick = closeForm;
  $("btnSave").onclick = function () {
    var body = {
      name: $("fName").value, phone: $("fPhone").value, role: $("fRole").value,
      allBranches: $("fAll").checked, active: $("fActive").checked,
      branches: Array.prototype.filter.call($("fBranches").querySelectorAll("input"), function (i) { return i.checked; }).map(function (i) { return i.value; }),
    };
    $("btnSave").disabled = true;
    api(editingId ? "PUT" : "POST", editingId ? "recipients/" + editingId : "recipients", body).then(function (r) {
      $("btnSave").disabled = false;
      if (!r.ok) { setMsg("formMsg", r.body.error || "No se pudo guardar.", "err"); return; }
      var wasEdit = !!editingId; closeForm();
      setMsg("peopleMsg", wasEdit ? "Cambios guardados." : "Destinatario agregado.", "ok");
      loadPeople();
    }).catch(function () { $("btnSave").disabled = false; setMsg("formMsg", "Sin conexión con el servidor.", "err"); });
  };

  $("people").onclick = function (e) {
    var b = e.target.closest("button[data-act]"); if (!b) return;
    var id = Number(b.getAttribute("data-id")), p = people.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var act = b.getAttribute("data-act");
    if (act === "edit") { openForm(p); return; }
    if (act === "toggle") {
      var body = payloadOf(p); body.active = !p.active;
      api("PUT", "recipients/" + id, body).then(function (r) { setMsg("peopleMsg", r.ok ? (body.active ? "Activado." : "Pausado: no recibirá alertas.") : (r.body.error || "No se pudo actualizar."), r.ok ? "ok" : "err"); loadPeople(); });
      return;
    }
    if (act === "test") {
      b.disabled = true; setMsg("peopleMsg", "Enviando prueba a " + p.name + "…");
      api("POST", "recipients/" + id + "/test").then(function (r) { b.disabled = false; reportTest(r, "peopleMsg"); });
      return;
    }
    if (act === "delete") {
      if (!confirm("¿Eliminar a " + p.name + "? Dejará de recibir alertas.")) return;
      api("DELETE", "recipients/" + id).then(function (r) { setMsg("peopleMsg", r.ok ? "Destinatario eliminado." : (r.body.error || "No se pudo eliminar."), r.ok ? "ok" : "err"); loadPeople(); });
    }
  };

  // ── Session ──
  function start() {
    $("login").classList.add("hidden"); $("tabs").classList.remove("hidden");
    var tab = "tabConn"; try { tab = sessionStorage.getItem(TAB_KEY) || tab; } catch (e) {}
    showTab(tab);
    if (tab !== "tabPeople") loadPeople();
    refresh(); clearInterval(statusTimer); statusTimer = setInterval(refresh, 5000);
  }
  function logout() {
    pwd = null; try { sessionStorage.removeItem(KEY); } catch (e) {}
    clearInterval(statusTimer); stopQr(); closeForm();
    ["tabConn", "tabPeople", "tabs"].forEach(function (t) { $(t).classList.add("hidden"); });
    $("login").classList.remove("hidden");
  }
  $("btnLogin").onclick = function () {
    pwd = $("pwd").value; $("loginMsg").textContent = "";
    api("GET", "status").then(function (r) {
      if (r.status === 401) return;
      try { sessionStorage.setItem(KEY, pwd); } catch (e) {}
      start();
    }).catch(function () { $("loginMsg").textContent = "Sin conexión con el servidor."; });
  };
  $("pwd").addEventListener("keydown", function (e) { if (e.key === "Enter") $("btnLogin").click(); });

  if (pwd) start();
})();
</script>
</body>
</html>`;

export default router;
