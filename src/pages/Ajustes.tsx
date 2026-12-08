import { useEffect, useState, type FormEvent } from "react";
import { Building2, Eye, EyeOff, KeyRound, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { MODULES, ROLE_ACCESS_LABELS, roleAccessForName, roleAllowsModule } from "../auth/modules";
import { guardarDatosEmpresa, useDatosEmpresa, type DatosEmpresa } from "../lib/empresa";
import { useAsync } from "../lib/useAsync";
import { authApi, permisosApi, rolesApi, usuariosApi } from "../services/endpoints";
import { errorMessage } from "../services/api";
import { CrudSection } from "../components/common/CrudSection";
import { DataTable, type Column } from "../components/common/DataTable";
import { Badge, Card, Field, Loading, Modal, PageHeader, btn, inputCls } from "../components/common/ui";
import type { Rol, Usuario } from "../types";

export default function Ajustes() {
  const [tab, setTab] = useState<"empresa" | "usuarios" | "roles" | "permisos">("usuarios");
  return (
    <div className="module-page module-settings space-y-4">
      <PageHeader title="Ajustes y seguridad" subtitle="Empresa, usuarios, roles y permisos por módulo" />
      <div className="flex gap-1 overflow-x-auto border-b border-[#e2e8f0] no-print">{(["empresa", "usuarios", "roles", "permisos"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`module-tab px-4 py-2 text-sm capitalize whitespace-nowrap ${tab === t ? "is-active" : ""}`}>{t}</button>)}</div>
      {tab === "empresa" && <Empresa />}
      {tab === "usuarios" && <Usuarios />}
      {tab === "roles" && <CrudSection<Rol> title="Roles" singular="Rol" idKey="rolID" autoId api={rolesApi} empty={{}} search={(r) => `${r.nombreRol} ${r.descripcion}`} fields={[{ name: "rolID", label: "ID" }, { name: "nombreRol", label: "Nombre", required: true }, { name: "descripcion", label: "Descripción" }]} columns={[{ key: "rolID", header: "ID" }, { key: "nombreRol", header: "Rol" }, { key: "descripcion", header: "Descripción" }]} renderExtraForm={(form) => <ModulosDelRol nombreRol={form.nombreRol ?? ""} />} />}
      {tab === "permisos" && <Permisos />}
    </div>
  );
}

function Empresa() {
  const datosGuardados = useDatosEmpresa();
  const [form, setForm] = useState(datosGuardados);
  useEffect(() => setForm(datosGuardados), [datosGuardados]);

  const actualizar = (campo: keyof DatosEmpresa, valor: string) => {
    setForm((actual) => ({ ...actual, [campo]: valor }));
  };

  const guardar = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const datos: DatosEmpresa = {
      nombre: form.nombre.trim(),
      nit: form.nit.trim(),
      telefono: form.telefono.trim(),
      correo: form.correo.trim(),
      direccion: form.direccion.trim(),
    };
    if (Object.values(datos).some((valor) => !valor)) return toast.error("Completa todos los datos de la empresa.");
    if (!/^\S+@\S+\.\S+$/.test(datos.correo)) return toast.error("Ingresa un correo electrónico válido.");
    try {
      guardarDatosEmpresa(datos);
      toast.success("Datos de la empresa guardados. Se mostrarán en los formatos de impresión.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar los datos de la empresa.");
    }
  };

  return (
    <Card className="p-5">
      <form className="space-y-5" onSubmit={guardar}>
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-slate-100 p-2 text-slate-700"><Building2 className="h-5 w-5" /></div>
          <div>
            <h3 className="font-semibold text-[#1e293b]">Datos de la empresa</h3>
            <p className="text-sm text-[#64748b]">Esta información aparecerá en facturas, cotizaciones, compras, devoluciones y reportes impresos.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre de la empresa *"><input required className={inputCls} value={form.nombre} onChange={(event) => actualizar("nombre", event.target.value)} autoComplete="organization" /></Field>
          <Field label="NIT *"><input required className={inputCls} value={form.nit} onChange={(event) => actualizar("nit", event.target.value)} /></Field>
          <Field label="Teléfono *"><input required type="tel" className={inputCls} value={form.telefono} onChange={(event) => actualizar("telefono", event.target.value)} autoComplete="tel" /></Field>
          <Field label="Correo electrónico *"><input required type="email" className={inputCls} value={form.correo} onChange={(event) => actualizar("correo", event.target.value)} autoComplete="email" /></Field>
          <Field label="Dirección *" className="sm:col-span-2"><input required className={inputCls} value={form.direccion} onChange={(event) => actualizar("direccion", event.target.value)} autoComplete="street-address" /></Field>
        </div>
        <div className="flex justify-end">
          <button type="submit" className={btn.primary}><Save className="h-4 w-4" />Guardar datos de empresa</button>
        </div>
      </form>
    </Card>
  );
}

function ModulosDelRol({ nombreRol }: { nombreRol: string }) {
  const modulos = roleAccessForName(nombreRol);
  return (
    <div className="sm:col-span-2 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 space-y-2">
      <p className="text-sm font-medium text-[#1e293b]">Módulos permitidos para este rol</p>
      {modulos ? (
        <div className="flex flex-wrap gap-2">
          {modulos.filter((id) => id !== "dashboard").map((id) => <Badge key={id} tone="blue">{ROLE_ACCESS_LABELS[id]}</Badge>)}
        </div>
      ) : (
        <p className="text-sm text-[#64748b]">Este rol no tiene una asignación fija de módulos.</p>
      )}
    </div>
  );
}

function Usuarios() {
  const { user, logout } = useAuth();
  const lista = useAsync(usuariosApi.list, []); const roles = useAsync(rolesApi.list, []);
  const [form, setForm] = useState<(Partial<Usuario> & { password?: string; confirmPassword?: string }) | null>(null); const [editing, setEditing] = useState(false); const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false); const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pw, setPw] = useState<{ id: string; password: string } | null>(null); const [del, setDel] = useState<Usuario | null>(null);
  const rol = (id: number) => roles.data?.find((r) => r.rolID === id)?.nombreRol ?? String(id);

  const guardar = async () => {
    if (!form?.nombreCompleto?.trim() || !form.email?.trim() || !form.rolID) return toast.error("Nombre, correo y rol son obligatorios.");
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return toast.error("Correo inválido.");
    if (!editing && (form.password?.length ?? 0) < 8) return toast.error("La contraseña debe tener mínimo 8 caracteres.");
    if (!editing && form.password !== form.confirmPassword) return toast.error("Las contraseñas no coinciden.");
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
      toolbar={<button className={btn.primary} onClick={() => { setEditing(false); setShowPassword(false); setShowConfirmPassword(false); setForm({ activo: true, rolID: 0 }); }}><Plus className="h-4 w-4" />Nuevo usuario</button>}
      rowActions={(u) => (<><button className={btn.ghost} title="Editar" onClick={() => { setEditing(true); setShowPassword(false); setShowConfirmPassword(false); setForm({ ...u }); }}><Pencil className="h-4 w-4" /></button><button className={btn.ghost} title="Cambiar contraseña" onClick={() => setPw({ id: u.usuarioID, password: "" })}><KeyRound className="h-4 w-4" /></button>
        {u.usuarioID !== user?.usuarioID && <button className={btn.ghost} title="Eliminar" onClick={() => setDel(u)}><Trash2 className="h-4 w-4 text-[#dc2626]" /></button>}</>)} />
    <Modal open={!!form} onClose={() => !saving && setForm(null)} title={editing ? "Editar usuario" : "Nuevo usuario"} footer={<><button className={btn.secondary} onClick={() => setForm(null)} disabled={saving}>Cancelar</button><button className={btn.primary} onClick={guardar} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button></>}>
      {form && <div className="space-y-3">
        <Field label="Nombre completo *"><input className={inputCls} value={form.nombreCompleto ?? ""} onChange={(e) => setForm({ ...form, nombreCompleto: e.target.value })} /></Field>
        <Field label="Correo *"><input type="email" className={inputCls} value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Rol *"><select className={inputCls} value={form.rolID ?? 0} onChange={(e) => setForm({ ...form, rolID: Number(e.target.value) })}><option value={0}>Selecciona…</option>{(roles.data ?? []).map((r) => <option key={r.rolID} value={r.rolID}>{r.nombreRol}</option>)}</select></Field>
        {!editing && <>
          <Field label="Contraseña inicial * (mín. 8)">
            <div className="relative">
              <input type={showPassword ? "text" : "password"} autoComplete="new-password" className={`${inputCls} pr-10`} value={form.password ?? ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} className="absolute inset-y-0 right-0 flex items-center px-3 text-[#64748b]">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>
          <Field label="Confirmar contraseña *">
            <div className="relative">
              <input type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" className={`${inputCls} pr-10`} value={form.confirmPassword ?? ""} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} />
              <button type="button" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Ocultar confirmación de contraseña" : "Mostrar confirmación de contraseña"} title={showConfirmPassword ? "Ocultar contraseña" : "Mostrar contraseña"} className="absolute inset-y-0 right-0 flex items-center px-3 text-[#64748b]">
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>
        </>}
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
  const roles = useAsync(rolesApi.list, []);
  const [sel, setSel] = useState(""); const [activos, setActivos] = useState<string[]>([]); const [cargando, setCargando] = useState(false); const [busy, setBusy] = useState<string | null>(null);
  const usuarioSeleccionado = usuarios.data?.find((item) => item.usuarioID === sel);
  const rolSeleccionado = roles.data?.find((item) => item.rolID === usuarioSeleccionado?.rolID)?.nombreRol ?? "";
  const accesoFijoPorRol = roleAccessForName(rolSeleccionado) !== null;
  useEffect(() => { if (!sel) return setActivos([]); setCargando(true); permisosApi.byUsuario(sel).then((p) => setActivos(p.map((x) => x.moduloID))).catch(() => setActivos([])).finally(() => setCargando(false)); }, [sel]);
  const toggle = async (m: string) => {
    if (accesoFijoPorRol) return;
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
        <label key={m.id} className="flex items-center gap-3 border border-[#e2e8f0] rounded-lg p-3 text-sm cursor-pointer hover:bg-[#f8fafc]"><input type="checkbox" disabled={accesoFijoPorRol || busy === m.id} checked={accesoFijoPorRol ? roleAllowsModule(rolSeleccionado, m.id) : activos.includes(m.id)} onChange={() => toggle(m.id)} /><m.icon className="h-4 w-4 text-[#1E3A8A]" />{m.label}</label>))}</div>)}
      <p className="text-xs text-[#64748b]">{accesoFijoPorRol ? `El rol «${rolSeleccionado}» tiene accesos fijos. Para consultarlos, ve a Ajustes → Roles.` : "Estos permisos aplican a roles sin una asignación fija de módulos."}</p>
    </Card>
  );
}
