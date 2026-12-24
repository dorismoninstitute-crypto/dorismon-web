/**
 * Subida directa de archivos en Materiales.
 *
 * El servidor guarda el archivo en Cloudinary y devuelve la URL con el nombre
 * original y el tamaño en el fragmento: `...pdf#dm_name=Gu%C3%ADa.pdf&dm_size=1234`.
 * El fragmento no cambia cómo se abre el enlace, y aquí lo leemos para mostrar
 * el nombre y ofrecer "Descargar". Los materiales por enlace no llevan
 * fragmento y se siguen mostrando exactamente igual.
 */

export const MAX_MATERIAL_MB = 20;
export const MAX_MATERIAL_BYTES = MAX_MATERIAL_MB * 1024 * 1024;

/** extensión -> tipo de material */
export const EXTENSIONES_MATERIAL: Record<string, string> = {
  pdf: "pdf",
  jpg: "image", jpeg: "image", png: "image", webp: "image", gif: "image",
  doc: "document", docx: "document", ppt: "document", pptx: "document",
  xls: "document", xlsx: "document", txt: "document",
  mp3: "audio", m4a: "audio", wav: "audio",
};

export const ACCEPT_MATERIAL = Object.keys(EXTENSIONES_MATERIAL).map((e) => "." + e).join(",");

export function extensionDe(nombre: string | null | undefined): string {
  const n = (nombre || "").trim().toLowerCase();
  const i = n.lastIndexOf(".");
  return i >= 0 ? n.slice(i + 1) : "";
}

export function formatoTamano(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/** Devuelve un mensaje de error en español, o null si el archivo sirve. */
export function validarArchivoMaterial(file: { name: string; size: number } | null | undefined): string | null {
  if (!file) return "Elige un archivo.";
  const ext = extensionDe(file.name);
  if (!EXTENSIONES_MATERIAL[ext]) {
    return "Tipo de archivo no permitido. Puedes subir PDF, imágenes, Word, PowerPoint, Excel, TXT o audio (MP3, M4A, WAV).";
  }
  if (!file.size) return "El archivo está vacío.";
  if (file.size > MAX_MATERIAL_BYTES) {
    return `El archivo pesa ${formatoTamano(file.size)}. El máximo son ${MAX_MATERIAL_MB} MB.`;
  }
  return null;
}

export function tipoMaterialDeArchivo(nombre: string): string {
  return EXTENSIONES_MATERIAL[extensionDe(nombre)] || "document";
}

export interface MetaMaterial {
  esArchivo: boolean;
  nombre: string | null;
  tamano: number | null;
  /** URL sin el fragmento de metadatos (la que se abre) */
  urlLimpia: string;
}

export function leerMetaMaterial(m: { url?: string | null; file_name?: string | null; file_size?: number | null; is_upload?: boolean } | null | undefined): MetaMaterial {
  const url = m?.url || "";
  const i = url.indexOf("#dm_name=");
  const urlLimpia = i >= 0 ? url.slice(0, i) : url;
  let nombre: string | null = m?.file_name || null;
  let tamano: number | null = m?.file_size ?? null;
  if (i >= 0) {
    const frag = url.slice(i + 1);
    for (const parte of frag.split("&")) {
      const j = parte.indexOf("=");
      if (j < 0) continue;
      const k = parte.slice(0, j);
      const v = parte.slice(j + 1);
      if (k === "dm_name" && !nombre) {
        try { nombre = decodeURIComponent(v); } catch { nombre = v; }
      }
      if (k === "dm_size" && !tamano) {
        const n = Number(v);
        tamano = Number.isFinite(n) && n > 0 ? n : null;
      }
    }
  }
  return { esArchivo: i >= 0 || !!m?.is_upload, nombre, tamano, urlLimpia };
}

/** Enlace de descarga con el nombre original (Cloudinary `fl_attachment`). */
export function urlDescarga(urlLimpia: string, nombre?: string | null): string {
  if (!/res\.cloudinary\.com\/.+\/(image|video|raw)\/upload\//.test(urlLimpia)) return urlLimpia;
  const base = (nombre || "").replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  const flag = base ? `fl_attachment:${base}` : "fl_attachment";
  return urlLimpia.replace(/\/(image|video|raw)\/upload\//, "/$1/upload/" + flag + "/");
}
