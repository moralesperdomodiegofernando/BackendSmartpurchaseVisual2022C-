import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { useAsync } from "../lib/useAsync";
import { categoriasApi, impuestosApi, kardexApi, marcasApi, productosApi, proveedoresApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { cargarKardexGlobal, cargarProductosInventario, FRONTEND_WRITES_KARDEX } from "../services/inventario";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Card, Field, KpiCard, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import { PrintModal } from "../components/print/PrintModal";
import { ExistenciasPrint, type ExistenciaReporte } from "../components/print/ExistenciasPrint";
import { fmtDateTime, money } from "../lib/format";
import type { MovimientoKardex, Producto } from "../types";

const UMBRAL_KEY = "sp.pref.umbralStock";
type ProductoForm = Pick<Producto, "productoID" | "codigoBarras" | "nombreProducto" | "precioVenta" | "activo"> & {
  categoriaID: number | "";
  marcaID: number | "";
  impuestoID: string;
  proveedorID: string;
};
const PRODUCTO_VACIO: ProductoForm = { productoID: "", codigoBarras: "", nombreProducto: "", categoriaID: "", marcaID: "", impuestoID: "", proveedorID: "", precioVenta: 0, activo: true };

function excelCell(value: string | number): string {
  const type = typeof value === "number" && Number.isFinite(value) ? "Number" : "String";
  const text = String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  return `<Cell><Data ss:Type="${type}">${text}</Data></Cell>`;
}

export default function Kardex() {
  const { user } = useAuth();
  const productos = useAsync(cargarProductosInventario, []);
  const cats = useAsync(categoriasApi.list, []); const marcas = useAsync(marcasApi.list, []); const impuestos = useAsync(impuestosApi.list, []); const proveedores = useAsync(proveedoresApi.list, []);
  const movs = useAsync(() => cargarKardexGlobal(productos.data ?? []), [productos.data]);
  const [vista, setVista] = useState<"stock" | "movimientos">("stock");
  const [productoSel, setProductoSel] = useState(""); const [tipo, setTipo] = useState(""); const [catSel, setCatSel] = useState(""); const [soloBajo, setSoloBajo] = useState(false);
  const [existenciaProductoSel, setExistenciaProductoSel] = useState(""); const [existenciaMarcaSel, setExistenciaMarcaSel] = useState(""); const [existenciaProveedorSel, setExistenciaProveedorSel] = useState("");
  const [movMarcaSel, setMovMarcaSel] = useState(""); const [movCategoriaSel, setMovCategoriaSel] = useState(""); const [movProveedorSel, setMovProveedorSel] = useState("");
  const [periodo, setPeriodo] = useState<"todos" | "semana" | "mes" | "año">("todos");
  const [fechaReferencia, setFechaReferencia] = useState(() => {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  });
  const [umbral, setUmbral] = useState<number>(() => Number(localStorage.getItem(UMBRAL_KEY)) || 5);
  const [ajuste, setAjuste] = useState<{ productoID: string; cantidad: number; motivo: string } | null>(null); const [saving, setSaving] = useState(false);
  const [nuevoProducto, setNuevoProducto] = useState<ProductoForm | null>(null); const [savingProducto, setSavingProducto] = useState(false);
  const [catalogoNuevo, setCatalogoNuevo] = useState<{ tipo: "categoria" | "marca"; nombre: string } | null>(null); const [savingCatalogo, setSavingCatalogo] = useState(false);
  const [imprimirExistencias, setImprimirExistencias] = useState(false);

  const ps = productos.data ?? [];
  const impuestosActivos = (impuestos.data ?? []).filter((i) => i.activo !== false);
  const valorInventario = ps.reduce((s, p) => s + p.stockActual * p.costoPonderado, 0);
  const bajos = ps.filter((p) => p.stockActual <= umbral);
  const productoPorID = useMemo(() => new Map(ps.map((p) => [p.productoID, p])), [ps]);
  const siguienteProductoID = useMemo(() => {
    const usados = new Set(ps.map((p) => p.productoID.toUpperCase()));
    const ultimo = ps.reduce((max, p) => {
      const match = /^PROD-(\d+)$/i.exec(p.productoID);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    let siguiente = ultimo + 1;
    while (usados.has(`PROD-${String(siguiente).padStart(3, "0")}`)) siguiente++;
    return `PROD-${String(siguiente).padStart(3, "0")}`;
  }, [ps]);
  const nomProd = (id: string) => ps.find((p) => String(p.productoID) === String(id))?.nombreProducto ?? id;
  const nomCategoria = (p: Producto) => p.nombreCategoria ?? cats.data?.find((c) => String(c.categoriaID) === String(p.categoriaID))?.nombreCategoria ?? "—";
  const nomMarca = (p: Producto) => p.nombreMarca ?? marcas.data?.find((m) => String(m.marcaID) === String(p.marcaID))?.nombreMarca ?? "—";
  const nomProveedor = (p: Producto) => proveedores.data?.find((x) => String(x.proveedorID) === String(p.proveedorID))?.razonSocial ?? p.proveedorID ?? "—";
  const rangoFecha = useMemo(() => {
    if (periodo === "todos" || !fechaReferencia) return null;
    const inicio = new Date(`${fechaReferencia}T00:00:00`);
    if (Number.isNaN(inicio.getTime())) return null;
    if (periodo === "semana") inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7));
    else if (periodo === "mes") inicio.setDate(1);
    else inicio.setMonth(0, 1);
    const fin = new Date(inicio);
    if (periodo === "semana") fin.setDate(fin.getDate() + 7);
    else if (periodo === "mes") fin.setMonth(fin.getMonth() + 1);
    else fin.setFullYear(fin.getFullYear() + 1);
    return { inicio: inicio.getTime(), fin: fin.getTime() };
  }, [periodo, fechaReferencia]);

  const stockRows = useMemo(() => ps.filter((p) =>
    (!existenciaProductoSel || p.productoID === existenciaProductoSel) &&
    (!existenciaMarcaSel || String(p.marcaID) === existenciaMarcaSel) &&
    (!catSel || String(p.categoriaID) === catSel) &&
    (!existenciaProveedorSel || String(p.proveedorID ?? "") === existenciaProveedorSel) &&
    (!soloBajo || p.stockActual <= umbral)
  ), [ps, existenciaProductoSel, existenciaMarcaSel, catSel, existenciaProveedorSel, soloBajo, umbral]);
  const existenciasReporte: ExistenciaReporte[] = stockRows.map((p) => ({
    sku: p.productoID,
    producto: p.nombreProducto,
    categoria: nomCategoria(p),
    marca: nomMarca(p),
    proveedor: nomProveedor(p),
    stock: p.stockActual,
    costo: p.costoPonderado,
    valor: p.stockActual * p.costoPonderado,
  }));
  const filtrosExistencias = [
    existenciaProductoSel && `Producto: ${ps.find((p) => p.productoID === existenciaProductoSel)?.nombreProducto ?? existenciaProductoSel}`,
    existenciaMarcaSel && `Marca: ${marcas.data?.find((m) => String(m.marcaID) === existenciaMarcaSel)?.nombreMarca ?? existenciaMarcaSel}`,
    catSel && `Categoría: ${cats.data?.find((c) => String(c.categoriaID) === catSel)?.nombreCategoria ?? catSel}`,
    existenciaProveedorSel && `Proveedor: ${proveedores.data?.find((p) => String(p.proveedorID) === existenciaProveedorSel)?.razonSocial ?? existenciaProveedorSel}`,
    soloBajo && `Stock bajo (≤ ${umbral})`,
  ].filter(Boolean).join(" · ") || "Sin filtros";
  const movRows = useMemo(() => (movs.data ?? []).filter((m) => {
    if (productoSel && String(m.productoID) !== String(productoSel)) return false;
    if (tipo && m.tipoMovimiento !== tipo) return false;
    const producto = productoPorID.get(String(m.productoID));
    if (movMarcaSel && String(producto?.marcaID ?? "") !== movMarcaSel) return false;
    if (movCategoriaSel && String(producto?.categoriaID ?? "") !== movCategoriaSel) return false;
    if (movProveedorSel && String(producto?.proveedorID ?? "") !== movProveedorSel) return false;
    if (rangoFecha) {
      const fecha = new Date(m.fechaMovimiento).getTime();
      if (Number.isNaN(fecha) || fecha < rangoFecha.inicio || fecha >= rangoFecha.fin) return false;
    }
    return true;
  }), [movs.data, productoSel, tipo, movMarcaSel, movCategoriaSel, movProveedorSel, productoPorID, rangoFecha]);
  const sugeridos = useMemo(() => bajos.filter((p) =>
    (!productoSel || p.productoID === productoSel) &&
    (!movMarcaSel || String(p.marcaID) === movMarcaSel) &&
    (!movCategoriaSel || String(p.categoriaID) === movCategoriaSel) &&
    (!movProveedorSel || String(p.proveedorID ?? "") === movProveedorSel)
  ), [bajos, productoSel, movMarcaSel, movCategoriaSel, movProveedorSel]);

  const guardarCatalogo = async () => {
    if (!catalogoNuevo) return;
    const nombre = catalogoNuevo.nombre.trim();
    if (!nombre) return toast.error(`El nombre de la ${catalogoNuevo.tipo} es obligatorio.`);
    setSavingCatalogo(true);
    try {
      if (catalogoNuevo.tipo === "categoria") {
        await categoriasApi.create({ nombreCategoria: nombre });
        cats.reload();
      } else {
        await marcasApi.create({ nombreMarca: nombre });
        marcas.reload();
      }
      toast.success(`${catalogoNuevo.tipo === "categoria" ? "Categoría" : "Marca"} creada.`);
      setCatalogoNuevo(null);
    } catch (e) { toast.error(errorMessage(e)); } finally { setSavingCatalogo(false); }
  };

  const guardarProducto = async () => {
    if (!nuevoProducto) return;
    if (!nuevoProducto.productoID.trim()) return toast.error("El ID del producto es obligatorio.");
    if (!nuevoProducto.nombreProducto.trim()) return toast.error("El nombre del producto es obligatorio.");
    if (nuevoProducto.categoriaID === "") return toast.error("Selecciona una categoría.");
    if (nuevoProducto.marcaID === "") return toast.error("Selecciona una marca.");
    const impuestoID = nuevoProducto.impuestoID.trim();
    const impuestoSeleccionado = impuestosActivos.find((i) => i.impuestoID.trim().toLowerCase() === impuestoID.toLowerCase());
    if (!impuestoSeleccionado) return toast.error("Selecciona un impuesto activo válido.");
    if (!Number.isFinite(nuevoProducto.precioVenta) || nuevoProducto.precioVenta < 0) return toast.error("El precio debe ser un valor válido mayor o igual a 0.");
    setSavingProducto(true);
    try {
      await productosApi.create({
        productoID: nuevoProducto.productoID.trim(),
        codigoBarras: nuevoProducto.codigoBarras.trim(),
        nombreProducto: nuevoProducto.nombreProducto.trim(),
        categoriaID: Number(nuevoProducto.categoriaID),
        marcaID: Number(nuevoProducto.marcaID),
        impuestoID: impuestoSeleccionado.impuestoID.trim(),
        ...(nuevoProducto.proveedorID ? { proveedorID: nuevoProducto.proveedorID } : {}),
        precioVenta: nuevoProducto.precioVenta,
        stockActual: 0,
        costoPonderado: 0,
        activo: nuevoProducto.activo,
      });
      toast.success("Producto creado.");
      setNuevoProducto(null);
      productos.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSavingProducto(false); }
  };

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
  const exportarExistenciasExcel = () => {
    const filas: (string | number)[][] = [
      ["SKU", "Producto", "Categoría", "Marca", "Proveedor", "Stock", "Costo unitario", "Valor inventario"],
      ...existenciasReporte.map((row) => [row.sku, row.producto, row.categoria, row.marca, row.proveedor, row.stock, row.costo, row.valor]),
    ];
    const contenido = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Existencias"><Table>${filas.map((fila) => `<Row>${fila.map(excelCell).join("")}</Row>`).join("")}</Table></Worksheet></Workbook>`;
    const url = URL.createObjectURL(new Blob([contenido], { type: "application/vnd.ms-excel;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `existencias-${new Date().toISOString().slice(0, 10)}.xls`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const stockCols: Column<Producto>[] = [
    { key: "productoID", header: "SKU", sort: (p) => p.productoID }, { key: "nombreProducto", header: "Producto", sort: (p) => p.nombreProducto },
    { key: "cat", header: "Categoría", render: (p) => nomCategoria(p) },
    { key: "marca", header: "Marca", render: (p) => nomMarca(p) },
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
      <PageHeader title="Inventario y Kardex" subtitle="Stock en tiempo real y trazabilidad de movimientos" actions={<><button className={btn.secondary} disabled={productos.loading || !!productos.error} onClick={() => setNuevoProducto({ ...PRODUCTO_VACIO, productoID: siguienteProductoID })}><Plus className="h-4 w-4" />Nuevo producto</button><button className={btn.secondary} onClick={() => setCatalogoNuevo({ tipo: "categoria", nombre: "" })}><Plus className="h-4 w-4" />Nueva categoría</button><button className={btn.secondary} onClick={() => setCatalogoNuevo({ tipo: "marca", nombre: "" })}><Plus className="h-4 w-4" />Nueva marca</button><button className={btn.primary} onClick={() => setAjuste({ productoID: "", cantidad: 0, motivo: "" })}><Plus className="h-4 w-4" />Ajuste manual</button></>} />
      <div className="grid sm:grid-cols-3 gap-3">
        <KpiCard label="Productos activos" value={String(ps.filter((p) => p.activo !== false).length)} />
        <KpiCard label="Valor del inventario (costo)" value={money(valorInventario)} tone="green" />
        <KpiCard label={`Con stock ≤ ${umbral}`} value={String(bajos.length)} tone={bajos.length ? "red" : "green"} hint="Candidatos a reposición" />
      </div>
      {!FRONTEND_WRITES_KARDEX && <p className="text-xs text-[#64748b] bg-white border border-[#e2e8f0] rounded-lg p-3 no-print">El Kardex muestra lo que registra el backend. El frontend no escribe movimientos de venta/compra/devolución (VITE_FRONTEND_WRITES_KARDEX=false).</p>}
      <div className="flex gap-1 border-b border-[#e2e8f0]">{(["stock", "movimientos"] as const).map((v) => <button key={v} onClick={() => setVista(v)} className={`px-4 py-2 text-sm border-b-2 -mb-px capitalize ${vista === v ? "border-[#1E3A8A] text-[#1E3A8A] font-medium" : "border-transparent text-[#64748b]"}`}>{v === "stock" ? "Existencias" : "Movimientos"}</button>)}</div>
      {vista === "stock" ? (
        <>
          {(cats.error || marcas.error) && <div role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg p-3">{cats.error && <p>Error al cargar categorías: {cats.error}</p>}{marcas.error && <p>Error al cargar marcas: {marcas.error}</p>}<button className="underline mt-1" onClick={() => { cats.reload(); marcas.reload(); }}>Reintentar catálogos</button></div>}
          <DataTable rows={stockRows} columns={stockCols} rowKey={(p) => p.productoID} loading={productos.loading} error={productos.error} onRetry={productos.reload} searchText={(p) => `${p.productoID} ${p.codigoBarras} ${p.nombreProducto}`}
            filters={<><select aria-label="Producto" className={`${inputCls} md:w-48`} value={existenciaProductoSel} onChange={(e) => setExistenciaProductoSel(e.target.value)}><option value="">Todos los productos</option>{ps.map((p) => <option key={p.productoID} value={p.productoID}>{p.nombreProducto}</option>)}</select>
              <select aria-label="Marca" className={`${inputCls} md:w-40`} value={existenciaMarcaSel} onChange={(e) => setExistenciaMarcaSel(e.target.value)}><option value="">Todas las marcas</option>{(marcas.data ?? []).map((m) => <option key={m.marcaID} value={m.marcaID}>{m.nombreMarca}</option>)}</select>
              <select aria-label="Categoría" className={`${inputCls} md:w-44`} value={catSel} onChange={(e) => setCatSel(e.target.value)}><option value="">Todas las categorías</option>{(cats.data ?? []).map((c) => <option key={c.categoriaID} value={c.categoriaID}>{c.nombreCategoria}</option>)}</select>
              <select aria-label="Proveedor" className={`${inputCls} md:w-48`} value={existenciaProveedorSel} onChange={(e) => setExistenciaProveedorSel(e.target.value)}><option value="">Todos los proveedores</option>{(proveedores.data ?? []).map((p) => <option key={p.proveedorID} value={p.proveedorID}>{p.razonSocial}</option>)}</select>
              <label className="flex items-center gap-2 text-sm whitespace-nowrap"><input type="checkbox" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)} />Stock bajo (≤</label><input aria-label="Umbral" type="number" min={0} className={`${inputCls} w-20`} value={umbral} onChange={(e) => { const n = Math.max(0, Number(e.target.value) || 0); setUmbral(n); localStorage.setItem(UMBRAL_KEY, String(n)); }} /><span className="text-sm">)</span></>}
            toolbar={<><button className={btn.secondary} onClick={exportarExistenciasExcel} disabled={!stockRows.length}><FileSpreadsheet className="h-4 w-4" />Excel</button><button className={btn.secondary} onClick={() => setImprimirExistencias(true)} disabled={!stockRows.length}><FileText className="h-4 w-4" />PDF</button></>} />
        </>
      ) : (
        <>
        <DataTable rows={movRows} columns={movCols} rowKey={(m) => String(m.movimientoID)} loading={productos.loading || movs.loading} error={movs.error} onRetry={movs.reload} searchText={(m) => `${nomProd(m.productoID)} ${m.referenciaDocumento} ${m.motivo}`} emptyTitle="Sin movimientos"
          filters={<><select aria-label="Producto" className={`${inputCls} md:w-56`} value={productoSel} onChange={(e) => setProductoSel(e.target.value)}><option value="">Todos los productos</option>{ps.map((p) => <option key={p.productoID} value={p.productoID}>{p.nombreProducto}</option>)}</select>
            <select aria-label="Marca" className={`${inputCls} md:w-40`} value={movMarcaSel} onChange={(e) => setMovMarcaSel(e.target.value)}><option value="">Todas las marcas</option>{(marcas.data ?? []).map((m) => <option key={m.marcaID} value={m.marcaID}>{m.nombreMarca}</option>)}</select>
            <select aria-label="Categoría" className={`${inputCls} md:w-44`} value={movCategoriaSel} onChange={(e) => setMovCategoriaSel(e.target.value)}><option value="">Todas las categorías</option>{(cats.data ?? []).map((c) => <option key={c.categoriaID} value={c.categoriaID}>{c.nombreCategoria}</option>)}</select>
            <select aria-label="Proveedor" className={`${inputCls} md:w-48`} value={movProveedorSel} onChange={(e) => setMovProveedorSel(e.target.value)}><option value="">Todos los proveedores</option>{(proveedores.data ?? []).map((p) => <option key={p.proveedorID} value={p.proveedorID}>{p.razonSocial}</option>)}</select>
            <select aria-label="Tipo" className={`${inputCls} md:w-40`} value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos</option><option>Entrada</option><option>Salida</option><option>Ajuste</option></select>
            <select aria-label="Periodo de movimientos" className={`${inputCls} md:w-40`} value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)}><option value="todos">Todo el tiempo</option><option value="semana">Semana</option><option value="mes">Mes</option><option value="año">Año</option></select>
            {periodo !== "todos" && <input aria-label="Fecha de referencia" type="date" className={`${inputCls} md:w-44`} value={fechaReferencia} onChange={(e) => setFechaReferencia(e.target.value)} />}</>}
          toolbar={<button className={btn.secondary} onClick={exportar}><Download className="h-4 w-4" />CSV</button>} />
        <Card className="p-4">
          <div className="flex items-start justify-between gap-3 mb-3"><div><h3 className="font-semibold text-[#1e293b]">Sugeridos para reposición</h3><p className="text-xs text-[#64748b]">Productos con stock ≤ {umbral} que coinciden con los filtros de producto, marca, categoría y proveedor.</p></div><Badge tone={sugeridos.length ? "amber" : "green"}>{sugeridos.length} producto(s)</Badge></div>
          {sugeridos.length ? <ul className="divide-y divide-[#f1f5f9]">{sugeridos.map((p) => <li key={p.productoID} className="py-2 flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate">{p.nombreProducto} <span className="text-xs text-[#64748b]">({p.productoID})</span></span><span className="flex items-center gap-3 shrink-0"><Badge tone={p.stockActual <= 0 ? "red" : "amber"}>Stock {p.stockActual}</Badge><button className={btn.ghost} onClick={() => setProductoSel(p.productoID)}>Ver movimientos</button></span></li>)}</ul> : <p className="text-sm text-[#64748b]">{bajos.length ? "No hay productos con stock bajo que coincidan con los filtros." : "No hay productos con stock bajo."}</p>}
        </Card>
        </>
      )}
      <Modal open={!!nuevoProducto} onClose={() => !savingProducto && setNuevoProducto(null)} title="Crear producto" footer={<><button className={btn.secondary} onClick={() => setNuevoProducto(null)} disabled={savingProducto}>Cancelar</button><button className={btn.primary} onClick={guardarProducto} disabled={savingProducto || cats.loading || marcas.loading || impuestos.loading || !!cats.error || !!marcas.error || !!impuestos.error || !cats.data?.length || !marcas.data?.length || !impuestosActivos.length}>{savingProducto ? "Guardando…" : "Crear producto"}</button></>}>
        {nuevoProducto && <div className="space-y-3">
          {(cats.error || marcas.error || impuestos.error) && <div role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg p-3">No se pudieron cargar los catálogos requeridos. <button className="underline" onClick={() => { cats.reload(); marcas.reload(); impuestos.reload(); }}>Reintentar</button></div>}
          {proveedores.error && <div role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg p-3">No se pudieron cargar los proveedores. No podrás asignar uno hasta reintentar. <button className="underline" onClick={proveedores.reload}>Reintentar</button></div>}
          {(!cats.loading && !marcas.loading && !impuestos.loading && (!cats.data?.length || !marcas.data?.length || !impuestosActivos.length)) && <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-3">Para crear productos debes tener categorías, marcas e impuestos activos. Configura un impuesto de 0% para productos exentos.</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Nombre *"><input className={inputCls} value={nuevoProducto.nombreProducto} onChange={(e) => setNuevoProducto({ ...nuevoProducto, nombreProducto: e.target.value })} /></Field>
            <Field label="ID producto *"><input className={inputCls} value={nuevoProducto.productoID} readOnly /><span className="text-xs text-[#64748b]">Asignado automáticamente</span></Field>
            <Field label="Código de barras"><input className={inputCls} value={nuevoProducto.codigoBarras} onChange={(e) => setNuevoProducto({ ...nuevoProducto, codigoBarras: e.target.value })} /></Field>
            <Field label="Marca *"><select className={inputCls} value={nuevoProducto.marcaID} onChange={(e) => setNuevoProducto({ ...nuevoProducto, marcaID: e.target.value ? Number(e.target.value) : "" })}><option value="">Selecciona…</option>{(marcas.data ?? []).map((m) => <option key={m.marcaID} value={m.marcaID}>{m.nombreMarca}</option>)}</select></Field>
            <Field label="Categoría *"><select className={inputCls} value={nuevoProducto.categoriaID} onChange={(e) => setNuevoProducto({ ...nuevoProducto, categoriaID: e.target.value ? Number(e.target.value) : "" })}><option value="">Selecciona…</option>{(cats.data ?? []).map((c) => <option key={c.categoriaID} value={c.categoriaID}>{c.nombreCategoria}</option>)}</select></Field>
            <Field label="Proveedor"><select className={inputCls} value={nuevoProducto.proveedorID} onChange={(e) => setNuevoProducto({ ...nuevoProducto, proveedorID: e.target.value })} disabled={proveedores.loading || !!proveedores.error}><option value="">Sin proveedor</option>{(proveedores.data ?? []).map((p) => <option key={p.proveedorID} value={p.proveedorID}>{p.razonSocial}</option>)}</select></Field>
            <Field label="Precio de venta *"><input className={inputCls} type="number" min={0} step="0.01" value={nuevoProducto.precioVenta} onChange={(e) => setNuevoProducto({ ...nuevoProducto, precioVenta: e.target.value === "" ? 0 : Number(e.target.value) })} /></Field>
            <Field label="IVA / exento *"><select className={inputCls} value={nuevoProducto.impuestoID} onChange={(e) => setNuevoProducto({ ...nuevoProducto, impuestoID: e.target.value })}><option value="">Selecciona…</option>{impuestosActivos.map((i) => <option key={i.impuestoID} value={i.impuestoID}>{i.porcentaje === 0 ? `${i.concepto} (0% · Exento)` : `${i.concepto} (${i.porcentaje}%)`}</option>)}</select></Field>
            <Field label="Estado" className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" checked={nuevoProducto.activo} onChange={(e) => setNuevoProducto({ ...nuevoProducto, activo: e.target.checked })} /><span className="text-sm">{nuevoProducto.activo ? "Activo" : "Inactivo"}</span></Field>
          </div>
        </div>}
      </Modal>
      <PrintModal open={imprimirExistencias} onClose={() => setImprimirExistencias(false)} title="Inventario - Existencias">
        <ExistenciasPrint rows={existenciasReporte} filtros={filtrosExistencias} />
      </PrintModal>
      <Modal open={!!catalogoNuevo} onClose={() => !savingCatalogo && setCatalogoNuevo(null)} title={`Crear ${catalogoNuevo?.tipo === "categoria" ? "categoría" : "marca"}`} footer={<><button className={btn.secondary} onClick={() => setCatalogoNuevo(null)} disabled={savingCatalogo}>Cancelar</button><button className={btn.primary} onClick={guardarCatalogo} disabled={savingCatalogo}>{savingCatalogo ? "Guardando…" : "Guardar"}</button></>}>
        {catalogoNuevo && <Field label={`Nombre de ${catalogoNuevo.tipo === "categoria" ? "la categoría" : "la marca"} *`}><input className={inputCls} value={catalogoNuevo.nombre} onChange={(e) => setCatalogoNuevo({ ...catalogoNuevo, nombre: e.target.value })} autoFocus /></Field>}
      </Modal>
      <Modal open={!!ajuste} onClose={() => !saving && setAjuste(null)} title="Ajuste manual de inventario" footer={<><button className={btn.secondary} onClick={() => setAjuste(null)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardarAjuste} disabled={saving}>{saving ? "Guardando…" : "Aplicar"}</button></>}>
        {ajuste && <div className="space-y-3">
          <Field label="Producto *"><select className={inputCls} value={ajuste.productoID} onChange={(e) => setAjuste({ ...ajuste, productoID: e.target.value })}><option value="">Selecciona…</option>{ps.map((p) => <option key={p.productoID} value={p.productoID}>{p.nombreProducto} (stock {p.stockActual})</option>)}</select></Field>
          <Field label="Cantidad (+ suma, − resta) *"><input type="number" className={inputCls} value={ajuste.cantidad} onChange={(e) => setAjuste({ ...ajuste, cantidad: Math.trunc(Number(e.target.value) || 0) })} /></Field>
          <Field label="Motivo *"><input className={inputCls} value={ajuste.motivo} onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })} placeholder="Conteo físico, merma, daño…" /></Field></div>}
      </Modal>
    </div>
  );
}
