import { fmtDateTime, money } from "../../lib/format";
import type { CajaReconciliacion, CierreCaja } from "../../types";
import { EncabezadoEmpresa } from "./DocumentoComercial";

export function CierreCajaPrint({ cierre, lineas, cajero, metodos }: { cierre: CierreCaja; lineas: CajaReconciliacion[]; cajero: string; metodos: Record<string, string> }) {
  const netoEsperado = cierre.totalVentasSistema - cierre.totalEgresos;

  return (
    <article className="treasury-document space-y-5 text-[11px] leading-relaxed">
      <EncabezadoEmpresa titulo="Cierre y arqueo de caja" numero={cierre.cierreID} fecha={cierre.fechaCierre} estado={cierre.estado} />
      <section className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 p-4 sm:grid-cols-3">
        <Summary label="Cajero responsable" value={cajero} detail={cierre.cajeroID} />
        <Summary label="Fecha de cierre" value={fmtDateTime(cierre.fechaCierre)} />
        <Summary label="Estado" value={cierre.estado || "Cerrado"} />
      </section>

      <section className="treasury-accent-bg grid grid-cols-2 gap-3 rounded-md border border-slate-200 p-4 sm:grid-cols-4">
        <Summary label="Ventas del sistema" value={money(cierre.totalVentasSistema)} />
        <Summary label="Egresos del día" value={money(cierre.totalEgresos)} />
        <Summary label="Neto esperado" value={money(netoEsperado)} />
        <Summary label="Conteo físico" value={money(cierre.totalFisico)} />
      </section>

      <section className="space-y-2">
        <h2 className="treasury-accent-text text-[12px] font-bold uppercase tracking-wide">Arqueo por método de pago</h2>
        <table className="treasury-table w-full border-collapse text-[10px]">
          <thead>
            <tr className="treasury-accent-bg">
              {["Método de pago", "Según sistema", "Conteo físico", "Diferencia", "Resultado"].map((header, index) => (
                <th key={header} className={`border border-slate-300 px-2 py-2 ${index ? "text-right" : "text-left"}`}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lineas.map((linea) => (
              <tr key={`${linea.cierreID}-${linea.metodoPagoID}`} className="treasury-avoid-break">
                <td className="border border-slate-300 px-2 py-2">{metodos[linea.metodoPagoID] ?? linea.metodoPagoID}</td>
                <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(linea.montoSistema)}</td>
                <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(linea.montoFisico)}</td>
                <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(linea.diferencia)}</td>
                <td className="border border-slate-300 px-2 py-2 text-right font-semibold">{linea.estadoLinea}</td>
              </tr>
            ))}
            {lineas.length === 0 && <tr><td colSpan={5} className="border border-slate-300 px-2 py-6 text-center">Este cierre no tiene detalle por método de pago.</td></tr>}
          </tbody>
          <tfoot>
            <tr className="treasury-accent-bg font-bold">
              <td className="border border-slate-300 px-2 py-2">TOTALES</td>
              <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(lineas.reduce((sum, linea) => sum + linea.montoSistema, 0))}</td>
              <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(lineas.reduce((sum, linea) => sum + linea.montoFisico, 0))}</td>
              <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(lineas.reduce((sum, linea) => sum + linea.diferencia, 0))}</td>
              <td className="border border-slate-300 px-2 py-2 text-right">—</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <section className="treasury-avoid-break grid grid-cols-2 gap-3 rounded-md border border-slate-200 p-4">
        <Summary label="Diferencia general" value={money(cierre.diferenciaGeneral)} prominent />
        <Summary label="Efectivo final declarado" value={money(cierre.efectivoFinal)} prominent />
      </section>

      <div className="treasury-signatures grid grid-cols-2 gap-10 pt-12">
        <Signature label="Cajero responsable" name={cajero} />
        <Signature label="Revisión / Supervisor" />
      </div>
      <p className="border-t border-slate-200 pt-2 text-center text-[9px] text-slate-500">
        Documento generado por Smart Purchase · {new Date().toLocaleString("es-CO")}
      </p>
    </article>
  );
}

function Summary({ label, value, detail, prominent = false }: { label: string; value: string; detail?: string; prominent?: boolean }) {
  return <div className="treasury-avoid-break min-w-0"><p className="text-[9px] font-semibold uppercase tracking-wide text-slate-600">{label}</p><p className={`break-words ${prominent ? "treasury-accent-text text-base font-bold" : "font-semibold"}`}>{value}</p>{detail && <p className="break-all text-[9px] text-slate-500">{detail}</p>}</div>;
}

function Signature({ label, name }: { label: string; name?: string }) {
  return <div className="border-t border-slate-500 pt-2 text-center"><p className="font-semibold">{label}</p>{name && <p className="text-slate-600">{name}</p>}</div>;
}
