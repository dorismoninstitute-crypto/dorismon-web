import { test } from "node:test";
import assert from "node:assert/strict";
import {
  temporadaPorFecha, temporadaAutomatica, resolverTemporada, normalizarConfig,
  CONFIG_TEMA_DEFAULT, fechaRD, META_TEMPORADA, hayDecoracion,
} from "../lib/temporada.ts";

const limites = [
  [12, 1, "navidad"], [12, 28, "navidad"],
  [12, 29, "anio_nuevo"], [12, 31, "anio_nuevo"], [1, 1, "anio_nuevo"], [1, 6, "anio_nuevo"],
  [1, 7, "normal"], [3, 19, "normal"],
  [3, 20, "primavera"], [6, 20, "primavera"],
  [6, 21, "verano"], [9, 21, "verano"],
  [9, 22, "otono"], [11, 30, "otono"],
];

test("límites de las 6 temporadas por fecha", () => {
  for (const [m, d, esperado] of limites) {
    assert.equal(temporadaPorFecha(m, d), esperado, d + "/" + m);
  }
});

test("hoy es Nochebuena: Navidad", () => {
  // 24 dic 2026 11:00 hora RD = 15:00 UTC
  assert.equal(temporadaAutomatica(new Date("2026-12-24T15:00:00Z")), "navidad");
});

test("la fecha se calcula en America/Santo_Domingo (UTC-4)", () => {
  // 29 dic 02:00 UTC todavía es 28 dic 22:00 en RD → Navidad
  assert.deepEqual(fechaRD(new Date("2026-12-29T02:00:00Z")), { mes: 12, dia: 28 });
  assert.equal(temporadaAutomatica(new Date("2026-12-29T02:00:00Z")), "navidad");
  // 29 dic 04:00 UTC = 29 dic 00:00 RD → Año Nuevo
  assert.equal(temporadaAutomatica(new Date("2026-12-29T04:00:00Z")), "anio_nuevo");
  // 7 ene 03:00 UTC = 6 ene 23:00 RD → Reyes; 7 ene 04:00 UTC → Normal
  assert.equal(temporadaAutomatica(new Date("2027-01-07T03:00:00Z")), "anio_nuevo");
  assert.equal(temporadaAutomatica(new Date("2027-01-07T04:00:00Z")), "normal");
});

test("modo automático usa la fecha", () => {
  const cfg = { ...CONFIG_TEMA_DEFAULT, mode: "auto", manual_season: "verano" };
  assert.equal(resolverTemporada(cfg, new Date("2026-12-24T15:00:00Z")), "navidad");
  assert.equal(resolverTemporada(cfg, new Date("2026-10-15T15:00:00Z")), "otono");
  assert.equal(resolverTemporada(cfg, new Date("2026-02-10T15:00:00Z")), "normal");
});

test("modo manual usa la temporada elegida sin importar la fecha", () => {
  for (const s of ["normal", "navidad", "anio_nuevo", "primavera", "verano", "otono"]) {
    const cfg = { ...CONFIG_TEMA_DEFAULT, mode: "manual", manual_season: s };
    assert.equal(resolverTemporada(cfg, new Date("2026-12-24T15:00:00Z")), s);
    assert.equal(resolverTemporada(cfg, new Date("2026-07-01T15:00:00Z")), s);
  }
});

test("modo apagado siempre es Normal", () => {
  const cfg = { ...CONFIG_TEMA_DEFAULT, mode: "off", manual_season: "navidad" };
  assert.equal(resolverTemporada(cfg, new Date("2026-12-24T15:00:00Z")), "normal");
  assert.equal(hayDecoracion("normal"), false);
  assert.equal(hayDecoracion("navidad"), true);
});

test("configuración por defecto y valores raros", () => {
  assert.deepEqual(CONFIG_TEMA_DEFAULT, { mode: "auto", manual_season: "navidad", intensity: "sutil", show_greeting: true });
  assert.deepEqual(normalizarConfig(null), CONFIG_TEMA_DEFAULT);
  assert.deepEqual(normalizarConfig({ mode: "x", manual_season: "invierno", intensity: 3, show_greeting: "si" }), CONFIG_TEMA_DEFAULT);
  assert.deepEqual(normalizarConfig({ mode: "manual", manual_season: "otono", intensity: "festivo", show_greeting: false }),
    { mode: "manual", manual_season: "otono", intensity: "festivo", show_greeting: false });
  assert.equal(resolverTemporada(undefined, new Date("2026-12-24T15:00:00Z")), "navidad");
});

test("cada temporada tiene metadatos en español", () => {
  for (const s of ["normal", "navidad", "anio_nuevo", "primavera", "verano", "otono"]) {
    const m = META_TEMPORADA[s];
    assert.ok(m.etiqueta.length > 0 && m.rango.length > 0);
    if (s !== "normal") assert.ok(m.saludo.length > 0 && m.pildora.length > 0 && m.paleta.length >= 3);
  }
});
