// قوسر — رمز التحدّي
// A challenge round is six arrows at a static target in fixed conditions.
// The code stores the conditions and, for every arrow, its release time, aim
// and draw. Anyone can paste the code: their device re-flies every arrow with
// the same physics and checks the claimed score, with no server involved.
import * as P from './physics.js';

export const SUBSTEP = 1 / 240;
export const SHOT_ORIGIN = Object.freeze({ x: 0, y: 1.5, z: -0.3 });
export const ARROWS_PER_ROUND = 6;
const PREFIX = 'QWS1.';

/** Wind at time t for the given conditions (shared by the game and the verifier). */
export function windAt(c, t) {
  let speed = c.windSpeed, from = c.windFrom;
  if (c.gust && speed > 0) {
    speed *= 1 + 0.28 * Math.sin(t * 0.53) + 0.12 * Math.sin(t * 1.7 + 1.3);
    from += 12 * Math.sin(t * 0.31 + 0.7);
  }
  if (c.windShift) from += 60 * Math.sin(t * 0.11) + 25 * Math.sin(t * 0.37 + 2);
  return { speed: Math.max(0, speed), from };
}

/** Face-target score for an impact at (dx, dy) from the centre. */
export function faceScore(kind, r) {
  if (kind === 'qirtas') return r <= 0.1 ? 10 : r <= 0.42 ? 5 : 0;
  return r <= 0.61 ? Math.min(10, 10 - Math.floor(r / 0.061)) : 0;
}

const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
/** Normalise a shot so the game and the verifier use identical numbers. */
export const quantize = (t, yaw, pitch, draw) => [round(t, 2), round(yaw, 3), round(pitch, 3), round(draw, 3)];

/** Fly one challenge arrow; returns its score (0 for a miss). */
export function flyShot(cfg, [t, yaw, pitch, draw]) {
  const env = { temperature: cfg.T, humidity: cfg.H, altitude: cfg.A };
  const bow = { ...(cfg.cb || P.BOWS[cfg.bow]), drawWeight: cfg.dw };
  const arrow = cfg.ca || P.ARROWS[cfg.arrow];
  const L = P.launch(bow, arrow, draw, env);
  const w = windAt(cfg, t);
  // version 1 codes were made before weathervaning and the archer's paradox were modelled
  const v2 = cfg.v >= 2;
  const params = P.flightParams(arrow, { ...env, wind: P.windVector(w.speed, w.from), vane: v2 });
  const s = P.initialState(SHOT_ORIGIN, P.aimVector(yaw + (v2 ? P.paradoxYaw(bow, arrow, cfg.dw, !!cfg.lf, draw) : 0), pitch), L.speed);
  const tz = -cfg.d;
  for (let i = 0; i < 25 / SUBSTEP; i++) {
    const x0 = s.x, y0 = s.y, z0 = s.z;
    P.step(s, SUBSTEP, params);
    if (s.y <= 0) return 0;
    if (z0 > tz && s.z <= tz) {
      const k = (z0 - tz) / (z0 - s.z);
      const dx = x0 + (s.x - x0) * k, dy = y0 + (s.y - y0) * k - 1.3;
      if (Math.abs(dx) <= 0.675 && Math.abs(dy) <= 0.675) return faceScore(cfg.tg, Math.hypot(dx, dy));
      return 0;
    }
  }
  return 0;
}

function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encode(cfg) { return PREFIX + b64urlEncode(JSON.stringify(cfg)); }

// A bow from the bow lab travels inside the code, so a friend without it can verify.
const BOW_KEYS = { drawLength: [20, 34], braceHeight: [4, 11], storage: [0.3, 1.2], hysteresis: [0.5, 0.95], virtualMass: [0.002, 0.05] };
const ARROW_KEYS = { mass: [0.005, 0.08], diameter: [0.003, 0.012], cd: [0.8, 3.5] };
const pick = (src, keys) => {
  const out = {};
  for (const [k, [lo, hi]] of Object.entries(keys)) { const v = Number(src?.[k]); if (!(v >= lo && v <= hi)) throw new Error('format'); out[k] = v; }
  return out;
};
export function customForCode(bow, arrow) {
  return { cb: pick(bow, BOW_KEYS), ca: pick(arrow, ARROW_KEYS) };
}
function customFromCode(cfg) {
  cfg.cb = { name: 'قوس مخصّص', en: 'Custom bow', ...pick(cfg.cb, BOW_KEYS) };
  cfg.ca = { name: 'سهم مخصّص', en: 'Custom arrow', ...pick(cfg.ca, ARROW_KEYS) };
}
export function decode(code) {
  const clean = String(code || '').trim().replace(/\s+/g, '');
  if (!clean.startsWith(PREFIX)) throw new Error('format');
  const cfg = JSON.parse(b64urlDecode(clean.slice(PREFIX.length)));
  if (cfg.bow === 'custom') customFromCode(cfg);
  if ((cfg.v !== 1 && cfg.v !== 2) || !(cfg.cb || P.BOWS[cfg.bow]) || !(cfg.ca || P.ARROWS[cfg.arrow]) || !Array.isArray(cfg.shots)) throw new Error('format');
  if (!['face', 'qirtas'].includes(cfg.tg) || cfg.shots.length !== ARROWS_PER_ROUND) throw new Error('format');
  return cfg;
}

/** Re-fly every arrow. ok is true only if each arrow scores what the code claims. */
export function verify(cfg) {
  const scores = cfg.shots.map((sh) => flyShot(cfg, sh));
  const total = scores.reduce((a, b) => a + b, 0);
  const times = cfg.shots.map((s) => s[0]);
  const ordered = times.every((t, i) => i === 0 || t >= times[i - 1]);
  return { ok: ordered && total === cfg.s && scores.every((v, i) => v === cfg.ps[i]), total, scores };
}
