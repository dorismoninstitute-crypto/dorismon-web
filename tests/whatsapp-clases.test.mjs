// Admin → Clases: mensajes de WhatsApp para avisar o recordar una clase normal.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mensajeWhatsAppClase, formatearFechaHoraCortaRD, esHoyRD, enlaceWhatsApp,
} from "../lib/whatsapp.ts";

// 23:30 UTC = 7:30 p. m. RD del miércoles 23 dic 2026
const clase = { starts_at_utc: "2026-12-23T23:30:00+00:00", modality: "online", video_provider: "dorismon" };
const mismoDia = new Date("2026-12-23T14:00:00Z");
const otroDia = new Date("2026-12-21T14:00:00Z");

test("fecha corta siempre en hora de RD con a. m. / p. m.", () => {
  assert.equal(formatearFechaHoraCortaRD(clase.starts_at_utc), "mié, 23 dic · 7:30 p. m.");
  // Sin zona: se asume UTC (misma regla que el resto)
  assert.equal(formatearFechaHoraCortaRD("2026-12-23T23:30:00"), "mié, 23 dic · 7:30 p. m.");
  assert.equal(formatearFechaHoraCortaRD(null), "");
});

test("esHoyRD usa el día de RD", () => {
  assert.equal(esHoyRD(clase.starts_at_utc, mismoDia), true);
  // 01:00 UTC del 24 = 9:00 p. m. RD del 23
  assert.equal(esHoyRD("2026-12-24T01:00:00+00:00", mismoDia), true);
  assert.equal(esHoyRD(clase.starts_at_utc, otroDia), false);
});

test("avisar clase agendada: saludo, fecha/hora RD y cómo entrar", () => {
  const m = mensajeWhatsAppClase(clase, { name: "Frank Luis Holguín" }, "agendada", otroDia);
  assert.match(m, /^¡Hola Frank! 👋/);
  assert.match(m, /Tu clase quedó agendada para el miércoles, 23 de diciembre a las 7:30 p\. m\. \(hora de RD\)/);
  assert.match(m, /dorismon\.com, inicia sesión, ve a Mi calendario/);
});

test("avisar clase de hoy dice 'hoy'", () => {
  const m = mensajeWhatsAppClase(clase, { name: "Frank" }, "agendada", mismoDia);
  assert.match(m, /quedó agendada para hoy a las 7:30 p\. m\./);
});

test("recordatorio: hoy vs próxima clase", () => {
  assert.match(mensajeWhatsAppClase(clase, { name: "Frank" }, "recordatorio", mismoDia), /hoy tienes clase a las 7:30 p\. m\./);
  assert.match(mensajeWhatsAppClase(clase, { name: "Frank" }, "recordatorio", otroDia), /tu próxima clase: el miércoles, 23 de diciembre/);
});

test("Zoom/Meet incluye el enlace; presencial avisa que es presencial", () => {
  const meet = mensajeWhatsAppClase({ ...clase, video_provider: "meet", meeting_url: "https://meet.google.com/abc" }, null, "agendada", otroDia);
  assert.match(meet, /https:\/\/meet\.google\.com\/abc/);
  assert.match(meet, /^¡Hola! 👋/);
  const pres = mensajeWhatsAppClase({ ...clase, modality: "presencial" }, null, "recordatorio", mismoDia);
  assert.match(pres, /Es presencial/);
});

test("clase de prueba dentro de Admin → Clases se nombra como clase de prueba", () => {
  const m = mensajeWhatsAppClase({ ...clase, is_trial: true }, { name: "Juan" }, "agendada", otroDia);
  assert.match(m, /Tu clase de prueba GRATIS quedó agendada/);
});

test("enlace directo al chat cuando hay teléfono dominicano", () => {
  const url = enlaceWhatsApp("809-555-0101", mensajeWhatsAppClase(clase, { name: "Ana" }, "agendada", otroDia));
  assert.ok(url.startsWith("https://wa.me/18095550101?text="));
  assert.ok(enlaceWhatsApp(null, "hola").startsWith("https://wa.me/?text="));
});
