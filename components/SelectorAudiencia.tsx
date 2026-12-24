"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Users, User, UserCheck, Building2, Search, X } from "lucide-react";
import { filtrarEstudiantes } from "@/lib/adminUsuarios";

/**
 * V3.9.46 P1 — "¿A quién va esto?"
 *
 * Se usa al crear una tarea, un quiz, una clase suelta o un material.
 *
 * IMPORTANTE: el usuario NUNCA ve `series_id`. Ve nombres de verdad:
 * "Grupo B1 Mañana · Lun, Mié 8:00 AM". El identificador es cosa del sistema.
 */

const DIAS: Record<string, string> = {
  mon: "Lun", tue: "Mar", wed: "Mié", thu: "Jue", fri: "Vie", sat: "Sáb", sun: "Dom",
};

function horario(g: any) {
  const dias = (g.days_of_week || "")
    .split(",").map((d: string) => DIAS[d.trim()] || d.trim()).filter(Boolean).join(", ");
  let hora = g.start_time_hhmm || "";
  try {
    const [h, m] = hora.split(":");
    hora = new Date(2000, 0, 1, Number(h), Number(m))
      .toLocaleTimeString("es", { hour: "numeric", minute: "2-digit", hour12: true });
  } catch { /* si viene raro, se muestra tal cual */ }
  return [dias, hora].filter(Boolean).join(" · ");
}

export type EstudianteSelector = {
  student_id: string;
  full_name?: string | null;
  email?: string | null;
  level_code?: string | null;
};

export type ValorAudiencia = {
  series_id?: string | null;
  audience_kind?: string;
  student_ids?: string[];
};

export default function SelectorAudiencia({
  levelId,
  value,
  onChange,
  permitirInstitucional = false,
  permitirIndividual = false,
  etiquetaTodos = "Todos mis estudiantes de este nivel",
}: {
  levelId?: number | string | null;
  value: ValorAudiencia;
  onChange: (v: ValorAudiencia) => void;
  permitirInstitucional?: boolean;
  /** Muestra la opción "Estudiantes específicos (1-a-1)" (Tareas y Quizzes). */
  permitirIndividual?: boolean;
  etiquetaTodos?: string;
}) {
  const [grupos, setGrupos] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);

  const [error, setError] = useState("");

  useEffect(() => {
    // V3.9.48 — Se pide a /teacher/my-groups, que devuelve SOLO los grupos
    // del profesor autenticado.
    //
    // Antes se llamaba a /admin/groups, que exige rol de admin: el profesor
    // recibía 403, el error se tragaba, y le decía "No hay grupos creados"
    // aunque sí los tuviera. Un fallo silencioso de los peores.
    api("/teacher/my-groups", { auth: true })
      .then((r: any) => setGrupos(r?.items || []))
      .catch((e: any) => {
        setError(e?.message || "No se pudieron cargar tus grupos");
        setGrupos([]);
      })
      .finally(() => setCargando(false));
  }, []);

  // Solo los grupos del nivel elegido (si se indicó uno)
  const disponibles = levelId
    ? grupos.filter((g) => String(g.level_id) === String(levelId))
    : grupos;

  const elegido = value?.series_id || "";
  const esInstitucional = value?.audience_kind === "institutional";
  const esIndividual = permitirIndividual && value?.audience_kind === "students";
  const seleccionados = value?.student_ids || [];

  // Estudiantes propios para la opción individual (mismo endpoint que Materiales)
  const [estudiantes, setEstudiantes] = useState<EstudianteSelector[]>([]);
  const [cargandoEst, setCargandoEst] = useState(false);
  const [errorEst, setErrorEst] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [codigoNivel, setCodigoNivel] = useState<string | null>(null);

  useEffect(() => {
    if (!permitirIndividual) return;
    setCargandoEst(true);
    Promise.all([
      api("/teacher/my-students", { auth: true }),
      api("/teacher/my-levels", { auth: true }).catch(() => null),
    ])
      .then(([r, niveles]: any[]) => {
        const lista: any[] = Array.isArray(r) ? r : r?.items || [];
        const unicos = new Map<string, EstudianteSelector>();
        for (const e of lista) {
          const id = e.student_id || e.id;
          if (id && !unicos.has(id)) unicos.set(id, { ...e, student_id: id });
        }
        setEstudiantes(
          Array.from(unicos.values()).sort((a, b) =>
            String(a.full_name || "").localeCompare(String(b.full_name || ""), "es")),
        );
        const nv = (niveles?.items || []).find((n: any) => String(n.id) === String(levelId));
        setCodigoNivel(nv?.code || null);
      })
      .catch((e: any) => setErrorEst(e?.message || "No se pudieron cargar tus estudiantes"))
      .finally(() => setCargandoEst(false));
  }, [permitirIndividual, levelId]);

  // Solo estudiantes del nivel elegido (la actividad es de ese nivel)
  const delNivel = codigoNivel
    ? estudiantes.filter((e) => !e.level_code || e.level_code === codigoNivel)
    : estudiantes;
  const resultados = filtrarEstudiantes(delNivel, busqueda);
  const porId = new Map(estudiantes.map((e) => [e.student_id, e]));

  const alternar = (id: string) => {
    const nuevos = seleccionados.includes(id)
      ? seleccionados.filter((x) => x !== id)
      : [...seleccionados, id];
    onChange({ series_id: null, audience_kind: "students", student_ids: nuevos });
  };

  return (
    <div className="mb-4">
      <label className="block text-sm font-semibold text-slate-700 mb-2">
        ¿A quién va?
      </label>

      <div className="space-y-2">
        {/* Todos los del profesor en ese nivel */}
        <button
          type="button"
          onClick={() => onChange({ series_id: null, audience_kind: "teacher", student_ids: [] })}
          className={`w-full text-left p-3 rounded-xl border-2 transition ${
            !elegido && !esInstitucional && !esIndividual
              ? "border-brand-500 bg-brand-50"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-500 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-800">{etiquetaTodos}</p>
              <p className="text-[11px] text-slate-500">
                Le llega a todos tus grupos de este nivel
              </p>
            </div>
          </div>
        </button>

        {/* Un grupo concreto */}
        {cargando ? (
          <p className="text-xs text-slate-400 px-1">Cargando grupos...</p>
        ) : error ? (
          <p className="text-xs text-rose-600 px-1">
            {error} — recarga la página e inténtalo de nuevo.
          </p>
        ) : disponibles.length === 0 ? (
          <p className="text-xs text-slate-400 px-1">
            {grupos.length === 0
              ? "Todavía no tienes grupos creados."
              : "No tienes grupos de este nivel."}
          </p>
        ) : (
          disponibles.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onChange({ series_id: g.id, audience_kind: "teacher", student_ids: [] })}
              className={`w-full text-left p-3 rounded-xl border-2 transition ${
                elegido === g.id
                  ? "border-brand-500 bg-brand-50"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <User className="w-4 h-4 text-slate-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      Solo el grupo &ldquo;{g.name}&rdquo;
                    </p>
                    <p className="text-[11px] text-slate-500">{horario(g)}</p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 flex-shrink-0">
                  {g.students} estudiante{g.students === 1 ? "" : "s"}
                </span>
              </div>
            </button>
          ))
        )}

        {/* Estudiantes específicos (1-a-1 o varios) */}
        {permitirIndividual && (
          <button
            type="button"
            onClick={() =>
              onChange({ series_id: null, audience_kind: "students", student_ids: seleccionados })
            }
            className={`w-full text-left p-3 rounded-xl border-2 transition ${
              esIndividual ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-slate-300"
            }`}
            data-opcion-individual=""
          >
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-slate-500 flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-800">Estudiantes específicos (1-a-1)</p>
                <p className="text-[11px] text-slate-500">Elige uno o varios estudiantes</p>
              </div>
            </div>
          </button>
        )}

        {esIndividual && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2" data-panel-individual="">
            {seleccionados.length > 0 && (
              <div className="flex flex-wrap gap-1.5" data-chips-individual="">
                {seleccionados.map((id) => {
                  const e = porId.get(id);
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 bg-brand-100 text-brand-800 text-xs font-semibold rounded-full pl-2.5 pr-1 py-1"
                    >
                      {e?.full_name || "Estudiante"}
                      <button
                        type="button"
                        onClick={() => alternar(id)}
                        aria-label={`Quitar a ${e?.full_name || "estudiante"}`}
                        className="w-5 h-5 rounded-full hover:bg-brand-200 flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre o correo"
                aria-label="Buscar estudiante por nombre o correo"
                className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2.5 text-sm bg-white"
                data-buscador-individual=""
              />
            </div>
            {cargandoEst ? (
              <p className="text-xs text-slate-400 px-1">Cargando estudiantes...</p>
            ) : errorEst ? (
              <p className="text-xs text-rose-600 px-1">{errorEst}</p>
            ) : resultados.length === 0 ? (
              <p className="text-xs text-slate-400 px-1">
                {delNivel.length === 0
                  ? "No tienes estudiantes en este nivel."
                  : "Ningún estudiante coincide con la búsqueda."}
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5" data-lista-individual="">
                {resultados.map((e) => {
                  const marcado = seleccionados.includes(e.student_id);
                  return (
                    <button
                      key={e.student_id}
                      type="button"
                      onClick={() => alternar(e.student_id)}
                      aria-pressed={marcado}
                      className={`w-full text-left px-3 py-2 rounded-lg border flex items-center gap-2 transition ${
                        marcado ? "border-brand-500 bg-white" : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] flex-shrink-0 ${
                          marcado ? "bg-brand-600 border-brand-600 text-white" : "border-slate-300"
                        }`}
                      >
                        {marcado ? "✓" : ""}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-800 truncate">
                          {e.full_name || "Estudiante"}
                        </span>
                        {e.email && <span className="block text-[11px] text-slate-500 truncate">{e.email}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <p className="text-[11px] text-slate-500 px-1">
              {seleccionados.length === 0
                ? "Toca uno o varios estudiantes."
                : seleccionados.length === 1
                  ? "Solo este estudiante lo verá y recibirá el aviso."
                  : `Solo estos ${seleccionados.length} estudiantes lo verán y recibirán el aviso.`}
            </p>
          </div>
        )}

        {/* Institucional (solo admin) */}
        {permitirInstitucional && (
          <button
            type="button"
            onClick={() => onChange({ series_id: null, audience_kind: "institutional" })}
            className={`w-full text-left p-3 rounded-xl border-2 transition ${
              esInstitucional ? "border-violet-500 bg-violet-50" : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-500 flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Material del instituto
                </p>
                <p className="text-[11px] text-slate-500">
                  Para todos los estudiantes del nivel, de cualquier profesor
                </p>
              </div>
            </div>
          </button>
        )}
      </div>

      {elegido && (
        <p className="text-[11px] text-slate-500 mt-2 bg-slate-50 rounded-lg px-3 py-2">
          💡 Solo los estudiantes de ese grupo lo verán y recibirán el aviso.
        </p>
      )}
    </div>
  );
}
