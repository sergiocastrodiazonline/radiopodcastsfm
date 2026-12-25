import { LS } from './storage.js';

const KEY = 'dataQuality';
const cache = { value: null };
const WSRV_BASE = 'https://wsrv.nl/';

export function getDataQuality() {
  if (cache.value === 'low' || cache.value === 'normal') return cache.value;
  let value = 'normal';
  try { value = LS.get(KEY, 'normal') === 'low' ? 'low' : 'normal'; } catch {}
  cache.value = value;
  return value;
}

export function isDataSaver() {
  return getDataQuality() === 'low';
}

export function setDataQuality(value) {
  const next = value === 'low' ? 'low' : 'normal';
  cache.value = next;
  try { LS.set(KEY, next); } catch {}
  return next;
}

function wsrvImage(source, { w, h, q = 72, fit = 'cover' } = {}) {
  if (!w || !/^https?:\/\//i.test(source)) return source;
  try {
    const parsed = new URL(source);
    if (/(^|\.)wsrv\.nl$/i.test(parsed.hostname)) return source;
    if (/^(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|.*\.local)$/i.test(parsed.hostname)) return source;
    const params = new URLSearchParams({ url: source, w: String(w), output: 'webp', q: String(q), we: '1' });
    if (h) { params.set('h', String(h)); params.set('fit', fit); } else { params.set('fit', 'inside'); }
    return `${WSRV_BASE}?${params.toString()}`;
  } catch { return source; }
}

export function qualityImageUrl(url, kind = '') {
  let value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('//')) value = 'https:' + value;
  const low = isDataSaver();
  if (kind === 'podcast' && low) return '';
  if (!/^https?:\/\//i.test(value)) return value;
  if (low) {
    value = value
      .replace(/\/\d+x\d+bb\.(jpg|jpeg|png|webp)(\?|$)/i, '/100x100bb.$1$2')
      .replace(/(\/thumb\/[^?]*\/)\d+px-/i, (_, prefix) => prefix + '240px-');
  }
  if (kind === 'podcast') return wsrvImage(value, { w: 360, h: 360, q: 72, fit: 'cover' });
  if (kind === 'art') return wsrvImage(value, low ? { w: 180, h: 180, q: 55 } : { w: 420, h: 420, q: 74 });
  if (kind === 'artist') return wsrvImage(value, low ? { w: 160, h: 160, q: 55 } : { w: 300, h: 300, q: 74 });
  if (kind === 'logo') return wsrvImage(value, low ? { w: 64, h: 64, q: 50, fit: 'inside' } : { w: 256, h: 256, q: 78, fit: 'inside' });
  return wsrvImage(value, { w: low ? 260 : 520, q: low ? 55 : 74 });
}
