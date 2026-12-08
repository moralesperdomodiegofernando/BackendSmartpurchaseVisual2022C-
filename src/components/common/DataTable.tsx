import { type ReactNode, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Card, Empty, ErrorState, Loading, inputCls } from "./ui";

export interface Column<T> { key: string; header: string; render?: (row: T) => ReactNode; sort?: (row: T) => string | number; className?: string; align?: "right" | "left" | "center"; }

interface Props<T> {
  rows: T[] | null; columns: Column<T>[]; rowKey: (r: T) => string; loading?: boolean; error?: string | null; onRetry?: () => void;
  searchText?: (r: T) => string; searchPlaceholder?: string; filters?: ReactNode; toolbar?: ReactNode;
  pageSizes?: number[]; emptyTitle?: string; emptyHint?: string; onRowClick?: (r: T) => void; rowActions?: (r: T) => ReactNode;
}

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

export function DataTable<T>({ rows, columns, rowKey, loading, error, onRetry, searchText, searchPlaceholder = "Buscar…", filters, toolbar, pageSizes = [10, 25, 50], emptyTitle, emptyHint, onRowClick, rowActions }: Props<T>) {
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [size, setSize] = useState(pageSizes[0]);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);

  const filtered = useMemo(() => {
    let r = rows ?? [];
    if (q.trim() && searchText) { const t = q.trim().toLowerCase(); r = r.filter((x) => searchText(x).toLowerCase().includes(t)); }
    if (sort) { const c = columns.find((c) => c.key === sort.key); if (c?.sort) r = [...r].sort((a, b) => { const x = c.sort!(a), y = c.sort!(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; }); }
    return r;
  }, [rows, q, sort, columns, searchText]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  useEffect(() => { setPage(1); }, [q, size, rows]);
  const slice = filtered.slice((page - 1) * size, page * size);

  return (
    <Card>
      <div className="p-3 flex flex-col md:flex-row flex-wrap gap-2 md:items-center border-b border-[#e2e8f0] no-print">
        {searchText && <div className="relative w-full min-w-0 md:w-auto md:min-w-[200px] md:flex-1"><Search className="h-4 w-4 absolute left-3 top-2.5 text-[#94a3b8]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} aria-label="Buscar" className={`${inputCls} pl-9`} /></div>}
        {filters}{toolbar}
      </div>
      {loading ? <Loading /> : error ? <ErrorState message={error} onRetry={onRetry} /> : filtered.length === 0 ? <Empty title={emptyTitle} hint={emptyHint ?? (q ? "Prueba con otro término de búsqueda." : undefined)} /> : (
        <>
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="module-data-table w-full min-w-max text-sm">
              <thead className="bg-[#f8fafc] text-[#475569]"><tr>
                {columns.map((c) => (
                  <th key={c.key} className={`px-4 py-2.5 font-medium whitespace-nowrap ${ALIGN[c.align ?? "left"]} ${c.sort ? "cursor-pointer select-none" : ""}`}
                    onClick={() => c.sort && setSort((s) => (s?.key === c.key ? { key: c.key, dir: (s.dir * -1) as 1 | -1 } : { key: c.key, dir: 1 }))}>
                    <span className="inline-flex items-center gap-1">{c.header}{sort?.key === c.key && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}</span>
                  </th>))}
                {rowActions && <th className="sticky right-0 z-10 bg-[#f8fafc] px-4 py-2.5" />}
              </tr></thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {slice.map((r) => (
                  <tr key={rowKey(r)} onClick={() => onRowClick?.(r)} className={`module-data-row group hover:bg-[#f8fafc] ${onRowClick ? "cursor-pointer" : ""}`}>
                    {columns.map((c) => <td key={c.key} className={`px-4 py-2.5 text-[#1e293b] ${ALIGN[c.align ?? "left"]} ${c.className ?? ""}`}>{c.render ? c.render(r) : String((r as any)[c.key] ?? "—")}</td>)}
                    {rowActions && <td className="module-data-row-actions sticky right-0 z-[1] bg-white px-4 py-2.5 text-right whitespace-nowrap group-hover:bg-[#f8fafc]" style={{ boxShadow: "-4px 0 8px rgba(15, 23, 42, 0.06)" }} onClick={(e) => e.stopPropagation()}>{rowActions(r)}</td>}
                  </tr>))}
              </tbody>
            </table>
          </div>
          <div className="p-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] text-xs text-[#64748b] no-print">
            <span>{filtered.length} registro(s)</span>
            <div className="flex items-center gap-2">
              <select value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Filas por página" className="border border-[#e2e8f0] rounded px-1 py-1 bg-white">{pageSizes.map((s) => <option key={s} value={s}>{s} / pág.</option>)}</select>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Anterior" className="p-1 rounded border border-[#e2e8f0] disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <span>{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Siguiente" className="p-1 rounded border border-[#e2e8f0] disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
