import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useState } from "react";
import { LayoutDashboard, Receipt, Ticket, Users, Megaphone, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAdminAuth } from "../../context/AdminAuthContext";

const FONT = '"Averta","Mulish","Helvetica Neue",Helvetica,Arial,sans-serif';

const items = [
  { to: "/donaspainel/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/donaspainel/pedidos", label: "Pedidos", icon: Receipt },
  { to: "/donaspainel/eventos", label: "Eventos", icon: Ticket },
  { to: "/donaspainel/usuarios", label: "Usuários", icon: Users },
  { to: "/donaspainel/config", label: "Configurações", icon: Megaphone },
];

export default function AdminLayout() {
  const { logout } = useAdminAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("admin_sidebar_collapsed") === "1");
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("admin_sidebar_collapsed", c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="min-h-screen flex" style={{ fontFamily: FONT, backgroundColor: "#f5f6fa" }}>
      {/* Sidebar */}
      <aside
        className="shrink-0 flex flex-col transition-[width] duration-200"
        style={{ backgroundColor: "#0b1a33", color: "#fff", width: collapsed ? 68 : 240 }}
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
            onClick={toggle}
            className="shrink-0 p-1.5 rounded text-white/70 hover:text-white hover:bg-white/10"
            title={collapsed ? "Expandir menu" : "Recolher menu"}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            data-testid="admin-sidebar-toggle"
          >
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
        </div>
        <nav className="flex-1 py-4">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 ${collapsed ? "justify-center px-0" : "px-5"} py-3 text-[14px] transition-colors border-l-[3px] ${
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
      <main className="flex-1 min-w-0">
        <Outlet />
      </main>
    </div>
  );
}
