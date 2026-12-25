import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanUrl, esc, hash, host, norm } from '../../src/utils/text.js';

test('esc neutraliza HTML sin modificar texto seguro', () => {
  assert.equal(esc('<img src=x onerror="x">'), '&lt;img src=x onerror=&quot;x&quot;&gt;');
  assert.equal(esc('Radio & Música'), 'Radio &amp; Música');
});

test('norm unifica mayúsculas, acentos y espacios', () => {
  assert.equal(norm('  MÚSICA   Española '), 'musica espanola');
});

test('cleanUrl y host validan las direcciones', () => {
  assert.equal(cleanUrl('//radio.example/live'), 'https://radio.example/live');
  assert.equal(cleanUrl('javascript:alert(1)'), '');
  assert.equal(host('https://www.radio.example/live'), 'radio.example');
});

test('hash es estable', () => {
  assert.equal(hash('radio'), hash('radio'));
});
