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

function Metric({ label, value, sub, color, testId }) {
  return (
    <div className="rounded-md bg-[#f7f8fb] px-2 py-1.5 min-w-0" style={{ borderBottom: `2px solid ${color}` }}>
      <div className="text-[9px] font-semibold tracking-wide uppercase text-gray-500 truncate">{label}</div>
      <div className="font-extrabold text-[13px] text-[#0b1a33] whitespace-nowrap leading-tight" data-testid={testId}>{value}</div>
      <div className="text-[10px] text-gray-500 truncate leading-tight" data-testid={testId ? `${testId}-sub` : undefined}>{sub}</div>
    </div>
  );
}

function EventCard({ ev }) {
  const published = ev.status === "published";
  const st = ev.stats || {};
  return (
    <article className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col" data-testid={`event-card-${ev.slug}`}>
      <div className="aspect-[16/6] bg-[#0b1a33] overflow-hidden">
        <img src={ev.image} alt={ev.title} className="w-full h-full object-contain" loading="lazy" />
      </div>
      <div className="px-3 py-2.5 flex flex-col gap-0.5 flex-1">
        <div className="flex flex-wrap gap-2">
          <span
            className="text-[10px] font-bold rounded-full px-2 py-0.5"
            style={{ background: published ? "#10b981" : "#e5e7eb", color: published ? "#fff" : "#4b5563" }}
            data-testid={`event-status-${ev.slug}`}
          >
            {published ? "Publicado" : "Rascunho"}
          </span>
        </div>
        <h2 className="font-bold text-[14px] leading-snug text-[#0b1a33]" data-testid={`event-title-${ev.slug}`}>{ev.title}</h2>
        <p className="text-[12px] font-semibold text-[#0b1a33]">{ev.date_label}</p>
        <p className="text-[12px] text-gray-500">{ev.location}</p>
        <p className="text-[11px] text-gray-400 break-all" data-testid={`event-route-${ev.slug}`}>Rota: {ev.route}</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 border-t border-gray-100 pt-2 mt-1.5">
          <Metric label="Acessos" color="#8b5cf6" value={st.visits ?? 0} sub="Visitantes únicos" testId={`event-visits-${ev.slug}`} />
          <Metric label="Total de pedidos" color="#2563eb" value={br(st.orders_total)} sub={`${st.orders ?? 0} ${st.orders === 1 ? "pedido" : "pedidos"}`} testId={`event-orders-${ev.slug}`} />
          <Metric label="Valor total gerado" color="#10b981" value={br(st.pix_generated_total)} sub={`${st.pix_generated ?? 0} PIX gerado(s)`} testId={`event-generated-${ev.slug}`} />
          <Metric label="PIX copiados" color="#f97316" value={br(st.pix_copied_total)} sub={`${st.pix_copied ?? 0} pix copiado(s)`} testId={`event-copied-${ev.slug}`} />
          <Metric label="Pagos" color="#10b981" value={br(st.paid_total)} sub={`${st.paid ?? 0} pedido(s) pago(s)`} testId={`event-received-${ev.slug}`} />
          <Metric label="Ingressos vendidos" color="#6b7280" value={st.tickets ?? 0} sub="em pedidos pagos" testId={`event-tickets-${ev.slug}`} />
        </div>
      </div>
      <div className="px-3 py-2 border-t border-gray-100">
        <a
          href={ev.route}
          target="_blank"
          rel="noopener noreferrer"
          className="block rounded-md border border-gray-200 py-1 text-[12px] font-semibold text-center text-[#0b1a33] hover:bg-gray-50 transition-colors"
          data-testid={`event-view-${ev.slug}`}
        >
          Ver página
        </a>
      </div>
    </article>
  );
}

export default function AdminEvents() {
  const { token } = useAdminAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("all");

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
        <div className="grid gap-4 mt-6 grid-cols-1 md:grid-cols-2 max-w-[860px]" data-testid="events-grid">
          {shown.map((ev) => <EventCard key={ev.slug} ev={ev} />)}
        </div>
      )}

      <p className="text-[13px] text-gray-400 mt-8" data-testid="events-footer">
        Página 1 de 1 · {events.length} {events.length === 1 ? "evento" : "eventos"}
      </p>
    </div>
  );
}
