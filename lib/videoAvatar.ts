/**
 * Fotos de perfil en la videollamada (cuando la cámara está apagada).
 *
 * El servidor firma en el token de LiveKit la foto de cada persona como
 * ATRIBUTO del participante "dorismon.avatar_url". Va en attributes y no en
 * metadata porque metadata sigue siendo "teacher" / "student" (la pizarra y la
 * moderación comparan metadata === "teacher").
 *
 * Por compatibilidad también se acepta un metadata JSON con "avatar_url"
 * (por ejemplo {"role":"teacher","avatar_url":"https://…"}).
 *
 * Lógica pura (sin React) para poder probarla con node:test.
 */

export const ATRIBUTO_AVATAR = "dorismon.avatar_url";

/** Solo URLs http(s) razonables; cualquier otra cosa → null (se ven las iniciales). */
export function urlFotoSegura(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const url = valor.trim();
  if (!url || url.length > 2048) return null;
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(url)) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname) return null;
  } catch {
    return null;
  }
  return url;
}

/** Lee "avatar_url" de un metadata JSON. Texto plano ("teacher") o JSON inválido → null. */
export function avatarDesdeMetadata(metadata: unknown): string | null {
  if (typeof metadata !== "string") return null;
  const txt = metadata.trim();
  if (!txt.startsWith("{")) return null;
  try {
    const obj = JSON.parse(txt);
    if (!obj || typeof obj !== "object") return null;
    return urlFotoSegura((obj as Record<string, unknown>).avatar_url);
  } catch {
    return null;
  }
}

type ParticipanteLike = {
  attributes?: Readonly<Record<string, string>> | null;
  metadata?: string | null;
} | null | undefined;

/** Foto de un participante de LiveKit, o null si no tiene (→ iniciales). */
export function avatarDeParticipante(p: ParticipanteLike): string | null {
  if (!p) return null;
  const desdeAtributo = urlFotoSegura(p.attributes?.[ATRIBUTO_AVATAR]);
  if (desdeAtributo) return desdeAtributo;
  return avatarDesdeMetadata(p.metadata);
}

/** Iniciales como en el resto de Dorismon (máx. 2 letras). */
export function inicialesDe(nombre?: string | null): string {
  const ini = (nombre || "?")
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return ini || "?";
}

/**
 * ¿A qué participante corresponde un cuadro de cámara de LiveKit?
 * Los cuadros no llevan el id de la persona en el HTML, solo su nombre visible
 * (nombre, o el id si no tiene nombre) y si es el cuadro propio.
 */
export function participanteDeCuadro<T extends { identity: string; name?: string; isLocal?: boolean }>(
  cuadro: { local: boolean; etiqueta: string },
  participantes: readonly T[],
): T | null {
  if (cuadro.local) return participantes.find((p) => p.isLocal) ?? null;
  const remotos = participantes.filter((p) => !p.isLocal);
  const etiqueta = (cuadro.etiqueta || "").trim();
  if (!etiqueta) return null;
  const porId = remotos.find((p) => p.identity === etiqueta && !(p.name || "").trim());
  if (porId) return porId;
  const porNombre = remotos.filter((p) => ((p.name || "").trim() || p.identity) === etiqueta);
  // Nombres repetidos: no se puede saber cuál es → iniciales, nunca la foto de otra persona.
  return porNombre.length === 1 ? porNombre[0] : null;
}
