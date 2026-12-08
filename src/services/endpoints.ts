import api from "./api";
import type * as T from "../types";

const d = <R,>(p: Promise<{ data: R }>) => p.then((r) => r.data);
const silent = { silent: true } as any;

function readAlias(record: Record<string, unknown>, ...aliases: string[]): unknown {
  const normalize = (value: string) => value.replace(/[^a-z0-9]/gi, "").toLowerCase();
  for (const alias of aliases) {
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (normalize(key) === normalize(alias) && value !== null && value !== undefined && String(value).trim() !== "") {
        return value;
      }
    }
  }
  return undefined;
}

function readText(record: Record<string, unknown>, ...aliases: string[]): string {
  const value = readAlias(record, ...aliases);
  return value === undefined ? "" : String(value);
}

function readBoolean(record: Record<string, unknown>, ...aliases: string[]): boolean {
  const value = readAlias(record, ...aliases);
  return value === true || value === 1 || (typeof value === "string" && ["true", "1", "si", "sí"].includes(value.trim().toLowerCase()));
}

function readNumber(record: Record<string, unknown>, ...aliases: string[]): number {
  const value = readAlias(record, ...aliases);
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeRol(value: unknown): T.Rol {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    rolID: readNumber(record, "rolID", "rollID", "roleID"),
    nombreRol: readText(record, "nombreRol", "nombre", "name"),
    descripcion: readText(record, "descripcion", "description"),
  };
}

function normalizeProducto(value: unknown): T.Producto {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const categoriaRaw = readAlias(record, "categoria", "category");
  const marcaRaw = readAlias(record, "marca", "brand");
  const categoriaRecord = categoriaRaw && typeof categoriaRaw === "object" ? categoriaRaw as Record<string, unknown> : {};
  const marcaRecord = marcaRaw && typeof marcaRaw === "object" ? marcaRaw as Record<string, unknown> : {};
  const stockActual = readNumber(record, "stockActual", "existencia", "stock", "cantidadStock");
  const costoGuardado = readAlias(record, "costoPonderado", "costoPromedioPonderado", "costoUnitarioPromedio", "costoPromedio", "costoUnitario", "precioCosto", "costoCompra", "precioCompra", "costo");
  const valorInventarioGuardado = readAlias(record, "valorInventario", "valorTotalInventario", "valorTotalStock");
  const valorInventario = readNumber(record, "valorInventario", "valorTotalInventario", "valorTotalStock");
  const costoPonderado = Number(costoGuardado);
  const costoNormalizado = Number.isFinite(costoPonderado) && (costoPonderado !== 0 || !valorInventarioGuardado || valorInventario === 0 || stockActual <= 0)
    ? costoPonderado
    : stockActual > 0 ? valorInventario / stockActual : 0;
  return {
    productoID: readText(record, "productoID", "productoId", "idProducto", "sku"),
    codigoBarras: readText(record, "codigoBarras", "codigoBarra", "barcode"),
    nombreProducto: readText(record, "nombreProducto", "nombre", "descripcion"),
    categoriaID: readNumber(record, "categoriaID", "categoriaId", "idCategoria", "categoryId", "categoria") || readNumber(categoriaRecord, "categoriaID", "categoriaId", "idCategoria", "id"),
    marcaID: readNumber(record, "marcaID", "marcaId", "idMarca", "brandId", "marca") || readNumber(marcaRecord, "marcaID", "marcaId", "idMarca", "id"),
    proveedorID: readText(record, "proveedorID", "proveedorId", "idProveedor"),
    impuestoID: readText(record, "impuestoID", "impuestoId", "idImpuesto"),
    stockActual,
    costoPonderado: costoNormalizado,
    precioVenta: readNumber(record, "precioVenta", "precio", "precioUnitario"),
    activo: readAlias(record, "activo", "estado") === undefined || readBoolean(record, "activo", "estado"),
    fechaCreacion: readText(record, "fechaCreacion", "fechaRegistro") || undefined,
    nombreCategoria: readText(record, "nombreCategoria", "categoriaNombre") || (typeof categoriaRaw === "string" ? categoriaRaw : readText(categoriaRecord, "nombreCategoria", "nombre", "descripcion")) || undefined,
    nombreMarca: readText(record, "nombreMarca", "marcaNombre") || (typeof marcaRaw === "string" ? marcaRaw : readText(marcaRecord, "nombreMarca", "nombre", "descripcion")) || undefined,
  };
}

function normalizeCategoria(value: unknown): T.Categoria {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    categoriaID: readNumber(record, "categoriaID", "categoriaId", "idCategoria", "id"),
    nombreCategoria: readText(record, "nombreCategoria", "categoriaNombre", "nombre", "descripcion"),
  };
}

function normalizeMarca(value: unknown): T.Marca {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    marcaID: readNumber(record, "marcaID", "marcaId", "idMarca", "id"),
    nombreMarca: readText(record, "nombreMarca", "marcaNombre", "nombre", "descripcion"),
  };
}

function normalizeProveedor(value: unknown): T.Proveedor {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    proveedorID: readText(record, "proveedorID", "proveedorNit", "nitProveedor", "idProveedor", "nit", "id"),
    razonSocial: readText(record, "razonSocial", "nombreComercial", "nombreComercialProveedor", "proveedorNombre", "nombreProveedor", "nombre"),
    correo: readText(record, "correo", "email"),
    direccion: readText(record, "direccion"),
    telefono: readText(record, "telefono"),
    ciudad: readText(record, "ciudad", "municipio"),
    responsableIVA: readBoolean(record, "responsableIVA"),
    exentoIVA: readBoolean(record, "exentoIVA"),
    aplicaRenta25: readBoolean(record, "aplicaRenta25"),
    aplicaRenta4: readBoolean(record, "aplicaRenta4"),
    aplicaICA0966: readBoolean(record, "aplicaICA0966"),
    aplicaIVARetenido15: readBoolean(record, "aplicaIVARetenido15"),
    fechaRegistro: readText(record, "fechaRegistro") || undefined,
  };
}

export const productosApi = {
  list: async () => (await d<unknown[]>(api.get("/Productos"))).map(normalizeProducto),
  get: async (id: string) => normalizeProducto(await d<unknown>(api.get(`/Productos/${encodeURIComponent(id)}`, silent))),
  create: (p: Partial<T.Producto>) => d(api.post("/Productos", p)),
  update: (id: string, p: Partial<T.Producto>) => d(api.put(`/Productos/${encodeURIComponent(id)}`, p)),
  remove: (id: string) => d(api.delete(`/Productos/${encodeURIComponent(id)}`)),
};
export const categoriasApi = {
  list: async () => (await d<unknown[]>(api.get("/Categorias"))).map(normalizeCategoria),
  create: (c: Partial<T.Categoria>) => d(api.post("/Categorias", c)),
  update: (id: number, c: Partial<T.Categoria>) => d(api.put(`/Categorias/${id}`, c)),
  remove: (id: number) => d(api.delete(`/Categorias/${id}`)),
};
export const marcasApi = {
  list: async () => (await d<unknown[]>(api.get("/Marcas"))).map(normalizeMarca),
  create: (m: Partial<T.Marca>) => d(api.post("/Marcas", m)),
  update: (id: number, m: Partial<T.Marca>) => d(api.put(`/Marcas/${id}`, m)),
  remove: (id: number) => d(api.delete(`/Marcas/${id}`)),
};
export const impuestosApi = {
  list: () => d<T.ImpuestoDIAN[]>(api.get("/ImpuestosDIAN")),
  create: (i: Partial<T.ImpuestoDIAN>) => d(api.post("/ImpuestosDIAN", i)),
  update: (id: string, i: Partial<T.ImpuestoDIAN>) => d(api.put(`/ImpuestosDIAN/${encodeURIComponent(id)}`, i)),
  remove: (id: string) => d(api.delete(`/ImpuestosDIAN/${encodeURIComponent(id)}`)),
};
export const metodosPagoApi = {
  list: () => d<T.MetodoPago[]>(api.get("/MetodosPago")),
  create: (m: Partial<T.MetodoPago>) => d(api.post("/MetodosPago", m)),
  update: (id: string, m: Partial<T.MetodoPago>) => d(api.put(`/MetodosPago/${encodeURIComponent(id)}`, m)),
  remove: (id: string) => d(api.delete(`/MetodosPago/${encodeURIComponent(id)}`)),
};
export const clientesApi = {
  list: () => d<T.Cliente[]>(api.get("/Clientes")),
  create: (c: Partial<T.Cliente>) => d(api.post("/Clientes", c)),
  update: (id: string, c: Partial<T.Cliente>) => d(api.put(`/Clientes/${encodeURIComponent(id)}`, c)),
  remove: (id: string) => d(api.delete(`/Clientes/${encodeURIComponent(id)}`)),
};
export const proveedoresApi = {
  list: async () => (await d<unknown[]>(api.get("/Proveedores"))).map(normalizeProveedor),
  create: (p: Partial<T.Proveedor>) => d(api.post("/Proveedores", p)),
  update: (id: string, p: Partial<T.Proveedor>) => d(api.put(`/Proveedores/${encodeURIComponent(id)}`, p)),
  remove: (id: string) => d(api.delete(`/Proveedores/${encodeURIComponent(id)}`)),
};
export const cotizacionesApi = {
  list: () => d<T.Cotizacion[]>(api.get("/Cotizaciones")),
  get: (id: string) => d<T.Cotizacion>(api.get(`/Cotizaciones/${encodeURIComponent(id)}`)),
  create: (c: T.Cotizacion) => d(api.post("/Cotizaciones", c)),
  update: (id: string, c: T.Cotizacion) => d(api.put(`/Cotizaciones/${encodeURIComponent(id)}`, c)),
  remove: (id: string) => d(api.delete(`/Cotizaciones/${encodeURIComponent(id)}`)),
};
export const ventasApi = {
  list: () => d<T.Venta[]>(api.get("/Ventas")),
  get: (id: string) => d<T.Venta>(api.get(`/Ventas/${encodeURIComponent(id)}`)),
  create: (v: T.Venta) => {
    const productos = v.detalles.map((l) => ({
      id_producto: l.productoID,
      productoID: l.productoID,
      cantidad: l.cantidad,
      precio: l.precioUnitario,
      precioUnitario: l.precioUnitario,
      iva: l.porcentajeIVA,
      porcentajeIVA: l.porcentajeIVA,
      subtotal: l.subtotal,
      total: l.total,
    }));
    return d(api.post("/Ventas", {
      ...v,
      id_factura: v.facturaID,
      id_cliente: v.clienteID,
      fecha: v.fechaVenta,
      iva: v.ivaTotal,
      productos,
    }));
  },
};
export const devolucionesApi = {
  list: () => d<T.Devolucion[]>(api.get("/Devoluciones")),
  get: (id: string) => d<T.Devolucion>(api.get(`/Devoluciones/${encodeURIComponent(id)}`)),
  create: (x: T.Devolucion) => d(api.post("/Devoluciones", x)),
};
export const facturasCompraApi = {
  list: () => d<T.FacturaCompra[]>(api.get("/FacturasCompra")),
  get: (id: string) => d<T.FacturaCompra>(api.get(`/FacturasCompra/${encodeURIComponent(id)}`)),
  create: (x: T.FacturaCompra) => d(api.post("/FacturasCompra", x)),
};
export const devolucionesCompraApi = {
  list: () => d<T.DevolucionCompra[]>(api.get("/DevolucionesCompra")),
  get: (id: string) => d<T.DevolucionCompra>(api.get(`/DevolucionesCompra/${encodeURIComponent(id)}`)),
  create: (x: T.DevolucionCompra) => d<T.DevolucionCompra>(api.post("/DevolucionesCompra", x)),
};
export const ordenesApi = {
  /** Requiere el GET de lista que se agregó en OrdenesCompraController (ver informe). */
  list: () => d<T.OrdenCompra[]>(api.get("/OrdenesCompra")),
  get: (id: string) => d<T.OrdenCompra>(api.get(`/OrdenesCompra/${encodeURIComponent(id)}`)),
  create: (o: T.OrdenCompra) => d(api.post("/OrdenesCompra", o)),
  update: (id: string, o: Partial<T.OrdenCompra>) => d(api.put(`/OrdenesCompra/${encodeURIComponent(id)}`, o)),
  remove: (id: string) => d(api.delete(`/OrdenesCompra/${encodeURIComponent(id)}`)),
};
export const kardexApi = {
  byProducto: (id: string) => d<T.MovimientoKardex[]>(api.get(`/Kardex/producto/${encodeURIComponent(id)}`, silent)),
  create: (m: Partial<T.MovimientoKardex>) => d(api.post("/Kardex", m)),
};
export const egresosApi = {
  list: () => d<T.Egreso[]>(api.get("/Egresos")),
  create: (e: Partial<T.Egreso>) => d(api.post("/Egresos", e, silent)),
  remove: (id: number) => d(api.delete(`/Egresos/${id}`)),
};
export const beneficiariosApi = {
  list: () => d<T.Beneficiario[]>(api.get("/Beneficiarios")),
};
export const cierresApi = {
  list: () => d<T.CierreCaja[]>(api.get("/CierreCaja")),
  get: (id: string) => d<T.CierreCaja>(api.get(`/CierreCaja/${encodeURIComponent(id)}`)),
  create: (c: Partial<T.CierreCaja>) => d(api.post("/CierreCaja", c, silent)),
};
export const reconciliacionApi = {
  byCierre: (id: string) => d<T.CajaReconciliacion[]>(api.get(`/CajaReconciliacion/${encodeURIComponent(id)}`, silent)),
  create: (r: Partial<T.CajaReconciliacion>) => d(api.post("/CajaReconciliacion", r)),
};
export const usuariosApi = {
  list: () => d<T.Usuario[]>(api.get("/Usuarios")),
  update: (id: string, u: Partial<T.Usuario>) => d(api.put(`/Usuarios/${encodeURIComponent(id)}`, u)),
  remove: (id: string) => d(api.delete(`/Usuarios/${encodeURIComponent(id)}`)),
};
export const rolesApi = {
  list: async () => (await d<unknown[]>(api.get("/Roles"))).map(normalizeRol),
  create: (r: Partial<T.Rol>) => d(api.post("/Roles", r)),
  update: (id: number, r: Partial<T.Rol>) => d(api.put(`/Roles/${id}`, r)),
  remove: (id: number) => d(api.delete(`/Roles/${id}`)),
};
export const permisosApi = {
  byUsuario: (id: string) => d<T.UsuarioPermiso[]>(api.get(`/UsuarioPermisos/${encodeURIComponent(id)}`)),
  add: (p: T.UsuarioPermiso) => d(api.post("/UsuarioPermisos", p)),
  remove: (u: string, m: string) => d(api.delete(`/UsuarioPermisos/${encodeURIComponent(u)}/${encodeURIComponent(m)}`)),
};
/** Endpoints nuevos en AuthController.cs (único archivo nuevo del backend). */
export const authApi = {
  login: (email: string, password: string) => d<T.SesionUsuario>(api.post("/auth/login", { email, password }, silent)),
  register: (b: { nombreCompleto: string; email: string; password: string; rolID: number }) => d(api.post("/auth/register", b)),
  setPassword: (usuarioID: string, password: string) => d(api.post("/auth/password", { usuarioID, password })),
};
