"use client";
import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from "react";
import {
  useConnectionQualityIndicator, useConnectionState, useLocalParticipant, useRoomContext,
} from "@livekit/components-react";
import {
  ConnectionState, RoomEvent, Track, type RemoteParticipant, type RemoteTrackPublication,
} from "livekit-client";
import { Headphones, Video, X } from "lucide-react";
import { calidadDebil, sugerirSoloAudio } from "@/lib/videoFluidez";

/**
 * Modo "Solo audio" para conexiones débiles.
 *  - Apaga la cámara propia y pausa la recepción de video remoto (cámara y pantalla).
 *  - NO sale de la clase y NO corta el audio.
 *  - Al desactivarlo vuelve a recibir video y, si la cámara estaba encendida antes, la vuelve a encender.
 *  - Si la conexión está "mala" o "perdida" unos segundos, sugiere activarlo (discreto, se puede cerrar).
 */

type CtxSoloAudio = {
  activo: boolean;
  alternar: () => void;
  sugerencia: boolean;
  descartarSugerencia: () => void;
};

const Ctx = createContext<CtxSoloAudio>({
  activo: false, alternar: () => {}, sugerencia: false, descartarSugerencia: () => {},
});

export const useSoloAudio = () => useContext(Ctx);

function publicacionesVideoRemotas(room: ReturnType<typeof useRoomContext>): RemoteTrackPublication[] {
  const out: RemoteTrackPublication[] = [];
  for (const p of Array.from(room.remoteParticipants.values()) as RemoteParticipant[]) {
    for (const pub of Array.from(p.trackPublications.values())) {
      if (pub.kind === Track.Kind.Video) out.push(pub as RemoteTrackPublication);
    }
  }
  return out;
}

export function SoloAudioProvider({ children }: { children: React.ReactNode }) {
  const room = useRoomContext();
  const { localParticipant, isCameraEnabled } = useLocalParticipant();
  const estado = useConnectionState();
  const { quality } = useConnectionQualityIndicator({ participant: room.localParticipant });
  const [activo, setActivo] = useState(false);
  const activoRef = useRef(false);
  activoRef.current = activo;
  const camaraAntes = useRef(false);
  const [descartada, setDescartada] = useState(false);
  const [segundosDebil, setSegundosDebil] = useState(0);

  // Contar segundos seguidos con conexión débil
  const debil = estado === ConnectionState.Connected && calidadDebil(quality as unknown as string);
  useEffect(() => {
    if (!debil) { setSegundosDebil(0); return; }
    const t = setInterval(() => setSegundosDebil((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [debil]);
  // Si la conexión mejora, la sugerencia cerrada puede volver a aparecer la próxima vez
  useEffect(() => { if (!debil) setDescartada(false); }, [debil]);

  // Mientras está activo: pausar video remoto, también el de quien entra después
  useEffect(() => {
    if (!activo) return;
    const pausar = () => {
      for (const pub of publicacionesVideoRemotas(room)) {
        try { if (pub.isEnabled) pub.setEnabled(false); } catch { /* sin permiso */ }
      }
    };
    pausar();
    room.on(RoomEvent.TrackPublished, pausar).on(RoomEvent.ParticipantConnected, pausar);
    return () => {
      room.off(RoomEvent.TrackPublished, pausar).off(RoomEvent.ParticipantConnected, pausar);
      for (const pub of publicacionesVideoRemotas(room)) {
        try { if (!pub.isEnabled) pub.setEnabled(true); } catch { /* sin permiso */ }
      }
    };
  }, [activo, room]);

  const camaraRef = useRef(isCameraEnabled);
  camaraRef.current = isCameraEnabled;

  const alternar = useCallback(() => {
    if (!activoRef.current) {
      camaraAntes.current = camaraRef.current;
      if (camaraRef.current) localParticipant.setCameraEnabled(false).catch(() => { /* ya apagada */ });
      setActivo(true);
    } else {
      setActivo(false);
      if (camaraAntes.current) localParticipant.setCameraEnabled(true).catch(() => { /* bloqueada por el profesor */ });
      camaraAntes.current = false;
    }
  }, [localParticipant]);

  const sugerencia = sugerirSoloAudio({
    calidad: debil ? (quality as unknown as string) : null,
    segundosDebil,
    soloAudioActivo: activo,
    descartada,
  });

  const valor = useMemo(() => ({ activo, alternar, sugerencia, descartarSugerencia: () => setDescartada(true) }),
    [activo, alternar, sugerencia]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function BotonSoloAudio({ compacto = false }: { compacto?: boolean }) {
  const { activo, alternar } = useSoloAudio();
  return (
    <button
      onClick={alternar}
      aria-pressed={activo}
      title={activo ? "Volver a ver el video" : "Solo audio: apaga tu cámara y deja de recibir video, sin cortar el sonido"}
      data-solo-audio={activo ? "activo" : "inactivo"}
      className={`inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 min-h-[40px] rounded-xl transition ${
        activo ? "bg-amber-400 text-amber-950 hover:bg-amber-300" : "bg-white/10 hover:bg-white/20 text-white"
      }`}
    >
      {activo ? <Video className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
      <span className={compacto ? "hidden" : "hidden sm:inline"}>{activo ? "Volver al video" : "Solo audio"}</span>
    </button>
  );
}

export function SugerenciaSoloAudio({ compacto = false }: { compacto?: boolean }) {
  const { sugerencia, alternar, descartarSugerencia } = useSoloAudio();
  if (!sugerencia) return null;
  return (
    <div
      className={`flex items-center gap-2 flex-shrink-0 bg-amber-500/15 text-amber-50 border-b border-amber-300/20 ${
        compacto ? "px-2 py-1.5 text-[11px]" : "px-4 py-2 text-xs sm:text-sm"
      }`}
      role="status"
      data-sugerencia-solo-audio=""
    >
      <Headphones className="w-4 h-4 flex-shrink-0 text-amber-300" />
      <p className="flex-1">Tu conexión está débil. Puedes seguir solo con audio para que no se trabe.</p>
      <button
        onClick={alternar}
        className="bg-amber-400 hover:bg-amber-300 text-amber-950 font-bold px-3 py-1.5 rounded-lg whitespace-nowrap"
      >
        Activar solo audio
      </button>
      <button onClick={descartarSugerencia} aria-label="Cerrar sugerencia" className="text-amber-200/70 hover:text-white p-1">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/** Aviso fijo mientras el modo está activo. */
export function AvisoSoloAudio({ compacto = false }: { compacto?: boolean }) {
  const { activo, alternar } = useSoloAudio();
  if (!activo) return null;
  return (
    <div
      className={`flex items-center justify-center gap-2 flex-shrink-0 bg-amber-400/20 text-amber-50 font-semibold ${
        compacto ? "px-2 py-1 text-[11px]" : "px-4 py-1.5 text-xs"
      }`}
      role="status"
      data-aviso-solo-audio=""
    >
      <Headphones className="w-3.5 h-3.5" />
      Modo solo audio: el video está en pausa, el sonido sigue.
      <button onClick={alternar} className="underline hover:text-white">Volver al video</button>
    </div>
  );
}
