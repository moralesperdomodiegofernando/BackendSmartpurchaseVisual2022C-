import { type ReactNode, useEffect } from "react";
import { AlertTriangle, Inbox, Loader2, X } from "lucide-react";

export const btn = {
  primary: "module-primary-button inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#1E3A8A] text-white hover:bg-[#1e40af] disabled:opacity-50 disabled:cursor-not-allowed transition-colors",
  secondary: "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-[#e2e8f0] bg-white text-[#1e293b] hover:bg-[#f1f5f9] disabled:opacity-50 transition-colors",
  success: "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#10b981] text-white hover:bg-[#059669] disabled:opacity-50 transition-colors",
  danger: "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#dc2626] text-white hover:bg-[#b91c1c] disabled:opacity-50 transition-colors",
  ghost: "inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-sm text-[#475569] hover:bg-[#f1f5f9] disabled:opacity-40",
};
export const inputCls = "w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-sm bg-white text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A] disabled:bg-[#f1f5f9]";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="module-page-header flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
      <div className="min-w-0"><h2 className="module-page-title text-xl md:text-2xl text-[#1e293b] font-semibold">{title}</h2>{subtitle && <p className="text-sm text-[#64748b]">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white rounded-xl border border-[#e2e8f0] shadow-sm ${className}`}>{children}</div>;
}

export function Loading({ label = "Cargando…" }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#64748b]"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>;
}
export function Empty({ title = "Sin registros", hint }: { title?: string; hint?: string }) {
  return <div className="flex flex-col items-center justify-center py-14 text-center text-[#64748b]"><Inbox className="h-8 w-8 mb-2 text-[#94a3b8]" /><p className="text-sm font-medium">{title}</p>{hint && <p className="text-xs mt-1">{hint}</p>}</div>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <AlertTriangle className="h-8 w-8 mb-2 text-[#dc2626]" /><p className="text-sm text-[#1e293b] max-w-md">{message}</p>
      {onRetry && <button onClick={onRetry} className={`${btn.secondary} mt-3`}>Reintentar</button>}
    </div>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "red" | "amber" | "blue" }) {
  const t = { slate: "bg-slate-100 text-slate-700", green: "bg-emerald-100 text-emerald-700", red: "bg-red-100 text-red-700", amber: "bg-amber-100 text-amber-800", blue: "bg-blue-100 text-blue-800" }[tone];
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${t}`}>{children}</span>;
}

export function Field({ label, error, children, className = "" }: { label: string; error?: string; children: ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="block text-xs font-medium text-[#475569] mb-1">{label}</span>{children}{error && <span className="block text-xs text-[#dc2626] mt-1">{error}</span>}</label>;
}

export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 no-print" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`module-modal bg-white rounded-xl shadow-xl w-full ${wide ? "max-w-4xl" : "max-w-lg"} max-h-[92vh] flex flex-col`}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#e2e8f0]"><h3 className="font-semibold text-[#1e293b]">{title}</h3><button onClick={onClose} aria-label="Cerrar" className={btn.ghost}><X className="h-4 w-4" /></button></div>
        <div className="p-4 sm:p-5 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-[#e2e8f0] flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function KpiCard({ label, value, hint, icon, tone = "blue" }: { label: string; value: string; hint?: string; icon?: ReactNode; tone?: "blue" | "green" | "red" | "amber" }) {
  const bg = { blue: "module-kpi-blue bg-blue-50 text-[#1E3A8A]", green: "bg-emerald-50 text-emerald-700", red: "bg-red-50 text-red-700", amber: "bg-amber-50 text-amber-700" }[tone];
  return (
    <Card className="p-4 flex items-start gap-3">
      {icon && <div className={`p-2.5 rounded-lg ${bg}`}>{icon}</div>}
      <div className="min-w-0"><p className="text-xs text-[#64748b]">{label}</p><p className="text-xl font-semibold text-[#1e293b] break-words tabular-nums">{value}</p>{hint && <p className="text-xs text-[#94a3b8] mt-0.5">{hint}</p>}</div>
    </Card>
  );
}
