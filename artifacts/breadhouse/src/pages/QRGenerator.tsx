import { useState } from "react";
import { useLocation } from "wouter";

const BRANCHES = ["Cartago", "Escazú", "Pinares de Curridabat", "San Pedro", "Tres Ríos"];

export default function QRGenerator() {
  const [, setLocation] = useLocation();
  const [branch, setBranch] = useState("Escazú");
  const [table, setTable] = useState("");
  const [showQR, setShowQR] = useState(false);

  const qrUrl = showQR && table
    ? `/api/admin/qr/${encodeURIComponent(branch)}/${encodeURIComponent(table)}`
    : null;

  const handlePrint = () => window.print();

  const handleDownload = async () => {
    if (!qrUrl) return;
    const resp = await fetch(qrUrl);
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `breadhouse-qr-${branch}-mesa${table}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen" style={{ background: "#0E0B08", fontFamily: "'Inter', sans-serif" }}>
      <div className="sticky top-0 z-10 px-6 py-4 flex items-center gap-4 border-b" style={{ background: "#0E0B08", borderColor: "#2A2018" }}>
        <button onClick={() => setLocation("/admin")} className="text-sm" style={{ color: "#C8773A" }}>
          ← Volver al admin
        </button>
        <h1 className="text-base font-bold text-white tracking-wider">GENERADOR DE QR</h1>
      </div>

      <div className="max-w-md mx-auto px-6 py-10">
        <div className="rounded-2xl p-6" style={{ background: "#1A1410", border: "1px solid #2A2018" }}>
          <h2 className="text-lg font-semibold text-white mb-6">Generar código QR</h2>

          <div className="mb-4">
            <label className="text-xs font-semibold block mb-2" style={{ color: "#9A8A7A" }}>SUCURSAL</label>
            <select
              data-testid="select-qr-branch"
              value={branch}
              onChange={e => { setBranch(e.target.value); setShowQR(false); }}
              className="w-full px-3 py-3 rounded-xl outline-none text-sm"
              style={{ background: "#0E0B08", border: "1px solid #2A2018", color: "#D0C0B0" }}
            >
              {BRANCHES.map(b => <option key={b}>{b}</option>)}
            </select>
          </div>

          <div className="mb-6">
            <label className="text-xs font-semibold block mb-2" style={{ color: "#9A8A7A" }}>NÚMERO DE MESA</label>
            <input
              data-testid="input-qr-table"
              type="text"
              value={table}
              onChange={e => { setTable(e.target.value); setShowQR(false); }}
              placeholder="ej. 7"
              className="w-full px-3 py-3 rounded-xl outline-none text-sm text-white"
              style={{ background: "#0E0B08", border: "1px solid #2A2018" }}
            />
          </div>

          <button
            data-testid="btn-generate-qr"
            onClick={() => setShowQR(true)}
            disabled={!table.trim()}
            className="w-full py-3 rounded-xl font-semibold text-white transition-all mb-4"
            style={{ background: table.trim() ? "#C8773A" : "#2A2018", color: table.trim() ? "#fff" : "#6A5A4A" }}
          >
            Generar QR
          </button>

          {qrUrl && (
            <div className="text-center">
              <div className="p-4 rounded-xl mb-4" style={{ background: "#fff" }}>
                <img
                  data-testid="img-qr-code"
                  src={qrUrl}
                  alt={`QR Mesa ${table} · ${branch}`}
                  className="mx-auto"
                  style={{ width: 200, height: 200 }}
                />
                <p className="mt-3 text-2xl font-bold" style={{ color: "#0E0B08", fontFamily: "'DM Mono', monospace" }}>
                  MESA {table}
                </p>
                <p className="text-sm" style={{ color: "#4A3A2A" }}>{branch}</p>
              </div>

              <div className="flex gap-3">
                <button
                  data-testid="btn-download-qr"
                  onClick={handleDownload}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-white text-sm"
                  style={{ background: "#C8773A" }}
                >
                  Descargar PNG
                </button>
                <button
                  data-testid="btn-print-qr"
                  onClick={handlePrint}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-sm"
                  style={{ background: "#1A1410", color: "#D0C0B0", border: "1px solid #2A2018" }}
                >
                  Imprimir
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
