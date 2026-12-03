import { useEffect, useState } from "react";
import { KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { MODULES } from "../auth/modules";
import { useAsync } from "../lib/useAsync";
import { authApi, permisosApi, rolesApi, usuariosApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { CrudSection } from "../components/common/CrudSection";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Card, Field, Loading, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import type { Rol, Usuario } from "../types";

export default function Ajustes() {
  const [tab, setTab] = useState<"usuarios" | "roles" | "permisos">("usuarios");
  return (
    <div className="space-y-4">
      <PageHeader title="Ajustes y seguridad" subtitle="Usuarios, roles y permisos por módulo" />
      <div className="flex gap-1 border-b border-[#e2e8f0] no-print">{(["usuarios", "roles", "permisos"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm capitalize border-b-2 -mb-px ${tab === t ? "border-[#1E3A8A] text-[#1E3A8A] font-medium" : "border-transparent text-[#64748b]"}`}>{t}</button>)}</div>
      {tab === "usuarios" && <Usuarios />}
      {tab === "roles" && <CrudSection<Rol> title="Roles" singular="Rol" idKey="rollID" autoId api={rolesApi} empty={{}} search={(r) => `${r.nombreRol} ${r.descripcion}`} fields={[{ name: "rollID", label: "ID" }, { name: "nombreRol", label: "Nombre", required: true }, { name: "descripcion", label: "Descripción" }]} columns={[{ key: "rollID", header: "ID" }, { key: "nombreRol", header: "Rol" }, { key: "descripcion", header: "Descripción" }]} />}
      {tab === "permisos" && <Permisos />}
    </div>
  );
}

function Usuarios() {
  const { user, logout } = useAuth();
  const lista = useAsync(usuariosApi.list, []); const roles = useAsync(rolesApi.list, []);
  const [form, setForm] = useState<(Partial<Usuario> & { password?: string }) | null>(null); const [editing, setEditing] = useState(false); const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState<{ id: string; password: string } | null>(null); const [del, setDel] = useState<Usuario | null>(null);
  const rol = (id: number) => roles.data?.find((r) => r.rollID === id)?.nombreRol ?? String(id);

  const guardar = async () => {
    if (!form?.nombreCompleto?.trim() || !form.email?.trim() || !form.rolID) return toast.error("Nombre, correo y rol son obligatorios.");
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return toast.error("Correo inválido.");
    if (!editing && (form.password?.length ?? 0) < 8) return toast.error("La contraseña debe tener mínimo 8 caracteres.");
    setSaving(true);
    try {
      if (editing) await usuariosApi.update(form.usuarioID!, { usuarioID: form.usuarioID, nombreCompleto: form.nombreCompleto, email: form.email, rolID: form.rolID, activo: form.activo ?? true, passwordHash: form.passwordHash });
      else await authApi.register({ nombreCompleto: form.nombreCompleto, email: form.email, password: form.password!, rolID: form.rolID });
      toast.success(editing ? "Usuario actualizado." : "Usuario creado."); setForm(null); lista.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const cols: Column<Usuario>[] = [
    { key: "nombreCompleto", header: "Nombre", sort: (u) => u.nombreCompleto }, { key: "email", header: "Correo" }, { key: "rol", header: "Rol", render: (u) => rol(u.rolID) },
    { key: "activo", header: "Estado", render: (u) => <Badge tone={u.activo ? "green" : "slate"}>{u.activo ? "Activo" : "Inactivo"}</Badge> }];
  return (<>
    <DataTable rows={lista.data} columns={cols} rowKey={(u) => u.usuarioID} loading={lista.loading} error={lista.error} onRetry={lista.reload} searchText={(u) => `${u.nombreCompleto} ${u.email}`}
      toolbar={<button className={btn.primary} onClick={() => { setEditing(false); setForm({ activo: true, rolID: 0 }); }}><Plus className="h-4 w-4" />Nuevo usuario</button>}
      rowActions={(u) => (<><button className={btn.ghost} title="Editar" onClick={() => { setEditing(true); setForm({ ...u }); }}><Pencil className="h-4 w-4" /></button><button className={btn.ghost} title="Cambiar contraseña" onClick={() => setPw({ id: u.usuarioID, password: "" })}><KeyRound className="h-4 w-4" /></button>
        {u.usuarioID !== user?.usuarioID && <button className={btn.ghost} title="Eliminar" onClick={() => setDel(u)}><Trash2 className="h-4 w-4 text-[#dc2626]" /></button>}</>)} />
    <Modal open={!!form} onClose={() => !saving && setForm(null)} title={editing ? "Editar usuario" : "Nuevo usuario"} footer={<><button className={btn.secondary} onClick={() => setForm(null)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardar} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button></>}>
      {form && <div className="space-y-3">
        <Field label="Nombre completo *"><input className={inputCls} value={form.nombreCompleto ?? ""} onChange={(e) => setForm({ ...form, nombreCompleto: e.target.value })} /></Field>
        <Field label="Correo *"><input type="email" className={inputCls} value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Rol *"><select className={inputCls} value={form.rolID ?? 0} onChange={(e) => setForm({ ...form, rolID: Number(e.target.value) })}><option value={0}>Selecciona…</option>{(roles.data ?? []).map((r) => <option key={r.rollID} value={r.rollID}>{r.nombreRol}</option>)}</select></Field>
        {!editing && <Field label="Contraseña inicial * (mín. 8)"><input type="password" autoComplete="new-password" className={inputCls} value={form.password ?? ""} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
        {editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} />Usuario activo</label>}</div>}
    </Modal>
    <Modal open={!!pw} onClose={() => setPw(null)} title="Cambiar contraseña" footer={<><button className={btn.secondary} onClick={() => setPw(null)}>Cancelar</button><button className={btn.primary} onClick={async () => { if (!pw || pw.password.length < 8) return toast.error("Mínimo 8 caracteres."); try { await authApi.setPassword(pw.id, pw.password); toast.success("Contraseña actualizada."); setPw(null); } catch { /* toast */ } }}>Guardar</button></>}>
      {pw && <Field label="Nueva contraseña"><input type="password" autoComplete="new-password" className={inputCls} value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field>}
    </Modal>
    <Modal open={!!del} onClose={() => setDel(null)} title="Eliminar usuario" footer={<><button className={btn.secondary} onClick={() => setDel(null)}>Cancelar</button><button className={btn.danger} onClick={async () => { try { await usuariosApi.remove(del!.usuarioID); toast.success("Usuario eliminado."); setDel(null); lista.reload(); } catch { /* toast */ } }}>Eliminar</button></>}>
      <p className="text-sm">¿Eliminar a <b>{del?.nombreCompleto}</b>? Si tiene ventas asociadas la BD puede rechazarlo; en ese caso desactívalo.</p>
    </Modal>
    {void logout}
  </>);
}

function Permisos() {
  const { user, refresh } = useAuth();
  const usuarios = useAsync(usuariosApi.list, []);
  const [sel, setSel] = useState(""); const [activos, setActivos] = useState<string[]>([]); const [cargando, setCargando] = useState(false); const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (!sel) return setActivos([]); setCargando(true); permisosApi.byUsuario(sel).then((p) => setActivos(p.map((x) => x.moduloID))).catch(() => setActivos([])).finally(() => setCargando(false)); }, [sel]);
  const toggle = async (m: string) => {
    setBusy(m);
    try {
      const on = activos.includes(m);
      if (on) await permisosApi.remove(sel, m); else await permisosApi.add({ usuarioID: sel, moduloID: m });
      const next = on ? activos.filter((x) => x !== m) : [...activos, m]; setActivos(next);
      if (sel === user?.usuarioID) refresh({ permisos: next });
    } catch { /* toast */ } finally { setBusy(null); }
  };
  return (
    <Card className="p-5 space-y-4">
      <Field label="Usuario" className="md:w-1/2"><select className={inputCls} value={sel} onChange={(e) => setSel(e.target.value)}><option value="">Selecciona…</option>{(usuarios.data ?? []).map((u) => <option key={u.usuarioID} value={u.usuarioID}>{u.nombreCompleto} · {u.email}</option>)}</select></Field>
      {sel && (cargando ? <Loading /> : <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">{MODULES.filter((m) => m.id !== "dashboard").map((m) => (
        <label key={m.id} className="flex items-center gap-3 border border-[#e2e8f0] rounded-lg p-3 text-sm cursor-pointer hover:bg-[#f8fafc]"><input type="checkbox" disabled={busy === m.id} checked={activos.includes(m.id)} onChange={() => toggle(m.id)} /><m.icon className="h-4 w-4 text-[#1E3A8A]" />{m.label}</label>))}</div>)}
      <p className="text-xs text-[#64748b]">Los usuarios con rol «Administrador» ven todos los módulos. Estos permisos controlan la interfaz; la API del backend aún no valida tokens (ver informe).</p>
    </Card>
  );
}
