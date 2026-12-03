/** Siguiente consecutivo tipo PREFIJO-000123 a partir de los ids existentes.
 *  OJO: se calcula en el cliente. Con dos cajeros simultáneos puede colisionar; lo correcto es generarlo en el backend. */
export function siguienteConsecutivo(prefijo: string, existentes: string[], ancho = 6): string {
  let max = 0;
  const re = new RegExp(`^${prefijo}-(\\d+)$`);
  for (const id of existentes) { const m = re.exec(id ?? ""); if (m) max = Math.max(max, parseInt(m[1], 10)); }
  return `${prefijo}-${String(max + 1).padStart(ancho, "0")}`;
}
