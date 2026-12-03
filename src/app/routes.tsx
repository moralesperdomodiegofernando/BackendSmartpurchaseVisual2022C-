import { createBrowserRouter, Navigate } from "react-router";
import { RequireAuth, RequireModule } from "../auth/AuthContext";
import type { ModuloId } from "../auth/modules";
import Layout from "../pages/Layout";
import Login from "../pages/Login";
import Dashboard from "../pages/Dashboard";
import Cotizaciones from "../pages/Cotizaciones";
import Ventas from "../pages/Ventas";
import Devoluciones from "../pages/Devoluciones";
import Compras from "../pages/Compras";
import Kardex from "../pages/Kardex";
import Catalogos from "../pages/Catalogos";
import Terceros from "../pages/Terceros";
import Tesoreria from "../pages/Tesoreria";
import Ajustes from "../pages/Ajustes";

const g = (m: ModuloId, el: React.ReactNode) => <RequireModule modulo={m}>{el}</RequireModule>;

export const router = createBrowserRouter([
  { path: "/login", element: <Login /> },
  { path: "/", element: <RequireAuth><Layout /></RequireAuth>, children: [
    { index: true, element: <Dashboard /> },
    { path: "cotizaciones", element: g("cotizaciones", <Cotizaciones />) },
    { path: "ventas", element: g("ventas", <Ventas />) },
    { path: "devoluciones", element: g("devoluciones", <Devoluciones />) },
    { path: "compras", element: g("compras", <Compras />) },
    { path: "kardex", element: g("kardex", <Kardex />) },
    { path: "catalogos", element: g("catalogos", <Catalogos />) },
    { path: "terceros", element: g("terceros", <Terceros />) },
    { path: "tesoreria", element: g("tesoreria", <Tesoreria />) },
    { path: "ajustes", element: g("ajustes", <Ajustes />) },
    { path: "*", element: <Navigate to="/" replace /> },
  ] },
]);
