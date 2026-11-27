import { useState, useEffect, useCallback, useRef } from "react";
import {
  useGetIncidents,
  useGetIncident,
  getGetIncidentsQueryKey,
  getGetIncidentQueryKey,
  useCreateResolution,
  useCreateAiFeedback,
} from "@workspace/api-client-react";
import type { Incident } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getSeverityColor, getSeverityBg, formatTimeAgo } from "@/lib/severity";
import { playAlertSound, unlockAudio, isAudioUnlocked } from "@/lib/notification-sound";

const BRANCHES = ["Todos", "Cartago", "Escazú", "Pinares de Curridabat", "San Pedro", "Tres Ríos"];
const ADMIN_PASSWORD = "breadhouse2026";

function PasswordGate({ onAuth }: { onAuth: () => void }) {
  const [pwd, setPwd] = useState("");
  const [error, setError] = useState(false);

  const submit = () => {
    if (pwd === ADMIN_PASSWORD) {
      unlockAudio();
      sessionStorage.setItem("staff_auth", "1");
      onAuth();
    } else {
      setError(true);
      setPwd("");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "#0E0B08" }}>
      <div className="w-full max-w-sm p-8 rounded-2xl" style={{ background: "#1A1410", border: "1px solid #2A2018" }}>
        <h1 className="text-xl font-bold mb-1 text-white" style={{ fontFamily: "'DM Mono', monospace" }}>BREAD HOUSE STAFF</h1>
        <p className="text-sm mb-6" style={{ color: "#6A5A4A", fontFamily: "'DM Sans', sans-serif" }}>Acceso al panel de incidencias</p>
        <input
          data-testid="input-password"
          type="password"
          value={pwd}
          onChange={e => { setPwd(e.target.value); setError(false); }}
          onKeyDown={e => e.key === "Enter" && submit()}
          placeholder="Contraseña"
          className="w-full px-4 py-3 rounded-xl mb-3 text-white outline-none"
          style={{ background: "#0E0B08", border: `1.5px solid ${error ? "#E5534B" : "#2A2018"}`, fontFamily: "'DM Sans', sans-serif" }}
        />
        {error && <p className="text-sm mb-3" style={{ color: "#E5534B", fontFamily: "'DM Sans', sans-serif" }}>Contraseña incorrecta</p>}
        <button
          data-testid="btn-login"
          onClick={submit}
          className="w-full py-3 rounded-xl font-semibold text-white transition-all"
          style={{ background: "#C9A227", fontFamily: "'DM Sans', sans-serif" }}
        >
          Ingresar
        </button>
      </div>
    </div>
  );
}

function AISolutionCard({ solution }: { solution: { solutionText: string } | null }) {
  if (!solution) {
    return (
      <div className="rounded-xl p-4 mb-4" style={{ border: "1.5px solid #C9A22740", background: "#C9A22708" }}>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs font-bold tracking-wider" style={{ color: "#C9A227", fontFamily: "'DM Mono', monospace" }}>RECOMENDACION DEL SISTEMA</span>
        </div>
        <div className="space-y-2">
          <div className="h-3 rounded animate-pulse" style={{ background: "#C9A22720", width: "80%" }} />
          <div className="h-3 rounded animate-pulse" style={{ background: "#C9A22720", width: "65%" }} />
          <div className="h-3 rounded animate-pulse" style={{ background: "#C9A22720", width: "72%" }} />
        </div>
        <p className="text-xs mt-3" style={{ color: "#6A5A4A", fontFamily: "'DM Sans', sans-serif" }}>Generando recomendación...</p>
      </div>
    );
  }

  const sections = solution.solutionText.split(/\n(?=ACCIÓN INMEDIATA|OPCIONES DE SOLUCIÓN|FRASE SUGERIDA)/).filter(Boolean);

  return (
    <div className="rounded-xl p-4 mb-4" style={{ border: "1.5px solid #C9A227", background: "#C9A22708" }}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-bold tracking-wider" style={{ color: "#C9A227", fontFamily: "'DM Mono', monospace" }}>RECOMENDACION DEL SISTEMA</span>
      </div>
      <div className="space-y-3">
        {sections.map((section, i) => {
          const lines = section.trim().split("\n");
          const title = lines[0];
          const body = lines.slice(1).join("\n").trim();
          return (
            <div key={i}>
              <p className="text-xs font-bold mb-1" style={{ color: "#C9A227", fontFamily: "'DM Mono', monospace" }}>{title}</p>
              <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: "#D0C0B0", fontFamily: "'DM Sans', sans-serif" }}>{body}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function IncidentCard({
  incident,
  isSelected,
  onClick,
}: {
  incident: Incident;
  isSelected: boolean;
  onClick: () => void;
}) {
  const [timeAgo, setTimeAgo] = useState(formatTimeAgo(incident.submittedAt));

  useEffect(() => {
    const interval = setInterval(() => setTimeAgo(formatTimeAgo(incident.submittedAt)), 30000);
    return () => clearInterval(interval);
  }, [incident.submittedAt]);

  const sevColor = getSeverityColor(incident.scoreProduct, incident.scoreService);

  return (
    <button
      data-testid={`card-incident-${incident.id}`}
      onClick={onClick}
      className="w-full text-left p-3 rounded-xl mb-2 transition-all animate-slide-in"
      style={{
        background: isSelected ? "#2A1E12" : "#1A1208",
        border: `1.5px solid ${isSelected ? "#C9A227" : "#2A2018"}`,
      }}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-bold" style={{ color: "#C9A227", fontFamily: "'DM Mono', monospace" }}>
          #{incident.sessionOrder} PRIORIDAD
        </span>
        <div className="flex items-center gap-1.5">
          {incident.isResolved ? (
            <div className="w-2 h-2 rounded-full" style={{ background: "#4CAF7D" }} />
          ) : (
            <div className="w-2 h-2 rounded-full animate-pulse-dot" style={{ background: "#E5534B" }} />
          )}
          <span className="text-xs" style={{ color: "#6A5A4A", fontFamily: "'DM Mono', monospace" }}>{timeAgo}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-sm font-semibold text-white" style={{ fontFamily: "'DM Sans', sans-serif" }}>
          Mesa {incident.tableNumber ?? "–"}
        </span>
        <span className="text-xs" style={{ color: "#6A5A4A" }}>·</span>
        <span className="text-xs" style={{ color: "#9A8A7A", fontFamily: "'DM Sans', sans-serif" }}>{incident.branch}</span>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-2">
        <span className="text-xs px-2 py-0.5 rounded-full font-bold" style={{ background: `${sevColor}25`, color: sevColor, fontFamily: "'DM Mono', monospace" }}>
          P:{incident.scoreProduct}/10
        </span>
        <span className="text-xs px-2 py-0.5 rounded-full font-bold" style={{ background: `${sevColor}25`, color: sevColor, fontFamily: "'DM Mono', monospace" }}>
          S:{incident.scoreService}/10
        </span>
        {!incident.waitAcceptable && (
          <span className="text-xs px-2 py-0.5 rounded-full font-bold" style={{ background: "#E5534B25", color: "#E5534B", fontFamily: "'DM Mono', monospace" }}>
            ⏱ ESPERA
          </span>
        )}
      </div>

      {incident.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {incident.tags.map(tag => (
            <span key={tag} className="text-xs px-1.5 py-0.5 rounded" style={{ background: "#2A2018", color: "#9A8A7A", fontFamily: "'DM Mono', monospace" }}>
              {tag}
            </span>
          ))}
        </div>
      )}

      <p className="text-xs leading-relaxed" style={{ color: "#7A6A5A", fontFamily: "'DM Sans', sans-serif" }}>
        {incident.suggestion.slice(0, 80)}{incident.suggestion.length > 80 ? "..." : ""}
      </p>
    </button>
  );
}

function DetailPanel({ id }: { id: number }) {
  const qc = useQueryClient();
  const { data: incident, isLoading } = useGetIncident(id, {
    query: { queryKey: getGetIncidentQueryKey(id), refetchInterval: 5000 },
  });
  const createResolution = useCreateResolution();
  const createFeedback = useCreateAiFeedback();

  const [resolvedBy, setResolvedBy] = useState("Mesero");
  const [resolutionNote, setResolutionNote] = useState("");
  const [feedbackRating, setFeedbackRating] = useState<string | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSaved, setFeedbackSaved] = useState(false);

  const handleResolve = async () => {
    if (!incident) return;
    await createResolution.mutateAsync({
      data: { submissionId: incident.id, resolvedBy, resolutionNote },
    });
    qc.invalidateQueries({ queryKey: getGetIncidentQueryKey(id) });
    qc.invalidateQueries({ queryKey: ["getIncidents"] });
  };

  const handleFeedback = async () => {
    if (!incident?.aiSolution || !feedbackRating) return;
    await createFeedback.mutateAsync({
      data: {
        aiSolutionId: incident.aiSolution.id,
        submissionId: incident.id,
        rating: feedbackRating as "USEFUL" | "GENERIC" | "NOT_USEFUL" | "PARTIALLY_USEFUL",
        staffComment: feedbackComment || null,
        resolvedBy,
      },
    });
    setFeedbackSaved(true);
  };

  if (isLoading) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="animate-spin w-6 h-6 rounded-full border-2 border-transparent" style={{ borderTopColor: "#C9A227" }} />
      </div>
    );
  }

  if (!incident) return null;

  const sevColor = getSeverityColor(incident.scoreProduct, incident.scoreService);
  const detail = incident as any;

  return (
    <div className="flex-1 overflow-y-auto p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <span className="text-sm font-bold" style={{ color: "#C9A227", fontFamily: "'DM Mono', monospace" }}>
            #{incident.sessionOrder} PRIORIDAD
          </span>
          <span className="text-xs px-2 py-1 rounded-full" style={{ background: incident.isResolved ? "#4CAF7D25" : "#E5534B25", color: incident.isResolved ? "#4CAF7D" : "#E5534B", fontFamily: "'DM Mono', monospace" }}>
            {incident.isResolved ? "RESUELTO" : "PENDIENTE"}
          </span>
        </div>
        <h2 className="text-xl font-bold text-white mb-1" style={{ fontFamily: "'DM Sans', sans-serif" }}>
          Mesa {incident.tableNumber ?? "–"} · {incident.branch}
        </h2>
        <p className="text-sm" style={{ color: "#6A5A4A", fontFamily: "'DM Mono', monospace" }}>
          {formatTimeAgo(incident.submittedAt)} · Visita #{incident.sessionOrder} del día
        </p>
      </div>

      {/* Scores */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 rounded-xl" style={{ background: getSeverityBg(incident.scoreProduct, incident.scoreService) }}>
          <p className="text-xs mb-1" style={{ color: "#9A8A7A", fontFamily: "'DM Mono', monospace" }}>PRODUCTO</p>
          <p className="text-2xl font-bold" style={{ color: sevColor, fontFamily: "'DM Mono', monospace" }}>{incident.scoreProduct}<span className="text-sm">/10</span></p>
        </div>
        <div className="p-3 rounded-xl" style={{ background: getSeverityBg(incident.scoreProduct, incident.scoreService) }}>
          <p className="text-xs mb-1" style={{ color: "#9A8A7A", fontFamily: "'DM Mono', monospace" }}>ATENCIÓN</p>
          <p className="text-2xl font-bold" style={{ color: sevColor, fontFamily: "'DM Mono', monospace" }}>{incident.scoreService}<span className="text-sm">/10</span></p>
        </div>
      </div>

      {/* Badges */}
      <div className="flex flex-wrap gap-2 mb-4">
        {!incident.waitAcceptable && (
          <span className="text-xs px-2 py-1 rounded-full font-bold" style={{ background: "#E5534B25", color: "#E5534B", fontFamily: "'DM Mono', monospace" }}>⏱ ESPERA INACEPTABLE</span>
        )}
        {incident.tags.map(tag => (
          <span key={tag} className="text-xs px-2 py-1 rounded-full" style={{ background: "#2A2018", color: "#9A8A7A", fontFamily: "'DM Mono', monospace" }}>{tag}</span>
        ))}
      </div>

      {/* Suggestion */}
      <div className="rounded-xl p-4 mb-4" style={{ background: "#1A1410", border: "1px solid #2A2018" }}>
        <p className="text-xs mb-2 font-bold" style={{ color: "#6A5A4A", fontFamily: "'DM Mono', monospace" }}>COMENTARIO DEL CLIENTE</p>
        <p className="text-sm leading-relaxed" style={{ color: "#D0C0B0", fontFamily: "'DM Sans', sans-serif" }}>"{incident.suggestion}"</p>
      </div>

      {/* AI Solution */}
      <AISolutionCard solution={incident.aiSolution} />

      {/* Resolution form */}
      {!incident.isResolved && (
        <div className="rounded-xl p-4 mb-4" style={{ background: "#1A1410", border: "1px solid #2A2018" }}>
          <p className="text-xs font-bold mb-3" style={{ color: "#9A8A7A", fontFamily: "'DM Mono', monospace" }}>MARCAR COMO RESUELTO</p>
          <textarea
            data-testid="input-resolution-note"
            value={resolutionNote}
            onChange={e => setResolutionNote(e.target.value)}
            placeholder="¿Cómo se resolvió?"
            rows={3}
            className="w-full px-3 py-2.5 rounded-lg mb-3 text-sm resize-none outline-none"
            style={{ background: "#0E0B08", border: "1px solid #2A2018", color: "#D0C0B0", fontFamily: "'DM Sans', sans-serif" }}
          />
          <select
            data-testid="select-resolved-by"
            value={resolvedBy}
            onChange={e => setResolvedBy(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg mb-3 text-sm outline-none"
            style={{ background: "#0E0B08", border: "1px solid #2A2018", color: "#D0C0B0", fontFamily: "'DM Sans', sans-serif" }}
          >
            <option>Mesero</option>
            <option>Supervisor</option>
            <option>Gerente</option>
            <option>Cocina</option>
          </select>
          <button
            data-testid="btn-resolve"
            onClick={handleResolve}
            disabled={createResolution.isPending}
            className="w-full py-3 rounded-xl font-semibold text-white transition-all"
            style={{ background: "#4CAF7D", fontFamily: "'DM Sans', sans-serif", opacity: createResolution.isPending ? 0.7 : 1 }}
          >
            {createResolution.isPending ? "Guardando..." : "Marcar como resuelto ✓"}
          </button>
        </div>
      )}

      {/* AI Feedback */}
      {incident.isResolved && incident.aiSolution && (
        <div className="rounded-xl p-4" style={{ background: "#1A1410", border: "1px solid #2A2018" }}>
          <p className="text-xs font-bold mb-3" style={{ color: "#9A8A7A", fontFamily: "'DM Mono', monospace" }}>EVALUAR RECOMENDACIÓN IA</p>
          {feedbackSaved || (detail.aiFeedback) ? (
            <p className="text-sm" style={{ color: "#4CAF7D", fontFamily: "'DM Sans', sans-serif" }}>
              ✓ Evaluación guardada: {detail.aiFeedback?.rating ?? feedbackRating}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 mb-3">
                {[
                  { key: "USEFUL", label: "✅ ÚTIL" },
                  { key: "GENERIC", label: "⚠️ GENÉRICA" },
                  { key: "NOT_USEFUL", label: "❌ NO ÚTIL" },
                  { key: "PARTIALLY_USEFUL", label: "🔶 PARCIAL" },
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    data-testid={`btn-feedback-${key}`}
                    onClick={() => setFeedbackRating(key)}
                    className="py-2 px-3 rounded-lg text-sm font-medium transition-all"
                    style={{
                      background: feedbackRating === key ? "#C9A227" : "#0E0B08",
                      color: feedbackRating === key ? "#fff" : "#9A8A7A",
                      border: `1px solid ${feedbackRating === key ? "#C9A227" : "#2A2018"}`,
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                data-testid="input-feedback-comment"
                type="text"
                value={feedbackComment}
                onChange={e => setFeedbackComment(e.target.value)}
                placeholder="Comentario opcional"
                className="w-full px-3 py-2.5 rounded-lg mb-3 text-sm outline-none"
                style={{ background: "#0E0B08", border: "1px solid #2A2018", color: "#D0C0B0", fontFamily: "'DM Sans', sans-serif" }}
              />
              <button
                data-testid="btn-save-feedback"
                onClick={handleFeedback}
                disabled={!feedbackRating || createFeedback.isPending}
                className="w-full py-2.5 rounded-xl font-semibold transition-all"
                style={{
                  background: feedbackRating ? "#C9A227" : "#2A2018",
                  color: feedbackRating ? "#fff" : "#6A5A4A",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                {createFeedback.isPending ? "Guardando..." : "Guardar evaluación"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function StaffDashboard() {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem("staff_auth") === "1");
  const [branch, setBranch] = useState("Todos");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const branchParam = branch !== "Todos" ? branch : undefined;
  const { data: incidents = [] } = useGetIncidents(
    { branch: branchParam },
    { query: { queryKey: getGetIncidentsQueryKey({ branch: branchParam }), refetchInterval: 15000 } },
  );

  const [soundOn, setSoundOn] = useState(() => localStorage.getItem("staff_sound") !== "0");
  const [audioReady, setAudioReady] = useState(() => isAudioUnlocked());
  const seenIdsRef = useRef<Set<number>>(new Set());
  const baselineKeyRef = useRef<string | null>(null);

  // Any click/key on the page unlocks audio (browser autoplay policy).
  useEffect(() => {
    if (audioReady) return;
    const unlock = () => { unlockAudio(); setAudioReady(true); };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [audioReady]);

  // Real-time push from the server: ring immediately when a new incident is created.
  const qc = useQueryClient();
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  useEffect(() => {
    if (!authed) return;
    const es = new EventSource("/api/events/incidents");
    es.addEventListener("incident", (e) => {
      try {
        const evt = JSON.parse((e as MessageEvent).data) as { id: number; branch: string };
        if (seenIdsRef.current.has(evt.id)) return;
        if (branch !== "Todos" && evt.branch !== branch) return;
        seenIdsRef.current.add(evt.id);
        if (soundOnRef.current) playAlertSound();
        qc.invalidateQueries({ queryKey: ["/api/incidents"] });
      } catch {
        /* ignore malformed event */
      }
    });
    return () => es.close();
  }, [authed, branch, qc]);

  // Fallback (if the live connection drops): detect new incidents on each poll.
  useEffect(() => {
    const key = branch;
    if (baselineKeyRef.current !== key) {
      // First load or branch filter changed: record current incidents silently.
      if (incidents.length > 0 || baselineKeyRef.current === null) {
        incidents.forEach(i => seenIdsRef.current.add(i.id));
        baselineKeyRef.current = key;
      }
      return;
    }
    const fresh = incidents.filter(i => !seenIdsRef.current.has(i.id));
    fresh.forEach(i => seenIdsRef.current.add(i.id));
    if (soundOn && fresh.some(i => !i.isResolved)) playAlertSound();
  }, [incidents, branch, soundOn]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localStorage.setItem("staff_sound", next ? "1" : "0");
    if (next) { unlockAudio(); setAudioReady(true); playAlertSound(); }
  };

  const active = incidents.filter(i => !i.isResolved);
  const resolved = incidents.filter(i => i.isResolved);
  const avgScore = active.length > 0
    ? active.reduce((sum, i) => sum + (i.scoreProduct + i.scoreService) / 2, 0) / active.length
    : null;

  if (!authed) return <PasswordGate onAuth={() => setAuthed(true)} />;

  return (
    <div className="min-h-screen flex" style={{ background: "#0E0B08" }}>
      {/* Sidebar */}
      <div className="w-72 flex-shrink-0 flex flex-col border-r overflow-hidden" style={{ borderColor: "#2A2018", background: "#0E0B08" }}>
        {/* Header */}
        <div className="p-4 border-b" style={{ borderColor: "#2A2018" }}>
          <div className="flex items-center justify-between">
            <h1 className="text-sm font-bold tracking-wider text-white" style={{ fontFamily: "'DM Mono', monospace" }}>BREAD HOUSE STAFF</h1>
            <button
              data-testid="btn-toggle-sound"
              onClick={toggleSound}
              title={soundOn ? "Silenciar alertas" : "Activar sonido de alertas"}
              className="text-xs px-2 py-1 rounded-md"
              style={{ background: soundOn ? "#C9A22725" : "#2A2018", color: soundOn ? "#C9A227" : "#6A5A4A", fontFamily: "'DM Mono', monospace" }}
            >
              {soundOn ? "🔔 ON" : "🔕 OFF"}
            </button>
          </div>
          {soundOn && !audioReady && (
            <p className="mt-2 text-xs" style={{ color: "#C9A227", fontFamily: "'DM Sans', sans-serif" }}>
              Haz clic en cualquier parte para activar el sonido de alertas
            </p>
          )}
          <select
            data-testid="select-branch-filter"
            value={branch}
            onChange={e => setBranch(e.target.value)}
            className="mt-3 w-full px-3 py-2 rounded-lg text-sm outline-none"
            style={{ background: "#1A1410", border: "1px solid #2A2018", color: "#D0C0B0", fontFamily: "'DM Sans', sans-serif" }}
          >
            {BRANCHES.map(b => <option key={b}>{b}</option>)}
          </select>
        </div>

        {/* Stats strip */}
        <div className="grid grid-cols-3 border-b" style={{ borderColor: "#2A2018" }}>
          <div className="p-3 text-center border-r" style={{ borderColor: "#2A2018" }}>
            <p className="text-xl font-bold" style={{ color: "#E5534B", fontFamily: "'DM Mono', monospace" }}>{active.length}</p>
            <p className="text-xs" style={{ color: "#6A5A4A", fontFamily: "'DM Mono', monospace" }}>PEND.</p>
          </div>
          <div className="p-3 text-center border-r" style={{ borderColor: "#2A2018" }}>
            <p className="text-xl font-bold" style={{ color: "#4CAF7D", fontFamily: "'DM Mono', monospace" }}>{resolved.length}</p>
            <p className="text-xs" style={{ color: "#6A5A4A", fontFamily: "'DM Mono', monospace" }}>RESUEL.</p>
          </div>
          <div className="p-3 text-center">
            <p className="text-xl font-bold" style={{ color: "#C9A227", fontFamily: "'DM Mono', monospace" }}>
              {avgScore ? avgScore.toFixed(1) : "–"}
            </p>
            <p className="text-xs" style={{ color: "#6A5A4A", fontFamily: "'DM Mono', monospace" }}>SCORE</p>
          </div>
        </div>

        {/* Incident list */}
        <div className="flex-1 overflow-y-auto p-3">
          {active.length === 0 && (
            <div className="text-center py-8">
              <p className="text-sm" style={{ color: "#6A5A4A", fontFamily: "'DM Sans', sans-serif" }}>Sin incidencias activas</p>
            </div>
          )}
          {active.map(incident => (
            <IncidentCard
              key={incident.id}
              incident={incident}
              isSelected={selectedId === incident.id}
              onClick={() => setSelectedId(incident.id)}
            />
          ))}

          {resolved.length > 0 && (
            <details className="mt-4">
              <summary className="text-xs font-bold cursor-pointer mb-2" style={{ color: "#6A5A4A", fontFamily: "'DM Mono', monospace" }}>
                RESUELTAS HOY ({resolved.length})
              </summary>
              {resolved.map(incident => (
                <IncidentCard
                  key={incident.id}
                  incident={incident}
                  isSelected={selectedId === incident.id}
                  onClick={() => setSelectedId(incident.id)}
                />
              ))}
            </details>
          )}
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selectedId ? (
          <DetailPanel id={selectedId} />
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3" style={{ background: "#1A1410" }}>
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: "#6A5A4A" }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <p className="text-sm" style={{ color: "#6A5A4A", fontFamily: "'DM Sans', sans-serif" }}>Selecciona una incidencia</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
