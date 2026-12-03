import { useMemo, useState } from "react";
import { Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { devolucionesApi, usuariosApi, ventasApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { registrarMovimientos } from "../services/inventario";
import { useCatalogs } from "../components/common/useCatalogs";
import { DataTable, type Column } from "../components/common/DataTable";
import { Field, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { PrintModal } from "../components/print/PrintModal";
import { DocumentoComercial, type DocData } from "../components/print/DocumentoComercial";
import { siguienteConsecutivo } from "../lib/consecutivo";
import { fmtDateTime, money, round2 } from "../lib/format";
import { devolucionADoc } from "../lib/docs";
import type { Devolucion, Venta } from "../types";

export default function Devoluciones() {
  const { user } = useAuth();
  const cat = useCatalogs();
  const lista = useAsync(devolucionesApi.list, []);
  const ventas = useAsync(ventasApi.list, []);
  const usuarios = useAsync(usuariosApi.list, []);
  const [open, setOpen] = useState(false); const [venta, setVenta] = useState<Venta | null>(null);
  const [cant, setCant] = useState<Record<string, number>>({}); const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false); const [doc, setDoc] = useState<DocData | null>(null);
  const ctx = { clientes: cat.clientes, productos: cat.productos, metodos: cat.metodos, usuarios: usuarios.data ?? [] };

  const yaDevuelto = useMemo(() => {
    const m: Record<string, number> = {};
    (lista.data ?? []).filter((d) => d.facturaID === venta?.facturaID).forEach((d) => d.detalles?.forEach((x) => { m[x.productoID] = (m[x.productoID] ?? 0) + x.cantidad; }));
    return m;
  }, [lista.data, venta]);
  const desc = (id: string) => cat.productos.find((p) => p.productoID === id)?.nombreProducto ?? id;

  const elegir = async (id: string) => { setCant({}); if (!id) return setVenta(null); try { setVenta(await ventasApi.get(id)); } catch { setVenta(null); } };
  const total = round2((venta?.detalles ?? []).reduce((s, d) => s + (d.cantidad ? (d.total * (cant[d.productoID] ?? 0)) / d.cantidad : 0), 0));

  const guardar = async () => {
    if (!venta) return toast.error("Selecciona la factura.");
    if (!motivo.trim()) return toast.error("Indica el motivo.");
    const items = venta.detalles.filter((d) => (cant[d.productoID] ?? 0) > 0);
    if (!items.length) return toast.error("Indica al menos una cantidad a devolver.");
    for (const d of items) { const max = d.cantidad - (yaDevuelto[d.productoID] ?? 0); if (cant[d.productoID] > max) return toast.error(`${desc(d.productoID)}: máximo devolvible ${max}.`); }
    setSaving(true);
    try {
      const id = siguienteConsecutivo("DEV", (await devolucionesApi.list()).map((x) => x.devolucionID));
      const dv: Devolucion = { devolucionID: id, facturaID: venta.facturaID, usuarioID: user!.usuarioID, fechaDevolucion: new Date().toISOString(), motivo: motivo.trim(), totalDevuelto: total,
        detalles: items.map((d) => ({ productoID: d.productoID, cantidad: cant[d.productoID], montoDevuelto: round2((d.total * cant[d.productoID]) / d.cantidad) })) };
      await devolucionesApi.create(dv);
      await registrarMovimientos(items.map((d) => ({ producto: cat.productos.find((p) => p.productoID === d.productoID)!, cantidad: cant[d.productoID] })).filter((x) => x.producto), { motivo: `Devolución ${id} (${venta.facturaID})`, referencia: id, usuarioID: user!.usuarioID, tipo: "Entrada" });
      toast.success(`Devolución ${id} registrada.`);
      setOpen(false); setVenta(null); setMotivo(""); setCant({}); lista.reload(); cat.reloadProductos(); setDoc(devolucionADoc(dv, venta, ctx));
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const imprimir = async (d: Devolucion) => { try { const v = await ventasApi.get(d.facturaID).catch(() => null); setDoc(devolucionADoc(d, v, ctx)); } catch { /* */ } };

  const cols: Column<Devolucion>[] = [
    { key: "id", header: "Devolución", sort: (d) => d.devolucionID, render: (d) => <b>{d.devolucionID}</b> },
    { key: "fecha", header: "Fecha", sort: (d) => d.fechaDevolucion, render: (d) => fmtDateTime(d.fechaDevolucion) },
    { key: "factura", header: "Factura", render: (d) => d.facturaID }, { key: "motivo", header: "Motivo" },
    { key: "total", header: "Total devuelto", align: "right", sort: (d) => d.totalDevuelto, render: (d) => money(d.totalDevuelto) },
  ];
  return (
    <div className="space-y-4">
      <PageHeader title="Devoluciones" subtitle="Notas crédito sobre facturas existentes" actions={<button className={btn.primary} onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Nueva devolución</button>} />
      <DataTable rows={lista.data} columns={cols} rowKey={(d) => d.devolucionID} loading={lista.loading} error={lista.error} onRetry={lista.reload} searchText={(d) => `${d.devolucionID} ${d.facturaID} ${d.motivo}`} emptyTitle="Sin devoluciones"
        rowActions={(d) => <button className={btn.ghost} onClick={() => imprimir(d)} title="Imprimir"><Printer className="h-4 w-4" /></button>} />
      <Modal open={open} onClose={() => !saving && setOpen(false)} wide title="Nueva devolución" footer={<><button className={btn.secondary} onClick={() => setOpen(false)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardar} disabled={saving || !venta}>{saving ? "Guardando…" : "Registrar"}</button></>}>
        <div className="space-y-4">
          <Field label="Factura *"><select className={inputCls} value={venta?.facturaID ?? ""} onChange={(e) => elegir(e.target.value)}><option value="">Selecciona…</option>{(ventas.data ?? []).map((v) => <option key={v.facturaID} value={v.facturaID}>{v.facturaID} · {money(v.total)}</option>)}</select></Field>
          {venta && (<>
            <table className="w-full text-sm"><thead className="bg-[#f8fafc] text-[#475569]"><tr>{["Producto", "Vendido", "Ya devuelto", "Devolver", "Monto"].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#f1f5f9]">{venta.detalles.map((d) => { const max = d.cantidad - (yaDevuelto[d.productoID] ?? 0); const q = cant[d.productoID] ?? 0;
                return <tr key={d.productoID}><td className="px-3 py-2">{desc(d.productoID)}</td><td className="px-3 py-2">{d.cantidad}</td><td className="px-3 py-2">{yaDevuelto[d.productoID] ?? 0}</td>
                  <td className="px-3 py-2 w-28"><input type="number" min={0} max={max} disabled={max <= 0} value={q} onChange={(e) => setCant({ ...cant, [d.productoID]: Math.min(max, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} className={inputCls} aria-label={`Devolver ${desc(d.productoID)}`} /></td>
                  <td className="px-3 py-2">{money(round2((d.total * q) / d.cantidad))}</td></tr>; })}</tbody></table>
            <Field label="Motivo *"><input className={inputCls} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Producto defectuoso, error de despacho…" /></Field>
            <p className="text-right font-semibold text-[#1E3A8A]">Total a devolver: {money(total)}</p></>)}
        </div>
      </Modal>
      <PrintModal open={!!doc} onClose={() => setDoc(null)} title={doc?.numero ?? ""}>{doc && <DocumentoComercial d={doc} />}</PrintModal>
    </div>
  );
}
