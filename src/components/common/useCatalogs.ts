import { useAsync } from "../../lib/useAsync";
import { clientesApi, impuestosApi, metodosPagoApi, productosApi, proveedoresApi } from "../../services/endpoints";

/** Catálogos compartidos por Ventas/Cotizaciones/Compras. Un solo hook = una sola forma de cargarlos. */
export function useCatalogs() {
  const productos = useAsync(productosApi.list, []);
  const impuestos = useAsync(impuestosApi.list, []);
  const clientes = useAsync(clientesApi.list, []);
  const proveedores = useAsync(proveedoresApi.list, []);
  const metodos = useAsync(metodosPagoApi.list, []);
  const all = [productos, impuestos, clientes, proveedores, metodos];
  return {
    productos: productos.data ?? [], impuestos: impuestos.data ?? [], clientes: clientes.data ?? [], proveedores: proveedores.data ?? [], metodos: metodos.data ?? [],
    loading: all.some((x) => x.loading), error: all.find((x) => x.error)?.error ?? null,
    reload: () => all.forEach((x) => x.reload()), reloadProductos: productos.reload, reloadClientes: clientes.reload, reloadProveedores: proveedores.reload,
  };
}
