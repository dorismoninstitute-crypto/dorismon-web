"use client";
import { useEffect, useState } from "react";
import { inicialesDe, urlFotoSegura } from "@/lib/videoAvatar";

/**
 * Fotos de perfil en la videollamada — círculo con la foto (o las iniciales si
 * no hay foto o la imagen no carga). Solo presentación.
 */
export default function FotoVideo({
  url, nombre, className = "",
}: { url?: string | null; nombre?: string | null; className?: string }) {
  const segura = urlFotoSegura(url);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { setFallo(false); }, [segura]);

  if (segura && !fallo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={segura}
        alt={nombre ? "Foto de " + nombre : "Foto de perfil"}
        draggable={false}
        referrerPolicy="no-referrer"
        className={"ds-foto-video " + className}
        data-foto-video="foto"
        onError={() => setFallo(true)}
      />
    );
  }
  return (
    <span className={"ds-foto-video ds-foto-video-iniciales " + className} data-foto-video="iniciales" aria-hidden="true">
      {inicialesDe(nombre)}
    </span>
  );
}
