import { useMemo, useState } from "react";
import { Plus, Printer, Lock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { cierresApi, egresosApi, metodosPagoApi, proveedoresApi, reconciliacionApi, usuariosApi, ventasApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Card, Field, KpiCard, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { PrintModal } from "../components/print/PrintModal";
import { CierreCajaPrint } from "../components/print/CierreCajaPrint";
import { fmtDateTime, isSameDay, money, round2 } from "../lib/format";
import { Wallet, TrendingDown, TrendingUp } from "lucide-react";
import type { CajaReconciliacion, CierreCaja, Egreso } from "../types";

export default function Tesoreria() {
  const { user } = useAuth();
  const ventas = useAsync(ventasApi.list, []); const egresos = useAsync(egresosApi.list, []); const cierres = useAsync(cierresApi.list, []);
  const metodos = useAsync(metodosPagoApi.list, []); const provs = useAsync(proveedoresApi.list, []); const usuarios = useAsync(usuariosApi.list, []);
  const [tab, setTab] = useState<"egresos" | "cierre" | "historial">("egresos");
  const [nuevo, setNuevo] = useState<{ beneficiarioID: string; concepto: string; monto: number } | null>(null); const [saving, setSaving] = useState(false);
  const [fisico, setFisico] = useState<Record<string, number>>({}); const [print, setPrint] = useState<{ c: CierreCaja; l: CajaReconciliacion[] } | null>(null);

  const hoyVentas = useMemo(() => (ventas.data ?? []).filter((v) => isSameDay(v.fechaVenta) && v.estado === "COMPLETADA" && (!user || v.usuarioID === user.usuarioID)), [ventas.data, user]);
  const hoyEgresos = useMemo(() => (egresos.data ?? []).filter((e) => isSameDay(e.fechaEgreso) && (!user || e.usuarioID === user.usuarioID)), [egresos.data, user]);
  const porMetodo = useMemo(() => { const m: Record<string, number> = {}; hoyVentas.forEach((v) => { m[v.metodoPagoID] = (m[v.metodoPagoID] ?? 0) + v.total; }); return m; }, [hoyVentas]);
  const totalVentas = round2(hoyVentas.reduce((s, v) => s + v.total, 0)); const totalEgresos = round2(hoyEgresos.reduce((s, e) => s + e.monto, 0));
  const metodoNombres = useMemo(() => Object.fromEntries((metodos.data ?? []).map((m) => [m.metodoPagoID, m.nombre])), [metodos.data]);
  const metodosIds = useMemo(() => Array.from(new Set([...(metodos.data ?? []).map((m) => m.metodoPagoID), ...Object.keys(porMetodo)])), [metodos.data, porMetodo]);
  const totalFisico = round2(metodosIds.reduce((s, id) => s + (fisico[id] ?? 0), 0));
  const diferencia = round2(totalFisico - (totalVentas - totalEgresos));
  const benef = (id: string) => provs.data?.find((p) => p.proveedorID === id)?.razonSocial ?? id;
  const cajero = (id: string) => usuarios.data?.find((u) => u.usuarioID === id)?.nombreCompleto ?? id;

  const guardarEgreso = async () => {
    if (!nuevo?.beneficiarioID) return toast.error("Selecciona el beneficiario.");
    if (!nuevo.concepto.trim()) return toast.error("Indica el concepto.");
    if (!(nuevo.monto > 0)) return toast.error("El monto debe ser mayor a 0.");
    setSaving(true);
    try { await egresosApi.create({ beneficiarioID: nuevo.beneficiarioID, usuarioID: user!.usuarioID, concepto: nuevo.concepto.trim(), monto: nuevo.monto }); toast.success("Egreso registrado."); setNuevo(null); egresos.reload(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };

  const cerrar = async () => {
    if (hoyVentas.length === 0 && hoyEgresos.length === 0) return toast.error("No hay movimientos tuyos hoy para cerrar.");
    if (metodosIds.some((id) => fisico[id] === undefined)) return toast.error("Ingresa el conteo físico de todos los métodos (0 si no hay).");
    setSaving(true);
    try {
      const d = new Date(); const p = (n: number) => String(n).padStart(2, "0");
      const cierreID = `CC-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
      const efectivoId = metodosIds.find((id) => /efectivo|cash/i.test(metodoNombres[id] ?? id));
      const cierre: CierreCaja = { cierreID, cajeroID: user!.usuarioID, fechaCierre: d.toISOString(), totalVentasSistema: totalVentas, totalEgresos, totalFisico, diferenciaGeneral: diferencia, efectivoFinal: efectivoId ? (fisico[efectivoId] ?? 0) : totalFisico, estado: "Cerrado" };
      await cierresApi.create(cierre);
      const lineas: CajaReconciliacion[] = metodosIds.map((id) => { const sis = round2(porMetodo[id] ?? 0), fis = fisico[id] ?? 0, dif = round2(fis - sis); return { cierreID, metodoPagoID: id, montoSistema: sis, montoFisico: fis, diferencia: dif, estadoLinea: Math.abs(dif) < 1 ? "Cuadrado" : dif < 0 ? "Faltante" : "Sobrante" }; });
      for (const l of lineas) await reconciliacionApi.create(l);
      toast.success(`Caja cerrada: ${cierreID}`); setFisico({}); cierres.reload(); setPrint({ c: cierre, l: lineas }); setTab("historial");
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const verCierre = async (c: CierreCaja) => { try { setPrint({ c, l: await reconciliacionApi.byCierre(c.cierreID) }); } catch { /* toast */ } };

  const egCols: Column<Egreso>[] = [
    { key: "f", header: "Fecha", sort: (e) => e.fechaEgreso, render: (e) => fmtDateTime(e.fechaEgreso) }, { key: "b", header: "Beneficiario", render: (e) => e.beneficiarioNombre || benef(e.beneficiarioID) },
    { key: "c", header: "Concepto" }, { key: "u", header: "Registró", render: (e) => cajero(e.usuarioID) }, { key: "m", header: "Monto", align: "right", sort: (e) => e.monto, render: (e) => money(e.monto) }];
  const ciCols: Column<CierreCaja>[] = [
    { key: "id", header: "Cierre", sort: (c) => c.cierreID, render: (c) => <b>{c.cierreID}</b> }, { key: "f", header: "Fecha", sort: (c) => c.fechaCierre, render: (c) => fmtDateTime(c.fechaCierre) }, { key: "c", header: "Cajero", render: (c) => cajero(c.cajeroID) },
    { key: "v", header: "Ventas", align: "right", render: (c) => money(c.totalVentasSistema) }, { key: "e", header: "Egresos", align: "right", render: (c) => money(c.totalEgresos) },
    { key: "d", header: "Diferencia", align: "right", render: (c) => <Badge tone={Math.abs(c.diferenciaGeneral) < 1 ? "green" : "red"}>{money(c.diferenciaGeneral)}</Badge> }];

  return (
    <div className="space-y-4">
      <PageHeader title="Tesorería y caja" subtitle="Egresos, arqueo y cierre de caja del día" />
      <div className="grid sm:grid-cols-3 gap-3">
        <KpiCard label="Ventas de hoy (tuyas)" value={money(totalVentas)} icon={<TrendingUp className="h-5 w-5" />} tone="green" hint={`${hoyVentas.length} factura(s)`} />
        <KpiCard label="Egresos de hoy (tuyos)" value={money(totalEgresos)} icon={<TrendingDown className="h-5 w-5" />} tone="red" />
        <KpiCard label="Efectivo esperado en caja" value={money(totalVentas - totalEgresos)} icon={<Wallet className="h-5 w-5" />} />
      </div>
      <div className="flex gap-1 border-b border-[#e2e8f0] no-print">{([["egresos", "Egresos"], ["cierre", "Cierre de caja"], ["historial", "Historial de cierres"]] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm border-b-2 -mb-px ${tab === k ? "border-[#1E3A8A] text-[#1E3A8A] font-medium" : "border-transparent text-[#64748b]"}`}>{l}</button>)}</div>

      {tab === "egresos" && <DataTable rows={egresos.data} columns={egCols} rowKey={(e) => String(e.egresoID)} loading={egresos.loading} error={egresos.error} onRetry={egresos.reload} searchText={(e) => `${e.concepto} ${benef(e.beneficiarioID)}`} emptyTitle="Sin egresos"
        toolbar={<button className={btn.primary} onClick={() => setNuevo({ beneficiarioID: "", concepto: "", monto: 0 })}><Plus className="h-4 w-4" />Nuevo egreso</button>} />}

      {tab === "cierre" && (
        <Card className="p-5 space-y-4">
          <p className="text-sm text-[#64748b]">Los valores «según sistema» salen de tus ventas completadas hoy. Ingresa lo contado físicamente por método de pago.</p>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-[#f8fafc] text-[#475569]"><tr>{["Método", "Según sistema", "Conteo físico", "Diferencia"].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#f1f5f9]">{metodosIds.map((id) => { const sis = porMetodo[id] ?? 0; const f = fisico[id]; const dif = f === undefined ? null : round2(f - sis);
              return <tr key={id}><td className="px-3 py-2">{metodoNombres[id] ?? id}</td><td className="px-3 py-2">{money(sis)}</td><td className="px-3 py-2 w-48"><input type="number" min={0} className={inputCls} value={f ?? ""} onChange={(e) => setFisico({ ...fisico, [id]: e.target.value === "" ? (undefined as any) : Math.max(0, Number(e.target.value)) })} aria-label={`Conteo ${metodoNombres[id] ?? id}`} /></td>
                <td className="px-3 py-2">{dif === null ? "—" : <Badge tone={Math.abs(dif) < 1 ? "green" : "red"}>{money(dif)}</Badge>}</td></tr>; })}</tbody></table></div>
          <div className="text-right space-y-1 text-sm"><p>Ventas − egresos: <b>{money(totalVentas - totalEgresos)}</b></p><p>Conteo físico total: <b>{money(totalFisico)}</b></p><p>Diferencia general: <b className={Math.abs(diferencia) < 1 ? "text-emerald-600" : "text-red-600"}>{money(diferencia)}</b></p></div>
          <div className="flex justify-end"><button className={btn.primary} onClick={cerrar} disabled={saving}><Lock className="h-4 w-4" />{saving ? "Cerrando…" : "Cerrar caja"}</button></div>
        </Card>)}

      {tab === "historial" && <DataTable rows={cierres.data} columns={ciCols} rowKey={(c) => c.cierreID} loading={cierres.loading} error={cierres.error} onRetry={cierres.reload} searchText={(c) => `${c.cierreID} ${cajero(c.cajeroID)}`} emptyTitle="Sin cierres"
        rowActions={(c) => <button className={btn.ghost} onClick={() => verCierre(c)} title="Imprimir arqueo"><Printer className="h-4 w-4" /></button>} />}

      <Modal open={!!nuevo} onClose={() => !saving && setNuevo(null)} title="Nuevo egreso" footer={<><button className={btn.secondary} onClick={() => setNuevo(null)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardarEgreso} disabled={saving}>{saving ? "Guardando…" : "Registrar"}</button></>}>
        {nuevo && <div className="space-y-3">
          <Field label="Beneficiario (proveedor) *"><select className={inputCls} value={nuevo.beneficiarioID} onChange={(e) => setNuevo({ ...nuevo, beneficiarioID: e.target.value })}><option value="">Selecciona…</option>{(provs.data ?? []).map((p) => <option key={p.proveedorID} value={p.proveedorID}>{p.razonSocial}</option>)}</select></Field>
          <Field label="Concepto *"><input className={inputCls} value={nuevo.concepto} onChange={(e) => setNuevo({ ...nuevo, concepto: e.target.value })} /></Field>
          <Field label="Monto *"><input type="number" min={0} className={inputCls} value={nuevo.monto || ""} onChange={(e) => setNuevo({ ...nuevo, monto: Number(e.target.value) })} /></Field></div>}
      </Modal>
      <PrintModal open={!!print} onClose={() => setPrint(null)} title={print?.c.cierreID ?? ""}>{print && <CierreCajaPrint cierre={print.c} lineas={print.l} cajero={cajero(print.c.cajeroID)} metodos={metodoNombres} />}</PrintModal>
    </div>
  );
}
