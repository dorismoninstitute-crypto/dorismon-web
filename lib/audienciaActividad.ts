// Insignia de audiencia para las tarjetas de Tareas y Quizzes del profesor.
// Usa el resumen que devuelve el servidor (audience_type / audience_label) y,
// si el servidor todavía no lo envía, cae en series_id.

export type TipoAudiencia = "level" | "series" | "students";

export function insigniaAudiencia(item: {
  audience_type?: string | null;
  audience_label?: string | null;
  audience_students?: { full_name?: string | null }[] | null;
  audience_series_name?: string | null;
  series_id?: string | null;
}): { tipo: TipoAudiencia; texto: string; icono: string } {
  const estudiantes = Array.isArray(item?.audience_students) ? item.audience_students : [];
  if (item?.audience_type === "students" || estudiantes.length > 0) {
    let texto = item.audience_label || "";
    if (!texto) {
      texto = estudiantes.length === 1
        ? `Solo para ${estudiantes[0]?.full_name || "1 estudiante"}`
        : `${estudiantes.length} estudiantes`;
    }
    if (estudiantes.length > 1 && !/^\d/.test(texto)) texto = texto.replace(/^Para\s+/, "");
    return { tipo: "students", texto, icono: estudiantes.length === 1 ? "👤" : "👥" };
  }
  if (item?.audience_type === "series" || item?.series_id) {
    const texto = item.audience_label || (item.audience_series_name ? `Grupo ${item.audience_series_name}` : "Un grupo");
    return { tipo: "series", texto, icono: "🔁" };
  }
  return { tipo: "level", texto: "Todo el nivel", icono: "📚" };
}

/** student_ids a enviar al crear, o undefined si no es individual. */
export function estudiantesParaEnviar(v: { audience_kind?: string; student_ids?: string[] }): string[] | undefined {
  if (v?.audience_kind !== "students") return undefined;
  return Array.from(new Set((v.student_ids || []).filter(Boolean)));
}
