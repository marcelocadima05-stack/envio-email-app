import { useState } from "react";
import { Eye, ClipboardList, DollarSign, Copy, CheckCircle2 } from "lucide-react";
import AdminListModal from "./AdminListModal";

const br = (n) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const hasStage = (o, stages) =>
  stages.includes(o.payment_stage) || (o.stage_history || []).some((h) => stages.includes(h.stage));

function StatCard({ label, value, subtitle, color, icon, testid, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative bg-white rounded-2xl shadow-sm pt-5 pb-6 px-6 overflow-hidden text-left w-full transition-shadow cursor-pointer hover:shadow-md"
      style={{ minHeight: 168 }}
      data-testid={testid}
    >
      <div className="flex items-start justify-between">
        <span className="uppercase tracking-wider text-[12px] font-semibold" style={{ color: "#6b7280", letterSpacing: "0.08em" }}>
          {label}
        </span>
        <span
          className="flex items-center justify-center rounded-xl"
          style={{ width: 38, height: 38, backgroundColor: color.iconBg, color: color.iconFg }}
        >
          {icon}
        </span>
      </div>
      <div className="mt-4 font-extrabold leading-none" style={{ fontSize: "clamp(24px, 2.2vw, 32px)", whiteSpace: "nowrap", color: "#111827", letterSpacing: "-0.02em" }} data-testid={`${testid}-value`}>
        {value}
      </div>
      <div className="mt-3 text-[13px]" style={{ color: "#6b7280" }} data-testid={`${testid}-subtitle`}>
        {subtitle}
      </div>
      <div className="absolute bottom-0 left-0 right-0" style={{ height: 4, backgroundColor: color.bar }} />
    </button>
  );
}

const ORDER_MODALS = {
  orders: { title: "Total de pedidos", filterFn: null },
  generated: { title: "PIX gerados", filterFn: (o) => hasStage(o, ["pix_generated", "pix_copied"]) },
  copied: { title: "PIX copiados", filterFn: (o) => hasStage(o, ["pix_copied"]) },
  paid: { title: "Pedidos pagos", filterFn: (o) => o.status === "paid" },
};

/** Five clickable stat cards; each opens a modal listing the records behind the number. */
export default function StatCards({ stats, onClosed, ordersQuery = "", visitsQuery = "" }) {
  const [modal, setModal] = useState(null);
  const close = () => {
    setModal(null);
    if (onClosed) onClosed();
  };
  const openOrders = (key) =>
    setModal({ key, kind: "orders", endpoint: `/admin/orders${ordersQuery ? `?${ordersQuery}` : ""}`, ...ORDER_MODALS[key] });
  const n = stats.total_orders || 0;

  return (
    <>
      <div className="grid gap-5 mb-8" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))" }}>
        <StatCard
          label="Acessos"
          value={(stats.total_visits || 0).toLocaleString("pt-BR")}
          subtitle={`Visitantes únicos • ${(stats.total_pageviews || 0).toLocaleString("pt-BR")} páginas vistas`}
          color={{ iconBg: "#ede9fe", iconFg: "#7c3aed", bar: "#8b5cf6" }}
          icon={<Eye size={18} />}
          testid="stat-card-accesses"
          onClick={() =>
            setModal({ key: "visits", title: "Acessos — visitas ao site", endpoint: `/admin/visits${visitsQuery ? `?${visitsQuery}` : ""}`, kind: "visits", bulkDeleteEndpoint: `/admin/visits${visitsQuery ? `?${visitsQuery}` : ""}` })
          }
        />
        <StatCard
          label="Total de pedidos"
          value={br(stats.total_orders_value)}
          subtitle={`${n} pedido${n === 1 ? "" : "s"}`}
          color={{ iconBg: "#dbeafe", iconFg: "#1d4ed8", bar: "#3b82f6" }}
          icon={<ClipboardList size={18} />}
          testid="stat-card-orders"
          onClick={() => openOrders("orders")}
        />
        <StatCard
          label="Valor total gerado"
          value={br(stats.pix_generated_total)}
          subtitle={`${stats.pix_generated_count || 0} PIX gerado(s)`}
          color={{ iconBg: "#dcfce7", iconFg: "#15803d", bar: "#22c55e" }}
          icon={<DollarSign size={18} />}
          testid="stat-card-pix-generated"
          onClick={() => openOrders("generated")}
        />
        <StatCard
          label="PIX copiados"
          value={br(stats.pix_copied_total)}
          subtitle={`${stats.pix_copied_count || 0} pix copiados`}
          color={{ iconBg: "#ffedd5", iconFg: "#c2410c", bar: "#f97316" }}
          icon={<Copy size={18} />}
          testid="stat-card-pix-copied"
          onClick={() => openOrders("copied")}
        />
        <StatCard
          label="Pagos"
          value={br(stats.revenue_paid)}
          subtitle={`${stats.orders_paid || 0} pedido(s) pago(s)`}
          color={{ iconBg: "#d1fae5", iconFg: "#047857", bar: "#10b981" }}
          icon={<CheckCircle2 size={18} />}
          testid="stat-card-paid"
          onClick={() => openOrders("paid")}
        />
      </div>
      {modal && (
        <AdminListModal
          key={modal.key}
          title={modal.title}
          endpoint={modal.endpoint}
          kind={modal.kind}
          bulkDeleteEndpoint={modal.bulkDeleteEndpoint}
          filterFn={modal.filterFn || undefined}
          onClose={close}
        />
      )}
    </>
  );
}
