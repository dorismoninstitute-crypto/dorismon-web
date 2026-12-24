import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_API_URL = "https://api.dorismon.com/";
const { formatearFechaCertificado, urlPdfCertificado, enlaceVerificacionCertificado } = await import("../lib/certificado.ts");

test("la fecha solo-día no se corre un día por zona horaria (RD = UTC-4)", () => {
  const tzOriginal = process.env.TZ;
  for (const tz of ["America/Santo_Domingo", "America/New_York", "UTC", "Asia/Tokyo"]) {
    process.env.TZ = tz;
    assert.equal(formatearFechaCertificado("2026-12-24"), "24 de diciembre de 2026", tz);
    assert.equal(formatearFechaCertificado("2026-01-01"), "1 de enero de 2026", tz);
    assert.equal(formatearFechaCertificado("2026-12-24", { corta: true }), "24/12/2026", tz);
  }
  process.env.TZ = tzOriginal;
});

test("acepta ISO con hora y valores vacíos", () => {
  assert.equal(formatearFechaCertificado("2026-12-24T00:00:00"), "24 de diciembre de 2026");
  assert.equal(formatearFechaCertificado(""), "");
  assert.equal(formatearFechaCertificado(null), "");
});

test("la URL del PDF apunta al endpoint público del API", () => {
  assert.equal(urlPdfCertificado("K7QM2PXA9B3C"), "https://api.dorismon.com/certificate/K7QM2PXA9B3C/pdf");
  assert.equal(urlPdfCertificado(" K7QM2PXA9B3C ", { inline: true }), "https://api.dorismon.com/certificate/K7QM2PXA9B3C/pdf?inline=1");
});

test("el enlace impreso de verificación usa la ruta real", () => {
  assert.equal(enlaceVerificacionCertificado("ABC123"), "dorismon.com/certificate/ABC123");
});
