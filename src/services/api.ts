import axios, { AxiosError } from "axios";
import { toast } from "sonner";

export const API_URL: string = (import.meta.env.VITE_API_URL || "http://localhost:5225/api").replace(/\/$/, "");

const api = axios.create({ baseURL: API_URL, headers: { "Content-Type": "application/json" }, timeout: 20000 });

/** Convierte una clave PascalCase o snake_case a camelCase (ej. "ClienteID" -> "clienteID"). */
function toCamelKey(key: string): string {
  if (!key) return key;
  const cleaned = key.replace(/[-_]+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
}

/** Normaliza recursivamente objetos y arreglos de respuestas JSON para asegurar camelCase. */
export function normalizeKeys<T = unknown>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeKeys(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object" && !(value instanceof Date) && !(value instanceof Blob)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const normalizedVal = normalizeKeys(v);
      const camel = toCamelKey(k);
      if (!(camel in out)) {
        out[camel] = normalizedVal;
      }
      if (!(k in out)) {
        out[k] = normalizedVal;
      }
    }
    return out as T;
  }
  return value;
}

/** Extrae un mensaje legible de cualquiera de los formatos de error que devuelve el backend. */
export function errorMessage(err: unknown): string {
  const e = err as AxiosError<any>;
  if (e?.code === "ECONNABORTED") return "El servidor tardó demasiado en responder.";
  if (e?.response) {
    const d = normalizeKeys(e.response.data);
    if (typeof d === "string" && d.trim()) return d;
    if (d?.mensaje) return String(d.mensaje);
    if (d?.message) return String(d.message);
    if (d?.errorBaseDatos) return String(d.errorBaseDatos);
    if (d?.errors && typeof d.errors === "object") {
      const validationErrors = Object.entries(d.errors as Record<string, unknown>)
        .flatMap(([field, value]) => (Array.isArray(value) ? value : [value])
          .filter((message): message is string => typeof message === "string" && message.trim() !== "")
          .map((message) => field ? `${field}: ${message}` : message));
      if (validationErrors.length) return `Datos inválidos: ${validationErrors.join(" ")}`;
    }
    if (d?.title) return String(d.title);
    if (e.response.status === 404) return "Recurso no encontrado (404). Verifica que el backend exponga esta ruta.";
    return `Error ${e.response.status} del servidor.`;
  }
  if (e?.request) return "No hay conexión con el backend. ¿Está en ejecución y VITE_API_URL es correcto?";
  return (err as Error)?.message || "Error inesperado.";
}

api.interceptors.response.use(
  (r) => {
    if (r && r.data !== undefined) {
      r.data = normalizeKeys(r.data);
    }
    return r;
  },
  (error: AxiosError) => {
    // Las pantallas pueden silenciar el toast global pasando { silent: true } en config
    if (!(error.config as any)?.silent) toast.error(errorMessage(error));
    return Promise.reject(error);
  },
);

export default api;

// Tipos alineados 1:1 con los modelos C# de Smartpurchase/Models (System.Text.Json -> camelCase)
export interface Producto { productoID: string; codigoBarras: string; nombreProducto: string; categoriaID: number; marcaID: number; proveedorID: string; impuestoID: string; stockActual: number; costoPonderado: number; precioVenta: number; activo: boolean; fechaCreacion?: string; }
export interface Categoria { categoriaID: number; nombreCategoria: string; }
export interface Marca { marcaID: number; nombreMarca: string; }
export interface ImpuestoDIAN { impuestoID: string; concepto: string; porcentaje: number; activo: boolean; }
export interface MetodoPago { metodoPagoID: string; nombre: string; }
export interface Cliente { clienteID: string; nombreCompleto: string; correo: string; direccion: string; telefono: string; fechaRegistro?: string; }
export interface Proveedor { proveedorID: string; razonSocial: string; correo: string; direccion: string; telefono: string; aplicaRenta25: boolean; aplicaRenta4: boolean; aplicaICA0966: boolean; aplicaIVARetenido15: boolean; fechaRegistro?: string; }
export interface Usuario { usuarioID: string; nombreCompleto: string; email: string; passwordHash?: string; rolID: number; activo: boolean; fechaCreacion?: string; }
export interface Rol { rollID: number; nombreRol: string; descripcion: string; }
export interface UsuarioPermiso { usuarioID: string; moduloID: string; }

export interface LineaVenta { ventaDetalleID?: number; facturaID?: string; productoID: string; cantidad: number; precioUnitario: number; porcentajeIVA: number; subtotal: number; total: number; }
export interface Venta { facturaID: string; clienteID: string; usuarioID: string; metodoPagoID: string; fechaVenta: string; codigoCUFE?: string | null; resolucionDIAN?: string | null; subtotal: number; ivaTotal: number; total: number; estado: string; detalles: LineaVenta[]; }
export interface LineaCotizacion { cotizacionDetalleID?: number; cotizacionID?: string; productoID: string; cantidad: number; precioUnitario: number; porcentajeIVA: number; subtotal: number; total: number; }
export interface Cotizacion { cotizacionID: string; clienteID: string; usuarioID: string; fechaEmision: string; subtotal: number; ivaTotal: number; total: number; detalles: LineaCotizacion[]; }
export interface LineaOC { ocDetalleID?: number; ordenCompraID?: string; productoID: string; cantidadSolicitada: number; costoUnitario: number; totalLinea: number; }
export interface OrdenCompra { ordenCompraID: string; proveedorID: string; usuarioID: string; fechaEmision: string; estado: string; totalOrden: number; detalles: LineaOC[]; }
export interface LineaDevolucion { devolucionDetalleID?: number; devolucionID?: string; productoID: string; cantidad: number; montoDevuelto: number; }
export interface Devolucion { devolucionID: string; facturaID: string; usuarioID: string; fechaDevolucion: string; motivo: string; totalDevuelto: number; detalles: LineaDevolucion[]; }
export interface MovimientoKardex { movimientoID: number; productoID: string; tipoMovimiento: string; cantidad: number; costoUnitario: number; saldoAnterior: number; saldoNuevo: number; motivo: string; referenciaDocumento: string; fechaMovimiento: string; usuarioID: string; }
export interface Egreso { egresoID: number; beneficiarioID: string; usuarioID: string; concepto: string; monto: number; fechaEgreso: string; beneficiarioNombre?: string | null; tipoBeneficiario?: string | null; }
export interface CierreCaja { cierreID: string; cajeroID: string; fechaCierre: string; totalVentasSistema: number; totalEgresos: number; totalFisico: number; diferenciaGeneral: number; efectivoFinal: number; estado: string; }
export interface CajaReconciliacion { reconciliacionID?: number; cierreID: string; metodoPagoID: string; montoSistema: number; montoFisico: number; diferencia: number; estadoLinea: string; }

export interface SesionUsuario { usuarioID: string; nombreCompleto: string; email: string; rolID: number; rolNombre?: string; permisos: string[]; }