// قوسر — مدرّب القوس الحقيقي
// The phone is fixed to a real bow (screen toward the archer, upright). Its
// gyroscope and accelerometer then measure what a coach watches for:
//   • how steady the aim is while holding at full draw (and a trace of it)
//   • the release, detected from the shock through the bow
//   • movement just before the release (anticipating the shot)
//   • how the bow jumps afterwards (grip torque)
// Device axes: x right, y up the screen, z out of the screen. With the phone
// upright on the bow, turning left/right is rotation about y (rotationRate.gamma)
// and tilting up/down is rotation about x (rotationRate.beta).

const HOLD_SPEED = 14;       // deg/s: below this the archer is holding
const MOVE_SPEED = 30;       // deg/s: above this the bow is being raised or lowered
const HOLD_MIN = 0.5;        // s of stillness before a hold counts
const SHOCK = 22;            // m/s² of linear acceleration that marks a release
const WINDOW = 1.5;          // s of hold analysed before the release
const FOLLOW = 0.35;         // s after the release analysed for the bow's jump
const DIST = 18;             // m, distance used to turn degrees into centimetres

const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / Math.max(1, a.length));

export class BowTrainer {
  constructor() {
    this.samples = [];         // { t, gx, gy, gz, acc, ax, ay }
    this.state = 'idle';       // idle | moving | holding | after
    this.stillSince = 0;
    this.holdStart = 0;
    this.aim = { x: 0, y: 0 };  // integrated aim angle in degrees while holding
    this.trace = [];
    this.shots = [];
    this.listeners = new Set();
    this.onMotion = (e) => this.sample(e);
    this.running = false;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { this.listeners.forEach((f) => f(type, data)); }

  async start() {
    const DME = window.DeviceMotionEvent;
    if (!DME) throw Object.assign(new Error('no-motion'), { code: 'no-sensors' });
    let denied = false;
    if (typeof DME.requestPermission === 'function') {
      const r = await DME.requestPermission().catch(() => 'denied');
      denied = r !== 'granted'; // only fatal if no readings arrive below
    }
    window.addEventListener('devicemotion', this.onMotion);
    this.running = true;
    this.state = 'idle';
    // no readings after a second means there is no motion sensor (e.g. a laptop)
    this.lastSample = 0;
    await new Promise((r) => setTimeout(r, 1200));
    if (!this.lastSample) {
      this.stop();
      const phone = navigator.maxTouchPoints > 0; // a computer simply has no motion sensors
      throw Object.assign(new Error('no readings'), { code: denied && phone ? 'orientation-denied' : 'no-sensors' });
    }
  }

  stop() {
    window.removeEventListener('devicemotion', this.onMotion);
    this.running = false;
  }

  sample(e) {
    const rr = e.rotationRate, la = e.acceleration, ga = e.accelerationIncludingGravity;
    const has = (o, k) => o && o[k] != null;
    if (!has(rr, 'beta') && !has(rr, 'gamma') && !has(la, 'x') && !has(ga, 'x')) return; // empty event (no sensor)
    const t = (e.timeStamp || performance.now()) / 1000;
    const r = e.rotationRate || {};
    const gx = r.beta || 0, gy = r.gamma || 0, gz = r.alpha || 0; // deg/s about x, y, z
    let ax = 0, ay = 0, az = 0;
    if (e.acceleration && e.acceleration.x != null) ({ x: ax, y: ay, z: az } = e.acceleration);
    else if (e.accelerationIncludingGravity) { const a = e.accelerationIncludingGravity; ax = a.x; ay = a.y; az = a.z - 9.81; }
    const acc = Math.hypot(ax, ay, az);
    const prev = this.samples[this.samples.length - 1];
    const dt = prev ? Math.min(0.1, Math.max(0, t - prev.t)) : 0;
    this.lastSample = t;
    const s = { t, gx, gy, gz, acc, speed: Math.hypot(gx, gy) };
    this.samples.push(s);
    while (this.samples.length && t - this.samples[0].t > 6) this.samples.shift();

    // release: a sharp shock while (or right after) holding
    if ((this.state === 'holding' || this.state === 'moving') && acc > SHOCK && t - this.holdStart > 0.6 && this.state !== 'after') {
      if (this.state === 'holding') this.release(t);
      return;
    }
    if (this.state === 'after') {
      if (t - this.releaseT > FOLLOW && !this.analysed) this.finishShot(t);
      if (t - this.releaseT > 1.5) this.state = 'idle';
      return;
    }
    if (s.speed > MOVE_SPEED) {
      if (this.state === 'holding') this.emit('letdown', { hold: t - this.holdStart });
      this.state = 'moving'; this.stillSince = 0; this.trace = [];
    } else if (s.speed < HOLD_SPEED) {
      if (!this.stillSince) this.stillSince = t;
      if (this.state !== 'holding' && t - this.stillSince > HOLD_MIN) {
        this.state = 'holding'; this.holdStart = this.stillSince; this.aim = { x: 0, y: 0 }; this.trace = [];
        this.emit('hold', {});
      }
    }
    if (this.state === 'holding') {
      // integrate small aim movements; right = +x, up = +y
      this.aim.x += gy * dt; this.aim.y += gx * dt;
      this.trace.push({ t, x: this.aim.x, y: this.aim.y });
      while (this.trace.length && t - this.trace[0].t > WINDOW + 0.5) this.trace.shift();
      this.emit('aim', { x: this.aim.x, y: this.aim.y, hold: t - this.holdStart, trace: this.trace });
    }
  }

  release(t) {
    this.state = 'after';
    this.releaseT = t;
    this.analysed = false;
    this.emit('release', {});
  }

  finishShot() {
    this.analysed = true;
    const rT = this.releaseT;
    const hold = this.samples.filter((s) => s.t < rT - 0.02 && s.t > rT - WINDOW);
    const last = hold.filter((s) => s.t > rT - 0.27);
    const early = hold.filter((s) => s.t <= rT - 0.27);
    const after = this.samples.filter((s) => s.t > rT && s.t < rT + FOLLOW);
    const pts = this.trace.filter((p) => p.t > rT - WINDOW && p.t < rT);
    const mx = pts.reduce((a, p) => a + p.x, 0) / Math.max(1, pts.length);
    const my = pts.reduce((a, p) => a + p.y, 0) / Math.max(1, pts.length);
    const wander = rms(pts.map((p) => Math.hypot(p.x - mx, p.y - my)));       // degrees
    const shake = rms(hold.map((s) => s.speed));                              // deg/s
    const flinch = rms(last.map((s) => s.speed)) / Math.max(0.5, rms(early.map((s) => s.speed)));
    // bow jump after the shot: strongest left/right and up/down turn
    const peak = (k) => after.reduce((m, s) => (Math.abs(s[k]) > Math.abs(m) ? s[k] : m), 0);
    const jumpSide = peak('gy'), jumpUp = peak('gx');
    const holdTime = rT - this.holdStart;
    const steadiness = Math.round(Math.max(0, Math.min(100, 100 - shake * 9 - wander * 25)));
    const shot = {
      n: this.shots.length + 1, holdTime, wander, shake, flinch, jumpSide, jumpUp, steadiness,
      spreadCm: Math.tan((wander * Math.PI) / 180) * DIST * 100,
      trace: pts.map((p) => ({ x: p.x - mx, y: p.y - my })),
    };
    shot.tips = tipsFor(shot);
    this.shots.push(shot);
    this.emit('shot', shot);
  }

  summary() {
    const s = this.shots;
    if (!s.length) return null;
    const avg = (k) => s.reduce((a, x) => a + x[k], 0) / s.length;
    return { count: s.length, steadiness: Math.round(avg('steadiness')), hold: avg('holdTime'), spreadCm: avg('spreadCm'),
      flinches: s.filter((x) => x.flinch > 1.8).length, torqueLeft: s.filter((x) => x.jumpSide < -120).length, torqueRight: s.filter((x) => x.jumpSide > 120).length };
  }
}

/** Coaching notes for one shot, most important first. */
export function tipsFor(s) {
  const t = [];
  if (s.flinch > 1.8) t.push('تحرّك القوس في آخر لحظة قبل الإطلاق: هذا «توقّع الإطلاق». دع الإطلاق يفاجئك، وواصل الشدّ بالظهر حتى يخرج السهم وحده.');
  if (s.holdTime > 6) t.push(`أمسكت ${s.holdTime.toFixed(1)} ث، والعضلات تتعب بعد 4 تقريباً. إن لم تستقرّ خلال 4 ثوانٍ فأنزل القوس وأعد السحب.`);
  if (s.holdTime < 1) t.push('أطلقت فور وصولك. خذ ثانية لتثبيت التصويب قبل الإطلاق.');
  if (s.jumpSide < -120) t.push('قفز القوس إلى اليسار بعد الإطلاق: قبضتك تدير المقبض. أرخِ أصابع يد القوس، واجعل الضغط على لحم الإبهام.');
  else if (s.jumpSide > 120) t.push('قفز القوس إلى اليمين بعد الإطلاق: كعب اليد يضغط على المقبض. اجعل الضغط على لحم الإبهام، والأصابع مرتخية.');
  if (s.steadiness >= 80 && !t.length) t.push('رمية ممتازة: تصويب ثابت وإطلاق نظيف. حافظ على هذا الإيقاع.');
  else if (s.steadiness < 50) t.push('التصويب يهتز كثيراً. جرّب قوساً أخف، وقوِّ الظهر والكتفين، وتنفّس ثم احبس نصف النَّفَس عند التصويب.');
  return t;
}
