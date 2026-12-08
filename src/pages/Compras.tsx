import { useMemo, useState } from "react";
import { FilePlus2, PackageCheck, Plus, Printer, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { facturasCompraApi, ordenesApi, productosApi, usuariosApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { FRONTEND_WRITES_KARDEX, registrarMovimientos } from "../services/inventario";
import { useCatalogs } from "../components/common/useCatalogs";
import { DataTable, type Column } from "../components/common/DataTable";
import { CrearProveedorRapido } from "../components/common/TerceroQuickCreate";
import { Badge, Field, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { impuestoIDDeProducto, LineItemsEditor, tasaDeImpuesto, TotalesBox } from "../components/common/LineItemsEditor";
import { PrintModal } from "../components/print/PrintModal";
import { DocumentoComercial, type DocData } from "../components/print/DocumentoComercial";
import {
  calcLinea,
  calcRetencionesCompra,
  calcTotales,
  RETEICA_COMPRA_POR_MIL,
  RETEFUENTE_COMPRA_PORCENTAJE,
  type LineaCalc,
  type RetencionesCompra,
} from "../lib/totals";
import { siguienteConsecutivo } from "../lib/consecutivo";
import { fmtDate, money, number, round2 } from "../lib/format";
import { facturaCompraADoc, ordenADoc } from "../lib/docs";
import type { FacturaCompra, OrdenCompra, Producto, RetencionesCompraDocumento } from "../types";

const tone = (e: string) => (e === "Recibida" ? "green" : e === "Anulada" ? "red" : "amber");
const fechaLocal = () => {
  const ahora = new Date();
  return new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const valorTexto = (objeto: unknown, ...claves: string[]) => {
  if (!objeto || typeof objeto !== "object") return "";
  const datos = objeto as Record<string, unknown>;
  const valor = claves.map((clave) => datos[clave]).find((x) => x !== undefined && x !== null && String(x).trim());
  return valor === undefined ? "" : String(valor).trim();
};
const valorNumero = (valor: unknown) => {
  if (valor === null || valor === undefined || valor === "") return undefined;
  const numero = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(numero) ? numero : undefined;
};
const valorNumeroObjeto = (objeto: unknown, ...claves: string[]) => {
  if (!objeto || typeof objeto !== "object") return undefined;
  const datos = objeto as Record<string, unknown>;
  return valorNumero(claves.map((clave) => datos[clave]).find((valor) => valor !== undefined && valor !== null && valor !== ""));
};
const valorLista = (objeto: unknown, ...claves: string[]): unknown[] => {
  if (!objeto || typeof objeto !== "object") return [];
  const datos = objeto as Record<string, unknown>;
  const valor = claves.map((clave) => datos[clave]).find(Array.isArray);
  return Array.isArray(valor) ? valor : [];
};
const normalizarOrden = (orden: OrdenCompra): OrdenCompra => ({
  ...orden,
  fechaEmision: valorTexto(orden, "fechaEmision", "FechaEmision", "fechaOrdenCompra", "FechaOrdenCompra", "fechaOrden", "FechaOrden", "fechaRegistro", "FechaRegistro", "fechaCreacion", "FechaCreacion", "createdAt", "CreatedAt", "fecha", "Fecha"),
  detalles: Array.isArray(orden.detalles) ? orden.detalles : [],
});
const normalizarDetalleFacturaCompra = (detalle: unknown): FacturaCompra["detalles"][number] => ({
  facturaCompraDetalleID: valorNumeroObjeto(detalle, "facturaCompraDetalleID", "FacturaCompraDetalleID", "detalleID", "DetalleID"),
  facturaCompraID: valorTexto(detalle, "facturaCompraID", "FacturaCompraID"),
  productoID: valorTexto(detalle, "productoID", "ProductoID", "productoId", "ProductoId"),
  descripcion: valorTexto(detalle, "descripcion", "Descripcion", "nombre", "Nombre", "nombreProducto", "NombreProducto"),
  cantidad: valorNumeroObjeto(detalle, "cantidad", "Cantidad") ?? 0,
  costoUnitario: valorNumeroObjeto(detalle, "costoUnitario", "CostoUnitario", "precio", "Precio") ?? 0,
  porcentajeIVA: valorNumeroObjeto(detalle, "porcentajeIVA", "PorcentajeIVA") ?? 0,
  subtotal: valorNumeroObjeto(detalle, "subtotal", "Subtotal") ?? 0,
  total: valorNumeroObjeto(detalle, "total", "Total") ?? 0,
});
const normalizarFacturaCompra = (factura: FacturaCompra): FacturaCompra => ({
  ...factura,
  facturaCompraID: valorTexto(factura, "facturaCompraID", "FacturaCompraID"),
  numeroFacturaProveedor: valorTexto(factura, "numeroFacturaProveedor", "NumeroFacturaProveedor", "numeroFactura", "NumeroFactura", "numeroDocumento", "NumeroDocumento", "folioProveedor", "FolioProveedor"),
  fechaFactura: valorTexto(factura, "fechaFactura", "FechaFactura", "fechaCompra", "FechaCompra", "fechaEmision", "FechaEmision", "fechaRegistro", "FechaRegistro", "fechaCreacion", "FechaCreacion", "createdAt", "CreatedAt", "fecha", "Fecha"),
  proveedorID: valorTexto(factura, "proveedorID", "ProveedorID", "proveedorNit", "ProveedorNit"),
  proveedorNombre: valorTexto(factura, "proveedorNombre", "ProveedorNombre", "razonSocial", "RazonSocial"),
  proveedorNit: valorTexto(factura, "proveedorNit", "ProveedorNit"),
  subtotal: valorNumeroObjeto(factura, "subtotal", "Subtotal") ?? 0,
  ivaTotal: valorNumeroObjeto(factura, "ivaTotal", "IVATotal") ?? 0,
  total: valorNumeroObjeto(factura, "total", "Total") ?? 0,
  usuarioID: valorTexto(factura, "usuarioID", "UsuarioID"),
  observaciones: valorTexto(factura, "observaciones", "Observaciones"),
  detalles: valorLista(factura, "detalles", "Detalles").map(normalizarDetalleFacturaCompra),
});

const actualizarTasasCompra = (lineas: LineaCalc[], productos: ReturnType<typeof useCatalogs>["productos"], impuestos: ReturnType<typeof useCatalogs>["impuestos"]) =>
  lineas.map((linea) => {
    const producto = productos.find((item) => item.productoID === linea.productoID);
    const tasa = tasaDeImpuesto(impuestos, linea.impuestoID || impuestoIDDeProducto(producto));
    if (linea.impuestoFijado || tasa === undefined || tasa === linea.ivaPct) return linea;
    const precioIVAIncluido = linea.precioIVAIncluido;
    return {
      ...linea,
      ivaPct: tasa,
      ...(precioIVAIncluido !== undefined
        ? { precioUnitario: round2(precioIVAIncluido / (1 + tasa / 100)) }
        : {}),
    };
  });

function RetencionesCompraPanel({ total, seleccion, onChange }: {
  total: ReturnType<typeof calcTotales>;
  seleccion: RetencionesCompra;
  onChange: (value: RetencionesCompra) => void;
}) {
  const valores = calcRetencionesCompra(total, seleccion);
  return (
    <section className="ml-auto w-full space-y-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3 md:max-w-xl">
      <p className="text-sm font-semibold text-[#1e293b]">Retenciones opcionales sobre la base gravable</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex items-start gap-2 text-sm text-[#475569]">
          <input type="checkbox" checked={seleccion.reteFuente} onChange={(e) => onChange({ ...seleccion, reteFuente: e.target.checked })} />
          <span>Retefuente {RETEFUENTE_COMPRA_PORCENTAJE}% · {money(valores.reteFuente)}</span>
        </label>
        <label className="flex items-start gap-2 text-sm text-[#475569]">
          <input type="checkbox" checked={seleccion.reteICA} onChange={(e) => onChange({ ...seleccion, reteICA: e.target.checked })} />
          <span>ReteICA {number(RETEICA_COMPRA_POR_MIL)}‰ (1,104%) · {money(valores.reteICA)}</span>
        </label>
      </div>
      <p className="text-xs text-[#64748b]">Verifica si aplica según el concepto, la situación del proveedor y la tarifa del municipio/actividad. La ReteICA puede variar.</p>
      <div className="flex justify-between border-t border-[#e2e8f0] pt-2 text-sm font-semibold text-[#1e3a8a]">
        <span>Neto estimado a pagar</span><span>{money(valores.netoPagar)}</span>
      </div>
    </section>
  );
}

const retencionesParaDocumento = (total: ReturnType<typeof calcTotales>, seleccion: RetencionesCompra): RetencionesCompraDocumento => {
  const valores = calcRetencionesCompra(total, seleccion);
  return {
    aplicaReteFuente: seleccion.reteFuente,
    porcentajeReteFuente: RETEFUENTE_COMPRA_PORCENTAJE,
    valorReteFuente: valores.reteFuente,
    aplicaReteICA: seleccion.reteICA,
    porMilReteICA: RETEICA_COMPRA_POR_MIL,
    valorReteICA: valores.reteICA,
    netoPagar: valores.netoPagar,
  };
};

const seleccionDesdeDocumento = (retenciones?: RetencionesCompraDocumento | null): RetencionesCompra => ({
  reteFuente: retenciones?.aplicaReteFuente ?? false,
  reteICA: retenciones?.aplicaReteICA ?? false,
});

export default function Compras() {
  const { user } = useAuth();
  const cat = useCatalogs();
  const lista = useAsync(async () => {
    const ordenes = (await ordenesApi.list()).map(normalizarOrden);
    const sinFecha = ordenes.filter((orden) => !orden.fechaEmision);
    const resultados = await Promise.allSettled(sinFecha.map((orden) => ordenesApi.get(orden.ordenCompraID)));
    const detallesPorId = new Map<string, OrdenCompra>();
    let fallidas = 0;
    resultados.forEach((resultado, indice) => {
      if (resultado.status === "fulfilled") detallesPorId.set(sinFecha[indice].ordenCompraID, resultado.value);
      else fallidas++;
    });
    if (fallidas) toast.warning(`No se pudo consultar la fecha de ${fallidas} orden(es).`);
    return ordenes.map((orden) => normalizarOrden({ ...orden, ...detallesPorId.get(orden.ordenCompraID) }));
  }, []);
  const facturas = useAsync(async () => {
    const registros = (await facturasCompraApi.list()).map(normalizarFacturaCompra);
    const sinFolio = registros.filter((factura) => !factura.numeroFacturaProveedor).length;
    if (sinFolio) toast.warning(`${sinFolio} factura(s) antigua(s) no tienen folio del proveedor guardado.`);
    return registros;
  }, []);
  const usuarios = useAsync(usuariosApi.list, []);
  const [open, setOpen] = useState(false); const [proveedorID, setProveedorID] = useState(""); const [lineas, setLineas] = useState<LineaCalc[]>([]);
  const [facturaOpen, setFacturaOpen] = useState(false); const [facturaProveedorID, setFacturaProveedorID] = useState(""); const [numeroFacturaProveedor, setNumeroFacturaProveedor] = useState(""); const [fechaFactura, setFechaFactura] = useState(fechaLocal); const [lineasFactura, setLineasFactura] = useState<LineaCalc[]>([]);
  const [crearProveedorOpen, setCrearProveedorOpen] = useState(false); const [proveedorDestino, setProveedorDestino] = useState<"factura" | "orden">("factura");
  const [retencionesOrden, setRetencionesOrden] = useState<RetencionesCompra>({ reteFuente: false, reteICA: false });
  const [retencionesFactura, setRetencionesFactura] = useState<RetencionesCompra>({ reteFuente: false, reteICA: false });
  const [ordenFacturaOrigen, setOrdenFacturaOrigen] = useState<OrdenCompra | null>(null);
  const [saving, setSaving] = useState(false); const [doc, setDoc] = useState<DocData | null>(null);
  const [recibir, setRecibir] = useState<OrdenCompra | null>(null); const [estado, setEstado] = useState("");
  const lineasCompra = useMemo(() => actualizarTasasCompra(lineas, cat.productos, cat.impuestos), [lineas, cat.productos, cat.impuestos]);
  const lineasFacturaCompra = useMemo(() => actualizarTasasCompra(lineasFactura, cat.productos, cat.impuestos), [lineasFactura, cat.productos, cat.impuestos]);
  const totales = useMemo(() => calcTotales(lineasCompra), [lineasCompra]);
  const totalesFactura = useMemo(() => calcTotales(lineasFacturaCompra), [lineasFacturaCompra]);
  const prov = (id: string) => cat.proveedores.find((p) => p.proveedorID === id)?.razonSocial ?? id;
  const ctx = { proveedores: cat.proveedores, productos: cat.productos, impuestos: cat.impuestos, usuarios: usuarios.data ?? [] };
  const obtenerProductoCompra = async (producto: Producto) => {
    if (impuestoIDDeProducto(producto) && producto.costoPonderado != null && Number.isFinite(producto.costoPonderado)) return producto;
    const detalle = await productosApi.get(producto.productoID);
    const completo = { ...producto, ...detalle };
    if (!impuestoIDDeProducto(completo)) {
      throw new Error(`El producto «${producto.nombreProducto}» no tiene un impuesto asignado en Catálogos.`);
    }
    return completo;
  };
  const resolverProductoCompra = async (producto: Producto) => {
    try { return await obtenerProductoCompra(producto); }
    catch (e) { toast.error(errorMessage(e)); return null; }
  };

  const guardar = async () => {
    if (!proveedorID) return toast.error("Selecciona un proveedor.");
    if (!lineasCompra.length) return toast.error("Agrega al menos un producto.");
    if (lineasCompra.some((l) => l.precioUnitario <= 0)) return toast.error("Hay líneas con costo 0.");
    const lineaSinImpuesto = lineasCompra.find((linea) => {
      const producto = cat.productos.find((item) => item.productoID === linea.productoID);
      const impuestoID = linea.impuestoID || impuestoIDDeProducto(producto);
      return !impuestoID || tasaDeImpuesto(cat.impuestos, impuestoID) === undefined;
    });
    if (lineaSinImpuesto) return toast.error(`No se encontró la tarifa de IVA del producto «${lineaSinImpuesto.descripcion}». Revisa su impuesto en Catálogos.`);
    setSaving(true);
    try {
      const id = siguienteConsecutivo("OC", (await ordenesApi.list()).map((o) => o.ordenCompraID));
      // totalLinea incluye IVA (ver lib/docs.ts → ordenADoc); el descuento queda implícito en cant*costo - base.
      const orden: OrdenCompra = { ordenCompraID: id, proveedorID, usuarioID: user!.usuarioID, fechaEmision: new Date().toISOString(), estado: "Pendiente", totalOrden: totales.total,
        retenciones: retencionesParaDocumento(totales, retencionesOrden),
        detalles: lineasCompra.map((l) => {
          const calculo = calcLinea(l);
          return { productoID: l.productoID, cantidadSolicitada: l.cantidad, costoUnitario: l.precioUnitario, porcentajeIVA: l.ivaPct, descuentoPct: l.descuentoPct, subtotal: calculo.base, totalLinea: calculo.total };
        }) };
      await ordenesApi.create(orden);
      toast.success(`Orden ${id} creada.`); setOpen(false); setLineas([]); setProveedorID(""); setRetencionesOrden({ reteFuente: false, reteICA: false }); lista.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };

  const conDetalle = async (o: OrdenCompra) => normalizarOrden(o.detalles?.length ? o : await ordenesApi.get(o.ordenCompraID));
  const imprimir = async (o: OrdenCompra) => {
    try {
      const f = await conDetalle(o);
      if (!f.detalles?.length) toast.warning("El backend no devolvió las líneas de esta orden.");
      const ids = new Set(f.detalles.map((detalle) => detalle.productoID));
      const productos = await Promise.all(ctx.productos.map(async (producto) =>
        ids.has(producto.productoID) && !impuestoIDDeProducto(producto)
          ? obtenerProductoCompra(producto)
          : producto
      ));
      setDoc(ordenADoc(f, { ...ctx, productos }));
    } catch (e) { toast.error(errorMessage(e)); }
  };
  const imprimirFactura = (f: FacturaCompra) => setDoc(facturaCompraADoc(f, ctx));

  const nuevaFactura = () => {
    setOrdenFacturaOrigen(null); setFacturaProveedorID(""); setNumeroFacturaProveedor("");
    setFechaFactura(fechaLocal()); setLineasFactura([]); setRetencionesFactura({ reteFuente: false, reteICA: false }); setFacturaOpen(true);
  };
  const nuevaOrden = () => {
    setProveedorID(""); setLineas([]); setRetencionesOrden({ reteFuente: false, reteICA: false }); setOpen(true);
  };
  const crearProveedor = (destino: "factura" | "orden") => {
    setProveedorDestino(destino);
    setCrearProveedorOpen(true);
  };
  const proveedorCreado = ({ id }: { id: string; name: string }) => {
    cat.reloadProveedores();
    if (proveedorDestino === "factura") setFacturaProveedorID(id);
    else setProveedorID(id);
  };
  const facturarOrden = async (orden: OrdenCompra) => {
    if (orden.estado !== "Pendiente") return toast.error("Solo se pueden convertir órdenes pendientes.");
    try {
      const completa = await conDetalle(orden);
      if (!completa.detalles.length) return toast.error("La orden no tiene productos para facturar.");
      const lineasConvertidas = await Promise.all(completa.detalles.map(async (detalle) => {
        const productoLista = cat.productos.find((item) => item.productoID === detalle.productoID);
        if (!productoLista) throw new Error(`No se encontró el producto ${detalle.productoID} en Catálogos.`);
        const producto = await obtenerProductoCompra(productoLista);
        const impuestoGuardado = valorNumero(detalle.porcentajeIVA);
        const impuestoID = impuestoIDDeProducto(producto);
        const tarifaCatalogo = tasaDeImpuesto(cat.impuestos, impuestoID);
        if (impuestoID && tarifaCatalogo === undefined && (impuestoGuardado === undefined || impuestoGuardado === 0)) {
          throw new Error(`No se encontró la tarifa de IVA del producto ${producto?.nombreProducto ?? detalle.productoID}.`);
        }
        const ivaPct = impuestoGuardado !== undefined && impuestoGuardado > 0
          ? impuestoGuardado
          : tarifaCatalogo ?? impuestoGuardado ?? 0;
        const subtotalGuardado = valorNumero(detalle.subtotal);
        const bruto = detalle.cantidadSolicitada * detalle.costoUnitario;
        const factorIVA = 1 + ivaPct / 100;
        const relacionTotal = bruto > 0 ? detalle.totalLinea / bruto : 0;
        const precioGuardadoIncluiaIVA = subtotalGuardado === undefined &&
          (impuestoGuardado === undefined || impuestoGuardado === 0) &&
          ivaPct > 0 &&
          relacionTotal <= 1.005;
        const precioIVAIncluido = round2(detalle.costoUnitario * (precioGuardadoIncluiaIVA ? 1 : factorIVA));
        const precioUnitario = round2(precioIVAIncluido / factorIVA);
        const descuentoGuardado = valorNumero(detalle.descuentoPct);
        const descuentoEstimado = detalle.cantidadSolicitada * precioIVAIncluido > 0
          ? (1 - detalle.totalLinea / (detalle.cantidadSolicitada * precioIVAIncluido)) * 100
          : 0;
        return {
          productoID: detalle.productoID,
          codigo: producto?.codigoBarras || detalle.productoID,
          descripcion: producto?.nombreProducto || detalle.productoID,
          cantidad: detalle.cantidadSolicitada,
          precioUnitario,
          precioIVAIncluido,
          descuentoPct: descuentoGuardado !== undefined
            ? descuentoGuardado
            : Math.min(100, Math.max(0, round2(descuentoEstimado))),
          ivaPct,
          ivaIncluido: true,
          impuestoFijado: true,
          impuestoID,
          stockDisponible: producto?.stockActual,
        };
      }));
      setOrdenFacturaOrigen(completa);
      setFacturaProveedorID(completa.proveedorID);
      setNumeroFacturaProveedor("");
      setFechaFactura(fechaLocal());
      setLineasFactura(lineasConvertidas);
      setRetencionesFactura(seleccionDesdeDocumento(completa.retenciones));
      setFacturaOpen(true);
    } catch (e) { toast.error(errorMessage(e)); }
  };

  const guardarFactura = async () => {
    if (!facturaProveedorID) return toast.error("Selecciona un proveedor.");
    if (!numeroFacturaProveedor.trim()) return toast.error("Indica el número de factura del proveedor.");
    if (!fechaFactura) return toast.error("Indica la fecha de la factura.");
    if (!lineasFacturaCompra.length) return toast.error("Agrega al menos un producto.");
    if (lineasFacturaCompra.some((linea) => linea.cantidad < 1 || linea.precioUnitario <= 0)) return toast.error("Verifica que las cantidades y los costos sean mayores que cero.");
    if (!ordenFacturaOrigen) {
      const lineaSinImpuesto = lineasFacturaCompra.find((linea) => {
        const producto = cat.productos.find((item) => item.productoID === linea.productoID);
        const impuestoID = linea.impuestoID || impuestoIDDeProducto(producto);
        return !impuestoID || tasaDeImpuesto(cat.impuestos, impuestoID) === undefined;
      });
      if (lineaSinImpuesto) return toast.error(`No se encontró la tarifa de IVA del producto «${lineaSinImpuesto.descripcion}». Revisa su impuesto en Catálogos.`);
    }
    setSaving(true);
    try {
      const id = siguienteConsecutivo("FC", (facturas.data ?? []).map((f) => f.facturaCompraID));
      const factura: FacturaCompra = {
        facturaCompraID: id,
        numeroFacturaProveedor: numeroFacturaProveedor.trim(),
        proveedorID: facturaProveedorID,
        usuarioID: user!.usuarioID,
        fechaFactura: new Date(`${fechaFactura}T12:00:00`).toISOString(),
        subtotal: totalesFactura.baseGravable,
        ivaTotal: totalesFactura.iva,
        total: totalesFactura.total,
        observaciones: ordenFacturaOrigen ? `Orden de compra ${ordenFacturaOrigen.ordenCompraID}` : "",
        retenciones: retencionesParaDocumento(totalesFactura, retencionesFactura),
        detalles: lineasFacturaCompra.map((linea) => {
          const calculo = calcLinea(linea);
          return {
            productoID: linea.productoID,
            descripcion: linea.descripcion,
            cantidad: linea.cantidad,
            costoUnitario: linea.precioUnitario,
            porcentajeIVA: linea.ivaPct,
            subtotal: calculo.base,
            total: calculo.total,
          };
        }),
      };
      await facturasCompraApi.create(factura);
      let errorOrden = "";
      if (ordenFacturaOrigen) {
        try {
          await ordenesApi.update(ordenFacturaOrigen.ordenCompraID, {
            ordenCompraID: ordenFacturaOrigen.ordenCompraID,
            proveedorID: ordenFacturaOrigen.proveedorID,
            estado: "Recibida",
            totalOrden: ordenFacturaOrigen.totalOrden,
          });
        } catch (e) { errorOrden = errorMessage(e); }
      }
      const folio = numeroFacturaProveedor.trim();
      setFacturaOpen(false); setFacturaProveedorID(""); setNumeroFacturaProveedor(""); setLineasFactura([]);
      setFechaFactura(fechaLocal()); setOrdenFacturaOrigen(null); setRetencionesFactura({ reteFuente: false, reteICA: false });
      facturas.reload(); lista.reload(); cat.reloadProductos();
      if (errorOrden) {
        toast.warning(`Factura ${folio} registrada con inventario y costo ponderado actualizados. No se pudo marcar la orden como recibida: ${errorOrden}`);
      } else {
        toast.success(`Factura de compra ${folio} registrada; inventario y costo ponderado actualizados.`);
      }
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };

  const confirmarRecepcion = async () => {
    if (!recibir) return; setSaving(true);
    try {
      const f = await conDetalle(recibir);
      await ordenesApi.update(f.ordenCompraID, { ordenCompraID: f.ordenCompraID, proveedorID: f.proveedorID, estado: "Recibida", totalOrden: f.totalOrden });
      const n = await registrarMovimientos(f.detalles.map((d) => ({ producto: cat.productos.find((p) => p.productoID === d.productoID)!, cantidad: d.cantidadSolicitada, costo: d.costoUnitario })).filter((x) => x.producto),
        { motivo: `Recepción ${f.ordenCompraID}`, referencia: f.ordenCompraID, usuarioID: user!.usuarioID, tipo: "Entrada" });
      toast.success(FRONTEND_WRITES_KARDEX ? `Orden recibida. ${n} entrada(s) en Kardex.` : "Orden marcada como recibida.");
      setRecibir(null); lista.reload(); cat.reloadProductos();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const cambiarEstado = async (o: OrdenCompra, nuevo: string) => { try { await ordenesApi.update(o.ordenCompraID, { ordenCompraID: o.ordenCompraID, proveedorID: o.proveedorID, estado: nuevo, totalOrden: o.totalOrden }); toast.success(`Orden ${nuevo.toLowerCase()}.`); lista.reload(); } catch { /* toast */ } };

  const filtrada = useMemo(() => (lista.data ?? []).filter((o) => !estado || o.estado === estado), [lista.data, estado]);
  const cols: Column<OrdenCompra>[] = [
    { key: "id", header: "Orden", sort: (o) => o.ordenCompraID, render: (o) => <span className="font-medium">{o.ordenCompraID}</span> },
    { key: "fecha", header: "Fecha", sort: (o) => o.fechaEmision, render: (o) => fmtDate(o.fechaEmision) },
    { key: "prov", header: "Proveedor", render: (o) => prov(o.proveedorID) },
    { key: "total", header: "Total", align: "right", sort: (o) => o.totalOrden, render: (o) => money(o.totalOrden) },
    { key: "estado", header: "Estado", render: (o) => <Badge tone={tone(o.estado)}>{o.estado}</Badge> },
  ];
  return (
    <div className="module-page module-purchases space-y-4">
      <PageHeader title="Compras / Orden de compra" subtitle="Gestiona órdenes, recepción de mercancía y facturas de proveedor" actions={<>
        <button className={btn.secondary} onClick={nuevaFactura}><FilePlus2 className="h-4 w-4" />Registrar factura de compra</button>
        <button className={btn.primary} onClick={nuevaOrden}><Plus className="h-4 w-4" />Nueva orden</button>
      </>} />
      <DataTable rows={filtrada} columns={cols} rowKey={(o) => o.ordenCompraID} loading={lista.loading} error={lista.error} onRetry={lista.reload}
        searchText={(o) => `${o.ordenCompraID} ${prov(o.proveedorID)} ${o.estado}`} searchPlaceholder="Buscar por orden o proveedor…" emptyTitle="Sin órdenes de compra"
        filters={<select aria-label="Estado" className={`${inputCls} md:w-44`} value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos los estados</option><option>Pendiente</option><option>Recibida</option><option>Anulada</option></select>}
        rowActions={(o) => (<>
          <button className={btn.ghost} title="Imprimir" onClick={() => imprimir(o)}><Printer className="h-4 w-4" /></button>
          {o.estado === "Pendiente" && <button className={btn.ghost} title="Convertir en factura de compra" onClick={() => facturarOrden(o)}><FilePlus2 className="h-4 w-4 text-[#2563eb]" /></button>}
          {o.estado === "Pendiente" && <button className={btn.ghost} title="Recibir mercancía" onClick={() => setRecibir(o)}><PackageCheck className="h-4 w-4 text-[#10b981]" /></button>}
          {o.estado === "Pendiente" && <button className={btn.ghost} title="Anular" onClick={() => cambiarEstado(o, "Anulada")}><Trash2 className="h-4 w-4 text-[#dc2626]" /></button>}</>)} />

      <section className="space-y-3">
        <div><h3 className="text-lg font-semibold text-[#1e293b]">Facturas de compra</h3><p className="text-sm text-[#64748b]">Documentos recibidos del proveedor disponibles para registrar devoluciones.</p></div>
        <DataTable rows={facturas.data} columns={[
          { key: "id", header: "ID interno", sort: (f: FacturaCompra) => f.facturaCompraID, render: (f: FacturaCompra) => <span className="font-medium">{f.facturaCompraID}</span> },
          { key: "numero", header: "Factura proveedor", sort: (f: FacturaCompra) => f.numeroFacturaProveedor, render: (f: FacturaCompra) => f.numeroFacturaProveedor || <span className="text-[#b45309]" title="Este registro antiguo no conserva el folio del proveedor">Sin folio guardado</span> },
          { key: "fecha", header: "Fecha", sort: (f: FacturaCompra) => f.fechaFactura, render: (f: FacturaCompra) => fmtDate(f.fechaFactura) },
          { key: "proveedor", header: "Proveedor", render: (f: FacturaCompra) => f.proveedorNombre || prov(f.proveedorID) },
          { key: "total", header: "Total", align: "right", sort: (f: FacturaCompra) => f.total, render: (f: FacturaCompra) => money(f.total) },
        ]} rowKey={(f: FacturaCompra) => f.facturaCompraID} loading={facturas.loading} error={facturas.error} onRetry={facturas.reload}
          searchText={(f: FacturaCompra) => `${f.facturaCompraID} ${f.numeroFacturaProveedor} ${f.proveedorNombre ?? ""} ${prov(f.proveedorID)}`} searchPlaceholder="Buscar por factura o proveedor…" emptyTitle="Sin facturas de compra"
          rowActions={(f: FacturaCompra) => <button className={btn.ghost} title="Imprimir factura" onClick={() => imprimirFactura(f)}><Printer className="h-4 w-4" /></button>} />
      </section>

      <Modal open={facturaOpen} onClose={() => !saving && setFacturaOpen(false)} wide title="Registrar factura de compra"
        footer={<><button className={btn.secondary} onClick={() => setFacturaOpen(false)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardarFactura} disabled={saving || cat.loading}>{saving ? "Guardando…" : "Registrar factura"}</button></>}>
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Proveedor *"><div className="flex items-center gap-2"><select className={inputCls} value={facturaProveedorID} onChange={(e) => setFacturaProveedorID(e.target.value)}><option value="">Selecciona…</option>{cat.proveedores.map((p) => <option key={p.proveedorID} value={p.proveedorID}>{p.razonSocial} · {p.proveedorID}</option>)}</select><button type="button" className={btn.secondary} onClick={() => crearProveedor("factura")}><UserPlus className="h-4 w-4" />Crear</button></div></Field>
            <Field label="Número de factura del proveedor *"><input className={inputCls} maxLength={100} value={numeroFacturaProveedor} onChange={(e) => setNumeroFacturaProveedor(e.target.value)} placeholder="Ej. FV-001234" /></Field>
            <Field label="Fecha de factura *"><input type="date" className={inputCls} value={fechaFactura} onChange={(e) => setFechaFactura(e.target.value)} /></Field>
          </div>
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-[#475569]">Al registrar la factura se actualizan las existencias y el costo ponderado. {ordenFacturaOrigen ? `Origen: orden ${ordenFacturaOrigen.ordenCompraID}.` : ""}</p>
          <LineItemsEditor modo="compra" lineas={lineasFacturaCompra} onChange={setLineasFactura} productos={cat.productos} impuestos={cat.impuestos} resolveProduct={resolverProductoCompra} />
          <TotalesBox t={totalesFactura} totalLabel="Total antes de retenciones" />
          <RetencionesCompraPanel total={totalesFactura} seleccion={retencionesFactura} onChange={setRetencionesFactura} />
        </div>
      </Modal>

      <Modal open={open} onClose={() => !saving && setOpen(false)} wide title="Nueva orden de compra"
        footer={<><button className={btn.secondary} onClick={() => setOpen(false)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardar} disabled={saving || cat.loading}>{saving ? "Guardando…" : "Crear orden"}</button></>}>
        <div className="space-y-4">
          <Field label="Proveedor *" className="md:w-1/2"><div className="flex items-center gap-2"><select className={inputCls} value={proveedorID} onChange={(e) => setProveedorID(e.target.value)}><option value="">Selecciona…</option>{cat.proveedores.map((p) => <option key={p.proveedorID} value={p.proveedorID}>{p.razonSocial} · {p.proveedorID}</option>)}</select><button type="button" className={btn.secondary} onClick={() => crearProveedor("orden")}><UserPlus className="h-4 w-4" />Crear</button></div></Field>
          <LineItemsEditor modo="compra" lineas={lineasCompra} onChange={setLineas} productos={cat.productos} impuestos={cat.impuestos} resolveProduct={resolverProductoCompra} />
          <TotalesBox t={totales} totalLabel="Total antes de retenciones" />
          <RetencionesCompraPanel total={totales} seleccion={retencionesOrden} onChange={setRetencionesOrden} />
        </div>
      </Modal>
      <CrearProveedorRapido open={crearProveedorOpen} onClose={() => setCrearProveedorOpen(false)} onCreated={proveedorCreado} />
      <Modal open={!!recibir} onClose={() => setRecibir(null)} title="Recibir mercancía" footer={<><button className={btn.secondary} onClick={() => setRecibir(null)} disabled={saving}>Cancelar</button><button className={btn.success} onClick={confirmarRecepcion} disabled={saving}>{saving ? "Procesando…" : "Confirmar recepción"}</button></>}>
        <p className="text-sm">Marcar <b>{recibir?.ordenCompraID}</b> como recibida{FRONTEND_WRITES_KARDEX ? " y registrar la entrada de cada producto en el Kardex" : ""}.</p>
        {!FRONTEND_WRITES_KARDEX && <p className="text-xs text-[#64748b] mt-2">El aumento de stock depende de la lógica del backend (VITE_FRONTEND_WRITES_KARDEX=false).</p>}
      </Modal>
      <PrintModal open={!!doc} onClose={() => setDoc(null)} title={doc?.numero ?? ""}>{doc && <DocumentoComercial d={doc} />}</PrintModal>
    </div>
  );
}
