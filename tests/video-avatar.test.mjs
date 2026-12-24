// Fotos de perfil en la videollamada con la cámara apagada (node:test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  ATRIBUTO_AVATAR, urlFotoSegura, avatarDesdeMetadata, avatarDeParticipante,
  inicialesDe, participanteDeCuadro,
} from "../lib/videoAvatar.ts";

const leer = (rel) => readFileSync(fileURLToPath(new URL("../" + rel, import.meta.url)), "utf8");
const FOTO = "https://res.cloudinary.com/dorismon/image/upload/dorismon/avatars/ana.jpg";

test("urlFotoSegura acepta solo http(s)", () => {
  assert.equal(urlFotoSegura(FOTO), FOTO);
  assert.equal(urlFotoSegura("  http://ejemplo.test/a.png "), "http://ejemplo.test/a.png");
  for (const malo of [null, undefined, "", "   ", 42, "javascript:alert(1)", "data:image/png;base64,AAAA",
    "/avatars/a.jpg", "ftp://x.test/a.jpg", "https://", "https://x.test/a b.jpg", 'https://x.test/"onerror=']) {
    assert.equal(urlFotoSegura(malo), null, String(malo));
  }
  assert.equal(urlFotoSegura("https://x.test/" + "a".repeat(2100)), null);
});

test("avatarDesdeMetadata lee JSON y respeta el metadata plano de siempre", () => {
  assert.equal(avatarDesdeMetadata("teacher"), null);
  assert.equal(avatarDesdeMetadata("student"), null);
  assert.equal(avatarDesdeMetadata(""), null);
  assert.equal(avatarDesdeMetadata("{no json"), null);
  assert.equal(avatarDesdeMetadata(JSON.stringify({ role: "teacher", avatar_url: FOTO })), FOTO);
  assert.equal(avatarDesdeMetadata(JSON.stringify({ role: "student", avatar_url: null })), null);
  assert.equal(avatarDesdeMetadata(JSON.stringify({ avatar_url: "javascript:alert(1)" })), null);
  assert.equal(avatarDesdeMetadata("[1,2]"), null);
});

test("avatarDeParticipante: atributo firmado, luego metadata JSON, si no null (iniciales)", () => {
  assert.equal(avatarDeParticipante({ attributes: { [ATRIBUTO_AVATAR]: FOTO }, metadata: "student" }), FOTO);
  assert.equal(avatarDeParticipante({ attributes: { "dorismon.mano": "123" }, metadata: "teacher" }), null);
  assert.equal(avatarDeParticipante({ attributes: {}, metadata: JSON.stringify({ avatar_url: FOTO }) }), FOTO);
  assert.equal(avatarDeParticipante({ attributes: { [ATRIBUTO_AVATAR]: "data:image/png;base64,AA" }, metadata: "student" }), null);
  assert.equal(avatarDeParticipante(null), null);
  assert.equal(avatarDeParticipante({}), null);
});

test("inicialesDe", () => {
  assert.equal(inicialesDe("Ana María Pérez"), "AM");
  assert.equal(inicialesDe("luis"), "L");
  assert.equal(inicialesDe(""), "?");
  assert.equal(inicialesDe(null), "?");
});

test("participanteDeCuadro identifica el cuadro propio, por nombre y sin confundir nombres repetidos", () => {
  const yo = { identity: "u1", name: "Luis", isLocal: true };
  const ana = { identity: "u2", name: "Ana", isLocal: false };
  const sinNombre = { identity: "u3", name: "", isLocal: false };
  const lista = [yo, ana, sinNombre];
  assert.equal(participanteDeCuadro({ local: true, etiqueta: "Luis" }, lista), yo);
  assert.equal(participanteDeCuadro({ local: false, etiqueta: "Ana" }, lista), ana);
  assert.equal(participanteDeCuadro({ local: false, etiqueta: "u3" }, lista), sinNombre);
  assert.equal(participanteDeCuadro({ local: false, etiqueta: "Nadie" }, lista), null);
  const repetidos = [yo, ana, { identity: "u4", name: "Ana", isLocal: false }];
  assert.equal(participanteDeCuadro({ local: false, etiqueta: "Ana" }, repetidos), null);
});

test("la sala, la vista previa y la ventana flotante muestran la foto con la cámara apagada", () => {
  assert.match(leer("components/CallProvider.tsx"), /<FotosCamaraApagada \/>/);
  assert.match(leer("components/CallProvider.tsx"), /avatarUrl=\{datos\.avatar_url\}/);
  assert.match(leer("components/FotosCamaraApagada.tsx"), /lk-participant-placeholder/);
  assert.match(leer("components/PreEntrada.tsx"), /data-previa-camara-apagada/);
  assert.match(leer("components/VentanaFlotanteCompartir.tsx"), /avatarDeParticipante\(participante\)/);
  assert.match(leer("components/FotoVideo.tsx"), /onError=\{\(\) => setFallo\(true\)\}/);
  // metadata "teacher" sigue siendo la marca del moderador (no se toca)
  assert.match(leer("components/PizarraClase.tsx"), /\(p\?\.metadata \|\| ""\) === "teacher"/);
});
