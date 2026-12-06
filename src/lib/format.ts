const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const num = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
export const money = (v: number | null | undefined) => cop.format(Number.isFinite(v as number) ? (v as number) : 0);
export const number = (v: number | null | undefined) => num.format(Number.isFinite(v as number) ? (v as number) : 0);
const parseDate = (iso?: string | null): Date | null => {
  if (!iso) return null;
  const value = String(iso).trim();
  if (!value) return null;

  const aspNetDate = value.match(/^\/Date\((-?\d+)\)\/$/);
  if (aspNetDate) {
    const d = new Date(Number(aspNetDate[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const dateOnly = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (dateOnly) {
    const d = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) {
    const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const sqlDateTime = value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?([zZ]|[+-]\d{2}:?\d{2})?$/);
  const normalized = sqlDateTime
    ? `${sqlDateTime[1]}T${sqlDateTime[2]}${sqlDateTime[3] ? `.${sqlDateTime[3].slice(0, 3).padEnd(3, "0")}` : ""}${sqlDateTime[4] ?? ""}`
    : value;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
};
export const fmtDate = (iso?: string | null) => {
  const d = parseDate(iso);
  if (!d) return "—";
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" });
};
export const fmtDateTime = (iso?: string | null) => {
  const d = parseDate(iso);
  if (!d) return "—";
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("es-CO", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
export const isSameDay = (iso: string, ref = new Date()) => {
  const d = new Date(iso);
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth() && d.getDate() === ref.getDate();
};
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
