"use client";
import { useRef, useState } from "react";
import { Camera, Trash2, Loader2 } from "lucide-react";
import { myAvatarApi } from "@/lib/api";
import { Card, CardBody, Button, showToast } from "@/components/ui";

const TIPOS = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;
const LADO_MAX = 1024;

export const EVENTO_AVATAR = "dorismon:avatar";

/** Avisa al menú/encabezado para que muestre la foto nueva sin cerrar sesión. */
export function avisarCambioAvatar(avatar_url: string | null) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENTO_AVATAR, { detail: { avatar_url } }));
  }
}

function iniciales(nombre?: string | null) {
  return (nombre || "?")
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";
}

/**
 * Reduce la foto en el navegador (máx. 1024 px) y la pasa a JPEG.
 * Así las fotos pesadas del celular (o HEIC convertido por el navegador)
 * suben rápido y quedan dentro del límite del servidor.
 * Si el navegador no puede leerla, se sube el archivo original.
 */
export async function prepararFoto(file: File): Promise<File> {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("no se pudo leer"));
      i.src = url;
    });
    const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * escala));
    const h = Math.max(1, Math.round(img.naturalHeight * escala));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.88));
    if (!blob) return file;
    return new File([blob], "foto-perfil.jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/**
 * Foto de perfil propia: sirve para cualquier rol (admin, profesor o
 * estudiante) porque usa POST/DELETE /auth/me/avatar.
 */
export default function FotoPerfil({
  nombre,
  avatarUrl,
  onChange,
  descripcionConFoto = "Así te ven tus profesores y el instituto.",
  className = "mb-5",
}: {
  nombre?: string | null;
  avatarUrl?: string | null;
  onChange: (url: string | null) => void;
  /** Texto cuando ya hay foto (en «Mi cuenta» sirve para cualquier rol). */
  descripcionConFoto?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [falloImg, setFalloImg] = useState(false);
  const ocupado = subiendo || quitando;
  const tieneFoto = !!avatarUrl && !falloImg;

  const elegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    if (file.type && !file.type.startsWith("image/")) {
      setMsg({ tipo: "error", texto: "Ese archivo no es una foto. Elige una imagen JPG, PNG o WEBP." });
      return;
    }
    if (file.type && file.type.startsWith("image/") && !TIPOS.includes(file.type) && file.type !== "image/heic" && file.type !== "image/heif") {
      // GIF, SVG, etc.
      setMsg({ tipo: "error", texto: "Solo se admiten fotos JPG, PNG o WEBP." });
      return;
    }
    setSubiendo(true);
    try {
      const lista = await prepararFoto(file);
      if (lista.size > MAX_BYTES) {
        setMsg({ tipo: "error", texto: "La foto es muy pesada. El máximo son 5 MB." });
        return;
      }
      if (!TIPOS.includes(lista.type)) {
        setMsg({ tipo: "error", texto: "No pudimos leer esa foto. Prueba con una JPG o PNG." });
        return;
      }
      const r: any = await myAvatarApi.upload(lista);
      setFalloImg(false);
      onChange(r.avatar_url || null);
      avisarCambioAvatar(r.avatar_url || null);
      setMsg({ tipo: "ok", texto: "✅ Tu foto de perfil se guardó." });
      showToast("success", "✅ Foto de perfil actualizada");
    } catch (err: any) {
      setMsg({ tipo: "error", texto: err?.message || "No se pudo subir la foto. Inténtalo de nuevo." });
    } finally {
      setSubiendo(false);
    }
  };

  const quitar = async () => {
    if (!window.confirm("¿Quieres quitar tu foto de perfil? Volverán a verse tus iniciales.")) return;
    setMsg(null);
    setQuitando(true);
    try {
      await myAvatarApi.remove();
      onChange(null);
      avisarCambioAvatar(null);
      setMsg({ tipo: "ok", texto: "Tu foto se quitó. Ahora se ven tus iniciales." });
    } catch (err: any) {
      setMsg({ tipo: "error", texto: err?.message || "No se pudo quitar la foto." });
    } finally {
      setQuitando(false);
    }
  };

  return (
    <Card className={className}>
      <CardBody>
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
          <div className="relative flex-shrink-0">
            {tieneFoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl!}
                alt={nombre || "Foto de perfil"}
                onError={() => setFalloImg(true)}
                className="w-24 h-24 rounded-full object-cover ring-4 ring-brand-100 shadow-sm"
              />
            ) : (
              <div
                aria-label="Sin foto de perfil"
                className="w-24 h-24 rounded-full bg-gradient-to-br from-brand-500 to-accent-500 ring-4 ring-brand-100 shadow-sm flex items-center justify-center text-white font-extrabold text-3xl"
              >
                {iniciales(nombre)}
              </div>
            )}
            {subiendo && (
              <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                <Loader2 className="animate-spin text-white" size={28} />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 w-full">
            <h3 className="font-bold text-slate-900">Foto de perfil</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tieneFoto
                ? descripcionConFoto
                : "Todavía no tienes foto. Por ahora se ven tus iniciales."}
            </p>

            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={elegir}
              aria-label="Elegir foto de perfil"
            />
            <div className="mt-3 flex flex-col sm:flex-row gap-2 sm:items-center">
              <Button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={ocupado}
                className="w-full sm:w-auto"
              >
                <Camera size={16} />
                {subiendo ? "Subiendo..." : "Subir o cambiar foto"}
              </Button>
              {avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={quitar}
                  disabled={ocupado}
                  className="w-full sm:w-auto text-slate-500"
                >
                  <Trash2 size={14} />
                  {quitando ? "Quitando..." : "Quitar foto"}
                </Button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-2">JPG, PNG o WEBP · máximo 5 MB · desde la cámara o la galería</p>

            {msg && (
              <p
                role="status"
                className={`mt-2 text-sm font-medium ${msg.tipo === "ok" ? "text-emerald-700" : "text-rose-600"}`}
              >
                {msg.texto}
              </p>
            )}
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
