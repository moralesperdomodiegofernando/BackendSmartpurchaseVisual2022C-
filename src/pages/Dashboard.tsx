import { useMemo } from "react";
import { Link } from "react-router";
import { AlertTriangle, DollarSign, Package, Plus, ShoppingCart, Users } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAsync } from "../lib/useAsync";
import { clientesApi, ordenesApi, productosApi, ventasApi } from "../services/endpoints";
import { Badge, Card, ErrorState, Loading, PageHeader, btn } from "../components/common/ui";
import { fmtDateTime, isSameDay, money } from "../lib/format";
import { useAuth } from "../auth/AuthContext";

export default function Dashboard() {
  const { user, can } = useAuth();
  const ventas = useAsync(ventasApi.list, []); const productos = useAsync(productosApi.list, []); const clientes = useAsync(clientesApi.list, []);
  const ordenes = useAsync(() => (can("compras") ? ordenesApi.list() : Promise.resolve([])), []);
  const loading = ventas.loading || productos.loading || clientes.loading; const error = ventas.error || productos.error || clientes.error;

  const d = useMemo(() => {
    const vs = (ventas.data ?? []).filter((v) => v.estado === "COMPLETADA"); const ps = productos.data ?? [];
    const hoy = vs.filter((v) => isSameDay(v.fechaVenta));
    const dias = Array.from({ length: 7 }, (_, i) => { const dt = new Date(); dt.setDate(dt.getDate() - (6 - i)); return dt; });
    const serie = dias.map((dt) => ({ dia: dt.toLocaleDateString("es-CO", { weekday: "short", day: "2-digit" }), total: vs.filter((v) => isSameDay(v.fechaVenta, dt)).reduce((s, v) => s + v.total, 0) }));
    const mes = vs.filter((v) => { const f = new Date(v.fechaVenta), n = new Date(); return f.getMonth() === n.getMonth() && f.getFullYear() === n.getFullYear(); });
    return { hoyTotal: hoy.reduce((s, v) => s + v.total, 0), hoyN: hoy.length, mesTotal: mes.reduce((s, v) => s + v.total, 0), serie, bajos: ps.filter((p) => p.stockActual <= 5).sort((a, b) => a.stockActual - b.stockActual).slice(0, 6), valorInv: ps.reduce((s, p) => s + p.stockActual * p.costoPonderado, 0), recientes: [...vs].sort((a, b) => +new Date(b.fechaVenta) - +new Date(a.fechaVenta)).slice(0, 5), pendientes: (ordenes.data ?? []).filter((o) => o.estado === "Pendiente").length };
  }, [ventas.data, productos.data, ordenes.data]);

  return (
    <div className="module-page module-dashboard space-y-5">
      <PageHeader
        title={`Hola, ${user?.nombreCompleto?.split(" ")[0] ?? ""}`}
        subtitle="Resumen operativo calculado con los datos reales del sistema"
        actions={<>
          <span className="inline-flex min-h-10 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-sm">
            {new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "long" }).format(new Date())}
          </span>
          {can("ventas") && <Link to="/ventas" className={`${btn.secondary} min-h-10 border-blue-200 px-3 text-blue-700 hover:bg-blue-50`}>
            <Plus className="h-4 w-4" />Nueva Venta
          </Link>}
        </>}
      />
      {loading ? <Loading /> : error ? <ErrorState message={error} onRetry={() => { ventas.reload(); productos.reload(); clientes.reload(); }} /> : (<>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="flex items-center gap-4 rounded-2xl border-slate-200/80 p-5 shadow-xs">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><DollarSign className="h-5 w-5" /></div>
            <div className="min-w-0"><p className="text-sm font-medium text-slate-600">Ventas de hoy</p><p className="mt-1 break-words text-2xl font-semibold text-slate-900 tabular-nums">{money(d.hoyTotal)}</p><p className="mt-1 text-xs text-slate-500">{d.hoyN} factura(s)</p></div>
          </Card>
          <Card className="flex items-center gap-4 rounded-2xl border-slate-200/80 p-5 shadow-xs">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><ShoppingCart className="h-5 w-5" /></div>
            <div className="min-w-0"><p className="text-sm font-medium text-slate-600">Ventas del mes</p><p className="mt-1 break-words text-2xl font-semibold text-slate-900 tabular-nums">{money(d.mesTotal)}</p><p className="mt-1 text-xs text-slate-500">Mes en curso</p></div>
          </Card>
          <Card className="flex items-center gap-4 rounded-2xl border-slate-200/80 p-5 shadow-xs">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600"><Package className="h-5 w-5" /></div>
            <div className="min-w-0"><p className="text-sm font-medium text-slate-600">Valor del inventario</p><p className="mt-1 break-words text-2xl font-semibold text-slate-900 tabular-nums">{money(d.valorInv)}</p><p className="mt-1 text-xs text-slate-500">{productos.data?.length ?? 0} productos</p></div>
          </Card>
          <Card className="flex items-center gap-4 rounded-2xl border-slate-200/80 p-5 shadow-xs">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600"><Users className="h-5 w-5" /></div>
            <div className="min-w-0"><p className="text-sm font-medium text-slate-600">Clientes</p><p className="mt-1 break-words text-2xl font-semibold text-slate-900 tabular-nums">{String(clientes.data?.length ?? 0)}</p>{can("compras") && <p className="mt-1 text-xs text-slate-500">{d.pendientes} OC pendientes</p>}</div>
          </Card>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="min-w-0 p-4 sm:p-5 lg:col-span-8">
            <h3 className="mb-1 text-base font-semibold text-slate-900">Ventas últimos 7 días</h3>
            <p className="mb-4 text-xs text-slate-500">Ingresos registrados por día</p>
            <div className="h-64 min-w-0 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={d.serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashboard-sales-gradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 6" />
                  <XAxis dataKey="dia" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(v) => (v >= 1e6 ? `${v / 1e6}M` : v >= 1e3 ? `${v / 1e3}k` : String(v))} width={42} />
                  <Tooltip
                    formatter={(v: number) => money(v)}
                    contentStyle={{ border: "1px solid var(--border)", borderRadius: 12, backgroundColor: "var(--card)", color: "var(--card-foreground)", boxShadow: "0 8px 24px rgba(15, 23, 42, 0.1)" }}
                    labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                  />
                  <Area type="monotone" dataKey="total" stroke="var(--chart-1)" strokeWidth={3} fill="url(#dashboard-sales-gradient)" activeDot={{ r: 5, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="p-4 sm:p-5 lg:col-span-4">
            <h3 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900"><AlertTriangle className="h-4 w-4 text-amber-600" />Stock bajo (≤ 5)</h3>
            <p className="mb-3 text-xs text-slate-500">Productos que requieren seguimiento</p>
            {d.bajos.length === 0 ? <p className="py-4 text-sm text-slate-500">Todo el inventario está por encima del umbral.</p> : <ul className="divide-y divide-slate-100">{d.bajos.map((p) => <li key={p.productoID} className="flex items-center justify-between gap-3 py-3 text-sm"><span className="min-w-0 break-words text-slate-700">{p.nombreProducto}</span><span className={`inline-flex min-w-7 shrink-0 justify-center rounded-full px-2 py-1 text-xs font-semibold tabular-nums ${p.stockActual <= 0 ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-700"}`}>{p.stockActual}</span></li>)}</ul>}
            {can("kardex") && <Link to="/kardex" className="mt-4 inline-flex min-h-10 items-center text-sm font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900">Ver inventario <span className="ml-1" aria-hidden="true">→</span></Link>}
          </Card>
        </div>
        <Card className="overflow-hidden rounded-2xl border-slate-200/80 shadow-xs">
          <div className="flex flex-col gap-1 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-5">
            <div><h3 className="text-base font-semibold text-slate-900">Últimas facturas</h3><p className="text-xs text-slate-500">Ventas completadas recientes</p></div>
            {d.recientes.length > 0 && <span className="text-xs text-slate-500">{d.recientes.length} registros</span>}
          </div>
          {d.recientes.length === 0 ? <p className="px-5 py-8 text-sm text-slate-500">Aún no hay ventas.</p> : (
            <div className="overflow-x-auto overscroll-x-contain">
              <table aria-label="Últimas facturas" className="w-full min-w-[720px] border-collapse text-sm">
                <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-5 py-3">Documento</th>
                    <th scope="col" className="px-5 py-3">Cliente</th>
                    <th scope="col" className="px-5 py-3">Fecha</th>
                    <th scope="col" className="px-5 py-3">Estado</th>
                    <th scope="col" className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {d.recientes.map((v) => (
                    <tr key={v.facturaID} className="transition-colors hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-800">{v.facturaID}</td>
                      <td className="max-w-[280px] px-5 py-3 text-slate-600">{v.nombreCliente || clientes.data?.find((cliente) => cliente.clienteID === v.clienteID)?.nombreCompleto || v.clienteID || "—"}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">{fmtDateTime(v.fechaVenta)}</td>
                      <td className="px-5 py-3"><Badge tone={v.estado === "COMPLETADA" ? "green" : "slate"}>{v.estado}</Badge></td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-900 tabular-nums">{money(v.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </>)}
    </div>
  );
}
