import { LayoutDashboard, FileText, ShoppingCart, Undo2, ShoppingBag, Package, Wallet, BookOpen, Users, Settings } from "lucide-react";

/** ModuloID guardado en UsuarioPermisos. Cambiar un id aquí requiere migrar los permisos existentes. */
export const MODULES = [
  { id: "dashboard", path: "/", label: "Dashboard", icon: LayoutDashboard },
  { id: "cotizaciones", path: "/cotizaciones", label: "Cotizaciones", icon: FileText },
  { id: "ventas", path: "/ventas", label: "Ventas / Facturación", icon: ShoppingCart },
  { id: "devoluciones", path: "/devoluciones", label: "Devoluciones", icon: Undo2 },
  { id: "compras", path: "/compras", label: "Compras / Orden de compra", icon: ShoppingBag },
  { id: "kardex", path: "/kardex", label: "Inventario / Kardex", icon: Package },
  { id: "catalogos", path: "/catalogos", label: "Catálogos", icon: BookOpen },
  { id: "terceros", path: "/terceros", label: "Clientes y Proveedores", icon: Users },
  { id: "tesoreria", path: "/tesoreria", label: "Tesorería y Caja", icon: Wallet },
  { id: "ajustes", path: "/ajustes", label: "Ajustes y Seguridad", icon: Settings },
] as const;
export type ModuloId = (typeof MODULES)[number]["id"];

export type RoleAccessId =
  | Exclude<ModuloId, "devoluciones" | "terceros">
  | "devoluciones-ventas"
  | "devoluciones-compras"
  | "clientes"
  | "proveedores";

export const ROLE_ACCESS_LABELS: Record<RoleAccessId, string> = {
  dashboard: "Dashboard",
  cotizaciones: "Cotizaciones",
  ventas: "Ventas / Facturación",
  "devoluciones-ventas": "Devolución de ventas",
  "devoluciones-compras": "Devolución de compras",
  compras: "Compras / Orden de compra",
  kardex: "Inventario / Kardex",
  catalogos: "Catálogos",
  clientes: "Clientes",
  proveedores: "Proveedores",
  tesoreria: "Tesorería y Caja",
  ajustes: "Ajustes y Seguridad",
};

const ROLE_ACCESS: Record<string, readonly RoleAccessId[]> = {
  cajero: ["dashboard", "cotizaciones", "ventas", "devoluciones-ventas", "clientes"],
  auxiliardeinventario: ["dashboard", "compras", "devoluciones-compras", "kardex", "proveedores"],
  bodeguero: ["dashboard", "compras", "devoluciones-compras"],
  administrador: [
    "dashboard", "cotizaciones", "ventas", "devoluciones-ventas", "devoluciones-compras",
    "compras", "kardex", "catalogos", "clientes", "proveedores", "tesoreria", "ajustes",
  ],
};

const MODULE_ACCESS: Record<ModuloId, readonly RoleAccessId[]> = {
  dashboard: ["dashboard"],
  cotizaciones: ["cotizaciones"],
  ventas: ["ventas"],
  devoluciones: ["devoluciones-ventas", "devoluciones-compras"],
  compras: ["compras"],
  kardex: ["kardex"],
  catalogos: ["catalogos"],
  terceros: ["clientes", "proveedores"],
  tesoreria: ["tesoreria"],
  ajustes: ["ajustes"],
};

export const normalizeRoleName = (name: string): string =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const roleAccessForName = (name: string): readonly RoleAccessId[] | null =>
  ROLE_ACCESS[normalizeRoleName(name)] ?? null;

export const roleAllowsModule = (roleName: string, modulo: ModuloId): boolean => {
  const access = roleAccessForName(roleName);
  return access !== null && MODULE_ACCESS[modulo].some((id) => access.includes(id));
};
