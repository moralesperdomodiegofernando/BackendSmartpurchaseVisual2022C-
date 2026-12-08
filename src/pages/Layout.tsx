import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { LogOut, Menu, Moon, Sun, Undo2, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { MODULES } from "../auth/modules";

export default function Layout() {
  const { user, can, canFeature, logout } = useAuth(); const loc = useLocation(); const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(() => document.documentElement.classList.contains("dark") ? "dark" : "light");
  const items = MODULES.filter((m) => can(m.id));
  const parentItems = items.filter((m) => m.id !== "devoluciones");
  const showStandaloneReturns = can("devoluciones") && !items.some((m) => m.id === "ventas" || m.id === "compras");
  const active = (p: string) => (p === "/" ? loc.pathname === "/" : loc.pathname.startsWith(p));
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.style.colorScheme = next;
    localStorage.setItem("smart-purchase-theme", next);
    setTheme(next);
  };
  return (
    <div className="app-shell flex bg-[#f8fafc] no-print">
      {open && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed md:static inset-y-0 left-0 z-50 m-0 md:m-2 flex w-64 flex-col overflow-hidden rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#1d367c] text-white transition-transform ${open ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500 text-sm font-bold text-white shadow-sm">SP</div><div className="min-w-0"><h2 className="text-sm font-semibold">Smart Purchase</h2><p className="text-[11px] text-blue-200">Sistema ERP</p></div><button className="ml-auto md:hidden" onClick={() => setOpen(false)} aria-label="Cerrar menú"><X className="h-5 w-5" /></button></div>
        <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto py-3">{parentItems.map((m) => <div key={m.id} className="mb-1">
          <Link to={m.path} data-module={m.id} onClick={() => setOpen(false)} className={`module-nav-link mx-1 flex items-center gap-2 rounded-lg border-l-4 px-1 py-1.5 text-xs ${active(m.path) ? "is-active" : "border-transparent"}`}><span aria-hidden="true" className="module-nav-icon"><m.icon className="h-4 w-4" /></span><span>{m.id === "terceros" ? (canFeature("clientes") && canFeature("proveedores") ? "Clientes y Proveedores" : canFeature("clientes") ? "Clientes" : "Proveedores") : m.label}</span></Link>
          {((m.id === "ventas" && canFeature("devoluciones-ventas")) || (m.id === "compras" && canFeature("devoluciones-compras"))) && <Link to="/devoluciones" data-module="devoluciones" state={{ tipoDevolucion: m.id === "compras" ? "compras" : "ventas" }} onClick={() => setOpen(false)} className={`module-nav-link module-nav-subitem mx-1 flex items-center gap-2 rounded-lg border-l-4 px-1 py-1.5 text-xs ${active("/devoluciones") ? "is-active" : "border-transparent"}`}><span aria-hidden="true" className="module-nav-sub-icon"><Undo2 className="h-3.5 w-3.5" /></span>Devoluciones</Link>}
        </div>)}
          {showStandaloneReturns && <Link to="/devoluciones" data-module="devoluciones" onClick={() => setOpen(false)} className={`module-nav-link mx-1 flex items-center gap-2 rounded-lg border-l-4 px-1 py-1.5 text-xs ${active("/devoluciones") ? "is-active" : "border-transparent"}`}><span aria-hidden="true" className="module-nav-icon"><Undo2 className="h-4 w-4" /></span>Devoluciones</Link>}
        </nav>
        <div className="border-t border-white/10 p-4 text-sm"><p className="truncate text-xs font-semibold">{user?.nombreCompleto}</p><p className="truncate text-[10px] text-blue-200">{user?.email}</p><div className="mt-3 flex items-center justify-between gap-2"><button type="button" onClick={toggleTheme} aria-pressed={theme === "dark"} aria-label={`Cambiar a modo ${theme === "dark" ? "claro" : "oscuro"}`} title={`Modo ${theme === "dark" ? "claro" : "oscuro"}`} className="flex min-h-9 items-center gap-2 rounded-md px-1 text-xs text-blue-100 transition-colors hover:bg-white/10 hover:text-white">{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}Modo {theme === "dark" ? "claro" : "oscuro"}</button><button type="button" onClick={logout} className="flex min-h-9 items-center gap-2 rounded-md px-1 text-xs text-blue-100 transition-colors hover:bg-white/10 hover:text-white"><LogOut className="h-4 w-4" />Cerrar sesión</button></div></div>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden bg-white border-b border-[#e2e8f0] p-3 flex items-center gap-3"><button onClick={() => setOpen(true)} aria-label="Abrir menú"><Menu className="h-5 w-5" /></button><span className="font-semibold text-[#1E3A8A]">Smart Purchase</span></header>
        <main className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
