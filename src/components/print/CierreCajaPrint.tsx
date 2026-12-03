import { money, fmtDateTime } from "../../lib/format";
import type { CajaReconciliacion, CierreCaja } from "../../types";
import { EncabezadoEmpresa } from "./DocumentoComercial";

export function CierreCajaPrint({ cierre, lineas, cajero, metodos }: { cierre: CierreCaja; lineas: CajaReconciliacion[]; cajero: string; metodos: Record<string, string> }) {
  return (
    <div className="space-y-4">
      <EncabezadoEmpresa titulo="Cierre / Arqueo de caja" numero={cierre.cierreID} fecha={cierre.fechaCierre} estado={cierre.estado} />
      <p><span className="font-semibold">Cajero:</span> {cajero} <span className="text-slate-600">({cierre.cajeroID})</span> · <span className="font-semibold">Cierre:</span> {fmtDateTime(cierre.fechaCierre)}</p>
      <table className="w-full border-collapse text-[11px]">
        <thead><tr className="bg-slate-200">{["Método de pago", "Según sistema", "Conteo físico", "Diferencia", "Estado"].map((h, i) => <th key={h} className={`border border-black px-2 py-1 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>{lineas.map((l, i) => (
          <tr key={i}><td className="border border-black px-2 py-1">{metodos[l.metodoPagoID] ?? l.metodoPagoID}</td><td className="border border-black px-2 py-1 text-right">{money(l.montoSistema)}</td><td className="border border-black px-2 py-1 text-right">{money(l.montoFisico)}</td><td className="border border-black px-2 py-1 text-right">{money(l.diferencia)}</td><td className="border border-black px-2 py-1 text-right">{l.estadoLinea}</td></tr>))}
          {lineas.length === 0 && <tr><td colSpan={5} className="border border-black px-2 py-2 text-center text-slate-600">Sin detalle por método registrado.</td></tr>}
        </tbody>
      </table>
      <table className="w-72 ml-auto border-collapse text-[12px]"><tbody>
        {[["Total ventas (sistema)", cierre.totalVentasSistema], ["Total egresos", cierre.totalEgresos], ["Total conteo físico", cierre.totalFisico], ["Diferencia general", cierre.diferenciaGeneral]].map(([k, v]) => <tr key={k as string}><td className="border border-black px-2 py-1">{k}</td><td className="border border-black px-2 py-1 text-right">{money(v as number)}</td></tr>)}
        <tr className="bg-slate-200 font-bold text-[14px]"><td className="border border-black px-2 py-1.5">EFECTIVO FINAL</td><td className="border border-black px-2 py-1.5 text-right">{money(cierre.efectivoFinal)}</td></tr>
      </tbody></table>
      <div className="grid grid-cols-2 gap-10 pt-12"><div className="border-t border-black pt-1 text-center text-[11px]">Cajero</div><div className="border-t border-black pt-1 text-center text-[11px]">Supervisor / Contabilidad</div></div>
    </div>
  );
}
