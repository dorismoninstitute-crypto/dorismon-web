"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocalParticipant, useRoomContext, useTracks } from "@livekit/components-react";
import { ConnectionState, ParticipantEvent, RoomEvent, Track, type RemoteTrackPublication } from "livekit-client";
import {
  Mic, MicOff, MonitorX, PictureInPicture2, ExternalLink, Hand, User,
} from "lucide-react";
import {
  OPCIONES_CAPTURA_PANTALLA, TAMANO_VENTANA_FLOTANTE, soporteVentanaFlotante, textoManos,
  type SoporteVentanaFlotante,
} from "@/lib/videoFluidez";
import FotoVideo from "@/components/FotoVideo";
import { avatarDeParticipante } from "@/lib/videoAvatar";

/**
 * Ventana flotante estilo Zoom al compartir pantalla (computadora, Chrome / Edge).
 *
 *  - Al empezar a compartir pantalla se intenta abrir una ventana
 *    Document Picture-in-Picture (siempre encima de otras apps y movible).
 *    Si el navegador pide un clic directo, queda el botón "Ventana flotante".
 *  - Dentro: "🟢 Compartiendo pantalla" (rojo si se detuvo) + "Dejar de compartir",
 *    el video del estudiante (o cuadrícula si hay varios), aviso de mano levantada,
 *    micrófono y "Volver a la clase".
 *  - Sin Document PiP: alternativa de PiP de video con el video del estudiante.
 *  - Sin soporte (la mayoría de celulares): no se muestra nada.
 *  - Al dejar de compartir o cerrar la ventana se limpia todo.
 */

/* --------------------------------------------------- captura de pantalla liviana */

/**
 * LiveKit 2.21 no tiene opción de sala para la resolución de captura de pantalla
 * (por defecto 1080p). Se envuelve setScreenShareEnabled UNA vez por participante
 * para pedir 720p y prioridad al detalle, sin cambiar el comportamiento de los botones.
 */
export function useCapturaPantallaLiviana() {
  const room = useRoomContext();
  useEffect(() => {
    const lp: any = room.localParticipant;
    if (!lp || lp.__dsCapturaPantalla) return;
    const original = lp.setScreenShareEnabled.bind(lp);
    lp.__dsCapturaPantalla = original;
    lp.setScreenShareEnabled = (enabled: boolean, options?: any, publishOptions?: any) =>
      original(enabled, enabled ? { ...OPCIONES_CAPTURA_PANTALLA, ...(options || {}) } : options, publishOptions);
    return () => {
      if (lp.__dsCapturaPantalla) {
        lp.setScreenShareEnabled = lp.__dsCapturaPantalla;
        delete lp.__dsCapturaPantalla;
      }
    };
  }, [room]);
}

/* --------------------------------------------------------- estilos en la ventana */

function copiarEstilos(destino: Document) {
  for (const hoja of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(hoja.cssRules).map((r) => r.cssText).join("\n");
      const estilo = destino.createElement("style");
      estilo.textContent = css;
      destino.head.appendChild(estilo);
    } catch {
      // Hoja de otro origen: se enlaza tal cual
      const href = (hoja as CSSStyleSheet).href;
      if (href) {
        const link = destino.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        destino.head.appendChild(link);
      }
    }
  }
  destino.title = "Dorismon · Compartiendo pantalla";
  destino.body.style.margin = "0";
  destino.body.style.background = "#0F1729";
  destino.body.style.overflow = "hidden";
}

/* ------------------------------------------------------------- video remoto */

function VideoRemoto({ trackRef, nombre, participante }: { trackRef: any; nombre: string; participante?: any }) {
  // Fotos de perfil: con la cámara apagada se ve la foto (o las iniciales).
  const [, setVersionFoto] = useState(0);
  useEffect(() => {
    const p = participante;
    if (!p?.on) return;
    const cambio = () => setVersionFoto((v) => v + 1);
    p.on(ParticipantEvent.AttributesChanged, cambio);
    p.on(ParticipantEvent.ParticipantMetadataChanged, cambio);
    return () => {
      p.off(ParticipantEvent.AttributesChanged, cambio);
      p.off(ParticipantEvent.ParticipantMetadataChanged, cambio);
    };
  }, [participante]);
  const ref = useRef<HTMLVideoElement>(null);
  const pub: RemoteTrackPublication | undefined = trackRef?.publication;
  const track = pub?.track;
  const hayVideo = !!track && !pub?.isMuted;

  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    track.attach(el);
    return () => { try { track.detach(el); } catch { /* ya soltado */ } };
  }, [track]);

  return (
    <div className="relative flex-1 min-w-0 min-h-0 rounded-xl overflow-hidden bg-black flex items-center justify-center">
      <video
        ref={ref}
        autoPlay
        muted
        playsInline
        className={`w-full h-full object-cover ${hayVideo ? "" : "hidden"}`}
      />
      {!hayVideo && (
        <div className="flex flex-col items-center gap-1 text-white/50" data-pip-camara-apagada="">
          <FotoVideo url={avatarDeParticipante(participante)} nombre={nombre} className="ds-foto-video-pip" />
        </div>
      )}
      <span className="absolute left-1.5 bottom-1.5 max-w-[90%] truncate bg-black/60 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md">
        {nombre}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------- contenido PiP */

function ContenidoVentana({
  compartiendo, manos, onDejarDeCompartir,
}: {
  compartiendo: boolean;
  manos: Record<string, number>;
  onDejarDeCompartir: () => void;
}) {
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const camaras = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false });
  const remotos = camaras.filter((t: any) => !t.participant?.isLocal);
  const visibles = remotos.slice(0, 4);

  const nombresManos = Object.keys(manos)
    .filter((id) => id !== localParticipant.identity)
    .map((id) => {
      const p = room.remoteParticipants.get(id);
      return p ? (p.name || "Un estudiante") : "";
    })
    .filter(Boolean);
  const avisoManos = textoManos(nombresManos);

  const [micOcupado, setMicOcupado] = useState(false);
  const alternarMic = async () => {
    if (micOcupado) return;
    setMicOcupado(true);
    try { await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled); } catch { /* permiso / bloqueo */ }
    setMicOcupado(false);
  };

  const volver = () => { try { window.focus(); } catch { /* el sistema decide */ } };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0F1729] text-white" data-ventana-flotante-compartir="">
      {/* Indicador superior + dejar de compartir */}
      <div className="flex items-center gap-2 px-2.5 py-2 bg-[#0B1220] border-b border-white/10">
        <span
          className={`inline-flex items-center gap-1.5 text-[12px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
            compartiendo ? "bg-emerald-500 text-emerald-950" : "bg-red-500 text-white"
          }`}
          role="status"
          data-estado-compartir={compartiendo ? "activo" : "detenido"}
        >
          <span className={`w-2 h-2 rounded-full ${compartiendo ? "bg-emerald-950 animate-pulse" : "bg-white"}`} />
          {compartiendo ? "Compartiendo pantalla" : "Dejaste de compartir"}
        </span>
        <span className="flex-1" />
        {compartiendo && (
          <button
            onClick={onDejarDeCompartir}
            className="inline-flex items-center gap-1.5 bg-red-500/25 hover:bg-red-500/40 text-red-100 text-[12px] font-bold px-2.5 py-1.5 rounded-lg"
            data-pip-dejar-compartir=""
          >
            <MonitorX className="w-3.5 h-3.5" />
            Dejar de compartir
          </button>
        )}
      </div>

      {/* Mano levantada */}
      {avisoManos && (
        <div
          className="flex items-center justify-center gap-1.5 bg-amber-400 text-amber-950 text-[12px] font-bold px-2 py-1.5 animate-pulse"
          role="alert"
          data-pip-manos=""
        >
          <Hand className="w-3.5 h-3.5" />
          {avisoManos.replace("✋ ", "")}
        </div>
      )}

      {/* Video del estudiante */}
      <div className={`flex-1 min-h-0 p-2 grid gap-2 ${
        visibles.length <= 1 ? "grid-cols-1" : "grid-cols-2"
      }`}>
        {visibles.length === 0 ? (
          <div className="flex items-center justify-center text-white/50 text-xs text-center px-3">
            Esperando a que entre el estudiante…
          </div>
        ) : visibles.map((t: any) => (
          <VideoRemoto key={t.participant.identity} trackRef={t} nombre={t.participant.name || "Estudiante"} participante={t.participant} />
        ))}
      </div>

      {/* Controles rápidos */}
      <div className="flex items-center gap-2 px-2.5 py-2 bg-[#0B1220] border-t border-white/10">
        <button
          onClick={alternarMic}
          disabled={micOcupado}
          aria-pressed={!isMicrophoneEnabled}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 text-[12px] font-bold px-2 py-2 rounded-lg disabled:opacity-60 ${
            isMicrophoneEnabled ? "bg-white/10 hover:bg-white/20 text-white" : "bg-red-500/30 hover:bg-red-500/40 text-red-100"
          }`}
          data-pip-microfono={isMicrophoneEnabled ? "activo" : "silenciado"}
        >
          {isMicrophoneEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          {isMicrophoneEnabled ? "Silenciar" : "Activar micrófono"}
        </button>
        <button
          onClick={volver}
          className="flex-1 inline-flex items-center justify-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white text-[12px] font-bold px-2 py-2 rounded-lg"
          data-pip-volver=""
        >
          <ExternalLink className="w-4 h-4" />
          Volver a la clase
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- controlador */

export default function VentanaFlotanteCompartir({ manos }: { manos: Record<string, number> }) {
  useCapturaPantallaLiviana();
  const { localParticipant, isScreenShareEnabled } = useLocalParticipant();
  const [soporte, setSoporte] = useState<SoporteVentanaFlotante>("ninguno");
  const [pipWin, setPipWin] = useState<Window | null>(null);
  // Tras dejar de compartir se mantiene unos segundos el aviso rojo, como en Zoom.
  const [mostrarTrasDetener, setMostrarTrasDetener] = useState(false);
  const compartioAntes = useRef(false);
  const abriendo = useRef(false);

  useEffect(() => {
    setSoporte(soporteVentanaFlotante(window, document));
  }, []);

  const cerrar = useCallback(() => {
    setPipWin((w) => {
      if (w && !w.closed) { try { w.close(); } catch { /* ya cerrada */ } }
      return null;
    });
    try {
      if ((document as any).pictureInPictureElement) void (document as any).exitPictureInPicture?.();
    } catch { /* sin PiP de video */ }
  }, []);

  const abrirDocumento = useCallback(async () => {
    const dpi = (window as any).documentPictureInPicture;
    if (!dpi || abriendo.current) return false;
    if (dpi.window && !dpi.window.closed) { setPipWin(dpi.window); return true; }
    abriendo.current = true;
    try {
      const w: Window = await dpi.requestWindow({ ...TAMANO_VENTANA_FLOTANTE });
      copiarEstilos(w.document);
      w.addEventListener("pagehide", () => setPipWin((actual) => (actual === w ? null : actual)), { once: true });
      setPipWin(w);
      return true;
    } catch {
      return false; // el navegador pidió un clic directo: queda el botón
    } finally {
      abriendo.current = false;
    }
  }, []);

  /** Alternativa: PiP de video con la cámara del estudiante (sin controles propios). */
  const abrirVideoPip = useCallback(async () => {
    try {
      if ((document as any).pictureInPictureElement) {
        await (document as any).exitPictureInPicture();
        return true;
      }
      const videos = (Array.from(document.querySelectorAll(".ds-lk-stage video")) as HTMLVideoElement[])
        .filter((v) => v.readyState > 0 && v.videoWidth > 0);
      const remoto = videos.find((v) => !v.closest('[data-lk-local-participant="true"]')
        && v.closest('[data-lk-source="camera"]')) || videos[0];
      if (!remoto) return false;
      await remoto.requestPictureInPicture();
      return true;
    } catch {
      return false;
    }
  }, []);

  const abrir = useCallback(async () => {
    if (soporte === "documento") return abrirDocumento();
    if (soporte === "video") return abrirVideoPip();
    return false;
  }, [soporte, abrirDocumento, abrirVideoPip]);

  // Empieza / termina de compartir
  useEffect(() => {
    if (isScreenShareEnabled) {
      compartioAntes.current = true;
      setMostrarTrasDetener(false);
      if (soporte === "documento") void abrirDocumento();
      return;
    }
    if (compartioAntes.current) {
      compartioAntes.current = false;
      if (pipWin && !pipWin.closed) {
        setMostrarTrasDetener(true);
        const t = setTimeout(() => { setMostrarTrasDetener(false); cerrar(); }, 4000);
        return () => clearTimeout(t);
      }
      cerrar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isScreenShareEnabled, soporte]);

  // Si la sala se desconecta, cerrar
  const room = useRoomContext();
  useEffect(() => {
    const alDesconectar = () => { setMostrarTrasDetener(false); cerrar(); };
    room.on(RoomEvent.Disconnected, alDesconectar);
    return () => {
      room.off(RoomEvent.Disconnected, alDesconectar);
      if (room.state === ConnectionState.Disconnected) cerrar();
    };
  }, [room, cerrar]);

  // Al desmontar el componente
  useEffect(() => () => { cerrar(); }, [cerrar]);

  const dejarDeCompartir = () => {
    localParticipant.setScreenShareEnabled(false).catch(() => { /* ya detenida */ });
  };

  const ventanaAbierta = !!pipWin && !pipWin.closed;
  const mostrarBoton = soporte !== "ninguno" && isScreenShareEnabled && !ventanaAbierta;

  return (
    <>
      {mostrarBoton && (
        <button
          onClick={() => { void abrir(); }}
          title="Ver al estudiante en una ventana flotante encima de otras apps"
          data-boton-ventana-flotante=""
          className="inline-flex items-center gap-1.5 bg-orange-500/25 hover:bg-orange-500/35 text-orange-100 text-sm font-semibold px-3 py-2 min-h-[40px] rounded-xl transition"
        >
          <PictureInPicture2 className="w-4 h-4" />
          <span className="hidden sm:inline">Ventana flotante</span>
        </button>
      )}
      {ventanaAbierta && pipWin && createPortal(
        <ContenidoVentana
          compartiendo={isScreenShareEnabled}
          manos={manos}
          onDejarDeCompartir={dejarDeCompartir}
        />,
        pipWin.document.body,
      )}
    </>
  );
}
