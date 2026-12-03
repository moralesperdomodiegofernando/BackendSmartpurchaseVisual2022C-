import { useMemo } from "react";
import { Link } from "react-router";
import { AlertTriangle, DollarSign, Package, ShoppingCart, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAsync } from "../lib/useAsync";
import { clientesApi, ordenesApi, productosApi, ventasApi } from "../services/endpoints";
import { Card, ErrorState, KpiCard, Loading, PageHeader } from "../components/common/ui";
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
    <div className="space-y-5">
      <PageHeader title={`Hola, ${user?.nombreCompleto?.split(" ")[0] ?? ""}`} subtitle="Resumen operativo calculado con los datos reales del sistema" />
      {loading ? <Loading /> : error ? <ErrorState message={error} onRetry={() => { ventas.reload(); productos.reload(); clientes.reload(); }} /> : (<>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <KpiCard label="Ventas de hoy" value={money(d.hoyTotal)} hint={`${d.hoyN} factura(s)`} icon={<DollarSign className="h-5 w-5" />} tone="green" />
          <KpiCard label="Ventas del mes" value={money(d.mesTotal)} icon={<ShoppingCart className="h-5 w-5" />} />
          <KpiCard label="Valor del inventario" value={money(d.valorInv)} hint={`${productos.data?.length ?? 0} productos`} icon={<Package className="h-5 w-5" />} tone="amber" />
          <KpiCard label="Clientes" value={String(clientes.data?.length ?? 0)} hint={can("compras") ? `${d.pendientes} OC pendientes` : undefined} icon={<Users className="h-5 w-5" />} />
        </div>
        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2 p-4"><h3 className="font-medium text-[#1e293b] mb-3">Ventas últimos 7 días</h3>
            <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={d.serie}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="dia" fontSize={12} /><YAxis fontSize={12} tickFormatter={(v) => (v >= 1e6 ? `${v / 1e6}M` : v >= 1e3 ? `${v / 1e3}k` : String(v))} /><Tooltip formatter={(v: number) => money(v)} /><Bar dataKey="total" fill="#1E3A8A" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
          <Card className="p-4"><h3 className="font-medium text-[#1e293b] mb-3 flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-600" />Stock bajo (≤ 5)</h3>
            {d.bajos.length === 0 ? <p className="text-sm text-[#64748b]">Todo el inventario está por encima del umbral.</p> : <ul className="divide-y divide-[#f1f5f9]">{d.bajos.map((p) => <li key={p.productoID} className="py-2 flex justify-between text-sm"><span className="truncate pr-2">{p.nombreProducto}</span><b className={p.stockActual <= 0 ? "text-red-600" : "text-amber-600"}>{p.stockActual}</b></li>)}</ul>}
            {can("kardex") && <Link to="/kardex" className="text-xs text-[#1E3A8A] underline mt-3 inline-block">Ver inventario</Link>}</Card>
        </div>
        <Card className="p-4"><h3 className="font-medium text-[#1e293b] mb-3">Últimas facturas</h3>
          {d.recientes.length === 0 ? <p className="text-sm text-[#64748b]">Aún no hay ventas.</p> : <ul className="divide-y divide-[#f1f5f9]">{d.recientes.map((v) => <li key={v.facturaID} className="py-2 flex justify-between text-sm"><span>{v.facturaID} <span className="text-[#94a3b8]">· {fmtDateTime(v.fechaVenta)}</span></span><b>{money(v.total)}</b></li>)}</ul>}</Card>
      </>)}
    </div>
  );
}
