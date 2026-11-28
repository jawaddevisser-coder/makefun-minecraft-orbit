// Original synthesised sounds, generated at runtime with WebAudio.
// Nothing is loaded from disk or the network.
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.droneOn = false;
  }

  start() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  noise(duration) {
    const ctx = this.ctx;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i++) {
      // brown-ish noise keeps the hits soft instead of hissy
      last = (last + (Math.random() * 2 - 1) * 0.18) * 0.94;
      data[i] = last;
    }
    return buffer;
  }

  burst({ gain = 0.5, duration = 0.18, freq = 900, q = 1.1, slide = 0.4 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(duration);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freq * slide), now + duration);
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter).connect(env).connect(this.master);
    src.start(now);
  }

  tone({ freq = 440, to = 220, gain = 0.12, duration = 0.14, type = "sine" }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), now + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  mine() {
    this.burst({ gain: 0.55, duration: 0.22, freq: 820, q: 0.9, slide: 0.35 });
    this.tone({ freq: 150, to: 62, gain: 0.16, duration: 0.2, type: "triangle" });
  }

  place() {
    this.burst({ gain: 0.3, duration: 0.1, freq: 520, q: 1.4, slide: 1.6 });
    this.tone({ freq: 300, to: 420, gain: 0.09, duration: 0.08, type: "square" });
  }

  // A rising three-note sparkle for collecting a star shard.
  pickup() {
    if (!this.ctx) return;
    const step = 0.075;
    [660, 880, 1320].forEach((freq, i) => {
      const at = this.ctx.currentTime + i * step;
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, at);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(0.13, at + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.34);
      osc.connect(env).connect(this.master);
      osc.start(at);
      osc.stop(at + 0.36);
    });
    this.tone({ freq: 1980, to: 2640, gain: 0.035, duration: 0.3, type: "sine" });
  }

  // A warm chord when the beacon catches.
  chime() {
    if (!this.ctx) return;
    [261.6, 329.6, 392, 523.3].forEach((freq, i) => {
      const ctx = this.ctx;
      const at = ctx.currentTime + i * 0.09;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(0.09, at + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
      osc.connect(env).connect(this.master);
      osc.start(at);
      osc.stop(at + 1.9);
    });
  }

  step(soft = 1) {
    this.burst({ gain: 0.12 * soft, duration: 0.09, freq: 260 + Math.random() * 120, q: 1.6, slide: 0.6 });
  }

  jump() {
    this.tone({ freq: 220, to: 400, gain: 0.08, duration: 0.12, type: "triangle" });
  }

  // Wind moving over a small planet: filtered noise with a slow swell.
  ambient() {
    if (!this.ctx || this.ambientOn) return;
    this.ambientOn = true;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(2.5);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.028;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.016;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  // A slow, quiet chord under the play field.
  drone() {
    if (!this.ctx || this.droneOn) return;
    this.droneOn = true;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.exponentialRampToValueAtTime(0.035, ctx.currentTime + 4);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;
    for (const f of [55, 82.5, 110.3]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start();
    }
    filter.connect(gain).connect(this.master);
  }
}
