import test from 'node:test';
import assert from 'node:assert/strict';

// Estas dos librerías UMD esperan los objetos globales del navegador al importarse.
globalThis.window = globalThis;
globalThis.self = globalThis;

test('HLS, MPEG-TS y QR se cargan desde dependencias locales', async () => {
  const { ensureHls, ensureMpegts, ensureQrcode } = await import('../../src/services/mediaLibraries.js');
  const Hls = await ensureHls();
  const mpegts = await ensureMpegts();
  const qrcode = await ensureQrcode();
  assert.equal(typeof Hls.isSupported, 'function');
  assert.equal(typeof mpegts.createPlayer, 'function');
  assert.equal(typeof qrcode, 'function');
});
