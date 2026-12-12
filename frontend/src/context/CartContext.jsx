import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

// Keys the checkout funnel (static .html pages) writes for the CURRENT
// purchase attempt only — cleared whenever we detect that purchase is done.
const FUNNEL_KEYS = [
  "dr_order_backend_id",
  "dr_order_id",
  "dr_insurance",
  "dr_personal",
  "dr_reservation_token",
  "dr_reservation_deadline",
  "dr_order_cart_snapshot",
];

/**
 * Shared, cross-page shopping cart.
 *
 * A buyer can pick tickets on /camarote/allegria, then go back to the Home
 * page and pick more tickets on /camarote/lounge-carioca — both sets of
 * tickets must end up in the SAME cart/checkout instead of one overwriting
 * the other. Items are partitioned by `venueSlug`: writing a camarote's
 * selection only replaces that camarote's own items, every other camarote's
 * items are left untouched.
 *
 * Persisted to localStorage under "dr_cart" (same key the static checkout
 * funnel pages — checkout.html, dados.html, pix.html, etc. — already read).
 */
const CartContext = createContext(null);
const STORAGE_KEY = "dr_cart";

function loadItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed.items) ? parsed.items : [];
    // Drop legacy/orphan items with no venueSlug (pre-dates this per-venue
    // cart, or came from the reservation-recovery flow on pagamento-cartao)
    // — no camarote page can ever manage/remove them, so left alone they'd
    // sit in the cart forever and silently ride along on the next purchase.
    return items.filter((it) => !!it.venueSlug);
  } catch (_) {
    return [];
  }
}

function persistItems(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, savedAt: Date.now() }));
  } catch (_) {}
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadItems);
  const location = useLocation();

  useEffect(() => {
    persistItems(items);
  }, [items]);

  // A backend order is only created once the buyer reaches "Confirme a
  // reserva" on /pagamento-final — from then on that purchase is locked in.
  // If they come back to Home or a camarote page afterwards (to browse or
  // buy again), start a clean cart instead of silently folding the old
  // tickets into the next purchase.
  useEffect(() => {
    const isBrowsingPage = location.pathname === "/event/rio-carnaval" || location.pathname.startsWith("/camarote/") || location.pathname.startsWith("/ingresso/") || location.pathname.startsWith("/event/the-town-card/");
    if (!isBrowsingPage) return;
    let hasFinishedOrder = false;
    try {
      hasFinishedOrder = !!localStorage.getItem("dr_order_backend_id");
    } catch (_) {}
    if (hasFinishedOrder) {
      try {
        FUNNEL_KEYS.forEach((k) => localStorage.removeItem(k));
      } catch (_) {}
      setItems([]);
    }
  }, [location.pathname]);

  // Keep multiple tabs/windows in sync.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setItems(loadItems());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const getVenueItems = useCallback(
    (venueSlug) => items.filter((it) => it.venueSlug === venueSlug),
    [items]
  );

  // Replaces only this venue's items; every other camarote's items stay put.
  const setVenueItems = useCallback((venueSlug, venueItems) => {
    setItems((prev) => [...prev.filter((it) => it.venueSlug !== venueSlug), ...venueItems]);
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  // Let the global cart-bar "mini cart" adjust an individual line without
  // needing to be on that camarote's own page.
  const setTicketQty = useCallback((venueSlug, ticketId, qty) => {
    setItems((prev) => {
      if (qty <= 0) {
        return prev.filter((it) => !(it.venueSlug === venueSlug && it.ticketId === ticketId));
      }
      return prev.map((it) =>
        it.venueSlug === venueSlug && it.ticketId === ticketId ? { ...it, qty } : it
      );
    });
  }, []);

  const removeTicket = useCallback((venueSlug, ticketId) => {
    setItems((prev) => prev.filter((it) => !(it.venueSlug === venueSlug && it.ticketId === ticketId)));
  }, []);

  const totalQty = items.reduce((s, i) => s + (i.qty || 0), 0);
  const totalValue = items.reduce((s, i) => s + (i.unit || 0) * (i.qty || 0), 0);
  // Taxa de serviço (quando o evento cobra — ex.: Sandy & Junior 20%).
  const totalFees = items.reduce((s, i) => s + (i.fee || 0) * (i.qty || 0), 0);

  return (
    <CartContext.Provider
      value={{
        items,
        getVenueItems,
        setVenueItems,
        clearCart,
        setTicketQty,
        removeTicket,
        totalQty,
        totalValue,
        totalFees,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within a CartProvider");
  return ctx;
}
