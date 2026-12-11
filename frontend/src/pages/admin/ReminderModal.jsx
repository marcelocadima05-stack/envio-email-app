import { useEffect, useState } from "react";
import axios from "axios";
import { X, Send } from "lucide-react";
import { useAdminAuth, adminHeaders } from "../../context/AdminAuthContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const FONT = '"Averta","Mulish","Helvetica Neue",Helvetica,Arial,sans-serif';

const OPTIONS = [
  { key: "pendente", label: "Pendente", hint: "Reservou e ainda não gerou o PIX", bg: "#fef3c7", fg: "#b45309" },
  { key: "gerado", label: "Gerado", hint: "PIX gerado, mas ainda não copiado", bg: "#dbeafe", fg: "#1d4ed8" },
  { key: "copiado", label: "Copiado", hint: "Copiou o código PIX e ainda não pagou", bg: "#dcfce7", fg: "#15803d" },
  { key: "pago", label: "Pago", hint: "Já pagou: recebe um e-mail com o link dos ingressos (não é cobrança)", bg: "#e5e7eb", fg: "#374151" },
];

const friendlyError = (err) => {
  if (!err) return "";
  if (/429|rate.?limit/i.test(err)) return "Motivo: limite de envios do provedor de e-mail atingido. Aguarde alguns minutos e tente de novo.";
  return `Motivo: ${err}`;
};

export default function ReminderModal({ onClose, onDone }) {
  const { token } = useAdminAuth();
  const [counts, setCounts] = useState(null);
  const [selected, setSelected] = useState(["pendente"]);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    axios
      .get(`${API}/admin/reminders/counts`, { headers: adminHeaders(token) })
      .then((r) => setCounts(r.data))
      .catch(() => setError("Não foi possível carregar as contagens."));
  }, [token]);

  const toggle = (k) => setSelected((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
  const recipients = counts ? selected.reduce((n, k) => n + (counts[k]?.with_email || 0), 0) : 0;

  const send = async () => {
    setSending(true);
    setError("");
    try {
      const r = await axios.post(`${API}/admin/orders/remind-all`, { statuses: selected }, { headers: adminHeaders(token) });
      setResult(r.data);
      if (onDone) onDone();
    } catch (e) {
      setError("Falha ao enviar: " + (e?.response?.data?.detail || e?.message || "erro"));
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto py-10 px-4"
      style={{ backgroundColor: "rgba(0,0,0,0.55)", fontFamily: FONT }}
      onClick={sending ? undefined : onClose}
      data-testid="reminder-modal-backdrop"
    >
      <div className="w-full max-w-[560px] bg-white rounded-xl shadow-2xl" onClick={(e) => e.stopPropagation()} data-testid="reminder-modal">
        <div className="flex items-center justify-between px-5 py-4 text-white" style={{ backgroundColor: "#7c3aed", borderRadius: "12px 12px 0 0" }}>
          <h2 className="font-bold text-[18px]">Enviar lembrete por e-mail</h2>
          <button onClick={onClose} disabled={sending} className="hover:bg-white/10 rounded p-1.5" data-testid="reminder-modal-close" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="px-5 py-5">
          {!result && (
            <>
              <p className="text-[14px] mb-4" style={{ color: "#4b5563" }}>
                Escolha para quais status enviar. Só recebem os pedidos que têm e-mail cadastrado.
              </p>
              <div className="space-y-2.5">
                {OPTIONS.map((o) => {
                  const c = counts?.[o.key];
                  const checked = selected.includes(o.key);
                  return (
                    <label
                      key={o.key}
                      className="flex items-start gap-3 rounded-lg px-4 py-3 cursor-pointer"
                      style={{ border: `1px solid ${checked ? "#7c3aed" : "#e5e7eb"}`, backgroundColor: checked ? "#faf5ff" : "#fff" }}
                      data-testid={`reminder-option-${o.key}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        onChange={() => toggle(o.key)}
                        disabled={sending}
                        data-testid={`reminder-check-${o.key}`}
                      />
                      <span className="flex-1">
                        <span className="inline-block px-2 py-0.5 rounded text-[12px] font-bold" style={{ backgroundColor: o.bg, color: o.fg }}>
                          {o.label.toUpperCase()}
                        </span>
                        <span className="block text-[12.5px] mt-1" style={{ color: "#6b7280" }}>{o.hint}</span>
                      </span>
                      <span className="text-right text-[12.5px] whitespace-nowrap" style={{ color: "#374151" }} data-testid={`reminder-count-${o.key}`}>
                        {c ? (
                          <>
                            <strong className="text-[15px]">{c.with_email}</strong> com e-mail
                            <span className="block" style={{ color: "#9ca3af" }}>{c.total} no total</span>
                          </>
                        ) : (
                          "…"
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
              {error && <p className="mt-3 text-[13px]" style={{ color: "#b91c1c" }} data-testid="reminder-error">{error}</p>}
              <div className="flex items-center justify-between mt-5">
                <span className="text-[13px]" style={{ color: "#4b5563" }} data-testid="reminder-recipients">
                  {recipients} destinatário{recipients === 1 ? "" : "s"} selecionado{recipients === 1 ? "" : "s"}
                </span>
                <div className="flex gap-2">
                  <button onClick={onClose} disabled={sending} className="px-4 py-2 rounded-md text-[13px] font-semibold" style={{ border: "1px solid #e5e7eb" }} data-testid="reminder-cancel">
                    Cancelar
                  </button>
                  <button
                    onClick={send}
                    disabled={sending || recipients === 0}
                    className="px-4 py-2 rounded-md text-[13px] font-semibold text-white flex items-center gap-1.5 disabled:opacity-50"
                    style={{ backgroundColor: "#7c3aed" }}
                    data-testid="reminder-send"
                  >
                    <Send size={14} className={sending ? "animate-pulse" : ""} />
                    {sending ? "Enviando..." : "Enviar"}
                  </button>
                </div>
              </div>
            </>
          )}

          {result && (
            <div data-testid="reminder-result">
              <p className="text-[16px] font-bold mb-1" style={{ color: "#111827" }}>
                Lembretes enviados: {result.sent} de {result.eligible}
              </p>
              {result.failed > 0 && (
                <p className="text-[13px]" style={{ color: "#b91c1c" }}>
                  {result.failed} falharam. {friendlyError(result.errors?.[0]?.error)}
                </p>
              )}
              <div className="flex justify-end mt-5">
                <button onClick={onClose} className="px-4 py-2 rounded-md text-[13px] font-semibold text-white" style={{ backgroundColor: "#7c3aed" }} data-testid="reminder-done">
                  Fechar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
