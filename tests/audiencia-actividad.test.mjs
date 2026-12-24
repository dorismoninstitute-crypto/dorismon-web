import { test } from "node:test";
import assert from "node:assert/strict";
import { filtrarEstudiantes, normalizarBusqueda } from "../lib/adminUsuarios.ts";
import { insigniaAudiencia, estudiantesParaEnviar } from "../lib/audienciaActividad.ts";

test("buscador de estudiantes ignora tildes y mayúsculas", () => {
  const lista = [
    { student_id: "1", full_name: "Ana Beltré", email: "ana@dorismon.do" },
    { student_id: "2", full_name: "José MUÑOZ", email: "jose@dorismon.do" },
  ];
  assert.equal(normalizarBusqueda("Beltré"), "beltre");
  assert.deepEqual(filtrarEstudiantes(lista, "beltre").map((e) => e.student_id), ["1"]);
  assert.deepEqual(filtrarEstudiantes(lista, "ANA BEL").map((e) => e.student_id), ["1"]);
  assert.deepEqual(filtrarEstudiantes(lista, "munoz").map((e) => e.student_id), ["2"]);
  assert.deepEqual(filtrarEstudiantes(lista, "jose@").map((e) => e.student_id), ["2"]);
});

test("insignias de audiencia", () => {
  assert.deepEqual(insigniaAudiencia({ audience_type: "students", audience_label: "Solo para Ana Beltré", audience_students: [{ full_name: "Ana Beltré" }] }),
    { tipo: "students", texto: "Solo para Ana Beltré", icono: "👤" });
  assert.equal(insigniaAudiencia({ audience_type: "students", audience_label: "Para 2 estudiantes", audience_students: [{}, {}] }).texto, "2 estudiantes");
  assert.equal(insigniaAudiencia({ audience_type: "series", audience_label: "Grupo B1 Mañana", series_id: "g" }).texto, "Grupo B1 Mañana");
  assert.equal(insigniaAudiencia({ series_id: "g" }).tipo, "series");
  assert.equal(insigniaAudiencia({}).texto, "Todo el nivel");
});

test("student_ids solo se envían en modo individual", () => {
  assert.equal(estudiantesParaEnviar({ audience_kind: "teacher", student_ids: ["1"] }), undefined);
  assert.deepEqual(estudiantesParaEnviar({ audience_kind: "students", student_ids: ["1", "1", "2"] }), ["1", "2"]);
});
