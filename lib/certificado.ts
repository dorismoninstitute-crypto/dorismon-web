
/**
 * Certificados: utilidades compartidas por el panel del estudiante, el de
 * Dirección, la vista imprimible y la página pública de verificación.
 */

const MESES_ES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/**
 * Fecha de emisión en español ("24 de diciembre de 2026") SIN corrimiento de zona horaria.
 *
 * El backend guarda issued_at como fecha sin hora ("2026-12-24").
 * new Date("2026-12-24") la interpreta como medianoche UTC, y en República
 * Dominicana (UTC-4) eso cae el día anterior: se mostraba "23 de diciembre".
 * Aquí se leen los componentes AAAA-MM-DD directamente, sin pasar por zonas.
 */
export function formatearFechaCertificado(
  valor: string | null | undefined,
  opciones: { corta?: boolean } = {},
): string {
  if (!valor) return "";
  const texto = String(valor).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(texto);
  if (m) {
    const anio = Number(m[1]);
    const mes = Number(m[2]);
    const dia = Number(m[3]);
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) {
      if (opciones.corta) {
        return dia + "/" + mes + "/" + anio;
      }
      return dia + " de " + MESES_ES[mes - 1] + " de " + anio;
    }
  }
  const d = new Date(texto);
  if (Number.isNaN(d.getTime())) return texto;
  return opciones.corta
    ? d.toLocaleDateString("es")
    : d.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
}

/** URL de descarga directa del PDF del certificado (servida por dorismon-api). */
export function urlPdfCertificado(code: string, opciones: { inline?: boolean } = {}): string {
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  const url = base + "/certificate/" + encodeURIComponent(String(code || "").trim()) + "/pdf";
  return opciones.inline ? url + "?inline=1" : url;
}

/** Enlace público de verificación que aparece impreso en el certificado. */
export function enlaceVerificacionCertificado(code: string): string {
  return "dorismon.com/certificate/" + String(code || "").trim();
}
