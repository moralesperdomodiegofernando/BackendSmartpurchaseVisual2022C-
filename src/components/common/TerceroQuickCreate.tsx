import { useEffect, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "../../services/api";
import { clientesApi, proveedoresApi } from "../../services/endpoints";
import type { Cliente, Proveedor } from "../../types";
import { Field, Modal, btn, inputCls } from "./ui";

type CreatedThirdParty = { id: string; name: string };
type SharedProps = { open: boolean; onClose: () => void; onCreated: (thirdParty: CreatedThirdParty) => void };

const clienteInicial: Cliente = {
  clienteID: "",
  tipoDocumento: "CC",
  tipoPersona: "Natural",
  nombreCompleto: "",
  correo: "",
  direccion: "",
  telefono: "",
  ciudad: "",
};

const proveedorInicial: Proveedor = {
  proveedorID: "",
  razonSocial: "",
  correo: "",
  direccion: "",
  telefono: "",
  ciudad: "",
  responsableIVA: false,
  exentoIVA: false,
  aplicaRenta25: false,
  aplicaRenta4: false,
  aplicaICA0966: false,
  aplicaIVARetenido15: false,
};

export function CrearClienteRapido({ open, onClose, onCreated }: SharedProps) {
  const [cliente, setCliente] = useState(clienteInicial);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setCliente(clienteInicial);
  }, [open]);

  const guardar = async () => {
    const clienteID = cliente.clienteID.trim();
    const nombreCompleto = cliente.nombreCompleto.trim();
    const ciudad = cliente.ciudad.trim();
    if (!clienteID || !nombreCompleto || !ciudad) {
      toast.error("Documento, nombre y municipio son obligatorios.");
      return;
    }

    setSaving(true);
    try {
      await clientesApi.create({ ...cliente, clienteID, nombreCompleto, ciudad });
      toast.success("Cliente creado.");
      onCreated({ id: clienteID, name: nombreCompleto });
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title="Crear cliente">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tipo de documento *">
          <select className={inputCls} value={cliente.tipoDocumento} onChange={(e) => setCliente({ ...cliente, tipoDocumento: e.target.value })}>
            <option value="CC">Cédula de ciudadanía</option>
            <option value="NIT">NIT</option>
            <option value="CE">Cédula de extranjería</option>
          </select>
        </Field>
        <Field label="Tipo de persona *">
          <select className={inputCls} value={cliente.tipoPersona} onChange={(e) => setCliente({ ...cliente, tipoPersona: e.target.value })}>
            <option value="Natural">Persona natural</option>
            <option value="Juridica">Persona jurídica</option>
          </select>
        </Field>
        <Field label="Número de documento *">
          <input className={inputCls} value={cliente.clienteID} onChange={(e) => setCliente({ ...cliente, clienteID: e.target.value })} maxLength={20} />
        </Field>
        <Field label={cliente.tipoPersona === "Natural" ? "Nombre completo *" : "Nombre comercial *"}>
          <input className={inputCls} value={cliente.nombreCompleto} onChange={(e) => setCliente({ ...cliente, nombreCompleto: e.target.value })} maxLength={150} />
        </Field>
        <Field label="Dirección">
          <input className={inputCls} value={cliente.direccion} onChange={(e) => setCliente({ ...cliente, direccion: e.target.value })} maxLength={200} />
        </Field>
        <Field label="Teléfono">
          <input className={inputCls} type="tel" value={cliente.telefono} onChange={(e) => setCliente({ ...cliente, telefono: e.target.value })} maxLength={20} />
        </Field>
        <Field label="Correo" >
          <input className={inputCls} type="email" value={cliente.correo} onChange={(e) => setCliente({ ...cliente, correo: e.target.value })} maxLength={100} />
        </Field>
        <Field label="Ciudad o municipio de Colombia *">
          <input className={inputCls} value={cliente.ciudad} onChange={(e) => setCliente({ ...cliente, ciudad: e.target.value })} placeholder="Ej. Medellín, Antioquia" maxLength={100} />
        </Field>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className={btn.secondary} onClick={onClose} disabled={saving}>Cancelar</button>
        <button className={btn.primary} onClick={guardar} disabled={saving}>{saving ? "Guardando…" : "Crear cliente"}</button>
      </div>
    </Modal>
  );
}

export function CrearProveedorRapido({ open, onClose, onCreated }: SharedProps) {
  const [proveedor, setProveedor] = useState(proveedorInicial);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setProveedor(proveedorInicial);
  }, [open]);

  const guardar = async () => {
    const proveedorID = proveedor.proveedorID.trim();
    const razonSocial = proveedor.razonSocial.trim();
    const ciudad = proveedor.ciudad.trim();
    if (!proveedorID || !razonSocial || !ciudad) {
      toast.error("NIT, nombre comercial y municipio son obligatorios.");
      return;
    }

    setSaving(true);
    try {
      await proveedoresApi.create({ ...proveedor, proveedorID, razonSocial, ciudad });
      toast.success("Proveedor creado.");
      onCreated({ id: proveedorID, name: razonSocial });
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const actualizar = (cambios: Partial<Proveedor>) => setProveedor({ ...proveedor, ...cambios });
  const casilla = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center gap-2 text-sm text-[#475569]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title="Crear proveedor">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="NIT *">
          <input className={inputCls} value={proveedor.proveedorID} onChange={(e) => actualizar({ proveedorID: e.target.value })} maxLength={20} />
        </Field>
        <Field label="Nombre comercial *">
          <input className={inputCls} value={proveedor.razonSocial} onChange={(e) => actualizar({ razonSocial: e.target.value })} maxLength={150} />
        </Field>
        <Field label="Dirección">
          <input className={inputCls} value={proveedor.direccion} onChange={(e) => actualizar({ direccion: e.target.value })} maxLength={200} />
        </Field>
        <Field label="Teléfono">
          <input className={inputCls} type="tel" value={proveedor.telefono} onChange={(e) => actualizar({ telefono: e.target.value })} maxLength={20} />
        </Field>
        <Field label="Correo">
          <input className={inputCls} type="email" value={proveedor.correo} onChange={(e) => actualizar({ correo: e.target.value })} maxLength={100} />
        </Field>
        <Field label="Ciudad o municipio de Colombia *">
          <input className={inputCls} value={proveedor.ciudad} onChange={(e) => actualizar({ ciudad: e.target.value })} placeholder="Ej. Cali, Valle del Cauca" maxLength={100} />
        </Field>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {casilla("Retefuente 2,5%", proveedor.aplicaRenta25, (value) => actualizar({ aplicaRenta25: value }))}
        {casilla("Retefuente 4%", proveedor.aplicaRenta4, (value) => actualizar({ aplicaRenta4: value }))}
        {casilla("ReteICA 9,66‰", proveedor.aplicaICA0966, (value) => actualizar({ aplicaICA0966: value }))}
        {casilla("Responsable de IVA", proveedor.responsableIVA, (value) => actualizar({ responsableIVA: value }))}
        {casilla("Exento de IVA", proveedor.exentoIVA, (value) => actualizar({ exentoIVA: value }))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className={btn.secondary} onClick={onClose} disabled={saving}>Cancelar</button>
        <button className={btn.primary} onClick={guardar} disabled={saving}>{saving ? "Guardando…" : "Crear proveedor"}</button>
      </div>
    </Modal>
  );
}
