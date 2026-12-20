// Procedural WebAudio: engine hum tied to throttle, wind rush, ring chimes,
// touchdown thud. No audio files; everything is oscillators and filtered
// noise, started on the first user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc = [];
    for (const detune of [0, 7, -5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 62;
      osc.detune.value = detune;
      osc.connect(this.engineFilter);
      osc.start();
      this.engineOsc.push(osc);
    }
    // Propeller chop: a square LFO on the engine gain.
    this.chop = ctx.createOscillator();
    this.chop.type = 'square';
    this.chop.frequency.value = 24;
    const chopGain = ctx.createGain();
    chopGain.gain.value = 0.012;
    this.chop.connect(chopGain).connect(this.engineGain.gain);
    this.chop.start();

    // Wind: looped noise through a bandpass that opens with airspeed.
    const noise = this.noiseBuffer();
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
    windSrc.start();
    this.noise = noise;
  }

  noiseBuffer() {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Called every frame with the plane's state.
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.35 + throttle * 0.85 : 0;
    for (const osc of this.engineOsc) {
      osc.frequency.setTargetAtTime(48 + rpm * 74, t, 0.08);
    }
    this.chop.frequency.setTargetAtTime(14 + rpm * 30, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + rpm * 700, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.12);
    const wind = flying ? Math.min(0.16, Math.max(0, (speed - 45) / 700)) : 0;
    this.windGain.gain.setTargetAtTime(wind, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 6, t, 0.15);
  }

  chime(combo) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const base = 660 * Math.pow(2, Math.min(combo, 8) / 12);
    for (const [mult, delay, gain] of [[1, 0, 0.16], [1.5, 0.07, 0.12], [2, 0.14, 0.1]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = base * mult;
      const g = ctx.createGain();
      const t = ctx.currentTime + delay;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.6);
    }
  }

  thud(hard) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = hard ? 900 : 380;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(hard ? 0.5 : 0.28, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (hard ? 0.7 : 0.35));
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.8);
  }

  splash() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.4;
    const t = ctx.currentTime;
    filter.frequency.setValueAtTime(1600, t);
    filter.frequency.exponentialRampToValueAtTime(300, t + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 1.1);
  }

  click() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 880;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
}
