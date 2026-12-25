import { IDB } from './storage.js';

export const RECORDINGS_KEY = 'radio:recordings';
export const MAX_RECORDINGS = 50;
const CHUNK_PREFIX = 'rec:';

export const chunkKey = (id, seq) => `${CHUNK_PREFIX}${id}:${seq}`;
export const isPlayableRecording = record => !!record && record.complete !== false;

export async function listRecordings() {
  const list = await IDB.get(RECORDINGS_KEY);
  return Array.isArray(list) ? list : [];
}

export async function saveRecordings(list) {
  await IDB.put(RECORDINGS_KEY, list);
}

export function recordingSize(record) {
  if (!record) return 0;
  if (record.blob) return record.blob.size || 0;
  return Number(record.size) || 0;
}

export function recordingDuration(record) {
  if (!record) return 0;
  return Math.max(0, Number(record.durationMs) || 0);
}

export function recordingExtension(record) {
  if (!record) return 'webm';
  if (record.extension) return record.extension;
  if (record.mime === 'audio/wav') return 'wav';
  if (record.blob?.type) {
    if (record.blob.type.includes('ogg')) return 'ogg';
    if (record.blob.type.includes('mp4')) return 'm4a';
  }
  return 'webm';
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${Math.round(value)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = value, index = -1;
  do { size /= 1024; index++; } while (size >= 1024 && index < units.length - 1);
  return `${size.toLocaleString('es-ES', { maximumFractionDigits: size >= 100 ? 0 : size >= 10 ? 1 : 2 })} ${units[index]}`;
}

export async function getStorageInfo() {
  try {
    if (!navigator.storage?.estimate) return null;
    const estimate = await navigator.storage.estimate();
    const quota = Number(estimate?.quota), usage = Number(estimate?.usage) || 0;
    if (!Number.isFinite(quota) || quota <= 0) return null;
    return { quota, usage, free: Math.max(0, quota - usage) };
  } catch {
    return null;
  }
}

async function deleteChunkFiles(record) {
  if (!record?.id || !record.chunks) return;
  const total = Math.max(0, Number(record.chunks) || 0);
  for (let start = 0; start < total; start += 40) {
    const end = Math.min(total, start + 40);
    const keys = [];
    for (let seq = start; seq < end; seq++) keys.push(chunkKey(record.id, seq));
    await Promise.all(keys.map(key => IDB.del(key)));
  }
}

async function deleteAllChunkKeys() {
  try {
    const db = await IDB.open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      const cursor = tx.objectStore('kv').openCursor();
      cursor.onsuccess = () => {
        const current = cursor.result;
        if (!current) return;
        if (typeof current.key === 'string' && current.key.startsWith(CHUNK_PREFIX)) current.delete();
        current.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Sin IndexedDB no hay bloques que borrar.
  }
}

export async function deleteRecordingRecord(id) {
  const list = await listRecordings();
  const record = list.find(item => item.id === id);
  if (record) {
    await saveRecordings(list.filter(item => item.id !== id));
    await deleteChunkFiles(record);
  }
}

export async function deleteAllRecordings() {
  const list = await listRecordings();
  await saveRecordings([]);
  await Promise.all(list.map(record => deleteChunkFiles(record)));
  await deleteAllChunkKeys();
}

export async function upsertRecording(record) {
  const list = await listRecordings();
  const index = list.findIndex(item => item.id === record.id);
  if (index >= 0) list[index] = record;
  else list.unshift(record);
  await saveRecordings(list);
  return list;
}

export async function pruneRecordings() {
  const list = await listRecordings();
  if (list.length <= MAX_RECORDINGS) return list;
  const keep = list.slice(0, MAX_RECORDINGS);
  const remove = list.slice(MAX_RECORDINGS);
  await saveRecordings(keep);
  await Promise.all(remove.map(record => deleteChunkFiles(record)));
  return keep;
}

export async function cleanupIncompleteRecordings() {
  const list = await listRecordings();
  const incomplete = list.filter(record => record && record.complete === false);
  if (!incomplete.length) return;
  const keep = list.filter(record => !record || record.complete !== false);
  await saveRecordings(keep);
  await Promise.all(incomplete.map(record => deleteChunkFiles(record)));
}

function writeWavHeader(dataBytes, sampleRate, channels) {
  const buffer = new ArrayBuffer(44), view = new DataView(buffer);
  const text = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + dataBytes, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); text(36, 'data');
  view.setUint32(40, dataBytes, true);
  return buffer;
}

function muxWorkerCall(worker) {
  let seq = 0;
  const pending = new Map();
  worker.onmessage = event => {
    const message = event.data || {};
    const task = pending.get(message.id);
    if (!task) return;
    pending.delete(message.id);
    if (message.type === 'error') task.reject(new Error(message.message || 'worker'));
    else task.resolve(message);
  };
  worker.onerror = event => {
    for (const task of pending.values()) task.reject(new Error(event.message || 'worker'));
    pending.clear();
  };
  return (message, transfer = []) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    worker.postMessage({ ...message, id }, transfer);
  });
}

async function combineWav(record, total, onProgress) {
  const parts = [];
  let pcmBytes = 0;
  for (let seq = 0; seq < total; seq++) {
    const chunk = await IDB.get(chunkKey(record.id, seq));
    if (chunk?.data?.byteLength > 44) {
      const pcm = chunk.data.slice(44);
      pcmBytes += pcm.byteLength;
      parts.push(pcm);
    }
    onProgress?.(seq + 1, total);
  }
  if (!parts.length) throw new Error('empty');
  const header = writeWavHeader(pcmBytes, Number(record.sampleRate) || 48000, Number(record.channels) || 2);
  return new Blob([header, ...parts], { type: 'audio/wav' });
}

async function combineWebm(record, total, onProgress) {
  const worker = new Worker(new URL('../workers/recording.worker.js', import.meta.url), { type: 'module' });
  const call = muxWorkerCall(worker);
  try {
    const headerMessage = await call({ type: 'muxHeader', channels: Number(record.channels) || 2, durationMs: Number(record.durationMs) || 0 });
    const parts = [headerMessage.data];
    let clusters = 0;
    for (let seq = 0; seq < total; seq++) {
      const chunk = await IDB.get(chunkKey(record.id, seq));
      if (chunk?.data?.byteLength) {
        const clusterMessage = await call({ type: 'muxChunk', chunk }, [chunk.data]);
        if (clusterMessage.data?.byteLength) { parts.push(clusterMessage.data); clusters++; }
      }
      onProgress?.(seq + 1, total);
    }
    if (!clusters) throw new Error('empty');
    return new Blob(parts, { type: 'audio/webm' });
  } finally {
    worker.terminate();
  }
}

export async function buildRecordingBlob(record, onProgress) {
  if (!record) throw new Error('missing');
  if (record.blob) return record.blob;
  const total = Math.max(0, Number(record.chunks) || 0);
  if (!total) throw new Error('empty');
  if (record.mime === 'audio/wav' || record.extension === 'wav') return combineWav(record, total, onProgress);
  return combineWebm(record, total, onProgress);
}
