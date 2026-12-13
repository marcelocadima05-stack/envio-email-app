import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "../context/CartContext";
import MobileMenu from "../components/MobileMenu";

const BRL = (n) =>
  "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Canonical signature of a cart's items — used to tell apart "the cart
// still matches what the existing backend order was created from" (still
// the same in-progress purchase) from "the cart actually changed since
// then" (a genuinely new/stale session). Mirrors the same helper in
// CartBar.jsx.
const cartSignature = (list) =>
  (list || [])
    .map((it) => `${it.venueSlug || ""}|${it.ticketId || it.ticket || ""}|${it.qty || 0}|${it.unit || 0}`)
    .sort()
    .join(";");

/**
 * Shared layout for a per-camarote page.
 * Props:
 *  - name: "Allegria" | "Aura" ...
 *  - slug: used in cart + testids
 *  - hero: { title, subtitle, tagline, bg } — optional overrides
 *  - dates: [{ id, label, subtitle, sector, tickets:[{id,label,price}] }]
 *  - info: ReactNode — big descriptive block rendered below the selector
 *  - placeholderText: { title, hint }
 */
export default function CamaroteLayout({
  name,
  slug,
  hero,
  posterImage,
  pageTitle,
  pageSubtitle,
  maxQty = 10,
  dates,
  info,
  priceChart,
  placeholderText,
  // "panel" (padrão, camarotes) = lista de datas à esquerda + painel à direita.
  // "accordion" = datas empilhadas em largura cheia, abrindo os valores logo
  // abaixo da data escolhida (usado nas páginas do Sandy & Junior).
  variant = "panel",
  // Nome do local gravado no carrinho/pedido (default mantém os camarotes).
  venueLabel,
  // Rótulo do evento gravado no pedido (usado no e-mail / painel).
  eventTitle,
  defaultOpenId,
}) {
  const isAccordion = variant === "accordion";
  const venueSlug = `camarote-${slug}`;
  const { items, getVenueItems, setVenueItems } = useCart();

  const [selectedDate, setSelectedDate] = useState(defaultOpenId || null);
  // Pre-fill from whatever this camarote already has in the shared,
  // cross-page cart — so coming back here (e.g. after picking tickets on
  // another camarote) keeps the previous selection instead of resetting it.
  // Exception: if a backend order was already created (the buyer finished
  // a purchase and is now browsing again) AND the cart has since diverged
  // from the cart that order was built from, that cart is spent — start at
  // zero instead of resurrecting the old selection. If the cart still
  // matches exactly (e.g. they just navigated back to review/add tickets to
  // the SAME unfinished purchase), keep pre-filling as usual — otherwise
  // this would reset to zero, wipe the venue's items from the shared cart,
  // and ping-pong forever against the effect that syncs the cart back in.
  const [qty, setQty] = useState(() => {
    const existing = {};
    let treatAsSpent = false;
    try {
      if (localStorage.getItem("dr_order_backend_id")) {
        let snapshot = [];
        try {
          snapshot = JSON.parse(localStorage.getItem("dr_order_cart_snapshot") || "[]");
        } catch (_) {}
        treatAsSpent = cartSignature(snapshot) !== cartSignature(items);
      }
    } catch (_) {}
    if (!treatAsSpent) {
      getVenueItems(venueSlug).forEach((it) => {
        if (it.ticketId) existing[it.ticketId] = it.qty || 0;
      });
    }
    return existing;
  });
  const panelRef = useRef(null);
  // Tracks the last qty snapshot THIS page pushed into the shared cart, so
  // we can tell apart "I just pushed this" from "something else (e.g. the
  // global mini-cart bar) changed my own items" and only re-sync on the
  // latter — otherwise the two effects below would fight each other.
  const lastPushedRef = useRef(null);
  const sigOf = (qtyMap) =>
    Object.keys(qtyMap)
      .sort()
      .map((id) => `${id}:${qtyMap[id] || 0}`)
      .join("|");

  const current = useMemo(() => dates.find((d) => d.id === selectedDate), [dates, selectedDate]);
  const inc = (id) => setQty((q) => ({ ...q, [id]: Math.min((q[id] || 0) + 1, maxQty) }));
  const dec = (id) => setQty((q) => ({ ...q, [id]: Math.max((q[id] || 0) - 1, 0) }));

  const handleSelectDate = (id) => {
    setSelectedDate((cur) => (cur === id ? null : id));
  };

  // This camarote only ever replaces ITS OWN items in the shared cart
  // (keyed by venueSlug) — every other camarote's items are left untouched,
  // so a buyer can combine tickets from several camarotes in one purchase.
  // Item schema MUST match what /checkout.html (and the funnel pages) read:
  // {venueSlug, venue, poster, day, sector, ticket, unit, qty, ticketId}
  useEffect(() => {
    const venueItems = [];
    for (const d of dates) {
      for (const t of d.tickets) {
        const c = qty[t.id] || 0;
        if (c > 0) {
          venueItems.push({
            venueSlug,
            venue: venueLabel || `Camarote ${name} — Sapucaí`,
            eventTitle: eventTitle || undefined,
            poster: posterImage || hero.image || "/rir-images/rio-carnaval-mapa.webp",
            day: d.label,
            sector: d.sector || `Camarote ${name}`,
            ticket: t.label,
            unit: t.price,
            fee: t.fee || 0,
            qty: c,
            ticketId: t.id,
          });
        }
      }
    }
    lastPushedRef.current = sigOf(qty);
    setVenueItems(venueSlug, venueItems);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qty]);

  // If this camarote's items changed in the shared cart from somewhere else
  // — e.g. removed/adjusted via the global cart bar's mini-cart — reflect
  // that back into this page's own quantity selectors instead of leaving
  // them stale.
  useEffect(() => {
    const externalQty = {};
    getVenueItems(venueSlug).forEach((it) => {
      if (it.ticketId) externalQty[it.ticketId] = it.qty || 0;
    });
    if (sigOf(externalQty) === lastPushedRef.current) return;
    lastPushedRef.current = sigOf(externalQty);
    setQty(externalQty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const ph = placeholderText || { title: "Escolha uma data disponível", hint: "Escolha uma data da lista para ver seus ingressos." };

  // Reusable ticket panel content (used both on desktop right panel and
  // inline below the active card on mobile).
  const renderTicketContent = (dateObj) => (
    <>
      {!isAccordion && <h2 className="cl-panel-title" style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#1a1a1a" }}>{dateObj.label}</h2>}
      {dateObj.sector && (
        <div className="cl-panel-venue" style={{ marginTop: isAccordion ? 4 : 18, padding: "10px 14px", background: "#f7f8fb", borderRadius: 6, display: "inline-flex", alignItems: "center", gap: 10, fontSize: 13 }}>
          <strong style={{ color: "#1a1a1a" }}>{dateObj.sector.split("·")[0].trim()}</strong>
          {dateObj.sector.includes("·") && <span style={{ color: "#5e6473" }}>· {dateObj.sector.split("·")[1].trim()}</span>}
        </div>
      )}
      <div className="cl-ticket-list" style={{ marginTop: 22 }}>
        {dateObj.tickets.map((t) => (
          <div key={t.id} className="cl-ticket-row">
            <div className="cl-ticket-label" style={{ fontSize: 14, color: "#1a1a1a" }}>{t.label}</div>
            <div className="cl-ticket-right">
              <div className="cl-ticket-price">
                {BRL(t.price)}
                {t.fee > 0 && (
                  <div className="cl-ticket-fee">+ taxa {BRL(t.fee)}</div>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  onClick={() => dec(t.id)}
                  data-testid={`dec-${t.id}`}
                  className="cl-qty-btn"
                  style={{ width: 44, height: 44, borderRadius: 4, border: "1px solid #c7cbd4", background: "#fff", color: "#5e6473", fontSize: 20, cursor: "pointer", lineHeight: 1 }}
                  aria-label="Diminuir"
                >−</button>
                <span data-testid={`qty-${t.id}`} style={{ minWidth: 20, textAlign: "center", fontSize: 15, fontWeight: 600 }}>{qty[t.id] || 0}</span>
                <button
                  onClick={() => inc(t.id)}
                  data-testid={`inc-${t.id}`}
                  className="cl-qty-btn"
                  style={{ width: 44, height: 44, borderRadius: 4, border: "1px solid #c7cbd4", background: "#fff", color: "#5e6473", fontSize: 20, cursor: "pointer", lineHeight: 1 }}
                  aria-label="Aumentar"
                >+</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );

  return (
    <div className={isAccordion ? "cl-accordion" : undefined} style={{ minHeight: "100vh", background: "#f1f3f8", fontFamily: '"Averta","Mulish","Helvetica Neue",Arial,sans-serif' }}>
      <style>{`
        .cl-grid { display: grid; grid-template-columns: 380px 1fr; gap: 24px; align-items: start; }
        .cl-ticket-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 0; border-bottom: 1px solid #eef0f4; }
        .cl-ticket-right { display: flex; align-items: center; gap: 20px; }
        .cl-ticket-price { font-size: 14px; color: #1a1a1a; font-weight: 600; min-width: 110px; text-align: right; }
        .cl-header-nav { display: flex; gap: 24px; font-size: 14px; }
        @media (max-width: 860px) {
          .cl-grid { grid-template-columns: 1fr; gap: 16px; }
          /* No mobile: esconde painel direito e mostra painel inline embaixo do card ativo */
          .cl-right-panel { display: none !important; }
          .cl-inline-panel { display: block; }
          .cl-date-card { margin-bottom: 0 !important; border-radius: 8px 8px 0 0 !important; }
          .cl-date-card.not-active { margin-bottom: 10px !important; border-radius: 8px !important; }
          .cl-inline-panel-inner { background: #fff; border: 2px solid #024DDF; border-top: 0; border-radius: 0 0 8px 8px; padding: 18px 16px; margin-bottom: 10px; animation: cl-slide-down .2s ease; }
          @keyframes cl-slide-down { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
        }
        @media (min-width: 861px) {
          .cl-inline-panel { display: none !important; }
        }
        @media (max-width: 480px) {
          .cl-ticket-row { flex-wrap: wrap; }
          .cl-ticket-right { width: 100%; justify-content: space-between; }
          .cl-ticket-price { min-width: 0; text-align: left; }
          .cl-header-nav { gap: 10px; font-size: 12px; padding: 6px 8px; min-height: 44px; display: inline-flex; align-items: center; }
        }
        /* Painel de datas/valores mais compacto no celular (Android/iOS) */
        @media (max-width: 767px) {
          .cl-inline-panel-inner { padding: 14px 14px 10px !important; }
          .cl-inline-panel .cl-panel-title { font-size: 15px !important; }
          .cl-inline-panel .cl-panel-venue { margin-top: 10px !important; padding: 7px 11px !important; font-size: 12px !important; }
          .cl-inline-panel .cl-ticket-list { margin-top: 10px !important; }
          .cl-inline-panel .cl-ticket-row { padding: 9px 0 !important; }
          .cl-inline-panel .cl-ticket-label { font-size: 13px !important; }
          .cl-inline-panel .cl-ticket-price { font-size: 13px !important; min-width: 88px !important; }
          .cl-inline-panel .cl-qty-btn { width: 36px !important; height: 36px !important; font-size: 16px !important; }
        }
        .cl-ticket-fee { font-size: 11.5px; font-weight: 500; color: #6b7280; margin-top: 2px; }

        /* ---- Variante "sanfona": datas em largura cheia, valores abaixo ---- */
        .cl-accordion .cl-grid { grid-template-columns: 1fr !important; max-width: 880px; gap: 0; }
        .cl-accordion .cl-right-panel { display: none !important; }
        .cl-accordion .cl-inline-panel { display: block !important; }
        .cl-accordion .cl-date-card { margin-bottom: 0 !important; border-radius: 8px 8px 0 0 !important; padding: 11px 14px !important; }
        .cl-accordion .cl-date-card.not-active { margin-bottom: 8px !important; border-radius: 8px !important; }
        .cl-accordion .cl-date-label { font-size: 13.5px !important; }
        .cl-accordion .cl-date-sub { font-size: 11.5px !important; }
        .cl-accordion .cl-date-toggle { width: 24px !important; height: 24px !important; font-size: 15px !important; }
        .cl-accordion .cl-inline-panel-inner { background: #fff; border: 2px solid #024DDF; border-top: 0; border-radius: 0 0 8px 8px; padding: 14px 18px 6px; margin-bottom: 10px; animation: cl-slide-down .18s ease; }
        .cl-accordion .cl-panel-title { font-size: 14.5px !important; }
        .cl-accordion .cl-panel-venue { margin-top: 10px !important; padding: 7px 11px !important; font-size: 12px !important; }
        .cl-accordion .cl-ticket-list { margin-top: 12px !important; }
        .cl-accordion .cl-ticket-row { padding: 9px 0; }
        .cl-accordion .cl-ticket-label { font-size: 13px !important; }
        .cl-accordion .cl-ticket-price { font-size: 13px; min-width: 96px; }
        .cl-accordion .cl-qty-btn { width: 32px !important; height: 32px !important; font-size: 17px !important; }
        @media (max-width: 860px) {
          /* Sandy & Junior no celular: 40px de área de toque nos botões − / + */
          .cl-accordion .cl-qty-btn { width: 40px !important; height: 40px !important; }
        }
        @keyframes cl-slide-down { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      {/* Header */}
      <header style={{ background: "#024DDF", color: "#fff", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", position: "relative" }}>
        <a href="/" style={{ color: "#fff", fontSize: 22, fontWeight: 800, fontStyle: "italic", textDecoration: "none" }} data-testid={`${slug}-home-link`}>ticketmaster</a>
        <nav className="cl-header-nav">
          <a href="#" onClick={(e) => e.preventDefault()} style={{ color: "#fff", textDecoration: "none" }}>Suporte ao Fã</a>
          <a href="#" onClick={(e) => e.preventDefault()} style={{ color: "#fff", textDecoration: "none" }}>Entrar / Cadastre-se</a>
        </nav>
        <MobileMenu />
      </header>

      {/* Hero */}
      <section
        style={{
          background: hero.image
            ? `url("${hero.image}") center/cover no-repeat, #0a0a0a`
            : hero.bg || "radial-gradient(ellipse at center, #3a2805 0%, #0a0a0a 70%)",
          color: "#fff",
          aspectRatio: hero.image ? (hero.ratio || "1948 / 690") : "auto",
          padding: hero.image ? 0 : "60px 24px",
          textAlign: "center",
          borderBottom: "1px solid #0b0b0b",
        }}
        data-testid={`${slug}-hero`}
        aria-label={hero.image ? `Camarote ${name}` : undefined}
      >
        {!hero.image && (
          <>
            <h1 style={{ fontFamily: "'Cinzel', serif", fontSize: 72, letterSpacing: 6, margin: 0, color: hero.titleColor || "#f5d070", lineHeight: 1.05 }}>
              {hero.title}
            </h1>
            <div style={{ fontSize: 56, color: hero.titleColor || "#f5d070", letterSpacing: 8, fontFamily: "'Cinzel', serif", marginTop: 4 }}>2027</div>
            {hero.subtitle && <div style={{ marginTop: 18, letterSpacing: 4, fontSize: 13, color: hero.subColor || "#d8bf84" }}>{hero.subtitle}</div>}
            {hero.tagline && <div style={{ marginTop: 4, letterSpacing: 2, fontSize: 11, color: hero.subColor || "#a99060" }}>{hero.tagline}</div>}
          </>
        )}
      </section>

      {/* Selector */}
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 160px" }}>
        {pageTitle && (
          <div style={{ marginBottom: 24 }} data-testid={`${slug}-title`}>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: "#1a1a1a", lineHeight: 1.2 }}>{pageTitle}</h1>
            {pageSubtitle && <div style={{ marginTop: 6, fontSize: 15, color: "#5e6473" }}>{pageSubtitle}</div>}
          </div>
        )}
        <div className="cl-grid">
          {/* Dates list */}
          <aside>
            {dates.map((d) => {
              const active = d.id === selectedDate;
              return (
                <div key={d.id}>
                  <button
                    onClick={() => handleSelectDate(d.id)}
                    data-testid={`date-${d.id}`}
                    className={`cl-date-card ${active ? "active" : "not-active"}`}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      background: "#fff",
                      border: active ? "2px solid #024DDF" : "1px solid #e4e6ec",
                      borderRadius: 8,
                      padding: "14px 16px",
                      marginBottom: 10,
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "border-color .15s ease, box-shadow .15s ease",
                      boxShadow: active ? "0 0 0 3px rgba(2,77,223,.08)" : "none",
                    }}
                  >
                    <div>
                      <div className="cl-date-label" style={{ fontWeight: 700, fontSize: 14, color: "#1a1a1a", lineHeight: 1.3 }}>{d.label}</div>
                      {d.subtitle && <div className="cl-date-sub" style={{ fontSize: 12, color: "#666", marginTop: 2 }}>{d.subtitle}</div>}
                    </div>
                    <span
                      aria-hidden
                      className="cl-date-toggle"
                      style={{
                        width: 28, height: 28, borderRadius: "50%",
                        border: "1px solid #c7cbd4", display: "grid", placeItems: "center",
                        color: "#5e6473", fontSize: 18, flex: "0 0 auto",
                        transform: active ? "rotate(45deg)" : "none",
                        transition: "transform .15s ease",
                      }}
                    >+</span>
                  </button>
                  {active && (
                    <div className="cl-inline-panel" data-testid={`inline-panel-${d.id}`}>
                      <div className="cl-inline-panel-inner">
                        {renderTicketContent(d)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </aside>

          {/* Right panel (desktop only — hidden on mobile via .cl-right-panel) */}
          <section ref={panelRef} className="cl-right-panel" style={{ background: "#fff", borderRadius: 8, padding: "24px 28px", minHeight: 320, scrollMarginTop: 80 }}>
            {!current ? (
              <div data-testid="empty-state" style={{ display: "grid", placeItems: "center", minHeight: 280, textAlign: "center", color: "#5e6473" }}>
                <div>
                  <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#024DDF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 14px" }}>
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                  <div style={{ fontSize: 17, fontWeight: 700, color: "#1a1a1a", marginBottom: 6 }}>{ph.title}</div>
                  <div style={{ fontSize: 13 }}>{ph.hint}</div>
                </div>
              </div>
            ) : (
              renderTicketContent(current)
            )}
          </section>
        </div>

        {/* Quadro "Setores e Preços" (logo abaixo do seletor de valores) */}
        {priceChart && (
          <div data-testid={`${slug}-price-chart`} style={{ marginTop: 36, maxWidth: isAccordion ? 880 : undefined }}>
            {priceChart}
          </div>
        )}

        {/* Info section */}
        {info && (
          <article data-testid={`${slug}-info`} style={{ marginTop: 40, color: "#1a1a1a", lineHeight: 1.7, fontSize: 15, maxWidth: isAccordion ? 880 : undefined }}>
            {info}
          </article>
        )}
      </div>

    </div>
  );
}
