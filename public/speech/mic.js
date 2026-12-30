/* Turns the microphone's sound into 16,000 samples a second, in pieces of a tenth of a second. Nothing is recorded. */
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.rate = sampleRate / 16000; this.at = 0; this.lastIn = 0; this.last = 0; this.out = []; }
  process([[c]]) {
    if (!c) return true;
    const n = c.length, x = new Float32Array(n);
    for (let j = 0; j < n; j++) x[j] = this.rate >= 2 ? ((j ? c[j - 1] : this.lastIn) + c[j] + (j + 1 < n ? c[j + 1] : c[j])) / 3 : c[j];
    let t = this.at;
    for (; t < n - 1; t += this.rate) { const k = Math.floor(t), a = k < 0 ? this.last : x[k]; this.out.push(a + (x[k + 1] - a) * (t - k)); }
    this.at = t - n; this.lastIn = c[n - 1]; this.last = x[n - 1];
    if (this.out.length >= 1600) { const o = Float32Array.from(this.out); this.out = []; this.port.postMessage(o, [o.buffer]); }
    return true;
  }
}
registerProcessor('mic', Mic);
