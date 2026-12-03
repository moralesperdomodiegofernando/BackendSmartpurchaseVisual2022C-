import { useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { categoriasApi, kardexApi, marcasApi, productosApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { cargarKardexGlobal, FRONTEND_WRITES_KARDEX } from "../services/inventario";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Field, KpiCard, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { fmtDateTime, money } from "../lib/format";
import type { MovimientoKardex, Producto } from "../types";

const UMBRAL_KEY = "sp.pref.umbralStock";

export default function Kardex() {
  const { user } = useAuth();
  const productos = useAsync(productosApi.list, []);
  const cats = useAsync(categoriasApi.list, []); const marcas = useAsync(marcasApi.list, []);
  const movs = useAsync(() => cargarKardexGlobal(productos.data ?? []), [productos.data]);
  const [vista, setVista] = useState<"stock" | "movimientos">("stock");
  const [productoSel, setProductoSel] = useState(""); const [tipo, setTipo] = useState(""); const [catSel, setCatSel] = useState(""); const [soloBajo, setSoloBajo] = useState(false);
  const [umbral, setUmbral] = useState<number>(() => Number(localStorage.getItem(UMBRAL_KEY)) || 5);
  const [ajuste, setAjuste] = useState<{ productoID: string; cantidad: number; motivo: string } | null>(null); const [saving, setSaving] = useState(false);

  const ps = productos.data ?? [];
  const valorInventario = ps.reduce((s, p) => s + p.stockActual * p.costoPonderado, 0);
  const bajos = ps.filter((p) => p.stockActual <= umbral);
  const nomProd = (id: string) => ps.find((p) => p.productoID === id)?.nombreProducto ?? id;

  const stockRows = useMemo(() => ps.filter((p) => (!catSel || String(p.categoriaID) === catSel) && (!soloBajo || p.stockActual <= umbral)), [ps, catSel, soloBajo, umbral]);
  const movRows = useMemo(() => (movs.data ?? []).filter((m) => (!productoSel || m.productoID === productoSel) && (!tipo || m.tipoMovimiento === tipo)), [movs.data, productoSel, tipo]);

  const guardarAjuste = async () => {
    if (!ajuste?.productoID) return toast.error("Selecciona un producto.");
    if (!ajuste.cantidad) return toast.error("La cantidad no puede ser 0.");
    if (!ajuste.motivo.trim()) return toast.error("Indica el motivo del ajuste.");
    const p = ps.find((x) => x.productoID === ajuste.productoID)!;
    if (p.stockActual + ajuste.cantidad < 0) return toast.error(`El ajuste dejaría stock negativo (${p.stockActual + ajuste.cantidad}).`);
    setSaving(true);
    try {
      await kardexApi.create({ productoID: p.productoID, tipoMovimiento: "Ajuste", cantidad: ajuste.cantidad, costoUnitario: p.costoPonderado, saldoAnterior: p.stockActual, saldoNuevo: p.stockActual + ajuste.cantidad, motivo: ajuste.motivo.trim(), referenciaDocumento: "AJUSTE-MANUAL", usuarioID: user!.usuarioID });
      toast.success("Ajuste registrado."); setAjuste(null); productos.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const exportar = () => {
    const rows = [["Fecha", "Producto", "Tipo", "Cantidad", "Saldo anterior", "Saldo nuevo", "Costo", "Documento", "Motivo", "Usuario"], ...movRows.map((m) => [m.fechaMovimiento, nomProd(m.productoID), m.tipoMovimiento, m.cantidad, m.saldoAnterior, m.saldoNuevo, m.costoUnitario, m.referenciaDocumento, m.motivo, m.usuarioID])];
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })); a.download = `kardex-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };

  const stockCols: Column<Producto>[] = [
    { key: "productoID", header: "SKU", sort: (p) => p.productoID }, { key: "nombreProducto", header: "Producto", sort: (p) => p.nombreProducto },
    { key: "cat", header: "Categoría", render: (p) => cats.data?.find((c) => c.categoriaID === p.categoriaID)?.nombreCategoria ?? p.categoriaID },
    { key: "marca", header: "Marca", render: (p) => marcas.data?.find((m) => m.marcaID === p.marcaID)?.nombreMarca ?? p.marcaID },
    { key: "stockActual", header: "Stock", align: "right", sort: (p) => p.stockActual, render: (p) => <Badge tone={p.stockActual <= 0 ? "red" : p.stockActual <= umbral ? "amber" : "green"}>{p.stockActual}</Badge> },
    { key: "costo", header: "Costo", align: "right", render: (p) => money(p.costoPonderado) }, { key: "valor", header: "Valor inventario", align: "right", sort: (p) => p.stockActual * p.costoPonderado, render: (p) => money(p.stockActual * p.costoPonderado) },
  ];
  const movCols: Column<MovimientoKardex>[] = [
    { key: "f", header: "Fecha", sort: (m) => m.fechaMovimiento, render: (m) => fmtDateTime(m.fechaMovimiento) }, { key: "p", header: "Producto", render: (m) => nomProd(m.productoID) },
    { key: "t", header: "Tipo", render: (m) => <Badge tone={m.tipoMovimiento === "Entrada" ? "green" : m.tipoMovimiento === "Salida" ? "red" : "blue"}>{m.tipoMovimiento}</Badge> },
    { key: "c", header: "Cant.", align: "right", render: (m) => m.cantidad }, { key: "sa", header: "Saldo ant.", align: "right", render: (m) => m.saldoAnterior }, { key: "sn", header: "Saldo nuevo", align: "right", render: (m) => m.saldoNuevo },
    { key: "d", header: "Documento", render: (m) => m.referenciaDocumento || "—" }, { key: "m", header: "Motivo", render: (m) => m.motivo || "—" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Inventario y Kardex" subtitle="Stock en tiempo real y trazabilidad de movimientos" actions={<button className={btn.primary} onClick={() => setAjuste({ productoID: "", cantidad: 0, motivo: "" })}><Plus className="h-4 w-4" />Ajuste manual</button>} />
      <div className="grid sm:grid-cols-3 gap-3">
        <KpiCard label="Productos activos" value={String(ps.filter((p) => p.activo !== false).length)} />
        <KpiCard label="Valor del inventario (costo)" value={money(valorInventario)} tone="green" />
        <KpiCard label={`Con stock ≤ ${umbral}`} value={String(bajos.length)} tone={bajos.length ? "red" : "green"} hint="Candidatos a reposición" />
      </div>
      {!FRONTEND_WRITES_KARDEX && <p className="text-xs text-[#64748b] bg-white border border-[#e2e8f0] rounded-lg p-3 no-print">El Kardex muestra lo que registra el backend. El frontend no escribe movimientos de venta/compra/devolución (VITE_FRONTEND_WRITES_KARDEX=false).</p>}
      <div className="flex gap-1 border-b border-[#e2e8f0]">{(["stock", "movimientos"] as const).map((v) => <button key={v} onClick={() => setVista(v)} className={`px-4 py-2 text-sm border-b-2 -mb-px capitalize ${vista === v ? "border-[#1E3A8A] text-[#1E3A8A] font-medium" : "border-transparent text-[#64748b]"}`}>{v === "stock" ? "Existencias" : "Movimientos"}</button>)}</div>
      {vista === "stock" ? (
        <DataTable rows={stockRows} columns={stockCols} rowKey={(p) => p.productoID} loading={productos.loading} error={productos.error} onRetry={productos.reload} searchText={(p) => `${p.productoID} ${p.codigoBarras} ${p.nombreProducto}`}
          filters={<><select aria-label="Categoría" className={`${inputCls} md:w-48`} value={catSel} onChange={(e) => setCatSel(e.target.value)}><option value="">Todas las categorías</option>{(cats.data ?? []).map((c) => <option key={c.categoriaID} value={c.categoriaID}>{c.nombreCategoria}</option>)}</select>
            <label className="flex items-center gap-2 text-sm whitespace-nowrap"><input type="checkbox" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)} />Stock bajo (≤</label><input aria-label="Umbral" type="number" min={0} className={`${inputCls} w-20`} value={umbral} onChange={(e) => { const n = Math.max(0, Number(e.target.value) || 0); setUmbral(n); localStorage.setItem(UMBRAL_KEY, String(n)); }} /><span className="text-sm">)</span></>} />
      ) : (
        <DataTable rows={movRows} columns={movCols} rowKey={(m) => String(m.movimientoID)} loading={productos.loading || movs.loading} error={movs.error} onRetry={movs.reload} searchText={(m) => `${nomProd(m.productoID)} ${m.referenciaDocumento} ${m.motivo}`} emptyTitle="Sin movimientos"
          filters={<><select aria-label="Producto" className={`${inputCls} md:w-56`} value={productoSel} onChange={(e) => setProductoSel(e.target.value)}><option value="">Todos los productos</option>{ps.map((p) => <option key={p.productoID} value={p.productoID}>{p.nombreProducto}</option>)}</select>
            <select aria-label="Tipo" className={`${inputCls} md:w-40`} value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos</option><option>Entrada</option><option>Salida</option><option>Ajuste</option></select></>}
          toolbar={<button className={btn.secondary} onClick={exportar}><Download className="h-4 w-4" />CSV</button>} />
      )}
      <Modal open={!!ajuste} onClose={() => !saving && setAjuste(null)} title="Ajuste manual de inventario" footer={<><button className={btn.secondary} onClick={() => setAjuste(null)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardarAjuste} disabled={saving}>{saving ? "Guardando…" : "Aplicar"}</button></>}>
        {ajuste && <div className="space-y-3">
          <Field label="Producto *"><select className={inputCls} value={ajuste.productoID} onChange={(e) => setAjuste({ ...ajuste, productoID: e.target.value })}><option value="">Selecciona…</option>{ps.map((p) => <option key={p.productoID} value={p.productoID}>{p.nombreProducto} (stock {p.stockActual})</option>)}</select></Field>
          <Field label="Cantidad (+ suma, − resta) *"><input type="number" className={inputCls} value={ajuste.cantidad} onChange={(e) => setAjuste({ ...ajuste, cantidad: Math.trunc(Number(e.target.value) || 0) })} /></Field>
          <Field label="Motivo *"><input className={inputCls} value={ajuste.motivo} onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })} placeholder="Conteo físico, merma, daño…" /></Field></div>}
      </Modal>
    </div>
  );
}
