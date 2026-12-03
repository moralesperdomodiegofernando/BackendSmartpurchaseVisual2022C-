import { useState } from "react";
import { CrudSection } from "../components/common/CrudSection";
import { Badge, PageHeader } from "../components/common/ui";
import { clientesApi, proveedoresApi } from "../services/endpoints";
import { fmtDate } from "../lib/format";
import type { Cliente, Proveedor } from "../types";

export default function Terceros() {
  const [tab, setTab] = useState<"Clientes" | "Proveedores">("Clientes");
  return (
    <div className="space-y-4">
      <PageHeader title="Clientes y proveedores" subtitle="Terceros usados en ventas, cotizaciones y compras" />
      <div className="flex gap-1 border-b border-[#e2e8f0] no-print">{(["Clientes", "Proveedores"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm border-b-2 -mb-px ${tab === t ? "border-[#1E3A8A] text-[#1E3A8A] font-medium" : "border-transparent text-[#64748b]"}`}>{t}</button>)}</div>
      {tab === "Clientes" ? (
        <CrudSection<Cliente> title="Clientes" singular="Cliente" idKey="clienteID" api={clientesApi} empty={{}} search={(c) => `${c.clienteID} ${c.nombreCompleto} ${c.correo} ${c.telefono}`}
          fields={[{ name: "clienteID", label: "NIT / Cédula", required: true }, { name: "nombreCompleto", label: "Nombre / Razón social", required: true }, { name: "correo", label: "Correo", type: "email" }, { name: "telefono", label: "Teléfono" }, { name: "direccion", label: "Dirección" }]}
          columns={[{ key: "clienteID", header: "NIT/C.C.", sort: (c) => c.clienteID }, { key: "nombreCompleto", header: "Nombre", sort: (c) => c.nombreCompleto }, { key: "correo", header: "Correo" }, { key: "telefono", header: "Teléfono" }, { key: "fechaRegistro", header: "Registro", render: (c) => fmtDate(c.fechaRegistro) }]} />
      ) : (
        <CrudSection<Proveedor> title="Proveedores" singular="Proveedor" idKey="proveedorID" api={proveedoresApi} empty={{ aplicaRenta25: false, aplicaRenta4: false, aplicaICA0966: false, aplicaIVARetenido15: false }} search={(p) => `${p.proveedorID} ${p.razonSocial} ${p.correo}`}
          fields={[{ name: "proveedorID", label: "NIT", required: true }, { name: "razonSocial", label: "Razón social", required: true }, { name: "correo", label: "Correo", type: "email" }, { name: "telefono", label: "Teléfono" }, { name: "direccion", label: "Dirección" },
            { name: "aplicaRenta25", label: "Retención renta 2,5%", type: "checkbox" }, { name: "aplicaRenta4", label: "Retención renta 4%", type: "checkbox" }, { name: "aplicaICA0966", label: "ReteICA 9,66‰", type: "checkbox" }, { name: "aplicaIVARetenido15", label: "ReteIVA 15%", type: "checkbox" }]}
          columns={[{ key: "proveedorID", header: "NIT", sort: (p) => p.proveedorID }, { key: "razonSocial", header: "Razón social", sort: (p) => p.razonSocial }, { key: "correo", header: "Correo" }, { key: "telefono", header: "Teléfono" },
            { key: "ret", header: "Retenciones", render: (p) => [p.aplicaRenta25 && "Renta 2,5%", p.aplicaRenta4 && "Renta 4%", p.aplicaICA0966 && "ICA", p.aplicaIVARetenido15 && "ReteIVA"].filter(Boolean).map((x) => <Badge key={String(x)} tone="blue">{x}</Badge>) }]} />
      )}
    </div>
  );
}
