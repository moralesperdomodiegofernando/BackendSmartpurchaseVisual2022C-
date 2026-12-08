import { useSyncExternalStore } from "react";

export interface DatosEmpresa {
  nombre: string;
  nit: string;
  telefono: string;
  correo: string;
  direccion: string;
}

const STORAGE_KEY = "smart-purchase-company-profile";
const datosIniciales: DatosEmpresa = {
  nombre: import.meta.env.VITE_COMPANY_NAME || "Mi Empresa S.A.S.",
  nit: import.meta.env.VITE_COMPANY_NIT || "",
  telefono: import.meta.env.VITE_COMPANY_PHONE || "",
  correo: import.meta.env.VITE_COMPANY_EMAIL || "",
  direccion: import.meta.env.VITE_COMPANY_ADDRESS || "",
};

let snapshot: DatosEmpresa | undefined;
const listeners = new Set<() => void>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSnapshot(): DatosEmpresa {
  if (snapshot) return snapshot;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    snapshot = datosIniciales;
    return snapshot;
  }

  const parsed: unknown = JSON.parse(stored);
  if (!isRecord(parsed)) throw new Error("La configuración guardada de la empresa no es válida.");
  snapshot = {
    nombre: typeof parsed.nombre === "string" ? parsed.nombre : datosIniciales.nombre,
    nit: typeof parsed.nit === "string" ? parsed.nit : datosIniciales.nit,
    telefono: typeof parsed.telefono === "string" ? parsed.telefono : datosIniciales.telefono,
    correo: typeof parsed.correo === "string" ? parsed.correo : datosIniciales.correo,
    direccion: typeof parsed.direccion === "string" ? parsed.direccion : datosIniciales.direccion,
  };
  return snapshot;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function handleStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  snapshot = undefined;
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", handleStorage);
  };
}

export function useDatosEmpresa() {
  return useSyncExternalStore(subscribe, readSnapshot, () => datosIniciales);
}

export function guardarDatosEmpresa(datos: DatosEmpresa) {
  const actualizados = { ...datos };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(actualizados));
  snapshot = actualizados;
  notify();
}
