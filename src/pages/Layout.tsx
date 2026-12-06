import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { LogOut, Menu, Undo2, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { MODULES } from "../auth/modules";

export default function Layout() {
  const { user, can, logout } = useAuth(); const loc = useLocation(); const [open, setOpen] = useState(false);
  const items = MODULES.filter((m) => can(m.id));
  const parentItems = items.filter((m) => m.id !== "devoluciones");
  const showStandaloneReturns = can("devoluciones") && !items.some((m) => m.id === "ventas" || m.id === "compras");
  const active = (p: string) => (p === "/" ? loc.pathname === "/" : loc.pathname.startsWith(p));
  return (
    <div className="flex h-screen bg-[#f8fafc] no-print">
      {open && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 bg-[#1E3A8A] text-white flex flex-col transition-transform ${open ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}>
        <div className="p-5 border-b border-[#1e40af] flex items-center gap-3"><div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center text-[#1E3A8A] font-bold">SP</div><div><h2 className="font-semibold">Smart Purchase</h2><p className="text-xs text-blue-200">Sistema ERP</p></div><button className="md:hidden ml-auto" onClick={() => setOpen(false)} aria-label="Cerrar menú"><X className="h-5 w-5" /></button></div>
        <nav className="flex-1 overflow-y-auto py-3">{parentItems.map((m) => <div key={m.id}>
          <Link to={m.path} onClick={() => setOpen(false)} className={`flex items-center gap-3 px-5 py-2.5 text-sm transition-colors ${active(m.path) ? "bg-[#1e40af] border-l-4 border-white" : "hover:bg-[#1e40af]/50 border-l-4 border-transparent"}`}><m.icon className="h-4 w-4" />{m.label}</Link>
          {can("devoluciones") && (m.id === "ventas" || m.id === "compras") && <Link to="/devoluciones" state={{ tipoDevolucion: m.id === "compras" ? "compras" : "ventas" }} onClick={() => setOpen(false)} className={`flex items-center gap-3 pl-12 pr-5 py-2 text-sm transition-colors ${active("/devoluciones") ? "bg-[#1e40af] border-l-4 border-white" : "hover:bg-[#1e40af]/50 border-l-4 border-transparent"}`}><Undo2 className="h-4 w-4" />Devoluciones</Link>}
        </div>)}
          {showStandaloneReturns && <Link to="/devoluciones" onClick={() => setOpen(false)} className={`flex items-center gap-3 px-5 py-2.5 text-sm transition-colors ${active("/devoluciones") ? "bg-[#1e40af] border-l-4 border-white" : "hover:bg-[#1e40af]/50 border-l-4 border-transparent"}`}><Undo2 className="h-4 w-4" />Devoluciones</Link>}
        </nav>
        <div className="p-4 border-t border-[#1e40af] text-sm"><p className="font-medium truncate">{user?.nombreCompleto}</p><p className="text-xs text-blue-200 truncate">{user?.email}</p><button onClick={logout} className="mt-3 flex items-center gap-2 text-xs text-blue-100 hover:text-white"><LogOut className="h-4 w-4" />Cerrar sesión</button></div>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden bg-white border-b border-[#e2e8f0] p-3 flex items-center gap-3"><button onClick={() => setOpen(true)} aria-label="Abrir menú"><Menu className="h-5 w-5" /></button><span className="font-semibold text-[#1E3A8A]">Smart Purchase</span></header>
        <main className="flex-1 overflow-y-auto p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
