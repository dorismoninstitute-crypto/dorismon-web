"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Trash2, Loader2 } from "lucide-react";
import { myAvatarApi } from "@/lib/api";
import { Modal, Button, showToast } from "@/components/ui";
import { prepararFoto, avisarCambioAvatar } from "@/components/FotoPerfil";

const TIPOS = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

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
 * "Mi foto de perfil": ventana para que cualquier usuario conectado
 * (admin, profesor o estudiante) vea, suba, cambie o quite su foto.
 * Usa POST/DELETE /auth/me/avatar y avisa al menú lateral con el evento
 * dorismon:avatar para que la foto cambie al instante.
 */
export default function MiFotoModal({
  open,
  onClose,
  nombre,
  avatarUrl,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  nombre?: string | null;
  avatarUrl?: string | null;
  onChange?: (url: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [falloImg, setFalloImg] = useState(false);
  const ocupado = subiendo || quitando;
  const tieneFoto = !!avatarUrl && !falloImg;

  useEffect(() => {
    if (open) {
      setMsg(null);
      setConfirmarQuitar(false);
      setFalloImg(false);
    }
  }, [open]);
  useEffect(() => { setFalloImg(false); }, [avatarUrl]);

  const elegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    setConfirmarQuitar(false);
    if (file.type && !file.type.startsWith("image/")) {
      setMsg({ tipo: "error", texto: "Ese archivo no es una foto. Elige una imagen JPG, PNG o WEBP." });
      return;
    }
    if (file.type && file.type.startsWith("image/") && !TIPOS.includes(file.type) && file.type !== "image/heic" && file.type !== "image/heif") {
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
      onChange?.(r.avatar_url || null);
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
    setMsg(null);
    setQuitando(true);
    try {
      await myAvatarApi.remove();
      setConfirmarQuitar(false);
      onChange?.(null);
      avisarCambioAvatar(null);
      setMsg({ tipo: "ok", texto: "Tu foto se quitó. Ahora se ven tus iniciales." });
    } catch (err: any) {
      setMsg({ tipo: "error", texto: err?.message || "No se pudo quitar la foto." });
    } finally {
      setQuitando(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Mi foto de perfil" size="sm">
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          {tieneFoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl!}
              alt={nombre || "Foto de perfil"}
              onError={() => setFalloImg(true)}
              className="w-28 h-28 rounded-full object-cover ring-4 ring-brand-100 shadow-sm"
            />
          ) : (
            <div
              aria-label="Sin foto de perfil"
              className="w-28 h-28 rounded-full bg-gradient-to-br from-brand-500 to-accent-500 ring-4 ring-brand-100 shadow-sm flex items-center justify-center text-white font-extrabold text-4xl"
            >
              {iniciales(nombre)}
            </div>
          )}
          {subiendo && (
            <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
              <Loader2 className="animate-spin text-white" size={30} />
            </div>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={ocupado}
            aria-label="Cambiar foto"
            className="absolute -bottom-1 -right-1 w-10 h-10 rounded-full bg-accent-500 hover:bg-accent-600 text-white shadow-md flex items-center justify-center ring-2 ring-white transition"
          >
            <Camera size={18} />
          </button>
        </div>

        {nombre && <p className="mt-3 font-bold text-slate-900">{nombre}</p>}
        <p className="text-xs text-slate-500 mt-0.5">
          {tieneFoto ? "Así te ven tus estudiantes y el instituto." : "Todavía no tienes foto. Por ahora se ven tus iniciales."}
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={elegir}
          aria-label="Elegir foto de perfil"
        />

        <div className="mt-5 w-full flex flex-col gap-2">
          <Button type="button" onClick={() => inputRef.current?.click()} disabled={ocupado} className="w-full justify-center">
            <Camera size={16} />
            {subiendo ? "Subiendo..." : tieneFoto ? "Cambiar foto" : "Subir foto"}
          </Button>

          {avatarUrl && !confirmarQuitar && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => { setMsg(null); setConfirmarQuitar(true); }}
              disabled={ocupado}
              className="w-full justify-center text-slate-500"
            >
              <Trash2 size={14} />
              Quitar foto
            </Button>
          )}

          {avatarUrl && confirmarQuitar && (
            <div className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">
              <p className="font-medium">¿Quitar tu foto? Volverán a verse tus iniciales.</p>
              <div className="mt-2 flex gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmarQuitar(false)} disabled={ocupado} className="flex-1 justify-center">
                  Cancelar
                </Button>
                <button
                  type="button"
                  onClick={quitar}
                  disabled={ocupado}
                  className="flex-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold py-1.5 disabled:opacity-60"
                >
                  {quitando ? "Quitando..." : "Sí, quitar"}
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-[11px] text-slate-400 mt-3">JPG, PNG o WEBP · máximo 5 MB · desde la cámara o la galería</p>

        {msg && (
          <p role="status" className={`mt-2 text-sm font-medium ${msg.tipo === "ok" ? "text-emerald-700" : "text-rose-600"}`}>
            {msg.texto}
          </p>
        )}
      </div>
    </Modal>
  );
}
