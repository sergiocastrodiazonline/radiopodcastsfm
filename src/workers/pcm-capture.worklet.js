class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frames = 4096;
    this.left = new Float32Array(this.frames);
    this.right = new Float32Array(this.frames);
    this.filled = 0;
    this.active = true;
    this.port.onmessage = event => {
      if (event.data?.type === 'active') {
        this.active = !!event.data.value;
        this.filled = 0;
      }
    };
  }

  process(inputs) {
    if (!this.active) return true;
    const input = inputs[0];
    if (!input || !input.length || !input[0] || !input[0].length) return true;
    const left = input[0], right = input[1] || input[0];
    let offset = 0;
    while (offset < left.length) {
      const n = Math.min(left.length - offset, this.frames - this.filled);
      this.left.set(left.subarray(offset, offset + n), this.filled);
      this.right.set(right.subarray(offset, offset + n), this.filled);
      this.filled += n;
      offset += n;
      if (this.filled === this.frames) {
        const l = this.left, r = this.right;
        this.port.postMessage({ type: 'pcm', left: l, right: r, sampleRate }, [l.buffer, r.buffer]);
        this.left = new Float32Array(this.frames);
        this.right = new Float32Array(this.frames);
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('pcm-capture', PcmCaptureProcessor);
