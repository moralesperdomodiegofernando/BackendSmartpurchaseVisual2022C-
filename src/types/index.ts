// Tipos alineados 1:1 con los modelos C# de Smartpurchase/Models (System.Text.Json -> camelCase)
export interface Producto { productoID: string; codigoBarras: string; nombreProducto: string; categoriaID: number; marcaID: number; proveedorID: string; impuestoID: string; stockActual: number; costoPonderado: number; precioVenta: number; activo: boolean; fechaCreacion?: string; nombreCategoria?: string; nombreMarca?: string; }
export interface Categoria { categoriaID: number; nombreCategoria: string; }
export interface Marca { marcaID: number; nombreMarca: string; }
export interface ImpuestoDIAN { impuestoID: string; concepto: string; porcentaje: number; activo: boolean; }
export interface MetodoPago { metodoPagoID: string; nombre: string; }
export interface Cliente { clienteID: string; tipoDocumento: string; tipoPersona: string; nombreCompleto: string; correo: string; direccion: string; telefono: string; ciudad: string; fechaRegistro?: string; }
export interface Proveedor { proveedorID: string; razonSocial: string; correo: string; direccion: string; telefono: string; ciudad: string; responsableIVA: boolean; exentoIVA: boolean; aplicaRenta25: boolean; aplicaRenta4: boolean; aplicaICA0966: boolean; aplicaIVARetenido15: boolean; fechaRegistro?: string; }
export interface Usuario { usuarioID: string; nombreCompleto: string; email: string; passwordHash?: string; rolID: number; activo: boolean; fechaCreacion?: string; }
export interface Rol { rollID: number; nombreRol: string; descripcion: string; }
export interface UsuarioPermiso { usuarioID: string; moduloID: string; }

export interface LineaVenta { ventaDetalleID?: number; facturaID?: string; productoID: string; descripcion?: string; cantidad: number; precioUnitario: number; porcentajeIVA: number; subtotal: number; total: number; }
export interface PagoVenta { metodoPagoID: string; monto: number; }
export interface Venta { facturaID: string; clienteID: string; usuarioID: string; metodoPagoID: string; fechaVenta: string; nombreCliente?: string; nitCliente?: string; codigoCUFE?: string | null; resolucionDIAN?: string | null; subtotal: number; ivaTotal: number; total: number; estado: string; detalles: LineaVenta[]; pagos?: PagoVenta[]; }
export interface LineaCotizacion { cotizacionDetalleID?: number; cotizacionID?: string; productoID: string; cantidad: number; precioUnitario: number; porcentajeIVA: number; subtotal: number; total: number; }
export interface Cotizacion { cotizacionID: string; clienteID: string; usuarioID: string; fechaEmision: string; subtotal: number; ivaTotal: number; total: number; detalles: LineaCotizacion[]; }
export interface LineaOC { ocDetalleID?: number; ordenCompraID?: string; productoID: string; cantidadSolicitada: number; costoUnitario: number; porcentajeIVA?: number; descuentoPct?: number; subtotal?: number; totalLinea: number; }
export interface RetencionesCompraDocumento {
  aplicaReteFuente: boolean;
  porcentajeReteFuente: number;
  valorReteFuente: number;
  aplicaReteICA: boolean;
  porMilReteICA: number;
  valorReteICA: number;
  netoPagar: number;
}
export interface OrdenCompra { ordenCompraID: string; proveedorID: string; usuarioID: string; fechaEmision: string; estado: string; totalOrden: number; detalles: LineaOC[]; retenciones?: RetencionesCompraDocumento | null; }
export interface LineaDevolucion { devolucionDetalleID?: number; devolucionID?: string; productoID: string; cantidad: number; montoDevuelto: number; }
export interface Devolucion { devolucionID: string; facturaID: string; usuarioID: string; fechaDevolucion: string; motivo: string; totalDevuelto: number; detalles: LineaDevolucion[]; }
export interface LineaFacturaCompra { facturaCompraDetalleID?: number; facturaCompraID?: string; productoID: string; descripcion?: string; cantidad: number; costoUnitario: number; porcentajeIVA: number; subtotal: number; total: number; }
export interface FacturaCompra { facturaCompraID: string; numeroFacturaProveedor: string; proveedorID: string; proveedorNombre?: string; proveedorNit?: string; usuarioID: string; fechaFactura: string; subtotal: number; ivaTotal: number; total: number; observaciones: string; detalles: LineaFacturaCompra[]; retenciones?: RetencionesCompraDocumento | null; }
export interface LineaDevolucionCompra { devolucionCompraDetalleID?: number; devolucionCompraID?: string; productoID: string; cantidad: number; montoDevuelto: number; }
export interface DevolucionCompra { devolucionCompraID: string; facturaCompraID: string; usuarioID: string; fechaDevolucion: string; motivo: string; totalDevuelto: number; detalles: LineaDevolucionCompra[]; }
export interface MovimientoKardex { movimientoID: number; productoID: string; tipoMovimiento: string; cantidad: number; costoUnitario: number; saldoAnterior: number; saldoNuevo: number; motivo: string; referenciaDocumento: string; fechaMovimiento: string; usuarioID: string; }
export interface Egreso { egresoID: number; beneficiarioID: string; usuarioID: string; concepto: string; monto: number; fechaEgreso: string; beneficiarioNombre?: string | null; tipoBeneficiario?: string | null; }
export interface Beneficiario { beneficiarioID: string; tipoBeneficiario: string; nombreCompleto: string; telefono: string; direccion: string; }
export interface CierreCaja { cierreID: string; cajeroID: string; fechaCierre: string; totalVentasSistema: number; totalEgresos: number; totalFisico: number; diferenciaGeneral: number; efectivoFinal: number; estado: string; detalles?: CajaReconciliacion[]; }
export interface CajaReconciliacion { reconciliacionID?: number; cierreID: string; metodoPagoID: string; montoSistema: number; montoFisico: number; diferencia: number; estadoLinea: string; }

export interface SesionUsuario { usuarioID: string; nombreCompleto: string; email: string; rolID: number; rolNombre?: string; permisos: string[]; }
