import { round2 } from "./format";

/** Línea editable en pantalla (venta/cotización/OC). Única fuente de verdad de los cálculos. */
export interface LineaCalc {
  productoID: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  descuentoPct: number;
  ivaPct: number;
  impuestoID?: string;
  stockDisponible?: number;
  ivaIncluido?: boolean;
  precioIVAIncluido?: number;
  impuestoFijado?: boolean;
}

export interface LineaResultado { bruto: number; descuento: number; base: number; iva: number; total: number; }

type DatosLinea = Pick<LineaCalc, "cantidad" | "precioUnitario" | "descuentoPct" | "ivaPct" | "ivaIncluido" | "precioIVAIncluido">;

export function calcLinea(l: DatosLinea): LineaResultado {
  const porcentajeDescuento = Math.min(Math.max(l.descuentoPct, 0), 100) / 100;
  if (l.ivaIncluido) {
    const precioIVAIncluido = l.precioIVAIncluido ?? round2(l.precioUnitario * (1 + l.ivaPct / 100));
    const brutoConIVA = round2(l.cantidad * precioIVAIncluido);
    const bruto = round2(brutoConIVA / (1 + l.ivaPct / 100));
    const descuento = round2(bruto * porcentajeDescuento);
    const base = round2(bruto - descuento);
    const descuentoConIVA = round2(brutoConIVA * porcentajeDescuento);
    const total = round2(brutoConIVA - descuentoConIVA);
    return { bruto, descuento, base, iva: round2(total - base), total };
  }
  const bruto = round2(l.cantidad * l.precioUnitario);
  const descuento = round2(bruto * porcentajeDescuento);
  const base = round2(bruto - descuento);
  const iva = round2(base * (l.ivaPct / 100));
  return { bruto, descuento, base, iva, total: round2(base + iva) };
}

export interface Totales { subtotalBruto: number; descuentos: number; baseGravable: number; iva: number; total: number; ivaPorTarifa: { tarifa: number; base: number; iva: number }[]; }

export function calcTotales(lineas: DatosLinea[]): Totales {
  const acc: Totales = { subtotalBruto: 0, descuentos: 0, baseGravable: 0, iva: 0, total: 0, ivaPorTarifa: [] };
  const map = new Map<number, { base: number; iva: number }>();
  for (const l of lineas) {
    const r = calcLinea(l);
    acc.subtotalBruto += r.bruto; acc.descuentos += r.descuento; acc.baseGravable += r.base; acc.iva += r.iva; acc.total += r.total;
    const g = map.get(l.ivaPct) ?? { base: 0, iva: 0 };
    g.base += r.base; g.iva += r.iva; map.set(l.ivaPct, g);
  }
  acc.subtotalBruto = round2(acc.subtotalBruto); acc.descuentos = round2(acc.descuentos);
  acc.baseGravable = round2(acc.baseGravable); acc.iva = round2(acc.iva); acc.total = round2(acc.total);
  acc.ivaPorTarifa = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([tarifa, v]) => ({ tarifa, base: round2(v.base), iva: round2(v.iva) }));
  return acc;
}

export interface RetencionesCompra { reteFuente: boolean; reteICA: boolean; }
export const RETEFUENTE_COMPRA_PORCENTAJE = 2.5;
export const RETEICA_COMPRA_POR_MIL = 11.04;

export function calcRetencionesCompra(t: Pick<Totales, "baseGravable" | "total">, seleccion: RetencionesCompra) {
  const reteFuente = seleccion.reteFuente ? round2(t.baseGravable * RETEFUENTE_COMPRA_PORCENTAJE / 100) : 0;
  const reteICA = seleccion.reteICA ? round2(t.baseGravable * RETEICA_COMPRA_POR_MIL / 1000) : 0;
  return { reteFuente, reteICA, netoPagar: round2(t.total - reteFuente - reteICA) };
}

/**
 * Persistencia del descuento SIN cambiar el esquema de BD:
 *  - precioUnitario = precio de lista
 *  - subtotal       = base gravable de la línea (bruto - descuento)
 *  - total          = base + IVA
 * Al leer, descuento = cantidad*precioUnitario - subtotal (ver desdeLineaGuardada).
 */
export function aLineaGuardada(l: LineaCalc) {
  const r = calcLinea(l);
  return { productoID: l.productoID, cantidad: l.cantidad, precioUnitario: l.precioUnitario, porcentajeIVA: l.ivaPct, subtotal: r.base, total: r.total };
}

export interface LineaImprimible { codigo: string; descripcion: string; cantidad: number; precioUnitario: number; descuentoPct: number; descuentoValor: number; ivaPct: number; ivaValor: number; base: number; total: number; }

export function desdeLineaGuardada(d: { cantidad: number; precioUnitario: number; porcentajeIVA: number; subtotal: number; total: number }, codigo: string, descripcion: string): LineaImprimible {
  const bruto = round2(d.cantidad * d.precioUnitario);
  const descuentoValor = Math.max(round2(bruto - d.subtotal), 0);
  const descuentoPct = bruto > 0 ? round2((descuentoValor / bruto) * 100) : 0;
  return { codigo, descripcion, cantidad: d.cantidad, precioUnitario: d.precioUnitario, descuentoPct, descuentoValor, ivaPct: d.porcentajeIVA, ivaValor: round2(d.total - d.subtotal), base: d.subtotal, total: d.total };
}

export function totalesDesdeImprimibles(ls: LineaImprimible[]): Totales {
  // Suma los valores YA guardados (sin recalcular desde porcentajes redondeados) para que el impreso cuadre con la BD.
  const t: Totales = { subtotalBruto: 0, descuentos: 0, baseGravable: 0, iva: 0, total: 0, ivaPorTarifa: [] };
  const map = new Map<number, { base: number; iva: number }>();
  for (const l of ls) {
    t.subtotalBruto += l.cantidad * l.precioUnitario; t.descuentos += l.descuentoValor; t.baseGravable += l.base; t.iva += l.ivaValor; t.total += l.total;
    const g = map.get(l.ivaPct) ?? { base: 0, iva: 0 }; g.base += l.base; g.iva += l.ivaValor; map.set(l.ivaPct, g);
  }
  t.subtotalBruto = round2(t.subtotalBruto); t.descuentos = round2(t.descuentos); t.baseGravable = round2(t.baseGravable); t.iva = round2(t.iva); t.total = round2(t.total);
  t.ivaPorTarifa = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([tarifa, v]) => ({ tarifa, base: round2(v.base), iva: round2(v.iva) }));
  return t;
}
