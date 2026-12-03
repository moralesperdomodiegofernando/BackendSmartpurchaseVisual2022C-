import { useState } from "react";
import { CrudSection } from "../components/common/CrudSection";
import { Badge, PageHeader } from "../components/common/ui";
import { useAsync } from "../lib/useAsync";
import { categoriasApi, impuestosApi, marcasApi, metodosPagoApi, productosApi, proveedoresApi } from "../services/endpoints";
import { money } from "../lib/format";
import type { Categoria, ImpuestoDIAN, Marca, MetodoPago, Producto } from "../types";

const TABS = ["Productos", "Categorías", "Marcas", "Impuestos DIAN", "Métodos de pago"] as const;

export default function Catalogos() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Productos");
  const cats = useAsync(categoriasApi.list, []); const marcas = useAsync(marcasApi.list, []); const imp = useAsync(impuestosApi.list, []); const provs = useAsync(proveedoresApi.list, []);
  const nom = <T,>(l: T[] | null, f: (x: T) => boolean, g: (x: T) => string, id: unknown) => { const x = (l ?? []).find(f); return x ? g(x) : String(id); };
  return (
    <div className="space-y-4">
      <PageHeader title="Catálogos" subtitle="Productos, clasificaciones, impuestos DIAN y métodos de pago" />
      <div className="flex gap-1 overflow-x-auto border-b border-[#e2e8f0] no-print">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm whitespace-nowrap border-b-2 -mb-px ${tab === t ? "border-[#1E3A8A] text-[#1E3A8A] font-medium" : "border-transparent text-[#64748b]"}`}>{t}</button>)}</div>

      {tab === "Productos" && !cats.loading && (
        <CrudSection<Producto> title="Productos" singular="Producto" idKey="productoID" api={productosApi} search={(p) => `${p.productoID} ${p.codigoBarras} ${p.nombreProducto}`} deps={[cats.data, marcas.data, imp.data]}
          empty={{ activo: true, stockActual: 0, costoPonderado: 0, precioVenta: 0 }}
          beforeSave={(p) => ({ ...p, categoriaID: Number(p.categoriaID), marcaID: Number(p.marcaID), stockActual: Number(p.stockActual ?? 0), costoPonderado: Number(p.costoPonderado ?? 0), precioVenta: Number(p.precioVenta ?? 0) })}
          fields={[
            { name: "productoID", label: "ID / SKU", required: true }, { name: "codigoBarras", label: "Código de barras" }, { name: "nombreProducto", label: "Nombre", required: true },
            { name: "categoriaID", label: "Categoría", type: "select", required: true, options: (cats.data ?? []).map((c) => ({ value: c.categoriaID, label: c.nombreCategoria })) },
            { name: "marcaID", label: "Marca", type: "select", required: true, options: (marcas.data ?? []).map((m) => ({ value: m.marcaID, label: m.nombreMarca })) },
            { name: "proveedorID", label: "Proveedor", type: "select", options: (provs.data ?? []).map((p) => ({ value: p.proveedorID, label: p.razonSocial })) },
            { name: "impuestoID", label: "Impuesto DIAN", type: "select", required: true, options: (imp.data ?? []).map((i) => ({ value: i.impuestoID, label: `${i.concepto} (${i.porcentaje}%)` })) },
            { name: "stockActual", label: "Stock inicial", type: "number", min: 0, lockOnEdit: true }, { name: "costoPonderado", label: "Costo", type: "number", min: 0 }, { name: "precioVenta", label: "Precio de venta", type: "number", min: 0, required: true },
            { name: "activo", label: "Activo", type: "checkbox" }]}
          columns={[
            { key: "productoID", header: "SKU", sort: (p) => p.productoID }, { key: "nombreProducto", header: "Producto", sort: (p) => p.nombreProducto },
            { key: "cat", header: "Categoría", render: (p) => nom(cats.data, (c) => c.categoriaID === p.categoriaID, (c) => c.nombreCategoria, p.categoriaID) },
            { key: "marca", header: "Marca", render: (p) => nom(marcas.data, (m) => m.marcaID === p.marcaID, (m) => m.nombreMarca, p.marcaID) },
            { key: "iva", header: "IVA", render: (p) => `${imp.data?.find((i) => i.impuestoID === p.impuestoID)?.porcentaje ?? "—"}%` },
            { key: "stockActual", header: "Stock", align: "right", sort: (p) => p.stockActual, render: (p) => <Badge tone={p.stockActual <= 0 ? "red" : p.stockActual <= 5 ? "amber" : "green"}>{p.stockActual}</Badge> },
            { key: "precioVenta", header: "Precio", align: "right", sort: (p) => p.precioVenta, render: (p) => money(p.precioVenta) }]} />)}
      {tab === "Categorías" && <CrudSection<Categoria> title="Categorías" singular="Categoría" idKey="categoriaID" autoId api={categoriasApi} empty={{}} search={(c) => c.nombreCategoria} fields={[{ name: "categoriaID", label: "ID" }, { name: "nombreCategoria", label: "Nombre", required: true }]} columns={[{ key: "categoriaID", header: "ID" }, { key: "nombreCategoria", header: "Nombre" }]} />}
      {tab === "Marcas" && <CrudSection<Marca> title="Marcas" singular="Marca" idKey="marcaID" autoId api={marcasApi} empty={{}} search={(m) => m.nombreMarca} fields={[{ name: "marcaID", label: "ID" }, { name: "nombreMarca", label: "Nombre", required: true }]} columns={[{ key: "marcaID", header: "ID" }, { key: "nombreMarca", header: "Nombre" }]} />}
      {tab === "Impuestos DIAN" && <CrudSection<ImpuestoDIAN> title="Impuestos" singular="Impuesto" idKey="impuestoID" api={impuestosApi} empty={{ activo: true, porcentaje: 19 }} search={(i) => `${i.impuestoID} ${i.concepto}`}
        fields={[{ name: "impuestoID", label: "Código", required: true }, { name: "concepto", label: "Concepto", required: true }, { name: "porcentaje", label: "Porcentaje %", type: "number", required: true, min: 0, max: 100 }, { name: "activo", label: "Activo", type: "checkbox" }]}
        columns={[{ key: "impuestoID", header: "Código" }, { key: "concepto", header: "Concepto" }, { key: "porcentaje", header: "%", align: "right", render: (i) => `${i.porcentaje}%` }, { key: "activo", header: "Estado", render: (i) => <Badge tone={i.activo ? "green" : "slate"}>{i.activo ? "Activo" : "Inactivo"}</Badge> }]} />}
      {tab === "Métodos de pago" && <CrudSection<MetodoPago> title="Métodos de pago" singular="Método" idKey="metodoPagoID" api={metodosPagoApi} empty={{}} search={(m) => `${m.metodoPagoID} ${m.nombre}`} fields={[{ name: "metodoPagoID", label: "Código", required: true }, { name: "nombre", label: "Nombre", required: true }]} columns={[{ key: "metodoPagoID", header: "Código" }, { key: "nombre", header: "Nombre" }]} />}
    </div>
  );
}
