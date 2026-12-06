import { fmtDate, fmtDateTime, money } from "../../lib/format";
import type { CierreCaja } from "../../types";
import { EncabezadoEmpresa } from "./DocumentoComercial";

type Props = { cierres: CierreCaja[]; cajeros: Record<string, string>; desde?: string; hasta?: string };

export function HistorialCierresPrint({ cierres, cajeros, desde, hasta }: Props) {
  const ventas = cierres.reduce((sum, cierre) => sum + cierre.totalVentasSistema, 0);
  const egresos = cierres.reduce((sum, cierre) => sum + cierre.totalEgresos, 0);
  const fisico = cierres.reduce((sum, cierre) => sum + cierre.totalFisico, 0);
  const diferencia = cierres.reduce((sum, cierre) => sum + Math.abs(cierre.diferenciaGeneral), 0);
  const periodo = [desde && `Desde ${fmtDate(desde)}`, hasta && `Hasta ${fmtDate(hasta)}`].filter(Boolean).join(" · ") || "Todos los períodos";

  return (
    <article className="treasury-document space-y-5 text-[11px] leading-relaxed">
      <EncabezadoEmpresa titulo="Historial de cierres de caja" fecha={new Date().toISOString()} />
      <section className="treasury-accent-bg grid grid-cols-2 gap-3 rounded-md border border-slate-200 p-4 sm:grid-cols-5">
        <Summary label="Cierres" value={String(cierres.length)} />
        <Summary label="Ventas" value={money(ventas)} />
        <Summary label="Egresos" value={money(egresos)} />
        <Summary label="Conteo físico" value={money(fisico)} />
        <Summary label="Descuadre acumulado" value={money(diferencia)} prominent />
      </section>
      <p className="text-[10px] text-slate-600">Período: <span className="font-semibold">{periodo}</span></p>

      <table className="treasury-table w-full table-fixed border-collapse text-[9px] sm:text-[10px]">
        <colgroup>
          {[18, 19, 17, 12, 12, 12, 10].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}
        </colgroup>
        <thead>
          <tr className="treasury-accent-bg">
            {["Cierre", "Fecha", "Cajero", "Ventas", "Egresos", "Conteo físico", "Diferencia"].map((header, index) => (
              <th key={header} className={`border border-slate-300 px-1.5 py-2 ${index > 2 ? "text-right" : "text-left"}`}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cierres.map((cierre) => (
            <tr key={cierre.cierreID} className="treasury-avoid-break">
              <td className="break-all border border-slate-300 px-1.5 py-2 font-semibold">{cierre.cierreID}</td>
              <td className="border border-slate-300 px-1.5 py-2">{fmtDateTime(cierre.fechaCierre)}</td>
              <td className="break-words border border-slate-300 px-1.5 py-2">{cajeros[cierre.cajeroID] ?? cierre.cajeroID}</td>
              <td className="whitespace-nowrap border border-slate-300 px-1.5 py-2 text-right">{money(cierre.totalVentasSistema)}</td>
              <td className="whitespace-nowrap border border-slate-300 px-1.5 py-2 text-right">{money(cierre.totalEgresos)}</td>
              <td className="whitespace-nowrap border border-slate-300 px-1.5 py-2 text-right">{money(cierre.totalFisico)}</td>
              <td className="whitespace-nowrap border border-slate-300 px-1.5 py-2 text-right font-semibold">{money(cierre.diferenciaGeneral)}</td>
            </tr>
          ))}
          {cierres.length === 0 && <tr><td colSpan={7} className="border border-slate-300 px-2 py-8 text-center">No hay cierres en el período seleccionado.</td></tr>}
        </tbody>
      </table>
      <p className="border-t border-slate-200 pt-2 text-center text-[9px] text-slate-500">
        Documento generado por Smart Purchase · {new Date().toLocaleString("es-CO")}
      </p>
    </article>
  );
}

function Summary({ label, value, prominent = false }: { label: string; value: string; prominent?: boolean }) {
  return <div className="treasury-avoid-break min-w-0"><p className="text-[9px] font-semibold uppercase tracking-wide text-slate-600">{label}</p><p className={`break-words ${prominent ? "treasury-accent-text text-base font-bold" : "font-semibold"}`}>{value}</p></div>;
}
