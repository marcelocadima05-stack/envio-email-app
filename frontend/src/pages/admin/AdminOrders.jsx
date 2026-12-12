import { useEffect, useState, useCallback, useMemo } from "react";
import axios from "axios";
import { Eye, RefreshCw, Send, Trash2, Ticket } from "lucide-react";
import { useAdminAuth, adminHeaders } from "../../context/AdminAuthContext";
import OrderDetailsModal from "./OrderDetailsModal";
import StatCards from "./StatCards";
import ReminderModal from "./ReminderModal";
import { formatOrdersTxt, downloadTxt } from "../../lib/exportOrders";
import { formatLocation } from "../../lib/formatLocation";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const FONT = '"Averta","Mulish","Helvetica Neue",Helvetica,Arial,sans-serif';
const br = (n) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function IconAction({ label, color, onClick, disabled, testid, children }) {
  return (
    <span className="relative inline-flex group">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className="inline-flex items-center justify-center w-8 h-8 rounded-md text-white shadow-sm transition-transform hover:scale-105 disabled:opacity-60"
        style={{ backgroundColor: color }}
        data-testid={testid}
      >
        {children}
      </button>
      <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity z-20">
        {label}
      </span>
    </span>
  );
}

function OrderStatusBadge({ order }) {
  const pill = (bg, fg, label, testid) => (
    <span
      className="inline-block px-2 py-0.5 rounded text-[12px] font-bold whitespace-nowrap"
      style={{ backgroundColor: bg, color: fg }}
      data-testid={testid}
    >
      {label}
    </span>
  );
  // Only three statuses are exposed in the UI:
  //   PENDENTE  → order was created, no PIX clicked yet
  //   GERADO    → user clicked the "Pagar com PIX" button (payment_stage = pix_generated)
  //   COPIADO   → user copied the PIX code (payment_stage = pix_copied)
  const stage = order.payment_stage;
  if (order.status === "paid") return pill("#dcfce7", "#15803d", "PAGO", `status-${order.order_number}`);
  if (stage === "pix_copied") return pill("#dcfce7", "#15803d", "COPIADO", `status-${order.order_number}`);
  if (stage === "pix_generated") return pill("#dbeafe", "#1d4ed8", "GERADO", `status-${order.order_number}`);
  return pill("#fef3c7", "#b45309", "PENDENTE", `status-${order.order_number}`);
}

const STATS_DEFAULT = {
  total_visits: 0,
  total_orders: 0,
  total_orders_value: 0,
  pix_generated_count: 0,
  pix_generated_total: 0,
  pix_copied_count: 0,
  pix_copied_total: 0,
};

// Last reminder that was actually delivered (failed attempts don't count).
const lastReminderAt = (o) => o.last_reminder_ok_at || (!o.last_reminder_error && o.last_reminder_at) || null;

const pad2 = (n) => String(n).padStart(2, "0");
// Dates are computed in Brasília time so "Hoje" matches the admin's calendar day.
const brToday = () => {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return new Date(`${p}T12:00:00`);
};
const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const shiftDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
function periodRange(period, customFrom, customTo) {
  const today = brToday();
  if (period === "today") return { from: ymd(today), to: ymd(today) };
  if (period === "yesterday") return { from: ymd(shiftDays(today, -1)), to: ymd(shiftDays(today, -1)) };
  if (period === "7d") return { from: ymd(shiftDays(today, -6)), to: ymd(today) };
  if (period === "30d") return { from: ymd(shiftDays(today, -29)), to: ymd(today) };
  if (period === "custom") return { from: customFrom, to: customTo };
  return { from: "", to: "" };
}

export default function AdminOrders() {
  const { token } = useAdminAuth();
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(STATS_DEFAULT);
  const [filter, setFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [codeText, setCodeText] = useState("");
  const [period, setPeriod] = useState("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [venueFilter, setVenueFilter] = useState("all");
  const [pixKeyFilter, setPixKeyFilter] = useState("all");
  const [presenceFilter, setPresenceFilter] = useState("all");
  const [options, setOptions] = useState({ venues: [], pix_keys: [], pix_without_key: 0 });

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    if (filter !== "all") params.set("method", filter);
    if (statusFilter !== "all") params.set("ui_status", statusFilter);
    const { from, to } = periodRange(period, customFrom, customTo);
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    if (venueFilter !== "all") params.set("venue", venueFilter);
    if (pixKeyFilter !== "all") params.set("pix_key", pixKeyFilter);
    if (presenceFilter !== "all") params.set("presence", presenceFilter);
    const qs = params.toString();
    return qs ? `${API}/admin/orders?${qs}` : `${API}/admin/orders`;
  }, [filter, statusFilter, period, customFrom, customTo, venueFilter, pixKeyFilter, presenceFilter]);

  useEffect(() => {
    axios
      .get(`${API}/admin/order-filters`, { headers: adminHeaders(token) })
      .then((r) => setOptions(r.data))
      .catch(() => {});
  }, [token, orders.length]);

  const visitsQuery = useMemo(() => {
    const { from, to } = periodRange(period, customFrom, customTo);
    const p = new URLSearchParams();
    if (from) p.set("date_from", from);
    if (to) p.set("date_to", to);
    return p.toString();
  }, [period, customFrom, customTo]);
  const ordersQuery = useMemo(() => buildUrl().split("?")[1] || "", [buildUrl]);

  // Order cards follow the filters applied to the list; "Acessos" follows only the period.
  const cardStats = useMemo(() => {
    const hasStage = (o, st) => st.includes(o.payment_stage) || (o.stage_history || []).some((h) => st.includes(h.stage));
    const sum = (arr) => arr.reduce((n, o) => n + (parseFloat(o.total) || 0), 0);
    const gen = orders.filter((o) => hasStage(o, ["pix_generated", "pix_copied"]));
    const cop = orders.filter((o) => hasStage(o, ["pix_copied"]));
    const paid = orders.filter((o) => o.status === "paid");
    return {
      ...stats,
      total_orders: orders.length,
      total_orders_value: sum(orders),
      pix_generated_count: gen.length,
      pix_generated_total: sum(gen),
      pix_copied_count: cop.length,
      pix_copied_total: sum(cop),
      orders_paid: paid.length,
      revenue_paid: sum(paid),
    };
  }, [orders, stats]);

  const load = useCallback(() => {
    setLoading(true);
    axios
      .get(buildUrl(), { headers: adminHeaders(token) })
      .then((r) => setOrders(r.data))
      .finally(() => setLoading(false));
    axios
      .get(`${API}/admin/stats${visitsQuery ? `?${visitsQuery}` : ""}`, { headers: adminHeaders(token) })
      .then((r) => setStats({ ...STATS_DEFAULT, ...r.data }))
      .catch(() => {});
  }, [token, buildUrl, visitsQuery]);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-refresh every 1s so stage changes (PIX gerado → copiado) appear without manual reload
  useEffect(() => {
    const id = setInterval(() => {
      axios
        .get(buildUrl(), { headers: adminHeaders(token) })
        .then((r) => setOrders(r.data))
        .catch(() => {});
      axios
        .get(`${API}/admin/stats${visitsQuery ? `?${visitsQuery}` : ""}`, { headers: adminHeaders(token) })
        .then((r) => setStats({ ...STATS_DEFAULT, ...r.data }))
        .catch(() => {});
    }, 1000);
    return () => clearInterval(id);
  }, [token, buildUrl, visitsQuery]);

  const markPaid = async (id) => {
    if (!window.confirm("Marcar este pedido como PAGO?")) return;
    await axios.post(`${API}/admin/orders/${id}/mark-paid`, {}, { headers: adminHeaders(token) });
    load();
  };

  const declineCard = async (order) => {
    if (order.status === "paid") {
      alert("Este pedido já está pago — não é possível recusar.");
      return;
    }
    if (!window.confirm(`Recusar o cartão do pedido #${order.order_number}?`)) return;
    try {
      await axios.post(`${API}/admin/orders/${order.id}/decline-card`, {}, { headers: adminHeaders(token) });
      load();
    } catch (e) {
      alert("Falha ao recusar o cartão.");
    }
  };

  const sendCode = async (order) => {
    const text = codeText.trim();
    if (!text) {
      alert('Digite o texto no campo "Digite aqui..." ao lado do título "Pedidos" antes.');
      return;
    }
    if (order.status === "paid") {
      alert("Este pedido já está pago.");
      return;
    }
    try {
      await axios.post(
        `${API}/admin/orders/${order.id}/request-code`,
        { text },
        { headers: adminHeaders(token) },
      );
      load();
    } catch (e) {
      alert("Falha ao pedir o código.");
    }
  };

  const view = async (order) => {
    try {
      const r = await axios.get(`${API}/admin/orders/${order.id}`, { headers: adminHeaders(token) });
      setSelected(r.data);
    } catch (e) {
      // Fallback to row data if detail endpoint fails
      setSelected(order);
    }
  };

  const [sendingTicketsId, setSendingTicketsId] = useState(null);
  const sendTicketsRow = async (o) => {
    if (sendingTicketsId) return;
    if (!(o.customer_email || (o.billing && o.billing.email) || "").trim()) {
      alert("Este pedido não tem e-mail cadastrado.");
      return;
    }
    const email = o.customer_email || o.billing.email;
    const again = !!o.ticket_email_sent_at;
    if (!window.confirm(`${again ? "Reenviar" : "Enviar"} os ingressos para ${email}?`)) return;
    setSendingTicketsId(o.id);
    try {
      await axios.post(`${API}/admin/orders/${o.id}/send-tickets`, {}, { headers: adminHeaders(token) });
      alert("Ingressos enviados com sucesso!");
      load();
    } catch (e) {
      alert("Falha ao enviar ingressos: " + (e?.response?.data?.detail || e?.message || "erro"));
    } finally {
      setSendingTicketsId(null);
    }
  };

  const del = async (id) => {
    if (!window.confirm("Excluir este pedido? Essa ação não pode ser desfeita.")) return;
    await axios.delete(`${API}/admin/orders/${id}`, { headers: adminHeaders(token) });
    load();
  };

  const clearAll = async () => {
    if (
      !window.confirm(
        "Limpar TODOS os dados do painel?\n\nIsso vai apagar pedidos, acessos, atividade em tempo real e zerar o funil de conversão. Essa ação não pode ser desfeita.",
      )
    )
      return;
    const r = await axios.delete(`${API}/admin/orders`, { headers: adminHeaders(token) });
    const o = r.data.deleted_orders ?? r.data.deleted ?? 0;
    const v = r.data.deleted_visits ?? 0;
    alert(`Limpeza concluída.\n• ${o} pedidos removidos\n• ${v} acessos removidos`);
    load();
  };

  const downloadAll = () => {
    if (!orders.length) {
      alert("Nenhum pedido para baixar.");
      return;
    }
    const titleByFilter = {
      all: "TODOS OS PEDIDOS",
      pix: "PEDIDOS — PIX",
      card: "PEDIDOS — CARTÃO",
      simulation: "PEDIDOS — SIMULAÇÃO",
    };
    const filtered = statusFilter !== "all" || period !== "all" || venueFilter !== "all" || pixKeyFilter !== "all" || presenceFilter !== "all";
    const txt = formatOrdersTxt(orders, { title: filtered ? "PEDIDOS FILTRADOS" : titleByFilter[filter] || "PEDIDOS" });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    downloadTxt(`pedidos-${filtered ? "filtrados" : filter}-${stamp}.txt`, txt);
  };

  const [reminderOpen, setReminderOpen] = useState(false);

  return (
    <div className="px-3 py-4 md:px-8 md:py-8" style={{ fontFamily: FONT }}>
      <StatCards stats={cardStats} ordersQuery={ordersQuery} visitsQuery={visitsQuery} />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <h1 className="font-bold" style={{ fontSize: "24px", color: "rgb(51,51,51)" }}>
            Pedidos
          </h1>
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-bold"
            style={{ backgroundColor: stats.online_now > 0 ? "#dcfce7" : "#f3f4f6", color: stats.online_now > 0 ? "#15803d" : "#6b7280" }}
            data-testid="online-now-counter"
            title="Clientes com o checkout aberto agora"
          >
            <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: stats.online_now > 0 ? "#16a34a" : "#9ca3af" }} />
            {stats.online_now || 0} online agora
          </span>
          <input
            type="text"
            placeholder="Digite aqui..."
            value={codeText}
            onChange={(e) => setCodeText(e.target.value)}
            className="px-3 py-1.5 rounded-md text-[14px] bg-white transition-colors focus:outline-none focus:border-[var(--tm-blue)] flex-1 min-w-0 w-full sm:w-[360px] sm:flex-none"
            style={{ border: "1px solid #d1d5db", color: "rgb(51,51,51)" }}
            data-testid="orders-title-input"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto" data-testid="orders-filter">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-md text-[13px] font-semibold bg-white transition-colors focus:outline-none"
            style={{ border: "1px solid #d1d5db", color: "rgb(51,51,51)" }}
            data-testid="status-filter-select"
            title="Filtrar pedidos por status"
          >
            <option value="all">Todos os status</option>
            <option value="pendente">Pendente</option>
            <option value="gerado">PIX gerado</option>
            <option value="copiado">PIX copiado</option>
            <option value="pago">Pago</option>
          </select>
          <button
            onClick={() => setReminderOpen(true)}
            className="px-3 py-1.5 rounded-md text-[13px] font-semibold text-white transition-colors flex items-center gap-1.5"
            style={{ backgroundColor: "#7c3aed", border: "1px solid #7c3aed" }}
            data-testid="send-reminder-all"
            title="Escolher os status e enviar lembrete por e-mail"
          >
            <Send size={14} />
            Enviar Lembrete
          </button>
          <button
            onClick={load}
            className="md:ml-2 px-3 py-1.5 rounded-md text-[13px] font-semibold transition-colors flex items-center gap-1.5"
            style={{ backgroundColor: "#fff", color: "rgb(51,51,51)", border: "1px solid #e5e7eb" }}
            data-testid="refresh-orders"
            title="Atualizar lista"
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Atualizar
          </button>
          <button
            onClick={downloadAll}
            className="md:ml-2 px-3 py-1.5 rounded-md text-[13px] font-semibold text-white transition-colors"
            style={{ backgroundColor: "#16a34a", border: "1px solid #16a34a" }}
            data-testid="download-all-orders"
          >
            Baixar dados
          </button>
          <button
            onClick={clearAll}
            className="px-3 py-1.5 rounded-md text-[13px] font-semibold text-white transition-colors"
            style={{ backgroundColor: "#d43a3a", border: "1px solid #d43a3a" }}
            data-testid="clear-all-orders"
          >
            Limpar dados
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4" data-testid="orders-advanced-filters">
        <select value={period} onChange={(e) => setPeriod(e.target.value)} className="px-3 py-1.5 rounded-md text-[13px] bg-white" style={{ border: "1px solid #d1d5db", color: "rgb(51,51,51)" }} data-testid="period-filter-select" title="Filtrar por data de criação">
          <option value="all">Todo o período</option>
          <option value="today">Hoje</option>
          <option value="yesterday">Ontem</option>
          <option value="7d">Últimos 7 dias</option>
          <option value="30d">Últimos 30 dias</option>
          <option value="custom">Personalizado…</option>
        </select>
        {period === "custom" && (
          <>
            <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-2 py-1.5 rounded-md text-[13px] bg-white" style={{ border: "1px solid #d1d5db" }} data-testid="period-from-input" aria-label="Data inicial" />
            <span className="text-[13px] text-gray-500">até</span>
            <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-2 py-1.5 rounded-md text-[13px] bg-white" style={{ border: "1px solid #d1d5db" }} data-testid="period-to-input" aria-label="Data final" />
          </>
        )}
        <select value={venueFilter} onChange={(e) => setVenueFilter(e.target.value)} className="px-3 py-1.5 rounded-md text-[13px] bg-white max-w-full sm:max-w-[320px]" style={{ border: "1px solid #d1d5db", color: "rgb(51,51,51)" }} data-testid="venue-filter-select" title="Filtrar por evento / local">
          <option value="all">Todos os eventos / locais</option>
          {options.venues.map((v) => (
            <option key={v.value} value={v.value}>{v.value} ({v.count})</option>
          ))}
        </select>
        <select value={pixKeyFilter} onChange={(e) => setPixKeyFilter(e.target.value)} className="px-3 py-1.5 rounded-md text-[13px] bg-white max-w-full sm:max-w-[300px]" style={{ border: "1px solid #d1d5db", color: "rgb(51,51,51)" }} data-testid="pixkey-filter-select" title="Filtrar pela chave PIX usada no QR Code">
          <option value="all">Todas as chaves PIX</option>
          {options.pix_keys.map((k) => (
            <option key={k.value} value={k.value}>{k.value} ({k.count})</option>
          ))}
          {options.pix_without_key > 0 && <option value="__none__">PIX sem chave registrada ({options.pix_without_key})</option>}
        </select>
        <select value={presenceFilter} onChange={(e) => setPresenceFilter(e.target.value)} className="px-3 py-1.5 rounded-md text-[13px] bg-white max-w-full sm:max-w-[200px]" style={{ border: "1px solid #d1d5db", color: "rgb(51,51,51)" }} data-testid="presence-filter-select" title="Filtrar por quem está online ou offline agora">
          <option value="all">Online e offline</option>
          <option value="online">Online agora</option>
          <option value="offline">Offline</option>
        </select>
        {(period !== "all" || venueFilter !== "all" || pixKeyFilter !== "all" || presenceFilter !== "all") && (
          <button
            onClick={() => { setPeriod("all"); setCustomFrom(""); setCustomTo(""); setVenueFilter("all"); setPixKeyFilter("all"); setPresenceFilter("all"); }}
            className="px-3 py-1.5 rounded-md text-[13px] font-semibold"
            style={{ color: "#b91c1c", border: "1px solid #fecaca", backgroundColor: "#fff" }}
            data-testid="clear-advanced-filters"
          >
            Limpar filtros
          </button>
        )}
        <span className="text-[13px] sm:ml-auto w-full sm:w-auto" style={{ color: "#6b7280" }} data-testid="orders-filtered-count">
          {orders.length} pedido{orders.length === 1 ? "" : "s"} na lista
        </span>
      </div>

      <div className="bg-white rounded-md shadow-sm overflow-x-auto rt-wrap">
        <table className="w-full text-[14px] rt">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Cliente</th>
              <th className="px-4 py-3 font-semibold">Evento / Sessão</th>
              <th className="px-4 py-3 font-semibold">Dispositivo</th>
              <th className="px-4 py-3 font-semibold">Localização</th>
              <th className="px-4 py-3 font-semibold">Qtd</th>
              <th className="px-4 py-3 font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Criado em</th>
              <th className="px-4 py-3 font-semibold text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-gray-400">
                  Carregando…
                </td>
              </tr>
            )}
            {!loading && orders.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                  Nenhum pedido.
                </td>
              </tr>
            )}
            {orders.map((o) => (
              <tr
                key={o.id}
                className="border-t border-gray-100"
                style={o.ticket_email_sent_at ? { backgroundColor: "#dcfce7", boxShadow: "inset 4px 0 0 #16a34a" } : undefined}
                data-tickets-sent={o.ticket_email_sent_at ? "true" : "false"}
                data-testid={`order-row-${o.order_number}`}>
                <td data-label="Cliente" className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <OnlineDot lastSeenAt={o.last_seen_at} />
                    <div>
                      <div className="font-semibold text-gray-800" data-testid={`customer-name-${o.order_number}`}>
                        {o.customer_name || "—"}
                      </div>
                      <div className="text-[12px] text-gray-500" data-testid={`customer-email-${o.order_number}`}>
                        {o.customer_email || (o.billing && o.billing.email) || "—"}
                      </div>
                    </div>
                  </div>
                </td>
                <td data-label="Evento" className="px-4 py-3">
                  <div className="font-semibold" style={{ color: "rgb(51,51,51)" }} data-testid={`event-title-${o.order_number}`}>
                    {o.event_title}
                    {o.venue && <div className="text-[11.5px] text-gray-500 font-normal mt-0.5" data-testid={`order-venue-${o.order_number}`}>{o.venue}</div>}
                  </div>
                </td>
                <td data-label="Dispositivo" className="px-4 py-3">
                  {(() => {
                    const dev = String(o.device || "").toLowerCase();
                    const ua = String(o.user_agent || "").toLowerCase();
                    const isMobile = dev === "mobile" || dev === "tablet" || /(iphone|ipad|ipod|android|mobile)/i.test(ua);
                    return isMobile ? (
                      <span
                        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-gray-700"
                        data-testid={`device-mobile-${o.order_number}`}
                      >
                        <i className="fas fa-mobile-alt text-gray-500"></i> Mobile
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-gray-700"
                        data-testid={`device-desktop-${o.order_number}`}
                      >
                        <i className="fas fa-desktop text-gray-500"></i> Desktop
                      </span>
                    );
                  })()}
                </td>
                <td data-label="Localização" className="px-4 py-3 text-[13px] text-gray-700 md:whitespace-nowrap" data-testid={`location-${o.order_number}`} title={o.location || ""}>
                  {formatLocation(o.location)}
                </td>
                <td data-label="Qtd" className="px-4 py-3">{o.qty}</td>
                <td data-label="Total" className="px-4 py-3 font-semibold">{br(o.total)}</td>
                <td data-label="Status" className="px-4 py-3">
                  <OrderStatusBadge order={o} />
                </td>
                <td data-label="Criado em" className="px-4 py-3 text-[12px] text-gray-500">
                  {new Date(o.created_at).toLocaleString("pt-BR")}
                  {lastReminderAt(o) && (
                    <div className="mt-1 text-[11px]" style={{ color: "#7c3aed" }} data-testid={`last-reminder-${o.order_number}`} title="Último lembrete enviado por e-mail">
                      Lembrete: {new Date(lastReminderAt(o)).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      {o.reminders_sent > 1 ? ` (${o.reminders_sent}x)` : ""}
                    </div>
                  )}
                  {o.auto_reminder_sent_at && (
                    <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold" style={{ backgroundColor: "#fef3c7", color: "#92400e" }} data-testid={`auto-reminder-${o.order_number}`} title="Lembrete automático enviado por e-mail">
                      Lembrete automático: {new Date(o.auto_reminder_sent_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  )}
                </td>
                <td data-label="Ações" className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <IconAction label="Exibir" color="var(--tm-blue)" onClick={() => view(o)} testid={`view-${o.order_number}`}>
                      <Eye size={16} />
                    </IconAction>
                    {(o.customer_email || (o.billing && o.billing.email)) && (
                      <IconAction
                        label={o.ticket_email_sent_at ? "Reenviar ingressos" : "Enviar ingressos"}
                        color="#ea580c"
                        onClick={() => sendTicketsRow(o)}
                        disabled={sendingTicketsId === o.id}
                        testid={`send-tickets-${o.order_number}`}
                      >
                        <Ticket size={16} className={sendingTicketsId === o.id ? "animate-pulse" : ""} />
                      </IconAction>
                    )}
                    <IconAction label="Excluir" color="#d43a3a" onClick={() => del(o.id)} testid={`del-${o.order_number}`}>
                      <Trash2 size={16} />
                    </IconAction>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {reminderOpen && <ReminderModal onClose={() => setReminderOpen(false)} onDone={load} />}
      {selected && <OrderDetailsModal order={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

// Live presence indicator shown next to the order number. Green when the
// buyer's browser beat in the last 8 seconds (i.e. they have the checkout tab
// open and visible). Red otherwise.
function OnlineDot({ lastSeenAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!lastSeenAt) {
    return (
      <span
        className="inline-block w-2.5 h-2.5 rounded-full"
        style={{ backgroundColor: "#dc2626" }}
        title="Comprador offline"
        data-testid="online-dot-offline"
      />
    );
  }
  const ageSec = Math.max(0, Math.floor((now - new Date(lastSeenAt).getTime()) / 1000));
  const online = ageSec <= 8;
  return (
    <span
      className="relative inline-flex w-2.5 h-2.5"
      title={online ? "Comprador online agora" : `Offline há ${ageSec}s`}
      data-testid={online ? "online-dot-online" : "online-dot-offline"}
    >
      {online && (
        <span
          className="absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping"
          style={{ backgroundColor: "#16a34a" }}
        />
      )}
      <span
        className="relative inline-flex rounded-full h-2.5 w-2.5"
        style={{ backgroundColor: online ? "#16a34a" : "#dc2626" }}
      />
    </span>
  );
}

