/**
 * Fluidez de Video Dorismon — lógica pura (sin React) para que la interfaz y las
 * pruebas usen exactamente la misma regla.
 *
 *  1. Opciones de sala más livianas para conexiones de RD (cámara 540p, pantalla
 *     720p a 15 fps, audio optimizado para voz).
 *  2. Modo "Solo audio": cuándo sugerirlo según la calidad de conexión.
 *  3. Reconexión automática: qué desconexiones se reintentan solas y con qué espera.
 *  4. Ventana flotante al compartir pantalla: qué puede hacer cada navegador.
 */
import {
  AudioPresets, ScreenSharePresets, VideoPresets, type RoomOptions,
} from "livekit-client";

/* ------------------------------------------------------------ 1. opciones de sala */

/** Cámara: 540p (~800 kbps como máximo) en vez de 720p (~1.7 Mbps). */
export const CAPTURA_CAMARA = VideoPresets.h540;
/** Pantalla compartida: 720p a 15 fps (~1.5 Mbps) en vez de 1080p (~2.5 Mbps). */
export const CAPTURA_PANTALLA = ScreenSharePresets.h720fps15;

/**
 * Constante fuera de los componentes: LiveKitRoom recrea la sala si cambian.
 *  - adaptiveStream / dynacast: se conservan (GATE 6A).
 *  - simulcast: se conserva (capas bajas 180p y 360p por defecto + la completa).
 *  - audioPreset speech (24 kbps): la voz se entiende igual y aguanta mejor una red inestable.
 */
export const OPCIONES_SALA: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  videoCaptureDefaults: {
    resolution: CAPTURA_CAMARA.resolution,
  },
  publishDefaults: {
    simulcast: true,
    videoEncoding: CAPTURA_CAMARA.encoding,
    videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
    screenShareEncoding: CAPTURA_PANTALLA.encoding,
    audioPreset: AudioPresets.speech,
    dtx: true,
    red: true,
  },
};

/** Opciones de captura al compartir pantalla (720p y prioridad al detalle / texto). */
export const OPCIONES_CAPTURA_PANTALLA = {
  resolution: CAPTURA_PANTALLA.resolution,
  contentHint: "detail" as const,
};

/* ------------------------------------------------------------ 2. solo audio */

/** Segundos seguidos con calidad "mala" o "perdida" antes de sugerir "Solo audio". */
export const SEGUNDOS_SUGERIR_SOLO_AUDIO = 6;

export function calidadDebil(calidad: string | undefined | null): boolean {
  return calidad === "poor" || calidad === "lost";
}

/** ¿Mostrar la sugerencia discreta de "Solo audio"? */
export function sugerirSoloAudio(p: {
  calidad: string | undefined | null;
  segundosDebil: number;
  soloAudioActivo: boolean;
  descartada: boolean;
}): boolean {
  if (p.soloAudioActivo || p.descartada) return false;
  return calidadDebil(p.calidad) && p.segundosDebil >= SEGUNDOS_SUGERIR_SOLO_AUDIO;
}

/* ------------------------------------------------------------ 3. reconexión automática */

/** Tipos de pantalla final (GATE 6B) que son un corte recuperable, no una decisión. */
export const TIPOS_CORTE_RECUPERABLE = ["red", "cerrada", "servidor"] as const;

export const MAX_REINTENTOS_AUTO = 4;
/** Espera antes de cada intento automático (ms). Respeta el límite de /join. */
export const ESPERAS_REINTENTO_MS = [800, 3000, 8000, 15000];

export function esperaReintento(intento: number): number {
  const i = Math.max(0, Math.min(intento, ESPERAS_REINTENTO_MS.length - 1));
  return ESPERAS_REINTENTO_MS[i];
}

/**
 * ¿Se vuelve a entrar solo?
 *  - Solo cortes recuperables (red, cierre inesperado, reinicio del servicio).
 *  - Nunca si la persona pulsó salir, si la sacaron, si la clase terminó,
 *    si entró desde otro dispositivo o si el servidor rechazó la entrada.
 *  - Nunca más de MAX_REINTENTOS_AUTO veces seguidas (después queda el botón manual).
 */
export function debeReconectarSolo(p: {
  tipoTerminal: string | null | undefined;
  salidaPedida: boolean;
  intentos: number;
  /** La persona ya había entrado a la sala (pasó la pantalla previa). */
  yaEstabaEnClase?: boolean;
}): boolean {
  if (!p.tipoTerminal || p.salidaPedida) return false;
  // Tras volver a entrar solo, si LiveKit no logra conectar, es "fallo-inicial":
  // se sigue intentando solo si ya estaba en clase antes del corte.
  const falloTrasCorte = p.tipoTerminal === "fallo-inicial" && !!p.yaEstabaEnClase;
  if (!falloTrasCorte && !(TIPOS_CORTE_RECUPERABLE as readonly string[]).includes(p.tipoTerminal)) return false;
  return p.intentos < MAX_REINTENTOS_AUTO;
}

/* ------------------------------------------------------------ 4. ventana flotante */

export type SoporteVentanaFlotante = "documento" | "video" | "ninguno";

/** Qué ventana flotante permite este navegador. */
export function soporteVentanaFlotante(w: any, d: any): SoporteVentanaFlotante {
  try {
    if (w && "documentPictureInPicture" in w && w.documentPictureInPicture
      && typeof w.documentPictureInPicture.requestWindow === "function") {
      return "documento";
    }
    if (d && d.pictureInPictureEnabled) return "video";
  } catch { /* navegador raro: sin ventana flotante */ }
  return "ninguno";
}

/** Tamaño de la ventana flotante estilo Zoom. */
export const TAMANO_VENTANA_FLOTANTE = { width: 360, height: 320 };

/** Texto del aviso de manos levantadas dentro de la ventana flotante. */
export function textoManos(nombres: string[]): string {
  const n = nombres.filter(Boolean);
  if (n.length === 0) return "";
  if (n.length === 1) return `✋ ${n[0]} levantó la mano`;
  if (n.length === 2) return `✋ ${n[0]} y ${n[1]} levantaron la mano`;
  return `✋ ${n[0]} y ${n.length - 1} más levantaron la mano`;
}
