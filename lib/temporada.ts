/**
 * Temas de temporada de Dorismon (automático por fecha + configurable en Admin).
 *
 * Funciones puras: no tocan el DOM, así se prueban con node:test.
 * La fecha se calcula siempre en America/Santo_Domingo, sin importar la zona
 * horaria del dispositivo.
 */

export type Temporada = "normal" | "navidad" | "anio_nuevo" | "primavera" | "verano" | "otono";
export type ModoTema = "auto" | "manual" | "off";
export type Intensidad = "sutil" | "festivo";

export interface ConfigTema {
  mode: ModoTema;
  manual_season: Temporada;
  intensity: Intensidad;
  show_greeting: boolean;
}

export const CONFIG_TEMA_DEFAULT: ConfigTema = {
  mode: "auto",
  manual_season: "navidad",
  intensity: "sutil",
  show_greeting: true,
};

export const TEMPORADAS: Temporada[] = ["normal", "navidad", "anio_nuevo", "primavera", "verano", "otono"];
export const MODOS: ModoTema[] = ["auto", "manual", "off"];
export const INTENSIDADES: Intensidad[] = ["sutil", "festivo"];

export interface MetaTemporada {
  id: Temporada;
  etiqueta: string;      // nombre en español
  rango: string;         // fechas en modo automático (texto para Admin)
  emoji: string;
  pildora: string;       // texto de la insignia del hero
  saludo: string;        // saludo sutil en el inicio
  paleta: string[];      // colores de las partículas
  acento: string;        // color de la barra superior del saludo
  fondoPildora: string;
  textoPildora: string;
}

export const META_TEMPORADA: Record<Temporada, MetaTemporada> = {
  normal: {
    id: "normal", etiqueta: "Normal", rango: "7 ene – 19 mar", emoji: "✨",
    pildora: "", saludo: "", paleta: [], acento: "#3D6FF5",
    fondoPildora: "#EEF3FF", textoPildora: "#1B3A8C",
  },
  navidad: {
    id: "navidad", etiqueta: "Navidad", rango: "1 dic – 28 dic", emoji: "🎄",
    pildora: "Feliz Navidad", saludo: "¡Feliz Navidad! Que esta temporada te traiga muchas ganas de aprender.",
    paleta: ["#FFFFFF", "#E8F1FF", "#FFD27A", "#F6C453", "#FF6B4A"],
    acento: "#E5484D", fondoPildora: "#FDECEC", textoPildora: "#B42318",
  },
  anio_nuevo: {
    id: "anio_nuevo", etiqueta: "Año Nuevo / Reyes", rango: "29 dic – 6 ene", emoji: "🎆",
    pildora: "Feliz Año Nuevo", saludo: "¡Feliz Año Nuevo! Un nuevo año, nuevas metas en inglés.",
    paleta: ["#FFD700", "#F6C453", "#FFF1B8", "#3D6FF5", "#FF6B4A", "#FFFFFF"],
    acento: "#F6C453", fondoPildora: "#FFF6DC", textoPildora: "#8A5A00",
  },
  primavera: {
    id: "primavera", etiqueta: "Primavera", rango: "20 mar – 20 jun", emoji: "🌸",
    pildora: "Primavera", saludo: "La primavera es perfecta para florecer en inglés.",
    paleta: ["#FFC0D3", "#FFD6E3", "#F9A8C4", "#FFFFFF", "#FFD27A"],
    acento: "#F472B6", fondoPildora: "#FDECF3", textoPildora: "#B83280",
  },
  verano: {
    id: "verano", etiqueta: "Verano", rango: "21 jun – 21 sep", emoji: "☀️",
    pildora: "Verano", saludo: "¡Buen verano! Aprovecha para practicar un poquito cada día.",
    paleta: ["#FFD27A", "#FFC93C", "#FFF1B8", "#FF9F6B"],
    acento: "#F59E0B", fondoPildora: "#FFF4D6", textoPildora: "#9A6200",
  },
  otono: {
    id: "otono", etiqueta: "Otoño", rango: "22 sep – 30 nov", emoji: "🍂",
    pildora: "Otoño", saludo: "Llegó el otoño: buen momento para avanzar en tu inglés.",
    paleta: ["#D97706", "#C2410C", "#E0A526", "#B45309", "#F2B24C"],
    acento: "#D97706", fondoPildora: "#FEF0DC", textoPildora: "#9A4A06",
  },
};

/** Mes y día (1-12 / 1-31) en America/Santo_Domingo para un instante dado. */
export function fechaRD(fecha: Date = new Date()): { mes: number; dia: number } {
  try {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Santo_Domingo", month: "numeric", day: "numeric",
    }).formatToParts(fecha);
    const mes = Number(partes.find(p => p.type === "month")?.value);
    const dia = Number(partes.find(p => p.type === "day")?.value);
    if (mes >= 1 && dia >= 1) return { mes, dia };
  } catch { /* Intl sin zonas horarias: usamos el desfase fijo */ }
  // República Dominicana no cambia la hora: siempre UTC-4.
  const rd = new Date(fecha.getTime() - 4 * 3600 * 1000);
  return { mes: rd.getUTCMonth() + 1, dia: rd.getUTCDate() };
}

/** Temporada automática según mes/día (calendario de RD). */
export function temporadaPorFecha(mes: number, dia: number): Temporada {
  const md = mes * 100 + dia;
  if (md >= 1201 && md <= 1228) return "navidad";
  if (md >= 1229 || md <= 106) return "anio_nuevo";
  if (md <= 319) return "normal";
  if (md <= 620) return "primavera";
  if (md <= 921) return "verano";
  return "otono"; // 22 sep – 30 nov
}

export function temporadaAutomatica(fecha: Date = new Date()): Temporada {
  const { mes, dia } = fechaRD(fecha);
  return temporadaPorFecha(mes, dia);
}

/** Normaliza lo que devuelve la API; cualquier valor raro cae al valor por defecto. */
export function normalizarConfig(raw: any): ConfigTema {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    mode: MODOS.includes(r.mode) ? r.mode : CONFIG_TEMA_DEFAULT.mode,
    manual_season: TEMPORADAS.includes(r.manual_season) ? r.manual_season : CONFIG_TEMA_DEFAULT.manual_season,
    intensity: INTENSIDADES.includes(r.intensity) ? r.intensity : CONFIG_TEMA_DEFAULT.intensity,
    show_greeting: typeof r.show_greeting === "boolean" ? r.show_greeting : CONFIG_TEMA_DEFAULT.show_greeting,
  };
}

/** Temporada que se muestra hoy según la configuración del admin. */
export function resolverTemporada(config: Partial<ConfigTema> | null | undefined, fecha: Date = new Date()): Temporada {
  const c = normalizarConfig(config);
  if (c.mode === "off") return "normal";
  if (c.mode === "manual") return c.manual_season;
  return temporadaAutomatica(fecha);
}

/** ¿Hay decoración visible? (Normal y Apagado no decoran nada.) */
export function hayDecoracion(t: Temporada): boolean {
  return t !== "normal";
}
