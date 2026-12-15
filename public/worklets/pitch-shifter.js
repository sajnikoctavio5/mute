/*
  MUTE · cambio de tono en vivo (no cambia la velocidad).
  Línea de retardo con dos cabezales que se cruzan suave (técnica clásica de "pitch shifter" de pedal):
  cada cabezal lee el audio un poco más rápido o más lento y, antes de que se note el salto, el otro toma la posta.
  ratio = 2^(semitonos/12). Con ratio 1 deja pasar el audio tal cual.
*/
class PitchShifter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: "ratio", defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: "k-rate" }];
  }

  constructor() {
    super();
    this.size = 16384;
    this.window = Math.round(sampleRate * 0.07); // 70 ms: buen punto entre "metálico" y "eco"
    this.buffers = [];
    this.write = 0;
    this.phase = 0;
  }

  read(buf, delay) {
    let pos = this.write - delay;
    while (pos < 0) pos += this.size;
    const i = Math.floor(pos);
    const frac = pos - i;
    const a = buf[i % this.size];
    const b = buf[(i + 1) % this.size];
    return a + (b - a) * frac;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length) return true;
    const ratio = parameters.ratio[0];
    const channels = Math.min(input.length, output.length);
    while (this.buffers.length < channels) this.buffers.push(new Float32Array(this.size));

    const frames = input[0].length;
    if (Math.abs(ratio - 1) < 1e-4) {
      for (let c = 0; c < channels; c++) {
        output[c].set(input[c]);
        const buf = this.buffers[c];
        for (let n = 0; n < frames; n++) buf[(this.write + n) % this.size] = input[c][n];
      }
      this.write = (this.write + frames) % this.size;
      return true;
    }

    const W = this.window;
    const step = (1 - ratio) / W;
    for (let n = 0; n < frames; n++) {
      for (let c = 0; c < channels; c++) this.buffers[c][this.write] = input[c][n];
      const p1 = this.phase;
      const p2 = (this.phase + 0.5) % 1;
      const g1 = Math.sin(Math.PI * p1);
      const g2 = Math.sin(Math.PI * p2);
      for (let c = 0; c < channels; c++) {
        const buf = this.buffers[c];
        output[c][n] = this.read(buf, 1 + p1 * W) * g1 + this.read(buf, 1 + p2 * W) * g2;
      }
      this.write = (this.write + 1) % this.size;
      this.phase += step;
      if (this.phase >= 1) this.phase -= 1;
      else if (this.phase < 0) this.phase += 1;
    }
    return true;
  }
}

registerProcessor("mute-pitch-shifter", PitchShifter);
