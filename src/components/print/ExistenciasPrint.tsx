import { money } from "../../lib/format";
import { EncabezadoEmpresa } from "./DocumentoComercial";

export interface ExistenciaReporte {
  sku: string;
  producto: string;
  categoria: string;
  marca: string;
  proveedor: string;
  stock: number;
  costo: number;
  valor: number;
}

export function ExistenciasPrint({ rows, filtros }: { rows: ExistenciaReporte[]; filtros: string }) {
  const valorTotal = rows.reduce((total, row) => total + row.valor, 0);
  return (
    <div className="space-y-3">
      <div>
        <EncabezadoEmpresa titulo="Reporte de existencias" fecha={new Date().toISOString()} />
        <p>Filtros: {filtros}</p>
      </div>
      <table className="w-full border-collapse text-[9px]">
        <thead><tr className="bg-slate-200">{["SKU", "Producto", "Categoría", "Marca", "Proveedor", "Stock", "Costo", "Valor inventario"].map((heading) => <th key={heading} className="border border-black px-1 py-1 text-left">{heading}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.sku}>
            <td className="border border-black px-1 py-1">{row.sku}</td><td className="border border-black px-1 py-1">{row.producto}</td>
            <td className="border border-black px-1 py-1">{row.categoria}</td><td className="border border-black px-1 py-1">{row.marca}</td>
            <td className="border border-black px-1 py-1">{row.proveedor}</td><td className="border border-black px-1 py-1 text-right">{row.stock}</td>
            <td className="border border-black px-1 py-1 text-right">{money(row.costo)}</td><td className="border border-black px-1 py-1 text-right">{money(row.valor)}</td>
          </tr>)}
          {!rows.length && <tr><td colSpan={8} className="border border-black px-2 py-3 text-center">No hay existencias para los filtros seleccionados.</td></tr>}
        </tbody>
      </table>
      <div className="flex justify-between font-semibold"><span>{rows.length} producto(s)</span><span>Valor total: {money(valorTotal)}</span></div>
    </div>
  );
}
