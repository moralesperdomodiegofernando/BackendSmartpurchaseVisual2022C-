import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { toast } from "sonner";
import { authApi } from "../services/endpoints";
import type { SesionUsuario } from "../types";
import { MODULES, normalizeRoleName, roleAccessForName, roleAllowsModule, type ModuloId, type RoleAccessId } from "./modules";

const KEY = "sp.session";

interface Ctx {
  user: SesionUsuario | null;
  login: (email: string, password: string) => Promise<SesionUsuario>;
  logout: () => void;
  can: (m: ModuloId) => boolean;
  canFeature: (feature: Extract<RoleAccessId, "clientes" | "proveedores" | "devoluciones-ventas" | "devoluciones-compras">) => boolean;
  refresh: (patch: Partial<SesionUsuario>) => void;
}
const AuthCtx = createContext<Ctx | null>(null);

const normalizeSession = (raw: unknown): SesionUsuario | null => {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Partial<SesionUsuario>;
  return {
    ...(data as SesionUsuario),
    rolNombre: typeof data.rolNombre === "string" ? data.rolNombre : "",
    permisos: Array.isArray(data.permisos) ? data.permisos : [],
  };
};

const load = (): SesionUsuario | null => {
  try {
    return normalizeSession(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    return null;
  }
};

const isAdmin = (u: SesionUsuario | null | undefined): boolean => {
  if (!u) return false;
  const permisos = Array.isArray(u.permisos) ? u.permisos : [];
  if (roleAccessForName(u.rolNombre ?? "")) return normalizeRoleName(u.rolNombre ?? "") === "administrador";
  return u.rolID === 1 || /admin/i.test(u.rolNombre ?? "") || permisos.includes("*");
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SesionUsuario | null>(load);

  const login = useCallback(async (email: string, password: string) => {
    const s = await authApi.login(email.trim(), password);
    const normalized = normalizeSession(s);
    if (!normalized) throw new Error("El backend devolvió una sesión inválida.");
    localStorage.setItem(KEY, JSON.stringify(normalized));
    setUser(normalized);
    return normalized;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(KEY);
    setUser(null);
  }, []);

  const refresh = useCallback((patch: Partial<SesionUsuario>) => {
    setUser((u) => {
      if (!u) return u;
      const n = normalizeSession({ ...u, ...patch });
      if (n) {
        localStorage.setItem(KEY, JSON.stringify(n));
      }
      return n;
    });
  }, []);

  const can = useCallback(
    (m: ModuloId) => {
      if (!user) return false;
      const roleAccess = roleAccessForName(user.rolNombre ?? "");
      if (roleAccess) return isAdmin(user) || (m === "dashboard" || roleAllowsModule(user.rolNombre ?? "", m));
      const permisos = Array.isArray(user.permisos) ? user.permisos : [];
      return isAdmin(user) || m === "dashboard" || permisos.includes(m);
    },
    [user]
  );

  const canFeature = useCallback(
    (feature: Extract<RoleAccessId, "clientes" | "proveedores" | "devoluciones-ventas" | "devoluciones-compras">) => {
      if (!user) return false;
      const roleAccess = roleAccessForName(user.rolNombre ?? "");
      if (roleAccess) return isAdmin(user) || roleAccess.includes(feature);
      const permisos = Array.isArray(user.permisos) ? user.permisos : [];
      const modulo = feature === "clientes" || feature === "proveedores" ? "terceros" : "devoluciones";
      return isAdmin(user) || permisos.includes(modulo);
    },
    [user]
  );

  const value = useMemo(() => ({ user, login, logout, can, canFeature, refresh }), [user, login, logout, can, canFeature, refresh]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth fuera de AuthProvider");
  return c;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

export function RequireModule({ modulo, children }: { modulo: ModuloId; children: ReactNode }) {
  const { can } = useAuth();
  const allowed = can(modulo);
  useEffect(() => {
    if (!allowed) toast.error("Módulo no autorizado, consulta con el administrador.");
  }, [allowed, modulo]);
  if (allowed) return <>{children}</>;
  const first = MODULES.find((m) => can(m.id));
  return (
    <div className="max-w-md mx-auto mt-24 text-center bg-white border border-[#e2e8f0] rounded-xl p-8">
      <h2 className="text-lg font-semibold text-[#1e293b]">Módulo no autorizado</h2>
      <p className="text-sm text-[#64748b] mt-2">Consulta con el administrador.</p>
      {first && (
        <a href={first.path} className="inline-block mt-4 text-sm text-[#1E3A8A] underline">
          Ir a {first.label}
        </a>
      )}
    </div>
  );
}