import { useState } from "react";
import { useSearch } from "wouter";
import { useCreateSubmission } from "@workspace/api-client-react";

const A = "#C9A227";
const BRANCHES = ["Cartago", "Escazú", "Pinares de Curridabat", "San Pedro", "Tres Ríos"];
const FREQUENCIES = [
  "Varias veces por semana",
  "1 vez por semana",
  "1 vez cada quince días",
  "1 vez al mes",
  "Rara vez",
  "Es mi primera vez",
];

type FormData = {
  branch: string;
  tableNumber: string;
  frequency: string;
  scoreProduct: number | null;
  scoreService: number | null;
  waitAcceptable: boolean | null;
  suggestion: string;
};

export default function CustomerForm() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const urlBranch = params.get("branch") ?? "";
  const urlTable = params.get("table") ?? "";

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormData>({
    branch: urlBranch ? BRANCHES.find(b => b.toLowerCase().replace(/ /g, "") === urlBranch.toLowerCase().replace(/ /g, "")) ?? "" : "",
    tableNumber: urlTable,
    frequency: "",
    scoreProduct: null,
    scoreService: null,
    waitAcceptable: null,
    suggestion: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [isIncident, setIsIncident] = useState(false);

  const mutation = useCreateSubmission();

  const displayBranch = form.branch || (urlBranch ? urlBranch.charAt(0).toUpperCase() + urlBranch.slice(1) : "");
  const displayTable = form.tableNumber || urlTable;

  // Steps: 0=branch, 1=table, 2=frequency, 3=scoreProduct, 4=scoreService, 5=wait, 6=suggestion
  const TOTAL_STEPS = 7;

  const canProceed = () => {
    switch (step) {
      case 0: return form.branch !== "";
      case 1: return form.tableNumber.trim() !== "";
      case 2: return form.frequency !== "";
      case 3: return form.scoreProduct !== null;
      case 4: return form.scoreService !== null;
      case 5: return form.waitAcceptable !== null;
      case 6: return form.suggestion.trim().length > 0;
      default: return false;
    }
  };

  const handleSubmit = async () => {
    try {
      const result = await mutation.mutateAsync({
        data: {
          branch: form.branch,
          tableNumber: form.tableNumber || null,
          frequency: form.frequency,
          scoreProduct: form.scoreProduct!,
          scoreService: form.scoreService!,
          waitAcceptable: form.waitAcceptable!,
          suggestion: form.suggestion,
        },
      });
      setIsIncident(result.isIncident);
      setSubmitted(true);
    } catch (err) {
      console.error(err);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12" style={{ background: "#FBF7F2" }}>
        <div className="w-full max-w-sm text-center">
          <div className="mb-6">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: `${A}20` }}>
              <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" style={{ color: A }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} stroke="currentColor" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 className="text-2xl font-semibold mb-3" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              {isIncident ? "¡Gracias por avisarnos!" : "¡Gracias por tu opinión!"}
            </h1>
            <p className="text-base leading-relaxed" style={{ color: "#5A4A3A", fontFamily: "'DM Sans', sans-serif" }}>
              {isIncident
                ? "Nuestro equipo estará con ustedes en breve para asegurarse de que todo esté perfecto."
                : "Nos ayuda a mejorar la experiencia de todos nuestros clientes."}
            </p>
          </div>
          <div className="mt-8 pt-6 border-t" style={{ borderColor: "#E8DDD0" }}>
            <p className="text-sm" style={{ color: "#9A8A7A", fontFamily: "'DM Sans', sans-serif" }}>Bread House Costa Rica</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#FBF7F2" }}>
      {/* Header */}
      <div className="px-5 pt-6 pb-4">
        {(displayBranch || displayTable) && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-4 text-sm font-medium" style={{ background: `${A}18`, color: A, fontFamily: "'DM Sans', sans-serif" }}>
            {displayTable && <span>Mesa {displayTable}</span>}
            {displayTable && displayBranch && <span>·</span>}
            {displayBranch && <span>{displayBranch}</span>}
          </div>
        )}

        {step === 0 && (
          <div>
            <h1 className="text-xl font-semibold mb-2" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              Queremos conocer tu opinión sobre nuestro servicio...
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "#7A6A5A", fontFamily: "'DM Sans', sans-serif" }}>
              Te agradecemos de antemano tu opinión para permitirnos mejorar la experiencia de nuestros clientes al visitarnos. ¡Muchas Gracias!
            </p>
          </div>
        )}

        {/* Progress bar */}
        <div className="mt-4">
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-xs font-medium" style={{ color: "#9A8A7A", fontFamily: "'DM Sans', sans-serif" }}>
              {step + 1} de {TOTAL_STEPS}
            </span>
          </div>
          <div className="h-1.5 rounded-full" style={{ background: "#E8DDD0" }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%`, background: A }}
            />
          </div>
        </div>
      </div>

      {/* Question area */}
      <div className="flex-1 px-5 pb-4">

        {/* Q1 - Branch */}
        {step === 0 && (
          <div>
            <h2 className="text-lg font-semibold mb-4" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              Restaurante al que nos suele visitar
            </h2>
            <div className="space-y-2.5">
              {BRANCHES.map((branch) => (
                <button
                  key={branch}
                  data-testid={`branch-${branch}`}
                  onClick={() => setForm(f => ({ ...f, branch }))}
                  className="w-full text-left px-4 py-3.5 rounded-xl border-2 transition-all font-medium text-base"
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    borderColor: form.branch === branch ? A : "#E8DDD0",
                    background: form.branch === branch ? `${A}12` : "#fff",
                    color: form.branch === branch ? A : "#1A1410",
                  }}
                >
                  {branch}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Q2 - Table number */}
        {step === 1 && (
          <div>
            <h2 className="text-lg font-semibold mb-2" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              ¿Cuál es el número de su mesa?
            </h2>
            <p className="text-sm mb-6" style={{ color: "#9A8A7A", fontFamily: "'DM Sans', sans-serif" }}>
              Encontrará el número en la tarjeta sobre su mesa.
            </p>
            <input
              data-testid="input-table-number"
              type="number"
              inputMode="numeric"
              min={1}
              value={form.tableNumber}
              onChange={e => setForm(f => ({ ...f, tableNumber: e.target.value }))}
              placeholder="ej. 7"
              className="w-full px-5 py-5 rounded-2xl border-2 outline-none text-3xl font-bold text-center transition-all"
              style={{
                fontFamily: "'DM Sans', sans-serif",
                borderColor: form.tableNumber.trim() ? A : "#E8DDD0",
                background: form.tableNumber.trim() ? `${A}08` : "#fff",
                color: "#1A1410",
              }}
            />
          </div>
        )}

        {/* Q3 - Frequency */}
        {step === 2 && (
          <div>
            <h2 className="text-lg font-semibold mb-4" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              ¿Con qué frecuencia nos visitas?
            </h2>
            <div className="space-y-2.5">
              {FREQUENCIES.map((freq) => (
                <button
                  key={freq}
                  data-testid={`freq-${freq}`}
                  onClick={() => setForm(f => ({ ...f, frequency: freq }))}
                  className="w-full text-left px-4 py-3.5 rounded-xl border-2 transition-all font-medium text-base"
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    borderColor: form.frequency === freq ? A : "#E8DDD0",
                    background: form.frequency === freq ? `${A}12` : "#fff",
                    color: form.frequency === freq ? A : "#1A1410",
                  }}
                >
                  {freq}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Q4 - Score Product */}
        {step === 3 && (
          <div>
            <h2 className="text-lg font-semibold mb-2" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              En una escala del 1 al 10, ¿Qué tan satisfecho quedó usted con la calidad de los productos solicitados?
            </h2>
            <p className="text-sm mb-5" style={{ color: "#9A8A7A", fontFamily: "'DM Sans', sans-serif" }}>1 = Muy insatisfecho · 10 = Muy satisfecho</p>
            <div className="grid grid-cols-5 gap-2.5">
              {[1,2,3,4,5,6,7,8,9,10].map((n) => (
                <button
                  key={n}
                  data-testid={`score-product-${n}`}
                  onClick={() => setForm(f => ({ ...f, scoreProduct: n }))}
                  className="aspect-square rounded-xl border-2 text-xl font-bold transition-all"
                  style={{
                    borderColor: form.scoreProduct === n ? A : "#E8DDD0",
                    background: form.scoreProduct === n ? A : "#fff",
                    color: form.scoreProduct === n ? "#fff" : "#1A1410",
                    fontFamily: "'DM Sans', sans-serif",
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Q5 - Score Service */}
        {step === 4 && (
          <div>
            <h2 className="text-lg font-semibold mb-2" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              En una escala del 1 al 10, ¿Qué tan satisfecho quedó usted con la calidez y cordialidad del trato recibido por parte de nuestros colaboradores?
            </h2>
            <p className="text-sm mb-5" style={{ color: "#9A8A7A", fontFamily: "'DM Sans', sans-serif" }}>1 = Muy insatisfecho · 10 = Muy satisfecho</p>
            <div className="grid grid-cols-5 gap-2.5">
              {[1,2,3,4,5,6,7,8,9,10].map((n) => (
                <button
                  key={n}
                  data-testid={`score-service-${n}`}
                  onClick={() => setForm(f => ({ ...f, scoreService: n }))}
                  className="aspect-square rounded-xl border-2 text-xl font-bold transition-all"
                  style={{
                    borderColor: form.scoreService === n ? A : "#E8DDD0",
                    background: form.scoreService === n ? A : "#fff",
                    color: form.scoreService === n ? "#fff" : "#1A1410",
                    fontFamily: "'DM Sans', sans-serif",
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Q6 - Wait Acceptable */}
        {step === 5 && (
          <div>
            <h2 className="text-lg font-semibold mb-6" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              ¿El tiempo de espera de los productos solicitados lo considera aceptable?
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <button
                data-testid="wait-yes"
                onClick={() => setForm(f => ({ ...f, waitAcceptable: true }))}
                className="py-8 rounded-2xl border-2 text-2xl font-bold transition-all"
                style={{
                  fontFamily: "'DM Sans', sans-serif",
                  borderColor: form.waitAcceptable === true ? "#4CAF7D" : "#E8DDD0",
                  background: form.waitAcceptable === true ? "#4CAF7D15" : "#fff",
                  color: form.waitAcceptable === true ? "#4CAF7D" : "#1A1410",
                }}
              >
                Sí ✓
              </button>
              <button
                data-testid="wait-no"
                onClick={() => setForm(f => ({ ...f, waitAcceptable: false }))}
                className="py-8 rounded-2xl border-2 text-2xl font-bold transition-all"
                style={{
                  fontFamily: "'DM Sans', sans-serif",
                  borderColor: form.waitAcceptable === false ? "#E5534B" : "#E8DDD0",
                  background: form.waitAcceptable === false ? "#E5534B15" : "#fff",
                  color: form.waitAcceptable === false ? "#E5534B" : "#1A1410",
                }}
              >
                No ✗
              </button>
            </div>
          </div>
        )}

        {/* Q7 - Suggestion */}
        {step === 6 && (
          <div>
            <h2 className="text-lg font-semibold mb-2" style={{ fontFamily: "'Lora', serif", color: "#1A1410" }}>
              ¿Alguna sugerencia adicional que realizarías para mejorar tu experiencia a la hora de venir a comer a Bread House?
            </h2>
            <p className="text-sm mb-4" style={{ color: "#9A8A7A", fontFamily: "'DM Sans', sans-serif" }}>Tu opinión es muy valiosa para nosotros.</p>
            <textarea
              data-testid="input-suggestion"
              value={form.suggestion}
              onChange={e => setForm(f => ({ ...f, suggestion: e.target.value }))}
              placeholder="Escribe tu sugerencia aquí..."
              rows={6}
              className="w-full px-4 py-3 rounded-xl border-2 outline-none resize-none transition-all text-base"
              style={{
                fontFamily: "'DM Sans', sans-serif",
                borderColor: form.suggestion.trim() ? A : "#E8DDD0",
                background: "#fff",
                color: "#1A1410",
              }}
            />
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="px-5 py-5 sticky bottom-0" style={{ background: "#FBF7F2", borderTop: "1px solid #E8DDD0" }}>
        <div className="flex gap-3">
          {step > 0 && (
            <button
              data-testid="btn-back"
              onClick={() => setStep(s => s - 1)}
              className="px-5 py-3.5 rounded-xl border-2 font-semibold text-base transition-all"
              style={{ borderColor: "#E8DDD0", color: "#7A6A5A", fontFamily: "'DM Sans', sans-serif" }}
            >
              Atrás
            </button>
          )}
          {step < TOTAL_STEPS - 1 ? (
            <button
              data-testid="btn-next"
              disabled={!canProceed()}
              onClick={() => setStep(s => s + 1)}
              className="flex-1 py-3.5 rounded-xl font-semibold text-base transition-all"
              style={{
                fontFamily: "'DM Sans', sans-serif",
                background: canProceed() ? A : "#E8DDD0",
                color: canProceed() ? "#fff" : "#9A8A7A",
                cursor: canProceed() ? "pointer" : "not-allowed",
              }}
            >
              Siguiente →
            </button>
          ) : (
            <button
              data-testid="btn-submit"
              disabled={!canProceed() || mutation.isPending}
              onClick={handleSubmit}
              className="flex-1 py-3.5 rounded-xl font-semibold text-base transition-all flex items-center justify-center gap-2"
              style={{
                fontFamily: "'DM Sans', sans-serif",
                background: canProceed() && !mutation.isPending ? A : "#E8DDD0",
                color: canProceed() && !mutation.isPending ? "#fff" : "#9A8A7A",
                cursor: canProceed() && !mutation.isPending ? "pointer" : "not-allowed",
              }}
            >
              {mutation.isPending ? (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Enviando...
                </>
              ) : "Enviar opinión"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
