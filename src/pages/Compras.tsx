import { useMemo, useState } from "react";
import { PackageCheck, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { ordenesApi, usuariosApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { FRONTEND_WRITES_KARDEX, registrarMovimientos } from "../services/inventario";
import { useCatalogs } from "../components/common/useCatalogs";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Field, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { LineItemsEditor, TotalesBox } from "../components/common/LineItemsEditor";
import { PrintModal } from "../components/print/PrintModal";
import { DocumentoComercial, type DocData } from "../components/print/DocumentoComercial";
import { calcLinea, calcTotales, type LineaCalc } from "../lib/totals";
import { siguienteConsecutivo } from "../lib/consecutivo";
import { fmtDate, money } from "../lib/format";
import { ordenADoc } from "../lib/docs";
import type { OrdenCompra } from "../types";

const tone = (e: string) => (e === "Recibida" ? "green" : e === "Anulada" ? "red" : "amber");

export default function Compras() {
  const { user } = useAuth();
  const cat = useCatalogs();
  const lista = useAsync(ordenesApi.list, []);
  const usuarios = useAsync(usuariosApi.list, []);
  const [open, setOpen] = useState(false); const [proveedorID, setProveedorID] = useState(""); const [lineas, setLineas] = useState<LineaCalc[]>([]);
  const [saving, setSaving] = useState(false); const [doc, setDoc] = useState<DocData | null>(null);
  const [recibir, setRecibir] = useState<OrdenCompra | null>(null); const [estado, setEstado] = useState("");
  const totales = useMemo(() => calcTotales(lineas), [lineas]);
  const prov = (id: string) => cat.proveedores.find((p) => p.proveedorID === id)?.razonSocial ?? id;
  const ctx = { proveedores: cat.proveedores, productos: cat.productos, impuestos: cat.impuestos, usuarios: usuarios.data ?? [] };

  const guardar = async () => {
    if (!proveedorID) return toast.error("Selecciona un proveedor.");
    if (!lineas.length) return toast.error("Agrega al menos un producto.");
    if (lineas.some((l) => l.precioUnitario <= 0)) return toast.error("Hay líneas con costo 0.");
    setSaving(true);
    try {
      const id = siguienteConsecutivo("OC", (await ordenesApi.list()).map((o) => o.ordenCompraID));
      // totalLinea incluye IVA (ver lib/docs.ts → ordenADoc); el descuento queda implícito en cant*costo - base.
      const orden: OrdenCompra = { ordenCompraID: id, proveedorID, usuarioID: user!.usuarioID, fechaEmision: new Date().toISOString(), estado: "Pendiente", totalOrden: totales.total,
        detalles: lineas.map((l) => ({ productoID: l.productoID, cantidadSolicitada: l.cantidad, costoUnitario: l.precioUnitario, totalLinea: calcLinea(l).total })) };
      await ordenesApi.create(orden);
      toast.success(`Orden ${id} creada.`); setOpen(false); setLineas([]); setProveedorID(""); lista.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };

  const conDetalle = async (o: OrdenCompra) => (o.detalles?.length ? o : ordenesApi.get(o.ordenCompraID));
  const imprimir = async (o: OrdenCompra) => { try { const f = await conDetalle(o); if (!f.detalles?.length) toast.warning("El backend no devolvió las líneas de esta orden."); setDoc(ordenADoc(f, ctx)); } catch { /* toast */ } };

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
    <div className="space-y-4">
      <PageHeader title="Órdenes de compra" subtitle="Solicita a proveedores y registra la recepción de mercancía" actions={<button className={btn.primary} onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Nueva orden</button>} />
      <DataTable rows={filtrada} columns={cols} rowKey={(o) => o.ordenCompraID} loading={lista.loading} error={lista.error} onRetry={lista.reload}
        searchText={(o) => `${o.ordenCompraID} ${prov(o.proveedorID)} ${o.estado}`} searchPlaceholder="Buscar por orden o proveedor…" emptyTitle="Sin órdenes de compra"
        filters={<select aria-label="Estado" className={`${inputCls} md:w-44`} value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos los estados</option><option>Pendiente</option><option>Recibida</option><option>Anulada</option></select>}
        rowActions={(o) => (<>
          <button className={btn.ghost} title="Imprimir" onClick={() => imprimir(o)}><Printer className="h-4 w-4" /></button>
          {o.estado === "Pendiente" && <button className={btn.ghost} title="Recibir mercancía" onClick={() => setRecibir(o)}><PackageCheck className="h-4 w-4 text-[#10b981]" /></button>}
          {o.estado === "Pendiente" && <button className={btn.ghost} title="Anular" onClick={() => cambiarEstado(o, "Anulada")}><Trash2 className="h-4 w-4 text-[#dc2626]" /></button>}</>)} />

      <Modal open={open} onClose={() => !saving && setOpen(false)} wide title="Nueva orden de compra"
        footer={<><button className={btn.secondary} onClick={() => setOpen(false)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardar} disabled={saving || cat.loading}>{saving ? "Guardando…" : "Crear orden"}</button></>}>
        <div className="space-y-4">
          <Field label="Proveedor *" className="md:w-1/2"><select className={inputCls} value={proveedorID} onChange={(e) => setProveedorID(e.target.value)}><option value="">Selecciona…</option>{cat.proveedores.map((p) => <option key={p.proveedorID} value={p.proveedorID}>{p.razonSocial} · {p.proveedorID}</option>)}</select></Field>
          <LineItemsEditor modo="compra" lineas={lineas} onChange={setLineas} productos={cat.productos} impuestos={cat.impuestos} />
          <TotalesBox t={totales} />
        </div>
      </Modal>
      <Modal open={!!recibir} onClose={() => setRecibir(null)} title="Recibir mercancía" footer={<><button className={btn.secondary} onClick={() => setRecibir(null)} disabled={saving}>Cancelar</button><button className={btn.success} onClick={confirmarRecepcion} disabled={saving}>{saving ? "Procesando…" : "Confirmar recepción"}</button></>}>
        <p className="text-sm">Marcar <b>{recibir?.ordenCompraID}</b> como recibida{FRONTEND_WRITES_KARDEX ? " y registrar la entrada de cada producto en el Kardex" : ""}.</p>
        {!FRONTEND_WRITES_KARDEX && <p className="text-xs text-[#64748b] mt-2">El aumento de stock depende de la lógica del backend (VITE_FRONTEND_WRITES_KARDEX=false).</p>}
      </Modal>
      <PrintModal open={!!doc} onClose={() => setDoc(null)} title={doc?.numero ?? ""}>{doc && <DocumentoComercial d={doc} />}</PrintModal>
    </div>
  );
}
