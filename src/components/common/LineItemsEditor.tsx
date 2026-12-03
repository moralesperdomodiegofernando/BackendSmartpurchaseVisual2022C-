import { useMemo, useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import type { ImpuestoDIAN, Producto } from "../../types";
import { calcLinea, type LineaCalc } from "../../lib/totals";
import { money } from "../../lib/format";
import { Badge, btn, inputCls } from "./ui";

interface Props {
  lineas: LineaCalc[]; onChange: (l: LineaCalc[]) => void; productos: Producto[]; impuestos: ImpuestoDIAN[];
  modo: "venta" | "compra"; // venta: precio de venta + valida stock · compra: costo, sin validar stock
  readOnly?: boolean;
}

type ImpuestoConAliases = ImpuestoDIAN & {
  impuestoId?: string;
  ImpuestoID?: string;
  Porcentaje?: number;
};
type ProductoConAliases = Producto & {
  impuestoId?: string;
  ImpuestoID?: string;
};

export const impuestoIDDeProducto = (producto?: Producto): string => {
  const p = producto as ProductoConAliases | undefined;
  return String(p?.impuestoID ?? p?.impuestoId ?? p?.ImpuestoID ?? "").trim();
};

export const tasaDeImpuesto = (impuestos: ImpuestoDIAN[], id?: string | null): number | undefined => {
  const impuestoID = String(id ?? "").trim().toLowerCase();
  if (!impuestoID) return undefined;
  const impuesto = impuestos.find((item) => {
    const alias = item as ImpuestoConAliases;
    return String(alias.impuestoID ?? alias.impuestoId ?? alias.ImpuestoID ?? "").trim().toLowerCase() === impuestoID;
  }) as ImpuestoConAliases | undefined;
  const porcentaje = impuesto?.porcentaje ?? impuesto?.Porcentaje;
  return typeof porcentaje === "number" && Number.isFinite(porcentaje) ? porcentaje : undefined;
};
export const pctDe = (impuestos: ImpuestoDIAN[], id?: string | null) => tasaDeImpuesto(impuestos, id) ?? 0;

export function LineItemsEditor({ lineas, onChange, productos, impuestos, modo, readOnly }: Props) {
  const [q, setQ] = useState("");
  const [listaAbierta, setListaAbierta] = useState(false);
  const activos = useMemo(() => productos.filter((p) => p.activo !== false), [productos]);
  const sugeridos = useMemo(() => {
    const t = q.trim().toLowerCase(); if (!t) return [];
    return activos.filter((p) => `${p.productoID} ${p.codigoBarras} ${p.nombreProducto}`.toLowerCase().includes(t));
  }, [q, activos]);
  const productosLista = q.trim() ? sugeridos : activos;

  const add = (p: Producto) => {
    const ex = lineas.findIndex((l) => l.productoID === p.productoID);
    if (ex >= 0) { const n = [...lineas]; n[ex] = { ...n[ex], cantidad: n[ex].cantidad + 1 }; onChange(n); }
    else onChange([...lineas, { productoID: p.productoID, codigo: p.codigoBarras || p.productoID, descripcion: p.nombreProducto, cantidad: 1, precioUnitario: modo === "venta" ? p.precioVenta : p.costoPonderado, descuentoPct: 0, ivaPct: pctDe(impuestos, impuestoIDDeProducto(p)), stockDisponible: p.stockActual }]);
    setQ("");
    setListaAbierta(false);
  };
  const set = (i: number, patch: Partial<LineaCalc>) => onChange(lineas.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const num = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

  return (
    <div className="space-y-3">
      {!readOnly && (
        <div className="relative">
          <div className="flex gap-2">
            <input
              value={q}
              onFocus={() => setListaAbierta(true)}
              onChange={(e) => { setQ(e.target.value); setListaAbierta(true); }}
              onBlur={() => window.setTimeout(() => setListaAbierta(false), 120)}
              placeholder="Buscar producto por código, código de barras o nombre…"
              aria-label="Buscar producto"
              className={inputCls}
            />
            <button type="button" className={btn.secondary} onMouseDown={(e) => e.preventDefault()} onClick={() => setListaAbierta((abierta) => !abierta)} aria-label="Listar productos" aria-expanded={listaAbierta}>
              <ChevronDown className="h-4 w-4" />
              Productos
            </button>
          </div>
          {listaAbierta && (
            <ul className="absolute z-20 mt-1 w-full bg-white border border-[#e2e8f0] rounded-lg shadow-lg max-h-64 overflow-auto">
              {productosLista.length === 0 && <li className="px-3 py-3 text-sm text-[#64748b]">No se encontraron productos.</li>}
              {productosLista.map((p) => {
                const tasa = tasaDeImpuesto(impuestos, impuestoIDDeProducto(p));
                return (
                  <li key={p.productoID}>
                    <button
                      type="button"
                      disabled={modo === "venta" && p.stockActual <= 0}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => add(p)}
                      className="w-full text-left px-3 py-2 hover:bg-[#f1f5f9] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-between gap-3 text-sm"
                    >
                      <span><span className="font-medium">{p.nombreProducto}</span> <span className="text-[#94a3b8]">{p.codigoBarras || p.productoID}</span></span>
                      <span className="flex items-center gap-2 shrink-0"><Badge tone={p.stockActual > 0 ? "green" : "red"}>Stock {p.stockActual}</Badge><span className="text-xs text-[#64748b]">IVA {tasa === undefined ? "…" : `${tasa}%`}</span><Plus className="h-4 w-4" /></span>
                    </button>
                  </li>
                );
              })}
            </ul>)}
        </div>)}
      <div className="overflow-x-auto border border-[#e2e8f0] rounded-lg">
        <table className="w-full text-sm min-w-[780px]">
          <thead className="bg-[#f8fafc] text-[#475569]"><tr>{["Producto", "Cant.", modo === "venta" ? "Precio" : "Costo", "% Dto.", "IVA", "Total", ""].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#f1f5f9]">
            {lineas.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-[#94a3b8]">Agrega productos con el buscador.</td></tr>}
            {lineas.map((l, i) => {
              const r = calcLinea(l); const excede = modo === "venta" && l.stockDisponible !== undefined && l.cantidad > l.stockDisponible;
              return (
                <tr key={l.productoID}>
                  <td className="px-3 py-2"><p className="font-medium">{l.descripcion}</p><p className="text-xs text-[#94a3b8]">{l.codigo}{modo === "venta" && l.stockDisponible !== undefined && <> · disp. {l.stockDisponible}</>}</p>{excede && <p className="text-xs text-[#dc2626]">Cantidad mayor al stock disponible</p>}</td>
                  <td className="px-3 py-2 w-24"><input type="number" min={1} step={1} disabled={readOnly} value={l.cantidad} onChange={(e) => set(i, { cantidad: Math.max(1, Math.floor(num(e.target.value))) })} aria-label="Cantidad" className={`${inputCls} ${excede ? "border-[#dc2626]" : ""}`} /></td>
                  <td className="px-3 py-2 w-32"><input type="number" min={0} disabled={readOnly} value={l.precioUnitario} onChange={(e) => set(i, { precioUnitario: Math.max(0, num(e.target.value)) })} aria-label="Precio unitario" className={inputCls} /></td>
                  <td className="px-3 py-2 w-24"><input type="number" min={0} max={100} disabled={readOnly} value={l.descuentoPct} onChange={(e) => set(i, { descuentoPct: Math.min(100, Math.max(0, num(e.target.value))) })} aria-label="Descuento %" className={inputCls} /></td>
                  <td className="px-3 py-2 whitespace-nowrap text-xs text-[#64748b]">{l.ivaPct}% · {money(r.iva)}</td>
                  <td className="px-3 py-2 font-medium whitespace-nowrap">{money(r.total)}</td>
                  <td className="px-3 py-2">{!readOnly && <button type="button" aria-label="Quitar" onClick={() => onChange(lineas.filter((_, k) => k !== i))} className={btn.ghost}><Trash2 className="h-4 w-4 text-[#dc2626]" /></button>}</td>
                </tr>);
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TotalesBox({ t }: { t: { subtotalBruto: number; descuentos: number; baseGravable: number; iva: number; total: number } }) {
  const R = ({ k, v, b }: { k: string; v: string; b?: boolean }) => <div className={`flex justify-between ${b ? "text-lg font-semibold text-[#1E3A8A] pt-2 border-t border-[#e2e8f0]" : "text-sm text-[#475569]"}`}><span>{k}</span><span>{v}</span></div>;
  return (<div className="w-full md:w-80 ml-auto space-y-1"><R k="Subtotal bruto" v={money(t.subtotalBruto)} /><R k="Descuentos" v={`- ${money(t.descuentos)}`} /><R k="Base gravable" v={money(t.baseGravable)} /><R k="IVA" v={money(t.iva)} /><R b k="Total a pagar" v={money(t.total)} /></div>);
}
