// Pizarra en vivo — pruebas del estado y del protocolo (node:test).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estadoInicial, aplicarMensaje, aceptarMensaje, decodificarMensaje, codificarMensaje,
  mensajesSync, acumularParte, tocaItem, simplificarPuntos, limpiarItem, TEMA_PIZARRA,
} from "../lib/pizarraEstado.ts";

const trazo = (id, extra = {}) => ({ id, type: "stroke", mode: "pen", color: "#1d4ed8", width: 4, points: [0.1, 0.1, 0.2, 0.2], authorId: "profe", ...extra });
const texto = (id, extra = {}) => ({ id, type: "text", x: 0.1, y: 0.2, text: "I am studying", color: "#0f172a", fontSize: "normal", authorId: "profe", ...extra });

test("tema dedicado distinto de reacciones y contenido", () => {
  assert.equal(TEMA_PIZARRA, "dorismon-pizarra");
});

test("estado inicial: una hoja, cerrada, estudiantes sin permiso", () => {
  const e = estadoInicial();
  assert.equal(e.pages.length, 1);
  assert.equal(e.open, false);
  assert.equal(e.allowStudents, false);
  assert.equal(e.activePage, e.pages[0].id);
});

test("abrir, cerrar y permitir estudiantes", () => {
  let e = aplicarMensaje(estadoInicial(), { t: "pizarra:open" });
  assert.equal(e.open, true);
  e = aplicarMensaje(e, { t: "pizarra:allow-students", allow: true });
  assert.equal(e.allowStudents, true);
  e = aplicarMensaje(e, { t: "pizarra:close" });
  assert.equal(e.open, false);
});

test("agregar, editar y borrar ítems (trazo y texto)", () => {
  let e = estadoInicial();
  e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: "p1", item: trazo("a") });
  e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: "p1", item: texto("b") });
  e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: "p1", item: texto("b") }); // duplicado ignorado
  assert.equal(e.pages[0].items.length, 2);
  e = aplicarMensaje(e, { t: "pizarra:item-update", pageId: "p1", item: texto("b", { text: "She is working", x: 0.3 }) });
  assert.equal(e.pages[0].items[1].text, "She is working");
  assert.equal(e.pages[0].items[1].x, 0.3);
  e = aplicarMensaje(e, { t: "pizarra:item-delete", pageId: "p1", itemId: "a" });
  assert.deepEqual(e.pages[0].items.map((i) => i.id), ["b"]);
});

test("deshacer: quita lo agregado y restaura lo borrado o editado en su lugar", () => {
  let e = estadoInicial();
  for (const id of ["a", "b", "c"]) e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: "p1", item: texto(id) });
  e = aplicarMensaje(e, { t: "pizarra:undo", pageId: "p1", itemId: "c", prev: null, index: 2 });
  assert.deepEqual(e.pages[0].items.map((i) => i.id), ["a", "b"]);
  e = aplicarMensaje(e, { t: "pizarra:undo", pageId: "p1", itemId: "a", prev: texto("a"), index: 0 });
  assert.deepEqual(e.pages[0].items.map((i) => i.id), ["a", "b"]);
  e = aplicarMensaje(e, { t: "pizarra:item-delete", pageId: "p1", itemId: "a" });
  e = aplicarMensaje(e, { t: "pizarra:undo", pageId: "p1", itemId: "a", prev: texto("a", { text: "antes" }), index: 0 });
  assert.equal(e.pages[0].items[0].text, "antes");
});

test("hojas: nueva hoja, cambiar, limpiar solo la hoja indicada", () => {
  let e = estadoInicial();
  e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: "p1", item: trazo("a") });
  e = aplicarMensaje(e, { t: "pizarra:page-add", pageId: "p2" });
  assert.equal(e.pages.length, 2);
  assert.equal(e.activePage, "p2");
  e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: "p2", item: trazo("b") });
  e = aplicarMensaje(e, { t: "pizarra:clear", pageId: "p2" });
  assert.equal(e.pages[1].items.length, 0);
  assert.equal(e.pages[0].items.length, 1);
  e = aplicarMensaje(e, { t: "pizarra:page-set", pageId: "p1" });
  assert.equal(e.activePage, "p1");
  const igual = aplicarMensaje(e, { t: "pizarra:page-set", pageId: "no-existe" });
  assert.equal(igual, e);
});

test("permisos: el estudiante no abre, no cambia hojas ni limpia; escribe solo si se permite", () => {
  const e = estadoInicial();
  assert.equal(aceptarMensaje({ t: "pizarra:open" }, false, e), false);
  assert.equal(aceptarMensaje({ t: "pizarra:open" }, true, e), true);
  assert.equal(aceptarMensaje({ t: "pizarra:clear", pageId: "p1" }, false, e), false);
  assert.equal(aceptarMensaje({ t: "pizarra:page-add", pageId: "p2" }, false, e), false);
  const add = { t: "pizarra:item-add", pageId: "p1", item: trazo("a") };
  assert.equal(aceptarMensaje(add, false, e), false);
  assert.equal(aceptarMensaje(add, true, e), true);
  assert.equal(aceptarMensaje(add, false, { ...e, allowStudents: true }), true);
  assert.equal(aceptarMensaje({ t: "pizarra:sync-request" }, false, e), true);
});

test("codificar y decodificar: ida y vuelta, y rechaza mensajes ajenos o mal formados", () => {
  const m = { t: "pizarra:item-add", pageId: "p1", item: texto("b") };
  assert.deepEqual(decodificarMensaje(codificarMensaje(m)), m);
  assert.equal(decodificarMensaje(JSON.stringify({ e: "👏" })), null);
  assert.equal(decodificarMensaje("no json"), null);
  assert.equal(decodificarMensaje(JSON.stringify({ t: "pizarra:item-add", pageId: "p1", item: { id: "x", type: "otro" } })), null);
  const raro = limpiarItem({ ...trazo("z"), points: [-1, 2, 0.5, 0.5], color: "red" });
  assert.equal(raro, null);
  const fuera = limpiarItem({ ...trazo("z"), points: [-1, 2, 0.5, 0.5] });
  assert.deepEqual(fuera.points, [0, 1, 0.5, 0.5]);
});

test("sincronización: un solo mensaje si cabe; se queda la copia más nueva", () => {
  let e = aplicarMensaje(estadoInicial(), { t: "pizarra:open" });
  e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: "p1", item: texto("b") });
  const partes = mensajesSync(e);
  assert.equal(partes.length, 1);
  assert.equal(partes[0].t, "pizarra:sync-state");
  const tarde = aplicarMensaje(estadoInicial(), partes[0]);
  assert.deepEqual(tarde, e);
  // Una copia vieja no pisa la nueva
  assert.equal(aplicarMensaje(e, { t: "pizarra:sync-state", estado: estadoInicial() }), e);
});

test("sincronización grande: se parte por hojas y trozos y se vuelve a unir igual", () => {
  let e = estadoInicial();
  e = aplicarMensaje(e, { t: "pizarra:page-add", pageId: "p2" });
  e = aplicarMensaje(e, { t: "pizarra:page-set", pageId: "p1" });
  for (let k = 0; k < 60; k++) {
    const pts = [];
    for (let i = 0; i < 120; i++) pts.push(Math.random(), Math.random());
    e = aplicarMensaje(e, { t: "pizarra:item-add", pageId: k % 2 ? "p1" : "p2", item: trazo("s" + k, { points: pts }) });
  }
  const partes = mensajesSync(e, 6000);
  assert.ok(partes.length > 1);
  for (const p of partes) assert.ok(new TextEncoder().encode(JSON.stringify(p)).length <= 6000 || p.page.items.length === 1);
  let acc = null, fin = null;
  // Llegan desordenadas
  for (const p of [...partes].reverse()) {
    const r = acumularParte(acc, p);
    acc = r.acc; if (r.estado) fin = r.estado;
  }
  assert.ok(fin);
  assert.deepEqual(fin.pages.map((p) => p.id), e.pages.map((p) => p.id));
  assert.deepEqual(fin.pages.map((p) => p.items.map((i) => i.id)), e.pages.map((p) => p.items.map((i) => i.id)));
  assert.equal(fin.activePage, "p1");
  assert.equal(fin.rev, e.rev);
});

test("borrador: toca un trazo cercano y un texto, no lo lejano", () => {
  const s = trazo("a", { points: [0.1, 0.1, 0.5, 0.1] });
  assert.equal(tocaItem(s, 0.3, 0.105), true);
  assert.equal(tocaItem(s, 0.3, 0.4), false);
  const tx = texto("b", { x: 0.2, y: 0.5, text: "Hello" });
  assert.equal(tocaItem(tx, 0.22, 0.52), true);
  assert.equal(tocaItem(tx, 0.9, 0.9), false);
});

test("simplificar puntos conserva extremos y redondea a 3 decimales", () => {
  const pts = [0.123456, 0.1, 0.1235, 0.1001, 0.1236, 0.1002, 0.5, 0.5];
  const s = simplificarPuntos(pts);
  assert.deepEqual(s.slice(0, 2), [0.123, 0.1]);
  assert.deepEqual(s.slice(-2), [0.5, 0.5]);
  assert.ok(s.length < pts.length);
});
