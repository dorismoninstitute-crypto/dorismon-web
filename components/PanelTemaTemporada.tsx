"use client";
/**
 * Admin → Configuración: panel «Tema de temporada».
 * Modo automático (por fecha) / manual / apagado, temporada manual, intensidad
 * y saludo festivo en el inicio.
 */
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardBody, Button, showToast } from "@/components/ui";
import { MuestraTemporada } from "@/components/CapaTemporada";
import {
  ConfigTema, CONFIG_TEMA_DEFAULT, Intensidad, META_TEMPORADA, ModoTema, TEMPORADAS, Temporada,
  normalizarConfig, temporadaAutomatica,
} from "@/lib/temporada";
import { Sparkles, Check, ShieldCheck } from "lucide-react";

const MODOS: { id: ModoTema; titulo: string; texto: string }[] = [
  { id: "auto", titulo: "Automático (por fecha)", texto: "Cambia solo según el calendario" },
  { id: "manual", titulo: "Manual", texto: "Tú eliges la temporada" },
  { id: "off", titulo: "Apagado", texto: "Sin decoraciones" },
];

export default function PanelTemaTemporada() {
  const [guardado, setGuardado] = useState<ConfigTema | null>(null);
  const [cfg, setCfg] = useState<ConfigTema>(CONFIG_TEMA_DEFAULT);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [error, setError] = useState("");
  const hoy = temporadaAutomatica();

  useEffect(() => {
    api("/admin/seasonal-theme", { auth: true })
      .then((d: any) => { const c = normalizarConfig(d); setGuardado(c); setCfg(c); })
      .catch((e: any) => setError(e?.message || "No se pudo cargar el tema de temporada"));
  }, []);

  const cambiado = !guardado || JSON.stringify(guardado) !== JSON.stringify(cfg);
  const activa: Temporada = cfg.mode === "off" ? "normal" : cfg.mode === "manual" ? cfg.manual_season : hoy;

  const guardar = async () => {
    setGuardando(true); setAviso(null);
    try {
      const r: any = await api("/admin/seasonal-theme", { method: "PUT", body: cfg, auth: true });
      const c = normalizarConfig(r);
      setGuardado(c); setCfg(c);
      setAviso({ ok: true, texto: "✓ Tema guardado. Ya se aplica en la página de inicio y en el panel." });
      showToast("success", "✓ Tema de temporada guardado");
    } catch (e: any) {
      setAviso({ ok: false, texto: "✗ " + (e?.message || "No se pudo guardar") });
      showToast("error", e?.message || "No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Card className="mb-4">
      <CardBody>
        <h3 className="flex items-center gap-2 font-extrabold text-slate-900 mb-1">
          <Sparkles size={18} className="text-brand-600" />
          Tema de temporada
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Decoración sutil en la página principal y en el saludo del inicio, con los colores de Dorismon.
        </p>

        {error && <p className="text-sm text-rose-600 mb-3">{error}</p>}

        {/* Estado actual */}
        <div className="flex flex-wrap items-center gap-2 mb-4 p-3 rounded-xl bg-slate-50 border border-slate-100">
          <span className="text-xs font-semibold text-slate-500">Se muestra ahora:</span>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full"
            style={{ backgroundColor: META_TEMPORADA[activa].fondoPildora, color: META_TEMPORADA[activa].textoPildora }}>
            <span aria-hidden="true">{META_TEMPORADA[activa].emoji}</span>
            {activa === "normal" ? (cfg.mode === "off" ? "Sin decoración (apagado)" : "Normal (sin decoración)") : META_TEMPORADA[activa].etiqueta}
          </span>
          {cfg.mode === "auto" && (
            <span className="text-xs text-slate-500">
              · Hoy por fecha toca <strong className="text-slate-700">{META_TEMPORADA[hoy].etiqueta}</strong> ({META_TEMPORADA[hoy].rango})
            </span>
          )}
        </div>

        {/* Modo */}
        <p className="text-sm font-semibold text-slate-700 mb-2">Modo</p>
        <div className="grid sm:grid-cols-3 gap-2 mb-4" role="radiogroup" aria-label="Modo del tema de temporada">
          {MODOS.map((m) => {
            const sel = cfg.mode === m.id;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={sel}
                onClick={() => setCfg({ ...cfg, mode: m.id })}
                className={"text-left p-3 rounded-xl border-2 transition " + (sel ? "border-[#3D6FF5] bg-[#EEF3FF]" : "border-slate-200 bg-white hover:border-slate-300")}>
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{m.titulo}</span>
                  {sel && <Check size={16} className="text-[#2563EB]" />}
                </span>
                <span className="block text-xs text-slate-500 mt-0.5">{m.texto}</span>
              </button>
            );
          })}
        </div>

        {/* Temporadas */}
        {cfg.mode !== "off" && (
          <>
            <p className="text-sm font-semibold text-slate-700 mb-2">
              {cfg.mode === "manual" ? "Elige la temporada" : "Calendario automático"}
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-4">
              {TEMPORADAS.map((t) => {
                const m = META_TEMPORADA[t];
                const manual = cfg.mode === "manual";
                const sel = manual ? cfg.manual_season === t : hoy === t;
                const contenido = (
                  <>
                    <MuestraTemporada temporada={t} />
                    <span className="flex items-center justify-between gap-1 mt-2">
                      <span className="text-sm font-bold text-slate-900">{m.etiqueta}</span>
                      {sel && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#3D6FF5] text-white">
                          {manual ? "Elegida" : "Hoy"}
                        </span>
                      )}
                    </span>
                    <span className="block text-[11px] text-slate-500">{m.rango}</span>
                  </>
                );
                const clases = "text-left p-2 rounded-xl border-2 transition " + (sel ? "border-[#3D6FF5] bg-[#EEF3FF]" : "border-slate-200 bg-white");
                return manual ? (
                  <button key={t} type="button" aria-pressed={sel} onClick={() => setCfg({ ...cfg, manual_season: t })}
                    className={clases + " hover:border-slate-300"}>
                    {contenido}
                  </button>
                ) : (
                  <div key={t} className={clases}>{contenido}</div>
                );
              })}
            </div>
          </>
        )}

        {/* Intensidad */}
        <div className="grid md:grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">Intensidad</p>
            <div className="inline-flex p-1 rounded-full bg-slate-100" role="radiogroup" aria-label="Intensidad">
              {([["sutil", "Muy sutil"], ["festivo", "Festivo"]] as [Intensidad, string][]).map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={cfg.intensity === id}
                  onClick={() => setCfg({ ...cfg, intensity: id })}
                  className={"px-4 py-1.5 rounded-full text-sm font-bold transition " + (cfg.intensity === id ? "bg-white text-[#1B3A8C] shadow-sm" : "text-slate-500")}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">Saludo del inicio</p>
            <button type="button" role="switch" aria-checked={cfg.show_greeting}
              onClick={() => setCfg({ ...cfg, show_greeting: !cfg.show_greeting })}
              className="flex items-center gap-3">
              <span className={"relative inline-block w-11 h-6 rounded-full transition " + (cfg.show_greeting ? "bg-[#3D6FF5]" : "bg-slate-300")}>
                <span className={"absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all " + (cfg.show_greeting ? "left-[22px]" : "left-0.5")} />
              </span>
              <span className="text-sm text-slate-700">Mostrar saludo festivo en el inicio</span>
            </button>
          </div>
        </div>

        <p className="flex items-start gap-2 text-xs text-slate-600 bg-[#F1F4FD] rounded-lg px-3 py-2 mb-4">
          <ShieldCheck size={15} className="text-[#2563EB] flex-shrink-0 mt-0.5" />
          Las decoraciones nunca aparecen dentro de las videollamadas, pizarra ni quizzes.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={guardar} disabled={guardando || !cambiado}>
            {guardando ? "Guardando…" : "Guardar tema"}
          </Button>
          {aviso && (
            <span role="status" className={"text-sm font-semibold " + (aviso.ok ? "text-emerald-600" : "text-rose-600")}>
              {aviso.texto}
            </span>
          )}
          {!aviso && cambiado && guardado && <span className="text-xs text-amber-600 font-semibold">Tienes cambios sin guardar</span>}
        </div>
      </CardBody>
    </Card>
  );
}
