// INV-17 — Clase privada 1-a-1: el selector de estudiantes se carga paginando
// de a 100 (GET /admin/users rechaza limit > 100 con 422).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  cargarTodosLosUsuarios, ADMIN_USERS_PAGE_LIMIT, ADMIN_USERS_MAX_PAGES,
} from "../lib/adminUsuarios.ts";

function servidorFalso(total, { inactivos = new Set(), desorden = true } = {}) {
  const todos = Array.from({ length: total }, (_, i) => ({
    id: "s" + i,
    full_name: "Estudiante " + String(desorden ? (total - i) : i).padStart(4, "0"),
    email: "e" + i + "@x.do",
    role: "student",
    is_active: !inactivos.has(i),
  }));
  const llamadas = [];
  const fetchPage = async ({ page, limit, role }) => {
    llamadas.push({ page, limit, role });
    if (limit > 100) { const e = new Error("422 Unprocessable Entity"); e.status = 422; throw e; }
    return { items: todos.slice((page - 1) * limit, page * limit), total, page, limit };
  };
  return { fetchPage, llamadas };
}

test("pagina de a 100 y trae todos los estudiantes (250)", async () => {
  const s = servidorFalso(250);
  const r = await cargarTodosLosUsuarios(s.fetchPage, "student");
  assert.equal(r.usuarios.length, 250);
  assert.equal(r.truncado, false);
  assert.deepEqual(s.llamadas.map((c) => c.page), [1, 2, 3]);
  assert.ok(s.llamadas.every((c) => c.limit === 100 && c.role === "student"));
});

test("nunca pide limit > 100 aunque se pase otro valor", async () => {
  const s = servidorFalso(150);
  await cargarTodosLosUsuarios(s.fetchPage, "student", { pageLimit: 500 });
  assert.ok(s.llamadas.length > 0);
  assert.ok(s.llamadas.every((c) => c.limit <= 100));
  assert.equal(ADMIN_USERS_PAGE_LIMIT, 100);
});

test("una sola página si hay 100 o menos", async () => {
  const s = servidorFalso(40);
  const r = await cargarTodosLosUsuarios(s.fetchPage, "student");
  assert.equal(r.usuarios.length, 40);
  assert.equal(s.llamadas.length, 1);
});

test("exactamente 100 y exactamente 200 no piden una página extra", async () => {
  for (const n of [100, 200]) {
    const s = servidorFalso(n);
    const r = await cargarTodosLosUsuarios(s.fetchPage, "student");
    assert.equal(r.usuarios.length, n);
    assert.equal(s.llamadas.length, n / 100);
  }
});

test("filtra inactivos y ordena alfabéticamente", async () => {
  const s = servidorFalso(120, { inactivos: new Set([0, 5, 119]) });
  const r = await cargarTodosLosUsuarios(s.fetchPage, "student");
  assert.equal(r.usuarios.length, 117);
  assert.ok(r.usuarios.every((u) => u.is_active !== false));
  const nombres = r.usuarios.map((u) => u.full_name);
  assert.deepEqual(nombres, [...nombres].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" })));
});

test("respeta el tope de seguridad de páginas", async () => {
  const s = servidorFalso(5000);
  const r = await cargarTodosLosUsuarios(s.fetchPage, "student");
  assert.equal(s.llamadas.length, ADMIN_USERS_MAX_PAGES);
  assert.equal(r.usuarios.length, 1000);
  assert.equal(r.truncado, true);
});

test("propaga el error si la carga falla (no lo silencia)", async () => {
  await assert.rejects(() => cargarTodosLosUsuarios(async () => { throw new Error("network"); }, "student"));
});

test("openPrivate ya no pide limit 500 a adminApi.users", () => {
  const src = fs.readFileSync(new URL("../app/dashboard/admin/sessions/page.tsx", import.meta.url), "utf8");
  assert.ok(!/adminApi\.users\([^)]*limit:\s*(1[0-9]{2,}|[2-9][0-9]{2,}|\d{4,})/.test(src));
  assert.ok(src.includes("cargarTodosLosUsuarios("));
});

test("ninguna pantalla del admin pide limit > 100 a /admin/users", () => {
  const dirs = ["../app", "../components", "../lib"];
  const malos = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(new URL(d + "/", import.meta.url))) {
      const rel = d + "/" + f;
      if (fs.statSync(new URL(rel, import.meta.url)).isDirectory()) walk(rel);
      else if (/\.(tsx?|jsx?)$/.test(f)) {
        const src = fs.readFileSync(new URL(rel, import.meta.url), "utf8");
        for (const m of src.matchAll(/(adminApi\.users\(|\/admin\/users\?)[^\n]*/g)) {
          const lim = m[0].match(/limit[:=]\s*(\d+)/);
          if (lim && Number(lim[1]) > 100) malos.push(rel + ": " + m[0]);
        }
      }
    }
  };
  dirs.forEach(walk);
  assert.deepEqual(malos, []);
});

// Buscador de estudiantes en «Crear clase privada 1-a-1»
const { filtrarEstudiantes, normalizarBusqueda } = await import("../lib/adminUsuarios.ts");
const alumnos = [
  { id: "1", full_name: "Sofía Reyes", email: "sofia.prev@dorismon.do" },
  { id: "2", full_name: "José Núñez", email: "jose.nunez@dorismon.do" },
  { id: "3", full_name: "Ana Beltré", email: "ana.beltre@correo.do" },
  { id: "4", full_name: "Carlos Méndez", email: "carlos.prev@dorismon.do" },
];
const ids = (l) => l.map((x) => x.id);

test("buscador: ignora tildes", () => {
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "sofia")), ["1"]);
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "SOFÍA")), ["1"]);
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "nunez")), ["2"]);
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "beltre")), ["3"]);
  assert.equal(normalizarBusqueda("  José  "), "jose");
});

test("buscador: ignora mayúsculas y busca por nombre", () => {
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "CARLOS")), ["4"]);
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "ana bel")), ["3"]);
});

test("buscador: busca por correo", () => {
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "JOSE.NUNEZ")), ["2"]);
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "correo.do")), ["3"]);
  assert.deepEqual(ids(filtrarEstudiantes(alumnos, "prev@")), ["1", "4"]);
});

test("buscador: vacío devuelve todos y sin coincidencias devuelve []", () => {
  assert.equal(filtrarEstudiantes(alumnos, "   ").length, 4);
  assert.deepEqual(filtrarEstudiantes(alumnos, "zzz"), []);
});

test("clase privada: tiene buscador y limpia la búsqueda al abrir/cerrar", () => {
  const src = fs.readFileSync(new URL("../app/dashboard/admin/sessions/page.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("filtrarEstudiantes(studentsList, privateStudentQuery)"));
  assert.ok(src.includes('placeholder="Buscar por nombre o correo..."'));
  assert.ok((src.match(/setPrivateStudentQuery\(""\)/g) || []).length >= 4);
});
