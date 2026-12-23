// Fluidez de Video Dorismon y ventana flotante al compartir pantalla (node:test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  OPCIONES_SALA, OPCIONES_CAPTURA_PANTALLA, sugerirSoloAudio, calidadDebil,
  debeReconectarSolo, esperaReintento, MAX_REINTENTOS_AUTO,
  soporteVentanaFlotante, textoManos, TAMANO_VENTANA_FLOTANTE,
} from "../lib/videoFluidez.ts";
import { VideoPresets, ScreenSharePresets, AudioPresets } from "livekit-client";

const leer = (rel) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");

test("opciones de sala: adaptiveStream, dynacast y simulcast siguen activos", () => {
  assert.equal(OPCIONES_SALA.adaptiveStream, true);
  assert.equal(OPCIONES_SALA.dynacast, true);
  assert.equal(OPCIONES_SALA.publishDefaults.simulcast, true);
});

test("cámara a 540p (~800 kbps) con capas simulcast 180p y 360p", () => {
  assert.equal(OPCIONES_SALA.videoCaptureDefaults.resolution.height, 540);
  assert.equal(OPCIONES_SALA.publishDefaults.videoEncoding.maxBitrate, VideoPresets.h540.encoding.maxBitrate);
  assert.ok(OPCIONES_SALA.publishDefaults.videoEncoding.maxBitrate <= 800_000);
  assert.deepEqual(
    OPCIONES_SALA.publishDefaults.videoSimulcastLayers.map((p) => p.height),
    [180, 360],
  );
});

test("pantalla compartida a 720p 15 fps (~1.5 Mbps) con prioridad al detalle", () => {
  assert.equal(OPCIONES_SALA.publishDefaults.screenShareEncoding.maxBitrate, ScreenSharePresets.h720fps15.encoding.maxBitrate);
  assert.ok(OPCIONES_SALA.publishDefaults.screenShareEncoding.maxBitrate <= 1_500_000);
  assert.equal(OPCIONES_CAPTURA_PANTALLA.resolution.height, 720);
  assert.equal(OPCIONES_CAPTURA_PANTALLA.contentHint, "detail");
});

test("audio optimizado para voz, con dtx y red", () => {
  assert.equal(OPCIONES_SALA.publishDefaults.audioPreset.maxBitrate, AudioPresets.speech.maxBitrate);
  assert.equal(OPCIONES_SALA.publishDefaults.dtx, true);
  assert.equal(OPCIONES_SALA.publishDefaults.red, true);
});

test("CallProvider usa las opciones nuevas", () => {
  const cp = leer("components/CallProvider.tsx");
  assert.match(cp, /options=\{OPCIONES_SALA\}/);
  assert.doesNotMatch(cp, /const OPCIONES_SALA: RoomOptions = \{ adaptiveStream: true, dynacast: true \}/);
});

test("solo audio: se sugiere tras varios segundos de conexión débil", () => {
  assert.equal(calidadDebil("poor"), true);
  assert.equal(calidadDebil("lost"), true);
  assert.equal(calidadDebil("good"), false);
  const base = { calidad: "poor", segundosDebil: 6, soloAudioActivo: false, descartada: false };
  assert.equal(sugerirSoloAudio(base), true);
  assert.equal(sugerirSoloAudio({ ...base, segundosDebil: 3 }), false);
  assert.equal(sugerirSoloAudio({ ...base, calidad: "excellent" }), false);
  assert.equal(sugerirSoloAudio({ ...base, soloAudioActivo: true }), false);
  assert.equal(sugerirSoloAudio({ ...base, descartada: true }), false);
});

test("solo audio: pausa video remoto sin tocar el audio ni salir", () => {
  const s = leer("components/SoloAudio.tsx");
  assert.match(s, /pub\.kind === Track\.Kind\.Video/);
  assert.match(s, /pub\.setEnabled\(false\)/);
  assert.match(s, /setCameraEnabled\(false\)/);
  assert.doesNotMatch(s, /disconnect\(/);
  assert.doesNotMatch(s, /setMicrophoneEnabled/);
});

test("reconexión automática: solo cortes recuperables y nunca tras salir", () => {
  for (const tipo of ["red", "cerrada", "servidor"]) {
    assert.equal(debeReconectarSolo({ tipoTerminal: tipo, salidaPedida: false, intentos: 0 }), true, tipo);
  }
  for (const tipo of ["retirado", "otro-dispositivo", "finalizada", "rechazado", "fallo-inicial"]) {
    assert.equal(debeReconectarSolo({ tipoTerminal: tipo, salidaPedida: false, intentos: 0 }), false, tipo);
  }
  assert.equal(debeReconectarSolo({ tipoTerminal: "red", salidaPedida: true, intentos: 0 }), false);
  assert.equal(debeReconectarSolo({ tipoTerminal: "red", salidaPedida: false, intentos: MAX_REINTENTOS_AUTO }), false);
  assert.equal(debeReconectarSolo({ tipoTerminal: null, salidaPedida: false, intentos: 0 }), false);
  assert.ok(esperaReintento(0) < esperaReintento(3));
  assert.equal(esperaReintento(99), esperaReintento(3));
});

test("reconexión automática: pide token nuevo a /join y conserva cámara/micrófono", () => {
  const cp = leer("components/CallProvider.tsx");
  assert.match(cp, /volverAEntrarRef\.current\(false, true\)/);
  assert.match(cp, /const previa = conservar \? eleccionRef\.current : null/);
  assert.match(cp, /document\.addEventListener\("visibilitychange", alVolver\)/);
  assert.match(cp, /removeEventListener\("freeze", handler\)/);
  // /join sigue siendo la única vía para un token nuevo
  assert.match(cp, /api\(`\/video\/sessions\/\$\{sessionId\}\/join`/);
});

test("ventana flotante: detecta soporte y degrada con gracia", () => {
  assert.equal(soporteVentanaFlotante({ documentPictureInPicture: { requestWindow() {} } }, {}), "documento");
  assert.equal(soporteVentanaFlotante({}, { pictureInPictureEnabled: true }), "video");
  assert.equal(soporteVentanaFlotante({}, {}), "ninguno");
  assert.equal(soporteVentanaFlotante(undefined, undefined), "ninguno");
  assert.deepEqual(TAMANO_VENTANA_FLOTANTE, { width: 360, height: 320 });
});

test("ventana flotante: aviso de manos levantadas", () => {
  assert.equal(textoManos([]), "");
  assert.equal(textoManos(["Ana"]), "✋ Ana levantó la mano");
  assert.equal(textoManos(["Ana", "Luis"]), "✋ Ana y Luis levantaron la mano");
  assert.equal(textoManos(["Ana", "Luis", "Eva"]), "✋ Ana y 2 más levantaron la mano");
});

test("ventana flotante: contenido pedido y limpieza", () => {
  const v = leer("components/VentanaFlotanteCompartir.tsx");
  for (const t of ["Compartiendo pantalla", "Dejaste de compartir", "Dejar de compartir",
    "Volver a la clase", "Ventana flotante", "track.attach(el)", "createPortal", "requestPictureInPicture"]) {
    assert.ok(v.includes(t), t);
  }
  assert.match(v, /textoManos\(nombresManos\)/);
  assert.match(v, /setScreenShareEnabled\(false\)/);
  assert.match(v, /setMicrophoneEnabled\(!isMicrophoneEnabled\)/);
  const cp = leer("components/CallProvider.tsx");
  assert.match(cp, /<VentanaFlotanteCompartir manos=\{manos\} \/>/);
});
