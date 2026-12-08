// قوسر — مختبر الأقواس
// Pure calculations behind the bow lab: compare bows, build your own bow,
// and turn the physics into a sight tape you can print and stick on a real
// bow. No DOM here so the tests can run it in Node.
import * as P from './physics.js';

const GRAIN = 0.0000647989; // kg
export const LAB_DISTANCES = [10, 18, 20, 30, 40, 50, 60, 70, 90];
const EYE = { x: 0, y: 1.5, z: 0 };

/** Bow types for the builder: how well each design turns stored energy into arrow speed. */
export const BOW_TYPES = {
  longbow:  { name: 'قوس طويل (خشب واحد)', storage: 0.50, hysteresis: 0.82, virtualMass: 0.016, humidity: 0.06, heat: 0.03 },
  flat:     { name: 'قوس مسطّح / صيد تقليدي', storage: 0.53, hysteresis: 0.84, virtualMass: 0.013, humidity: 0.05, heat: 0.03 },
  horn:     { name: 'مركّب تقليدي (قرن وعصب)', storage: 0.56, hysteresis: 0.88, virtualMass: 0.010, humidity: 0.10, heat: 0.05 },
  recurve:  { name: 'ريكيرف حديث', storage: 0.60, hysteresis: 0.90, virtualMass: 0.006, humidity: 0.01, heat: 0.01 },
  compound: { name: 'قوس بكرات (كومباوند)', storage: 0.92, hysteresis: 0.88, virtualMass: 0.007, humidity: 0, heat: 0 },
};

/** Arrow shafts for the builder (cd as in physics.js). */
export const SHAFTS = {
  carbon:  { name: 'كربون رفيع', diameter: 0.0055, cd: 2.6 },
  alu:     { name: 'ألمنيوم', diameter: 0.0072, cd: 2.4 },
  wood:    { name: 'خشب / قصب', diameter: 0.0085, cd: 2.0 },
  hunting: { name: 'صيد برأس عريض', diameter: 0.0075, cd: 2.3 },
};

export const DEFAULT_CUSTOM = { type: 'recurve', drawWeight: 30, drawLength: 28, braceHeight: 8, arrowGrains: 330, shaft: 'carbon', measuredFps: 0 };

/**
 * Turn the builder's inputs into a bow + arrow the physics engine understands.
 * If the archer measured the real arrow speed (chronograph, or the app's
 * sound chronograph) the bow's efficiency is scaled so the model matches it.
 */
export function buildCustom(c = DEFAULT_CUSTOM) {
  const t = BOW_TYPES[c.type] || BOW_TYPES.recurve;
  const sh = SHAFTS[c.shaft] || SHAFTS.carbon;
  const arrow = { name: 'سهمي', en: 'My arrow', mass: Math.max(5, c.arrowGrains) * GRAIN, diameter: sh.diameter, cd: sh.cd };
  const bow = {
    name: 'قوسي', en: 'My bow', era: 'من صنعك', note: `${t.name}، ${c.drawWeight} رطل على ${c.drawLength} إنش.`,
    drawWeight: c.drawWeight, drawLength: c.drawLength, braceHeight: c.braceHeight,
    storage: t.storage, hysteresis: t.hysteresis, virtualMass: t.virtualMass, humidity: t.humidity, heat: t.heat,
    release: c.type === 'compound' ? 'release' : 'fingers', arrow: 'custom', custom: true,
  };
  if (c.measuredFps > 0) {
    const want = c.measuredFps * 0.3048;
    const got = P.launch(bow, arrow, 1, {}).speed;
    bow.storage *= (want / got) ** 2; // speed grows with the square root of stored energy
    bow.measured = true;
  }
  return { bow, arrow };
}

/** Flight time, drop and wind drift of one arrow over flat ground to `range` m. */
function flyTo(speed, params, range, pitch, wind) {
  const p = wind ? { ...params, wind } : params;
  const r = P.simulate(EYE, P.aimVector(0, pitch), speed, p, { untilRange: range, sampleEvery: 1e9, maxTime: 30 });
  return { t: r.end.t, y: r.end.y, x: r.end.x, v: Math.hypot(r.end.vx, r.end.vy, r.end.vz), vy: r.end.vy, vz: r.end.vz, reached: -r.end.z >= range - 0.05 };
}

/**
 * Everything an archer wants to know about a bow/arrow pair.
 * env: temperature, humidity, altitude.
 */
export function analyze(bow, arrow, env = {}, distances = LAB_DISTANCES) {
  const L = P.launch(bow, arrow, 1, env);
  const params = P.flightParams(arrow, env);
  const cross = P.windVector(5, 90); // 5 m/s straight from the right
  const rows = [];
  for (const d of distances) {
    const pitch = P.solvePitch(EYE, L.speed, params, d, EYE.y);
    if (pitch == null) { rows.push({ d, reach: false }); continue; }
    const f = flyTo(L.speed, params, d, pitch);
    const w = flyTo(L.speed, params, d, pitch, cross);
    rows.push({
      d, reach: true, pitch, t: f.t,
      drop: d * Math.tan(pitch * Math.PI / 180), // m the arrow falls below the line it was launched on
      drift: Math.abs(w.x), // m pushed sideways by a 5 m/s crosswind
      v: f.v, energy: 0.5 * arrow.mass * f.v * f.v,
      angle: Math.atan2(-f.vy, Math.hypot(f.vz)) * 180 / Math.PI, // impact angle below horizontal
    });
  }
  const far = P.maxRange(EYE, L.speed, params);
  return {
    speed: L.speed, fps: L.speed / 0.3048, energy: L.energy, momentum: L.momentum, stored: L.stored,
    efficiency: L.energy / Math.max(1e-9, L.stored), gpp: arrow.mass / GRAIN / Math.max(1, bow.drawWeight),
    maxRange: far.range, maxPitch: far.pitch, rows,
    huntOk: { bird: L.energy >= P.HUNT_ENERGY.bird, deer: L.energy >= P.HUNT_ENERGY.deer },
  };
}

/** Height (m, from the line of sight) of the arrow along the way, for the chart. */
export function trajectory(bow, arrow, env = {}, zeroAt = 30, maxD = 70) {
  const L = P.launch(bow, arrow, 1, env);
  const params = P.flightParams(arrow, env);
  const pitch = P.solvePitch(EYE, L.speed, params, zeroAt, EYE.y);
  if (pitch == null) return [];
  const r = P.simulate(EYE, P.aimVector(0, pitch), L.speed, params, { untilRange: maxD, sampleEvery: 6, maxTime: 30 });
  return r.points.map((p) => ({ d: -p.z, h: p.y - EYE.y }));
}

/**
 * Sight tape. With a pin sight `sightRadius` m in front of the eye and the
 * eye `eyeAbove` m above the arrow at anchor, the pin for distance D sits
 * below the arrow's line by about sightRadius·tan(launch angle + eye angle).
 * Marks are returned in mm, measured down from the closest distance.
 *
 * `calib` (optional): two or more real marks [{ d, mm }] the archer found
 * on the field. The theory is then fitted to them (scale + offset), which is
 * how commercial sight-tape apps work too.
 */
export function sightTape(bow, arrow, env = {}, { sightRadius = 0.85, eyeAbove = 0.09, from = 10, to = 70, step = 5, calib = [] } = {}) {
  const L = P.launch(bow, arrow, 1, env);
  const params = P.flightParams(arrow, env);
  const raw = [];
  for (let d = from; d <= to + 1e-9; d += step) {
    const pitch = P.solvePitch(EYE, L.speed, params, d, EYE.y);
    if (pitch == null) break;
    const a = pitch * Math.PI / 180 + Math.atan2(eyeAbove, d);
    raw.push({ d, theory: sightRadius * Math.tan(a) * 1000 });
  }
  if (!raw.length) return { marks: [], calibrated: false };
  const base = raw[0].theory;
  let scale = 1, offset = 0, calibrated = false;
  const pts = calib.filter((c) => c && c.d > 0 && Number.isFinite(c.mm)).map((c) => ({ x: theoryAt(c.d) - base, y: c.mm }));
  function theoryAt(d) {
    const pitch = P.solvePitch(EYE, L.speed, params, d, EYE.y);
    return pitch == null ? NaN : sightRadius * Math.tan(pitch * Math.PI / 180 + Math.atan2(eyeAbove, d)) * 1000;
  }
  const ok = pts.filter((p) => Number.isFinite(p.x));
  if (ok.length >= 2) { // least squares y = scale·x + offset
    const n = ok.length, sx = ok.reduce((s, p) => s + p.x, 0), sy = ok.reduce((s, p) => s + p.y, 0);
    const sxx = ok.reduce((s, p) => s + p.x * p.x, 0), sxy = ok.reduce((s, p) => s + p.x * p.y, 0);
    const den = n * sxx - sx * sx;
    if (Math.abs(den) > 1e-9) { scale = (n * sxy - sx * sy) / den; offset = (sy - scale * sx) / n; calibrated = true; }
  } else if (ok.length === 1) { offset = ok[0].y - ok[0].x; calibrated = true; }
  return { marks: raw.map((r) => ({ d: r.d, mm: (r.theory - base) * scale + offset })), calibrated, scale, offset };
}

/** Plain-language verdict for a bow analysis (Arabic, translated by the UI layer). */
export function verdict(a) {
  const out = [];
  if (a.gpp < 5) out.push('السهم خفيف جداً على هذا القوس (أقل من 5 حبّات لكل رطل): خطر على القوس وعلى الرامي.');
  else if (a.gpp < 6) out.push('سهم خفيف: سريع ومسطّح المسار، مناسب للمسابقات.');
  else if (a.gpp > 10) out.push('سهم ثقيل: هادئ وقوي النفاذ، لكن مساره مقوّس أكثر.');
  if (a.huntOk.deer) out.push('طاقته تكفي لصيد الغزال بإصابة في المقتل.');
  else if (a.huntOk.bird) out.push('طاقته تكفي للطيور والأرانب، لا للغزال.');
  else out.push('طاقته للأهداف فقط، لا للصيد.');
  return out;
}
