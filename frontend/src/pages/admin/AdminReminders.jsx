import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import { Bell, Trash2, Repeat } from "lucide-react";
import { useAdminAuth, adminHeaders } from "../../context/AdminAuthContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const FONT = '"Averta","Mulish","Helvetica Neue",Helvetica,Arial,sans-serif';
const input = "w-full border border-gray-300 rounded-md px-3 py-2.5 text-[14px] focus:outline-none focus:border-[var(--tm-blue)]";
const REPEAT = { none: "Não repetir", daily: "Todo dia", weekly: "Toda semana" };

const fmt = (iso) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function AdminReminders() {
  const { token } = useAdminAuth();
  const [items, setItems] = useState([]);
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [repeat, setRepeat] = useState("none");
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    axios.get(`${API}/admin/reminders`, { headers: adminHeaders(token) }).then((r) => setItems(r.data)).catch(() => {});
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setMsg("");
    if (!text.trim() || !when) {
      setMsg("Escreva o lembrete e escolha data e horário.");
      return;
    }
    setSaving(true);
    try {
      await axios.post(
        `${API}/admin/reminders`,
        { text: text.trim(), remind_at: new Date(when).toISOString(), repeat },
        { headers: adminHeaders(token) }
      );
      setText("");
      setWhen("");
      setRepeat("none");
      setMsg("Lembrete agendado.");
      load();
    } catch (err) {
      setMsg(err?.response?.data?.detail || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    await axios.delete(`${API}/admin/reminders/${id}`, { headers: adminHeaders(token) });
    load();
  };

  const pending = items.filter((i) => i.status !== "sent");
  const sent = items.filter((i) => i.status === "sent");

  return (
    <div className="px-3 py-4 md:px-8 md:py-8 max-w-[820px]" style={{ fontFamily: FONT }}>
      <h1 className="font-bold mb-1" style={{ fontSize: "24px", color: "rgb(51,51,51)" }}>Lembretes</h1>
      <p className="text-[13px] text-gray-600 mb-6">
        Escolha o que quer lembrar e quando. A mensagem chega no seu Telegram (o mesmo cadastrado em Configurações), em até 15 minutos após o horário escolhido.
      </p>

      <form onSubmit={add} className="bg-white rounded-md shadow-sm p-5 mb-6" data-testid="reminder-form">
        <label className="text-[13px] font-bold text-gray-700 block mb-1.5">O que lembrar</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={500}
          className={input}
          placeholder="Ex.: conferir pagamentos pendentes do The Town"
          data-testid="reminder-text"
        />
        <div className="grid gap-4 sm:grid-cols-2 mt-4">
          <div>
            <label className="text-[13px] font-bold text-gray-700 block mb-1.5">Data e horário</label>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={input} data-testid="reminder-when" />
          </div>
          <div>
            <label className="text-[13px] font-bold text-gray-700 block mb-1.5">Repetir</label>
            <select value={repeat} onChange={(e) => setRepeat(e.target.value)} className={input} data-testid="reminder-repeat">
              {Object.entries(REPEAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        <div className="flex items-center gap-3 mt-5">
          <button
            type="submit"
            disabled={saving}
            className="text-white font-semibold rounded-md disabled:opacity-60"
            style={{ backgroundColor: "var(--tm-blue)", padding: "10px 20px", fontSize: "14px" }}
            data-testid="reminder-add"
          >
            Agendar lembrete
          </button>
          {msg && <span className="text-[13px] text-gray-700" data-testid="reminder-msg">{msg}</span>}
        </div>
      </form>

      <h2 className="font-bold text-[16px] mb-3 flex items-center gap-2" style={{ color: "rgb(51,51,51)" }}>
        <Bell size={18} style={{ color: "var(--tm-blue)" }} /> Agendados ({pending.length})
      </h2>
      <div className="space-y-2 mb-8" data-testid="reminder-pending">
        {pending.length === 0 && <p className="text-[13px] text-gray-400">Nenhum lembrete agendado.</p>}
        {pending.map((r) => (
          <Row key={r.id} r={r} onDelete={remove} />
        ))}
      </div>

      {sent.length > 0 && (
        <>
          <h2 className="font-bold text-[16px] mb-3" style={{ color: "rgb(51,51,51)" }}>Já enviados ({sent.length})</h2>
          <div className="space-y-2" data-testid="reminder-sent">
            {sent.map((r) => <Row key={r.id} r={r} onDelete={remove} done />)}
          </div>
        </>
      )}
    </div>
  );
}

function Row({ r, onDelete, done }) {
  return (
    <div className="bg-white rounded-md shadow-sm px-4 py-3 flex items-start gap-3" data-testid={`reminder-row-${r.id}`} style={{ opacity: done ? 0.7 : 1 }}>
      <div className="flex-1 min-w-0">
        <div className="text-[14px] text-gray-900 break-words">{r.text}</div>
        <div className="text-[12px] text-gray-500 mt-1 flex flex-wrap items-center gap-x-3">
          <span>{done ? `Enviado em ${fmt(r.sent_at)}` : `Próximo aviso: ${fmt(r.remind_at)}`}</span>
          {r.repeat !== "none" && (
            <span className="inline-flex items-center gap-1"><Repeat size={12} /> {REPEAT[r.repeat]}</span>
          )}
          {!done && r.sent_at && <span>Último envio: {fmt(r.sent_at)}</span>}
        </div>
      </div>
      <button type="button" onClick={() => onDelete(r.id)} title="Excluir" className="text-red-600 p-1" data-testid={`reminder-delete-${r.id}`}>
        <Trash2 size={16} />
      </button>
    </div>
  );
}
