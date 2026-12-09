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

  _noise(dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, freqEnd, out } = {}) {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out || this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  _tone(freq, dur, { type = 'sine', gain = 0.3, freqEnd, delay = 0, out } = {}) {
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out || this.master);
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

  /**
   * Arrow striking a surface. Sound travels at 343 m/s, so a distant hit is
   * heard late and quieter; `pan` (-1 left … 1 right) places it in stereo.
   */
  impact(material = 'sand', { distance = 10, energy = 50, pan = 0 } = {}) {
    if (!this.ready) return;
    const delay = Math.min(2.5, distance / 343);
    const vol = Math.min(1, 9 / (distance + 6)) * Math.min(1.3, 0.6 + energy / 120);
    const out = this._bus(pan);
    const at = (fn) => setTimeout(fn, delay * 1000);
    at(() => {
      if (!this.ready) return;
      switch (material) {
        case 'straw': // dry, papery thwack with a low body thump
          this._noise(0.09, { type: 'bandpass', freq: 1400, q: 0.8, gain: 0.75 * vol, out });
          this._tone(120, 0.12, { gain: 0.4 * vol, freqEnd: 70, out });
          this.quiver(vol * 0.6, out);
          break;
        case 'wood': // hard knock: a resonant ping over a click
          this._noise(0.03, { type: 'highpass', freq: 2500, gain: 0.6 * vol, out });
          this._tone(620, 0.16, { type: 'triangle', gain: 0.35 * vol, freqEnd: 560, out });
          this._tone(1250, 0.09, { gain: 0.12 * vol, out });
          this.quiver(vol * 0.8, out);
          break;
        case 'stone': // sharp crack, then the arrow clattering down
          this._noise(0.05, { type: 'highpass', freq: 3200, gain: 0.8 * vol, out });
          this._tone(1800, 0.05, { type: 'square', gain: 0.08 * vol, out });
          setTimeout(() => this.ready && this._noise(0.06, { type: 'bandpass', freq: 2200, q: 3, gain: 0.25 * vol, out }), 180);
          setTimeout(() => this.ready && this._noise(0.05, { type: 'bandpass', freq: 1800, q: 3, gain: 0.15 * vol, out }), 300);
          break;
        case 'flesh':
          this._noise(0.1, { type: 'lowpass', freq: 500, gain: 0.6 * vol, out });
          this._tone(70, 0.18, { gain: 0.45 * vol, freqEnd: 40, out });
          break;
        case 'feather':
          this._noise(0.08, { type: 'bandpass', freq: 900, q: 1, gain: 0.4 * vol, out });
          break;
        default: // sand: soft thud with a hiss of grains
          this._noise(0.1, { type: 'lowpass', freq: 380, gain: 0.55 * vol, out });
          this._noise(0.35, { type: 'highpass', freq: 4000, gain: 0.12 * vol, attack: 0.02, out });
          this.quiver(vol * 0.35, out);
      }
    });
  }

  /** The "brrrr" of a shaft vibrating after it sticks. */
  quiver(vol = 0.5, out = this.master) {
    if (!this.ready || vol < 0.05) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 260; f.Q.value = 2;
    const g = this.ctx.createGain();
    const lfo = this.ctx.createOscillator(); lfo.frequency.setValueAtTime(34, t); lfo.frequency.exponentialRampToValueAtTime(22, t + 0.5);
    const depth = this.ctx.createGain(); depth.gain.value = 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35 * vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    const am = this.ctx.createGain(); am.gain.value = 0.5;
    lfo.connect(depth).connect(am.gain);
    src.connect(f).connect(am).connect(g).connect(out);
    src.start(t, Math.random()); src.stop(t + 0.6); lfo.start(t); lfo.stop(t + 0.6);
  }

  /** Stereo bus for one sound. */
  _bus(pan) {
    if (!this.ctx.createStereoPanner) return this.master;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.master);
    return p;
  }

  /** Short chime for a gold, a clean kill or a passed lesson. */
  chime(level = 1) {
    if (!this.ready) return;
    const notes = level >= 3 ? [660, 880, 1320] : level === 2 ? [660, 990] : [880];
    notes.forEach((n, i) => this._tone(n, 0.4, { gain: 0.12, delay: i * 0.09 }));
  }

  /** Load a recorded voice clip (decoded once, played offline). */
  async loadClip(name, url) {
    if (!this.ctx) return;
    this.clips = this.clips || {};
    if (this.clips[name]) return;
    try { const r = await fetch(url); this.clips[name] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* missing clip: caller falls back */ }
  }

  /** The archer says «بسم الله، والله أكبر» while drawing on lawful game. */
  tasmiya(key = 'tasmiya') {
    const buf = this.clips?.[key];
    if (!this.ready || !buf) return false;
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = 0.85; // calm and low: it must not shake the archer's hold
    s.connect(g).connect(this.master); s.start(this.ctx.currentTime);
    return true;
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
