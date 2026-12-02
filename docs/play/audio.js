// قوسر — المؤثرات الصوتية (مولَّدة بالكامل، بلا ملفات وبلا إنترنت)
// Every sound is synthesized with the Web Audio API, so nothing is downloaded.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.windGain = null;
  }

  /** Must be called from a user gesture (browsers block audio before one). */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // ambient wind: looping noise through a low-pass filter
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    this.windFilter = this.ctx.createBiquadFilter(); this.windFilter.type = 'lowpass'; this.windFilter.frequency.value = 300;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(this.windFilter).connect(this.windGain).connect(this.master);
    src.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  get ready() { return !!this.ctx && !this.muted; }

  _noise(dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, freqEnd } = {}) {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  _tone(freq, dur, { type = 'sine', gain = 0.3, freqEnd, delay = 0 } = {}) {
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** Bowstring release; heavier bows twang lower and louder. */
  twang(drawWeight = 50, crossbow = false) {
    if (!this.ready) return;
    if (crossbow) { this._noise(0.08, { type: 'highpass', freq: 2500, gain: 0.6 }); this._tone(140, 0.12, { type: 'square', gain: 0.15, freqEnd: 60 }); return; }
    const f = Math.max(70, 170 - drawWeight * 0.8);
    this._tone(f, 0.35, { type: 'triangle', gain: 0.45, freqEnd: f * 0.85 });
    this._tone(f * 2.01, 0.18, { type: 'sine', gain: 0.15 });
    this._noise(0.05, { type: 'highpass', freq: 3000, gain: 0.35 });
  }

  /** Arrow passing through the air, fading with flight time. */
  whoosh(flightTime = 0.8) {
    if (!this.ready) return;
    this._noise(Math.min(1.6, Math.max(0.25, flightTime)), { type: 'bandpass', freq: 1800, freqEnd: 350, q: 2.5, gain: 0.25, attack: 0.03 });
  }

  impact(kind) {
    if (!this.ready) return;
    if (kind === 'target') { this._noise(0.12, { type: 'lowpass', freq: 900, gain: 0.7 }); this._tone(95, 0.12, { gain: 0.35, freqEnd: 55 }); }
    else if (kind === 'animal') { this._noise(0.1, { type: 'lowpass', freq: 500, gain: 0.6 }); this._tone(70, 0.18, { gain: 0.4, freqEnd: 40 }); }
    else { this._noise(0.09, { type: 'lowpass', freq: 350, gain: 0.35 }); }
  }

  /** Short chime for a gold, a clean kill or a passed lesson. */
  chime(level = 1) {
    if (!this.ready) return;
    const notes = level >= 3 ? [660, 880, 1320] : level === 2 ? [660, 990] : [880];
    notes.forEach((n, i) => this._tone(n, 0.4, { gain: 0.12, delay: i * 0.09 }));
  }

  /** Wings of a flushing bird. */
  flutter() {
    if (!this.ready) return;
    for (let i = 0; i < 8; i++) {
      const t = i * 0.07;
      setTimeout(() => this.ready && this._noise(0.05, { type: 'bandpass', freq: 700 + Math.random() * 400, gain: 0.25 }), t * 1000);
    }
  }

  /** Called every frame with the current wind speed (m/s). */
  wind(speed) {
    if (!this.windGain) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(Math.min(0.35, speed * 0.025), t, 0.3);
    this.windFilter.frequency.setTargetAtTime(220 + speed * 70, t, 0.3);
  }
}
