import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validarArchivoMaterial, tipoMaterialDeArchivo, formatoTamano, leerMetaMaterial, urlDescarga,
} from "../lib/materialesArchivo.ts";

test("valida tipos y tamaño de archivo", () => {
  assert.equal(validarArchivoMaterial({ name: "Guía.pdf", size: 1000 }), null);
  assert.equal(validarArchivoMaterial({ name: "clase.DOCX", size: 1000 }), null);
  assert.equal(validarArchivoMaterial({ name: "audio.m4a", size: 1000 }), null);
  assert.match(validarArchivoMaterial({ name: "virus.exe", size: 10 }), /no permitido/);
  assert.match(validarArchivoMaterial({ name: "vacio.pdf", size: 0 }), /vacío/);
  assert.match(validarArchivoMaterial({ name: "grande.pdf", size: 21 * 1024 * 1024 }), /máximo son 20 MB/);
  assert.equal(validarArchivoMaterial({ name: "justo.pdf", size: 20 * 1024 * 1024 }), null);
});

test("tipo de material según extensión", () => {
  assert.equal(tipoMaterialDeArchivo("a.pdf"), "pdf");
  assert.equal(tipoMaterialDeArchivo("a.PNG"), "image");
  assert.equal(tipoMaterialDeArchivo("a.pptx"), "document");
  assert.equal(tipoMaterialDeArchivo("a.wav"), "audio");
});

test("lee nombre y tamaño del fragmento; los enlaces siguen igual", () => {
  const m = leerMetaMaterial({ url: "https://res.cloudinary.com/d/image/upload/v1/dorismon/materials/guia_ab12.pdf#dm_name=Gu%C3%ADa%20%C3%B1.pdf&dm_size=1258291" });
  assert.equal(m.esArchivo, true);
  assert.equal(m.nombre, "Guía ñ.pdf");
  assert.equal(m.tamano, 1258291);
  assert.equal(m.urlLimpia, "https://res.cloudinary.com/d/image/upload/v1/dorismon/materials/guia_ab12.pdf");
  const e = leerMetaMaterial({ url: "https://youtu.be/abc#t=10" });
  assert.equal(e.esArchivo, false);
  assert.equal(e.urlLimpia, "https://youtu.be/abc#t=10");
  // si el servidor ya manda file_name, se respeta
  assert.equal(leerMetaMaterial({ url: "https://x/y", file_name: "z.pdf", is_upload: true }).nombre, "z.pdf");
});

test("enlace de descarga y tamaño legible", () => {
  assert.equal(
    urlDescarga("https://res.cloudinary.com/d/raw/upload/v1/dorismon/materials/guia_ab12.docx", "Guía 1.docx"),
    "https://res.cloudinary.com/d/raw/upload/fl_attachment:Gu_a_1/v1/dorismon/materials/guia_ab12.docx",
  );
  assert.equal(urlDescarga("https://drive.google.com/x", "a.pdf"), "https://drive.google.com/x");
  assert.equal(formatoTamano(1258291), "1,2 MB");
  assert.equal(formatoTamano(2048), "2 KB");
});
