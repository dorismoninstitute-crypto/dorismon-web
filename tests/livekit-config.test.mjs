// Video 720p HD adaptativo — configuración de LiveKit (node:test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  OPCIONES_SALA_HD, CAPTURA_CAMARA_HD, CAPAS_SIMULCAST_HD, CODEC_VIDEO,
  alturasCapasPublicadas,
} from "../lib/livekitConfig.ts";
import { VideoPresets, ScreenSharePresets, AudioPresets } from "livekit-client";

const leer = (rel) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8").replace(/\r\n/g, "\n");

test("adaptiveStream y dynacast activos", () => {
  assert.equal(OPCIONES_SALA_HD.adaptiveStream, true);
  assert.equal(OPCIONES_SALA_HD.dynacast, true);
});

test("cámara capturada a 720p HD (1280×720, 30 fps)", () => {
  const r = OPCIONES_SALA_HD.videoCaptureDefaults.resolution;
  assert.equal(r.width, 1280);
  assert.equal(r.height, 720);
  assert.equal(r.frameRate, 30);
  assert.deepEqual(r, VideoPresets.h720.resolution);
  assert.equal(CAPTURA_CAMARA_HD, VideoPresets.h720);
});

test("publicación: simulcast con codificación 720p (~1.7 Mbps)", () => {
  const pd = OPCIONES_SALA_HD.publishDefaults;
  assert.equal(pd.simulcast, true);
  assert.equal(pd.videoEncoding.maxBitrate, VideoPresets.h720.encoding.maxBitrate);
  assert.equal(pd.videoEncoding.maxFramerate, 30);
});

test("capas simulcast inferiores: 180p, 360p y 540p (todas por debajo de 720p)", () => {
  const capas = OPCIONES_SALA_HD.publishDefaults.videoSimulcastLayers;
  assert.deepEqual(capas.map((p) => p.height), [180, 360, 540]);
  assert.deepEqual(CAPAS_SIMULCAST_HD, [VideoPresets.h180, VideoPresets.h360, VideoPresets.h540]);
  for (const c of capas) assert.ok(c.height < 720);
  assert.deepEqual(alturasCapasPublicadas(), [180, 360, 540, 720]);
});

test("códec VP8 (compatible con Safari de iPhone, Android y escritorio)", () => {
  assert.equal(OPCIONES_SALA_HD.publishDefaults.videoCodec, "vp8");
  assert.equal(CODEC_VIDEO, "vp8");
});

test("audio para voz con cancelación de eco, supresión de ruido y ganancia automática", () => {
  const pd = OPCIONES_SALA_HD.publishDefaults;
  assert.equal(pd.audioPreset.maxBitrate, AudioPresets.speech.maxBitrate);
  assert.equal(pd.dtx, true);
  assert.equal(pd.red, true);
  const ac = OPCIONES_SALA_HD.audioCaptureDefaults;
  assert.equal(ac.echoCancellation, true);
  assert.equal(ac.noiseSuppression, true);
  assert.equal(ac.autoGainControl, true);
});

test("pantalla compartida se mantiene a 720p 15 fps", () => {
  assert.equal(
    OPCIONES_SALA_HD.publishDefaults.screenShareEncoding.maxBitrate,
    ScreenSharePresets.h720fps15.encoding.maxBitrate,
  );
});

test("CallProvider usa la configuración HD de lib/livekitConfig", () => {
  const cp = leer("components/CallProvider.tsx");
  assert.match(cp, /options=\{OPCIONES_SALA\}/);
  assert.match(cp, /OPCIONES_SALA_HD as OPCIONES_SALA } from "@\/lib\/livekitConfig"/);
});

test("la sala no cambia: pizarra, ventana flotante y controles siguen montados", () => {
  const cp = leer("components/CallProvider.tsx");
  for (const t of ["<LiveKitRoom", "<VentanaFlotanteCompartir", "<SoloAudioProvider>", "<PreEntrada"]) {
    assert.ok(cp.includes(t), t);
  }
  assert.match(cp, /Pizarra/);
});
