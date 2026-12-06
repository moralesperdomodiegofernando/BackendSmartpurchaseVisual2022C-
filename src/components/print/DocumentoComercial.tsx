import { money, number, fmtDateTime } from "../../lib/format";
import { totalesDesdeImprimibles, type LineaImprimible } from "../../lib/totals";
import type { RetencionesCompraDocumento } from "../../types";

export const EMPRESA = {
  nombre: import.meta.env.VITE_COMPANY_NAME || "Mi Empresa S.A.S.",
  nit: import.meta.env.VITE_COMPANY_NIT || "",
  direccion: import.meta.env.VITE_COMPANY_ADDRESS || "",
  telefono: import.meta.env.VITE_COMPANY_PHONE || "",
  email: import.meta.env.VITE_COMPANY_EMAIL || "",
};

export interface Tercero { rol: "Cliente" | "Proveedor"; nombre: string; id: string; direccion?: string; telefono?: string; correo?: string; }
export interface DocData {
  titulo: string; numero: string; fecha: string; estado?: string; tercero: Tercero; lineas: LineaImprimible[];
  metodoPago?: string; referencia?: { etiqueta: string; valor: string }; motivo?: string; cufe?: string | null; resolucion?: string | null;
  usuario?: string; nota?: string; firmas?: string[]; retenciones?: RetencionesCompraDocumento | null;
}

export function EncabezadoEmpresa({ titulo, numero, fecha, estado }: { titulo: string; numero?: string; fecha?: string; estado?: string }) {
  const fechaFormateada = fmtDateTime(fecha);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-start gap-3 pb-3 border-b-2 border-black">
      <div className="min-w-0 break-words">
        <h1 className="text-[18px] font-bold leading-tight">{EMPRESA.nombre}</h1>
        {EMPRESA.nit && <p>NIT {EMPRESA.nit}</p>}
        {EMPRESA.direccion && <p>{EMPRESA.direccion}</p>}
        <p>{[EMPRESA.telefono, EMPRESA.email].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="min-w-0 break-words text-left sm:text-right">
        <h2 className="text-[15px] font-bold uppercase">{titulo}</h2>
        {numero && <p className="text-[14px] font-semibold">N° {numero}</p>}
        {fechaFormateada !== "—" && <p>Fecha: {fechaFormateada}</p>}
        {estado && <p>Estado: {estado}</p>}
      </div>
    </div>
  );
}

export function DocumentoComercial({ d }: { d: DocData }) {
  const t = totalesDesdeImprimibles(d.lineas);
  const hayDescuento = t.descuentos > 0;
  const reteFuenteAplicada = d.retenciones?.aplicaReteFuente === true;
  const reteICAAplicada = d.retenciones?.aplicaReteICA === true;
  const hayRetenciones = reteFuenteAplicada || reteICAAplicada;
  const mediosPago = (d.metodoPago ?? "")
    .split(/\s*·\s*/)
    .map((detalle) => {
      const separador = detalle.lastIndexOf(":");
      return separador > 0
        ? { medio: detalle.slice(0, separador).trim(), valor: detalle.slice(separador + 1).trim() }
        : { medio: detalle.trim(), valor: "" };
    })
    .filter((pago) => pago.medio);

  return (
    <div className="w-full min-w-0 space-y-4 text-[11px] leading-relaxed">
      <EncabezadoEmpresa titulo={d.titulo} numero={d.numero} fecha={d.fecha} estado={d.estado} />

      <section className="grid min-w-0 grid-cols-1 gap-3 border border-black p-3 sm:grid-cols-2 sm:gap-4">
        <div className="min-w-0 break-words">
          <p className="font-bold uppercase text-[11px]">{d.tercero.rol}</p>
          <p className="font-semibold">{d.tercero.nombre || "—"}</p>
          <p>NIT/C.C.: {d.tercero.id || "—"}</p>
          {d.tercero.direccion && <p>Dirección: {d.tercero.direccion}</p>}
          {d.tercero.telefono && <p>Tel.: {d.tercero.telefono}</p>}
          {d.tercero.correo && <p>Correo: {d.tercero.correo}</p>}
        </div>
        <div className="min-w-0 space-y-0.5 break-words">
          {d.referencia && <p><span className="font-semibold">{d.referencia.etiqueta}:</span> {d.referencia.valor}</p>}
          {d.motivo && <p><span className="font-semibold">Observación / motivo:</span> {d.motivo}</p>}
          {d.usuario && <p><span className="font-semibold">Elaboró:</span> {d.usuario}</p>}
          {d.resolucion && <p><span className="font-semibold">Resolución DIAN:</span> {d.resolucion}</p>}
          {d.cufe && <p className="break-all"><span className="font-semibold">CUFE:</span> {d.cufe}</p>}
        </div>
      </section>

      <div className="invoice-lines-scroll w-full overflow-x-auto">
        <table className="invoice-lines w-full min-w-[700px] border-collapse text-[11px]">
          <colgroup>
            {[14, 26, 6, 12, 6, 7, 7, 10, 12].map((width, index) => (
              <col key={index} style={{ width: `${width}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr className="bg-slate-200">
              {["Código", "Descripción", "Cant.", "Vr. unitario", "% Dto.", "Vr. Dto.", "Tarifa IVA", "Vr. IVA", "Total"].map((h, i) => (
                <th key={h} className={`border border-black px-1.5 py-1 ${i >= 2 ? "text-right" : "text-left"}`}>{h}</th>))}
            </tr>
          </thead>
          <tbody>
            {d.lineas.map((l, i) => (
              <tr key={i}>
                <td className="break-all border border-black px-1.5 py-1">{l.codigo}</td>
                <td className="break-words border border-black px-1.5 py-1">{l.descripcion}</td>
                <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{number(l.cantidad)}</td>
                <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{money(l.precioUnitario)}</td>
                <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{number(l.descuentoPct)}%</td>
                <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{money(l.descuentoValor)}</td>
                <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{number(l.ivaPct)}%</td>
                <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{money(l.ivaValor)}</td>
                <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right font-semibold">{money(l.total)}</td>
              </tr>))}
          </tbody>
        </table>
      </div>

      <div className="invoice-summary grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3 text-[11px]">
          {d.nota && <p className="border border-black p-2"><span className="font-semibold">Observaciones: </span>{d.nota}</p>}
          {t.ivaPorTarifa.length > 0 && (
            <table className="invoice-tax w-full table-fixed border-collapse">
              <thead>
                <tr className="bg-slate-200">
                  <th className="border border-black px-1.5 py-1 text-left">Tarifa IVA</th>
                  <th className="border border-black px-1.5 py-1 text-right">Base</th>
                  <th className="border border-black px-1.5 py-1 text-right">IVA</th>
                </tr>
              </thead>
              <tbody>{t.ivaPorTarifa.map((g) => (
                <tr key={g.tarifa}>
                  <td className="border border-black px-1.5 py-1">{number(g.tarifa)}%</td>
                  <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{money(g.base)}</td>
                  <td className="whitespace-nowrap border border-black px-1.5 py-1 text-right">{money(g.iva)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          {mediosPago.length > 0 && (
            <table className="invoice-payments w-full table-fixed border-collapse">
              <colgroup>
                <col style={{ width: "64%" }} />
                <col style={{ width: "36%" }} />
              </colgroup>
              <thead>
                <tr className="bg-slate-200">
                  <th colSpan={2} className="border border-black px-1.5 py-1 text-left">Formas de pago</th>
                </tr>
                <tr>
                  <th className="border border-black px-1.5 py-1 text-left font-semibold">Medio</th>
                  <th className="border border-black px-1.5 py-1 text-right font-semibold">Valor</th>
                </tr>
              </thead>
              <tbody>{mediosPago.map((pago, index) => (
                <tr key={`${pago.medio}-${index}`}>
                  <td className="break-words border border-black px-1.5 py-1">{pago.medio}</td>
                  <td className="break-words border border-black px-1.5 py-1 text-right font-medium">{pago.valor || "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
        <table className="invoice-totals w-full table-fixed border-collapse text-[12px] md:max-w-[360px] md:justify-self-end">
          <tbody>
            <Row k="Subtotal bruto" v={money(t.subtotalBruto)} />
            <Row k="Descuentos" v={hayDescuento ? `- ${money(t.descuentos)}` : money(0)} />
            <Row k="Base gravable" v={money(t.baseGravable)} />
            <Row k="IVA / Impuestos" v={money(t.iva)} />
            <tr className="bg-slate-200 text-[14px] font-bold">
              <td className="break-words border border-black px-2 py-1.5">{hayRetenciones ? "TOTAL ANTES DE RETENCIONES" : "TOTAL A PAGAR"}</td>
              <td className="whitespace-nowrap border border-black px-2 py-1.5 text-right">{money(t.total)}</td>
            </tr>
            {reteFuenteAplicada && <Row k={`Retefuente ${number(d.retenciones?.porcentajeReteFuente)}%`} v={`- ${money(d.retenciones?.valorReteFuente)}`} />}
            {reteICAAplicada && <Row k={`ReteICA ${number(d.retenciones?.porMilReteICA)}‰`} v={`- ${money(d.retenciones?.valorReteICA)}`} />}
            {hayRetenciones && <Row b k="NETO ESTIMADO A PAGAR" v={money(d.retenciones?.netoPagar)} />}
          </tbody>
        </table>
      </div>

      {d.firmas && (
        <div className="grid gap-8 pt-10" style={{ gridTemplateColumns: `repeat(${d.firmas.length}, 1fr)` }}>
          {d.firmas.map((f) => <div key={f} className="border-t border-black pt-1 text-center text-[11px]">{f}</div>)}
        </div>)}
      <p className="pt-2 text-center text-[10px] text-slate-600">Documento generado por Smart Purchase · {new Date().toLocaleString("es-CO")}</p>
    </div>
  );
}
const Row = ({ k, v, b }: { k: string; v: string; b?: boolean }) => (<tr className={b ? "font-bold" : ""}><td className="border border-black px-2 py-1">{k}</td><td className="border border-black px-2 py-1 text-right">{v}</td></tr>);
