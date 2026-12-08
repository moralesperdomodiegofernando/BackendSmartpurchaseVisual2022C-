import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { CheckSquare, FileText, Printer, RotateCcw, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import {
  devolucionesApi,
  devolucionesCompraApi,
  facturasCompraApi,
  usuariosApi,
  ventasApi,
} from "../services/endpoints";
import { errorMessage } from "../services/api";
import { useCatalogs } from "../components/common/useCatalogs";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Card, Field, KpiCard, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { PrintModal } from "../components/print/PrintModal";
import { DocumentoComercial, type DocData } from "../components/print/DocumentoComercial";
import { devolucionADoc, devolucionCompraADoc } from "../lib/docs";
import { fmtDate, fmtDateTime, money, round2 } from "../lib/format";
import { siguienteConsecutivo } from "../lib/consecutivo";
import type { Devolucion, DevolucionCompra, FacturaCompra, Venta } from "../types";

type ReturnKind = "ventas" | "compras";
type InvoiceRow = {
  kind: ReturnKind;
  id: string;
  externalId: string;
  date: string;
  partyId: string;
  party: string;
  total: number;
};
type ReturnLine = {
  productoID: string;
  descripcion: string;
  cantidadOriginal: number;
  cantidadDevuelta: number;
  disponible: number;
  precioUnitario: number;
  subtotal: number;
  total: number;
  porcentajeIVA: number;
};
type SelectedSource =
  | { kind: "ventas"; row: InvoiceRow; invoice: NormalizedVenta }
  | { kind: "compras"; row: InvoiceRow; invoice: NormalizedFacturaCompra };
type ReturnRow = {
  kind: ReturnKind;
  id: string;
  factura: string;
  fecha: string;
  tercero: string;
  observacion: string;
  total: number;
  sourceId: string;
};

type NormalizedVenta = Omit<Venta, "detalles"> & {
  nombreCliente: string;
  nitCliente: string;
  detalles: (Venta["detalles"][number] & { descripcion: string })[];
};
type NormalizedFacturaCompra = Omit<FacturaCompra, "detalles"> & {
  proveedorNombre: string;
  proveedorNit: string;
  detalles: (FacturaCompra["detalles"][number] & { descripcion: string })[];
};
type RawRecord = Record<string, unknown>;

const asRecord = (value: unknown): RawRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as RawRecord
    : {};

const firstValue = (record: RawRecord, ...keys: string[]): unknown =>
  keys.map((key) => record[key]).find((value) => value !== undefined && value !== null && value !== "");

const readText = (record: RawRecord, ...keys: string[]): string => {
  const value = firstValue(record, ...keys);
  return value == null ? "" : String(value).trim();
};

const readNumber = (record: RawRecord, fallback: number, ...keys: string[]): number => {
  const value = Number(firstValue(record, ...keys));
  return Number.isFinite(value) ? value : fallback;
};

function normalizeVenta(value: unknown): NormalizedVenta {
  const raw = asRecord(value);
  const detalles = firstValue(raw, "detalles", "Detalles", "productos", "Productos");
  return {
    facturaID: readText(raw, "facturaID", "facturaId", "idFactura", "id_factura"),
    clienteID: readText(raw, "clienteID", "clienteId", "idCliente", "id_cliente"),
    usuarioID: readText(raw, "usuarioID", "usuarioId", "idUsuario", "id_usuario"),
    metodoPagoID: readText(raw, "metodoPagoID", "metodoPagoId", "idMetodoPago", "id_metodo_pago"),
    fechaVenta: readText(raw, "fechaVenta", "fechaFactura", "fechaEmision", "fecha", "Fecha"),
    subtotal: readNumber(raw, 0, "subtotal", "Subtotal"),
    ivaTotal: readNumber(raw, 0, "ivaTotal", "iva", "IVATotal"),
    total: readNumber(raw, 0, "total", "Total"),
    estado: readText(raw, "estado", "Estado") || "COMPLETADA",
    nombreCliente: readText(raw, "nombreCliente", "nombre_cliente", "clienteNombre"),
    nitCliente: readText(raw, "nitCliente", "nit_cliente", "clienteNit"),
    detalles: (Array.isArray(detalles) ? detalles : []).map((value) => {
      const line = asRecord(value);
      const cantidad = readNumber(line, 0, "cantidad", "Cantidad");
      const precioUnitario = readNumber(line, 0, "precioUnitario", "precio", "Precio", "costoUnitario");
      const subtotal = readNumber(line, precioUnitario * cantidad, "subtotal", "Subtotal");
      return {
        productoID: readText(line, "productoID", "productoId", "idProducto", "id_producto"),
        descripcion: readText(line, "descripcion", "nombre", "nombreProducto", "Nombre"),
        cantidad,
        precioUnitario,
        porcentajeIVA: readNumber(line, 0, "porcentajeIVA", "ivaPorcentaje", "iva", "IVA"),
        subtotal,
        total: readNumber(line, subtotal, "total", "Total"),
      };
    }),
  };
}

function normalizeFacturaCompra(value: unknown): NormalizedFacturaCompra {
  const raw = asRecord(value);
  const id = readText(raw, "facturaCompraID", "facturaCompraId", "FacturaCompraID", "id_factura");
  const detalles = firstValue(raw, "detalles", "Detalles", "productos", "Productos");
  const proveedorNit = readText(raw, "proveedorNit", "ProveedorNit", "nitProveedor", "nit_proveedor");
  return {
    facturaCompraID: id,
    numeroFacturaProveedor: readText(raw, "numeroFacturaProveedor", "NumeroFacturaProveedor", "numeroFactura") || id,
    proveedorID: readText(raw, "proveedorID", "proveedorId", "idProveedor", "id_proveedor"),
    usuarioID: readText(raw, "usuarioID", "usuarioId", "idUsuario", "id_usuario"),
    fechaFactura: readText(raw, "fechaFactura", "FechaFactura", "fecha", "Fecha"),
    subtotal: readNumber(raw, 0, "subtotal", "Subtotal"),
    ivaTotal: readNumber(raw, 0, "ivaTotal", "IVATotal", "iva"),
    total: readNumber(raw, 0, "total", "Total"),
    observaciones: readText(raw, "observaciones", "Observaciones"),
    proveedorNombre: readText(raw, "proveedorNombre", "ProveedorNombre", "nombreProveedor", "razonSocial"),
    proveedorNit,
    detalles: (Array.isArray(detalles) ? detalles : []).map((value) => {
      const line = asRecord(value);
      const cantidad = readNumber(line, 0, "cantidad", "Cantidad");
      const costoUnitario = readNumber(line, 0, "costoUnitario", "CostoUnitario", "costo", "precio");
      const subtotal = readNumber(line, costoUnitario * cantidad, "subtotal", "Subtotal");
      return {
        productoID: readText(line, "productoID", "productoId", "idProducto", "id_producto"),
        descripcion: readText(line, "descripcion", "nombre", "nombreProducto", "Nombre"),
        cantidad,
        costoUnitario,
        porcentajeIVA: readNumber(line, 0, "porcentajeIVA", "ivaPorcentaje", "iva", "IVA"),
        subtotal,
        total: readNumber(line, subtotal, "total", "Total"),
      };
    }),
  };
}

const amountOr = (value: number | null | undefined, fallback: number) =>
  value != null && Number.isFinite(Number(value)) ? Number(value) : fallback;

const cantidadPorProducto = (detalles: { productoID: string; cantidad: number }[]) =>
  detalles.reduce<Record<string, number>>((acc, detalle) => {
    acc[detalle.productoID] = (acc[detalle.productoID] ?? 0) + detalle.cantidad;
    return acc;
  }, {});

function crearLineasDevolucion(
  kind: ReturnKind,
  invoice: NormalizedVenta | NormalizedFacturaCompra,
  anteriores: (Devolucion | DevolucionCompra)[],
  productos: { productoID: string; nombreProducto: string }[],
): ReturnLine[] {
  const detalles = kind === "ventas"
    ? (invoice as NormalizedVenta).detalles.map((d) => ({
        productoID: d.productoID,
        descripcion: d.descripcion,
        cantidad: Number(d.cantidad) || 0,
        precioUnitario: Number(d.precioUnitario) || 0,
        porcentajeIVA: Number(d.porcentajeIVA) || 0,
        subtotal: amountOr(d.subtotal, Number(d.precioUnitario) * Number(d.cantidad)),
        total: amountOr(d.total, amountOr(d.subtotal, Number(d.precioUnitario) * Number(d.cantidad))),
      }))
    : (invoice as NormalizedFacturaCompra).detalles.map((d) => ({
        productoID: d.productoID,
        descripcion: d.descripcion,
        cantidad: Number(d.cantidad) || 0,
        precioUnitario: Number(d.costoUnitario) || 0,
        porcentajeIVA: Number(d.porcentajeIVA) || 0,
        subtotal: amountOr(d.subtotal, Number(d.costoUnitario) * Number(d.cantidad)),
        total: amountOr(d.total, amountOr(d.subtotal, Number(d.costoUnitario) * Number(d.cantidad))),
      }));
  const invoiceId = kind === "ventas"
    ? (invoice as NormalizedVenta).facturaID
    : (invoice as NormalizedFacturaCompra).facturaCompraID;
  const cantidadesDevueltas = cantidadPorProducto(
    anteriores
      .filter((d) => kind === "ventas"
        ? (d as Devolucion).facturaID === invoiceId
        : (d as DevolucionCompra).facturaCompraID === invoiceId)
      .flatMap((d) => d.detalles ?? []),
  );
  const grupos = new Map<string, ReturnLine>();
  for (const detalle of detalles) {
    if (!detalle.productoID || detalle.cantidad <= 0) continue;
    const linea = grupos.get(detalle.productoID) ?? {
      productoID: detalle.productoID,
      descripcion: productos.find((p) => p.productoID === detalle.productoID)?.nombreProducto || detalle.descripcion || detalle.productoID,
      cantidadOriginal: 0,
      cantidadDevuelta: 0,
      disponible: 0,
      precioUnitario: 0,
      subtotal: 0,
      total: 0,
      porcentajeIVA: 0,
    };
    linea.cantidadOriginal += detalle.cantidad;
    linea.precioUnitario += detalle.precioUnitario * detalle.cantidad;
    linea.subtotal += detalle.subtotal;
    linea.total += detalle.total;
    linea.porcentajeIVA += detalle.porcentajeIVA * detalle.cantidad;
    grupos.set(detalle.productoID, linea);
  }
  return [...grupos.values()].map((linea) => {
    const cantidadDevuelta = cantidadesDevueltas[linea.productoID] ?? 0;
    return {
      ...linea,
      precioUnitario: linea.cantidadOriginal ? round2(linea.precioUnitario / linea.cantidadOriginal) : 0,
      porcentajeIVA: linea.cantidadOriginal ? round2(linea.porcentajeIVA / linea.cantidadOriginal) : 0,
      subtotal: round2(linea.subtotal),
      total: round2(linea.total),
      cantidadDevuelta,
      disponible: Math.max(0, linea.cantidadOriginal - cantidadDevuelta),
    };
  });
}

export default function Devoluciones() {
  const { user, canFeature } = useAuth();
  const puedeDevolverVentas = canFeature("devoluciones-ventas");
  const puedeDevolverCompras = canFeature("devoluciones-compras");
  const location = useLocation();
  const cat = useCatalogs();
  const ventas = useAsync(ventasApi.list, []);
  const facturas = useAsync(facturasCompraApi.list, []);
  const devoluciones = useAsync(devolucionesApi.list, []);
  const devolucionesCompra = useAsync(devolucionesCompraApi.list, []);
  const usuarios = useAsync(usuariosApi.list, []);
  const tipoSolicitado = (location.state as { tipoDevolucion?: string } | null)?.tipoDevolucion;
  const initialKind: ReturnKind = tipoSolicitado === "compras" && puedeDevolverCompras
    ? "compras"
    : tipoSolicitado === "ventas" && puedeDevolverVentas
      ? "ventas"
      : puedeDevolverVentas ? "ventas" : "compras";
  const [kind, setKind] = useState<ReturnKind>(initialKind);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<SelectedSource | null>(null);
  const [lineas, setLineas] = useState<ReturnLine[]>([]);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingSource, setLoadingSource] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [doc, setDoc] = useState<DocData | null>(null);

  useEffect(() => {
    const tipo = (location.state as { tipoDevolucion?: string } | null)?.tipoDevolucion;
    if (tipo !== "ventas" && tipo !== "compras") return;
    const permitido = tipo === "ventas" ? puedeDevolverVentas : puedeDevolverCompras;
    if (permitido) {
      setKind(tipo);
      return;
    }
    toast.error("Módulo no autorizado, consulta con el administrador.");
    setKind(puedeDevolverVentas ? "ventas" : "compras");
  }, [location.state, puedeDevolverVentas, puedeDevolverCompras]);

  const clientes = cat.clientes;
  const proveedores = cat.proveedores;
  const ctx = {
    clientes,
    proveedores,
    productos: cat.productos,
    metodos: cat.metodos,
    usuarios: usuarios.data ?? [],
  };
  const ventasNormalizadas = useMemo(
    () => (ventas.data ?? []).map(normalizeVenta).filter((v) => v.facturaID),
    [ventas.data],
  );
  const facturasNormalizadas = useMemo(
    () => (facturas.data ?? []).map(normalizeFacturaCompra).filter((f) => f.facturaCompraID),
    [facturas.data],
  );
  const invoiceRows = useMemo<InvoiceRow[]>(() => [
    ...ventasNormalizadas.map((v) => ({
      kind: "ventas" as const,
      id: v.facturaID,
      externalId: v.facturaID,
      date: v.fechaVenta,
      partyId: v.clienteID,
      party: v.nombreCliente || clientes.find((c) => c.clienteID === v.clienteID)?.nombreCompleto || v.nitCliente || v.clienteID || "—",
      total: Number(v.total) || 0,
    })),
    ...facturasNormalizadas.map((f) => ({
      kind: "compras" as const,
      id: f.facturaCompraID,
      externalId: f.numeroFacturaProveedor || f.facturaCompraID,
      date: f.fechaFactura,
      partyId: f.proveedorID || f.proveedorNit,
      party: f.proveedorNombre || proveedores.find((p) => p.proveedorID === f.proveedorID)?.razonSocial || f.proveedorNit || f.proveedorID || "—",
      total: Number(f.total) || 0,
    })),
  ], [ventasNormalizadas, facturasNormalizadas, clientes, proveedores]);
  const invoicesForKind = invoiceRows.filter((invoice) => invoice.kind === kind);
  const returnRows = useMemo<ReturnRow[]>(() => {
    if (kind === "ventas") {
      return (devoluciones.data ?? []).map((d) => ({
        kind,
        id: d.devolucionID,
        factura: d.facturaID,
        fecha: d.fechaDevolucion,
        tercero: ventasNormalizadas.find((v) => v.facturaID === d.facturaID)?.nombreCliente
          || clientes.find((c) => c.clienteID === ventasNormalizadas.find((v) => v.facturaID === d.facturaID)?.clienteID)?.nombreCompleto
          || "—",
        observacion: d.motivo,
        total: d.totalDevuelto,
        sourceId: d.facturaID,
      }));
    }
    return (devolucionesCompra.data ?? []).map((d) => {
      const factura = facturasNormalizadas.find((f) => f.facturaCompraID === d.facturaCompraID);
      return {
        kind,
        id: d.devolucionCompraID,
        factura: factura?.numeroFacturaProveedor ?? d.facturaCompraID,
        fecha: d.fechaDevolucion,
        tercero: factura?.proveedorNombre
          || proveedores.find((p) => p.proveedorID === factura?.proveedorID)?.razonSocial
          || factura?.proveedorNit
          || factura?.proveedorID
          || "—",
        observacion: d.motivo,
        total: d.totalDevuelto,
        sourceId: d.facturaCompraID,
      };
    });
  }, [kind, devoluciones.data, devolucionesCompra.data, ventasNormalizadas, facturasNormalizadas, clientes, proveedores]);
  const lineasElegidas = lineas.filter((linea) => (cantidades[linea.productoID] ?? 0) > 0);
  const total = round2(lineasElegidas.reduce((suma, linea) =>
    suma + linea.total * (cantidades[linea.productoID] ?? 0) / linea.cantidadOriginal, 0));
  const todosSeleccionados = lineas.filter((linea) => linea.disponible > 0)
    .every((linea) => cantidades[linea.productoID] === linea.disponible);

  const iniciarDevolucion = () => {
    setSource(null);
    setLineas([]);
    setCantidades({});
    setMotivo("");
    setHistoryReady(false);
    setOpen(true);
  };

  const iniciarDesdeFactura = (row: InvoiceRow) => {
    setSource(null);
    setLineas([]);
    setCantidades({});
    setMotivo("");
    setHistoryReady(false);
    setOpen(true);
    void seleccionarFactura(row);
  };

  const seleccionarFactura = async (row: InvoiceRow) => {
    const historyLoading = row.kind === "ventas" ? devoluciones.loading : devolucionesCompra.loading;
    if (historyLoading) {
      toast.info("Espera a que cargue el historial de devoluciones.");
      return;
    }
    const history = row.kind === "ventas" ? devoluciones.data : devolucionesCompra.data;
    setHistoryReady(Array.isArray(history));
    setLoadingSource(true);
    try {
      if (row.kind === "ventas") {
        const invoice = normalizeVenta(await ventasApi.get(row.id));
        if (!invoice.detalles.length) throw new Error("La factura de venta no incluye productos en la respuesta del servidor.");
        const nuevasLineas = crearLineasDevolucion("ventas", invoice, devoluciones.data ?? [], cat.productos);
        setSource({ kind: "ventas", row, invoice });
        setLineas(nuevasLineas);
      } else {
        const listedInvoice = facturasNormalizadas.find((f) => f.facturaCompraID === row.id);
        let invoice: NormalizedFacturaCompra;
        try {
          invoice = normalizeFacturaCompra(await facturasCompraApi.get(row.id));
        } catch {
          if (!listedInvoice?.detalles.length) {
            throw new Error("No se pudo cargar el detalle de esta factura de compra. Actualiza o reinicia el backend para habilitar GET /FacturasCompra/{id}.");
          }
          invoice = listedInvoice;
        }
        if (!invoice.detalles.length && listedInvoice?.detalles.length) invoice = listedInvoice;
        if (!invoice.detalles.length) {
          throw new Error("La factura de compra existe, pero el servidor no devolvió sus productos. El backend debe exponer el detalle de la factura.");
        }
        const nuevasLineas = crearLineasDevolucion("compras", invoice, devolucionesCompra.data ?? [], cat.productos);
        setSource({ kind: "compras", row, invoice });
        setLineas(nuevasLineas);
      }
      setCantidades({});
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoadingSource(false);
    }
  };

  const seleccionarTodos = () => {
    setCantidades(todosSeleccionados
      ? {}
      : Object.fromEntries(lineas.filter((linea) => linea.disponible > 0).map((linea) => [linea.productoID, linea.disponible])));
  };

  const cambiarCantidad = (linea: ReturnLine, value: string) => {
    const cantidad = Math.min(linea.disponible, Math.max(0, Math.floor(Number(value) || 0)));
    setCantidades((prev) => ({ ...prev, [linea.productoID]: cantidad }));
  };

  const guardar = async () => {
    if (!source) return toast.error("Selecciona una factura.");
    if (!historyReady) return toast.error("No se puede confirmar la devolución hasta cargar el historial de devoluciones.");
    if (!lineasElegidas.length) return toast.error("Selecciona al menos un producto y una cantidad.");
    if (lineasElegidas.some((linea) => !cat.productos.some((p) => p.productoID === linea.productoID)))
      return toast.error("No se pudo encontrar uno de los productos en el inventario.");

    setSaving(true);
    try {
      if (source.kind === "ventas") {
        const id = siguienteConsecutivo("DEV", (devoluciones.data ?? []).map((d) => d.devolucionID));
        const registro: Devolucion = {
          devolucionID: id,
          facturaID: source.invoice.facturaID,
          usuarioID: user!.usuarioID,
          fechaDevolucion: new Date().toISOString(),
          motivo: motivo.trim() || "Sin observación registrada",
          totalDevuelto: total,
          detalles: lineasElegidas.map((linea) => ({
            productoID: linea.productoID,
            cantidad: cantidades[linea.productoID],
            montoDevuelto: round2(linea.total * cantidades[linea.productoID] / linea.cantidadOriginal),
          })),
        };
        await devolucionesApi.create(registro);
        setDoc(devolucionADoc(registro, source.invoice, ctx));
        toast.success(`Devolución ${id} registrada.`);
      } else {
        const id = siguienteConsecutivo("DEV-C", (devolucionesCompra.data ?? []).map((d) => d.devolucionCompraID));
        const registro: DevolucionCompra = {
          devolucionCompraID: id,
          facturaCompraID: source.invoice.facturaCompraID,
          usuarioID: user!.usuarioID,
          fechaDevolucion: new Date().toISOString(),
          motivo: motivo.trim() || "Sin observación registrada",
          totalDevuelto: total,
          detalles: lineasElegidas.map((linea) => ({
            productoID: linea.productoID,
            cantidad: cantidades[linea.productoID],
            montoDevuelto: round2(linea.total * cantidades[linea.productoID] / linea.cantidadOriginal),
          })),
        };
        const registrada = await devolucionesCompraApi.create(registro);
        setDoc(devolucionCompraADoc(registrada, source.invoice, ctx));
        toast.success(`Devolución de compra ${id} registrada.`);
      }
      setOpen(false);
      setSource(null);
      setLineas([]);
      setCantidades({});
      setMotivo("");
      devoluciones.reload();
      devolucionesCompra.reload();
      cat.reloadProductos();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const imprimir = async (row: ReturnRow) => {
    try {
      if (row.kind === "ventas") {
        const devolucion = await devolucionesApi.get(row.id);
        const factura = normalizeVenta(await ventasApi.get(devolucion.facturaID));
        setDoc(devolucionADoc(devolucion, factura, ctx));
      } else {
        const devolucion = await devolucionesCompraApi.get(row.id);
        const factura = normalizeFacturaCompra(await facturasCompraApi.get(devolucion.facturaCompraID));
        setDoc(devolucionCompraADoc(devolucion, factura, ctx));
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const invoiceColumns: Column<InvoiceRow>[] = [
    { key: "id", header: "ID de factura", sort: (f) => f.externalId, render: (f) => <div><p className="font-semibold text-[#1E3A8A]">{f.externalId}</p>{f.id !== f.externalId && <p className="text-xs text-[#64748b]">Registro {f.id}</p>}</div> },
    { key: "date", header: "Fecha", sort: (f) => f.date, render: (f) => fmtDate(f.date) },
    { key: "party", header: kind === "ventas" ? "Cliente" : "Proveedor", sort: (f) => f.party, render: (f) => <div><p className="font-medium">{f.party}</p><p className="text-xs text-[#64748b]">{f.partyId}</p></div> },
    { key: "total", header: "Total factura", align: "right", sort: (f) => f.total, render: (f) => money(f.total) },
  ];
  const returnColumns: Column<ReturnRow>[] = [
    { key: "id", header: "Devolución", sort: (d) => d.id, render: (d) => <span className="font-semibold">{d.id}</span> },
    { key: "factura", header: kind === "ventas" ? "Factura de venta" : "Factura de compra", sort: (d) => d.factura, render: (d) => <div><p className="font-medium">{d.factura}</p><p className="text-xs text-[#64748b]">{d.sourceId}</p></div> },
    { key: "fecha", header: "Fecha", sort: (d) => d.fecha, render: (d) => fmtDateTime(d.fecha) },
    { key: "tercero", header: kind === "ventas" ? "Cliente" : "Proveedor" },
    { key: "motivo", header: "Observación", render: (d) => <span className="block max-w-xs truncate" title={d.observacion}>{d.observacion}</span> },
    { key: "total", header: "Total devuelto", align: "right", sort: (d) => d.total, render: (d) => money(d.total) },
  ];
  const dataLoading = kind === "ventas" ? devoluciones.loading : devolucionesCompra.loading;
  const dataError = kind === "ventas" ? devoluciones.error : devolucionesCompra.error;

  return (
    <div className="module-page module-returns space-y-5">
      <PageHeader
        title="Devoluciones"
        subtitle="Gestiona devoluciones de clientes y proveedores con trazabilidad por factura."
        actions={<button className={btn.primary} onClick={iniciarDevolucion}><RotateCcw className="h-4 w-4" />Nueva devolución</button>}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <KpiCard label="Facturas disponibles" value={String(invoicesForKind.length)} hint={kind === "ventas" ? "Facturas de venta" : "Facturas de compra registradas"} icon={<FileText className="h-5 w-5" />} />
        <KpiCard label="Devoluciones registradas" value={String(returnRows.length)} hint={kind === "ventas" ? "Notas crédito de venta" : "Devoluciones a proveedor"} icon={<Undo2 className="h-5 w-5" />} tone="green" />
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tipo de devoluciones">
        {puedeDevolverVentas && <button type="button" role="tab" aria-selected={kind === "ventas"} onClick={() => setKind("ventas")} className={`${kind === "ventas" ? btn.primary : btn.secondary}`}>
          Devoluciones de ventas
        </button>}
        {puedeDevolverCompras && <button type="button" role="tab" aria-selected={kind === "compras"} onClick={() => setKind("compras")} className={`${kind === "compras" ? btn.primary : btn.secondary}`}>
          Devoluciones de compras
        </button>}
      </div>

      <Card>
        <div className="border-b border-[#e2e8f0] px-4 py-3">
          <h3 className="font-semibold text-[#1e293b]">{kind === "ventas" ? "Facturas de venta" : "Facturas de compra"}</h3>
          <p className="text-xs text-[#64748b]">Selecciona una factura para consultar sus productos y registrar la devolución.</p>
        </div>
        <DataTable
          rows={invoicesForKind}
          columns={invoiceColumns}
          rowKey={(f) => f.id}
          loading={kind === "ventas" ? ventas.loading : facturas.loading}
          error={kind === "ventas" ? ventas.error : facturas.error}
          onRetry={kind === "ventas" ? ventas.reload : facturas.reload}
          searchText={(f) => `${f.id} ${f.externalId} ${f.party} ${f.partyId}`}
          searchPlaceholder={`Buscar por factura o ${kind === "ventas" ? "cliente" : "proveedor"}…`}
          emptyTitle={kind === "ventas" ? "No hay facturas de venta" : "No hay facturas de compra"}
          rowActions={(f) => <button className={btn.secondary} onClick={() => iniciarDesdeFactura(f)} disabled={loadingSource || (kind === "ventas" ? devoluciones.loading : devolucionesCompra.loading)}>Devolver</button>}
        />
      </Card>

      <Card>
        <div className="border-b border-[#e2e8f0] px-4 py-3">
          <h3 className="font-semibold text-[#1e293b]">{kind === "ventas" ? "Historial de devoluciones de venta" : "Historial de devoluciones a proveedores"}</h3>
          <p className="text-xs text-[#64748b]">Consulta el documento origen, el tercero, la observación y el valor devuelto.</p>
        </div>
        <DataTable
          rows={returnRows}
          columns={returnColumns}
          rowKey={(d) => d.id}
          loading={dataLoading}
          error={dataError}
          onRetry={kind === "ventas" ? devoluciones.reload : devolucionesCompra.reload}
          searchText={(d) => `${d.id} ${d.factura} ${d.sourceId} ${d.tercero} ${d.observacion}`}
          searchPlaceholder="Buscar por factura, cliente o proveedor…"
          emptyTitle={kind === "ventas" ? "Sin devoluciones de ventas" : "Sin devoluciones de compras"}
          rowActions={(d) => <button className={btn.ghost} onClick={() => imprimir(d)} title="Imprimir o guardar como PDF" aria-label="Imprimir devolución"><Printer className="h-4 w-4" /></button>}
        />
      </Card>

      <Modal open={open} onClose={() => !saving && setOpen(false)} wide title={`Nueva devolución de ${kind === "ventas" ? "venta" : "compra"}`}
        footer={<>
          <button className={btn.secondary} onClick={() => setOpen(false)} disabled={saving}>Cancelar</button>
          <button className={btn.primary} onClick={guardar} disabled={saving || !source || !historyReady || !lineasElegidas.length}>
            {saving ? "Registrando…" : "Confirmar devolución"}
          </button>
        </>}>
        <div className="space-y-4">
          {!source ? (
            <>
              <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3">
                <p className="text-sm font-semibold text-[#1e3a8a]">{kind === "ventas" ? "Selecciona la factura de venta" : "Selecciona la factura de compra"}</p>
                <p className="mt-1 text-xs text-[#475569]">Busca por número de factura, tercero o identificador. Se muestran todos los documentos registrados.</p>
              </div>
              <DataTable
                rows={invoicesForKind}
                columns={invoiceColumns}
                rowKey={(f) => f.id}
                loading={kind === "ventas" ? ventas.loading : facturas.loading}
                error={kind === "ventas" ? ventas.error : facturas.error}
                onRetry={kind === "ventas" ? ventas.reload : facturas.reload}
                searchText={(f) => `${f.id} ${f.externalId} ${f.party} ${f.partyId}`}
                searchPlaceholder={`Buscar por factura o ${kind === "ventas" ? "cliente" : "proveedor"}…`}
                emptyTitle={kind === "ventas" ? "No hay facturas de venta" : "No hay facturas de compra"}
                rowActions={(f) => <button className={btn.secondary} onClick={() => seleccionarFactura(f)} disabled={loadingSource || (kind === "ventas" ? devoluciones.loading : devolucionesCompra.loading)}>{loadingSource ? "Cargando…" : "Seleccionar"}</button>}
              />
            </>
          ) : (
            <>
              <div className="flex flex-col gap-3 rounded-xl border border-[#dbeafe] bg-[#eff6ff] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-white p-2 text-[#1E3A8A]"><FileText className="h-5 w-5" /></div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-[#1e293b]">{source.row.externalId}</p><Badge tone={source.kind === "ventas" ? "blue" : "amber"}>{source.kind === "ventas" ? "Factura de venta" : "Factura de compra"}</Badge></div>
                    <p className="text-sm text-[#475569]">{source.row.party} · {source.row.partyId}</p>
                    <p className="text-xs text-[#64748b]">Fecha {fmtDate(source.row.date)} · Total factura {money(source.row.total)}</p>
                  </div>
                </div>
                <button className={btn.secondary} onClick={() => { setSource(null); setLineas([]); setCantidades({}); }}>Cambiar factura</button>
              </div>
              {!historyReady && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                El historial de devoluciones no está disponible{dataError ? `: ${errorMessage(dataError)}` : "."} Puedes revisar la factura, pero no confirmar una devolución hasta que el historial cargue correctamente.
                {kind === "compras" && " Verifica que se haya ejecutado la migración de devoluciones de compra en el backend."}
              </div>}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h4 className="font-semibold text-[#1e293b]">Productos de la factura</h4><p className="text-xs text-[#64748b]">Marca las líneas y ajusta la cantidad que se devuelve.</p></div>
                <button type="button" className={btn.secondary} onClick={seleccionarTodos} disabled={!lineas.some((linea) => linea.disponible > 0)}>
                  <CheckSquare className="h-4 w-4" />{todosSeleccionados ? "Quitar selección" : "Seleccionar todo"}
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#e2e8f0]">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="bg-[#f8fafc] text-[#475569]"><tr>
                    <th className="w-10 px-3 py-2.5 text-left font-medium">✓</th>
                    <th className="px-3 py-2.5 text-left font-medium">Producto</th>
                    <th className="px-3 py-2.5 text-right font-medium">Facturado</th>
                    <th className="px-3 py-2.5 text-right font-medium">Devuelto</th>
                    <th className="px-3 py-2.5 text-right font-medium">Disponible</th>
                    <th className="w-28 px-3 py-2.5 text-right font-medium">Devolver</th>
                    <th className="px-3 py-2.5 text-right font-medium">Monto</th>
                  </tr></thead>
                  <tbody className="divide-y divide-[#f1f5f9]">
                    {lineas.map((linea) => {
                      const cantidad = cantidades[linea.productoID] ?? 0;
                      const monto = linea.cantidadOriginal > 0 ? round2(linea.total * cantidad / linea.cantidadOriginal) : 0;
                      return <tr key={linea.productoID} className={cantidad > 0 ? "bg-blue-50/60" : ""}>
                        <td className="px-3 py-2"><input type="checkbox" checked={cantidad > 0} disabled={linea.disponible <= 0} onChange={(e) => cambiarCantidad(linea, e.target.checked ? String(linea.disponible) : "0")} aria-label={`Seleccionar ${linea.descripcion}`} className="h-4 w-4 accent-[#1E3A8A]" /></td>
                        <td className="px-3 py-2"><p className="font-medium text-[#1e293b]">{linea.descripcion}</p><p className="text-xs text-[#64748b]">{linea.productoID}</p></td>
                        <td className="px-3 py-2 text-right tabular-nums">{linea.cantidadOriginal}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{linea.cantidadDevuelta}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{linea.disponible}</td>
                        <td className="px-3 py-2"><input type="number" min={0} max={linea.disponible} step={1} value={cantidad} disabled={linea.disponible <= 0} onChange={(e) => cambiarCantidad(linea, e.target.value)} aria-label={`Cantidad a devolver de ${linea.descripcion}`} className={`${inputCls} text-right`} /></td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">{money(monto)}</td>
                      </tr>;
                    })}
                    {lineas.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-[#64748b]">La factura no tiene productos disponibles para devolver.</td></tr>}
                  </tbody>
                </table>
              </div>

              <Field label="Observación / motivo de la devolución (opcional)">
                <textarea className={`${inputCls} min-h-20 resize-y`} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Opcional: describe por qué se genera la devolución…" />
              </Field>
              <div className="flex flex-col gap-2 rounded-xl bg-[#f8fafc] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="text-xs text-[#64748b]">{lineasElegidas.length} producto(s) seleccionado(s)</p><p className="text-xs text-[#64748b]">La devolución quedará asociada al documento origen.</p></div>
                <p className="module-total text-right text-lg font-bold text-[#1E3A8A] tabular-nums">Total a devolver: {money(total)}</p>
              </div>
            </>
          )}
        </div>
      </Modal>

      <PrintModal open={!!doc} onClose={() => setDoc(null)} title={doc?.numero ?? ""}>
        {doc && <DocumentoComercial d={doc} />}
      </PrintModal>
    </div>
  );
}
