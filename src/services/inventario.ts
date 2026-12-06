import { kardexApi, productosApi } from "./endpoints";
import type { MovimientoKardex, Producto } from "../types";

export const FRONTEND_WRITES_KARDEX = String(import.meta.env.VITE_FRONTEND_WRITES_KARDEX).toLowerCase() === "true";

/** Registra movimientos en Kardex SOLO si VITE_FRONTEND_WRITES_KARDEX=true (los SP del backend no están versionados,
 *  así que no se puede asumir quién mueve el stock). Devuelve cuántos movimientos escribió. */
export async function registrarMovimientos(
  items: { producto: Producto; cantidad: number; costo?: number }[],
  ctx: { motivo: string; referencia: string; usuarioID: string; tipo?: "Salida" | "Entrada" },
) {
  if (!FRONTEND_WRITES_KARDEX) return 0;
  const tipo = ctx.tipo ?? "Salida";
  let n = 0;
  for (const it of items) {
    const anterior = it.producto.stockActual;
    const nuevo = tipo === "Salida" ? anterior - it.cantidad : anterior + it.cantidad;
    await kardexApi.create({
      productoID: it.producto.productoID, tipoMovimiento: tipo, cantidad: it.cantidad,
      costoUnitario: it.costo ?? it.producto.costoPonderado, saldoAnterior: anterior, saldoNuevo: nuevo,
      motivo: ctx.motivo, referenciaDocumento: ctx.referencia, usuarioID: ctx.usuarioID,
    });
    n++;
  }
  return n;
}

/** Kardex global = movimientos de cada producto (el backend sólo expone /Kardex/producto/{id}). */
export async function cargarKardexGlobal(productos: Producto[]): Promise<MovimientoKardex[]> {
  const res = await Promise.allSettled(productos.map((p) => kardexApi.byProducto(p.productoID)));
  return res.flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .sort((a, b) => +new Date(b.fechaMovimiento) - +new Date(a.fechaMovimiento));
}

/** La lista de productos omite costo, categoría y marca; el detalle individual sí contiene esos campos. */
export async function cargarProductosInventario(): Promise<Producto[]> {
  const productos = await productosApi.list();
  return Promise.all(productos.map(async (producto) => ({
    ...producto,
    ...await productosApi.get(producto.productoID),
  })));
}

export const recargarProductos = () => productosApi.list();
