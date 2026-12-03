import type { Cliente, Cotizacion, Devolucion, Venta, Producto, MetodoPago, OrdenCompra, Proveedor, ImpuestoDIAN, Usuario } from "../types";
import { desdeLineaGuardada, type LineaImprimible } from "./totals";
import { money, round2 } from "./format";
import type { DocData } from "../components/print/DocumentoComercial";

const prod = (ps: Producto[], id: string) => ps.find((p) => p.productoID === id);
const metodo = (ms: MetodoPago[], id: string) => ms.find((m) => m.metodoPagoID === id)?.nombre ?? id;
const user = (us: Usuario[], id: string) => us.find((u) => u.usuarioID === id)?.nombreCompleto ?? id;
const valorFecha = (v: any, ...claves: string[]) =>
  claves.map((clave) => v?.[clave]).find((valor) => typeof valor === "string" && valor.trim()) ?? "";
export const fechaDesdeFacturaID = (id: string): string => {
  const fecha = id.match(/^FAC-(\d{4})(\d{2})(\d{2})-\d+$/i);
  if (!fecha) return "";
  const [, anio, mes, dia] = fecha;
  const date = new Date(Number(anio), Number(mes) - 1, Number(dia));
  return date.getFullYear() === Number(anio) &&
    date.getMonth() === Number(mes) - 1 &&
    date.getDate() === Number(dia)
    ? `${anio}-${mes}-${dia}`
    : "";
};
const objeto = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? v as Record<string, unknown> : {};
const valor = (v: unknown, ...claves: string[]): unknown => {
  const o = objeto(v);
  return claves.map((clave) => o[clave]).find((x) => x !== undefined && x !== null && x !== "");
};
const numero = (v: unknown, ...claves: string[]): number | undefined => {
  const x = valor(v, ...claves);
  if (typeof x === "number") return Number.isFinite(x) ? x : undefined;
  if (typeof x === "string" && x.trim()) {
    const n = Number(x.trim());
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
};

const repartir = (total: number, pesos: number[]): number[] => {
  const positivos = pesos.map((peso) => Math.max(0, peso));
  const sumaPesos = positivos.reduce((suma, peso) => suma + peso, 0);
  const distribucion = sumaPesos > 0
    ? positivos.map((peso) => round2(total * peso / sumaPesos))
    : positivos.map(() => round2(total / positivos.length));
  if (distribucion.length > 0) {
    const asignado = distribucion.slice(0, -1).reduce((suma, valor) => suma + valor, 0);
    distribucion[distribucion.length - 1] = round2(total - asignado);
  }
  return distribucion;
};

function lineaVentaADoc(
  d: unknown,
  productos: Producto[],
  valoresGuardados?: { base: number; iva: number; total: number }
): LineaImprimible {
  const item = objeto(d);
  const productoAnidado = valor(item, "producto", "product", "productoInfo");
  const productoDatos = objeto(productoAnidado);
  const productoID = String(
    valor(item, "productoID", "productoId", "idProducto", "id_producto", "productId", "productoCodigo", "sku") ??
    valor(productoDatos, "productoID", "productoId", "idProducto", "id_producto", "productId", "sku") ??
    ""
  );
  const p = productos.find((x) => productoID && String(x.productoID) === productoID);
  const cantidad = numero(item, "cantidad", "quantity", "qty") ?? 0;
  const precioUnitario = numero(item, "precioUnitario", "precio", "valorUnitario", "valorUnitarioVenta", "precioVenta", "precioVentaUnitario") ??
    numero(productoDatos, "precioUnitario", "precio", "valorUnitario", "precioVenta") ??
    p?.precioVenta ?? 0;
  const descuentoPct = numero(item, "descuentoPct", "porcentajeDescuento", "descuentoPorcentaje") ?? 0;
  const descuentoValor = numero(item, "descuentoValor", "valorDescuento", "montoDescuento") ??
    round2(cantidad * precioUnitario * descuentoPct / 100);
  const baseGuardada = numero(item, "subtotal", "subTotal", "subtotalVenta", "valorSubtotal", "base", "baseGravable", "valorBase");
  const porcentajeGuardado = numero(item, "porcentajeIVA", "porcentajeIva", "ivaPct", "tarifaIVA", "tasaIVA", "impuestoPorcentaje") ??
    (() => {
      const iva = numero(item, "iva");
      return iva !== undefined && iva >= 0 && iva <= 100 ? iva : undefined;
    })();
  const base = valoresGuardados?.base ?? baseGuardada ?? round2(cantidad * precioUnitario - descuentoValor);
  const totalGuardado = numero(item, "total", "totalLinea", "totalVenta", "valorTotal", "valorTotalVenta", "totalPagar");
  const ivaValor = valoresGuardados?.iva ?? numero(item, "ivaValor", "valorIVA", "valorIva", "montoIVA", "totalIVA", "impuesto") ??
    (totalGuardado !== undefined
      ? round2(totalGuardado - base)
      : round2(base * (porcentajeGuardado ?? 0) / 100));
  const total = valoresGuardados?.total ?? totalGuardado ?? round2(base + ivaValor);
  const porcentajeIVA = porcentajeGuardado ?? (base > 0 ? round2(ivaValor / base * 100) : 0);
  const codigo = String(
    valor(item, "codigoBarras", "codigo", "codigoProducto", "productoCodigo", "sku") ??
    valor(productoDatos, "codigoBarras", "codigo", "codigoProducto", "sku") ??
    p?.codigoBarras ?? productoID
  );
  const descripcion = String(
    valor(item, "nombreProducto", "descripcion", "productoNombre", "nombre") ??
    valor(productoDatos, "nombreProducto", "descripcion", "nombre") ??
    (typeof productoAnidado === "string" ? productoAnidado : undefined) ??
    p?.nombreProducto ?? productoID
  );

  return {
    codigo,
    descripcion,
    cantidad,
    precioUnitario,
    descuentoPct: (valoresGuardados !== undefined || baseGuardada !== undefined) && cantidad * precioUnitario > 0
      ? round2(Math.max(0, (cantidad * precioUnitario - base) / (cantidad * precioUnitario) * 100))
      : descuentoPct,
    descuentoValor: valoresGuardados !== undefined || baseGuardada !== undefined
      ? Math.max(0, round2(cantidad * precioUnitario - base))
      : descuentoValor,
    ivaPct: porcentajeIVA,
    ivaValor,
    base,
    total,
  };
}

export function ventaADoc(v: Venta, o: { clientes: Cliente[]; productos: Producto[]; metodos: MetodoPago[]; usuarios: Usuario[] }): DocData {
  const c = o.clientes.find((x) => x.clienteID === v.clienteID);
  const pagos = Array.isArray(v.pagos) ? v.pagos : [];
  const detallePagos = pagos
    .map((pago) => `${metodo(o.metodos, pago.metodoPagoID)}: ${money(pago.monto)}`)
    .join(" · ");
  const detalles = Array.isArray(v.detalles) ? v.detalles : [];
  const detalleSinTotales = detalles.length > 0 && detalles.every((d) =>
    (numero(d, "subtotal", "subTotal", "subtotalVenta", "valorSubtotal", "base", "baseGravable", "valorBase") ?? 0) === 0 &&
    (numero(d, "total", "totalLinea", "totalVenta", "valorTotal", "valorTotalVenta", "totalPagar") ?? 0) === 0
  );
  const baseFactura = numero(v, "subtotal", "baseGravable") ?? 0;
  const ivaFactura = numero(v, "ivaTotal", "iva") ?? 0;
  const brutoLineas = detalles.map((d) => {
    const item = objeto(d);
    const productoID = String(valor(item, "productoID", "productoId", "idProducto", "id_producto", "productId") ?? "");
    const productoAnidado = objeto(valor(item, "producto", "product", "productoInfo"));
    const idAnidado = String(valor(productoAnidado, "productoID", "productoId", "idProducto", "id_producto", "productId") ?? "");
    const producto = o.productos.find((p) => p.productoID === (productoID || idAnidado));
    const cantidad = numero(d, "cantidad", "quantity", "qty") ?? 0;
    const precio = numero(d, "precioUnitario", "precio", "valorUnitario", "valorUnitarioVenta", "precioVenta", "precioVentaUnitario") ??
      numero(productoAnidado, "precioUnitario", "precio", "valorUnitario", "precioVenta") ??
      producto?.precioVenta ?? 0;
    return Math.max(0, cantidad * precio);
  });
  const basesRepartidas = detalleSinTotales && (baseFactura > 0 || ivaFactura > 0)
    ? repartir(baseFactura, brutoLineas)
    : [];
  const impuestosRepartidos = detalleSinTotales && ivaFactura > 0
    ? repartir(ivaFactura, basesRepartidas.map((base, i) => {
      const tasa = numero(detalles[i], "porcentajeIVA", "porcentajeIva", "ivaPct", "tarifaIVA", "tasaIVA", "impuestoPorcentaje", "iva") ?? 0;
      return base * tasa;
    }))
    : [];
  return {
    titulo: "Factura / Comprobante de venta", numero: v.facturaID, fecha: valorFecha(v, "fechaVenta", "FechaVenta", "fechaFactura", "FechaFactura", "fecha", "Fecha", "fechaRegistro", "createdAt") || fechaDesdeFacturaID(v.facturaID), estado: v.estado,
    tercero: { rol: "Cliente", nombre: c?.nombreCompleto ?? v.clienteID, id: v.clienteID, direccion: c?.direccion, telefono: c?.telefono, correo: c?.correo },
    lineas: detalles.map((d, i) => {
      if (detalleSinTotales && (baseFactura > 0 || ivaFactura > 0)) {
        const base = basesRepartidas[i];
        const iva = impuestosRepartidos[i] ?? 0;
        return lineaVentaADoc(d, o.productos, { base, iva, total: round2(base + iva) });
      }
      return lineaVentaADoc(d, o.productos);
    }),
    metodoPago: detallePagos || metodo(o.metodos, v.metodoPagoID), usuario: user(o.usuarios, v.usuarioID), cufe: v.codigoCUFE, resolucion: v.resolucionDIAN,
  };
}

export function cotizacionADoc(q: Cotizacion, o: { clientes: Cliente[]; productos: Producto[]; usuarios: Usuario[] }): DocData {
  const c = o.clientes.find((x) => x.clienteID === q.clienteID);
  return {
    titulo: "Cotización", numero: q.cotizacionID, fecha: valorFecha(q, "fechaEmision", "FechaEmision", "fecha", "Fecha"),
    tercero: { rol: "Cliente", nombre: c?.nombreCompleto ?? q.clienteID, id: q.clienteID, direccion: c?.direccion, telefono: c?.telefono, correo: c?.correo },
    lineas: q.detalles.map((d) => desdeLineaGuardada(d, prod(o.productos, d.productoID)?.codigoBarras || d.productoID, prod(o.productos, d.productoID)?.nombreProducto ?? d.productoID)),
    usuario: user(o.usuarios, q.usuarioID), nota: "Cotización sujeta a disponibilidad de inventario y variación de precios. Válida por 15 días.",
  };
}

/** OC: el backend guarda costoUnitario y totalLinea. Se asume totalLinea = (cant*costo - descuento) + IVA.
 *  base = totalLinea/(1+IVA) ; descuento = cant*costo - base. La tarifa IVA sale del impuesto ACTUAL del producto. */
export function ordenADoc(oc: OrdenCompra, o: { proveedores: Proveedor[]; productos: Producto[]; impuestos: ImpuestoDIAN[]; usuarios: Usuario[] }): DocData {
  const p = o.proveedores.find((x) => x.proveedorID === oc.proveedorID);
  const lineas: LineaImprimible[] = oc.detalles.map((d) => {
    const pr = prod(o.productos, d.productoID);
    const pct = o.impuestos.find((i) => i.impuestoID === pr?.impuestoID)?.porcentaje ?? 0;
    const base = round2(d.totalLinea / (1 + pct / 100));
    return desdeLineaGuardada({ cantidad: d.cantidadSolicitada, precioUnitario: d.costoUnitario, porcentajeIVA: pct, subtotal: base, total: d.totalLinea }, pr?.codigoBarras || d.productoID, pr?.nombreProducto ?? d.productoID);
  });
  return {
    titulo: "Orden de compra", numero: oc.ordenCompraID, fecha: valorFecha(oc, "fechaEmision", "FechaEmision", "fecha", "Fecha"), estado: oc.estado,
    tercero: { rol: "Proveedor", nombre: p?.razonSocial ?? oc.proveedorID, id: oc.proveedorID, direccion: p?.direccion, telefono: p?.telefono, correo: p?.correo },
    lineas, usuario: user(o.usuarios, oc.usuarioID), firmas: ["Elaboró", "Autorizó", "Proveedor (recibido)"],
  };
}

export function devolucionADoc(dv: Devolucion, venta: Venta | null, o: { clientes: Cliente[]; productos: Producto[]; metodos: MetodoPago[]; usuarios: Usuario[] }): DocData {
  const c = o.clientes.find((x) => x.clienteID === venta?.clienteID);
  const lineas: LineaImprimible[] = dv.detalles.map((d) => {
    const orig = venta?.detalles.find((x) => x.productoID === d.productoID);
    const pr = prod(o.productos, d.productoID);
    const cod = pr?.codigoBarras || d.productoID, desc = pr?.nombreProducto ?? d.productoID;
    if (orig && orig.cantidad > 0) { // proporción de la línea original devuelta (conserva descuento e IVA reales)
      const f = d.cantidad / orig.cantidad;
      return desdeLineaGuardada({ cantidad: d.cantidad, precioUnitario: orig.precioUnitario, porcentajeIVA: orig.porcentajeIVA, subtotal: round2(orig.subtotal * f), total: round2(orig.total * f) }, cod, desc);
    }
    return desdeLineaGuardada({ cantidad: d.cantidad, precioUnitario: d.cantidad ? d.montoDevuelto / d.cantidad : 0, porcentajeIVA: 0, subtotal: d.montoDevuelto, total: d.montoDevuelto }, cod, desc);
  });
  return {
    titulo: "Devolución / Nota crédito", numero: dv.devolucionID, fecha: valorFecha(dv, "fechaDevolucion", "FechaDevolucion", "fecha", "Fecha"),
    tercero: { rol: "Cliente", nombre: c?.nombreCompleto ?? venta?.clienteID ?? "—", id: venta?.clienteID ?? "—", direccion: c?.direccion, telefono: c?.telefono, correo: c?.correo },
    lineas, referencia: { etiqueta: "Factura origen", valor: dv.facturaID }, motivo: dv.motivo, metodoPago: venta ? metodo(o.metodos, venta.metodoPagoID) : undefined, usuario: user(o.usuarios, dv.usuarioID),
    firmas: ["Cliente", "Autorizó"],
  };
}
