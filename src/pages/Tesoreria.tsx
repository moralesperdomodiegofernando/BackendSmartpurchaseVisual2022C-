import { useMemo, useState } from "react";
import { CalendarDays, FileText, Lock, Plus, Printer, Search, Wallet, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { beneficiariosApi, cierresApi, egresosApi, metodosPagoApi, reconciliacionApi, usuariosApi, ventasApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Card, Field, KpiCard, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { PrintModal } from "../components/print/PrintModal";
import { CierreCajaPrint } from "../components/print/CierreCajaPrint";
import { EgresosPrint } from "../components/print/EgresosPrint";
import { HistorialCierresPrint } from "../components/print/HistorialCierresPrint";
import { fmtDate, fmtDateTime, isSameDay, money, round2 } from "../lib/format";
import type { CajaReconciliacion, CierreCaja, Egreso, PagoVenta, Venta } from "../types";

type TesoreriaPrint =
  | { tipo: "egresos"; egresos: Egreso[]; desde: string; hasta: string; comprobante?: boolean }
  | { tipo: "cierre"; cierre: CierreCaja; lineas: CajaReconciliacion[] }
  | { tipo: "historial"; cierres: CierreCaja[]; desde: string; hasta: string };

function fechaLocalParaApi(fecha: Date): string {
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}T${pad(fecha.getHours())}:${pad(fecha.getMinutes())}:${pad(fecha.getSeconds())}.${pad(fecha.getMilliseconds(), 3)}`;
}

function dentroDelPeriodo(fecha: string, desde: string, hasta: string): boolean {
  const instante = new Date(fecha).getTime();
  if (!Number.isFinite(instante)) return !desde && !hasta;
  if (desde && instante < new Date(`${desde}T00:00:00`).getTime()) return false;
  if (hasta) {
    const finExclusivo = new Date(`${hasta}T00:00:00`);
    finExclusivo.setDate(finExclusivo.getDate() + 1);
    if (instante >= finExclusivo.getTime()) return false;
  }
  return true;
}

const normalizarBusqueda = (value: string) => value.trim().toLocaleLowerCase("es-CO");

function normalizarVentaTesoreria(venta: Venta): Venta {
  const raw = venta as unknown as Record<string, unknown>;
  const fecha = raw.fechaVenta ?? raw.fechaVentaStr ?? raw.fecha ?? raw.FechaVenta ?? raw.FechaVentaStr;
  const metodo = raw.metodoPagoID ?? raw.metodoPagoId ?? raw.metodoPago ?? raw.MetodoPagoID ?? "";
  const pagosRaw = raw.pagos ?? raw.Pagos;
  const pagos: PagoVenta[] = Array.isArray(pagosRaw)
    ? pagosRaw.map((item) => {
      const pago = item && typeof item === "object" ? item as Record<string, unknown> : {};
      return {
        metodoPagoID: String(pago.metodoPagoID ?? pago.metodoPagoId ?? pago.metodo ?? pago.Metodo ?? ""),
        monto: Number(pago.monto ?? pago.Monto ?? 0),
      };
    }).filter((pago) => pago.metodoPagoID && Number.isFinite(pago.monto) && pago.monto > 0)
    : [];
  return {
    ...venta,
    usuarioID: String(raw.usuarioID ?? raw.UsuarioID ?? ""),
    metodoPagoID: String(metodo),
    fechaVenta: String(fecha ?? ""),
    total: Number(raw.total ?? raw.Total ?? 0),
    estado: String(raw.estado ?? raw.Estado ?? ""),
    pagos,
  };
}

export default function Tesoreria() {
  const { user } = useAuth();
  const ventas = useAsync(async () => (await ventasApi.list()).map(normalizarVentaTesoreria), []);
  const egresos = useAsync(egresosApi.list, []);
  const cierres = useAsync(cierresApi.list, []);
  const metodos = useAsync(metodosPagoApi.list, []);
  const beneficiarios = useAsync(beneficiariosApi.list, []);
  const usuarios = useAsync(usuariosApi.list, []);
  const [tab, setTab] = useState<"egresos" | "cierre" | "historial">("egresos");
  const [nuevo, setNuevo] = useState<{ beneficiarioID: string; concepto: string; monto: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [fisico, setFisico] = useState<Record<string, number | undefined>>({});
  const [printDoc, setPrintDoc] = useState<TesoreriaPrint | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [beneficiarioFiltro, setBeneficiarioFiltro] = useState("");
  const [busquedaEgresos, setBusquedaEgresos] = useState("");
  const [busquedaCierres, setBusquedaCierres] = useState("");

  const ventasHoy = useMemo(
    () => (ventas.data ?? []).filter((venta) =>
      isSameDay(venta.fechaVenta) &&
      String(venta.estado).trim().toLocaleUpperCase("es-CO") === "COMPLETADA" &&
      (!user || venta.usuarioID === user.usuarioID)
    ),
    [ventas.data, user],
  );
  const egresosHoy = useMemo(
    () => (egresos.data ?? []).filter((egreso) =>
      isSameDay(egreso.fechaEgreso) && (!user || egreso.usuarioID === user.usuarioID)
    ),
    [egresos.data, user],
  );
  const ventasPorMetodo = useMemo(() => {
    const totales: Record<string, number> = {};
    const listaMetodos = metodos.data ?? [];
    const sumar = (metodoID: string, monto: number) => {
      if (metodoID && Number.isFinite(monto)) totales[metodoID] = round2((totales[metodoID] ?? 0) + monto);
    };
    const resolverMetodo = (metodoIngresado: string, fallback: string) => {
      const metodoNormalizado = normalizarBusqueda(metodoIngresado);
      return listaMetodos.find((item) =>
        normalizarBusqueda(item.metodoPagoID) === metodoNormalizado ||
        normalizarBusqueda(item.nombre) === metodoNormalizado
      )?.metodoPagoID ?? fallback;
    };

    ventasHoy.forEach((venta) => {
      const pagos = (venta.pagos ?? []).filter((pago) => Number.isFinite(pago.monto) && pago.monto > 0);
      if (!pagos.length) {
        sumar(resolverMetodo(venta.metodoPagoID, venta.metodoPagoID), venta.total);
        return;
      }

      pagos.forEach((pago) => {
        const metodoIngresado = (pago as typeof pago & { metodo?: string }).metodo ?? pago.metodoPagoID;
        sumar(resolverMetodo(metodoIngresado, venta.metodoPagoID), pago.monto);
      });
    });

    return totales;
  }, [ventasHoy, metodos.data]);

  const totalVentas = round2(ventasHoy.reduce((sum, venta) => sum + venta.total, 0));
  const totalEgresos = round2(egresosHoy.reduce((sum, egreso) => sum + egreso.monto, 0));
  const metodoNombres = useMemo(() => Object.fromEntries((metodos.data ?? []).map((metodo) => [metodo.metodoPagoID, metodo.nombre])), [metodos.data]);
  const metodosIds = useMemo(
    () => Array.from(new Set([...(metodos.data ?? []).map((metodo) => metodo.metodoPagoID), ...Object.keys(ventasPorMetodo)])),
    [metodos.data, ventasPorMetodo],
  );
  const efectivoID = metodosIds.find((id) => /efectivo|cash/i.test(metodoNombres[id] ?? id));
  const totalFisico = round2(metodosIds.reduce((sum, id) => sum + (fisico[id] ?? 0), 0));
  const diferencia = round2(totalFisico - (totalVentas - totalEgresos));
  const efectivoEsperado = efectivoID ? round2((ventasPorMetodo[efectivoID] ?? 0) - totalEgresos) : null;
  const ventasDistribuidas = round2(Object.values(ventasPorMetodo).reduce((sum, monto) => sum + monto, 0));
  const metodosDesconocidos = Object.keys(ventasPorMetodo).filter((id) => !(metodos.data ?? []).some((metodo) => metodo.metodoPagoID === id));
  const distribucionInvalida = metodosDesconocidos.length > 0 || Math.abs(ventasDistribuidas - totalVentas) >= 0.01;

  const nombresBeneficiarios = useMemo(
    () => Object.fromEntries((beneficiarios.data ?? []).map((item) => [item.beneficiarioID, item.nombreCompleto])),
    [beneficiarios.data],
  );
  const nombresUsuarios = useMemo(
    () => Object.fromEntries((usuarios.data ?? []).map((item) => [item.usuarioID, item.nombreCompleto])),
    [usuarios.data],
  );
  const nombreBeneficiario = (id: string) => nombresBeneficiarios[id] ?? id;
  const nombreUsuario = (id: string) => nombresUsuarios[id] ?? id;

  const egresosFiltrados = useMemo(() => {
    const query = normalizarBusqueda(busquedaEgresos);
    return (egresos.data ?? []).filter((egreso) => {
      if (!dentroDelPeriodo(egreso.fechaEgreso, desde, hasta)) return false;
      if (beneficiarioFiltro && egreso.beneficiarioID !== beneficiarioFiltro) return false;
      if (!query) return true;
      return [
        `EG-${String(egreso.egresoID).padStart(6, "0")}`,
        egreso.concepto,
        nombreBeneficiario(egreso.beneficiarioID),
        egreso.beneficiarioID,
        nombreUsuario(egreso.usuarioID),
      ].some((value) => normalizarBusqueda(value).includes(query));
    });
  }, [egresos.data, desde, hasta, beneficiarioFiltro, busquedaEgresos, nombresBeneficiarios, nombresUsuarios]);
  const cierresFiltrados = useMemo(() => {
    const query = normalizarBusqueda(busquedaCierres);
    return (cierres.data ?? []).filter((cierre) =>
      dentroDelPeriodo(cierre.fechaCierre, desde, hasta) &&
      (!query || normalizarBusqueda(`${cierre.cierreID} ${nombreUsuario(cierre.cajeroID)}`).includes(query))
    );
  }, [cierres.data, desde, hasta, busquedaCierres, nombresUsuarios]);

  const guardarEgreso = async () => {
    if (!nuevo?.beneficiarioID) return toast.error("Selecciona el beneficiario.");
    if (!beneficiarios.data?.some((item) => item.beneficiarioID === nuevo.beneficiarioID)) return toast.error("El beneficiario seleccionado ya no está disponible.");
    if (!nuevo.concepto.trim()) return toast.error("Indica el concepto del egreso.");
    if (nuevo.concepto.trim().length > 250) return toast.error("El concepto no puede superar 250 caracteres.");
    if (!Number.isFinite(nuevo.monto) || nuevo.monto <= 0) return toast.error("El monto debe ser mayor a cero.");
    if (!user?.usuarioID) return toast.error("No se pudo identificar al usuario que registra el egreso.");

    setSaving(true);
    try {
      await egresosApi.create({
        beneficiarioID: nuevo.beneficiarioID,
        usuarioID: user.usuarioID,
        concepto: nuevo.concepto.trim(),
        monto: round2(nuevo.monto),
        fechaEgreso: fechaLocalParaApi(new Date()),
      });
      toast.success("Egreso registrado.");
      setNuevo(null);
      egresos.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const cerrarCaja = async () => {
    if (!user?.usuarioID) return toast.error("No se pudo identificar al cajero.");
    if (ventas.loading || egresos.loading || metodos.loading) return toast.error("Espera a que terminen de cargar las ventas, egresos y métodos de pago.");
    if (ventas.error || egresos.error || metodos.error) return toast.error("No se pudo cargar la información completa para cerrar caja.");
    if (!metodosIds.length) return toast.error("Configura al menos un método de pago antes de cerrar la caja.");
    if (!ventasHoy.length && !egresosHoy.length) return toast.error("No hay movimientos tuyos hoy para cerrar.");
    if (distribucionInvalida) return toast.error("Las formas de pago de las ventas no coinciden con el catálogo o con el total vendido. Corrige esos datos antes de cerrar.");
    if (metodosIds.some((id) => fisico[id] === undefined || !Number.isFinite(fisico[id]))) {
      return toast.error("Ingresa el conteo físico de todos los métodos (0 si no hay).");
    }
    if (totalEgresos > 0 && !efectivoID) {
      return toast.error("Configura un método de pago llamado Efectivo o Cash para descontar los egresos del arqueo.");
    }

    setSaving(true);
    try {
      const ahora = new Date();
      const pad = (value: number, length = 2) => String(value).padStart(length, "0");
      const cierreID = `CC-${ahora.getFullYear()}${pad(ahora.getMonth() + 1)}${pad(ahora.getDate())}-${pad(ahora.getHours())}${pad(ahora.getMinutes())}${pad(ahora.getSeconds())}${pad(ahora.getMilliseconds(), 3)}`;
      const lineas: CajaReconciliacion[] = metodosIds.map((metodoPagoID) => {
        const montoSistema = round2((ventasPorMetodo[metodoPagoID] ?? 0) - (metodoPagoID === efectivoID ? totalEgresos : 0));
        const montoFisico = round2(fisico[metodoPagoID] ?? 0);
        const diferenciaMetodo = round2(montoFisico - montoSistema);
        return {
          cierreID,
          metodoPagoID,
          montoSistema,
          montoFisico,
          diferencia: diferenciaMetodo,
          estadoLinea: Math.abs(diferenciaMetodo) < 0.01 ? "Cuadrado" : diferenciaMetodo < 0 ? "Faltante" : "Sobrante",
        };
      });
      const cierre: CierreCaja = {
        cierreID,
        cajeroID: user.usuarioID,
        fechaCierre: fechaLocalParaApi(ahora),
        totalVentasSistema: totalVentas,
        totalEgresos,
        totalFisico,
        diferenciaGeneral: diferencia,
        efectivoFinal: efectivoID ? (fisico[efectivoID] ?? 0) : totalFisico,
        estado: "Cerrado",
        detalles: lineas,
      };

      await cierresApi.create(cierre);
      toast.success(`Caja cerrada: ${cierreID}`);
      setFisico({});
      cierres.reload();
      setPrintDoc({ tipo: "cierre", cierre, lineas });
      setTab("historial");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const verCierre = async (cierre: CierreCaja) => {
    try {
      const lineas = await reconciliacionApi.byCierre(cierre.cierreID);
      setPrintDoc({ tipo: "cierre", cierre, lineas });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const egresoCols: Column<Egreso>[] = [
    { key: "id", header: "N.º", sort: (item) => item.egresoID, render: (item) => `EG-${String(item.egresoID).padStart(6, "0")}` },
    { key: "fecha", header: "Fecha", sort: (item) => item.fechaEgreso, render: (item) => fmtDateTime(item.fechaEgreso) },
    { key: "beneficiario", header: "Beneficiario", render: (item) => item.beneficiarioNombre || nombreBeneficiario(item.beneficiarioID) },
    { key: "concepto", header: "Concepto" },
    { key: "usuario", header: "Registró", render: (item) => nombreUsuario(item.usuarioID) },
    { key: "monto", header: "Monto", align: "right", sort: (item) => item.monto, render: (item) => money(item.monto) },
  ];
  const cierreCols: Column<CierreCaja>[] = [
    { key: "id", header: "Cierre", sort: (item) => item.cierreID, render: (item) => <b>{item.cierreID}</b> },
    { key: "fecha", header: "Fecha", sort: (item) => item.fechaCierre, render: (item) => fmtDateTime(item.fechaCierre) },
    { key: "cajero", header: "Cajero", render: (item) => nombreUsuario(item.cajeroID) },
    { key: "ventas", header: "Ventas", align: "right", render: (item) => money(item.totalVentasSistema) },
    { key: "egresos", header: "Egresos", align: "right", render: (item) => money(item.totalEgresos) },
    { key: "fisico", header: "Físico", align: "right", render: (item) => money(item.totalFisico) },
    { key: "diferencia", header: "Diferencia", align: "right", render: (item) => <Badge tone={Math.abs(item.diferenciaGeneral) < 0.01 ? "green" : "red"}>{money(item.diferenciaGeneral)}</Badge> },
  ];

  const cerrarPrintModal = () => setPrintDoc(null);
  const tituloImpresion = printDoc?.tipo === "cierre"
    ? `Cierre ${printDoc.cierre.cierreID}`
    : printDoc?.tipo === "historial"
      ? "Historial de cierres"
      : printDoc?.tipo === "egresos"
        ? printDoc.comprobante ? "Comprobante de egreso" : "Reporte de egresos"
        : "";

  return (
    <div className="space-y-4">
      <PageHeader title="Tesorería y caja" subtitle="Control de egresos, arqueo y cierres con trazabilidad" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Ventas completadas de hoy" value={money(totalVentas)} icon={<TrendingUp className="h-5 w-5" />} tone="green" hint={`${ventasHoy.length} factura(s)`} />
        <KpiCard label="Egresos registrados hoy" value={money(totalEgresos)} icon={<TrendingDown className="h-5 w-5" />} tone="red" hint={`${egresosHoy.length} movimiento(s)`} />
        <KpiCard label="Neto esperado total" value={money(totalVentas - totalEgresos)} icon={<Wallet className="h-5 w-5" />} hint="Ventas menos egresos" />
        <KpiCard label="Efectivo esperado" value={efectivoEsperado === null ? "Sin método configurado" : money(efectivoEsperado)} icon={<Wallet className="h-5 w-5" />} hint="Ventas en efectivo menos egresos" />
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-[#e2e8f0] no-print">
        {([["egresos", "Egresos"], ["cierre", "Cierre de caja"], ["historial", "Historial de cierres"]] as const).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm ${tab === key ? "border-[#1E3A8A] font-medium text-[#1E3A8A]" : "border-transparent text-[#64748b]"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "egresos" && (
        <>
        {beneficiarios.error && (
          <div className="flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <span>No se pudo cargar el catálogo de beneficiarios: {beneficiarios.error}</span>
            <button className={btn.secondary} onClick={beneficiarios.reload}>Reintentar</button>
          </div>
        )}
        {!beneficiarios.loading && !beneficiarios.error && !beneficiarios.data?.length && (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">No hay beneficiarios registrados. Añade beneficiarios antes de registrar egresos.</p>
        )}
        <DataTable
          rows={egresos.data === null ? null : egresosFiltrados}
          columns={egresoCols}
          rowKey={(item) => String(item.egresoID)}
          loading={egresos.loading}
          error={egresos.error}
          onRetry={egresos.reload}
          emptyTitle="Sin egresos"
          emptyHint="No hay egresos que coincidan con los filtros seleccionados."
          filters={
            <div className="grid flex-1 grid-cols-2 gap-2 xl:grid-cols-4">
              <label className="text-xs text-[#64748b]">Desde<input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} className={inputCls} /></label>
              <label className="text-xs text-[#64748b]">Hasta<input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} className={inputCls} /></label>
              <label className="text-xs text-[#64748b]">Beneficiario
                <select value={beneficiarioFiltro} onChange={(event) => setBeneficiarioFiltro(event.target.value)} className={inputCls}>
                  <option value="">Todos</option>
                  {(beneficiarios.data ?? []).map((item) => <option key={item.beneficiarioID} value={item.beneficiarioID}>{item.nombreCompleto}</option>)}
                </select>
              </label>
              <label className="text-xs text-[#64748b]"><span className="flex items-center gap-1"><Search className="h-3 w-3" />Buscar</span>
                <input value={busquedaEgresos} onChange={(event) => setBusquedaEgresos(event.target.value)} placeholder="Concepto, N.º o usuario" className={inputCls} />
              </label>
            </div>
          }
          toolbar={
            <div className="flex shrink-0 gap-2">
              <button className={btn.secondary} onClick={() => setPrintDoc({ tipo: "egresos", egresos: egresosFiltrados, desde, hasta })} disabled={!egresosFiltrados.length}>
                <Printer className="h-4 w-4" />PDF
              </button>
              <button className={btn.primary} onClick={() => setNuevo({ beneficiarioID: "", concepto: "", monto: 0 })} disabled={beneficiarios.loading || !!beneficiarios.error || !beneficiarios.data?.length}>
                <Plus className="h-4 w-4" />Nuevo egreso
              </button>
            </div>
          }
          rowActions={(item) => (
            <button className={btn.ghost} onClick={() => setPrintDoc({ tipo: "egresos", egresos: [item], desde: "", hasta: "", comprobante: true })} title="Imprimir comprobante de egreso" aria-label={`Imprimir egreso ${item.egresoID}`}>
              <Printer className="h-4 w-4" />
            </button>
          )}
        />
        </>
      )}

      {tab === "cierre" && (
        <Card className="space-y-4 p-5">
          <div className="flex items-start gap-3 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-950">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" />
            <p>El arqueo incluye tus ventas completadas y tus egresos de hoy. Los egresos se descuentan del efectivo esperado y el cierre guarda cabecera y detalle en una sola transacción.</p>
          </div>
          {!metodos.loading && !metodos.error && !metodosIds.length && (
            <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">No hay métodos de pago configurados para hacer el arqueo.</p>
          )}
          {metodos.error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{metodos.error}</p>}
          {(ventas.error || egresos.error) && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <span>No se pudo cargar toda la información financiera; vuelve a intentarlo antes de cerrar.</span>
              <button className={btn.secondary} onClick={() => { ventas.reload(); egresos.reload(); }}>Reintentar</button>
            </div>
          )}
          {distribucionInvalida && !ventas.error && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Las formas de pago asociadas a las ventas no coinciden con el catálogo o con su total. El cierre se habilitará al corregirlo.</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#f8fafc] text-[#475569]">
                <tr>{["Método", "Según sistema", "Conteo físico", "Diferencia"].map((header) => <th key={header} className="px-3 py-2 text-left font-medium">{header}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {metodosIds.map((id) => {
                  const montoSistema = round2((ventasPorMetodo[id] ?? 0) - (id === efectivoID ? totalEgresos : 0));
                  const montoFisico = fisico[id];
                  const diferenciaMetodo = montoFisico === undefined ? null : round2(montoFisico - montoSistema);
                  return (
                    <tr key={id}>
                      <td className="px-3 py-2">{metodoNombres[id] ?? id}</td>
                      <td className="px-3 py-2">{money(montoSistema)}</td>
                      <td className="w-48 px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          className={inputCls}
                          value={montoFisico ?? ""}
                          onChange={(event) => {
                            const raw = event.target.value;
                            const value = raw === "" ? undefined : Number(raw);
                            setFisico((current) => ({ ...current, [id]: value === undefined || (Number.isFinite(value) && value >= 0) ? value : undefined }));
                          }}
                          aria-label={`Conteo ${metodoNombres[id] ?? id}`}
                        />
                      </td>
                      <td className="px-3 py-2">
                        {diferenciaMetodo === null ? "—" : <Badge tone={Math.abs(diferenciaMetodo) < 0.01 ? "green" : "red"}>{money(diferenciaMetodo)}</Badge>}
                      </td>
                    </tr>
                  );
                })}
                {!metodosIds.length && <tr><td colSpan={4} className="px-3 py-8 text-center text-[#64748b]">Configura métodos de pago para iniciar el cierre.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 border-t border-[#e2e8f0] pt-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <Summary label="Ventas del sistema" value={money(totalVentas)} />
            <Summary label="Egresos" value={money(totalEgresos)} />
            <Summary label="Conteo físico" value={money(totalFisico)} />
            <Summary label="Diferencia general" value={money(diferencia)} emphasized={Math.abs(diferencia) >= 0.01} />
          </div>
          <div className="flex justify-end">
            <button className={btn.primary} onClick={cerrarCaja} disabled={saving || ventas.loading || egresos.loading || metodos.loading || !!ventas.error || !!egresos.error || !!metodos.error || distribucionInvalida || !metodosIds.length}>
              <Lock className="h-4 w-4" />{saving ? "Cerrando…" : "Cerrar caja e imprimir"}
            </button>
          </div>
        </Card>
      )}

      {tab === "historial" && (
        <DataTable
          rows={cierres.data === null ? null : cierresFiltrados}
          columns={cierreCols}
          rowKey={(item) => item.cierreID}
          loading={cierres.loading}
          error={cierres.error}
          onRetry={cierres.reload}
          emptyTitle="Sin cierres"
          emptyHint="No hay cierres que coincidan con el período y la búsqueda."
          filters={
            <div className="grid flex-1 grid-cols-2 gap-2 xl:grid-cols-3">
              <label className="text-xs text-[#64748b]">Desde<input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} className={inputCls} /></label>
              <label className="text-xs text-[#64748b]">Hasta<input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} className={inputCls} /></label>
              <label className="text-xs text-[#64748b]"><span className="flex items-center gap-1"><Search className="h-3 w-3" />Buscar</span>
                <input value={busquedaCierres} onChange={(event) => setBusquedaCierres(event.target.value)} placeholder="N.º de cierre o cajero" className={inputCls} />
              </label>
            </div>
          }
          toolbar={
            <button className={btn.secondary} onClick={() => setPrintDoc({ tipo: "historial", cierres: cierresFiltrados, desde, hasta })} disabled={!cierresFiltrados.length}>
              <FileText className="h-4 w-4" />Historial PDF
            </button>
          }
          rowActions={(cierre) => (
            <button className={btn.ghost} onClick={() => void verCierre(cierre)} title="Imprimir arqueo de este cierre" aria-label={`Imprimir cierre ${cierre.cierreID}`}>
              <Printer className="h-4 w-4" />
            </button>
          )}
        />
      )}

      <Modal
        open={!!nuevo}
        onClose={() => !saving && setNuevo(null)}
        title="Registrar egreso"
        footer={
          <>
            <button className={btn.secondary} onClick={() => setNuevo(null)} disabled={saving}>Cancelar</button>
            <button className={btn.primary} onClick={guardarEgreso} disabled={saving || beneficiarios.loading || !!beneficiarios.error}>
              {saving ? "Guardando…" : "Registrar egreso"}
            </button>
          </>
        }
      >
        {nuevo && (
          <div className="space-y-3">
            {beneficiarios.error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">No se pudo cargar el catálogo de beneficiarios: {beneficiarios.error}</p>}
            <Field label="Beneficiario *">
              <select value={nuevo.beneficiarioID} onChange={(event) => setNuevo({ ...nuevo, beneficiarioID: event.target.value })} className={inputCls} disabled={beneficiarios.loading || !!beneficiarios.error}>
                <option value="">Selecciona un beneficiario…</option>
                {(beneficiarios.data ?? []).map((item) => <option key={item.beneficiarioID} value={item.beneficiarioID}>{item.nombreCompleto} · {item.tipoBeneficiario}</option>)}
              </select>
            </Field>
            <Field label="Concepto *">
              <input value={nuevo.concepto} onChange={(event) => setNuevo({ ...nuevo, concepto: event.target.value })} maxLength={250} className={inputCls} placeholder="Describe el motivo del egreso" />
            </Field>
            <Field label="Monto *">
              <input type="number" min={0.01} step="0.01" value={nuevo.monto || ""} onChange={(event) => setNuevo({ ...nuevo, monto: event.target.value === "" ? 0 : Number(event.target.value) })} className={inputCls} />
            </Field>
          </div>
        )}
      </Modal>

      <PrintModal open={!!printDoc} onClose={cerrarPrintModal} title={tituloImpresion}>
        {printDoc?.tipo === "egresos" && (
          <EgresosPrint
            egresos={printDoc.egresos}
            beneficiarios={nombresBeneficiarios}
            usuarios={nombresUsuarios}
            desde={printDoc.desde}
            hasta={printDoc.hasta}
            comprobante={printDoc.comprobante}
          />
        )}
        {printDoc?.tipo === "cierre" && (
          <CierreCajaPrint cierre={printDoc.cierre} lineas={printDoc.lineas} cajero={nombreUsuario(printDoc.cierre.cajeroID)} metodos={metodoNombres} />
        )}
        {printDoc?.tipo === "historial" && (
          <HistorialCierresPrint cierres={printDoc.cierres} cajeros={nombresUsuarios} desde={printDoc.desde} hasta={printDoc.hasta} />
        )}
      </PrintModal>
    </div>
  );
}

function Summary({ label, value, emphasized = false }: { label: string; value: string; emphasized?: boolean }) {
  return <div><p className="text-xs text-[#64748b]">{label}</p><p className={`font-semibold ${emphasized ? "text-red-600" : "text-[#1e293b]"}`}>{value}</p></div>;
}
