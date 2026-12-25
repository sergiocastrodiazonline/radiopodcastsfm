export const PLAYLIST_FORMATS = ['csv', 'xml', 'json', 'm3u', 'm3u8', 'pls', 'txt', 'xspf', 'ttl'];
export const PLAYLIST_ACCEPT = '.csv,.xml,.json,.m3u,.m3u8,.pls,.txt,.xspf,.ttl,text/csv,text/xml,application/xml,application/json,audio/x-mpegurl,application/vnd.apple.mpegurl,audio/x-scpls,application/xspf+xml,text/turtle,text/plain';
const EXT = /\.(csv|xml|json|m3u8?|pls|txt|xspf|ttl)$/i;
const HTTP = /^https?:\/\/\S+$/i;
const trim = value => String(value ?? '').trim();
const clean = value => trim(value).replace(/[\r\n\0]+/g, ' ');
const xml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const literal = value => JSON.stringify(String(value ?? ''));
const validUrl = value => { const u = trim(value).replace(/[<>)\]},;]+$/g, ''); return HTTP.test(u) ? u : ''; };
export const isPlaylistFile = name => EXT.test(String(name || ''));

function entry(raw = {}, index = 0) {
  const value = (...keys) => {
    for (const key of keys) {
      const found = Object.keys(raw).find(k => k.toLowerCase().replace(/[_\-.\s]/g, '') === key);
      if (found && trim(raw[found])) return Array.isArray(raw[found]) ? raw[found].join('|') : trim(raw[found]);
    }
    return '';
  };
  const stream = validUrl(value('stream', 'streamurl', 'url', 'urlresolved', 'location', 'src', 'enlace', 'link', 's', 'file'));
  if (!stream) return null;
  return {
    nombre: clean(value('nombre', 'name', 'title', 'titulo', 'station', 'radio', 'n', 'tvgname')) || `Canal ${index + 1}`,
    stream,
    tvgId: clean(value('tvgid', 'channelid', 'xmltvid')),
    pais: clean(value('pais', 'country', 'p')),
    ciudad: clean(value('ciudad', 'city', 'c')),
    web: validUrl(value('web', 'website', 'homepage', 'w')),
    grupo: clean(value('grupo', 'grouptitle', 'group', 'categoria', 'category')),
    logo: validUrl(value('logo', 'tvglogo', 'image', 'icon', 'favicon')),
    generos: clean(value('generos', 'genres', 'genre', 'tags')),
    latitud: clean(value('latitud', 'latitude', 'lat')),
    longitud: clean(value('longitud', 'longitude', 'long', 'lng', 'lon')),
    ua: clean(value('ua', 'useragent', 'httpuseragent')),
    ref: clean(value('ref', 'referer', 'referrer', 'httpreferrer')),
  };
}

function finish(rows) {
  const seen = new Set(), out = [];
  rows.forEach((raw, index) => {
    const item = entry(raw, index);
    if (!item || seen.has(item.stream)) return;
    seen.add(item.stream); out.push(item);
  });
  if (!out.length) throw new Error('no contiene enlaces HTTP/HTTPS válidos');
  return out;
}

function attributes(text) {
  const out = {};
  for (const match of String(text || '').matchAll(/([\w\-.]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s",]+))/g)) {
    out[match[1].toLowerCase().replace(/[_\-.\s]/g, '')] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return out;
}

function parseM3u(text) {
  const rows = [];
  let current = null, options = {};
  const extinf = left => {
    let quote = '';
    for (let i = 0; i < left.length; i++) {
      const char = left[i];
      if (quote) { if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
      else if (char === ',') return [left.slice(0, i), left.slice(i + 1)];
    }
    return [left, ''];
  };
  for (const line of text.split(/\r?\n/)) {
    const value = line.trim();
    if (!value) continue;
    if (/^#EXTINF:/i.test(value)) {
      const [info, title] = extinf(value.slice(8));
      current = { ...attributes(info), nombre: title.trim() };
      options = {};
    } else if (/^#EXTGRP:/i.test(value) && current) current.grupo = value.slice(8).trim();
    else if (/^#EXTVLCOPT:/i.test(value) && current) {
      const pos = value.indexOf('=');
      if (pos > 0) options[value.slice(11, pos).trim().toLowerCase()] = value.slice(pos + 1).trim();
    } else if (!value.startsWith('#') && current) {
      const url = value.split('|')[0];
      rows.push({ ...current, stream: url, ua: options['http-user-agent'] || '', ref: options['http-referrer'] || options['http-referer'] || '' });
      current = null; options = {};
    }
  }
  return rows;
}

function parsePls(text) {
  const files = {}, titles = {};
  for (const line of text.split(/\r?\n/)) {
    let match = line.trim().match(/^File(\d+)\s*=\s*(.+)$/i);
    if (match) files[match[1]] = match[2].trim();
    match = line.trim().match(/^Title(\d+)\s*=\s*(.+)$/i);
    if (match) titles[match[1]] = match[2].trim();
  }
  return Object.entries(files).map(([index, stream]) => ({ stream, nombre: titles[index] || '' }));
}

function child(node, names) {
  for (const child of node.children || []) {
    if (names.includes(child.localName.toLowerCase())) return child.textContent.trim();
  }
  return '';
}
function descendant(node, names) {
  const found = [...node.getElementsByTagName('*')].find(child => names.includes(child.localName.toLowerCase()));
  return found ? found.textContent.trim() : '';
}

function xmlDocument(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('XML no válido');
  return doc;
}

function parseXml(text) {
  const doc = xmlDocument(text);
  if (doc.documentElement.localName.toLowerCase() === 'playlist' && doc.getElementsByTagNameNS('*', 'trackList').length) {
    return [...doc.getElementsByTagNameNS('*', 'track')].map(node => ({
      stream: child(node, ['location']), nombre: child(node, ['title', 'name']),
      pais: child(node, ['country']), ciudad: child(node, ['city']), web: child(node, ['info']),
      grupo: descendant(node, ['group', 'category']), logo: child(node, ['image']), generos: child(node, ['genre']),
    }));
  }
  const names = ['station', 'radio', 'channel', 'canal', 'item', 'entry', 'link'];
  const nodes = [...doc.getElementsByTagName('*')].filter(node => names.includes(node.localName.toLowerCase()));
  return nodes.map(node => ({
    stream: child(node, ['stream', 'url', 'location', 'src', 'enlace']) || node.getAttribute('stream') || node.getAttribute('url') || node.getAttribute('href') || [...node.children].find(x => x.localName.toLowerCase() === 'enclosure')?.getAttribute('url') || (node.localName.toLowerCase() === 'link' ? node.textContent.trim() : ''),
    nombre: child(node, ['nombre', 'name', 'title', 'titulo']) || node.getAttribute('name') || node.getAttribute('title'),
    tvgId: child(node, ['tvgId', 'tvg-id', 'channelId']) || node.getAttribute('tvg-id') || node.getAttribute('tvgId'),
    ua: child(node, ['ua', 'user-agent']), ref: child(node, ['ref', 'referer', 'referrer']),
    pais: child(node, ['pais', 'country']), ciudad: child(node, ['ciudad', 'city']), web: child(node, ['web', 'website', 'homepage']),
    grupo: child(node, ['grupo', 'group', 'categoria', 'category']), logo: child(node, ['logo', 'image', 'icon']), generos: child(node, ['generos', 'genre', 'tags']),
    latitud: child(node, ['latitud', 'latitude', 'lat']), longitud: child(node, ['longitud', 'longitude', 'lng', 'lon']),
  }));
}

function delimited(text, delimiter) {
  const rows = []; let row = [], cell = '', quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell); if (row.some(x => x.trim())) rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  row.push(cell); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const delimiter = [';', '\t', '|', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = delimited(text, delimiter);
  if (!rows.length) return [];
  const keys = rows[0].map(x => x.trim());
  const header = keys.some(key => /^(nombre|name|title|stream|url|location|link|enlace)$/i.test(key));
  if (!header) return rows.map(row => ({ nombre: row[0], stream: row.find(value => validUrl(value)) || row[1] }));
  return rows.slice(1).map(row => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? ''])));
}

function parseJson(text) {
  const data = JSON.parse(text);
  const rows = Array.isArray(data) ? data : data?.emisoras || data?.stations || data?.radios || data?.canales || data?.channels || data?.items || data?.tracks || (data && typeof data === 'object' ? [data] : []);
  return rows.filter(row => row && typeof row === 'object');
}

function parseTtl(text) {
  const body = text.replace(/^\s*(?:@prefix|prefix|@base|base)\b.*$/gim, '');
  return body.split(/\.\s*(?=<|$)/m).map(block => {
    const subject = block.match(/<([^>]+)>/)?.[1] || '';
    const raw = { stream: subject };
    const predicate = /(?:<[^>]*[/#](\w+)>|[\w-]+:(\w+))\s+(?:"((?:\\.|[^"\\])*)"|<([^>]+)>)/g;
    for (const match of block.matchAll(predicate)) raw[match[1] || match[2]] = match[3] !== undefined ? JSON.parse(`"${match[3]}"`) : match[4];
    return raw;
  }).filter(row => row.stream);
}

function parseTxt(text) {
  const rows = []; let pending = '';
  for (const line of text.split(/\r?\n/)) {
    const value = line.trim();
    if (!value || value.startsWith('#')) continue;
    const urls = value.match(/https?:\/\/[^\s<>"']+/gi) || [];
    if (!urls.length) { pending = value; continue; }
    for (const url of urls) {
      const pos = value.indexOf(url), before = value.slice(0, pos).replace(/[|\t,;\-–—:]+$/, '').trim();
      rows.push({ nombre: before || pending, stream: url }); pending = '';
    }
  }
  return rows;
}

export function parsePlaylist(text, filename = 'lista.txt') {
  const source = String(text ?? '').replace(/^\uFEFF/, '').trim();
  if (!source) throw new Error('el archivo está vacío');
  const ext = filename.match(EXT)?.[1].toLowerCase() || '';
  let rows;
  if (ext === 'json' || /^\{/.test(source) || /^\[\s*\{/.test(source)) rows = parseJson(source);
  else if (/^#EXTM3U/i.test(source) || /#EXTINF:/i.test(source)) rows = parseM3u(source);
  else if (/^\[playlist\]/i.test(source)) rows = parsePls(source);
  else if (ext === 'xspf' || /^<(?:\?xml|playlist)/i.test(source)) rows = parseXml(source);
  else if (ext === 'xml' || /^</.test(source) && !/@prefix|prefix\s+\w*:/i.test(source)) rows = parseXml(source);
  else if (ext === 'ttl' || /@prefix|prefix\s+\w*:/i.test(source)) rows = parseTtl(source);
  else if (ext === 'csv') rows = parseCsv(source);
  else if (ext === 'pls') rows = parsePls(source);
  else rows = ext === 'txt' || ext === 'm3u' || ext === 'm3u8' ? parseTxt(source) : parseCsv(source);
  return finish(rows);
}

export function entriesToM3u(entries) {
  const lines = ['#EXTM3U'];
  for (const item of entries) {
    const attr = value => clean(value).replace(/"/g, "'");
    const attrs = [`tvg-name="${attr(item.nombre)}"`];
    if (item.tvgId) attrs.push(`tvg-id="${attr(item.tvgId)}"`);
    if (item.pais) attrs.push(`tvg-country="${attr(item.pais)}"`);
    if (item.logo) attrs.push(`tvg-logo="${attr(item.logo)}"`);
    if (item.grupo) attrs.push(`group-title="${attr(item.grupo)}"`);
    lines.push(`#EXTINF:-1 ${attrs.join(' ')},${clean(item.nombre)}`);
    if (item.ua) lines.push(`#EXTVLCOPT:http-user-agent=${clean(item.ua)}`);
    if (item.ref) lines.push(`#EXTVLCOPT:http-referrer=${clean(item.ref)}`);
    lines.push(item.stream);
  }
  return lines.join('\r\n');
}

function normalizeForExport(entries) {
  return entries.map((item, index) => entry(item, index)).filter(Boolean);
}

export function serializePlaylist(entries, format, name = 'Mi Radio FM') {
  const items = normalizeForExport(entries);
  if (!items.length) throw new Error('no hay enlaces válidos para exportar');
  const fmt = String(format).toLowerCase();
  if (!PLAYLIST_FORMATS.includes(fmt)) throw new Error('formato no admitido');
  const crlf = rows => rows.join('\r\n');
  if (fmt === 'json') return { extension: 'json', mime: 'application/json;charset=utf-8', content: JSON.stringify({ app: 'Mi Radio FM', tipo: 'lista', version: 1, nombre: name, total: items.length, emisoras: items }, null, 2) };
  if (fmt === 'm3u' || fmt === 'm3u8') return { extension: fmt, mime: fmt === 'm3u8' ? 'application/vnd.apple.mpegurl;charset=utf-8' : 'audio/x-mpegurl;charset=utf-8', content: entriesToM3u(items) };
  if (fmt === 'pls') return { extension: fmt, mime: 'audio/x-scpls;charset=utf-8', content: crlf(['[playlist]', ...items.flatMap((item, i) => [`File${i + 1}=${item.stream}`, `Title${i + 1}=${clean(item.nombre)}`, `Length${i + 1}=-1`]), `NumberOfEntries=${items.length}`, 'Version=2']) };
  if (fmt === 'txt') return { extension: fmt, mime: 'text/plain;charset=utf-8', content: crlf(items.map(item => `${clean(item.nombre)} | ${item.stream}`)) };
  if (fmt === 'csv') {
    const keys = ['nombre', 'stream', 'tvgId', 'pais', 'ciudad', 'web', 'grupo', 'logo', 'generos', 'latitud', 'longitud', 'ua', 'ref'];
    const quote = value => { const text = String(value ?? ''); return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
    return { extension: fmt, mime: 'text/csv;charset=utf-8', content: '\uFEFF' + crlf([keys.join(','), ...items.map(item => keys.map(key => quote(item[key])).join(','))]) };
  }
  if (fmt === 'xspf') return { extension: fmt, mime: 'application/xspf+xml;charset=utf-8', content: `<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/"><title>${xml(name)}</title><trackList>${items.map(item => `<track><location>${xml(item.stream)}</location><title>${xml(item.nombre)}</title>${item.web ? `<info>${xml(item.web)}</info>` : ''}${item.logo ? `<image>${xml(item.logo)}</image>` : ''}${item.grupo ? `<extension><group>${xml(item.grupo)}</group></extension>` : ''}</track>`).join('')}</trackList></playlist>` };
  if (fmt === 'xml') return { extension: fmt, mime: 'application/xml;charset=utf-8', content: `<?xml version="1.0" encoding="UTF-8"?>\n<playlist><name>${xml(name)}</name>${items.map(item => `<station><name>${xml(item.nombre)}</name><stream>${xml(item.stream)}</stream>${['tvgId', 'pais', 'ciudad', 'web', 'grupo', 'logo', 'generos', 'latitud', 'longitud', 'ua', 'ref'].map(key => item[key] ? `<${key}>${xml(item[key])}</${key}>` : '').join('')}</station>`).join('')}</playlist>` };
  const predicates = { tvgId: 'tvgId', pais: 'pais', ciudad: 'ciudad', web: 'web', grupo: 'grupo', logo: 'logo', generos: 'generos', ua: 'ua', ref: 'ref' };
  return { extension: 'ttl', mime: 'text/turtle;charset=utf-8', content: `@prefix mi: <https://mi-radio.local/lista#> .\n\n${items.map(item => `<${item.stream.replace(/[>\s]/g, char => encodeURIComponent(char))}>\n  mi:nombre ${literal(item.nombre)} ;\n  mi:stream <${item.stream.replace(/[>\s]/g, char => encodeURIComponent(char))}>${Object.entries(predicates).filter(([key]) => item[key]).map(([key, predicate]) => ` ;\n  mi:${predicate} ${key === 'web' || key === 'logo' ? `<${item[key]}>` : literal(item[key])}`).join('')} .`).join('\n\n')}` };
}
