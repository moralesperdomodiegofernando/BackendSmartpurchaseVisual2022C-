import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Eye, Plus, Printer, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { cotizacionesApi, impuestosApi, productosApi, usuariosApi, ventasApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { registrarMovimientos } from "../services/inventario";
import { useCatalogs } from "../components/common/useCatalogs";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Field, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { CrearClienteRapido } from "../components/common/TerceroQuickCreate";
import { impuestoIDDeProducto, LineItemsEditor, tasaDeImpuesto, TotalesBox } from "../components/common/LineItemsEditor";
import { PrintModal } from "../components/print/PrintModal";
import { DocumentoComercial, type DocData } from "../components/print/DocumentoComercial";
import { aLineaGuardada, calcTotales, type LineaCalc } from "../lib/totals";
import { siguienteConsecutivo } from "../lib/consecutivo";
import { fmtDateTime, money, round2 } from "../lib/format";
import { fechaDesdeFacturaID, ventaADoc } from "../lib/docs";
import type { PagoVenta, Producto, Venta } from "../types";

type VentaRow = Venta & {
  id_factura?: string;
  id_cliente?: string;
  nombre_cliente?: string | null;
  nit_cliente?: string | null;
  fecha?: string;
  iva?: number;
  productos?: any[];
  formasPago?: PagoVenta[];
};

const getFacturaId = (v: any): string =>
  String(v?.facturaID ?? v?.facturaId ?? v?.id_factura ?? "").trim();

const getClienteId = (v: any): string =>
  String(v?.clienteID ?? v?.clienteId ?? v?.id_cliente ?? "").trim();

const getFechaVenta = (v: any): string => {
  const fecha = [
    v?.fechaVenta,
    v?.FechaVenta,
    v?.fechaFactura,
    v?.FechaFactura,
    v?.fechaEmision,
    v?.FechaEmision,
    v?.fecha,
    v?.Fecha,
    v?.fechaRegistro,
    v?.createdAt,
    v?.fecha_venta,
    v?.fecha_emision,
    v?.["fecha-venta"],
  ].find((valor) => valor != null && String(valor).trim());
  return fecha ? String(fecha).trim() : fechaDesdeFacturaID(getFacturaId(v));
};

const getMetodoPagoId = (v: any): string =>
  String(v?.metodoPagoID ?? v?.metodoPagoId ?? v?.MetodoPagoID ?? "").trim();

const getPagosVenta = (v: any): PagoVenta[] => {
  const raw = v?.pagos ?? v?.Pagos ?? v?.formasPago ?? v?.formas_pago;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((pago) => ({
      metodoPagoID: String(
        pago?.metodoPagoID ?? pago?.metodoPagoId ?? pago?.MetodoPagoID ?? pago?.id_metodo_pago ?? ""
      ).trim(),
      monto: Number(pago?.monto ?? pago?.Monto ?? pago?.valor ?? pago?.Valor ?? 0),
    }))
    .filter((pago) => pago.metodoPagoID && Number.isFinite(pago.monto) && pago.monto > 0);
};

const getDetallesVenta = (v: any): any[] => {
  if (Array.isArray(v?.detalles) && v.detalles.length) return v.detalles;
  if (Array.isArray(v?.productos)) return v.productos;
  return [];
};

const actualizarTasaLinea = (linea: LineaCalc, tasa: number): LineaCalc => {
  if (!linea.ivaIncluido) return { ...linea, ivaPct: tasa };
  const precioIVAIncluido = linea.precioIVAIncluido ?? round2(linea.precioUnitario * (1 + linea.ivaPct / 100));
  return {
    ...linea,
    ivaPct: tasa,
    precioIVAIncluido,
    precioUnitario: round2(precioIVAIncluido / (1 + tasa / 100)),
  };
};

const ajustarLineasAlTotal = (lineas: LineaCalc[], totalObjetivo: number | null): LineaCalc[] => {
  const totalActual = calcTotales(lineas).total;
  if (totalObjetivo === null || !Number.isFinite(totalObjetivo) || totalObjetivo <= 0 || totalActual <= 0) {
    return lineas;
  }

  const ajustadas = lineas.map((linea) => ({
    ...linea,
    precioUnitario: round2(linea.precioUnitario * (totalObjetivo / totalActual)),
  }));
  const diferencia = round2(totalObjetivo - calcTotales(ajustadas).total);
  if (Math.abs(diferencia) > 0.01) {
    for (let i = ajustadas.length - 1; i >= 0; i--) {
      const linea = ajustadas[i];
      const multiplicadorPrecio =
        linea.cantidad * (1 + linea.ivaPct / 100) * (1 - linea.descuentoPct / 100);
      if (multiplicadorPrecio <= 0) continue;
      ajustadas[i] = {
        ...linea,
        precioUnitario: round2(linea.precioUnitario + diferencia / multiplicadorPrecio),
      };
      break;
    }
  }
  return ajustadas;
};

const normalizeVenta = (raw: any): VentaRow => {
  const facturaID = getFacturaId(raw);
  const clienteID = getClienteId(raw);
  const fechaVenta = getFechaVenta(raw);
  const metodoPagoID = getMetodoPagoId(raw);
  const ivaTotal = Number(raw?.ivaTotal ?? raw?.iva ?? 0);
  const subtotal = Number(raw?.subtotal ?? 0);
  const total = Number(raw?.total ?? subtotal + ivaTotal);
  const detalles = getDetallesVenta(raw);

  return {
    ...raw,
    facturaID,
    clienteID,
    fechaVenta,
    metodoPagoID,
    ivaTotal,
    subtotal,
    total,
    pagos: getPagosVenta(raw),
    estado: String(raw?.estado ?? "COMPLETADA"),
    detalles,
  };
};

export default function Ventas() {
  const { user } = useAuth();
  const cat = useCatalogs();
  const ventas = useAsync(async () => {
    const list = await ventasApi.list();
    return Array.isArray(list) ? list.map(normalizeVenta) : [];
  }, []);
  const cotizaciones = useAsync(cotizacionesApi.list, []);
  const usuarios = useAsync(usuariosApi.list, []);

  const [open, setOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const [clienteID, setClienteID] = useState("");
  const [crearClienteOpen, setCrearClienteOpen] = useState(false);
  const [pagos, setPagos] = useState<PagoVenta[]>([{ metodoPagoID: "", monto: 0 }]);
  const [lineas, setLineas] = useState<LineaCalc[]>([]);
  const [productosDetalle, setProductosDetalle] = useState<Record<string, Producto>>({});
  const [cotRef, setCotRef] = useState("");
  const [cotizacionTotalObjetivo, setCotizacionTotalObjetivo] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [doc, setDoc] = useState<DocData | null>(null);

  useEffect(() => {
    let vigente = true;
    const productosPendientes = open
      ? cat.productos
      : lineas
          .map((linea) => cat.productos.find((producto) => producto.productoID === linea.productoID))
          .filter((producto): producto is Producto => Boolean(producto));
    const idsSinImpuesto = [...new Set(productosPendientes
      .filter((producto) =>
        !productosDetalle[producto.productoID] && !impuestoIDDeProducto(producto)
      )
      .map((producto) => producto.productoID))];
    if (idsSinImpuesto.length === 0) return;

    Promise.all(idsSinImpuesto.map(async (id) => [id, await productosApi.get(id)] as const))
      .then((resultados) => {
        if (!vigente) return;
        setProductosDetalle((actuales) => {
          const siguientes = { ...actuales };
          resultados.forEach(([id, producto]) => { siguientes[id] = producto; });
          return siguientes;
        });
      })
      .catch((error) => {
        if (vigente) toast.error(errorMessage(error));
      });

    return () => { vigente = false; };
  }, [open, lineas, cat.productos, productosDetalle]);

  const lineasActualizadas = useMemo(() => {
    const conImpuestoActual = lineas.map((l) => {
      const p = productosDetalle[l.productoID] ?? cat.productos.find((producto) => producto.productoID === l.productoID);
      const tasa = tasaDeImpuesto(cat.impuestos, impuestoIDDeProducto(p));
      return tasa !== undefined ? actualizarTasaLinea(l, tasa) : l;
    });
    return ajustarLineasAlTotal(conImpuestoActual, cotizacionTotalObjetivo);
  }, [lineas, productosDetalle, cat.productos, cat.impuestos, cotizacionTotalObjetivo]);
  const totales = useMemo(() => calcTotales(lineasActualizadas), [lineasActualizadas]);

  useEffect(() => {
    if (pagos.length === 1) {
      setPagos((actuales) => actuales.length === 1 && actuales[0].monto !== totales.total
        ? [{ ...actuales[0], monto: totales.total }]
        : actuales);
    }
  }, [totales.total]);

  const clienteNombre = (id: string, fallbackNombre?: string | null) => {
    if (!id) return fallbackNombre || "—";
    const found = cat.clientes.find(
      (c: any) => String(c.clienteID ?? c.clienteId ?? c.id_cliente ?? "") === id
    );
    return found?.nombreCompleto ?? (found as any)?.NombreCompleto ?? fallbackNombre ?? id;
  };

  const metodoNombre = (id: string) => {
    if (!id) return "—";
    const found = cat.metodos.find(
      (m: any) => String(m.metodoPagoID ?? m.metodoPagoId ?? m.id ?? "") === id
    );
    return found?.nombre ?? (found as any)?.Nombre ?? id;
  };

  const ctx = {
    clientes: cat.clientes,
    productos: cat.productos,
    metodos: cat.metodos,
    usuarios: usuarios.data ?? [],
  };
  const totalPagado = round2(pagos.reduce((suma, pago) => suma + pago.monto, 0));
  const saldoPorAsignar = round2(totales.total - totalPagado);

  const reset = () => {
    setClienteID("");
    setPagos([{ metodoPagoID: "", monto: 0 }]);
    setLineas([]);
    setCotRef("");
    setCotizacionTotalObjetivo(null);
  };

  const cargarCotizacion = async (id: string) => {
    setCotRef(id);
    if (!id) {
      setCotizacionTotalObjetivo(null);
      return;
    }
    try {
      const q: any = await cotizacionesApi.get(id);
      const qListado: any = (cotizaciones.data ?? []).find(
        (item: any) => String(item.cotizacionID ?? item.cotizacionId ?? item.id_cotizacion ?? "") === id
      );
      const qCliente = String(q?.clienteID ?? q?.clienteId ?? q?.id_cliente ?? "");
      const qDetalles = Array.isArray(q?.detalles) ? q.detalles : [];
      const totalDetalle = Number(q?.total);
      const qTotal =
        Number.isFinite(totalDetalle) && totalDetalle > 0
          ? totalDetalle
          : Number(qListado?.total);
      if (qCliente) setClienteID(qCliente);
      setCotizacionTotalObjetivo(Number.isFinite(qTotal) && qTotal > 0 ? qTotal : null);
      const lineasCotizacion: LineaCalc[] = qDetalles.map((d: any) => {
        const prodId = String(d?.productoID ?? d?.productoId ?? d?.id_producto ?? "");
        const p = cat.productos.find((x: any) => String(x.productoID ?? x.productoId ?? "") === prodId);
        const cantidad = Number(d?.cantidad ?? 1);
        const precioUnitario = Number(d?.precioUnitario ?? d?.precio ?? 0);
        const subtotal = Number(d?.subtotal ?? cantidad * precioUnitario);
        const bruto = cantidad * precioUnitario;
        return {
          productoID: prodId,
          codigo: p?.codigoBarras || prodId,
          descripcion: p?.nombreProducto ?? d?.descripcion ?? prodId,
          cantidad,
          precioUnitario,
          descuentoPct:
            bruto > 0 ? Math.max(0, Math.round(((bruto - subtotal) / bruto) * 10000) / 100) : 0,
          ivaPct: tasaDeImpuesto(cat.impuestos, impuestoIDDeProducto(p)) ?? Number(d?.porcentajeIVA ?? d?.iva ?? 0),
          stockDisponible: p?.stockActual,
        };
      });
      setLineas(lineasCotizacion);
      toast.success(`Cotización ${id} cargada. Revisa precios y stock antes de facturar.`);
    } catch {
      /* toast global */
    }
  };

  // Conversión cotización → venta: /ventas?cotizacion=COT-000001
  const cotParam = params.get("cotizacion");
  useEffect(() => {
    if (cotParam && !cat.loading && cat.productos.length) {
      setOpen(true);
      cargarCotizacion(cotParam);
      params.delete("cotizacion");
      setParams(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cotParam, cat.loading]);

  const errores = (): string[] => {
    const e: string[] = [];
    if (!clienteID) e.push("Selecciona un cliente.");
    if (pagos.length === 0 || pagos.some((p) => !p.metodoPagoID)) e.push("Selecciona una forma de pago para cada valor.");
    if (pagos.some((p) => p.monto <= 0)) e.push("Cada forma de pago debe tener un valor mayor que cero.");
    const totalPagado = round2(pagos.reduce((suma, p) => suma + p.monto, 0));
    if (Math.abs(totalPagado - totales.total) > 0.01) e.push("La suma de las formas de pago debe ser igual al total de la factura.");
    if (lineasActualizadas.length === 0) e.push("Agrega al menos un producto.");
    lineasActualizadas.forEach((l) => {
      const p = cat.productos.find((x: any) => String(x.productoID ?? x.productoId ?? "") === l.productoID);
      if (p && l.cantidad > p.stockActual) {
        e.push(`${l.descripcion}: pides ${l.cantidad} y hay ${p.stockActual}.`);
      }
      if (l.precioUnitario <= 0) e.push(`${l.descripcion}: precio inválido.`);
    });
    return e;
  };

  const guardar = async () => {
    const e = errores();
    if (e.length) {
      e.slice(0, 3).forEach((m) => toast.error(m));
      return;
    }
    setSaving(true);
    try {
      const [vs, ps, impuestos, productosCompletos] = await Promise.all([
        ventasApi.list(),
        productosApi.list(),
        impuestosApi.list(),
        Promise.all(lineasActualizadas.map((l) => productosApi.get(l.productoID))),
      ]);
      const lineasConTarifaActual = lineasActualizadas.map((l, index) => {
        const producto = productosCompletos[index];
        const impuestoID = impuestoIDDeProducto(producto);
        const tasa = tasaDeImpuesto(impuestos, impuestoID);
        if (tasa === undefined) throw new Error(`No se encontró la tarifa del impuesto «${impuestoID || "sin código"}» para «${l.descripcion}».`);
        return actualizarTasaLinea(l, tasa);
      });
      const lineasParaFacturar = ajustarLineasAlTotal(lineasConTarifaActual, cotizacionTotalObjetivo);
      const totalesFacturar = calcTotales(lineasParaFacturar);
      const pagosFacturar = pagos.map((p) => ({ metodoPagoID: p.metodoPagoID, monto: round2(p.monto) }));
      if (pagosFacturar.length === 1) pagosFacturar[0].monto = totalesFacturar.total;
      else if (Math.abs(round2(pagosFacturar.reduce((suma, p) => suma + p.monto, 0)) - totalesFacturar.total) > 0.01) {
        throw new Error("La tarifa de IVA actualizó el total. Ajusta las formas de pago antes de facturar.");
      }
      for (const l of lineasParaFacturar) {
        const p = ps.find((x: any) => String(x.productoID ?? x.productoId ?? "") === l.productoID);
        if (p && l.cantidad > p.stockActual) {
          throw new Error(`Stock insuficiente de «${l.descripcion}»: disponible ${p.stockActual}.`);
        }
      }
      const existingIds = (Array.isArray(vs) ? vs : []).map((v) => getFacturaId(v)).filter(Boolean);
      const facturaID = siguienteConsecutivo("FAC", existingIds);
      const venta: Venta = {
        facturaID,
        clienteID,
        usuarioID: user!.usuarioID,
        metodoPagoID: pagosFacturar[0]?.metodoPagoID ?? "",
        pagos: pagosFacturar,
        fechaVenta: new Date().toISOString(),
        codigoCUFE: null,
        resolucionDIAN: null,
        subtotal: totalesFacturar.baseGravable,
        ivaTotal: totalesFacturar.iva,
        total: totalesFacturar.total,
        estado: "COMPLETADA",
        detalles: lineasParaFacturar.map((l) => aLineaGuardada(l) as any),
      };
      await ventasApi.create(venta);
      await registrarMovimientos(
        lineasParaFacturar.map((l) => ({
          producto: ps.find((p: any) => String(p.productoID ?? p.productoId ?? "") === l.productoID)!,
          cantidad: l.cantidad,
        })),
        { motivo: `Venta ${facturaID}`, referencia: facturaID, usuarioID: user!.usuarioID }
      );
      toast.success(`Factura ${facturaID} registrada.`);
      let guardada: VentaRow = normalizeVenta(venta);
      try {
        const res = await ventasApi.get(facturaID);
        guardada = normalizeVenta({
          ...venta,
          ...res,
          pagos: getPagosVenta(res).length ? getPagosVenta(res) : venta.pagos,
        });
      } catch {
        /* imprime lo enviado */
      }
      setOpen(false);
      reset();
      ventas.reload();
      cat.reloadProductos();
      setDoc(ventaADoc(guardada, { ...ctx, productos: ps }));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const imprimir = async (v: VentaRow) => {
    const normalizada = normalizeVenta(v);
    if (normalizada.detalles?.length) {
      setDoc(ventaADoc(normalizada, ctx));
      return;
    }
    if (!normalizada.facturaID) {
      toast.error("Esta factura no tiene un número identificador válido para consultar el detalle.");
      return;
    }
    try {
      const full = await ventasApi.get(normalizada.facturaID);
      setDoc(ventaADoc(normalizeVenta(full), ctx));
    } catch {
      /* toast global */
    }
  };

  const cols: Column<VentaRow>[] = [
    {
      key: "facturaID",
      header: "Factura",
      sort: (v) => getFacturaId(v),
      render: (v) => <span className="font-medium">{getFacturaId(v) || "—"}</span>,
    },
    {
      key: "fecha",
      header: "Fecha",
      sort: (v) => getFechaVenta(v),
      render: (v) => {
        const f = getFechaVenta(v);
        return f ? fmtDateTime(f) : "—";
      },
    },
    {
      key: "cliente",
      header: "Cliente",
      render: (v) => clienteNombre(getClienteId(v), v.nombre_cliente),
    },
    {
      key: "metodo",
      header: "Forma(s) de pago",
      render: (v) => {
        const pagosVenta = getPagosVenta(v);
        return pagosVenta.length
          ? pagosVenta.map((pago) => `${metodoNombre(pago.metodoPagoID)}: ${money(pago.monto)}`).join(" · ")
          : metodoNombre(getMetodoPagoId(v));
      },
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      sort: (v) => v.total,
      render: (v) => money(v.total),
    },
    {
      key: "estado",
      header: "Estado",
      render: (v) => (
        <Badge tone={v.estado === "COMPLETADA" ? "green" : "amber"}>{v.estado}</Badge>
      ),
    },
  ];

  return (
    <div className="module-page module-sales space-y-4">
      <PageHeader
        title="Ventas y facturación"
        subtitle="Comprobantes de venta con impuestos DIAN y control de stock"
        actions={
          <button
            className={btn.primary}
            onClick={() => {
              reset();
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nueva venta
          </button>
        }
      />
      <DataTable
        rows={ventas.data}
        columns={cols}
        rowKey={(v) => getFacturaId(v) || `${getClienteId(v)}-${getFechaVenta(v)}-${v.total}`}
        loading={ventas.loading}
        error={ventas.error}
        onRetry={ventas.reload}
        searchText={(v) =>
          `${getFacturaId(v)} ${clienteNombre(getClienteId(v), v.nombre_cliente)} ${getClienteId(v)} ${v.estado}`
        }
        searchPlaceholder="Buscar por factura, cliente o NIT…"
        emptyTitle="Aún no hay ventas"
        emptyHint="Crea la primera con «Nueva venta»."
        rowActions={(v) => (
          <button className={btn.ghost} onClick={() => imprimir(v)} aria-label="Ver / imprimir">
            <Printer className="h-4 w-4" />
            <Eye className="h-4 w-4" />
          </button>
        )}
      />

      <Modal
        open={open}
        onClose={() => !saving && setOpen(false)}
        wide
        title="Nueva venta"
        footer={
          <>
            <button className={btn.secondary} disabled={saving} onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className={btn.success} disabled={saving || cat.loading} onClick={guardar}>
              {saving ? "Guardando…" : "Facturar"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Cliente *">
              <div className="flex items-center gap-2">
                <select className={inputCls} value={clienteID} onChange={(e) => setClienteID(e.target.value)}>
                  <option value="">Selecciona…</option>
                  {cat.clientes.map((c: any) => {
                    const id = String(c.clienteID ?? c.clienteId ?? c.id_cliente ?? "");
                    const nombre = c.nombreCompleto ?? c.NombreCompleto ?? id;
                    return <option key={id} value={id}>{nombre} · {id}</option>;
                  })}
                </select>
                <button type="button" className={btn.secondary} onClick={() => setCrearClienteOpen(true)}><UserPlus className="h-4 w-4" />Crear</button>
              </div>
            </Field>
            <Field label="Importar desde cotización">
              <select className={inputCls} value={cotRef} onChange={(e) => cargarCotizacion(e.target.value)}>
                <option value="">— ninguna —</option>
                {(cotizaciones.data ?? []).map((q: any) => {
                  const qId = String(q.cotizacionID ?? q.cotizacionId ?? q.id_cotizacion ?? "");
                  const qCli = String(q.clienteID ?? q.clienteId ?? q.id_cliente ?? "");
                  const qTotal = Number(q.total ?? 0);
                  return (
                    <option key={qId} value={qId}>
                      {qId} · {clienteNombre(qCli, q.nombre_cliente)} · {money(qTotal)}
                    </option>
                  );
                })}
              </select>
            </Field>
          </div>
          <section className="space-y-3 rounded-lg border border-[#e2e8f0] p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#334155]">Formas de pago *</p>
              <button
                type="button"
                className={btn.secondary}
                onClick={() => setPagos((actuales) => [
                  ...actuales,
                  {
                    metodoPagoID: "",
                    monto: Math.max(0, round2(totales.total - actuales.reduce((suma, pago) => suma + pago.monto, 0))),
                  },
                ])}
              >
                <Plus className="h-4 w-4" />Agregar forma de pago
              </button>
            </div>
            {pagos.map((pago, i) => (
              <div key={i} className="grid md:grid-cols-[1fr_1fr_auto] items-end gap-3">
                <Field label={`Forma de pago ${i + 1} *`}>
                  <select
                    className={inputCls}
                    value={pago.metodoPagoID}
                    onChange={(e) => setPagos((actuales) => actuales.map((actual, index) =>
                      index === i ? { ...actual, metodoPagoID: e.target.value } : actual
                    ))}
                  >
                    <option value="">Selecciona…</option>
                    {cat.metodos.map((m: any) => {
                      const id = String(m.metodoPagoID ?? m.metodoPagoId ?? m.id ?? "");
                      const nombre = m.nombre ?? m.Nombre ?? id;
                      return <option key={id} value={id}>{nombre}</option>;
                    })}
                  </select>
                </Field>
                <Field label="Valor aplicado *">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    className={inputCls}
                    value={pago.monto}
                    onChange={(e) => {
                      const monto = Math.max(0, Number(e.target.value) || 0);
                      setPagos((actuales) => actuales.map((actual, index) => index === i ? { ...actual, monto } : actual));
                    }}
                  />
                </Field>
                {pagos.length > 1 && (
                  <button
                    type="button"
                    className={btn.ghost}
                    aria-label={`Quitar forma de pago ${i + 1}`}
                    onClick={() => setPagos((actuales) => actuales.filter((_, index) => index !== i))}
                  >
                    <span className="text-red-600">Quitar</span>
                  </button>
                )}
              </div>
            ))}
            <p className={`text-right text-sm font-medium ${Math.abs(saldoPorAsignar) <= 0.01 ? "text-emerald-700" : "text-amber-700"}`}>
              {saldoPorAsignar > 0.01 ? `Pendiente por asignar: ${money(saldoPorAsignar)}` :
                saldoPorAsignar < -0.01 ? `Excedente: ${money(Math.abs(saldoPorAsignar))}` :
                  `Pagado: ${money(totalPagado)}`}
            </p>
          </section>
          {cat.clientes.length === 0 && !cat.loading && (
            <p className="text-xs text-[#b45309]">No hay clientes todavía. Usa «Crear» para registrar uno sin salir de la venta.</p>
          )}
          <LineItemsEditor
            modo="venta"
            precioIncluyeIVA
            lineas={lineasActualizadas}
            onChange={(nuevasLineas) => {
              setCotizacionTotalObjetivo(null);
              setLineas(nuevasLineas);
            }}
            productos={cat.productos.map((producto) =>
              productosDetalle[producto.productoID] ?? producto
            )}
            impuestos={cat.impuestos}
          />
          <TotalesBox t={totales} />
        </div>
      </Modal>

      <CrearClienteRapido
        open={crearClienteOpen}
        onClose={() => setCrearClienteOpen(false)}
        onCreated={({ id }) => { cat.reloadClientes(); setClienteID(id); }}
      />
      <PrintModal open={!!doc} onClose={() => setDoc(null)} title={doc?.numero ?? ""}>
        {doc && <DocumentoComercial d={doc} />}
      </PrintModal>
    </div>
  );
}


