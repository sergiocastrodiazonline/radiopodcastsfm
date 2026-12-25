/* Catálogo inicial de Radio Browser: DuckDB-Wasm en su propio Web Worker,
   lectura Parquet por HTTP Range, resultados Arrow y caché persistente en OPFS.
   Misma tecnología que el catálogo de podcasts para acelerar móvil e iPad. */

import * as duckdb from '@duckdb/duckdb-wasm';
import duckdb_wasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvp_worker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import duckdb_wasm_eh from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import eh_worker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import { tableFromIPC, tableToIPC } from 'apache-arrow';
import { OPFS } from './opfsCache.js';
import { resolveDataUrl } from './dataSource.js';
import { RADIO_FILTERS, normalizeRadioSelection, radioSelectionKey } from './onlineRadio.js';

const BUNDLES = {
  mvp: { mainModule: duckdb_wasm, mainWorker: mvp_worker },
  eh: { mainModule: duckdb_wasm_eh, mainWorker: eh_worker },
};

const FILE = 'radios_radiobrowser.parquet';
const QUERY_SCHEMA = 'radio-v1';
const TAG_BY_FILTER = Object.fromEntries(RADIO_FILTERS.filter(filter => filter.tag).map(filter => [filter.id, filter.tag]));
const SELECT = `
  stationuuid,
  name,
  url,
  CASE WHEN coalesce(url_resolved, '') = '' THEN url ELSE url_resolved END AS url_resolved,
  homepage,
  countrycode,
  country,
  state,
  state AS city,
  iso_3166_2,
  tags,
  TRY_CAST(votes AS BIGINT) AS votes,
  TRY_CAST(clickcount AS BIGINT) AS clickcount,
  TRY_CAST(clicktrend AS BIGINT) AS clicktrend,
  lastcheckok,
  TRY_CAST(geo_lat AS DOUBLE) AS geo_lat,
  TRY_CAST(geo_long AS DOUBLE) AS geo_long`;

let statePromise = null;
let dbState = null;
let operationChain = Promise.resolve();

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
  await db.registerFileURL(FILE, await resolveDataUrl(FILE), duckdb.DuckDBDataProtocol.HTTP, false);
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
  return enqueue(async () => {
    const { conn } = await ensureDb();
    if (params && params.length) {
      const stmt = await conn.prepare(sql);
      try { return await stmt.query(...params); }
      finally { try { await stmt.close(); } catch {} }
    }
    return await conn.query(sql);
  });
}

function buildQuery(selection) {
  const where = [`lastcheckok = '1'`];
  const params = [];
  if (!selection.all) {
    const countries = selection.countries.map(code => String(code || '').trim().toUpperCase()).filter(code => /^[A-Z]{2}$/.test(code));
    if (countries.length) {
      where.push(`upper(coalesce(countrycode, '')) IN (${countries.map(() => '?').join(',')})`);
      params.push(...countries);
    }
    const tags = [...new Set(selection.filters.map(id => TAG_BY_FILTER[id] || '').filter(Boolean))];
    if (tags.length) {
      const tagSql = tags.map(() => "list_contains(list_transform(string_split(lower(coalesce(tags, '')), ','), x -> trim(x)), ?)").join(' OR ');
      where.push(`(${tagSql})`);
      params.push(...tags.map(tag => tag.toLowerCase()));
    }
  }
  const top = !selection.all && selection.filters.includes('top100');
  const sql = `SELECT ${SELECT} FROM read_parquet('${FILE}') WHERE ${where.join(' AND ')} ORDER BY TRY_CAST(votes AS BIGINT) DESC NULLS LAST${top ? ' LIMIT 100' : ''}`;
  return { sql, params };
}

function cacheFile(selection) {
  return `radio-${hashKey(`${QUERY_SCHEMA}|${radioSelectionKey(selection)}`)}.arrow`;
}

async function queryRows(selection, { force = false } = {}) {
  const cache = cacheFile(selection);
  if (!force) {
    const buffer = await OPFS.get(cache);
    if (buffer) {
      try { return toRows(tableFromIPC(new Uint8Array(buffer))); } catch {}
    }
  }
  const { sql, params } = buildQuery(selection);
  const table = await execute(sql, params);
  const rows = toRows(table);
  if (rows.length) {
    try { await OPFS.set(cache, tableToIPC(table, 'stream')); } catch {}
  }
  return rows;
}

export const RADIO_CATALOG = {
  async stations(selection, { force = false } = {}) {
    const normalized = normalizeRadioSelection(selection);
    return queryRows(normalized, { force });
  },

  async reset({ close = false } = {}) {
    if (close) await disposeDb();
  },
};
