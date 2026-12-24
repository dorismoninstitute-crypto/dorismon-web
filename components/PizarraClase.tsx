"use client";
/**
 * Pizarra en vivo dentro de «Video de Dorismon».
 *
 * · El profesor abre la pizarra para toda la sala; se sincroniza por el canal de
 *   datos de LiveKit (tema "dorismon-pizarra"), sin servidor adicional.
 * · Prioridad: escribir con el teclado. La herramienta Texto viene elegida: se
 *   toca la pizarra y se escribe ahí mismo (Shift+Enter = otra línea, Enter o
 *   tocar fuera = listo). Un texto ya puesto se puede editar, mover o borrar.
 * · Lápiz, resaltador y borrador con mouse, trackpad o dedo (Pointer Events).
 * · Quien entra tarde o se reconecta pide el estado y recibe la pizarra completa.
 */
import React, {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from "react";
import { useRoomContext, useTracks } from "@livekit/components-react";
import { RoomEvent, Track, type Participant } from "livekit-client";
import {
  Pencil, Type, Highlighter, Eraser, Undo2, Trash2, Download, ChevronLeft, ChevronRight,
  Plus, Minus, X, Move, Check, Video,
} from "lucide-react";
import {
  TEMA_PIZARRA, LIENZO_BASE, COLORES_PIZARRA, MAX_PAGINAS, MAX_TEXTO,
  estadoInicial, aplicarMensaje, aceptarMensaje, decodificarMensaje, codificarMensaje,
  mensajesSync, acumularParte, tocaItem, simplificarPuntos, nuevoId,
  type EstadoPizarra, type MensajePizarra, type BoardItem, type Trazo, type TextoPizarra,
  type AcumuladorSync, type TamanoTexto,
} from "@/lib/pizarraEstado";

type Herramienta = "text" | "pen" | "highlighter" | "eraser";
type Accion =
  | { tipo: "add"; pageId: string; item: BoardItem }
  | { tipo: "delete"; pageId: string; item: BoardItem; index: number }
  | { tipo: "update"; pageId: string; antes: BoardItem; despues: BoardItem }
  | { tipo: "clear"; pageId: string; items: BoardItem[] };

const NOMBRE_COLOR: Record<string, string> = {
  "#0f172a": "Negro", "#1d4ed8": "Azul", "#f97316": "Naranja", "#16a34a": "Verde",
};
const GROSOR_LAPIZ = 4;
const GROSOR_RESALTADOR = 30;
const FUENTE = '"Kalam", "Comic Sans MS", "Segoe Print", "Bradley Hand", cursive';

export const esProfesorParticipante = (p?: Participant | null) => (p?.metadata || "") === "teacher";

/* =============================================================== hook ===== */

export function usePizarra(esModerador: boolean) {
  const room = useRoomContext();
  const [estado, setEstado] = useState<EstadoPizarra>(estadoInicial);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  // El estudiante puede ocultar la pizarra solo en su pantalla para ver las cámaras grandes.
  const [ocultaLocal, setOcultaLocal] = useState(false);
  const [deshacerPila, setDeshacerPila] = useState<Accion[]>([]);
  const partes = useRef<AcumuladorSync | null>(null);
  const mod = useRef(esModerador);
  mod.current = esModerador;

  const enviar = useCallback((m: MensajePizarra, destino?: string[]) => {
    try {
      room.localParticipant?.publishData(codificarMensaje(m) as Uint8Array<ArrayBuffer>, {
        reliable: true, topic: TEMA_PIZARRA, destinationIdentities: destino,
      }).catch(() => { /* sin conexión: queda en mi pantalla y la sincronización lo corrige */ });
    } catch { /* igual */ }
  }, [room]);

  /** Aplica localmente y envía a la sala. */
  const emitir = useCallback((m: MensajePizarra) => {
    setEstado((e) => aplicarMensaje(e, m));
    enviar(m);
  }, [enviar]);

  const responderSync = useCallback((destino?: string) => {
    const msgs = mensajesSync(estadoRef.current);
    for (const m of msgs) enviar(m, destino ? [destino] : undefined);
  }, [enviar]);

  useEffect(() => {
    const alRecibir = (payload: Uint8Array, participante?: Participant, _k?: unknown, tema?: string) => {
      if (tema !== TEMA_PIZARRA) return;
      const m = decodificarMensaje(payload);
      if (!m) return;
      const deProfesor = esProfesorParticipante(participante);
      if (m.t === "pizarra:sync-request") {
        // Responde el profesor; si él no está (o recargó), cualquiera que tenga la pizarra.
        const tengoAlgo = estadoRef.current.rev > 0;
        if (!participante) return;
        if (mod.current) responderSync(participante.identity);
        else if (tengoAlgo) {
          const hayProfesor = Array.from(room.remoteParticipants.values()).some(esProfesorParticipante);
          if (!hayProfesor) responderSync(participante.identity);
        }
        return;
      }
      if (m.t === "pizarra:sync-page") {
        if (!deProfesor && Array.from(room.remoteParticipants.values()).some(esProfesorParticipante) && !mod.current) {
          // si hay profesor, preferimos su copia; igual se acepta si es más nueva (abajo)
        }
        const r = acumularParte(partes.current, m);
        partes.current = r.acc;
        if (r.estado) {
          const nuevo = r.estado;
          setEstado((e) => (nuevo.rev > e.rev ? nuevo : e));
        }
        return;
      }
      if (m.t === "pizarra:sync-state") {
        setEstado((e) => aplicarMensaje(e, m));
        return;
      }
      if (!aceptarMensaje(m, deProfesor, estadoRef.current)) return;
      setEstado((e) => aplicarMensaje(e, m));
      if (m.t === "pizarra:open") setOcultaLocal(false);
    };
    const pedir = () => enviar({ t: "pizarra:sync-request" });
    room.on(RoomEvent.DataReceived, alRecibir)
      .on(RoomEvent.Connected, pedir)
      .on(RoomEvent.Reconnected, pedir);
    if ((room.state as string) === "connected") pedir();
    return () => {
      room.off(RoomEvent.DataReceived, alRecibir)
        .off(RoomEvent.Connected, pedir)
        .off(RoomEvent.Reconnected, pedir);
    };
  }, [room, enviar, responderSync]);

  /* ---- acciones del profesor ---- */
  const abrirParaTodos = useCallback(() => { setOcultaLocal(false); emitir({ t: "pizarra:open" }); }, [emitir]);
  const cerrarParaTodos = useCallback(() => emitir({ t: "pizarra:close" }), [emitir]);
  const permitirEstudiantes = useCallback((allow: boolean) => emitir({ t: "pizarra:allow-students", allow }), [emitir]);
  const irAPagina = useCallback((pageId: string) => emitir({ t: "pizarra:page-set", pageId }), [emitir]);
  const nuevaPagina = useCallback(() => {
    if (estadoRef.current.pages.length >= MAX_PAGINAS) return;
    emitir({ t: "pizarra:page-add", pageId: nuevoId("p") });
  }, [emitir]);

  const pagina = estado.pages.find((p) => p.id === estado.activePage) || estado.pages[0];

  const agregar = useCallback((item: BoardItem) => {
    const pageId = estadoRef.current.activePage;
    emitir({ t: "pizarra:item-add", pageId, item });
    setDeshacerPila((p) => [...p, { tipo: "add", pageId, item }]);
  }, [emitir]);

  const actualizar = useCallback((item: BoardItem) => {
    const pageId = estadoRef.current.activePage;
    const antes = estadoRef.current.pages.find((p) => p.id === pageId)?.items.find((i) => i.id === item.id);
    if (!antes) return;
    emitir({ t: "pizarra:item-update", pageId, item });
    setDeshacerPila((p) => [...p, { tipo: "update", pageId, antes, despues: item }]);
  }, [emitir]);

  const borrar = useCallback((itemId: string) => {
    const pageId = estadoRef.current.activePage;
    const items = estadoRef.current.pages.find((p) => p.id === pageId)?.items || [];
    const index = items.findIndex((i) => i.id === itemId);
    if (index < 0) return;
    emitir({ t: "pizarra:item-delete", pageId, itemId });
    setDeshacerPila((p) => [...p, { tipo: "delete", pageId, item: items[index], index }]);
  }, [emitir]);

  const limpiar = useCallback(() => {
    const pageId = estadoRef.current.activePage;
    const items = estadoRef.current.pages.find((p) => p.id === pageId)?.items || [];
    if (!items.length) return;
    emitir({ t: "pizarra:clear", pageId });
    setDeshacerPila((p) => [...p, { tipo: "clear", pageId, items }]);
  }, [emitir]);

  const deshacer = useCallback(() => {
    setDeshacerPila((pila) => {
      const a = pila[pila.length - 1];
      if (!a) return pila;
      const mandar = (m: MensajePizarra) => { setEstado((e) => aplicarMensaje(e, m)); enviar(m); };
      if (a.tipo === "add") mandar({ t: "pizarra:undo", pageId: a.pageId, itemId: a.item.id, prev: null, index: 0 });
      if (a.tipo === "delete") mandar({ t: "pizarra:undo", pageId: a.pageId, itemId: a.item.id, prev: a.item, index: a.index });
      if (a.tipo === "update") mandar({ t: "pizarra:undo", pageId: a.pageId, itemId: a.antes.id, prev: a.antes, index: 0 });
      if (a.tipo === "clear") for (const it of a.items) mandar({ t: "pizarra:item-add", pageId: a.pageId, item: it });
      return pila.slice(0, -1);
    });
  }, [enviar]);

  const puedeEscribir = esModerador || estado.allowStudents;
  const visible = (estado.open && !ocultaLocal);

  return {
    estado, pagina, visible, ocultaLocal, setOcultaLocal, puedeEscribir, esModerador,
    abrirParaTodos, cerrarParaTodos, permitirEstudiantes, irAPagina, nuevaPagina,
    agregar, actualizar, borrar, limpiar, deshacer, puedeDeshacer: deshacerPila.length > 0,
  };
}
export type Pizarra = ReturnType<typeof usePizarra>;

/* ============================================================== botón ===== */

export function BotonPizarra({ pz, onAlternar, activa }: { pz: Pizarra; onAlternar: () => void; activa: boolean }) {
  // El estudiante solo ve el botón cuando el profesor abrió la pizarra.
  if (!pz.esModerador && !pz.estado.open) return null;
  return (
    <button
      onClick={onAlternar}
      aria-pressed={activa}
      title={pz.esModerador
        ? (pz.estado.open ? "Cerrar la pizarra para todos" : "Abrir la pizarra para escribir y explicar")
        : (activa ? "Ver las cámaras grandes" : "Ver la pizarra del profesor")}
      data-boton-pizarra={activa ? "activa" : "inactiva"}
      className={`inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-xl transition ${
        activa
          ? "bg-[#1d4ed8] text-white ring-2 ring-[#f97316]"
          : pz.estado.open
            ? "bg-[#1d4ed8]/30 text-white ring-1 ring-[#f97316]/70 hover:bg-[#1d4ed8]/45"
            : "bg-white/10 hover:bg-white/20 text-white"
      }`}
    >
      <Pencil className="w-4 h-4" />
      <span className="hidden lg:inline">Pizarra</span>
      {!pz.esModerador && pz.estado.open && !activa && (
        <span className="w-2 h-2 rounded-full bg-[#f97316]" aria-hidden="true" />
      )}
    </button>
  );
}

/* ============================================================= dibujo ===== */

function dibujarTrazo(ctx: CanvasRenderingContext2D, t: Trazo, W: number, H: number) {
  const p = t.points;
  if (p.length < 2) return;
  ctx.save();
  ctx.strokeStyle = t.color;
  ctx.fillStyle = t.color;
  ctx.lineWidth = Math.max(1, (t.width / LIENZO_BASE.ancho) * W);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (t.mode === "highlighter") ctx.globalAlpha = 0.35;
  if (p.length === 2 || (p.length === 4 && p[0] === p[2] && p[1] === p[3])) {
    ctx.beginPath();
    ctx.arc(p[0] * W, p[1] * H, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0] * W, p[1] * H);
  // Curvas cuadráticas por los puntos medios: trazo suave sin esquinas.
  for (let i = 2; i + 3 < p.length; i += 2) {
    const mx = ((p[i] + p[i + 2]) / 2) * W;
    const my = ((p[i + 1] + p[i + 3]) / 2) * H;
    ctx.quadraticCurveTo(p[i] * W, p[i + 1] * H, mx, my);
  }
  ctx.lineTo(p[p.length - 2] * W, p[p.length - 1] * H);
  ctx.stroke();
  ctx.restore();
}

function fuenteTexto(t: TextoPizarra, W: number) {
  const base = t.fontSize === "grande" ? 64 : 44;
  return `${Math.max(8, (base / LIENZO_BASE.ancho) * W)}px ${FUENTE}`;
}

function dibujarTexto(ctx: CanvasRenderingContext2D, t: TextoPizarra, W: number, H: number) {
  ctx.save();
  ctx.fillStyle = t.color;
  ctx.font = fuenteTexto(t, W);
  ctx.textBaseline = "top";
  const base = t.fontSize === "grande" ? 64 : 44;
  const alto = (base * 1.25 / LIENZO_BASE.ancho) * W;
  t.text.split("\n").forEach((linea, i) => ctx.fillText(linea, t.x * W, t.y * H + i * alto));
  ctx.restore();
}

/** Exporta la hoja a PNG nítido (fondo blanco) y la descarga. */
export async function descargarHoja(items: BoardItem[], numero: number) {
  try { await (document as any).fonts?.load?.(`48px ${FUENTE}`); } catch { /* fuente del sistema */ }
  const W = LIENZO_BASE.ancho * 1.5, H = LIENZO_BASE.alto * 1.5;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  for (const it of items) {
    if (it.type === "stroke" && it.mode === "highlighter") dibujarTrazo(ctx, it, W, H);
  }
  for (const it of items) {
    if (it.type === "stroke" && it.mode === "pen") dibujarTrazo(ctx, it, W, H);
    if (it.type === "text") dibujarTexto(ctx, it, W, H);
  }
  const blob: Blob | null = await new Promise((res) => c.toBlob(res, "image/png"));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pizarra-dorismon-hoja-${numero}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ============================================================== vista ===== */

type Editor = {
  id: string | null;       // null = texto nuevo
  x: number; y: number;
  text: string;
  color: string;
  fontSize: TamanoTexto;
};

export function VistaPizarra({ pz, pantallaCompartida, onVerPantalla }: {
  pz: Pizarra; pantallaCompartida: boolean; onVerPantalla: () => void;
}) {
  const { pagina, puedeEscribir, esModerador, estado } = pz;
  const zona = useRef<HTMLDivElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const [herr, setHerr] = useState<Herramienta>("text");
  const [color, setColor] = useState<string>("#0f172a");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [confirmarLimpiar, setConfirmarLimpiar] = useState(false);
  const trazoActual = useRef<Trazo | null>(null);
  const borrados = useRef<Set<string>>(new Set());
  const [, redibujar] = useState(0);
  const areaTexto = useRef<HTMLTextAreaElement>(null);
  const arrastre = useRef<{ id: string; dx: number; dy: number; movio: boolean; x0: number; y0: number } | null>(null);

  const numeroHoja = Math.max(0, estado.pages.findIndex((p) => p.id === pagina.id));

  /* Tamaño de la hoja: 16:9 lo más grande posible dentro del espacio disponible. */
  useLayoutEffect(() => {
    const el = zona.current;
    if (!el) return;
    const medir = () => {
      const cw = el.clientWidth, ch = el.clientHeight;
      if (!cw || !ch) return;
      const r = LIENZO_BASE.ancho / LIENZO_BASE.alto;
      let w = cw, h = cw / r;
      if (h > ch) { h = ch; w = ch * r; }
      setTam({ w: Math.floor(w), h: Math.floor(h) });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Pintar trazos (resaltador debajo del lápiz) */
  useEffect(() => {
    const c = canvas.current;
    if (!c || !tam.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = Math.round(tam.w * dpr);
    c.height = Math.round(tam.h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, tam.w, tam.h);
    const items = pagina.items;
    for (const it of items) if (it.type === "stroke" && it.mode === "highlighter" && !borrados.current.has(it.id)) dibujarTrazo(ctx, it, tam.w, tam.h);
    for (const it of items) if (it.type === "stroke" && it.mode === "pen" && !borrados.current.has(it.id)) dibujarTrazo(ctx, it, tam.w, tam.h);
    const t = trazoActual.current;
    if (t) dibujarTrazo(ctx, t, tam.w, tam.h);
  }, [pagina, tam, redibujar, seleccion]);

  const punto = (e: { clientX: number; clientY: number }) => {
    const r = hoja.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };

  /* ---------------------------------------------------------- texto */
  // OJO: nada de efectos secundarios dentro del actualizador de setEditor
  // (React lo puede ejecutar dos veces en desarrollo y duplicaría el texto).
  const editorRef = useRef<Editor | null>(null);
  const ponerEditor = (v: Editor | null | ((e: Editor | null) => Editor | null)) => {
    editorRef.current = typeof v === "function" ? (v as (e: Editor | null) => Editor | null)(editorRef.current) : v;
    setEditor(editorRef.current);
  };
  const confirmarEditor = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    editorRef.current = null;
    ponerEditor(null);
    const txt = ed.text.replace(/\s+$/g, "");
    if (ed.id) {
      const antes = pagina.items.find((i) => i.id === ed.id) as TextoPizarra | undefined;
      if (!txt.trim()) pz.borrar(ed.id);
      else if (antes && (antes.text !== txt || antes.color !== ed.color || antes.fontSize !== ed.fontSize)) {
        pz.actualizar({ ...antes, text: txt, color: ed.color, fontSize: ed.fontSize });
      }
    } else if (txt.trim()) {
      pz.agregar({
        id: nuevoId("t"), type: "text", x: ed.x, y: ed.y, text: txt,
        color: ed.color, fontSize: ed.fontSize, authorId: "",
      });
    }
  }, [pagina, pz]);

  const abrirEditor = (t: TextoPizarra) => {
    setSeleccion(null);
    ponerEditor({ id: t.id, x: t.x, y: t.y, text: t.text, color: t.color, fontSize: t.fontSize });
  };

  // El foco se da en el siguiente cuadro: si se enfoca durante el mismo pointerdown,
  // el navegador devuelve el foco al terminar el toque y el editor se cerraría solo.
  const editorAbierto = editor !== null;
  const editorId = editor?.id ?? null;
  useEffect(() => {
    if (!editorAbierto) return;
    const t = window.setTimeout(() => {
      const a = areaTexto.current;
      if (!a) return;
      a.focus({ preventScroll: true });
      a.setSelectionRange(a.value.length, a.value.length);
    }, 0);
    return () => window.clearTimeout(t);
  }, [editorAbierto, editorId]);

  // Si cambia la hoja o se cierra la pizarra, se confirma lo que se estaba escribiendo.
  useEffect(() => () => { /* nada */ }, []);
  const hojaPrevia = useRef(pagina.id);
  useEffect(() => {
    if (hojaPrevia.current !== pagina.id) { confirmarEditor(); hojaPrevia.current = pagina.id; setSeleccion(null); }
  }, [pagina.id, confirmarEditor]);

  /* ---------------------------------------------------------- puntero */
  const alBajar = (e: React.PointerEvent) => {
    if (!puedeEscribir) return;
    if (editor) { confirmarEditor(); return; }
    setSeleccion(null);
    const { x, y } = punto(e);
    if (herr === "text") {
      ponerEditor({ id: null, x: Math.min(x, 0.92), y: Math.min(y, 0.9), text: "", color, fontSize: "normal" });
      return;
    }
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (herr === "eraser") {
      borrados.current = new Set();
      borrarEn(x, y);
      trazoActual.current = { id: "borrando", type: "stroke", mode: "pen", color, width: 1, points: [], authorId: "" };
      return;
    }
    trazoActual.current = {
      id: nuevoId("s"), type: "stroke", mode: herr, color,
      width: herr === "highlighter" ? GROSOR_RESALTADOR : GROSOR_LAPIZ,
      points: [x, y], authorId: "",
    };
    redibujar((n) => n + 1);
  };

  const borrarEn = (x: number, y: number) => {
    let cambio = false;
    for (const it of pagina.items) {
      if (!borrados.current.has(it.id) && tocaItem(it, x, y, 0.014)) { borrados.current.add(it.id); cambio = true; }
    }
    if (cambio) redibujar((n) => n + 1);
  };

  const alMover = (e: React.PointerEvent) => {
    const t = trazoActual.current;
    if (!t || !puedeEscribir) return;
    const eventos = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() || [e.nativeEvent as PointerEvent];
    for (const ev of eventos.length ? eventos : [e.nativeEvent as PointerEvent]) {
      const { x, y } = punto(ev);
      if (herr === "eraser") { borrarEn(x, y); continue; }
      const p = t.points;
      const dx = x - p[p.length - 2], dy = y - p[p.length - 1];
      if (Math.hypot(dx, dy) < 0.0015) continue;
      p.push(x, y);
    }
    redibujar((n) => n + 1);
  };

  const alSoltar = () => {
    const t = trazoActual.current;
    if (!t) return;
    trazoActual.current = null;
    if (herr === "eraser") {
      for (const id of borrados.current) pz.borrar(id);
      borrados.current = new Set();
      redibujar((n) => n + 1);
      return;
    }
    if (t.points.length >= 2) pz.agregar({ ...t, points: simplificarPuntos(t.points) });
    redibujar((n) => n + 1);
  };

  /* --------------------------------------------------- mover / elegir texto */
  const textoBajar = (e: React.PointerEvent, t: TextoPizarra) => {
    if (!puedeEscribir) return;
    e.stopPropagation();
    if (editor) confirmarEditor();
    if (herr === "eraser") { pz.borrar(t.id); return; }
    const { x, y } = punto(e);
    arrastre.current = { id: t.id, dx: x - t.x, dy: y - t.y, movio: false, x0: x, y0: y };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const [moviendo, setMoviendo] = useState<{ id: string; x: number; y: number } | null>(null);
  const textoMover = (e: React.PointerEvent) => {
    const a = arrastre.current;
    if (!a) return;
    const { x, y } = punto(e);
    if (!a.movio && Math.hypot(x - a.x0, y - a.y0) < 0.006) return;
    a.movio = true;
    setMoviendo({ id: a.id, x: Math.min(0.98, Math.max(0, x - a.dx)), y: Math.min(0.98, Math.max(0, y - a.dy)) });
  };
  const textoSoltar = (t: TextoPizarra) => {
    const a = arrastre.current;
    arrastre.current = null;
    if (!a) return;
    if (a.movio && moviendo) {
      pz.actualizar({ ...t, x: moviendo.x, y: moviendo.y });
      setMoviendo(null);
      return;
    }
    setMoviendo(null);
    // Un toque: con Texto se edita; con otra herramienta se selecciona (para mover o borrar).
    if (herr === "text") abrirEditor(t);
    else setSeleccion(t.id);
  };

  useEffect(() => {
    if (!confirmarLimpiar) return;
    const t = setTimeout(() => setConfirmarLimpiar(false), 3500);
    return () => clearTimeout(t);
  }, [confirmarLimpiar]);

  const textos = pagina.items.filter((i): i is TextoPizarra => i.type === "text");
  const escala = tam.w ? tam.w / LIENZO_BASE.ancho : 0.5;
  const px = (base: number) => Math.max(11, base * escala);
  const seleccionado = seleccion ? textos.find((t) => t.id === seleccion) : null;

  const btn = "inline-flex flex-col items-center justify-center gap-0.5 min-w-[50px] h-[46px] px-1.5 rounded-lg text-[11px] font-semibold text-slate-200 hover:bg-white/10 transition flex-shrink-0";
  const btnOn = "bg-[#1d4ed8] text-white hover:bg-[#1d4ed8]";

  return (
    <div className="ds-pizarra absolute inset-0 z-10 flex flex-col bg-[#0F1729]" data-pizarra="">
      {/* ---------------- Barra de herramientas ---------------- */}
      <div className="flex-shrink-0 px-2 pt-2">
        {puedeEscribir ? (
          <div className="ds-pizarra-barra flex flex-wrap items-center justify-center md:justify-start gap-1 bg-[#182338] border border-white/10 rounded-xl px-1.5 py-1" data-barra-pizarra="">
            <button className={`${btn} ${herr === "text" ? btnOn : ""}`} onClick={() => { confirmarEditor(); setHerr("text"); }} aria-pressed={herr === "text"} title="Texto: toca la pizarra y escribe con el teclado">
              <Type className="w-[18px] h-[18px]" />Texto
            </button>
            <button className={`${btn} ${herr === "pen" ? btnOn : ""}`} onClick={() => { confirmarEditor(); setHerr("pen"); }} aria-pressed={herr === "pen"} title="Lápiz">
              <Pencil className="w-[18px] h-[18px]" />Lápiz
            </button>
            <button className={`${btn} ${herr === "highlighter" ? btnOn : ""}`} onClick={() => { confirmarEditor(); setHerr("highlighter"); }} aria-pressed={herr === "highlighter"} title="Resaltador">
              <Highlighter className="w-[18px] h-[18px]" />Resaltar
            </button>
            <button className={`${btn} ${herr === "eraser" ? btnOn : ""}`} onClick={() => { confirmarEditor(); setHerr("eraser"); }} aria-pressed={herr === "eraser"} title="Borrador: toca un trazo o texto para borrarlo">
              <Eraser className="w-[18px] h-[18px]" />Borrador
            </button>
            <span className="w-px h-7 bg-white/10 mx-1 flex-shrink-0" />
            <div className="flex items-center gap-1.5 px-1 flex-shrink-0" role="group" aria-label="Colores">
              {COLORES_PIZARRA.map((c) => (
                <button key={c} onClick={() => { setColor(c); if (editor) ponerEditor({ ...editor, color: c }); if (seleccionado) pz.actualizar({ ...seleccionado, color: c }); }}
                  aria-label={`Color ${NOMBRE_COLOR[c]}`} aria-pressed={color === c}
                  className={`w-6 h-6 rounded-full border-2 transition ${color === c ? "border-white ring-2 ring-white/70 scale-110" : "border-white/25"}`}
                  style={{ background: c === "#0f172a" ? "#0b1220" : c, boxShadow: c === "#0f172a" ? "inset 0 0 0 1px rgba(255,255,255,.35)" : undefined }} />
              ))}
            </div>
            <span className="w-px h-7 bg-white/10 mx-1 flex-shrink-0" />
            {esModerador && (
              <>
                <div className="flex items-center bg-white/[0.07] rounded-lg h-9 px-0.5 flex-shrink-0" data-paginas-pizarra="">
                  <button className="w-8 h-8 flex items-center justify-center text-slate-300 disabled:opacity-30" disabled={numeroHoja <= 0}
                    onClick={() => { confirmarEditor(); pz.irAPagina(estado.pages[numeroHoja - 1].id); }} aria-label="Hoja anterior"><ChevronLeft className="w-4 h-4" /></button>
                  <span className="text-[13px] font-semibold px-1 whitespace-nowrap">{numeroHoja + 1} / {estado.pages.length}</span>
                  <button className="w-8 h-8 flex items-center justify-center text-slate-300 disabled:opacity-30" disabled={numeroHoja >= estado.pages.length - 1}
                    onClick={() => { confirmarEditor(); pz.irAPagina(estado.pages[numeroHoja + 1].id); }} aria-label="Hoja siguiente"><ChevronRight className="w-4 h-4" /></button>
                </div>
                <button onClick={() => { confirmarEditor(); pz.nuevaPagina(); }} disabled={estado.pages.length >= MAX_PAGINAS}
                  className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg bg-[#f97316]/20 text-[#fdba74] text-xs font-bold whitespace-nowrap flex-shrink-0 disabled:opacity-40">
                  <Plus className="w-3.5 h-3.5" />Nueva hoja
                </button>
                <span className="w-px h-7 bg-white/10 mx-1 flex-shrink-0" />
              </>
            )}
            <button className={`${btn} disabled:opacity-30`} onClick={() => { confirmarEditor(); pz.deshacer(); }} disabled={!pz.puedeDeshacer} title="Deshacer lo último que hice">
              <Undo2 className="w-[18px] h-[18px]" />Deshacer
            </button>
            {esModerador && (
              confirmarLimpiar ? (
                <button className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg bg-red-500 text-white text-xs font-bold whitespace-nowrap flex-shrink-0"
                  onClick={() => { pz.limpiar(); setConfirmarLimpiar(false); }} data-confirmar-limpiar="">
                  <Check className="w-3.5 h-3.5" />¿Limpiar hoja?
                </button>
              ) : (
                <button className={btn} onClick={() => setConfirmarLimpiar(true)} title="Limpiar la hoja">
                  <Trash2 className="w-[18px] h-[18px]" />Limpiar
                </button>
              )
            )}
            <button className={btn} onClick={() => { confirmarEditor(); void descargarHoja(pagina.items, numeroHoja + 1); }} title="Descargar esta hoja como imagen">
              <Download className="w-[18px] h-[18px]" />{esModerador ? "Descargar" : "Guardar notas"}
            </button>
            {esModerador && (
              <button onClick={() => pz.permitirEstudiantes(!estado.allowStudents)} role="switch" aria-checked={estado.allowStudents}
                className="ml-auto inline-flex items-center gap-2 pl-3 pr-1 h-9 flex-shrink-0 whitespace-nowrap" data-permitir-estudiantes={estado.allowStudents ? "si" : "no"}>
                <span className="text-xs font-semibold text-slate-200">Estudiantes escriben</span>
                <span className={`relative w-9 h-5 rounded-full transition ${estado.allowStudents ? "bg-[#f97316]" : "bg-slate-600"}`}>
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${estado.allowStudents ? "left-[18px]" : "left-0.5"}`} />
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-1" data-barra-estudiante="">
            <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
              <span className="truncate">Pizarra del profesor</span><span className="hidden sm:inline">· en vivo</span>
              <span className="text-slate-500 whitespace-nowrap">· Hoja {numeroHoja + 1} / {estado.pages.length}</span>
            </p>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button onClick={() => pz.setOcultaLocal(true)} className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold" title="Ver las cámaras grandes">
                <Video className="w-4 h-4" /><span className="hidden sm:inline">Ver cámaras</span>
              </button>
              <button onClick={() => void descargarHoja(pagina.items, numeroHoja + 1)} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold" data-guardar-notas="">
                <Download className="w-4 h-4" />Guardar notas
              </button>
            </div>
          </div>
        )}
        {pantallaCompartida && (
          <button onClick={onVerPantalla} className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100 bg-emerald-500/20 hover:bg-emerald-500/30 px-3 py-1.5 rounded-lg" data-ver-pantalla-compartida="">
            <Video className="w-3.5 h-3.5" />Hay una pantalla compartida · Verla
          </button>
        )}
      </div>

      {/* ---------------- Hoja ---------------- */}
      <div ref={zona} className="flex-1 min-h-0 flex items-start md:items-center justify-center p-2">
        <div
          ref={hoja}
          className="relative bg-white rounded-xl shadow-2xl overflow-hidden"
          style={{ width: tam.w || "100%", height: tam.h || "100%" }}
          data-hoja-pizarra=""
        >
          <canvas
            ref={canvas}
            className="absolute inset-0 w-full h-full"
            style={{
              touchAction: "none",
              cursor: !puedeEscribir ? "default" : herr === "text" ? "text" : herr === "eraser" ? "cell" : "crosshair",
            }}
            onPointerDown={alBajar}
            onPointerMove={alMover}
            onPointerUp={alSoltar}
            onPointerCancel={alSoltar}
          />
          {textos.map((t) => {
            if (editor?.id === t.id) return null;
            if (borrados.current.has(t.id)) return null;
            const pos = moviendo?.id === t.id ? moviendo : t;
            const sel = seleccion === t.id;
            return (
              <div
                key={t.id}
                className={`absolute whitespace-pre leading-tight ${puedeEscribir ? "cursor-move" : "pointer-events-none"} ${sel ? "ring-2 ring-[#1d4ed8] ring-offset-2 rounded-sm" : ""}`}
                style={{
                  left: `${pos.x * 100}%`, top: `${pos.y * 100}%`,
                  color: t.color, fontFamily: FUENTE,
                  fontSize: px(t.fontSize === "grande" ? 64 : 44),
                  lineHeight: 1.25, touchAction: "none", padding: "0 2px",
                  pointerEvents: puedeEscribir && (herr === "pen" || herr === "highlighter") ? "none" : undefined,
                }}
                onPointerDown={(e) => textoBajar(e, t)}
                onPointerMove={textoMover}
                onPointerUp={() => textoSoltar(t)}
                onPointerCancel={() => { arrastre.current = null; setMoviendo(null); }}
                onDoubleClick={(e) => { e.stopPropagation(); if (puedeEscribir) abrirEditor(t); }}
                data-texto-pizarra=""
              >
                {t.text}
              </div>
            );
          })}

          {/* Barra flotante del texto seleccionado */}
          {seleccionado && puedeEscribir && !editor && (
            <div className="absolute z-20 flex items-center gap-1 bg-[#182338] text-white rounded-lg shadow-xl px-1 py-1"
              style={{
                left: `${Math.min(seleccionado.x, 0.6) * 100}%`,
                top: `calc(${seleccionado.y * 100}% - 42px)`,
              }}
              onPointerDown={(e) => e.stopPropagation()}
              data-acciones-texto=""
            >
              <button className="px-2 h-8 rounded-md hover:bg-white/10 text-xs font-bold inline-flex items-center gap-1" onClick={() => abrirEditor(seleccionado)}><Type className="w-3.5 h-3.5" />Editar</button>
              <button className="w-8 h-8 rounded-md hover:bg-white/10 inline-flex items-center justify-center" aria-label="Texto más pequeño"
                onClick={() => pz.actualizar({ ...seleccionado, fontSize: "normal" })}><Minus className="w-4 h-4" /></button>
              <button className="w-8 h-8 rounded-md hover:bg-white/10 inline-flex items-center justify-center" aria-label="Texto más grande"
                onClick={() => pz.actualizar({ ...seleccionado, fontSize: "grande" })}><Plus className="w-4 h-4" /></button>
              <span className="text-[11px] text-slate-300 inline-flex items-center gap-1 px-1"><Move className="w-3.5 h-3.5" />Arrastra</span>
              <button className="w-8 h-8 rounded-md hover:bg-red-500/30 text-red-200 inline-flex items-center justify-center" aria-label="Borrar texto"
                onClick={() => { pz.borrar(seleccionado.id); setSeleccion(null); }}><Trash2 className="w-4 h-4" /></button>
            </div>
          )}

          {/* Editor de texto */}
          {editor && (
            <div
              className="absolute z-30"
              style={{ left: `${editor.x * 100}%`, top: `${editor.y * 100}%`, maxWidth: `${(1 - editor.x) * 100}%` }}
              onPointerDown={(e) => e.stopPropagation()}
              data-editor-pizarra=""
            >
              <div className="absolute -top-10 left-0 flex items-center gap-1 bg-[#182338] text-white rounded-lg shadow-xl px-1 py-1 whitespace-nowrap"
                style={editor.y < 0.12 ? { top: "auto", bottom: "auto", transform: "translateY(calc(100% + 8px))", position: "absolute", marginTop: 0 } : undefined}
              >
                <button className={`h-8 px-2 rounded-md text-xs font-bold ${editor.fontSize === "normal" ? "bg-[#1d4ed8]" : "hover:bg-white/10"}`}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => ponerEditor({ ...editor, fontSize: "normal" })}>A−</button>
                <button className={`h-8 px-2 rounded-md text-sm font-bold ${editor.fontSize === "grande" ? "bg-[#1d4ed8]" : "hover:bg-white/10"}`}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => ponerEditor({ ...editor, fontSize: "grande" })}>A+</button>
                {COLORES_PIZARRA.map((c) => (
                  <button key={c} aria-label={`Color ${NOMBRE_COLOR[c]}`} onMouseDown={(e) => e.preventDefault()}
                    onClick={() => ponerEditor({ ...editor, color: c })}
                    className={`w-5 h-5 rounded-full border-2 ${editor.color === c ? "border-white ring-2 ring-white/60" : "border-white/25"}`}
                    style={{ background: c === "#0f172a" ? "#0b1220" : c }} />
                ))}
                {editor.id && (
                  <button className="w-8 h-8 rounded-md hover:bg-red-500/30 text-red-200 inline-flex items-center justify-center" aria-label="Borrar texto"
                    onMouseDown={(e) => e.preventDefault()} onClick={() => { pz.borrar(editor.id!); editorRef.current = null; ponerEditor(null); }}><Trash2 className="w-4 h-4" /></button>
                )}
                <button className="h-8 px-2 rounded-md bg-emerald-500/25 text-emerald-100 text-xs font-bold inline-flex items-center gap-1"
                  onMouseDown={(e) => e.preventDefault()} onClick={() => confirmarEditor()}><Check className="w-3.5 h-3.5" />Listo</button>
              </div>
              <textarea
                ref={areaTexto}
                value={editor.text}
                maxLength={MAX_TEXTO}
                rows={Math.max(1, editor.text.split("\n").length)}
                placeholder="Escribe aquí…"
                spellCheck={false}
                onChange={(e) => ponerEditor({ ...editor, text: e.target.value })}
                onBlur={() => confirmarEditor()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); confirmarEditor(); }
                  if (e.key === "Escape") { e.preventDefault(); editorRef.current = null; ponerEditor(null); }
                }}
                className="block bg-white/80 outline-none border-2 border-dashed border-[#1d4ed8]/60 rounded-md px-1 resize-none overflow-hidden placeholder:text-slate-300"
                style={{
                  color: editor.color, fontFamily: FUENTE,
                  fontSize: Math.max(16, px(editor.fontSize === "grande" ? 64 : 44)),
                  lineHeight: 1.25,
                  width: `${Math.min(Math.max(10, Math.max(...editor.text.split("\n").map((l) => l.length)) + 3), 60)}ch`,
                  maxWidth: "100%",
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** ¿Hay alguien compartiendo pantalla ahora mismo? */
export function usePantallaCompartida(): boolean {
  const tracks = useTracks([Track.Source.ScreenShare], { onlySubscribed: false });
  return tracks.some((t) => t.publication && !t.publication.isMuted);
}

/* ============================================== aviso para el estudiante == */

export function AvisoPizarraOculta({ onVer }: { onVer: () => void }) {
  return (
    <button onClick={onVer}
      className="absolute top-2 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 bg-[#1d4ed8] text-white text-xs font-bold px-4 py-2 rounded-full shadow-lg ring-2 ring-[#f97316] whitespace-nowrap"
      data-aviso-pizarra="">
      <Pencil className="w-3.5 h-3.5" />
      El profesor abrió la pizarra · Verla
    </button>
  );
}
