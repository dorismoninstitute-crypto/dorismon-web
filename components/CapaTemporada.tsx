"use client";
/**
 * CapaTemporada — decoración de temporada ligera sobre <canvas>.
 *
 * - pointer-events-none y detrás del contenido (el contenedor padre debe ser
 *   relative; el contenido va en un hijo relative z-10).
 * - Respeta prefers-reduced-motion (dibuja un solo cuadro estático suave).
 * - Se pausa cuando la pestaña está oculta (document.hidden).
 * - Se detiene sola cuando la capa sale de la pantalla.
 * - Nunca se usa dentro de videollamadas, pizarra ni quizzes.
 */
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import {
  ConfigTema, CONFIG_TEMA_DEFAULT, Intensidad, MetaTemporada, META_TEMPORADA, Temporada,
  hayDecoracion, normalizarConfig, resolverTemporada,
} from "@/lib/temporada";

type Variante = "hero" | "inicio";

interface Particula {
  x: number; y: number; r: number; vy: number; vx: number;
  fase: number; giro: number; vg: number; color: string; tipo: number; alfa: number;
}

/* ---------- Configuración compartida (una sola petición por carga) ---------- */
let cacheTema: { t: number; p: Promise<ConfigTema> } | null = null;

export function cargarConfigTema(): Promise<ConfigTema> {
  const ahora = Date.now();
  if (cacheTema && ahora - cacheTema.t < 60_000) return cacheTema.p;
  const p = api("/public/seasonal-theme")
    .then((d: any) => normalizarConfig(d))
    .catch(() => ({ ...CONFIG_TEMA_DEFAULT, mode: "off" as const })); // si la API falla, sin decoración
  cacheTema = { t: ahora, p };
  return p;
}

/** Configuración + temporada activa hoy. null mientras carga. */
export function useTemaTemporada(): { config: ConfigTema; temporada: Temporada; meta: MetaTemporada } | null {
  const [estado, setEstado] = useState<{ config: ConfigTema; temporada: Temporada; meta: MetaTemporada } | null>(null);
  useEffect(() => {
    let vivo = true;
    cargarConfigTema().then((config) => {
      if (!vivo) return;
      const temporada = resolverTemporada(config);
      setEstado({ config, temporada, meta: META_TEMPORADA[temporada] });
    });
    return () => { vivo = false; };
  }, []);
  return estado;
}

/* ---------- Dibujo ---------- */
function cantidad(temporada: Temporada, intensidad: Intensidad, variante: Variante, ancho: number): number {
  const base: Record<Temporada, number> = {
    normal: 0, navidad: 34, anio_nuevo: 30, primavera: 22, verano: 18, otono: 20,
  };
  let n = base[temporada];
  if (intensidad === "sutil") n = Math.round(n * 0.6);
  if (variante === "inicio") n = Math.round(n * 0.45);
  if (ancho < 640) n = Math.round(n * 0.7);
  return Math.max(n, temporada === "normal" ? 0 : 4);
}

function crear(t: Temporada, w: number, h: number, meta: MetaTemporada, repartir: boolean): Particula {
  const color = meta.paleta[Math.floor(Math.random() * meta.paleta.length)] || "#FFFFFF";
  const p: Particula = {
    x: Math.random() * w, y: repartir ? Math.random() * h : -12,
    r: 2 + Math.random() * 3, vy: 0.2, vx: 0, fase: Math.random() * Math.PI * 2,
    giro: Math.random() * Math.PI * 2, vg: (Math.random() - 0.5) * 0.02,
    color, tipo: 0, alfa: 0.5 + Math.random() * 0.4,
  };
  if (t === "navidad") {
    p.tipo = Math.random() < 0.72 ? 0 : 1; // 0 copo, 1 destello dorado
    p.vy = p.tipo === 0 ? 0.25 + Math.random() * 0.45 : 0.05 + Math.random() * 0.1;
    p.r = p.tipo === 0 ? 1.8 + Math.random() * 2.6 : 2 + Math.random() * 2.5;
    if (p.tipo === 1) p.color = Math.random() < 0.5 ? "#FFD27A" : "#F6C453";
    else p.color = Math.random() < 0.5 ? "#A9C2FA" : "#8FB0F7";
  } else if (t === "anio_nuevo") {
    p.tipo = Math.random() < 0.6 ? 1 : 2; // 1 destello champán, 2 confeti lento
    p.vy = p.tipo === 1 ? 0.04 + Math.random() * 0.08 : 0.3 + Math.random() * 0.4;
    p.r = p.tipo === 1 ? 1.8 + Math.random() * 2.4 : 2.5 + Math.random() * 2.5;
    if (p.tipo === 1) p.color = Math.random() < 0.6 ? "#FFD700" : "#FFF1B8";
  } else if (t === "primavera") {
    p.tipo = 3; // pétalo
    p.vy = 0.25 + Math.random() * 0.35;
    p.vx = 0.15 + Math.random() * 0.25;
    p.r = 3 + Math.random() * 3;
    p.color = ["#FFC0D3", "#FFD6E3", "#F9A8C4"][Math.floor(Math.random() * 3)];
  } else if (t === "verano") {
    p.tipo = 4; // destello de sol
    p.vy = -(0.05 + Math.random() * 0.12);
    p.r = 3 + Math.random() * 6;
    p.color = Math.random() < 0.5 ? "#FFC93C" : "#FFD27A";
    if (!repartir) p.y = h + 12;
  } else if (t === "otono") {
    p.tipo = 5; // hoja
    p.vy = 0.3 + Math.random() * 0.4;
    p.vx = 0.1 + Math.random() * 0.2;
    p.r = 3.5 + Math.random() * 3.5;
    p.vg = (Math.random() - 0.5) * 0.04;
  }
  return p;
}

function estrella(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : r * 0.35;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function dibujar(ctx: CanvasRenderingContext2D, p: Particula, tiempo: number, alfaGlobal: number) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.giro);
  ctx.fillStyle = p.color;
  const pulso = 0.55 + 0.45 * Math.sin(tiempo * 0.002 + p.fase);
  switch (p.tipo) {
    case 0: // copo
      ctx.globalAlpha = p.alfa * alfaGlobal * 0.9;
      ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
      break;
    case 1: // destello
      ctx.globalAlpha = p.alfa * alfaGlobal * pulso;
      estrella(ctx, p.r * 1.6);
      break;
    case 2: // confeti
      ctx.globalAlpha = p.alfa * alfaGlobal * 0.85;
      ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(tiempo * 0.003 + p.fase)));
      ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
      break;
    case 3: // pétalo
      ctx.globalAlpha = p.alfa * alfaGlobal * 0.85;
      ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.5, p.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 4: { // brillo de sol
      ctx.globalAlpha = p.alfa * alfaGlobal * 0.5 * pulso;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r * 2.2);
      g.addColorStop(0, p.color); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, p.r * 2.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 5: // hoja
      ctx.globalAlpha = p.alfa * alfaGlobal * 0.85;
      ctx.beginPath();
      ctx.moveTo(0, -p.r * 1.4);
      ctx.quadraticCurveTo(p.r * 1.1, 0, 0, p.r * 1.4);
      ctx.quadraticCurveTo(-p.r * 1.1, 0, 0, -p.r * 1.4);
      ctx.fill();
      break;
  }
  ctx.restore();
}

export default function CapaTemporada({
  temporada, intensidad = "sutil", variante = "hero", className = "",
}: { temporada: Temporada; intensidad?: Intensidad; variante?: Variante; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const activo = hayDecoracion(temporada);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !activo) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const meta = META_TEMPORADA[temporada];
    const alfaGlobal = variante === "inicio" ? 0.7 : 1;
    const reducido = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0, h = 0, particulas: Particula[] = [];
    let raf = 0, visible = true, ultimo = 0;

    const medir = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, rect.width); h = Math.max(1, rect.height);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = cantidad(temporada, intensidad, variante, w);
      particulas = Array.from({ length: n }, () => crear(temporada, w, h, meta, true));
    };

    const pintar = (tiempo: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particulas) dibujar(ctx, p, tiempo, alfaGlobal);
    };

    const paso = (tiempo: number) => {
      raf = 0;
      const dt = ultimo ? Math.min(3, (tiempo - ultimo) / 16.67) : 1;
      ultimo = tiempo;
      for (let i = 0; i < particulas.length; i++) {
        const p = particulas[i];
        p.fase += 0.01 * dt;
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(p.fase) * 0.35) * dt;
        p.giro += p.vg * dt + (p.tipo === 2 || p.tipo === 5 ? 0.01 * dt : 0);
        const fuera = p.vy >= 0 ? p.y > h + 14 : p.y < -14;
        if (fuera || p.x > w + 14) {
          particulas[i] = crear(temporada, w, h, meta, false);
          if (p.x > w + 14 && !fuera) particulas[i].x = -10;
        } else if (p.x < -14) {
          p.x = w + 10;
        }
      }
      pintar(tiempo);
      programar();
    };

    const puedeCorrer = () => !reducido && !document.hidden && visible;
    const programar = () => { if (!raf && puedeCorrer()) raf = requestAnimationFrame(paso); };
    const detener = () => { if (raf) cancelAnimationFrame(raf); raf = 0; ultimo = 0; };

    medir();
    pintar(performance.now()); // cuadro inicial (y único si hay movimiento reducido)
    programar();

    const alCambiarVisibilidad = () => { if (document.hidden) detener(); else programar(); };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { medir(); pintar(performance.now()); }) : null;
    ro?.observe(canvas);

    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((es) => {
      visible = es.some(e => e.isIntersecting);
      if (visible) programar(); else detener();
    }) : null;
    io?.observe(canvas);

    return () => {
      detener();
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      ro?.disconnect();
      io?.disconnect();
    };
  }, [temporada, intensidad, variante, activo]);

  if (!activo) return null;
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-temporada={temporada}
      className={"pointer-events-none absolute inset-0 z-0 h-full w-full " + className}
    />
  );
}

/** Insignia de temporada para el hero de la landing. */
export function InsigniaTemporada({ className = "" }: { className?: string }) {
  const tema = useTemaTemporada();
  if (!tema || !hayDecoracion(tema.temporada)) return null;
  const m = tema.meta;
  return (
    <span
      className={"inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border border-white/70 shadow-sm " + className}
      style={{ backgroundColor: m.fondoPildora, color: m.textoPildora }}
    >
      <span aria-hidden="true">{m.emoji}</span> {m.pildora}
    </span>
  );
}

/** Capa animada para el hero: lee la configuración pública. */
export function CapaTemporadaHero() {
  const tema = useTemaTemporada();
  if (!tema || !hayDecoracion(tema.temporada)) return null;
  return <CapaTemporada temporada={tema.temporada} intensidad={tema.config.intensity} variante="hero" />;
}

/**
 * Barra de acento de temporada arriba del saludo del inicio (estudiante y profesor).
 * Muy discreta: sin partículas en el panel.
 */
export function BarraTemporada() {
  const tema = useTemaTemporada();
  if (!tema || !hayDecoracion(tema.temporada)) return null;
  const m = tema.meta;
  return (
    <div
      aria-hidden="true"
      data-temporada={tema.temporada}
      className="pointer-events-none absolute inset-x-0 top-0 h-1 z-0"
      style={{ background: "linear-gradient(90deg, #3D6FF5, " + m.acento + ", #FF6B4A)" }}
    />
  );
}

/** Subtítulo festivo bajo el saludo del inicio, solo si el admin activó «Mostrar saludo festivo». */
export function SaludoTemporada() {
  const tema = useTemaTemporada();
  if (!tema || !hayDecoracion(tema.temporada)) return null;
  const m = tema.meta;
  if (!tema.config.show_greeting || !m.saludo) return null;
  return (
    <p className="relative z-10 mt-0.5 text-[11px] md:text-xs text-slate-200/90 truncate">
      <span aria-hidden="true">{m.emoji}</span> {m.saludo}
    </p>
  );
}

/** Muestra de colores de una temporada (tarjetas de Admin). */
export function MuestraTemporada({ temporada }: { temporada: Temporada }) {
  const m = META_TEMPORADA[temporada];
  return (
    <div className="relative h-14 rounded-xl overflow-hidden border border-slate-100 bg-[#F1F4FD]">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1"
        style={{ background: "linear-gradient(90deg, #3D6FF5, " + m.acento + ", #FF6B4A)" }} />
      {m.paleta.slice(0, 6).map((c, i) => (
        <span key={i} aria-hidden="true" className="absolute rounded-full"
          style={{
            backgroundColor: c, width: 6 + (i % 3) * 2, height: 6 + (i % 3) * 2,
            left: (10 + i * 14) + "%", top: (28 + ((i * 37) % 45)) + "%",
            boxShadow: "0 0 0 1px rgba(22,34,74,0.06)",
          }} />
      ))}
      <span className="absolute right-2 bottom-1.5 text-lg" aria-hidden="true">{m.emoji}</span>
    </div>
  );
}
