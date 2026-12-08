import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { CrudSection } from "../components/common/CrudSection";
import { Badge, PageHeader } from "../components/common/ui";
import { clientesApi, proveedoresApi } from "../services/endpoints";
import { fmtDate } from "../lib/format";
import type { Cliente, Proveedor } from "../types";

export default function Terceros() {
  const { canFeature } = useAuth();
  const puedeVerClientes = canFeature("clientes");
  const puedeVerProveedores = canFeature("proveedores");
  const [tab, setTab] = useState<"Clientes" | "Proveedores">(() => puedeVerClientes ? "Clientes" : "Proveedores");
  const tabs: ("Clientes" | "Proveedores")[] = [];
  if (puedeVerClientes) tabs.push("Clientes");
  if (puedeVerProveedores) tabs.push("Proveedores");
  const titulo = puedeVerClientes && puedeVerProveedores ? "Clientes y proveedores" : puedeVerClientes ? "Clientes" : "Proveedores";
  return (
    <div className="module-page module-third-parties space-y-4">
      <PageHeader title={titulo} subtitle={puedeVerClientes && puedeVerProveedores ? "Terceros usados en ventas, cotizaciones y compras" : puedeVerClientes ? "Clientes usados en ventas y cotizaciones" : "Proveedores usados en compras"} />
      {tabs.length > 1 && <div className="flex gap-1 overflow-x-auto border-b border-[#e2e8f0] no-print">{tabs.map((t) => <button key={t} onClick={() => setTab(t)} className={`module-tab px-4 py-2 text-sm whitespace-nowrap ${tab === t ? "is-active" : ""}`}>{t}</button>)}</div>}
      {tab === "Clientes" && puedeVerClientes ? (
        <CrudSection<Cliente> key="clientes" title="Clientes" singular="Cliente" idKey="clienteID" api={clientesApi}
          empty={{ tipoDocumento: "CC", tipoPersona: "Natural", ciudad: "" }}
          search={(c) => `${c.clienteID} ${c.nombreCompleto} ${c.correo} ${c.telefono} ${c.ciudad}`}
          fields={[
            { name: "clienteID", label: "Número de documento", required: true, maxLength: 20 },
            { name: "tipoDocumento", label: "Tipo de documento", type: "select", required: true, options: [{ value: "CC", label: "Cédula de ciudadanía" }, { value: "NIT", label: "NIT" }, { value: "CE", label: "Cédula de extranjería" }] },
            { name: "tipoPersona", label: "Tipo de persona", type: "select", required: true, options: [{ value: "Natural", label: "Persona natural" }, { value: "Juridica", label: "Persona jurídica" }] },
            { name: "nombreCompleto", label: "Nombre completo o comercial", required: true, maxLength: 150 },
            { name: "direccion", label: "Dirección", maxLength: 200 }, { name: "telefono", label: "Teléfono", maxLength: 20 },
            { name: "correo", label: "Correo", type: "email", maxLength: 100 },
            { name: "ciudad", label: "Ciudad o municipio (Colombia)", required: true, maxLength: 100 },
          ]}
          columns={[
            { key: "clienteID", header: "Documento", sort: (c) => c.clienteID },
            { key: "nombreCompleto", header: "Nombre", sort: (c) => c.nombreCompleto },
            { key: "tipoPersona", header: "Tipo" }, { key: "ciudad", header: "Municipio" },
            { key: "correo", header: "Correo" }, { key: "telefono", header: "Teléfono" },
            { key: "fechaRegistro", header: "Registro", render: (c) => fmtDate(c.fechaRegistro) },
          ]} />
      ) : puedeVerProveedores ? (
        <CrudSection<Proveedor> key="proveedores" title="Proveedores" singular="Proveedor" idKey="proveedorID" api={proveedoresApi} pageSizes={[25, 50, 100]} empty={{ ciudad: "", responsableIVA: false, exentoIVA: false, aplicaRenta25: false, aplicaRenta4: false, aplicaICA0966: false, aplicaIVARetenido15: false }} search={(p) => `${p.proveedorID} ${p.razonSocial} ${p.correo} ${p.ciudad}`}
          fields={[{ name: "proveedorID", label: "NIT", required: true, maxLength: 20 }, { name: "razonSocial", label: "Nombre comercial", required: true, maxLength: 150 }, { name: "correo", label: "Correo", type: "email", maxLength: 100 }, { name: "telefono", label: "Teléfono", maxLength: 20 }, { name: "direccion", label: "Dirección", maxLength: 200 }, { name: "ciudad", label: "Ciudad o municipio (Colombia)", required: true, maxLength: 100 },
            { name: "responsableIVA", label: "Responsable de IVA", type: "checkbox" }, { name: "exentoIVA", label: "Exento de IVA", type: "checkbox" },
            { name: "aplicaRenta25", label: "Retención renta 2,5%", type: "checkbox" }, { name: "aplicaRenta4", label: "Retención renta 4%", type: "checkbox" }, { name: "aplicaICA0966", label: "ReteICA 9,66‰", type: "checkbox" }, { name: "aplicaIVARetenido15", label: "ReteIVA 15%", type: "checkbox" }]}
          columns={[{ key: "proveedorID", header: "NIT", sort: (p) => p.proveedorID }, { key: "razonSocial", header: "Nombre comercial", sort: (p) => p.razonSocial }, { key: "ciudad", header: "Municipio" }, { key: "correo", header: "Correo" }, { key: "telefono", header: "Teléfono" },
            { key: "iva", header: "IVA", render: (p) => p.exentoIVA ? <Badge tone="amber">Exento</Badge> : p.responsableIVA ? <Badge tone="green">Responsable</Badge> : <Badge>Sin marcar</Badge> },
            { key: "ret", header: "Retenciones", render: (p) => [p.aplicaRenta25 && "Renta 2,5%", p.aplicaRenta4 && "Renta 4%", p.aplicaICA0966 && "ICA", p.aplicaIVARetenido15 && "ReteIVA"].filter(Boolean).map((x) => <Badge key={String(x)} tone="blue">{x}</Badge>) }]} />
      ) : null}
    </div>
  );
}
