import { type ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { btn } from "../common/ui";

/** Vista previa + impresión. En @media print sólo se imprime .print-area (ver styles/print.css). */
export function PrintModal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h); document.body.classList.add("printing-open");
    return () => { window.removeEventListener("keydown", h); document.body.classList.remove("printing-open"); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="print-modal fixed inset-0 z-[60] bg-slate-600/80 overflow-y-auto" role="dialog" aria-label={title}>
      <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 bg-white border-b border-[#e2e8f0] px-4 py-2">
        <span className="font-medium text-[#1e293b] text-sm">{title}</span>
        <div className="flex gap-2">
          <button className={btn.primary} onClick={() => window.print()}><Printer className="h-4 w-4" />Imprimir / Guardar PDF</button>
          <button
            type="button"
            className={`${btn.secondary} border-red-200 text-red-700`}
            onClick={onClose}
            aria-label="Cerrar vista previa sin imprimir"
            title="Cerrar sin imprimir (Esc)"
          >
            <X className="h-4 w-4" />Cerrar sin imprimir
          </button>
        </div>
      </div>
      <div className="print-area mx-auto my-3 w-full max-w-[820px] bg-white p-3 text-[12px] text-black shadow-lg sm:my-4 sm:p-8">{children}</div>
    </div>, document.body);
}
