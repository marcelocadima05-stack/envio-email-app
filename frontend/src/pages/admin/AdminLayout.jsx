import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import { Bell, LayoutDashboard, Receipt, Ticket, Users, Megaphone, LogOut, PanelLeftClose, PanelLeftOpen, Menu, X } from "lucide-react";
import { useAdminAuth } from "../../context/AdminAuthContext";

const FONT = '"Averta","Mulish","Helvetica Neue",Helvetica,Arial,sans-serif';

const items = [
  { to: "/donaspainel/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/donaspainel/pedidos", label: "Pedidos", icon: Receipt },
  { to: "/donaspainel/eventos", label: "Eventos", icon: Ticket },
  { to: "/donaspainel/usuarios", label: "Usuários", icon: Users },
  { to: "/donaspainel/lembretes", label: "Lembretes", icon: Bell },
  { to: "/donaspainel/config", label: "Configurações", icon: Megaphone },
];

function useIsMobile() {
  const q = "(max-width: 767px)";
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const h = (e) => setM(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return m;
}

export default function AdminLayout() {
  const { logout } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const [drawer, setDrawer] = useState(false);
  const [collapsedPref, setCollapsed] = useState(() => localStorage.getItem("admin_sidebar_collapsed") === "1");
  const collapsed = collapsedPref && !isMobile;
  useEffect(() => { setDrawer(false); }, [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = isMobile && drawer ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isMobile, drawer]);
  const current = items.find((i) => location.pathname.startsWith(i.to));
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("admin_sidebar_collapsed", c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="min-h-screen flex admin-root" style={{ fontFamily: FONT, backgroundColor: "#f5f6fa" }}>
      {/* Mobile top bar */}
      <header
        className="md:hidden fixed top-0 inset-x-0 z-40 flex items-center gap-3 px-3 h-14 text-white"
        style={{ backgroundColor: "#0b1a33", paddingTop: "env(safe-area-inset-top)" }}
        data-testid="admin-mobile-topbar"
      >
        <button
          type="button"
          onClick={() => setDrawer(true)}
          className="p-2 -ml-1 rounded text-white/90 active:bg-white/10"
          aria-label="Abrir menu"
          data-testid="admin-mobile-menu-button"
        >
          <Menu size={24} />
        </button>
        <div className="min-w-0 leading-tight">
          <div className="text-[9px] uppercase tracking-[0.25em] text-white/50">ticketmaster br</div>
          <div className="font-bold text-[15px] truncate">{current ? current.label : "Painel Administrativo"}</div>
        </div>
      </header>
      {drawer && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/50"
          onClick={() => setDrawer(false)}
          data-testid="admin-mobile-backdrop"
        />
      )}
      {/* Sidebar */}
      <aside
        className={`flex flex-col transition-[width,transform] duration-200 fixed md:sticky top-0 left-0 z-50 h-[100dvh] md:h-screen shrink-0 ${
          drawer ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
        style={{ backgroundColor: "#0b1a33", color: "#fff", width: isMobile ? 272 : collapsed ? 68 : 240, maxWidth: "85vw", paddingTop: isMobile ? "env(safe-area-inset-top)" : 0, overflowY: "auto" }}
        data-testid="admin-sidebar"
        data-collapsed={collapsed ? "true" : "false"}
      >
        <div className={`border-b border-white/10 flex items-center ${collapsed ? "justify-center py-5" : "justify-between px-5 py-5"}`}>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.25em] text-white/50">ticketmaster br</div>
              <div className="mt-1 font-bold text-[15px] leading-tight">Painel<br />Administrativo</div>
            </div>
          )}
          <button
            type="button"
            onClick={isMobile ? () => setDrawer(false) : toggle}
            className="shrink-0 p-1.5 rounded text-white/70 hover:text-white hover:bg-white/10"
            title={collapsed ? "Expandir menu" : "Recolher menu"}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            data-testid="admin-sidebar-toggle"
          >
            {isMobile ? <X size={22} /> : collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
        </div>
        <nav className="flex-1 py-4">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setDrawer(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 ${collapsed ? "justify-center px-0" : "px-5"} py-3.5 md:py-3 text-[15px] md:text-[14px] transition-colors border-l-[3px] ${
                  isActive
                    ? "bg-white/10 border-[var(--tm-blue)] text-white"
                    : "border-transparent text-white/80 hover:bg-white/5"
                }`
              }
              data-testid={`admin-nav-${to.split("/").pop()}`}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} />
              {!collapsed && label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate("/donaspainel");
          }}
          className={`flex items-center gap-3 ${collapsed ? "justify-center px-0" : "px-5"} py-4 text-[14px] text-white/80 hover:bg-white/5 border-t border-white/10`}
          data-testid="admin-logout"
          title={collapsed ? "Sair" : undefined}
        >
          <LogOut size={18} />
          {!collapsed && "Sair"}
        </button>
      </aside>

      {/* Content */}
      <main className="flex-1 min-w-0 pt-14 md:pt-0">
        <Outlet />
      </main>
    </div>
  );
}
