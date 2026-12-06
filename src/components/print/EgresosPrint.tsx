import { fmtDate, fmtDateTime, money } from "../../lib/format";
import type { Egreso } from "../../types";
import { EncabezadoEmpresa } from "./DocumentoComercial";

type Props = {
  egresos: Egreso[];
  beneficiarios: Record<string, string>;
  usuarios: Record<string, string>;
  desde?: string;
  hasta?: string;
  comprobante?: boolean;
};

export function EgresosPrint({ egresos, beneficiarios, usuarios, desde, hasta, comprobante = false }: Props) {
  const total = egresos.reduce((sum, egreso) => sum + egreso.monto, 0);
  const egreso = egresos[0];
  const esComprobante = comprobante && egresos.length === 1;
  const periodo = esComprobante && egreso
    ? fmtDate(egreso.fechaEgreso)
    : [desde && `Desde ${fmtDate(desde)}`, hasta && `Hasta ${fmtDate(hasta)}`].filter(Boolean).join(" · ") || "Todos los períodos";

  return (
    <article className="treasury-document space-y-5 text-[11px] leading-relaxed">
      <EncabezadoEmpresa
        titulo={esComprobante ? "Comprobante de egreso" : "Reporte de egresos"}
        numero={esComprobante && egreso ? `EG-${String(egreso.egresoID).padStart(6, "0")}` : undefined}
        fecha={esComprobante ? egreso?.fechaEgreso : new Date().toISOString()}
      />

      <section className="treasury-accent-bg grid grid-cols-2 gap-3 rounded-md border border-slate-200 p-4 sm:grid-cols-3">
        <Summary label="Registros" value={String(egresos.length)} />
        <Summary label="Total egresos" value={money(total)} prominent />
        <Summary label={esComprobante ? "Fecha" : "Período"} value={periodo} />
      </section>

      {esComprobante && egreso ? (
        <>
          <section className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 p-4 sm:grid-cols-2">
            <Detail label="Beneficiario" value={beneficiarios[egreso.beneficiarioID] ?? egreso.beneficiarioNombre ?? egreso.beneficiarioID} />
            <Detail label="Identificación" value={egreso.beneficiarioID} />
            <Detail label="Tipo de beneficiario" value={egreso.tipoBeneficiario ?? "—"} />
            <Detail label="Fecha y hora" value={fmtDateTime(egreso.fechaEgreso)} />
            <Detail label="Registró" value={usuarios[egreso.usuarioID] ?? egreso.usuarioID} />
            <Detail label="Referencia" value={`EG-${String(egreso.egresoID).padStart(6, "0")}`} />
          </section>
          <section className="treasury-accent-bg treasury-avoid-break rounded-md border border-slate-200 p-4">
            <p className="mb-1 font-semibold uppercase tracking-wide">Concepto</p>
            <p>{egreso.concepto}</p>
          </section>
          <div className="treasury-accent-bg treasury-avoid-break flex items-center justify-between rounded-md border border-slate-200 p-4">
            <span className="font-semibold uppercase tracking-wide">Valor del egreso</span>
            <span className="treasury-accent-text text-xl font-bold">{money(egreso.monto)}</span>
          </div>
          <div className="treasury-signatures grid grid-cols-2 gap-10 pt-12">
            <Signature label="Elaboró" name={usuarios[egreso.usuarioID] ?? egreso.usuarioID} />
            <Signature label="Recibí conforme" name={beneficiarios[egreso.beneficiarioID] ?? egreso.beneficiarioNombre ?? egreso.beneficiarioID} />
          </div>
        </>
      ) : (
        <table className="treasury-table w-full table-fixed border-collapse text-[10px]">
          <colgroup>
            <col style={{ width: "9%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "29%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "10%" }} />
          </colgroup>
          <thead>
            <tr className="treasury-accent-bg">
              {["N.º", "Fecha", "Beneficiario", "Concepto", "Registró", "Monto"].map((header, index) => (
                <th key={header} className={`border border-slate-300 px-2 py-2 ${index === 5 ? "text-right" : "text-left"}`}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {egresos.map((item) => (
              <tr key={item.egresoID} className="treasury-avoid-break">
                <td className="break-all border border-slate-300 px-2 py-2">EG-{String(item.egresoID).padStart(6, "0")}</td>
                <td className="border border-slate-300 px-2 py-2">{fmtDateTime(item.fechaEgreso)}</td>
                <td className="break-words border border-slate-300 px-2 py-2">{beneficiarios[item.beneficiarioID] ?? item.beneficiarioNombre ?? item.beneficiarioID}</td>
                <td className="break-words border border-slate-300 px-2 py-2">{item.concepto}</td>
                <td className="break-words border border-slate-300 px-2 py-2">{usuarios[item.usuarioID] ?? item.usuarioID}</td>
                <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(item.monto)}</td>
              </tr>
            ))}
            {egresos.length === 0 && <tr><td colSpan={6} className="border border-slate-300 px-2 py-8 text-center">No hay egresos en el período seleccionado.</td></tr>}
          </tbody>
          <tfoot>
            <tr className="treasury-accent-bg font-bold">
              <td colSpan={5} className="border border-slate-300 px-2 py-2 text-right">TOTAL EGRESOS</td>
              <td className="whitespace-nowrap border border-slate-300 px-2 py-2 text-right">{money(total)}</td>
            </tr>
          </tfoot>
        </table>
      )}

      <p className="border-t border-slate-200 pt-2 text-center text-[9px] text-slate-500">
        Documento generado por Smart Purchase · {new Date().toLocaleString("es-CO")}
      </p>
    </article>
  );
}

function Summary({ label, value, prominent = false }: { label: string; value: string; prominent?: boolean }) {
  return <div className="treasury-avoid-break min-w-0"><p className="text-[9px] font-semibold uppercase tracking-wide text-slate-600">{label}</p><p className={`break-words ${prominent ? "treasury-accent-text text-base font-bold" : "font-semibold"}`}>{value}</p></div>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="break-words font-medium">{value || "—"}</p></div>;
}

function Signature({ label, name }: { label: string; name: string }) {
  return <div className="border-t border-slate-500 pt-2 text-center"><p className="font-semibold">{label}</p><p className="text-slate-600">{name}</p></div>;
}
