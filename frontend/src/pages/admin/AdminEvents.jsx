import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import { useAdminAuth, adminHeaders } from "../../context/AdminAuthContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const FONT = '"Averta","Mulish","Helvetica Neue",Helvetica,Arial,sans-serif';
const br = (n) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const TABS = [
  { key: "all", label: "Todos" },
  { key: "published", label: "Publicados" },
  { key: "draft", label: "Rascunhos" },
];

function Metric({ value, label, testId }) {
  return (
    <div className="text-center min-w-0">
      <div className="font-bold text-[18px] text-[#0b1a33] truncate" data-testid={testId}>{value}</div>
      <div className="text-[12px] text-gray-500">{label}</div>
    </div>
  );
}

function EventCard({ ev, onEdit }) {
  const published = ev.status === "published";
  const st = ev.stats || {};
  return (
    <article className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col" data-testid={`event-card-${ev.slug}`}>
      <div className="aspect-[4/3] bg-[#0b1a33] overflow-hidden">
        <img src={ev.image} alt={ev.title} className="w-full h-full object-cover" loading="lazy" />
      </div>
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex flex-wrap gap-2">
          <span
            className="text-[11px] font-bold rounded-full px-2.5 py-1"
            style={{ background: published ? "#10b981" : "#e5e7eb", color: published ? "#fff" : "#4b5563" }}
            data-testid={`event-status-${ev.slug}`}
          >
            {published ? "Publicado" : "Rascunho"}
          </span>
        </div>
        <h2 className="font-bold text-[16px] leading-snug text-[#0b1a33]" data-testid={`event-title-${ev.slug}`}>{ev.title}</h2>
        <p className="text-[13px] font-semibold text-[#0b1a33]">{ev.date_label}</p>
        <p className="text-[13px] text-gray-500">{ev.location}</p>
        <p className="text-[12px] text-gray-400 break-all" data-testid={`event-route-${ev.slug}`}>Rota: {ev.route}</p>
        <div className="grid grid-cols-2 gap-y-3 gap-x-2 border-t border-gray-100 pt-3 mt-1">
          <Metric value={st.tickets ?? 0} label="ingressos vendidos" testId={`event-tickets-${ev.slug}`} />
          <Metric value={br(st.received)} label="recebido" testId={`event-received-${ev.slug}`} />
          <Metric value={st.visits ?? 0} label="visitas no site" testId={`event-visits-${ev.slug}`} />
          <Metric value={st.orders ?? 0} label="pedidos" testId={`event-orders-${ev.slug}`} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 p-3 border-t border-gray-100">
        <button
          type="button"
          onClick={() => onEdit(ev)}
          className="rounded-lg border border-gray-200 py-2 text-[13px] font-semibold text-[#0b1a33] hover:bg-gray-50 transition-colors"
          data-testid={`event-edit-${ev.slug}`}
        >
          Editar
        </button>
        <a
          href={ev.route}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-gray-200 py-2 text-[13px] font-semibold text-center text-[#0b1a33] hover:bg-gray-50 transition-colors"
          data-testid={`event-view-${ev.slug}`}
        >
          Ver página
        </a>
      </div>
    </article>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-[12px] font-semibold text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}

const INPUT = "w-full border border-gray-300 rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:border-[#026cdf]";

function EditModal({ ev, onClose, onSave, saving }) {
  const [form, setForm] = useState({
    title: ev.title, date_label: ev.date_label, location: ev.location, image: ev.image, status: ev.status,
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/50 p-0 md:p-4" onClick={onClose} data-testid="event-edit-modal">
      <div className="bg-white w-full md:max-w-lg rounded-t-2xl md:rounded-2xl p-5 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-bold text-[18px] text-[#0b1a33] mb-4">Editar evento</h3>
        <div className="space-y-3">
          <Field label="Título"><input className={INPUT} value={form.title} onChange={set("title")} data-testid="event-edit-title" /></Field>
          <Field label="Data"><input className={INPUT} value={form.date_label} onChange={set("date_label")} data-testid="event-edit-date" /></Field>
          <Field label="Local"><input className={INPUT} value={form.location} onChange={set("location")} data-testid="event-edit-location" /></Field>
          <Field label="Imagem (URL)"><input className={INPUT} value={form.image} onChange={set("image")} data-testid="event-edit-image" /></Field>
          <Field label="Status">
            <select className={INPUT} value={form.status} onChange={set("status")} data-testid="event-edit-status">
              <option value="published">Publicado</option>
              <option value="draft">Rascunho</option>
            </select>
          </Field>
          <p className="text-[12px] text-gray-400">Rota: {ev.route} (não editável)</p>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-5">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 py-2.5 text-[14px] font-semibold" data-testid="event-edit-cancel">Cancelar</button>
          <button
            type="button"
            disabled={saving || !form.title.trim()}
            onClick={() => onSave(form)}
            className="rounded-lg py-2.5 text-[14px] font-semibold text-white disabled:opacity-60"
            style={{ background: "#026cdf" }}
            data-testid="event-edit-save"
          >
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminEvents() {
  const { token } = useAdminAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("all");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    axios
      .get(`${API}/admin/site-events`, { headers: adminHeaders(token) })
      .then((r) => setEvents(r.data))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const count = (k) => (k === "all" ? events.length : events.filter((e) => e.status === k).length);
  const shown = tab === "all" ? events : events.filter((e) => e.status === tab);

  const save = async (form) => {
    setSaving(true);
    try {
      await axios.patch(`${API}/admin/site-events/${editing.slug}`, form, { headers: adminHeaders(token) });
      setEditing(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-3 py-4 md:px-8 md:py-8" style={{ fontFamily: FONT }}>
      <h1 className="font-extrabold text-[28px] md:text-[32px] text-[#0b1a33]">
        Meus eventos<span style={{ color: "#026cdf" }}>.</span>
      </h1>
      <p className="text-[14px] text-gray-500 mt-1">Todos os eventos exibidos no seu site, em um só lugar.</p>

      <div className="flex md:inline-flex gap-1 bg-white border border-gray-100 rounded-xl p-1 mt-6 max-w-full" data-testid="event-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className="flex flex-1 md:flex-none items-center justify-center gap-1.5 md:gap-2 px-2 md:px-4 py-2 rounded-lg text-[13px] md:text-[14px] font-semibold whitespace-nowrap transition-colors"
            style={{ background: tab === t.key ? "#fff" : "transparent", color: tab === t.key ? "#0b1a33" : "#6b7280", boxShadow: tab === t.key ? "0 1px 3px rgba(0,0,0,.12)" : "none" }}
            data-testid={`event-tab-${t.key}`}
          >
            {t.label}
            <span className="text-[11px] rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">{count(t.key)}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-400 mt-8">Carregando…</p>
      ) : shown.length === 0 ? (
        <p className="text-gray-400 mt-8" data-testid="events-empty">Nenhum evento nesta aba.</p>
      ) : (
        <div className="grid gap-6 mt-8 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 max-w-[1100px]" data-testid="events-grid">
          {shown.map((ev) => <EventCard key={ev.slug} ev={ev} onEdit={setEditing} />)}
        </div>
      )}

      <p className="text-[13px] text-gray-400 mt-8" data-testid="events-footer">
        Página 1 de 1 · {events.length} {events.length === 1 ? "evento" : "eventos"}
      </p>

      {editing && <EditModal ev={editing} onClose={() => setEditing(null)} onSave={save} saving={saving} />}
    </div>
  );
}
