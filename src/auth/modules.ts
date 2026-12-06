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
