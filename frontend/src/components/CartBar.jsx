import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";

const BRL = (n) =>
  "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Canonical signature of a cart's items (order-independent) — used to tell
// apart "cart is unchanged since the backend order was created" from
// "cart actually changed", so we don't wipe a valid dr_order_backend_id
// (and create a duplicate order) just because the buyer clicked "Continuar"
// again without changing anything (e.g. navigating back and forth).
const cartSignature = (list) =>
  (list || [])
    .map((it) => `${it.venueSlug || ""}|${it.ticketId || it.ticket || ""}|${it.qty || 0}|${it.unit || 0}`)
    .sort()
    .join(";");

/**
 * Site-wide cart summary bar. Rendered once at the App level (outside the
 * per-page components) so it survives navigation between the Home page and
 * every /camarote/* page — letting a buyer combine tickets from several
 * camarotes into the same purchase without the bar (and the selection)
 * disappearing when they go back to browse another one.
 *
 * Only shows once at least one ticket has actually been picked, and can be
 * expanded (tap the summary) into a mini-cart listing every selected ticket
 * grouped by camarote, where quantities can be adjusted or removed without
 * leaving the current page.
 */
export default function CartBar() {
  const { items, totalQty, totalValue, totalFees, setTicketQty, removeTicket } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);

  const isCamarotePage = location.pathname.startsWith("/camarote/") || location.pathname.startsWith("/ingresso/") || location.pathname.startsWith("/event/the-town-card");
  const isRioCarnaval = location.pathname === "/event/rio-carnaval";
  const isTheTownHome = location.pathname === "/event/the-town-card";
  // Only ever show once something has actually been picked — never as an
  // empty placeholder bar.
  const visible =
    (isCamarotePage || isRioCarnaval) && totalQty > 0;
  const iframeTestId = isRioCarnaval ? "riocarnaval-iframe" : isTheTownHome ? "thetown-iframe" : null;

  // The Rio Carnaval page is rendered inside an iframe (rio-carnaval.html) — tell them to make room at the
  // bottom so our fixed bar doesn't cover their last content.
  useEffect(() => {
    if (!iframeTestId) return;
    const iframe = document.querySelector(`[data-testid="${iframeTestId}"]`);
    iframe?.contentWindow?.postMessage({ type: "dr-cart-bar-visible", visible }, "*");
  }, [iframeTestId, visible]);

  // Collapse the mini-cart automatically once it empties out or the bar
  // itself stops being shown (e.g. navigating to a funnel page).
  useEffect(() => {
    if (!visible) setExpanded(false);
  }, [visible]);

  if (!visible) return null;

  const handleContinue = (e) => {
    e.stopPropagation();
    try {
      const existingOrderId = localStorage.getItem("dr_order_backend_id");
      if (existingOrderId) {
        let snapshot = [];
        try {
          snapshot = JSON.parse(localStorage.getItem("dr_order_cart_snapshot") || "[]");
        } catch (_) {}
        // Same cart as when that order was created — keep it and just
        // continue, instead of wiping it and creating a duplicate order.
        if (cartSignature(snapshot) === cartSignature(items)) {
          navigate("/checkout");
          return;
        }
      }
      // Cart actually changed (or there was no order yet) — reset any stale
      // progress from an older/abandoned checkout attempt.
      localStorage.removeItem("dr_insurance");
      localStorage.removeItem("dr_order_backend_id");
      localStorage.removeItem("dr_order_id");
      localStorage.removeItem("dr_order_cart_snapshot");
    } catch (_) {}
    navigate("/checkout");
  };

  const groups = [];
  items.forEach((it) => {
    let g = groups.find((g) => g.venueSlug === it.venueSlug);
    if (!g) {
      g = { venueSlug: it.venueSlug, venue: it.venue, list: [] };
      groups.push(g);
    }
    g.list.push(it);
  });

  return (
    <>
      {expanded && (
        <div
          data-testid="global-cart-backdrop"
          onClick={() => setExpanded(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(10,14,26,.35)", zIndex: 19998 }}
        />
      )}

      {expanded && (
        <div
          data-testid="global-cart-panel"
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 78,
            maxHeight: "60vh",
            overflowY: "auto",
            background: "#fff",
            borderTop: "1px solid #e4e6ec",
            boxShadow: "0 -6px 18px rgba(0,0,0,.1)",
            zIndex: 19999,
            fontFamily: '"Averta","Mulish","Helvetica Neue",Arial,sans-serif',
          }}
        >
          <div style={{ maxWidth: 1180, margin: "0 auto", padding: "16px 24px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#1a1a1a" }}>Seus ingressos</div>
              <button
                data-testid="global-cart-close"
                onClick={() => setExpanded(false)}
                style={{ background: "none", border: 0, fontSize: 22, lineHeight: 1, color: "#5e6473", cursor: "pointer", padding: 4, minWidth: 40, minHeight: 40 }}
              >
                ×
              </button>
            </div>
            {groups.map((g) => (
              <div key={g.venueSlug} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#024DDF", marginBottom: 6 }}>{g.venue}</div>
                {g.list.map((it) => (
                  <div
                    key={it.ticketId}
                    data-testid={`global-cart-item-${it.ticketId}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      padding: "10px 0",
                      borderBottom: "1px solid #f0f1f5",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: "#1a1a1a", fontWeight: 600 }}>{it.day}</div>
                      <div style={{ fontSize: 12, color: "#5e6473" }}>
                        {it.sector} - {it.ticket} · {BRL(it.unit)}
                        {it.fee > 0 ? ` + taxa ${BRL(it.fee)}` : ""}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <button
                        data-testid={`global-cart-dec-${it.ticketId}`}
                        onClick={() => setTicketQty(it.venueSlug, it.ticketId, (it.qty || 0) - 1)}
                        style={cartQtyBtnStyle}
                      >
                        −
                      </button>
                      <span data-testid={`global-cart-qty-${it.ticketId}`} style={{ minWidth: 18, textAlign: "center", fontWeight: 700 }}>
                        {it.qty}
                      </span>
                      <button
                        data-testid={`global-cart-inc-${it.ticketId}`}
                        onClick={() => setTicketQty(it.venueSlug, it.ticketId, (it.qty || 0) + 1)}
                        style={cartQtyBtnStyle}
                      >
                        +
                      </button>
                      <button
                        data-testid={`global-cart-remove-${it.ticketId}`}
                        onClick={() => removeTicket(it.venueSlug, it.ticketId)}
                        title="Remover"
                        style={{ background: "none", border: 0, color: "#c0394b", fontSize: 13, fontWeight: 700, cursor: "pointer", padding: "4px 6px" }}
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        data-testid="global-cart-bar"
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          background: "#fff",
          borderTop: "1px solid #e4e6ec",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "14px 24px",
          boxShadow: "0 -2px 10px rgba(0,0,0,.08)",
          zIndex: 20000,
          fontFamily: '"Averta","Mulish","Helvetica Neue",Arial,sans-serif',
        }}
      >
        <style>{`
          @media (max-width: 480px) {
            [data-testid="global-cart-bar"] { padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px)) !important; gap: 8px !important; }
            [data-testid="global-cart-bar"] [data-testid="global-cart-total"] { white-space: nowrap !important; font-size: 14px !important; }
            [data-testid="global-cart-bar"] [data-testid="global-cart-fees"] { white-space: nowrap !important; font-size: 10px !important; }
            [data-testid="global-cart-bar"] [data-testid="global-cart-continue"] { min-width: 0 !important; padding: 12px 16px !important; font-size: 14px !important; min-height: 44px !important; flex-shrink: 0 !important; white-space: nowrap !important; letter-spacing: 0 !important; }
            [data-testid="global-cart-bar"] [data-testid="global-cart-toggle"] { gap: 10px !important; min-width: 0 !important; flex: 1 1 auto !important; }
          }
        `}</style>
        <div
          data-testid="global-cart-toggle"
          onClick={() => setExpanded((v) => !v)}
          style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 14, cursor: "pointer" }}
        >
          <div>
            <div style={{ fontSize: 12, color: "#5e6473" }}>Ingressos selecionados</div>
            <div data-testid="global-cart-qty" style={{ fontWeight: 700, color: "#1a1a1a" }}>
              {totalQty}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#5e6473" }}>Total</div>
            <div data-testid="global-cart-total" style={{ fontWeight: 700, color: "#1a1a1a" }}>
              {BRL(totalValue + totalFees)}
            </div>
            {totalFees > 0 && (
              <div data-testid="global-cart-fees" style={{ fontSize: 11, color: "#5e6473" }}>
                inclui taxa de serviço {BRL(totalFees)}
              </div>
            )}
          </div>
          <span
            style={{
              display: "inline-block",
              transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform .2s ease",
              color: "#5e6473",
              fontSize: 12,
            }}
          >
            ▲
          </span>
        </div>
        <button
          onClick={handleContinue}
          data-testid="global-cart-continue"
          style={{
            minWidth: 180,
            padding: "14px 28px",
            background: "#024DDF",
            color: "#fff",
            border: 0,
            borderRadius: 6,
            fontWeight: 700,
            fontSize: 15,
            letterSpacing: 0.5,
            cursor: "pointer",
          }}
        >
          Continuar
        </button>
      </div>
    </>
  );
}

const cartQtyBtnStyle = {
  // 40px = área de toque mínima confortável no celular (antes 26px).
  width: 40,
  height: 40,
  borderRadius: "50%",
  border: "1px solid #d7dae2",
  background: "#fff",
  color: "#1a1a1a",
  fontSize: 15,
  lineHeight: 1,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
