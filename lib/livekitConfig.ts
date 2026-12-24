/**
 * Video 720p HD adaptativo — configuración de la sala de LiveKit (lógica pura, sin React).
 *
 * Antes la cámara se capturaba a 540p (~800 kbps) para evitar congelamientos.
 * Ahora se vuelve a 720p HD (1280×720 a 30 fps, ~1.7 Mbps) con simulcast de
 * varias capas, para que:
 *  - quien tiene buena conexión vea la imagen nítida en 720p;
 *  - quien tiene Wi-Fi flojo o datos móviles reciba solo 540p, 360p o 180p
 *    (adaptiveStream elige la capa según el tamaño en pantalla y el ancho de
 *    banda disponible), sin trabarse;
 *  - nadie gaste subida enviando capas que nadie está recibiendo (dynacast).
 *
 * Se conserva lo que ya funcionaba: pantalla compartida a 720p 15 fps,
 * audio optimizado para voz con dtx/red y el códec VP8 (compatible con
 * Safari de iPhone, Chrome de Android y escritorio).
 */
import {
  AudioPresets, ScreenSharePresets, VideoPresets, type RoomOptions,
} from "livekit-client";

/** Cámara: 720p HD (1280×720, 30 fps, ~1.7 Mbps como máximo). */
export const CAPTURA_CAMARA_HD = VideoPresets.h720;

/** Capas simulcast inferiores a la completa (720p): 540p, 360p y 180p. */
export const CAPAS_SIMULCAST_HD = [VideoPresets.h180, VideoPresets.h360, VideoPresets.h540];

/** Pantalla compartida: 720p a 15 fps (~1.5 Mbps), igual que antes. */
export const CAPTURA_PANTALLA = ScreenSharePresets.h720fps15;

/** Códec de video: VP8, el de mayor compatibilidad. */
export const CODEC_VIDEO = "vp8" as const;

/**
 * Constante fuera de los componentes: LiveKitRoom recrea la sala si cambia.
 */
export const OPCIONES_SALA_HD: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  videoCaptureDefaults: {
    resolution: CAPTURA_CAMARA_HD.resolution,
  },
  audioCaptureDefaults: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
  publishDefaults: {
    simulcast: true,
    videoCodec: CODEC_VIDEO,
    videoEncoding: CAPTURA_CAMARA_HD.encoding,
    videoSimulcastLayers: CAPAS_SIMULCAST_HD,
    screenShareEncoding: CAPTURA_PANTALLA.encoding,
    audioPreset: AudioPresets.speech,
    dtx: true,
    red: true,
  },
};

/** Alturas (px) de todas las capas que se publican, de menor a mayor. */
export function alturasCapasPublicadas(opciones: RoomOptions = OPCIONES_SALA_HD): number[] {
  const bajas = (opciones.publishDefaults?.videoSimulcastLayers ?? []).map((p) => p.height);
  const completa = opciones.videoCaptureDefaults?.resolution?.height;
  return [...bajas, ...(completa ? [completa] : [])].sort((a, b) => a - b);
}
