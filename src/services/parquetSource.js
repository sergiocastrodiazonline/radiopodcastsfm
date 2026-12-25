const PAR1 = [0x50, 0x41, 0x52, 0x31];

function isPar1(bytes, offset = 0) {
  return bytes && bytes.length >= offset + 4 && PAR1.every((value, index) => bytes[offset + index] === value);
}

export function prepareParquetBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  if (!isPar1(bytes)) throw new Error('Falta la cabecera PAR1 del archivo Parquet');
  if (isPar1(bytes, bytes.length - 4)) return buffer;
  /* Solo se recuperan bytes sobrantes tras un footer completo; nunca se inventa un footer ausente. */
  for (let i = bytes.length - 4; i >= 12; i--) {
    if (!isPar1(bytes, i)) continue;
    const view = new DataView(buffer, i - 4, 4);
    if (view.getUint32(0, true) <= i - 8) return buffer.slice(0, i + 4);
  }
  throw new Error('parquet file invalid (footer !=PAR1)');
}

function resolveParquetUrl(url) {
  if (typeof url !== 'string' || !url) return '';
  try {
    const base = globalThis.document?.baseURI || globalThis.location?.href;
    return base ? new URL(url, base).href : url;
  } catch { return url; }
}

export function makeParquetSource(source, { byteLength, requestInit } = {}) {
  if (source instanceof ArrayBuffer) return { buffer: source, requestInit };
  if (typeof Blob !== 'undefined' && source instanceof Blob) return { blob: source, requestInit };
  if (typeof source === 'string' && source) {
    const length = Number(byteLength);
    return { url: resolveParquetUrl(source), byteLength: Number.isFinite(length) && length > 0 ? length : undefined, requestInit };
  }
  if (source && typeof source === 'object') {
    const buffer = source.buffer instanceof ArrayBuffer ? source.buffer : undefined;
    const blob = typeof Blob !== 'undefined' && source.blob instanceof Blob ? source.blob : undefined;
    const url = typeof source.url === 'string' && source.url ? resolveParquetUrl(source.url) : undefined;
    const length = Number(source.byteLength);
    if (buffer || blob || url) {
      return {
        buffer,
        blob,
        url,
        byteLength: Number.isFinite(length) && length > 0 ? length : undefined,
        requestInit: source.requestInit || requestInit
      };
    }
  }
  throw new Error('Origen Parquet no válido');
}

function bufferFile(buffer) {
  return {
    byteLength: buffer.byteLength,
    slice(start, end) { return Promise.resolve(buffer.slice(start, end)); }
  };
}

function fetchParquetBuffer(url, requestInit, signal) {
  const init = { ...(requestInit || {}) };
  if (signal) init.signal = signal;
  return fetch(url, init).then(response => {
    if (!response.ok) {
      const error = new Error('HTTP ' + response.status);
      error.status = response.status;
      throw error;
    }
    return response.arrayBuffer();
  });
}

function isAbort(error, signal) {
  return !!signal?.aborted || error?.name === 'AbortError';
}

async function openParquetBuffer(lib, buffer) {
  const prepared = prepareParquetBuffer(buffer);
  const file = bufferFile(prepared);
  const metadata = await lib.parquetMetadataAsync(file, { geoparquet: false });
  return { file, metadata };
}

async function openParquetBlob(lib, blob) {
  const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (!isPar1(head)) throw new Error('Falta la cabecera PAR1 del archivo Parquet');
  const raw = lib.asyncBufferFromBlob(blob);
  const file = lib.cachedAsyncBuffer ? lib.cachedAsyncBuffer(raw) : raw;
  try {
    const metadata = await lib.parquetMetadataAsync(file, { geoparquet: false });
    return { file, metadata };
  } catch (error) {
    return openParquetBuffer(lib, await blob.arrayBuffer());
  }
}

async function openParquetUrl(lib, source, signal) {
  const init = { ...(source.requestInit || {}) };
  if (signal) init.signal = signal;
  try {
    const raw = await lib.asyncBufferFromUrl({ url: source.url, byteLength: source.byteLength, requestInit: init });
    const file = lib.cachedAsyncBuffer ? lib.cachedAsyncBuffer(raw) : raw;
    const metadata = await lib.parquetMetadataAsync(file, { geoparquet: false });
    return { file, metadata };
  } catch (error) {
    if (isAbort(error, signal)) throw error;
    return openParquetBuffer(lib, await fetchParquetBuffer(source.url, source.requestInit, signal));
  }
}

export function parquetColumnNames(lib, metadata) {
  try {
    const tree = lib.parquetSchema ? lib.parquetSchema(metadata) : null;
    if (tree && Array.isArray(tree.children) && tree.children.length) return tree.children.map(child => child.element.name);
  } catch {}
  const names = [];
  for (const group of metadata.row_groups || []) {
    for (const column of group.columns || []) {
      const name = column.meta_data?.path_in_schema?.[0];
      if (name && !names.includes(name)) names.push(name);
    }
  }
  return names;
}

async function readParquetObjects(lib, compressors, file, metadata, columns) {
  const options = { file, metadata, compressors, geoparquet: false };
  if (columns && columns.length) options.columns = columns;
  if (lib.parquetReadObjects) return (await lib.parquetReadObjects(options)) || [];
  return await new Promise((resolve, reject) => {
    try {
      const result = lib.parquetRead({ ...options, rowFormat: 'object', onComplete: resolve });
      if (result && result.catch) result.catch(reject);
    } catch (error) { reject(error); }
  });
}

export async function readParquetSource(lib, compressors, source, { pickColumns, signal } = {}) {
  let opened;
  if (source.buffer instanceof ArrayBuffer) opened = await openParquetBuffer(lib, source.buffer);
  else if (source.blob) opened = await openParquetBlob(lib, source.blob);
  else if (source.url) opened = await openParquetUrl(lib, source, signal);
  else throw new Error('Origen Parquet no válido');
  const schema = parquetColumnNames(lib, opened.metadata);
  const picked = typeof pickColumns === 'function' ? await pickColumns(schema) : undefined;
  if (picked === false) return { rows: [], schema };
  let columns = Array.isArray(picked) ? picked.filter(name => schema.includes(name)) : undefined;
  if (columns && !columns.length) columns = undefined;
  let rows;
  try {
    rows = await readParquetObjects(lib, compressors, opened.file, opened.metadata, columns);
  } catch (error) {
    if (!source.url || isAbort(error, signal)) throw error;
    const buffer = prepareParquetBuffer(await fetchParquetBuffer(source.url, source.requestInit, signal));
    const file = bufferFile(buffer);
    const metadata = await lib.parquetMetadataAsync(file, { geoparquet: false });
    rows = await readParquetObjects(lib, compressors, file, metadata, columns);
  }
  return { rows: Array.isArray(rows) ? rows : [], schema };
}
