"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useParticipants, useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import FotoVideo from "@/components/FotoVideo";
import { avatarDeParticipante, participanteDeCuadro } from "@/lib/videoAvatar";

/**
 * Fotos de perfil con la cámara apagada, dentro de los cuadros de LiveKit.
 *
 * <VideoConference /> dibuja los cuadros (cuadrícula, vista enfocada, carrusel y
 * la ventanita mini) y, con la cámara apagada, muestra su silueta genérica.
 * Este componente no cambia esa estructura: busca cada cuadro de cámara
 * (.lk-participant-tile[data-lk-source=camera]), identifica a la persona por su
 * nombre visible y pinta dentro de la capa de la silueta su foto de perfil (o
 * sus iniciales). Esa capa solo se ve cuando la cámara está apagada (CSS de
 * LiveKit), así que al encender la cámara la foto desaparece sola. El borde de
 * "está hablando" es del propio cuadro y se conserva.
 */
type Cuadro = { el: HTMLElement; local: boolean; etiqueta: string };

const SELECTOR = '.lk-participant-tile[data-lk-source="camera"]';

export default function FotosCamaraApagada() {
  const room = useRoomContext();
  const participantes = useParticipants();
  const [cuadros, setCuadros] = useState<Cuadro[]>([]);
  const [, setVersion] = useState(0);
  const pendiente = useRef<number | null>(null);

  const releer = useCallback(() => {
    pendiente.current = null;
    const lista: Cuadro[] = [];
    document.querySelectorAll<HTMLElement>(".ds-capa-llamada " + SELECTOR).forEach((el) => {
      const nombre = el.querySelector<HTMLElement>("[data-lk-participant-name]");
      lista.push({
        el,
        local: el.getAttribute("data-lk-local-participant") === "true",
        etiqueta: (nombre?.textContent || "").trim(),
      });
    });
    setCuadros((prev) => {
      const igual = prev.length === lista.length && prev.every((c, i) =>
        c.el === lista[i].el && c.local === lista[i].local && c.etiqueta === lista[i].etiqueta);
      return igual ? prev : lista;
    });
  }, []);

  const programar = useCallback(() => {
    if (pendiente.current != null) return;
    pendiente.current = window.requestAnimationFrame(releer);
  }, [releer]);

  useEffect(() => {
    releer();
    const obs = new MutationObserver(programar);
    obs.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ["data-lk-video-muted", "data-lk-local-participant", "data-lk-participant-name"],
    });
    return () => {
      obs.disconnect();
      if (pendiente.current != null) window.cancelAnimationFrame(pendiente.current);
      pendiente.current = null;
    };
  }, [releer, programar]);

  // Cambios de atributos (foto), nombre o metadata mientras está en la sala.
  useEffect(() => {
    const cambio = () => { setVersion((v) => v + 1); programar(); };
    room.on(RoomEvent.ParticipantAttributesChanged, cambio);
    room.on(RoomEvent.ParticipantMetadataChanged, cambio);
    room.on(RoomEvent.ParticipantNameChanged, cambio);
    return () => {
      room.off(RoomEvent.ParticipantAttributesChanged, cambio);
      room.off(RoomEvent.ParticipantMetadataChanged, cambio);
      room.off(RoomEvent.ParticipantNameChanged, cambio);
    };
  }, [room, programar]);

  // Los cuadros pueden cambiar de sitio al cambiar de vista: se relee tras cada render de participantes.
  useEffect(() => { programar(); }, [participantes, programar]);

  return (
    <>
      {cuadros.map((c, i) => {
        if (!c.el.isConnected) return null;
        const destino = c.el.querySelector<HTMLElement>(":scope > .lk-participant-placeholder");
        if (!destino) return null;
        const p = participanteDeCuadro(c, participantes as any[]);
        const nombre = p ? (p.name || "").trim() || c.etiqueta : c.etiqueta;
        return createPortal(
          <div className="ds-foto-video-capa" aria-hidden="true">
            <FotoVideo url={avatarDeParticipante(p as any)} nombre={nombre} />
          </div>,
          destino,
          i + "-" + (c.local ? "local" : "remoto"),
        );
      })}
    </>
  );
}
