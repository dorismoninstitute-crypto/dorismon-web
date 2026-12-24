/**
 * Pizarra en vivo — estado y protocolo (lógica pura, sin React ni LiveKit).
 *
 * La pizarra viaja por el canal de datos de LiveKit con el tema "dorismon-pizarra"
 * (fiable), separado de las reacciones ("dorismon-reaccion") y del contenido
 * ("dorismon-contenido"), así que no interfiere con ellos.
 *
 * Coordenadas normalizadas 0..1 respecto a un lienzo base 1600×900: la misma hoja
 * se ve idéntica y sin deformarse en PC, tablet o celular.
 *
 * Quién manda: solo el moderador (metadata "teacher" que firma el servidor) abre o
 * cierra la pizarra para la sala, cambia de hoja, limpia y permite escribir a los
 * estudiantes. Los estudiantes solo escriben si el profesor lo permite.
 */

export const TEMA_PIZARRA = "dorismon-pizarra";
export const LIENZO_BASE = { ancho: 1600, alto: 900 } as const;
export const COLORES_PIZARRA = ["#0f172a", "#1d4ed8", "#f97316", "#16a34a"] as const;
export const MAX_PAGINAS = 20;
export const MAX_TEXTO = 600;
export const MAX_PUNTOS = 4000;
/** Margen bajo el límite práctico (~15 KB) de un paquete fiable de LiveKit. */
export const LIMITE_PAQUETE = 13000;

export type ModoTrazo = "pen" | "highlighter";
export type TamanoTexto = "normal" | "grande";

export type Trazo = {
  id: string;
  type: "stroke";
  mode: ModoTrazo;
  color: string;
  /** Grosor en píxeles del lienzo base (1600 de ancho). */
  width: number;
  /** [x0, y0, x1, y1, ...] normalizados 0..1 */
  points: number[];
  authorId: string;
};

export type TextoPizarra = {
  id: string;
  type: "text";
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: TamanoTexto;
  authorId: string;
};

export type BoardItem = Trazo | TextoPizarra;
export type Page = { id: string; items: BoardItem[] };

export type EstadoPizarra = {
  v: 1;
  pages: Page[];
  activePage: string;
  /** Abierta para toda la sala (lo decide el profesor). */
  open: boolean;
  allowStudents: boolean;
  /** Cambia en cada modificación; sirve para saber qué copia es más nueva. */
  rev: number;
};

export type MensajePizarra =
  | { t: "pizarra:open" }
  | { t: "pizarra:close" }
  | { t: "pizarra:item-add"; pageId: string; item: BoardItem }
  | { t: "pizarra:item-update"; pageId: string; item: BoardItem }
  | { t: "pizarra:item-delete"; pageId: string; itemId: string }
  | { t: "pizarra:undo"; pageId: string; itemId: string; prev: BoardItem | null; index: number }
  | { t: "pizarra:clear"; pageId: string }
  | { t: "pizarra:page-set"; pageId: string }
  | { t: "pizarra:page-add"; pageId: string }
  | { t: "pizarra:allow-students"; allow: boolean }
  | { t: "pizarra:sync-request" }
  | { t: "pizarra:sync-state"; estado: EstadoPizarra }
  | { t: "pizarra:sync-page"; rev: number; index: number; total: number; page: Page;
      activePage: string; open: boolean; allowStudents: boolean };

export const MENSAJES_SOLO_MODERADOR = new Set([
  "pizarra:open", "pizarra:close", "pizarra:allow-students", "pizarra:page-set",
  "pizarra:page-add", "pizarra:clear",
]);
export const MENSAJES_DE_ESCRITURA = new Set([
  "pizarra:item-add", "pizarra:item-update", "pizarra:item-delete", "pizarra:undo",
]);

export function estadoInicial(): EstadoPizarra {
  return {
    v: 1,
    pages: [{ id: "p1", items: [] }],
    activePage: "p1",
    open: false,
    allowStudents: false,
    rev: 0,
  };
}

export function nuevoId(prefijo = "i"): string {
  return `${prefijo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const clamp01 = (n: unknown): number | null => {
  const x = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(x)) return null;
  return Math.min(1, Math.max(0, x));
};
const redondear = (n: number, dec = 3) => Math.round(n * 10 ** dec) / 10 ** dec;
const colorValido = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);
const idValido = (s: unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= 64;

/** Valida y normaliza un ítem recibido (o null si viene mal formado). */
export function limpiarItem(raw: any): BoardItem | null {
  if (!raw || typeof raw !== "object" || !idValido(raw.id)) return null;
  const authorId = typeof raw.authorId === "string" ? raw.authorId.slice(0, 128) : "";
  if (raw.type === "stroke") {
    if (raw.mode !== "pen" && raw.mode !== "highlighter") return null;
    if (!colorValido(raw.color) || !Array.isArray(raw.points) || raw.points.length < 2) return null;
    const pts: number[] = [];
    const n = Math.min(raw.points.length - (raw.points.length % 2), MAX_PUNTOS * 2);
    for (let i = 0; i < n; i++) {
      const v = clamp01(raw.points[i]);
      if (v === null) return null;
      pts.push(redondear(v));
    }
    const w = Number(raw.width);
    return {
      id: raw.id, type: "stroke", mode: raw.mode, color: raw.color,
      width: Number.isFinite(w) ? Math.min(80, Math.max(1, w)) : (raw.mode === "highlighter" ? 28 : 4),
      points: pts, authorId,
    };
  }
  if (raw.type === "text") {
    const x = clamp01(raw.x), y = clamp01(raw.y);
    if (x === null || y === null || typeof raw.text !== "string" || !colorValido(raw.color)) return null;
    return {
      id: raw.id, type: "text", x: redondear(x), y: redondear(y),
      text: raw.text.slice(0, MAX_TEXTO), color: raw.color,
      fontSize: raw.fontSize === "grande" ? "grande" : "normal", authorId,
    };
  }
  return null;
}

function limpiarPagina(raw: any): Page | null {
  if (!raw || !idValido(raw.id) || !Array.isArray(raw.items)) return null;
  const items: BoardItem[] = [];
  for (const it of raw.items) {
    const limpio = limpiarItem(it);
    if (limpio) items.push(limpio);
  }
  return { id: raw.id, items };
}

export function limpiarEstado(raw: any): EstadoPizarra | null {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.pages)) return null;
  const pages: Page[] = [];
  for (const p of raw.pages.slice(0, MAX_PAGINAS)) {
    const lp = limpiarPagina(p);
    if (lp) pages.push(lp);
  }
  if (!pages.length) pages.push({ id: "p1", items: [] });
  const activePage = pages.some((p) => p.id === raw.activePage) ? raw.activePage : pages[0].id;
  const rev = Number(raw.rev);
  return {
    v: 1, pages, activePage,
    open: raw.open === true,
    allowStudents: raw.allowStudents === true,
    rev: Number.isFinite(rev) ? rev : 0,
  };
}

/** Decodifica un mensaje del canal de datos (null si no es de la pizarra o viene mal). */
export function decodificarMensaje(payload: Uint8Array | string): MensajePizarra | null {
  try {
    const txt = typeof payload === "string" ? payload : new TextDecoder().decode(payload);
    const m = JSON.parse(txt);
    if (!m || typeof m !== "object" || typeof m.t !== "string" || !m.t.startsWith("pizarra:")) return null;
    switch (m.t) {
      case "pizarra:open": case "pizarra:close": case "pizarra:sync-request":
        return { t: m.t };
      case "pizarra:allow-students":
        return { t: m.t, allow: m.allow === true };
      case "pizarra:page-set": case "pizarra:page-add": case "pizarra:clear":
        return idValido(m.pageId) ? { t: m.t, pageId: m.pageId } : null;
      case "pizarra:item-add": case "pizarra:item-update": {
        const item = limpiarItem(m.item);
        return idValido(m.pageId) && item ? { t: m.t, pageId: m.pageId, item } : null;
      }
      case "pizarra:item-delete":
        return idValido(m.pageId) && idValido(m.itemId) ? { t: m.t, pageId: m.pageId, itemId: m.itemId } : null;
      case "pizarra:undo": {
        if (!idValido(m.pageId) || !idValido(m.itemId)) return null;
        const prev = m.prev == null ? null : limpiarItem(m.prev);
        if (m.prev != null && !prev) return null;
        const index = Number.isInteger(m.index) ? Math.max(0, m.index) : 0;
        return { t: m.t, pageId: m.pageId, itemId: m.itemId, prev, index };
      }
      case "pizarra:sync-state": {
        const estado = limpiarEstado(m.estado);
        return estado ? { t: m.t, estado } : null;
      }
      case "pizarra:sync-page": {
        const page = limpiarPagina(m.page);
        if (!page || !Number.isInteger(m.index) || !Number.isInteger(m.total)) return null;
        return {
          t: m.t, rev: Number(m.rev) || 0, index: m.index, total: m.total, page,
          activePage: idValido(m.activePage) ? m.activePage : page.id,
          open: m.open === true, allowStudents: m.allowStudents === true,
        };
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function codificarMensaje(m: MensajePizarra): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(m));
}

/**
 * ¿Se acepta este mensaje de este remitente?
 *  · acciones de sala (abrir, hojas, limpiar, permiso): solo el profesor;
 *  · escribir: el profesor siempre; el estudiante solo si está permitido;
 *  · pedir sincronización: cualquiera;
 *  · estado completo: cualquiera que ya lo tenga (así, si el profesor recargó,
 *    un estudiante puede devolverle la pizarra). Se queda la copia con mayor rev.
 */
export function aceptarMensaje(
  m: MensajePizarra,
  remitenteEsModerador: boolean,
  estado: EstadoPizarra,
): boolean {
  if (MENSAJES_SOLO_MODERADOR.has(m.t)) return remitenteEsModerador;
  if (MENSAJES_DE_ESCRITURA.has(m.t)) return remitenteEsModerador || estado.allowStudents;
  return true;
}

const subir = (e: EstadoPizarra): EstadoPizarra => ({ ...e, rev: e.rev + 1 });

function mapPagina(e: EstadoPizarra, pageId: string, f: (p: Page) => Page): EstadoPizarra {
  let cambio = false;
  const pages = e.pages.map((p) => {
    if (p.id !== pageId) return p;
    const np = f(p);
    if (np !== p) cambio = true;
    return np;
  });
  return cambio ? subir({ ...e, pages }) : e;
}

/** Aplica un mensaje al estado. Devuelve el mismo objeto si no cambia nada. */
export function aplicarMensaje(e: EstadoPizarra, m: MensajePizarra): EstadoPizarra {
  switch (m.t) {
    case "pizarra:open":
      return e.open ? e : subir({ ...e, open: true });
    case "pizarra:close":
      return !e.open ? e : subir({ ...e, open: false });
    case "pizarra:allow-students":
      return e.allowStudents === m.allow ? e : subir({ ...e, allowStudents: m.allow });
    case "pizarra:page-set":
      return e.activePage === m.pageId || !e.pages.some((p) => p.id === m.pageId)
        ? e : subir({ ...e, activePage: m.pageId });
    case "pizarra:page-add": {
      if (e.pages.length >= MAX_PAGINAS) return e;
      if (e.pages.some((p) => p.id === m.pageId)) return subir({ ...e, activePage: m.pageId });
      return subir({ ...e, pages: [...e.pages, { id: m.pageId, items: [] }], activePage: m.pageId });
    }
    case "pizarra:clear":
      return mapPagina(e, m.pageId, (p) => (p.items.length ? { ...p, items: [] } : p));
    case "pizarra:item-add":
      return mapPagina(e, m.pageId, (p) =>
        p.items.some((i) => i.id === m.item.id) ? p : { ...p, items: [...p.items, m.item] });
    case "pizarra:item-update":
      return mapPagina(e, m.pageId, (p) =>
        p.items.some((i) => i.id === m.item.id)
          ? { ...p, items: p.items.map((i) => (i.id === m.item.id ? m.item : i)) }
          : { ...p, items: [...p.items, m.item] });
    case "pizarra:item-delete":
      return mapPagina(e, m.pageId, (p) =>
        p.items.some((i) => i.id === m.itemId)
          ? { ...p, items: p.items.filter((i) => i.id !== m.itemId) } : p);
    case "pizarra:undo":
      return mapPagina(e, m.pageId, (p) => {
        const items = p.items.filter((i) => i.id !== m.itemId);
        if (m.prev) items.splice(Math.min(m.index, items.length), 0, m.prev);
        return { ...p, items };
      });
    case "pizarra:sync-state":
      return m.estado.rev > e.rev ? { ...m.estado } : e;
    default:
      return e;
  }
}

/* ------------------------------------------------ sincronización por partes */

export type ParteSync = Extract<MensajePizarra, { t: "pizarra:sync-state" | "pizarra:sync-page" }>;

function bytes(m: unknown): number {
  return new TextEncoder().encode(JSON.stringify(m)).length;
}

/** Parte una hoja grande en trozos de ítems que quepan en un paquete. */
function partirPagina(page: Page, base: Omit<Extract<MensajePizarra, { t: "pizarra:sync-page" }>, "page" | "index" | "total">, limite: number): Page[] {
  const trozos: Page[] = [];
  let actual: BoardItem[] = [];
  const cabe = (items: BoardItem[]) =>
    bytes({ t: "pizarra:sync-page", ...base, index: 0, total: 1, page: { id: page.id, items } }) <= limite;
  for (const it of page.items) {
    if (actual.length && !cabe([...actual, it])) {
      trozos.push({ id: page.id, items: actual });
      actual = [it];
    } else {
      actual.push(it);
    }
  }
  trozos.push({ id: page.id, items: actual });
  return trozos;
}

/** Mensajes para responder a quien pide la pizarra: uno solo si cabe, si no, por hoja (y por trozos). */
export function mensajesSync(e: EstadoPizarra, limite = LIMITE_PAQUETE): ParteSync[] {
  const compacto = limpiarEstado(e)!;
  const uno: ParteSync = { t: "pizarra:sync-state", estado: compacto };
  if (bytes(uno) <= limite) return [uno];
  const partes: ParteSync[] = [];
  const base = { t: "pizarra:sync-page" as const, rev: compacto.rev, activePage: compacto.activePage, open: compacto.open, allowStudents: compacto.allowStudents };
  const trozosPorPagina = compacto.pages.map((p) => partirPagina(p, base, limite));
  const total = trozosPorPagina.reduce((a, t) => a + t.length, 0);
  let index = 0;
  for (const trozos of trozosPorPagina) {
    // Cada trozo de una misma hoja lleva la misma id; al unir se concatenan los ítems.
    trozos.forEach((page, k) => {
      partes.push({ t: "pizarra:sync-page", ...base, index: index++, total, page: k === 0 ? page : { ...page, id: page.id } });
    });
  }
  return partes;
}

export type AcumuladorSync = { rev: number; total: number; partes: Map<number, Extract<MensajePizarra, { t: "pizarra:sync-page" }>> };

/** Junta las partes de una sincronización por hojas. Devuelve el estado cuando están todas. */
export function acumularParte(acc: AcumuladorSync | null, m: Extract<MensajePizarra, { t: "pizarra:sync-page" }>): { acc: AcumuladorSync | null; estado: EstadoPizarra | null } {
  let a = acc;
  if (!a || a.rev !== m.rev || a.total !== m.total) a = { rev: m.rev, total: m.total, partes: new Map() };
  a.partes.set(m.index, m);
  if (a.partes.size < a.total) return { acc: a, estado: null };
  const pages: Page[] = [];
  for (let i = 0; i < a.total; i++) {
    const parte = a.partes.get(i);
    if (!parte) return { acc: a, estado: null };
    const ultima = pages[pages.length - 1];
    if (ultima && ultima.id === parte.page.id) {
      for (const it of parte.page.items) if (!ultima.items.some((x) => x.id === it.id)) ultima.items.push(it);
    } else {
      pages.push({ id: parte.page.id, items: [...parte.page.items] });
    }
  }
  if (!pages.length) pages.push({ id: "p1", items: [] });
  const estado: EstadoPizarra = {
    v: 1, pages,
    activePage: pages.some((p) => p.id === m.activePage) ? m.activePage : pages[0].id,
    open: m.open, allowStudents: m.allowStudents, rev: m.rev,
  };
  return { acc: null, estado };
}

/* ------------------------------------------------------------- geometría */

/** Distancia de un punto a un segmento (todo normalizado). */
function distSegmento(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/** Ancho aproximado de un texto en unidades normalizadas (x). */
export function medidaTexto(t: TextoPizarra): { w: number; h: number } {
  const px = t.fontSize === "grande" ? 64 : 44;
  const lineas = t.text.split("\n");
  const maxChars = Math.max(1, ...lineas.map((l) => l.length));
  return {
    w: (maxChars * px * 0.55) / LIENZO_BASE.ancho,
    h: (lineas.length * px * 1.25) / LIENZO_BASE.alto,
  };
}

/** ¿El borrador, en (x, y) con radio r (normalizado en x), toca este ítem? */
export function tocaItem(item: BoardItem, x: number, y: number, r = 0.012): boolean {
  const aspecto = LIENZO_BASE.ancho / LIENZO_BASE.alto;
  // Distancia en "unidades x": la y se escala para que el radio sea circular en pantalla.
  const d = (ax: number, ay: number, bx: number, by: number) =>
    distSegmento(ax, ay / aspecto, bx, by / aspecto, x, y / aspecto) === 0 ? 0
      : distSegmento(x, y / aspecto, ax, ay / aspecto, bx, by / aspecto);
  if (item.type === "stroke") {
    const p = item.points;
    const radio = r + item.width / LIENZO_BASE.ancho / 2;
    if (p.length === 2) return d(p[0], p[1], p[0], p[1]) <= radio;
    for (let i = 0; i + 3 < p.length; i += 2) {
      if (d(p[i], p[i + 1], p[i + 2], p[i + 3]) <= radio) return true;
    }
    return false;
  }
  const { w, h } = medidaTexto(item);
  return x >= item.x - r && x <= item.x + w + r && y >= item.y - r && y <= item.y + h + r;
}

/** Reduce puntos casi repetidos (ahorra datos sin cambiar el trazo visible). */
export function simplificarPuntos(points: number[], minimo = 0.0025): number[] {
  if (points.length <= 4) return points.map((v) => redondear(v));
  const out = [redondear(points[0]), redondear(points[1])];
  for (let i = 2; i + 1 < points.length; i += 2) {
    const dx = points[i] - out[out.length - 2], dy = points[i + 1] - out[out.length - 1];
    const ultimo = i + 3 >= points.length;
    if (ultimo || Math.hypot(dx, dy) >= minimo) out.push(redondear(points[i]), redondear(points[i + 1]));
  }
  return out;
}
