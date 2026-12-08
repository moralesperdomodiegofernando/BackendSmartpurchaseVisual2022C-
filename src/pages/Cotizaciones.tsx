import { useMemo, useState } from "react";
import { Pencil, Plus, Printer, Trash2, ShoppingCart, UserPlus } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { cotizacionesApi, usuariosApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { useCatalogs } from "../components/common/useCatalogs";
import { DataTable, type Column } from "../components/common/DataTable";
import { Field, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { CrearClienteRapido } from "../components/common/TerceroQuickCreate";
import { impuestoIDDeProducto, LineItemsEditor, tasaDeImpuesto, TotalesBox } from "../components/common/LineItemsEditor";
import { PrintModal } from "../components/print/PrintModal";
import { DocumentoComercial, type DocData } from "../components/print/DocumentoComercial";
import { aLineaGuardada, calcTotales, type LineaCalc } from "../lib/totals";
import { siguienteConsecutivo } from "../lib/consecutivo";
import { fmtDate, money, round2 } from "../lib/format";
import { cotizacionADoc } from "../lib/docs";
import type { Cotizacion } from "../types";

export default function Cotizaciones() {
  const { user } = useAuth(); const nav = useNavigate();
  const cat = useCatalogs();
  const lista = useAsync(cotizacionesApi.list, []);
  const usuarios = useAsync(usuariosApi.list, []);
  const [open, setOpen] = useState(false); const [editId, setEditId] = useState<string | null>(null);
  const [clienteID, setClienteID] = useState(""); const [lineas, setLineas] = useState<LineaCalc[]>([]);
  const [crearClienteOpen, setCrearClienteOpen] = useState(false);
  const [saving, setSaving] = useState(false); const [doc, setDoc] = useState<DocData | null>(null);
  const [aBorrar, setABorrar] = useState<Cotizacion | null>(null);
  const totales = useMemo(() => calcTotales(lineas), [lineas]);
  const nombre = (id: string) => cat.clientes.find((c) => c.clienteID === id)?.nombreCompleto ?? id;
  const ctx = { clientes: cat.clientes, productos: cat.productos, usuarios: usuarios.data ?? [] };

  const nuevo = () => { setEditId(null); setClienteID(""); setLineas([]); setOpen(true); };
  const editar = async (q: Cotizacion) => {
    try {
      const f = q.detalles?.length ? q : await cotizacionesApi.get(q.cotizacionID);
      setEditId(f.cotizacionID); setClienteID(f.clienteID);
      setLineas(f.detalles.map((d) => { const p = cat.productos.find((x) => x.productoID === d.productoID); const bruto = d.cantidad * d.precioUnitario;
        const ivaPct = d.porcentajeIVA;
        return { productoID: d.productoID, codigo: p?.codigoBarras || d.productoID, descripcion: p?.nombreProducto ?? d.productoID, cantidad: d.cantidad, precioUnitario: d.precioUnitario, precioIVAIncluido: round2(d.precioUnitario * (1 + ivaPct / 100)), ivaIncluido: true, impuestoFijado: true, impuestoID: impuestoIDDeProducto(p), descuentoPct: bruto > 0 ? Math.round(((bruto - d.subtotal) / bruto) * 10000) / 100 : 0, ivaPct, stockDisponible: p?.stockActual }; }));
      setOpen(true);
    } catch { /* toast */ }
  };
  const guardar = async () => {
    if (!clienteID) return toast.error("Selecciona un cliente.");
    if (!lineas.length) return toast.error("Agrega al menos un producto.");
    const lineaSinTarifa = lineas.find((linea) => !linea.impuestoFijado && tasaDeImpuesto(cat.impuestos, linea.impuestoID) === undefined);
    if (lineaSinTarifa) return toast.error(`Selecciona una tarifa de IVA para «${lineaSinTarifa.descripcion}».`);
    setSaving(true);
    try {
      const id = editId ?? siguienteConsecutivo("COT", (await cotizacionesApi.list()).map((x) => x.cotizacionID));
      const body: Cotizacion = { cotizacionID: id, clienteID, usuarioID: user!.usuarioID, fechaEmision: new Date().toISOString(), subtotal: totales.baseGravable, ivaTotal: totales.iva, total: totales.total, detalles: lineas.map((l) => aLineaGuardada(l) as any) };
      if (editId) await cotizacionesApi.update(id, body); else await cotizacionesApi.create(body);
      toast.success(editId ? `Cotización ${id} actualizada.` : `Cotización ${id} creada.`);
      setOpen(false); lista.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const imprimir = async (q: Cotizacion) => { try { const f = q.detalles?.length ? q : await cotizacionesApi.get(q.cotizacionID); setDoc(cotizacionADoc(f, ctx)); } catch { /* toast */ } };
  const borrar = async () => { if (!aBorrar) return; try { await cotizacionesApi.remove(aBorrar.cotizacionID); toast.success("Cotización eliminada."); setABorrar(null); lista.reload(); } catch { /* toast */ } };

  const cols: Column<Cotizacion>[] = [
    { key: "id", header: "Cotización", sort: (q) => q.cotizacionID, render: (q) => <span className="font-medium">{q.cotizacionID}</span> },
    { key: "fecha", header: "Fecha", sort: (q) => q.fechaEmision, render: (q) => fmtDate(q.fechaEmision) },
    { key: "cliente", header: "Cliente", render: (q) => nombre(q.clienteID) },
    { key: "total", header: "Total", align: "right", sort: (q) => q.total, render: (q) => money(q.total) },
  ];
  return (
    <div className="module-page module-quotes space-y-4">
      <PageHeader title="Cotizaciones" subtitle="Genera propuestas y conviértelas en venta" actions={<button className={btn.primary} onClick={nuevo}><Plus className="h-4 w-4" />Nueva cotización</button>} />
      <DataTable rows={lista.data} columns={cols} rowKey={(q) => q.cotizacionID} loading={lista.loading} error={lista.error} onRetry={lista.reload}
        searchText={(q) => `${q.cotizacionID} ${nombre(q.clienteID)} ${q.clienteID}`} searchPlaceholder="Buscar por número o cliente…" emptyTitle="Sin cotizaciones"
        rowActions={(q) => (<>
          <button className={btn.ghost} title="Imprimir" onClick={() => imprimir(q)}><Printer className="h-4 w-4" /></button>
          <button className={btn.ghost} title="Editar" onClick={() => editar(q)}><Pencil className="h-4 w-4" /></button>
          <button className={btn.ghost} title="Convertir a venta" onClick={() => nav(`/ventas?cotizacion=${encodeURIComponent(q.cotizacionID)}`)}><ShoppingCart className="h-4 w-4 text-[#10b981]" /></button>
          <button className={btn.ghost} title="Eliminar" onClick={() => setABorrar(q)}><Trash2 className="h-4 w-4 text-[#dc2626]" /></button></>)} />

      <Modal open={open} onClose={() => !saving && setOpen(false)} wide title={editId ? `Editar ${editId}` : "Nueva cotización"}
        footer={<><button className={btn.secondary} onClick={() => setOpen(false)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardar} disabled={saving || cat.loading}>{saving ? "Guardando…" : "Guardar"}</button></>}>
        <div className="space-y-4">
          <div className="flex max-w-2xl items-end gap-2">
            <Field label="Cliente *" className="min-w-0 flex-1"><select className={inputCls} value={clienteID} onChange={(e) => setClienteID(e.target.value)}><option value="">Selecciona…</option>{cat.clientes.map((c) => <option key={c.clienteID} value={c.clienteID}>{c.nombreCompleto} · {c.clienteID}</option>)}</select></Field>
            <button type="button" className={btn.secondary} onClick={() => setCrearClienteOpen(true)}><UserPlus className="h-4 w-4" />Crear cliente</button>
          </div>
          <LineItemsEditor modo="venta" precioIncluyeIVA exigirTarifaImpuesto lineas={lineas} onChange={setLineas} productos={cat.productos} impuestos={cat.impuestos} />
          <TotalesBox t={totales} />
        </div>
      </Modal>
      <CrearClienteRapido open={crearClienteOpen} onClose={() => setCrearClienteOpen(false)} onCreated={({ id }) => { cat.reloadClientes(); setClienteID(id); }} />
      <Modal open={!!aBorrar} onClose={() => setABorrar(null)} title="Eliminar cotización" footer={<><button className={btn.secondary} onClick={() => setABorrar(null)}>Cancelar</button><button className={btn.danger} onClick={borrar}>Eliminar</button></>}>
        <p className="text-sm">¿Eliminar la cotización <b>{aBorrar?.cotizacionID}</b>? Esta acción no se puede deshacer.</p>
      </Modal>
      <PrintModal open={!!doc} onClose={() => setDoc(null)} title={doc?.numero ?? ""}>{doc && <DocumentoComercial d={doc} />}</PrintModal>
    </div>
  );
}
