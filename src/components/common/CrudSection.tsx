import { useState } from "react";
import type { ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAsync } from "../../lib/useAsync";
import { errorMessage } from "../../services/api";
import { DataTable, type Column } from "./DataTable";
import { Field, Modal, btn, inputCls } from "./ui";

export interface FieldDef<T> { name: keyof T & string; label: string; type?: "text" | "number" | "email" | "checkbox" | "select"; required?: boolean; options?: { value: string | number; label: string }[]; lockOnEdit?: boolean; placeholder?: string; min?: number; max?: number; maxLength?: number; }

interface Props<T> {
  title: string; singular: string; idKey: keyof T & string; fields: FieldDef<T>[]; columns: Column<T>[]; empty: Partial<T>;
  api: { list: () => Promise<T[]>; create: (x: Partial<T>) => Promise<unknown>; update: (id: any, x: Partial<T>) => Promise<unknown>; remove?: (id: any) => Promise<unknown> };
  /** si el id lo asigna la BD (autonumérico), no se pide en el formulario */
  autoId?: boolean; search: (r: T) => string; beforeSave?: (x: Partial<T>, editing: boolean) => Partial<T>; renderExtraForm?: (form: Partial<T>) => ReactNode; deps?: unknown[]; pageSizes?: number[];
}

export function CrudSection<T>({ title, singular, idKey, fields, columns, empty, api, autoId, search, beforeSave, renderExtraForm, deps = [], pageSizes }: Props<T>) {
  const lista = useAsync(api.list, deps);
  const [form, setForm] = useState<Partial<T> | null>(null); const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false); const [del, setDel] = useState<T | null>(null);

  const abrir = (r?: T) => { setEditing(!!r); setForm(r ? { ...r } : { ...empty }); };
  const validar = (): string | null => {
    for (const f of fields) {
      if (f.lockOnEdit && editing && f.name !== idKey) continue;
      if (autoId && f.name === idKey) continue;
      const v = (form as any)[f.name];
      if (f.required && (v === undefined || v === null || String(v).trim() === "")) return `«${f.label}» es obligatorio.`;
      if (f.type === "number" && v !== "" && (Number.isNaN(Number(v)) || (f.min !== undefined && Number(v) < f.min) || (f.max !== undefined && Number(v) > f.max))) return `«${f.label}» no es válido.`;
      if (f.type === "email" && v && !/^\S+@\S+\.\S+$/.test(String(v))) return `«${f.label}» no es un correo válido.`;
    }
    return null;
  };
  const guardar = async () => {
    const err = validar(); if (err) return toast.error(err);
    setSaving(true);
    try {
      const payload = beforeSave ? beforeSave(form!, editing) : form!;
      if (editing) await api.update((form as any)[idKey], payload); else await api.create(payload);
      toast.success(`${singular} ${editing ? "actualizado" : "creado"}.`); setForm(null); lista.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const borrar = async () => { if (!del || !api.remove) return; try { await api.remove((del as any)[idKey]); toast.success(`${singular} eliminado.`); setDel(null); lista.reload(); } catch { /* toast */ } };

  return (
    <>
      <DataTable rows={lista.data} columns={columns} rowKey={(r) => String((r as any)[idKey])} loading={lista.loading} error={lista.error} onRetry={lista.reload} pageSizes={pageSizes}
        searchText={search} searchPlaceholder={`Buscar ${title.toLowerCase()}…`} emptyTitle={`Sin ${title.toLowerCase()}`}
        toolbar={<button className={btn.primary} onClick={() => abrir()}><Plus className="h-4 w-4" />Nuevo {singular.toLowerCase()}</button>}
        rowActions={(r) => (<><button className={btn.ghost} title="Editar" aria-label={`Editar ${String((r as any)[idKey])}`} onClick={() => abrir(r)}><Pencil className="h-4 w-4" /><span>Editar</span></button>{api.remove && <button className={btn.ghost} title="Eliminar" aria-label={`Eliminar ${String((r as any)[idKey])}`} onClick={() => setDel(r)}><Trash2 className="h-4 w-4 text-[#dc2626]" /><span>Eliminar</span></button>}</>)} />
      <Modal open={!!form} onClose={() => !saving && setForm(null)} title={`${editing ? "Editar" : "Nuevo"} ${singular.toLowerCase()}`}
        footer={<><button className={btn.secondary} onClick={() => setForm(null)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardar} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button></>}>
        {form && <>
          <div className="grid sm:grid-cols-2 gap-3">
            {fields.filter((f) => !(autoId && f.name === idKey)).map((f) => {
              const v = (form as any)[f.name]; const lock = editing && (f.lockOnEdit || f.name === idKey);
              const set = (x: unknown) => setForm({ ...form, [f.name]: x } as Partial<T>);
              return (
                <Field key={f.name} label={`${f.label}${f.required ? " *" : ""}`} className={f.type === "checkbox" ? "flex items-center gap-2 sm:col-span-2" : ""}>
                  {f.type === "checkbox" ? <input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} /> :
                   f.type === "select" ? <select className={inputCls} value={v ?? ""} onChange={(e) => set(typeof f.options?.[0]?.value === "number" ? Number(e.target.value) : e.target.value)} disabled={lock}><option value="">Selecciona…</option>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select> :
                   <input className={inputCls} type={f.type ?? "text"} value={v ?? ""} placeholder={f.placeholder} min={f.min} max={f.max} maxLength={f.maxLength} disabled={lock} onChange={(e) => set(f.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />}
                </Field>);
            })}
          </div>
          {renderExtraForm?.(form)}
        </>}
      </Modal>
      <Modal open={!!del} onClose={() => setDel(null)} title={`Eliminar ${singular.toLowerCase()}`} footer={<><button className={btn.secondary} onClick={() => setDel(null)}>Cancelar</button><button className={btn.danger} onClick={borrar}>Eliminar</button></>}>
        <p className="text-sm">¿Eliminar <b>{del ? String((del as any)[idKey]) : ""}</b>? Si tiene movimientos asociados la base de datos puede rechazar la operación.</p>
      </Modal>
    </>
  );
}
