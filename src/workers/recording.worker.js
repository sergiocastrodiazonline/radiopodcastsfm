let mode = 'wav';
let mime = 'audio/wav';
let inputRate = 48000;
let chunkMs = 5000;
let channels = 2;
let encoder = null;
let closing = false;
let discardOutput = false;
let seq = 0;
let accFrames = [];
let accDurationUs = 0;
let resampler = null;
let pendingL = new Float32Array(0);
let pendingR = new Float32Array(0);
let timestampUs = 0;
let wavRate = 48000;
let wavChunkFrames = 0;
let wavLeft = null;
let wavRight = null;
let wavFilled = 0;
let wavChunkStartFrame = 0;

const textEncoder = new TextEncoder();

const concat = parts => {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
};
const hex = value => {
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
};
const uintBytes = value => {
  let v = Math.max(0, Math.floor(Number(value) || 0));
  if (!v) return Uint8Array.of(0);
  const bytes = [];
  while (v > 0) { bytes.unshift(v % 256); v = Math.floor(v / 256); }
  return Uint8Array.from(bytes);
};
const float64Bytes = value => {
  const buffer = new ArrayBuffer(8);
  new DataView(buffer).setFloat64(0, Number(value) || 0, false);
  return new Uint8Array(buffer);
};
const vintSize = value => {
  let len = 1, max = 127;
  while (value >= max && len < 8) { len++; max = Math.pow(2, 7 * len) - 1; }
  const out = new Uint8Array(len);
  let v = Math.max(0, Math.floor(value));
  for (let i = len - 1; i >= 0; i--) { out[i] = v % 256; v = Math.floor(v / 256); }
  out[0] |= 1 << (8 - len);
  return out;
};
const element = (id, content) => {
  const payload = content instanceof Uint8Array ? content : concat(content);
  return concat([hex(id), vintSize(payload.length), payload]);
};
const str = value => textEncoder.encode(value);

const concatF32 = (a, b) => {
  if (!a.length) return b.slice();
  if (!b.length) return a;
  const out = new Float32Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};

class LinearResampler {
  constructor(fromRate, toRate) {
    this.ratio = fromRate / toRate;
    this.pos = 0;
    this.tailL = new Float32Array(0);
    this.tailR = new Float32Array(0);
  }
  process(left, right) {
    const n = left.length;
    const tl = this.tailL.length;
    const combL = new Float32Array(tl + n);
    const combR = new Float32Array(tl + n);
    combL.set(this.tailL); combL.set(left, tl);
    combR.set(this.tailR); combR.set(right, tl);
    const len = combL.length;
    if (len < 2) {
      this.tailL = combL; this.tailR = combR;
      return [new Float32Array(0), new Float32Array(0)];
    }
    const outL = new Float32Array(Math.ceil(len / this.ratio) + 2);
    const outR = new Float32Array(Math.ceil(len / this.ratio) + 2);
    let out = 0, pos = this.pos;
    while (pos < len - 1) {
      const i = Math.floor(pos), f = pos - i;
      outL[out] = combL[i] + (combL[i + 1] - combL[i]) * f;
      outR[out] = combR[i] + (combR[i + 1] - combR[i]) * f;
      out++;
      pos += this.ratio;
    }
    const consumed = Math.min(Math.floor(pos), len - 1);
    this.tailL = combL.slice(consumed);
    this.tailR = combR.slice(consumed);
    this.pos = pos - consumed;
    return [outL.subarray(0, out), outR.subarray(0, out)];
  }
}

function resetState() {
  try { encoder?.close(); } catch {}
  encoder = null;
  closing = false;
  seq = 0;
  accFrames = [];
  accDurationUs = 0;
  resampler = null;
  pendingL = new Float32Array(0);
  pendingR = new Float32Array(0);
  timestampUs = 0;
  wavFilled = 0;
  wavChunkStartFrame = 0;
  wavLeft = null;
  wavRight = null;
}

function packFrames(frames) {
  let size = 4;
  for (const frame of frames) size += 21 + frame.data.byteLength;
  const buffer = new ArrayBuffer(size);
  const view = new DataView(buffer);
  view.setUint32(0, frames.length, true);
  let offset = 4;
  for (const frame of frames) {
    view.setFloat64(offset, frame.timestampUs, true); offset += 8;
    view.setFloat64(offset, frame.durationUs, true); offset += 8;
    view.setUint8(offset, frame.key ? 0 : 1); offset += 1;
    view.setUint32(offset, frame.data.byteLength, true); offset += 4;
    new Uint8Array(buffer, offset, frame.data.byteLength).set(new Uint8Array(frame.data));
    offset += frame.data.byteLength;
  }
  return buffer;
}

function unpackFrames(buffer) {
  if (!buffer || buffer.byteLength < 4) return [];
  const view = new DataView(buffer);
  const count = view.getUint32(0, true);
  let offset = 4;
  const frames = [];
  for (let i = 0; i < count && offset + 21 <= view.byteLength; i++) {
    const timestamp = view.getFloat64(offset, true); offset += 8;
    const duration = view.getFloat64(offset, true); offset += 8;
    const flags = view.getUint8(offset); offset += 1;
    const length = view.getUint32(offset, true); offset += 4;
    if (offset + length > view.byteLength) break;
    frames.push({ timestampUs: timestamp, durationUs: duration, key: flags === 0, data: new Uint8Array(buffer, offset, length) });
    offset += length;
  }
  return frames;
}

function flushOpusFrames() {
  if (!accFrames.length) return;
  const frames = accFrames;
  accFrames = [];
  accDurationUs = 0;
  const first = frames[0], last = frames[frames.length - 1];
  const startMs = first.timestampUs / 1000;
  let durationMs = (last.timestampUs + (last.durationUs || 0) - first.timestampUs) / 1000;
  if (!(durationMs > 0)) durationMs = frames.reduce((sum, frame) => sum + (frame.durationUs || 0), 0) / 1000;
  const data = packFrames(frames);
  self.postMessage({ type: 'chunk', chunk: { seq: seq++, startMs, durationMs, mime: 'audio/webm', data } }, [data]);
}

function onEncoded(chunk) {
  if (discardOutput) return;
  try {
    const data = new ArrayBuffer(chunk.byteLength);
    chunk.copyTo(data);
    const durationUs = chunk.duration || 20000;
    accFrames.push({ timestampUs: chunk.timestamp, durationUs, key: chunk.type === 'key', data });
    accDurationUs += durationUs;
    if (accDurationUs >= chunkMs * 1000) flushOpusFrames();
  } catch {}
}

function feedOpus(left, right) {
  let l = left, r = right || left;
  if (!l.length) return;
  if (resampler) { const out = resampler.process(l, r); l = out[0]; r = out[1]; }
  if (!l.length) return;
  pendingL = concatF32(pendingL, l);
  pendingR = concatF32(pendingR, r);
  let offset = 0;
  while (pendingL.length - offset >= 960) {
    const planar = new Float32Array(960 * 2);
    planar.set(pendingL.subarray(offset, offset + 960), 0);
    planar.set(pendingR.subarray(offset, offset + 960), 960);
    const audioData = new AudioData({
      format: 'f32-planar', sampleRate: 48000, numberOfFrames: 960, numberOfChannels: 2,
      timestamp: Math.round(timestampUs), data: planar,
    });
    encoder.encode(audioData);
    audioData.close();
    timestampUs += 20000;
    offset += 960;
  }
  if (offset) {
    pendingL = pendingL.slice(offset);
    pendingR = pendingR.slice(offset);
  }
}

function writeWavHeader(view, dataBytes, sampleRate) {
  const text = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + dataBytes, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true); view.setUint16(34, 16, true); text(36, 'data');
  view.setUint32(40, dataBytes, true);
}

function flushWavChunk() {
  if (!wavFilled) return;
  const frames = wavFilled;
  const dataBytes = frames * 4;
  const buffer = new ArrayBuffer(44 + dataBytes);
  writeWavHeader(new DataView(buffer), dataBytes, wavRate);
  const pcm = new Int16Array(buffer, 44, frames * 2);
  let p = 0;
  for (let i = 0; i < frames; i++) {
    const l = Math.max(-1, Math.min(1, wavLeft[i]));
    const r = Math.max(-1, Math.min(1, wavRight[i]));
    pcm[p++] = l < 0 ? Math.round(l * 0x8000) : Math.round(l * 0x7fff);
    pcm[p++] = r < 0 ? Math.round(r * 0x8000) : Math.round(r * 0x7fff);
  }
  const startMs = (wavChunkStartFrame / wavRate) * 1000;
  const durationMs = (frames / wavRate) * 1000;
  wavChunkStartFrame += frames;
  wavFilled = 0;
  self.postMessage({
    type: 'chunk',
    chunk: { seq: seq++, startMs, durationMs, mime: 'audio/wav', sampleRate: wavRate, channels: 2, data: buffer },
  }, [buffer]);
}

function feedWav(left, right) {
  const r = right || left;
  let offset = 0;
  while (offset < left.length) {
    const n = Math.min(left.length - offset, wavChunkFrames - wavFilled);
    wavLeft.set(left.subarray(offset, offset + n), wavFilled);
    wavRight.set(r.subarray(offset, offset + n), wavFilled);
    wavFilled += n;
    offset += n;
    if (wavFilled === wavChunkFrames) flushWavChunk();
  }
}

function opusHead(channelCount) {
  const head = new Uint8Array(19);
  const name = 'OpusHead';
  for (let i = 0; i < name.length; i++) head[i] = name.charCodeAt(i);
  head[8] = 1; head[9] = channelCount;
  const view = new DataView(head.buffer);
  view.setUint16(10, 312, true);
  view.setUint32(12, 48000, true);
  view.setUint16(16, 0, true);
  head[18] = 0;
  return head;
}

function buildWebmHeader(channelCount, durationMs) {
  const ebml = element('1A45DFA3', [
    element('4286', uintBytes(1)), element('42F7', uintBytes(1)),
    element('42F2', uintBytes(4)), element('42F3', uintBytes(8)),
    element('4282', str('webm')), element('4287', uintBytes(4)), element('4285', uintBytes(2)),
  ]);
  const infoParts = [
    element('2AD7B1', uintBytes(1000000)),
    element('4D80', str('MiRadio')),
    element('5741', str('MiRadio')),
  ];
  if (durationMs > 0) infoParts.push(element('4489', float64Bytes(durationMs)));
  const info = element('1549A966', infoParts);
  const trackEntry = element('AE', [
    element('D7', uintBytes(1)), element('73C5', uintBytes(1)), element('83', uintBytes(2)),
    element('9C', uintBytes(0)), element('86', str('A_OPUS')), element('63A2', opusHead(channelCount)),
    element('56AA', uintBytes(6500000)), element('56BB', uintBytes(80000000)),
    element('E1', [element('B5', float64Bytes(48000)), element('9F', uintBytes(channelCount))]),
  ]);
  const tracks = element('1654AE6B', [trackEntry]);
  const segment = concat([hex('18538067'), Uint8Array.of(0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff)]);
  return concat([ebml, segment, info, tracks]).buffer;
}

function buildWebmClusters(buffer) {
  const frames = unpackFrames(buffer);
  if (!frames.length) return new ArrayBuffer(0);
  const clusters = [];
  let group = [], groupStartMs = 0;
  const flushGroup = () => {
    if (!group.length) return;
    const blocks = group.map(({ frame, relMs }) => {
      const block = new Uint8Array(4 + frame.data.byteLength);
      block[0] = 0x81;
      block[1] = (relMs >> 8) & 0xff;
      block[2] = relMs & 0xff;
      block[3] = frame.key ? 0x80 : 0;
      block.set(frame.data, 4);
      return element('A3', block);
    });
    clusters.push(element('1F43B675', [element('E7', uintBytes(groupStartMs)), ...blocks]));
    group = [];
  };
  for (const frame of frames) {
    const ms = Math.round(frame.timestampUs / 1000);
    if (!group.length) groupStartMs = Math.max(0, ms);
    let relMs = ms - groupStartMs;
    if (relMs < -32768 || relMs > 32767) {
      flushGroup();
      groupStartMs = Math.max(0, ms);
      relMs = ms - groupStartMs;
    }
    group.push({ frame, relMs });
  }
  flushGroup();
  return concat(clusters).buffer;
}

async function initWorker(msg) {
  resetState();
  discardOutput = false;
  inputRate = Math.max(8000, Number(msg.sampleRate) || 48000);
  chunkMs = Math.max(3000, Math.min(10000, Number(msg.chunkMs) || 5000));
  channels = 2;
  const config = { codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 96000 };
  let opusOk = typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined';
  if (opusOk) {
    try {
      if (typeof AudioEncoder.isConfigSupported === 'function') {
        const support = await AudioEncoder.isConfigSupported(config);
        opusOk = !!support?.supported;
      }
    } catch { opusOk = false; }
  }
  if (opusOk) {
    try {
      encoder = new AudioEncoder({
        output: onEncoded,
        error: error => { self.postMessage({ type: 'error', message: error?.message || 'encoder' }); },
      });
      encoder.configure(config);
      mode = 'opus';
      mime = 'audio/webm';
      resampler = inputRate !== 48000 ? new LinearResampler(inputRate, 48000) : null;
    } catch {
      try { encoder?.close(); } catch {}
      encoder = null;
      opusOk = false;
    }
  }
  if (!opusOk) {
    mode = 'wav';
    mime = 'audio/wav';
    wavRate = inputRate;
    wavChunkFrames = Math.max(1, Math.round((wavRate * chunkMs) / 1000));
    wavLeft = new Float32Array(wavChunkFrames);
    wavRight = new Float32Array(wavChunkFrames);
  }
  self.postMessage({
    type: 'ready', mode, mime,
    sampleRate: mode === 'opus' ? 48000 : inputRate,
    channels, chunkMs,
  });
}

self.onmessage = async event => {
  const msg = event.data || {};
  try {
    if (msg.type === 'init') {
      await initWorker(msg);
    } else if (msg.type === 'pcm') {
      if (closing || !msg.left) return;
      if (mode === 'opus' && encoder) feedOpus(msg.left, msg.right || msg.left);
      else if (mode === 'wav' && wavLeft) feedWav(msg.left, msg.right || msg.left);
    } else if (msg.type === 'flush') {
      if (mode === 'opus') flushOpusFrames();
      else if (mode === 'wav') flushWavChunk();
    } else if (msg.type === 'stop') {
      if (closing) return;
      closing = true;
      if (mode === 'opus' && encoder) {
        try { await encoder.flush(); } catch {}
        flushOpusFrames();
        try { encoder.close(); } catch {}
        encoder = null;
      } else if (mode === 'wav') {
        flushWavChunk();
      }
      self.postMessage({ type: 'done' });
    } else if (msg.type === 'abort') {
      closing = true;
      discardOutput = true;
      resetState();
    } else if (msg.type === 'muxHeader') {
      const data = buildWebmHeader(Math.max(1, Number(msg.channels) || 2), Number(msg.durationMs) || 0);
      self.postMessage({ id: msg.id, type: 'muxHeader', data }, [data]);
    } else if (msg.type === 'muxChunk') {
      const data = buildWebmClusters(msg.chunk?.data);
      self.postMessage({ id: msg.id, type: 'muxChunk', data }, [data]);
    }
  } catch (error) {
    self.postMessage({ type: 'error', id: msg.id, message: error?.message || String(error) });
  }
};
