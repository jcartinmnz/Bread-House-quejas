import { useState } from "react";
import { useLocation } from "wouter";
import {
  useGetAnalyticsSummary,
  useGetAnalyticsDaily,
  useGetAnalyticsIssues,
  useGetAnalyticsAiPerformance,
  getGetAnalyticsSummaryQueryKey,
  getGetAnalyticsDailyQueryKey,
  getGetAnalyticsIssuesQueryKey,
  getGetAnalyticsAiPerformanceQueryKey,
} from "@workspace/api-client-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie, Legend,
} from "recharts";

const BRANCHES = ["Todas", "Cartago", "Escazú", "Pinares de Curridabat", "San Pedro", "Tres Ríos"];
const ADMIN_PASSWORD = "breadhouse2026";

function PasswordGate({ onAuth }: { onAuth: () => void }) {
  const [pwd, setPwd] = useState("");
  const [error, setError] = useState(false);
  const submit = () => {
    if (pwd === ADMIN_PASSWORD) { sessionStorage.setItem("staff_auth", "1"); onAuth(); }
    else { setError(true); setPwd(""); }
  };
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "#0E0B08" }}>
      <div className="w-full max-w-sm p-8 rounded-2xl" style={{ background: "#1A1410", border: "1px solid #2A2018" }}>
        <h1 className="text-xl font-bold mb-1 text-white" style={{ fontFamily: "'Inter', sans-serif" }}>BREAD HOUSE ADMIN</h1>
        <p className="text-sm mb-6" style={{ color: "#6A5A4A" }}>Acceso al panel de analítica</p>
        <input data-testid="input-password" type="password" value={pwd} onChange={e => { setPwd(e.target.value); setError(false); }} onKeyDown={e => e.key === "Enter" && submit()} placeholder="Contraseña" className="w-full px-4 py-3 rounded-xl mb-3 text-white outline-none" style={{ background: "#0E0B08", border: `1.5px solid ${error ? "#E5534B" : "#2A2018"}` }} />
        {error && <p className="text-sm mb-3" style={{ color: "#E5534B" }}>Contraseña incorrecta</p>}
        <button data-testid="btn-login" onClick={submit} className="w-full py-3 rounded-xl font-semibold text-white" style={{ background: "#C9A227" }}>Ingresar</button>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="rounded-xl p-5" style={{ background: "#1A1410", border: "1px solid #2A2018" }}>
      <p className="text-xs font-semibold mb-2 tracking-wider" style={{ color: "#6A5A4A", fontFamily: "'Inter', sans-serif" }}>{label}</p>
      <p className="text-3xl font-bold" style={{ color, fontFamily: "'Inter', sans-serif" }}>{value}</p>
    </div>
  );
}

export default function AdminAnalytics() {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem("staff_auth") === "1");
  const [branch, setBranch] = useState("Todas");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() - 7);
    return d.toISOString().split("T")[0];
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [, setLocation] = useLocation();

  const branchParam = branch !== "Todas" ? branch : undefined;

  const { data: summary } = useGetAnalyticsSummary(
    { branch: branchParam },
    { query: { queryKey: getGetAnalyticsSummaryQueryKey({ branch: branchParam }) } },
  );
  const { data: daily = [] } = useGetAnalyticsDaily(
    { branch: branchParam, days: 30 } as any,
    { query: { queryKey: getGetAnalyticsDailyQueryKey({ branch: branchParam }) } },
  );
  const { data: issues = [] } = useGetAnalyticsIssues(
    { branch: branchParam, days: 30 },
    { query: { queryKey: getGetAnalyticsIssuesQueryKey({ branch: branchParam, days: 30 }) } },
  );
  const { data: aiPerf } = useGetAnalyticsAiPerformance(
    { branch: branchParam, days: 30 },
    { query: { queryKey: getGetAnalyticsAiPerformanceQueryKey({ branch: branchParam, days: 30 }) } },
  );

  const trendData = daily.map((d: any) => ({
    date: d.date?.slice(5) ?? "",
    incidents: d.totalIncidents ?? 0,
    submissions: d.totalSubmissions ?? 0,
  }));

  const pieData = aiPerf ? [
    { name: "Útil", value: aiPerf.useful, fill: "#4CAF7D" },
    { name: "Genérica", value: aiPerf.generic, fill: "#F0C040" },
    { name: "No útil", value: aiPerf.notUseful, fill: "#E5534B" },
    { name: "Parcial", value: aiPerf.partiallyUseful, fill: "#C9A227" },
  ].filter(d => d.value > 0) : [];

  const notUsefulPct = aiPerf && aiPerf.total > 0 ? (aiPerf.notUseful / aiPerf.total) * 100 : 0;

  const handleExport = () => {
    const params = new URLSearchParams();
    if (branchParam) params.set("branch", branchParam);
    params.set("from", fromDate);
    params.set("to", toDate);
    window.open(`/api/analytics/export?${params.toString()}`, "_blank");
  };

  if (!authed) return <PasswordGate onAuth={() => setAuthed(true)} />;

  const darkCard = { background: "#1A1410", border: "1px solid #2A2018" };

  return (
    <div className="min-h-screen" style={{ background: "#0E0B08", fontFamily: "'Inter', sans-serif", color: "#D0C0B0" }}>
      {/* Top nav */}
      <div className="sticky top-0 z-10 px-6 py-4 flex items-center justify-between border-b" style={{ background: "#0E0B08", borderColor: "#2A2018" }}>
        <h1 className="text-base font-bold text-white tracking-wider">BREAD HOUSE ADMIN</h1>
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation("/admin/qr")} className="px-4 py-2 rounded-lg text-sm font-medium transition-all" style={{ background: "#1A1410", color: "#C9A227", border: "1px solid #C9A22740" }}>
            Generador QR
          </button>
          <select
            data-testid="select-branch-admin"
            value={branch}
            onChange={e => setBranch(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm outline-none"
            style={{ background: "#1A1410", border: "1px solid #2A2018", color: "#D0C0B0" }}
          >
            {BRANCHES.map(b => <option key={b}>{b}</option>)}
          </select>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* 1. Today's Summary */}
        <section>
          <h2 className="text-sm font-semibold tracking-wider mb-4" style={{ color: "#6A5A4A" }}>RESUMEN DE HOY</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="ENCUESTAS" value={summary?.totalSubmissions ?? 0} color="#D0C0B0" />
            <StatCard label="INCIDENCIAS" value={summary?.totalIncidents ?? 0} color="#E5534B" />
            <StatCard label="RESUELTAS" value={summary?.totalResolved ?? 0} color="#4CAF7D" />
            <StatCard label="SCORE PROMEDIO" value={summary?.avgScore != null ? summary.avgScore.toFixed(1) : "–"} color="#C9A227" />
          </div>
        </section>

        {/* 2. Incident Trend */}
        <section>
          <h2 className="text-sm font-semibold tracking-wider mb-4" style={{ color: "#6A5A4A" }}>TENDENCIA DE INCIDENCIAS (30 DÍAS)</h2>
          <div className="rounded-xl p-5" style={darkCard}>
            {trendData.length === 0 ? (
              <div className="h-48 flex items-center justify-center">
                <p className="text-sm" style={{ color: "#6A5A4A" }}>Sin datos disponibles</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={trendData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A2018" />
                  <XAxis dataKey="date" tick={{ fill: "#6A5A4A", fontSize: 11 }} />
                  <YAxis tick={{ fill: "#6A5A4A", fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: "#1A1410", border: "1px solid #2A2018", color: "#D0C0B0" }} />
                  <Line type="monotone" dataKey="incidents" stroke="#E5534B" strokeWidth={2} dot={false} name="Incidencias" />
                  <Line type="monotone" dataKey="submissions" stroke="#C9A227" strokeWidth={2} dot={false} name="Encuestas" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 3. Top Issues */}
        <section>
          <h2 className="text-sm font-semibold tracking-wider mb-4" style={{ color: "#6A5A4A" }}>PROBLEMAS FRECUENTES (30 DÍAS)</h2>
          <div className="rounded-xl p-5" style={darkCard}>
            {issues.length === 0 ? (
              <div className="h-40 flex items-center justify-center">
                <p className="text-sm" style={{ color: "#6A5A4A" }}>Sin datos disponibles</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(180, issues.length * 44)}>
                <BarChart data={issues} layout="vertical" margin={{ top: 5, right: 20, left: 80, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A2018" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#6A5A4A", fontSize: 11 }} />
                  <YAxis type="category" dataKey="tag" tick={{ fill: "#9A8A7A", fontSize: 11 }} width={75} />
                  <Tooltip contentStyle={{ background: "#1A1410", border: "1px solid #2A2018", color: "#D0C0B0" }} />
                  <Bar dataKey="count" name="Frecuencia" radius={[0, 4, 4, 0]}>
                    {issues.map((_: any, i: number) => (
                      <Cell key={i} fill={i === 0 ? "#E5534B" : i === 1 ? "#F0C040" : "#C9A227"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 4. AI Performance */}
        <section>
          <h2 className="text-sm font-semibold tracking-wider mb-4" style={{ color: "#6A5A4A" }}>RENDIMIENTO DE IA (30 DÍAS)</h2>
          {notUsefulPct > 20 && (
            <div className="rounded-xl px-4 py-3 mb-3 flex items-center gap-2" style={{ background: "#E5534B15", border: "1px solid #E5534B40" }}>
              <span style={{ color: "#E5534B" }}>⚠️</span>
              <p className="text-sm font-medium" style={{ color: "#E5534B" }}>La IA requiere ajustes — {notUsefulPct.toFixed(0)}% de evaluaciones negativas</p>
            </div>
          )}
          <div className="rounded-xl p-5" style={darkCard}>
            {pieData.length === 0 ? (
              <div className="h-40 flex items-center justify-center">
                <p className="text-sm" style={{ color: "#6A5A4A" }}>Sin evaluaciones registradas</p>
              </div>
            ) : (
              <div className="flex flex-col lg:flex-row items-center gap-6">
                <ResponsiveContainer width={220} height={220}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={90} dataKey="value">
                      {pieData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#1A1410", border: "1px solid #2A2018", color: "#D0C0B0" }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-3 flex-1">
                  {pieData.map(d => (
                    <div key={d.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ background: d.fill }} />
                        <span className="text-sm" style={{ color: "#9A8A7A" }}>{d.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-white">{d.value}</span>
                        <span className="text-xs" style={{ color: "#6A5A4A" }}>
                          {aiPerf && aiPerf.total > 0 ? ((d.value / aiPerf.total) * 100).toFixed(0) + "%" : "–"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 5. Export */}
        <section>
          <h2 className="text-sm font-semibold tracking-wider mb-4" style={{ color: "#6A5A4A" }}>EXPORTAR DATOS</h2>
          <div className="rounded-xl p-5" style={darkCard}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="text-xs font-medium block mb-1.5" style={{ color: "#9A8A7A" }}>DESDE</label>
                <input
                  data-testid="input-export-from"
                  type="date"
                  value={fromDate}
                  onChange={e => setFromDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg outline-none text-sm"
                  style={{ background: "#0E0B08", border: "1px solid #2A2018", color: "#D0C0B0" }}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1.5" style={{ color: "#9A8A7A" }}>HASTA</label>
                <input
                  data-testid="input-export-to"
                  type="date"
                  value={toDate}
                  onChange={e => setToDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg outline-none text-sm"
                  style={{ background: "#0E0B08", border: "1px solid #2A2018", color: "#D0C0B0" }}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1.5" style={{ color: "#9A8A7A" }}>SUCURSAL</label>
                <select
                  data-testid="select-export-branch"
                  value={branch}
                  onChange={e => setBranch(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg outline-none text-sm"
                  style={{ background: "#0E0B08", border: "1px solid #2A2018", color: "#D0C0B0" }}
                >
                  {BRANCHES.map(b => <option key={b}>{b}</option>)}
                </select>
              </div>
            </div>
            <button
              data-testid="btn-export-csv"
              onClick={handleExport}
              className="px-6 py-3 rounded-xl font-semibold text-white transition-all"
              style={{ background: "#C9A227" }}
            >
              Descargar CSV
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
