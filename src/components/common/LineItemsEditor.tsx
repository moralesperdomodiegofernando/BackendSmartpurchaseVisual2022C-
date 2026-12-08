import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import type { ImpuestoDIAN, Producto } from "../../types";
import { calcLinea, type LineaCalc } from "../../lib/totals";
import { money, round2 } from "../../lib/format";
import { Badge, btn, inputCls } from "./ui";

interface Props {
  lineas: LineaCalc[]; onChange: (l: LineaCalc[]) => void; productos: Producto[]; impuestos: ImpuestoDIAN[];
  modo: "venta" | "compra"; // venta: precio de venta + valida stock · compra: costo, sin validar stock
  precioIncluyeIVA?: boolean;
  exigirTarifaImpuesto?: boolean;
  resolveProduct?: (producto: Producto) => Promise<Producto | null>;
  readOnly?: boolean;
}

type ImpuestoConAliases = ImpuestoDIAN & {
  impuestoId?: string;
  ImpuestoID?: string;
  Porcentaje?: number | string;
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
  const numero = typeof porcentaje === "number" ? porcentaje : typeof porcentaje === "string" ? Number(porcentaje.trim()) : NaN;
  return Number.isFinite(numero) ? numero : undefined;
};
export const pctDe = (impuestos: ImpuestoDIAN[], id?: string | null) => tasaDeImpuesto(impuestos, id) ?? 0;

function NumericField({ value, label, min, max, integer, disabled, onChange }: {
  value: number;
  label: string;
  min: number;
  max?: number;
  integer?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => setDraft(String(value)), [value]);

  const parse = (input: string) => {
    if (!input.trim() || !/^\d*(?:[.,]\d*)?$/.test(input)) return undefined;
    const parsed = Number(input.replace(",", "."));
    if (!Number.isFinite(parsed)) return undefined;
    const bounded = Math.min(max ?? Infinity, Math.max(min, parsed));
    return integer ? Math.floor(bounded) : bounded;
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={draft}
      onChange={(event) => {
        const next = event.target.value;
        setDraft(next);
        const parsed = parse(next);
        if (parsed !== undefined && !/[.,]$/.test(next)) onChange(parsed);
      }}
      onBlur={() => {
        const parsed = parse(draft);
        const committed = parsed ?? value;
        onChange(committed);
        setDraft(String(committed));
      }}
      aria-label={label}
      className={`${inputCls} text-right tabular-nums`}
    />
  );
}

export function LineItemsEditor({ lineas, onChange, productos, impuestos, modo, precioIncluyeIVA, exigirTarifaImpuesto, resolveProduct, readOnly }: Props) {
  const [q, setQ] = useState("");
  const [listaAbierta, setListaAbierta] = useState(false);
  const [resolviendoID, setResolviendoID] = useState("");
  const activos = useMemo(() => productos.filter((p) => p.activo !== false), [productos]);
  const sugeridos = useMemo(() => {
    const t = q.trim().toLowerCase(); if (!t) return [];
    return activos.filter((p) => `${p.productoID} ${p.codigoBarras} ${p.nombreProducto}`.toLowerCase().includes(t));
  }, [q, activos]);
  const productosLista = q.trim() ? sugeridos : activos;

  const add = async (seleccionado: Producto) => {
    if (resolviendoID) return;
    setResolviendoID(seleccionado.productoID);
    try {
      const p = resolveProduct ? await resolveProduct(seleccionado) : seleccionado;
      if (!p) return;
      const impuestoID = impuestoIDDeProducto(p);
      const ivaPct = pctDe(impuestos, impuestoID);
      const precioCatalogo = modo === "venta" ? p.precioVenta : p.costoPonderado;
      const precioVentaIncluyeIVA = modo === "venta" && precioIncluyeIVA === true;
      const ex = lineas.findIndex((l) => l.productoID === p.productoID);
      if (ex >= 0) {
        const n = [...lineas];
        n[ex] = { ...n[ex], cantidad: n[ex].cantidad + 1, impuestoID };
        onChange(n);
      } else {
        onChange([...lineas, {
          productoID: p.productoID,
          codigo: p.codigoBarras || p.productoID,
          descripcion: p.nombreProducto,
          cantidad: 1,
          precioUnitario: precioVentaIncluyeIVA ? round2(precioCatalogo / (1 + ivaPct / 100)) : precioCatalogo,
          descuentoPct: 0,
          ivaPct,
          impuestoID,
          stockDisponible: p.stockActual,
          ivaIncluido: modo === "compra" || precioVentaIncluyeIVA,
          ...(precioVentaIncluyeIVA ? { precioIVAIncluido: precioCatalogo } : {}),
        }]);
      }
      setQ("");
      setListaAbierta(false);
    } finally {
      setResolviendoID("");
    }
  };
  const set = (i: number, patch: Partial<LineaCalc>) => onChange(lineas.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-3">
      {!readOnly && (
        <div className="relative">
          <div className="flex min-w-0 gap-2">
            <input
              value={q}
              onFocus={() => setListaAbierta(true)}
              onChange={(e) => { setQ(e.target.value); setListaAbierta(true); }}
              onBlur={() => window.setTimeout(() => setListaAbierta(false), 120)}
              placeholder="Buscar producto por código, código de barras o nombre…"
              aria-label="Buscar producto"
              className={`${inputCls} min-w-0 flex-1`}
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
                      disabled={(modo === "venta" && p.stockActual <= 0) || resolviendoID === p.productoID}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { void add(p); }}
                      className="w-full text-left px-3 py-2 hover:bg-[#f1f5f9] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="min-w-0 break-words"><span className="font-medium">{p.nombreProducto}</span> <span className="text-[#64748b]">{p.codigoBarras || p.productoID}</span></span>
                      <span className="flex items-center gap-2 shrink-0"><Badge tone={p.stockActual > 0 ? "green" : "red"}>Stock {p.stockActual}</Badge><span className="text-xs text-[#64748b]">IVA {tasa === undefined ? "…" : `${tasa}%`}</span><Plus className="h-4 w-4" /></span>
                    </button>
                  </li>
                );
              })}
            </ul>)}
        </div>)}
      <div className="overflow-x-auto border border-[#e2e8f0] rounded-lg">
        <table className="w-full text-sm min-w-[780px]">
          <thead className="bg-[#f8fafc] text-[#475569]"><tr>{["Producto", "Cant.", modo === "venta" ? (precioIncluyeIVA ? "Precio (IVA incl.)" : "Precio") : "Costo (IVA incl.)", "% Dto.", "IVA", "Total", ""].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#f1f5f9]">
            {lineas.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-[#94a3b8]">Agrega productos con el buscador.</td></tr>}
            {lineas.map((l, i) => {
              const r = calcLinea(l); const excede = modo === "venta" && l.stockDisponible !== undefined && l.cantidad > l.stockDisponible;
              const tarifaImpuesto = tasaDeImpuesto(impuestos, l.impuestoID);
              const tarifaFaltante = exigirTarifaImpuesto && !l.impuestoFijado && tarifaImpuesto === undefined;
              const cambiarTarifa = (impuestoID: string) => {
                const nuevaTasa = tasaDeImpuesto(impuestos, impuestoID);
                if (nuevaTasa === undefined) return;
                const precioIVAIncluido = l.precioIVAIncluido ?? round2(l.precioUnitario * (1 + l.ivaPct / 100));
                set(i, {
                  impuestoID,
                  ivaPct: nuevaTasa,
                  impuestoFijado: true,
                  ...(modo === "venta" && precioIncluyeIVA
                    ? {
                        precioUnitario: round2(precioIVAIncluido / (1 + nuevaTasa / 100)),
                        precioIVAIncluido,
                        ivaIncluido: true,
                      }
                    : {}),
                });
              };
              return (
                <tr key={l.productoID}>
                  <td className="px-3 py-2"><p className="font-medium">{l.descripcion}</p><p className="text-xs text-[#94a3b8]">{l.codigo}{modo === "venta" && l.stockDisponible !== undefined && <> · disp. {l.stockDisponible}</>}</p>{excede && <p className="text-xs text-[#dc2626]">Cantidad mayor al stock disponible</p>}</td>
                  <td className="px-3 py-2 w-24"><NumericField value={l.cantidad} min={1} integer disabled={readOnly} label="Cantidad" onChange={(cantidad) => set(i, { cantidad })} /></td>
                  <td className="px-3 py-2 w-32"><NumericField
                    value={modo === "compra" || precioIncluyeIVA
                      ? l.precioIVAIncluido ?? round2(l.precioUnitario * (1 + l.ivaPct / 100))
                      : l.precioUnitario}
                    min={0}
                    disabled={readOnly}
                    label={modo === "compra" ? "Costo unitario con IVA incluido" : precioIncluyeIVA ? "Precio unitario con IVA incluido" : "Precio unitario"}
                    onChange={(precio) => {
                      if (modo === "compra" || precioIncluyeIVA) {
                        const factor = 1 + l.ivaPct / 100;
                        set(i, { precioUnitario: round2(precio / factor), precioIVAIncluido: precio, ivaIncluido: true });
                      } else {
                        set(i, { precioUnitario: precio });
                      }
                    }}
                  /></td>
                  <td className="px-3 py-2 w-24"><NumericField value={l.descuentoPct} min={0} max={100} disabled={readOnly} label="Descuento %" onChange={(descuentoPct) => set(i, { descuentoPct })} /></td>
                  <td className="px-3 py-2 whitespace-nowrap text-right text-xs text-[#64748b] tabular-nums">{tarifaFaltante
                    ? <select aria-label={`Tarifa IVA de ${l.descripcion}`} className={`${inputCls} min-w-36`} value="" onChange={(event) => cambiarTarifa(event.target.value)}>
                        <option value="">Seleccionar tarifa</option>
                        {impuestos.filter((impuesto) => impuesto.activo !== false).map((impuesto) => <option key={impuesto.impuestoID} value={impuesto.impuestoID}>{impuesto.concepto} ({impuesto.porcentaje}%)</option>)}
                      </select>
                    : `${l.ivaPct}% · ${money(r.iva)}`}</td>
                  <td className="px-3 py-2 font-medium whitespace-nowrap text-right tabular-nums">{money(r.total)}</td>
                  <td className="px-3 py-2">{!readOnly && <button type="button" aria-label="Quitar" onClick={() => onChange(lineas.filter((_, k) => k !== i))} className={btn.ghost}><Trash2 className="h-4 w-4 text-[#dc2626]" /></button>}</td>
                </tr>);
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TotalesBox({ t, totalLabel = "Total a pagar" }: {
  t: { subtotalBruto: number; descuentos: number; baseGravable: number; iva: number; total: number };
  totalLabel?: string;
}) {
  const R = ({ k, v, b }: { k: string; v: string; b?: boolean }) => <div className={`flex justify-between gap-3 ${b ? "module-total pt-2 border-t border-[#e2e8f0] text-lg font-semibold text-[#1E3A8A]" : "text-sm text-[#475569]"}`}><span>{k}</span><span className="text-right tabular-nums">{v}</span></div>;
  return (<div className="w-full md:w-80 ml-auto space-y-1"><R k="Subtotal bruto" v={money(t.subtotalBruto)} /><R k="Descuentos" v={`- ${money(t.descuentos)}`} /><R k="Base gravable" v={money(t.baseGravable)} /><R k="IVA" v={money(t.iva)} /><R b k={totalLabel} v={money(t.total)} /></div>);
}
