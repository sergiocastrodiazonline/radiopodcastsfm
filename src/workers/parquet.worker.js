import * as lib from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import { makeParquetSource, readParquetSource } from '../services/parquetSource.js';

const pendingSelect = new Map();
const controllers = new Map();
const cancelled = new Set();
let queue = Promise.resolve();

function requestColumns(id, schema) {
  return new Promise(resolve => {
    pendingSelect.set(id, resolve);
    self.postMessage({ id, type: 'schema', schema });
  });
}

async function handleJob(message) {
  const id = message.id;
  if (cancelled.delete(id)) return;
  const controller = new AbortController();
  controllers.set(id, controller);
  try {
    const source = makeParquetSource(message.source);
    const result = await readParquetSource(lib, compressors, source, {
      signal: controller.signal,
      pickColumns: async schema => {
        const reply = await requestColumns(id, schema);
        if (reply.cancelled || controller.signal.aborted) {
          const error = new Error('Aborted');
          error.name = 'AbortError';
          throw error;
        }
        if (reply.skip) return false;
        return Array.isArray(reply.columns) ? reply.columns : undefined;
      }
    });
    if (controller.signal.aborted || cancelled.has(id)) return;
    self.postMessage({ id, type: 'result', ok: true, rows: result.rows, schema: result.schema });
  } catch (error) {
    if (controller.signal.aborted || error?.name === 'AbortError') return;
    self.postMessage({ id, type: 'result', ok: false, error: error?.message || String(error) });
  } finally {
    controllers.delete(id);
    pendingSelect.delete(id);
    cancelled.delete(id);
  }
}

self.onmessage = event => {
  const message = event.data || {};
  if (message.type === 'columns') {
    const resolve = pendingSelect.get(message.id);
    if (resolve) { pendingSelect.delete(message.id); resolve(message); }
    return;
  }
  if (message.type === 'cancel') {
    cancelled.add(message.id);
    const controller = controllers.get(message.id);
    if (controller) controller.abort();
    const resolve = pendingSelect.get(message.id);
    if (resolve) { pendingSelect.delete(message.id); resolve({ cancelled: true, skip: true }); }
    return;
  }
  if (message.type !== 'read') return;
  queue = queue.then(() => handleJob(message)).catch(() => {});
};
