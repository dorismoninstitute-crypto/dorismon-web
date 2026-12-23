// Mejora clases de prueba — enlaces de WhatsApp en 1 clic (wa.me).

/** Deja solo dígitos y agrega el código 1 a números dominicanos de 10 dígitos. */
export function normalizarTelefonoWA(phone?: string | null): string | null {
  if (!phone) return null;
  let d = String(phone).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 && /^(809|829|849)/.test(d)) d = "1" + d;
  if (d.length < 8) return null;
  return d;
}

/** Enlace wa.me. Sin teléfono guardado, abre WhatsApp para elegir el contacto. */
export function enlaceWhatsApp(phone: string | null | undefined, texto: string): string {
  const d = normalizarTelefonoWA(phone);
  const q = encodeURIComponent(texto);
  return d ? "https://wa.me/" + d + "?text=" + q : "https://wa.me/?text=" + q;
}

const ZONA_RD = "America/Santo_Domingo";

export function fechaHoraRD(iso?: string | null): { fecha: string; hora: string } | null {
  if (!iso) return null;
  // Si el backend manda la hora sin zona, asumimos UTC.
  const tieneZona = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(tieneZona ? iso : iso + "Z");
  if (isNaN(d.getTime())) return null;
  const fecha = d.toLocaleDateString("es-DO", {
    weekday: "long", day: "numeric", month: "long", timeZone: ZONA_RD,
  });
  const hora = d.toLocaleTimeString("es-DO", {
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA_RD,
  });
  return { fecha, hora };
}

/** Mensaje listo para enviar según el estado de la clase de prueba. */
export function mensajeWhatsAppPrueba(t: any): string {
  const nombre = (t?.student_name || "").trim().split(/\s+/)[0] || "";
  const hola = "¡Hola" + (nombre ? " " + nombre : "") + "! 👋 Te saludamos de Dorismon Language Institute. ";

  if (t?.status === "scheduled") {
    const fh = fechaHoraRD(t.scheduled_at);
    const cuando = fh ? " para el " + fh.fecha + " a las " + fh.hora + " (hora de RD)" : "";
    const lineas = [
      hola + "Muchas gracias por registrarte en nuestra plataforma y confiar en nosotros. 🎓✨",
      "",
      "✅ Tu clase de prueba GRATIS quedó confirmada" + cuando + ".",
    ];
    if (t.modality === "presencial") {
      lineas.push("", "📍 Es presencial. Si tienes dudas sobre la ubicación, respóndenos por aquí.");
    } else if (t.video_provider === "meet" && t.meeting_url) {
      lineas.push("", "🔗 Entra a la clase con este enlace: " + t.meeting_url);
      lineas.push("También la verás en dorismon.com → Mi calendario.");
    } else {
      lineas.push(
        "",
        "📲 Para entrar, abre dorismon.com, inicia sesión, ve a Mi calendario y toca «Entrar» (sin descargar Zoom ni Google Meet).",
      );
    }
    lineas.push("", "¿Tienes alguna pregunta? Respóndenos por aquí. ¡Te esperamos! 😊");
    return lineas.join("\n");
  }

  if (t?.status === "no_show" && t?.reschedule_requested) {
    return [
      hola + "Muchas gracias por seguir con nosotros. 🎓✨",
      "",
      "🔄 Recibimos tu solicitud para reagendar tu clase de prueba GRATIS.",
      "Pronto te confirmaremos la nueva fecha y hora. Puedes ver el estado en dorismon.com → Clase de prueba.",
      "",
      "¿Qué día y hora te quedan mejor?",
    ].join("\n");
  }

  return [
    hola + "Muchas gracias por registrarte en nuestra plataforma y querer conocernos. 🎓✨",
    "",
    "Recibimos tu solicitud de clase de prueba GRATIS y muy pronto te confirmaremos el día y la hora. Puedes ver el estado en dorismon.com → Clase de prueba.",
    "",
    "¡Qué alegría tenerte por aquí! 😊",
  ].join("\n");
}

/** Fecha y hora de una clase de prueba en hora de RD, igual en todas las pantallas.
 *  Una fecha sin zona se asume UTC (misma regla que aFecha en el calendario). */
export function formatearFechaHoraRD(iso?: string | null): string {
  if (!iso) return "";
  const tieneZona = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(tieneZona ? iso : iso + "Z");
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("es-DO", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true, timeZone: ZONA_RD,
  });
}

export function formatearFechaHoraLargaRD(iso?: string | null): string {
  if (!iso) return "";
  const tieneZona = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(tieneZona ? iso : iso + "Z");
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("es", {
    weekday: "long", day: "numeric", month: "long",
    hour: "2-digit", minute: "2-digit", hour12: true, timeZone: ZONA_RD,
  });
}

/** Fecha (YYYY-MM-DD) y hora (HH:mm) de un instante, en hora de RD, para
 *  precargar los campos <input type="date"> y <input type="time">.
 *  Una fecha sin zona se asume UTC (misma regla que aFecha). */
export function partesFechaHoraRD(iso?: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const tieneZona = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(tieneZona ? iso : iso + "Z");
  if (isNaN(d.getTime())) return { date: "", time: "" };
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_RD, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: string) => partes.find((p) => p.type === t)?.value || "";
  const hora = v("hour") === "24" ? "00" : v("hour");
  return { date: v("year") + "-" + v("month") + "-" + v("day"), time: hora + ":" + v("minute") };
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin → Clases: avisar o recordar una clase normal por WhatsApp.
// ─────────────────────────────────────────────────────────────────────────────

function _fechaRD(iso?: string | null): Date | null {
  if (!iso) return null;
  const tieneZona = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(tieneZona ? iso : iso + "Z");
  return isNaN(d.getTime()) ? null : d;
}

/** "mié, 23 dic · 7:30 p. m." siempre en hora de RD, sin depender del celular. */
export function formatearFechaHoraCortaRD(iso?: string | null): string {
  const d = _fechaRD(iso);
  if (!d) return "";
  const fecha = d.toLocaleDateString("es-DO", {
    weekday: "short", day: "numeric", month: "short", timeZone: ZONA_RD,
  });
  const hora = d.toLocaleTimeString("es-DO", {
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA_RD,
  });
  return fecha + " · " + hora;
}

/** ¿La clase cae hoy (según el día en RD)? */
export function esHoyRD(iso?: string | null, ahora: Date = new Date()): boolean {
  const d = _fechaRD(iso);
  if (!d) return false;
  const dia = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: ZONA_RD });
  return dia(d) === dia(ahora);
}

function _comoEntrarClase(s: any): string[] {
  if (s?.modality === "presencial") {
    return ["📍 Es presencial. Si tienes dudas sobre la ubicación, respóndenos por aquí."];
  }
  if (s?.video_provider !== "dorismon" && s?.meeting_url) {
    return [
      "🔗 Entra a la clase con este enlace: " + s.meeting_url,
      "También la verás en dorismon.com → Mi calendario.",
    ];
  }
  return ["📲 Para entrar, abre dorismon.com, inicia sesión, ve a Mi calendario y toca «Entrar» (sin descargar Zoom ni Google Meet)."];
}

/**
 * Mensaje para una clase normal (no de prueba).
 *  tipo "agendada":     avisar que la clase quedó agendada.
 *  tipo "recordatorio": recordar la clase de hoy o la próxima.
 */
export function mensajeWhatsAppClase(
  s: any,
  estudiante?: { name?: string | null } | null,
  tipo: "agendada" | "recordatorio" = "agendada",
  ahora: Date = new Date(),
): string {
  const nombre = (estudiante?.name || "").trim().split(/\s+/)[0] || "";
  const hola = "¡Hola" + (nombre ? " " + nombre : "") + "! 👋 Te saludamos de Dorismon Language Institute. ";
  const d = _fechaRD(s?.starts_at_utc);
  const fecha = d ? d.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA_RD }) : "";
  const hora = d ? d.toLocaleTimeString("es-DO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA_RD }) : "";
  const esPrueba = !!s?.is_trial || s?.kind === "trial";
  const clase = esPrueba ? "Tu clase de prueba GRATIS" : "Tu clase";
  const hoy = esHoyRD(s?.starts_at_utc, ahora);

  let linea: string;
  if (tipo === "recordatorio") {
    if (!d) linea = "⏰ Te recordamos que tienes una clase programada con nosotros.";
    else if (hoy) linea = "⏰ Te recordamos que hoy tienes " + (esPrueba ? "tu clase de prueba GRATIS" : "clase") + " a las " + hora + " (hora de RD).";
    else linea = "⏰ Te recordamos tu próxima clase: el " + fecha + " a las " + hora + " (hora de RD).";
  } else {
    const cuando = d ? (hoy ? "hoy" : "el " + fecha) + " a las " + hora + " (hora de RD)" : "";
    linea = "✅ " + clase + " quedó agendada" + (cuando ? " para " + cuando : "") + ".";
  }

  const lineas = [
    hola + (tipo === "recordatorio"
      ? "Esperamos que estés muy bien. 🎓✨"
      : "Muchas gracias por confiar en nosotros. 🎓✨"),
    "",
    linea,
    "",
    ..._comoEntrarClase(s),
    "",
    "¿Tienes alguna pregunta? Respóndenos por aquí. ¡Te esperamos! 😊",
  ];
  return lineas.join("\n");
}
