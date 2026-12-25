/* Motor de consulta de podcasts: DuckDB-Wasm en su propio Web Worker, lectura
   Parquet por HTTP Range, resultados Arrow y caché persistente en OPFS. */

import * as duckdb from '@duckdb/duckdb-wasm';
import duckdb_wasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvp_worker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import duckdb_wasm_eh from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import eh_worker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import { tableFromIPC, tableToIPC } from 'apache-arrow';
import { OPFS } from './opfsCache.js';
import { resolveDataUrl } from './dataSource.js';
import { norm } from '../utils/text.js';

const BUNDLES = {
  mvp: { mainModule: duckdb_wasm, mainWorker: mvp_worker },
  eh: { mainModule: duckdb_wasm_eh, mainWorker: eh_worker },
};

const FILES = {
  main: ['main.parquet', 'podcasts.parquet'],
  details: ['details.parquet', 'podcasts-details.parquet'],
  rank: ['rank.parquet', 'podcasts-rank.parquet'],
  shelves: ['shelves.parquet', 'podcasts-shelves.parquet'],
  meta: ['meta.parquet', 'podcasts-meta.parquet'],
  locations: ['locations.parquet', 'podcasts-locations.parquet'],
  searchCards: ['search-cards.parquet', 'podcasts-search-cards.parquet'],
};

const CARD_FIELDS = ['i', 't', 'a', 'l', 'c', 'e', 'p', 'd', 'o', 'x', 'n', 'k', 'r', 'h', 'f', 'q', 'z'];
const COVER_FIELDS = ['cover', 'u', 'image', 'imageUrl'];
const LOCATION_FIELDS = ['feedId', 'medium', 'title', 'url', 'locale', 'country', 'latlon'];
const DETAIL_FIELDS = ['pid', 's', 'g', 'm'];
const META_CACHE = 'meta-v2.json';
const SEARCH_INDEX_CACHE = 'search-index-v3.bin';
const SEARCH_INDEX_FILE = 'podcasts-search-index.bin';
const QUERY_SCHEMA = 'q2';
const MANIFEST_TTL = 6 * 3600e3;

let statePromise = null;
let dbState = null;
let operationChain = Promise.resolve();
let version = '';
let metaPromise = null;
let metaCache = null;
let locationsCache = null;
let countryCountsCache = null;
let shelfMemVersion = '';
const shelfMem = new Map();
const columnCache = new Map();
const SHELF_MEM_MAX = 18;
function prefersJsReader() {
  try { return typeof matchMedia === 'function' && matchMedia('(max-width: 1023px), (pointer: coarse)').matches; }
  catch { return false; }
}

let fallbackMode = prefersJsReader();
let parquetLibPromise = null;
const fallbackFiles = new Map();

function hashKey(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function cacheFile(cacheTag) {
  return `q-${hashKey(`${QUERY_SCHEMA}|${version || 'v1'}|${cacheTag}`)}.arrow`;
}

function toRows(table) {
  const out = [];
  for (const row of table) {
    const value = row.toJSON();
    const clean = {};
    for (const [key, item] of Object.entries(value)) clean[key] = typeof item === 'bigint' ? Number(item) : item;
    out.push(clean);
  }
  return out;
}

function resetMemory() {
  shelfMem.clear();
  shelfMemVersion = '';
  locationsCache = null;
  countryCountsCache = null;
  columnCache.clear();
  searchCardsLocalPromise = null;
}

/* Lector Parquet en JS (hyparquet) para móviles/iPads donde DuckDB-Wasm no
   arranca: lee solo los grupos de filas necesarios por HTTP Range. */
function parquetColumns(lib, metadata) {
  try {
    const tree = lib.parquetSchema ? lib.parquetSchema(metadata) : null;
    if (tree && Array.isArray(tree.children) && tree.children.length) {
      return tree.children.map(child => child?.element?.name).filter(Boolean);
    }
  } catch {}
  const names = [];
  for (const group of metadata?.row_groups || []) {
    for (const column of group.columns || []) {
      const name = column?.meta_data?.path_in_schema?.[0];
      if (name && !names.includes(name)) names.push(name);
    }
  }
  return names;
}

async function loadParquetLib() {
  if (!parquetLibPromise) {
    parquetLibPromise = Promise.all([import('hyparquet'), import('hyparquet-compressors')])
      .then(([lib, module]) => ({ lib, compressors: module.compressors }))
      .catch(error => { parquetLibPromise = null; throw error; });
  }
  return parquetLibPromise;
}

function fallbackFile(key) {
  if (!fallbackFiles.has(key)) {
    const promise = (async () => {
      const { lib, compressors } = await loadParquetLib();
      const [, fileName] = FILES[key];
      const url = await resolveDataUrl(fileName);
      let raw;
      try {
        raw = await lib.asyncBufferFromUrl({ url });
      } catch (rangeError) {
        const response = await fetch(url);
        if (!response.ok) throw rangeError;
        const buffer = await response.arrayBuffer();
        raw = { byteLength: buffer.byteLength, slice: (start, end) => Promise.resolve(buffer.slice(start, end)) };
      }
      const file = lib.cachedAsyncBuffer ? lib.cachedAsyncBuffer(raw) : raw;
      const metadata = await lib.parquetMetadataAsync(file, { geoparquet: false });
      return { lib, compressors, file, metadata, columns: parquetColumns(lib, metadata) };
    })();
    fallbackFiles.set(key, promise.catch(error => { fallbackFiles.delete(key); throw error; }));
  }
  return fallbackFiles.get(key);
}

function pickColumns(info, wanted) {
  if (!info.columns.length) return wanted;
  const available = new Set(info.columns);
  const picked = wanted.filter(name => available.has(name));
  return picked.length ? picked : undefined;
}

async function readFallbackRows(key, { rowStart, rowEnd, columns } = {}) {
  const info = await fallbackFile(key);
  const options = { file: info.file, metadata: info.metadata, compressors: info.compressors, geoparquet: false };
  if (rowStart != null) options.rowStart = rowStart;
  if (rowEnd != null) options.rowEnd = rowEnd;
  if (columns && columns.length) options.columns = columns;
  const rows = await info.lib.parquetReadObjects(options);
  return Array.isArray(rows) ? rows : [];
}

function groupStatsRange(group, columnName) {
  for (const column of group?.columns || []) {
    if (column?.meta_data?.path_in_schema?.[0] !== columnName) continue;
    const stats = column.meta_data.statistics;
    if (!stats) return null;
    const min = stats.min_value ?? stats.min;
    const max = stats.max_value ?? stats.max;
    if (min == null || max == null) return null;
    return [String(min), String(max)];
  }
  return null;
}

function toCardShape(row) {
  const out = {};
  for (const field of CARD_FIELDS) {
    if (row[field] === undefined) continue;
    out[field] = typeof row[field] === 'bigint' ? Number(row[field]) : row[field];
  }
  const cover = row.cover ?? row.u ?? row.image ?? row.imageUrl;
  if (cover != null) out.cover = cover;
  return out;
}

function mergeRanges(ranges) {
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && last[1] === start) last[1] = end;
    else merged.push([start, end]);
  }
  return merged;
}

async function fallbackShelfRows(shelf, limit) {
  const name = String(shelf);
  const info = await fallbackFile('shelves');
  const columns = pickColumns(info, [...new Set(['shelf', 'pos', ...CARD_FIELDS, ...COVER_FIELDS])]);
  const groups = info.metadata.row_groups || [];
  const ranges = [];
  let cursor = 0;
  let usableStats = true;
  for (const group of groups) {
    const count = Number(group.num_rows) || 0;
    const range = groupStatsRange(group, 'shelf');
    if (!range) usableStats = false;
    if (range && name >= range[0] && name <= range[1]) ranges.push([cursor, cursor + count]);
    cursor += count;
  }
  const selected = usableStats && ranges.length ? mergeRanges(ranges) : (cursor ? [[0, cursor]] : []);
  const rows = [];
  for (const [start, end] of selected) {
    const chunk = await readFallbackRows('shelves', { rowStart: start, rowEnd: end, columns });
    for (const row of chunk) if (String(row.shelf) === name) rows.push(row);
  }
  rows.sort((a, b) => (Number(a.pos) || 0) - (Number(b.pos) || 0));
  return rows.slice(0, Math.max(1, limit)).map(toCardShape);
}

async function fallbackCards({ where = '', params = [], limit = 100, offset = 0 } = {}) {
  const clause = String(where || '').trim().toLowerCase();
  let shelfKey = '';
  if (/^cat\s*=\s*\?$/.test(clause)) shelfKey = 'cat:' + String(params[0] ?? '').toLowerCase();
  else if (/^l\s*=\s*\?$/.test(clause)) shelfKey = 'lang:' + String(params[0] ?? '').toLowerCase();
  if (!shelfKey) return { rows: [], cached: false };
  const rows = await fallbackShelfRows(shelfKey, 1000);
  const start = Math.max(0, Math.floor(Number(offset) || 0));
  const size = Math.max(0, Math.floor(Number(limit) || 0));
  return { rows: rows.slice(start, start + size), cached: false };
}

async function fallbackLocations() {
  const info = await fallbackFile('locations');
  const columns = pickColumns(info, LOCATION_FIELDS);
  const rows = await readFallbackRows('locations', { columns });
  return rows.map(row => {
    const clean = {};
    for (const [key, value] of Object.entries(row)) clean[key] = typeof value === 'bigint' ? Number(value) : value;
    return clean;
  }).sort((a, b) => String(a.feedId ?? '').localeCompare(String(b.feedId ?? '')));
}

async function fallbackCountryCounts() {
  const rows = await fallbackLocations();
  const byCountry = new Map();
  for (const row of rows) {
    const code = String(row.country || '').trim().toUpperCase();
    const feed = String(row.feedId ?? '').trim();
    if (!code || !feed) continue;
    if (!byCountry.has(code)) byCountry.set(code, new Set());
    byCountry.get(code).add(feed);
  }
  const counts = {};
  for (const [code, set] of byCountry) counts[code] = set.size;
  return counts;
}

async function fetchSearchCardsFallback(positions) {
  const wanted = new Set((positions || []).map(value => Number(value)).filter(Number.isFinite));
  if (!wanted.size) return [];
  const info = await fallbackFile('searchCards');
  const columns = pickColumns(info, [...new Set(['pos', ...CARD_FIELDS, ...COVER_FIELDS])]);
  const sorted = [...wanted].sort((a, b) => a - b);
  const ranges = [];
  let cursor = 0;
  for (const group of info.metadata.row_groups || []) {
    const count = Number(group.num_rows) || 0;
    const end = cursor + count;
    const range = groupStatsRange(group, 'pos');
    let needed = true;
    if (range) {
      const min = Number(range[0]), max = Number(range[1]);
      if (Number.isFinite(min) && Number.isFinite(max)) {
        let low = 0, high = sorted.length;
        while (low < high) {
          const mid = (low + high) >> 1;
          if (sorted[mid] < min) low = mid + 1; else high = mid;
        }
        needed = low < sorted.length && sorted[low] <= max;
      }
    }
    if (needed) ranges.push([cursor, end]);
    cursor = end;
  }
  const found = [];
  for (const [start, end] of mergeRanges(ranges)) {
    const chunk = await readFallbackRows('searchCards', { rowStart: start, rowEnd: end, columns });
    for (const row of chunk) {
      const pos = Number(row.pos);
      if (wanted.has(pos)) found.push({ pos, row: toCardShape(row) });
    }
  }
  found.sort((a, b) => a.pos - b.pos);
  return found.map(entry => entry.row);
}

const DUCK_TIMEOUT_MS = 12000;

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DuckDB agotó el tiempo de espera')), ms);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); },
    );
  });
}

async function duckOrFallback(label, primary, fallback) {
  if (!fallbackMode) {
    try { return await withTimeout(Promise.resolve().then(primary), DUCK_TIMEOUT_MS); }
    catch (error) {
      fallbackMode = true;
      console.warn(`[podcasts] DuckDB no disponible (${label}); usando lector Parquet JS`, error);
    }
  }
  return fallback();
}

async function disposeDb() {
  const current = dbState;
  dbState = null;
  statePromise = null;
  if (!current) return;
  try { await current.conn?.close?.(); } catch {}
  try { await current.db?.terminate?.(); } catch {}
}

async function createDb() {
  const bundle = await duckdb.selectBundle(BUNDLES);
  const worker = new Worker(bundle.mainWorker);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  for (const [name, file] of Object.values(FILES)) {
    await db.registerFileURL(name, await resolveDataUrl(file), duckdb.DuckDBDataProtocol.HTTP, false);
  }
  await db.open({
    query: { castBigIntToDouble: true },
    filesystem: { reliableHeadRequests: true, allowFullHTTPReads: false, forceFullHTTPReads: false },
    opfs: { fileHandling: 'manual' },
    useDirectIO: false,
  });
  const conn = await db.connect();
  dbState = { db, conn, worker };
  return dbState;
}

function ensureDb() {
  if (!statePromise) {
    statePromise = createDb().catch(error => {
      statePromise = null;
      dbState = null;
      throw error;
    });
  }
  return statePromise;
}

function enqueue(task) {
  const run = operationChain.then(task, task);
  operationChain = run.catch(() => {});
  return run;
}

async function execute(sql, params) {
  if (fallbackMode) throw new Error('DuckDB no disponible');
  return enqueue(async () => {
    if (fallbackMode) throw new Error('DuckDB no disponible');
    try {
      const { conn } = await ensureDb();
      if (params && params.length) {
        const stmt = await conn.prepare(sql);
        try { return await stmt.query(...params); }
        finally { try { await stmt.close(); } catch {} }
      }
      return await conn.query(sql);
    } catch (error) {
      fallbackMode = true;
      console.warn('[podcasts] DuckDB no disponible; usando lector Parquet JS', error);
      throw error;
    }
  });
}

async function columnsOf(file) {
  if (columnCache.has(file)) return columnCache.get(file);
  try {
    const table = await execute(`DESCRIBE SELECT * FROM read_parquet('${file}')`);
    const columns = toRows(table)
      .map(row => String(row.column_name ?? row.name ?? Object.values(row)[0] ?? '').trim())
      .filter(Boolean);
    if (columns.length) {
      columnCache.set(file, columns);
      return columns;
    }
  } catch {}
  return [];
}

function cardSelect(columns, prefix = '') {
  const available = new Set(columns || []);
  const parts = [];
  for (const field of CARD_FIELDS) {
    if (!available.size || available.has(field)) parts.push(prefix ? `${prefix}${field}` : field);
  }
  const cover = COVER_FIELDS.find(field => available.has(field));
  if (cover) parts.push(prefix ? `${prefix}${cover} AS cover` : `${cover} AS cover`);
  else if (!available.size) parts.push(prefix ? `${prefix}u AS cover` : 'u AS cover');
  return parts.join(',');
}

async function cardSelectFor(file, prefix = '') {
  return cardSelect(await columnsOf(file), prefix);
}

function filteredColumns(columns, fallback) {
  if (!columns.length) return fallback;
  const available = new Set(columns);
  const picked = fallback.filter(name => available.has(name));
  return picked.length ? picked : fallback;
}

async function cachedQuery(cacheTag, sql, params, { force = false } = {}) {
  if (cacheTag && !force) {
    const buffer = await OPFS.get(cacheFile(cacheTag));
    if (buffer) {
      try { return { rows: toRows(tableFromIPC(new Uint8Array(buffer))), cached: true }; } catch {}
    }
  }
  const table = await execute(sql, params);
  const rows = toRows(table);
  if (cacheTag) {
    try { await OPFS.set(cacheFile(cacheTag), tableToIPC(table, 'stream')); } catch {}
  }
  return { rows, cached: false };
}

function manifestFromMeta(rows) {
  const info = {};
  const categories = [];
  const languages = [];
  const countries = [];
  let valid = 0;
  for (const row of rows) {
    if (!row) continue;
    const kind = String(row.kind || '');
    if (kind === 'info') { info[String(row.key || '')] = String(row.value || ''); continue; }
    if (kind === 'total') { if (row.key === 'valid') valid = Number(row.count) || 0; continue; }
    if (kind === 'category' || kind === 'genre') {
      categories.push({ category: String(row.key || ''), label: String(row.label || ''), count: Number(row.count) || 0 });
      continue;
    }
    if (kind === 'language') {
      languages.push({ code: String(row.key || ''), label: String(row.label || ''), count: Number(row.count) || 0 });
      continue;
    }
    if (kind === 'country') {
      countries.push({ code: String(row.key || '').trim().toUpperCase(), label: String(row.label || ''), count: Number(row.count) || 0 });
    }
  }
  const chunkSize = 1000;
  const partitions = [
    { id: 'all', kind: 'all', label: 'Todos los podcasts', total: valid, chunkSize, chunks: Math.ceil(valid / chunkSize) },
    { id: 'featured', kind: 'featured', label: 'Populares', total: 600 },
    { id: 'recent', kind: 'recent', label: 'Recientes', total: 600 },
    ...categories.map(row => ({
      id: `category-${row.category}`, kind: 'category', category: row.category, label: row.label,
      total: row.count, chunkSize, chunks: Math.ceil(row.count / chunkSize),
    })),
    ...languages.map(row => ({
      id: `lang-${row.code}`, kind: 'language', code: row.code, language: row.code, label: row.label,
      total: row.count, chunkSize, chunks: Math.ceil(row.count / chunkSize),
    })),
  ];
  return {
    generatedAt: info.generatedAt || '',
    source: info.source || 'data/podcasts.parquet',
    sourceSize: Number(info.sourceSize) || 0,
    total: valid,
    valid,
    categories,
    languages,
    countries,
    partitions,
    search: { engine: 'duckdb-wasm', buckets: 0, chunks: 0, maxPrefix: 0 },
  };
}

const searchIndexDecoder = new TextDecoder();
let searchIndex = null;
let searchIndexPromise = null;
let lastSearchStats = null;
const searchMem = new Map();

function copyTyped(bytes, offset, Type, count) {
  const slice = bytes.slice(offset, offset + count * Type.BYTES_PER_ELEMENT);
  return new Type(slice.buffer);
}

function parseSearchIndex(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 12 || view.getUint32(0, true) !== 0x31534450) throw new Error('Índice de búsqueda no válido');
  const jsonLength = view.getUint32(4, true);
  const header = JSON.parse(searchIndexDecoder.decode(bytes.subarray(8, 8 + jsonLength)));
  if (!header || header.version !== 1 || !header.layout || !header.tokens || !header.docs) throw new Error('Índice de búsqueda incompatible');
  const layout = header.layout;
  const tokens = Math.max(0, Number(header.tokens) || 0);
  const docs = Math.max(0, Number(header.docs) || 0);
  return {
    header,
    bytes,
    docs,
    tokenOffsets: copyTyped(bytes, layout.tokenOffsets, Uint32Array, tokens + 1),
    tokenStart: layout.tokenBytes,
    postingOffsets: copyTyped(bytes, layout.postingOffsets, Uint32Array, tokens + 1),
    postingStart: layout.postingBytes,
    langs: copyTyped(bytes, layout.langs, Uint16Array, docs),
    cats: copyTyped(bytes, layout.cats, Uint16Array, docs),
    flags: bytes.subarray(layout.flags, layout.flags + docs),
    countries: copyTyped(bytes, layout.countries, Uint16Array, docs),
    langIndex: new Map((header.langs || []).map((value, index) => [String(value), index])),
    catIndex: new Map((header.cats || []).map((value, index) => [String(value), index])),
    countryIndex: new Map((header.countries || []).map((value, index) => [String(value), index])),
  };
}

async function loadSearchIndex() {
  if (searchIndex) return searchIndex;
  if (!searchIndexPromise) {
    searchIndexPromise = (async () => {
      const cached = await OPFS.get(SEARCH_INDEX_CACHE);
      if (cached) {
        try {
          searchIndex = parseSearchIndex(cached);
          return searchIndex;
        } catch {
          await OPFS.del(SEARCH_INDEX_CACHE);
        }
      }
      const response = await fetch(await resolveDataUrl(`${SEARCH_INDEX_FILE}?v=3`), { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      searchIndex = parseSearchIndex(buffer);
      OPFS.set(SEARCH_INDEX_CACHE, buffer).catch(() => {});
      return searchIndex;
    })().finally(() => { searchIndexPromise = null; });
  }
  return searchIndexPromise;
}

function compareToken(index, tokenId, termBytes) {
  const start = index.tokenStart + index.tokenOffsets[tokenId];
  const end = index.tokenStart + index.tokenOffsets[tokenId + 1];
  const length = Math.min(end - start, termBytes.length);
  for (let i = 0; i < length; i += 1) {
    const a = index.bytes[start + i], b = termBytes[i];
    if (a !== b) return a - b;
  }
  return (end - start) - termBytes.length;
}

function lowerBoundToken(index, termBytes) {
  let low = 0, high = index.header.tokens;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (compareToken(index, mid, termBytes) < 0) low = mid + 1;
    else high = mid;
  }
  return low;
}

function tokenStartsWith(index, tokenId, termBytes) {
  const start = index.tokenStart + index.tokenOffsets[tokenId];
  const end = index.tokenStart + index.tokenOffsets[tokenId + 1];
  if (end - start < termBytes.length) return false;
  for (let i = 0; i < termBytes.length; i += 1) if (index.bytes[start + i] !== termBytes[i]) return false;
  return true;
}

function searchFilterIds(index, { lang = '', category = '', countryCode = '' }) {
  const langKey = String(lang || '').toLowerCase();
  const catKey = String(category || '').toLowerCase();
  const codeKey = String(countryCode || '').trim().toUpperCase();
  const langId = langKey ? index.langIndex.get(langKey) : undefined;
  const catId = catKey ? index.catIndex.get(catKey) : undefined;
  const countryId = codeKey ? index.countryIndex.get(codeKey) : undefined;
  if (langKey && langId == null) return null;
  if (catKey && catId == null) return null;
  if (codeKey && countryId == null) return null;
  return { langId: langId ?? -1, catId: catId ?? -1, countryId: countryId ?? -1 };
}

function collectTermPositions(index, termText, filters, hideExplicit) {
  const out = new Set();
  const term = new TextEncoder().encode(termText);
  let tokenId = lowerBoundToken(index, term);
  const totalTokens = index.header.tokens;
  let scannedTokens = 0;
  while (tokenId < totalTokens && tokenStartsWith(index, tokenId, term)) {
    let cursor = index.postingStart + index.postingOffsets[tokenId];
    const end = index.postingStart + index.postingOffsets[tokenId + 1];
    let position = -1;
    while (cursor < end) {
      let value = 0, shift = 0, byte = 0;
      do {
        byte = index.bytes[cursor++];
        value |= (byte & 0x7f) << shift;
        shift += 7;
      } while (byte & 0x80);
      position += value;
      if (position >= index.docs) break;
      if (filters.langId >= 0 && index.langs[position] !== filters.langId) continue;
      if (filters.catId >= 0 && index.cats[position] !== filters.catId) continue;
      if (filters.countryId >= 0 && index.countries[position] !== filters.countryId) continue;
      if (hideExplicit && (index.flags[position] & 1)) continue;
      out.add(position);
    }
    tokenId += 1;
    scannedTokens += 1;
    if (scannedTokens >= 512) break;
  }
  return out;
}

const SEARCH_CARDS_LOCAL = 'search-cards-local.parquet';
let searchCardsLocalPromise = null;

function localSearchCardsSelect() {
  return `${CARD_FIELDS.join(',')}, u AS cover`;
}

async function ensureLocalSearchCards() {
  if (!searchCardsLocalPromise) {
    searchCardsLocalPromise = (async () => {
      const response = await fetch(await resolveDataUrl(`${FILES.searchCards[1]}?v=3`), { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      await enqueue(async () => {
        const { db } = await ensureDb();
        await db.registerFileBuffer(SEARCH_CARDS_LOCAL, new Uint8Array(buffer));
      });
    })().catch(error => {
      searchCardsLocalPromise = null;
      throw error;
    });
  }
  await searchCardsLocalPromise;
}

async function fetchSearchCardsLocal(positions, select) {
  await ensureLocalSearchCards();
  const rows = [];
  for (let start = 0; start < positions.length; start += 500) {
    const chunk = positions.slice(start, start + 500);
    const sql = `SELECT ${select}, pos FROM read_parquet('${SEARCH_CARDS_LOCAL}') WHERE pos IN (${chunk.join(',')}) ORDER BY pos`;
    const table = await execute(sql);
    rows.push(...toRows(table));
  }
  return rows;
}

async function fetchSearchCards(positions) {
  if (!positions.length) return [];
  let select = `${CARD_FIELDS.join(',')}, u AS cover`;
  if (!fallbackMode) {
    try {
      const rows = await withTimeout((async () => {
        select = await cardSelectFor('search-cards.parquet');
        const out = [];
        for (let start = 0; start < positions.length; start += 500) {
          const chunk = positions.slice(start, start + 500);
          const sql = `SELECT ${select}, pos FROM read_parquet('search-cards.parquet') WHERE pos IN (${chunk.join(',')}) ORDER BY pos`;
          const table = await execute(sql);
          out.push(...toRows(table));
        }
        return out;
      })(), DUCK_TIMEOUT_MS);
      return rows;
    } catch (error) {
      console.warn('[podcasts] lectura por rangos falló; usando copia local de tarjetas', error);
    }
    if (!fallbackMode) {
      try {
        return await withTimeout(fetchSearchCardsLocal(positions, select === `${CARD_FIELDS.join(',')}, u AS cover` ? localSearchCardsSelect() : select), DUCK_TIMEOUT_MS * 2);
      } catch (error) {
        fallbackMode = true;
        console.warn('[podcasts] copia local falló; usando lector Parquet JS', error);
      }
    }
  }
  return await fetchSearchCardsFallback(positions);
}

function applyVersion(nextVersion) {
  const value = String(nextVersion || 'v1');
  if (value !== version) {
    version = value;
    resetMemory();
  }
}

async function loadMeta(force = false) {
  if (!force && metaCache) return metaCache;
  if (!force) {
    const stored = await OPFS.getJSON(META_CACHE, { ttl: MANIFEST_TTL });
    if (stored?.manifest && Array.isArray(stored.manifest.partitions)) {
      metaCache = stored.manifest;
      applyVersion(metaCache.generatedAt);
      return metaCache;
    }
  }
  try {
    const rows = await duckOrFallback('manifest',
      async () => (await cachedQuery('meta-all', "SELECT kind,key,label,count,value FROM read_parquet('meta.parquet')", [], { force: true })).rows,
      async () => {
        const info = await fallbackFile('meta');
        const columns = pickColumns(info, ['kind', 'key', 'label', 'count', 'value']);
        return await readFallbackRows('meta', { columns });
      });
    const manifest = manifestFromMeta(rows);
    metaCache = manifest;
    applyVersion(manifest.generatedAt);
    await OPFS.setJSON(META_CACHE, { at: Date.now(), manifest });
    return manifest;
  } catch (error) {
    const stale = await OPFS.getJSON(META_CACHE);
    if (stale?.manifest && Array.isArray(stale.manifest.partitions)) {
      metaCache = stale.manifest;
      applyVersion(metaCache.generatedAt);
      return metaCache;
    }
    throw error;
  }
}

export const PODCAST_CATALOG = {
  async manifest({ force = false } = {}) {
    if (!force && metaCache) return metaCache;
    if (!metaPromise) {
      metaPromise = loadMeta(force).finally(() => { metaPromise = null; });
    }
    return metaPromise;
  },

  async cards({ where = '', params = [], order = 'p DESC, e DESC, d DESC, i', limit = 100, offset = 0, cacheTag = '', force = false } = {}) {
    const size = Math.max(0, Math.floor(Number(limit) || 0));
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    if (!size) return { rows: [], cached: true };
    return duckOrFallback('cards', async () => {
      const clause = where ? `WHERE ${where}` : '';
      const select = await cardSelectFor('main.parquet');
      const sql = `SELECT ${select} FROM read_parquet('main.parquet') ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`;
      const queryParams = [...params, size, start];
      const tag = cacheTag || `cards|${where}|${params.join('\u0001')}|${order}|${size}|${start}`;
      return cachedQuery(tag, sql, queryParams, { force });
    }, () => fallbackCards({ where, params, limit: size, offset: start }));
  },

  async shelf(shelf, { limit = 600, force = false } = {}) {
    const size = Math.max(1, Math.min(1000, Math.floor(Number(limit) || 600)));
    if (shelfMemVersion !== version) { shelfMem.clear(); shelfMemVersion = version; }
    const key = `${shelf}|${size}`;
    if (!force && shelfMem.has(key)) {
      const value = shelfMem.get(key);
      shelfMem.delete(key); shelfMem.set(key, value);
      return value.slice();
    }
    const rows = await duckOrFallback('shelf', async () => {
      const select = await cardSelectFor('shelves.parquet');
      const sql = `SELECT ${select} FROM read_parquet('shelves.parquet') WHERE shelf = ? ORDER BY pos LIMIT ?`;
      const result = await cachedQuery(`shelf|${shelf}|${size}`, sql, [String(shelf), size], { force });
      return result.rows;
    }, () => fallbackShelfRows(shelf, size));
    if (shelfMem.size >= SHELF_MEM_MAX) shelfMem.delete(shelfMem.keys().next().value);
    shelfMem.set(key, rows);
    return rows.slice();
  },

  async locations() {
    if (locationsCache !== null) return locationsCache;
    const { rows } = await duckOrFallback('locations', async () => {
      const fields = filteredColumns(await columnsOf('locations.parquet'), LOCATION_FIELDS);
      const sql = `SELECT ${fields.join(',')} FROM read_parquet('locations.parquet') ORDER BY feedId`;
      return cachedQuery('locations-v2', sql, []);
    }, async () => ({ rows: await fallbackLocations(), cached: false }));
    locationsCache = rows;
    return rows;
  },

  async countryCounts() {
    const manifest = await PODCAST_CATALOG.manifest();
    if (Array.isArray(manifest?.countries) && manifest.countries.length) {
      const fromMeta = {};
      for (const row of manifest.countries) if (row?.code) fromMeta[row.code] = Number(row.count) || 0;
      return fromMeta;
    }
    if (countryCountsCache) return { ...countryCountsCache };
    const counts = await duckOrFallback('countries', async () => {
      const sql = `
        SELECT upper(trim(l.country)) AS country, count(DISTINCT l.feedId) AS count
        FROM read_parquet('locations.parquet') l
        SEMI JOIN read_parquet('main.parquet') m ON CAST(l.feedId AS VARCHAR) = m.i
        WHERE trim(coalesce(l.country, '')) <> ''
        GROUP BY 1
        ORDER BY 2 DESC`;
      const { rows } = await cachedQuery('countries-v2', sql, []);
      const result = {};
      for (const row of rows) {
        const code = String(row.country || '').trim().toUpperCase();
        if (code) result[code] = Number(row.count) || 0;
      }
      return result;
    }, () => fallbackCountryCounts());
    countryCountsCache = counts;
    return { ...counts };
  },

  async details(ids) {
    const clean = [...new Set((ids || []).map(id => String(id ?? '').trim()).filter(id => /^\d+$/.test(id)))];
    const out = new Map();
    if (!clean.length) return out;
    if (fallbackMode) return out;
    try {
      for (let start = 0; start < clean.length; start += 100) {
        const chunk = clean.slice(start, start + 100).sort((a, b) => Number(a) - Number(b));
        const marks = chunk.map(() => '?').join(',');
        const fields = filteredColumns(await columnsOf('details.parquet'), DETAIL_FIELDS);
        const sql = `SELECT ${fields.join(',')} FROM read_parquet('details.parquet') WHERE pid IN (${marks})`;
        const { rows } = await cachedQuery(`details|${chunk.join(',')}`, sql, chunk.map(Number));
        for (const row of rows) out.set(String(row.pid), row);
      }
    } catch (error) {
      console.warn('[podcasts] detalles no disponibles sin DuckDB', error);
    }
    return out;
  },

  async searchCards({
    terms = [], limit = 5000, lang = '', category = '', countryCode = '',
    hideExplicit = false, force = false,
  } = {}) {
    const startedAt = performance.now();
    const clean = [...new Set((terms || []).map(term => norm(term)).filter(Boolean))];
    if (!clean.length) return [];
    const maxRows = Math.max(1, Math.min(5000, Math.floor(Number(limit) || 5000)));
    const key = `${clean.join('\u0001')}|${maxRows}|${lang}|${category}|${countryCode}|${hideExplicit ? 1 : 0}`;
    if (!force && searchMem.has(key)) {
      const rows = searchMem.get(key);
      const elapsed = Math.round(performance.now() - startedAt);
      lastSearchStats = { ms: elapsed, terms: clean, engine: 'token-index', rankFullScan: false, cached: true, results: rows.length };
      console.info(`[podcasts] search_query_ms=${Math.max(1, elapsed)}`, lastSearchStats);
      return rows.slice();
    }
    const index = await loadSearchIndex();
    const filters = searchFilterIds(index, { lang, category, countryCode });
    if (!filters) {
      const elapsed = Math.round(performance.now() - startedAt);
      lastSearchStats = { ms: elapsed, terms: clean, engine: 'token-index', rankFullScan: false, filteredOut: true, results: 0 };
      console.info(`[podcasts] search_query_ms=${Math.max(1, elapsed)}`, lastSearchStats);
      return [];
    }
    const sets = clean.map(term => collectTermPositions(index, norm(term), filters, hideExplicit));
    if (sets.some(set => !set.size)) {
      const elapsed = Math.round(performance.now() - startedAt);
      lastSearchStats = { ms: elapsed, terms: clean, engine: 'token-index', rankFullScan: false, candidates: 0, results: 0 };
      console.info(`[podcasts] search_query_ms=${Math.max(1, elapsed)}`, lastSearchStats);
      return [];
    }
    sets.sort((a, b) => a.size - b.size);
    let positions = [...sets[0]];
    for (let i = 1; i < sets.length; i += 1) {
      const other = sets[i];
      positions = positions.filter(position => other.has(position));
      if (!positions.length) break;
    }
    positions.sort((a, b) => a - b);
    positions = positions.slice(0, maxRows);
    const rows = await fetchSearchCards(positions);
    if (searchMem.size >= 12) searchMem.delete(searchMem.keys().next().value);
    searchMem.set(key, rows.slice());
    const elapsed = Math.round(performance.now() - startedAt);
    lastSearchStats = {
      ms: Math.max(1, elapsed), terms: clean, engine: 'token-index', rankFullScan: false,
      indexBytes: index.bytes.byteLength, candidates: positions.length, results: rows.length,
      filters: { lang: lang || '', category: category || '', countryCode: countryCode || '', hideExplicit: !!hideExplicit },
      readParquet: 'search-cards.parquet',
    };
    console.info(`[podcasts] search_query_ms=${Math.max(1, elapsed)}`, lastSearchStats);
    return rows;
  },

  searchStats() { return lastSearchStats ? { ...lastSearchStats } : null; },

  async reset({ clearCache = false, close = false } = {}) {
    metaPromise = null;
    metaCache = null;
    version = '';
    fallbackMode = prefersJsReader();
    fallbackFiles.clear();
    resetMemory();
    searchMem.clear();
    searchIndex = null;
    lastSearchStats = null;
    if (clearCache) await OPFS.clear();
    if (close) await disposeDb();
  },

  async refreshManifest() {
    metaCache = null;
    return PODCAST_CATALOG.manifest({ force: true });
  },
};
