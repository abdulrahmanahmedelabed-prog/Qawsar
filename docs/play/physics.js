// قوسر — محرك فيزياء الرماية
// Qawsar archery ballistics engine. Pure JS, no dependencies, works offline.
//
// World frame (same as three.js): +y up, the archer stands at the origin and
// faces -z (the range runs along -z), +x is to the archer's right.
//
// All bow and arrow figures below are *educational estimates* drawn from
// published replica tests and archery literature. They give realistic
// orders of magnitude, not a measured spec of any single historical bow.

export const G = 9.80665;
const LB_TO_N = 4.44822;
const IN_TO_M = 0.0254;

/**
 * Arrows. cd is the drag coefficient referred to the shaft's frontal area
 * (π d²/4). Long slim shafts have a high cd on that small area because skin
 * friction and fletching dominate the drag.
 */
export const ARROWS = {
  carbonTarget: { name: 'كربون للأهداف', en: 'Carbon target', mass: 0.020, diameter: 0.0055, cd: 2.6, spineFor: 40 },
  carbonHunt:   { name: 'كربون صيد برأس عريض', en: 'Carbon hunting', mass: 0.026, diameter: 0.0075, cd: 2.3, spineFor: 55 },
  cane:         { name: 'قصب/خشب تقليدي', en: 'Traditional cane/wood', mass: 0.030, diameter: 0.0085, cd: 2.0, spineFor: 65 },
  bamboo:       { name: 'خيزران خفيف', en: 'Light bamboo', mass: 0.026, diameter: 0.0080, cd: 1.9, spineFor: 45 },
  flight:       { name: 'سهم مسافات (طيّار)', en: 'Flight arrow', mass: 0.020, diameter: 0.0070, cd: 1.4, spineFor: 50 },
  war:          { name: 'سهم حرب ثقيل', en: 'Heavy war arrow', mass: 0.045, diameter: 0.0100, cd: 1.7, spineFor: 80 },
  longbowWar:   { name: 'سهم القوس الطويل', en: 'Longbow war arrow', mass: 0.060, diameter: 0.0110, cd: 1.6, spineFor: 85 },
  bolt:         { name: 'مقذوف القوس المستعرض', en: 'Crossbow bolt', mass: 0.026, diameter: 0.0090, cd: 1.6 },
  siper:        { name: 'سهم المسافات العثماني (مع السِّبَر)', en: 'Ottoman flight arrow (siper)', mass: 0.016, diameter: 0.0062, cd: 1.0, spineFor: 60 },
  toshiya:      { name: 'سهم الرواق الياباني', en: 'Tōshiya arrow', mass: 0.022, diameter: 0.0075, cd: 1.6, spineFor: 45 },
};

/**
 * Bows.
 *  drawWeight  peak draw force, lb, at drawLength
 *  drawLength  in; braceHeight in. Power stroke = drawLength − braceHeight.
 *  storage     stored energy / (peak force × power stroke). A straight
 *              linear spring is 0.5; recurves and siyahs store more, a
 *              compound's cams much more.
 *  hysteresis  share of stored energy not lost inside the limbs and string.
 *  virtualMass kg; the limb and string mass that "rides along" with the arrow.
 *  humidity    share of performance lost at 100 % relative humidity. Horn,
 *              sinew and hide glue absorb moisture, which is why composite
 *              bows were stored dry and suffered in damp climates.
 *  heat        share lost per 15 °C above 32 °C (softening glue/wood).
 */
export const BOWS = {
  arabic: {
    name: 'القوس العربي', en: 'Arab composite', era: 'القرن 7–15م',
    drawWeight: 60, drawLength: 28, braceHeight: 6.5, storage: 0.56, hysteresis: 0.88,
    virtualMass: 0.010, humidity: 0.10, heat: 0.05, release: 'thumb', arrow: 'cane',
    note: 'قوس مركّب من الخشب والقرن والعصب. وصفه بالتفصيل مخطوط عربي مغربي من نحو 1500م، نشره فارس وإلمر بالإنجليزية عام 1945 بعنوان Arab Archery.',
  },
  rumi: {
    name: 'القوس الرومي', en: 'Byzantine (Rumi)', era: 'القرن 6–12م',
    drawWeight: 65, drawLength: 28, braceHeight: 6.5, storage: 0.56, hysteresis: 0.87,
    virtualMass: 0.012, humidity: 0.10, heat: 0.05, release: 'thumb', arrow: 'cane',
    note: 'سمّاه العرب «الرومي» نسبة إلى البيزنطيين. مركّب، وتصميمه قريب من الأقواس الهونية.',
  },
  mongol: {
    name: 'القوس المغولي', en: 'Mongol', era: 'القرن 12–14م',
    drawWeight: 70, drawLength: 31, braceHeight: 7, storage: 0.60, hysteresis: 0.85,
    virtualMass: 0.018, humidity: 0.12, heat: 0.05, release: 'thumb', arrow: 'war',
    note: 'أذرع طويلة صلبة (سِيَة) تزيد الرافعة. سهام ثقيلة نسبياً، ويُطلق بالإبهام.',
  },
  turkish: {
    name: 'القوس التركي العثماني', en: 'Ottoman Turkish', era: 'القرن 15–19م',
    drawWeight: 80, drawLength: 28, braceHeight: 7, storage: 0.58, hysteresis: 0.90,
    virtualMass: 0.006, humidity: 0.12, heat: 0.06, release: 'thumb', arrow: 'cane',
    note: 'قصير وشديد الانحناء وخفيف الأذرع. يحمل أرقاماً تاريخية في رماية المسافات تتجاوز 800 م.',
  },
  persian: {
    name: 'القوس الفارسي', en: 'Persian', era: 'القرن 10–18م',
    drawWeight: 65, drawLength: 29, braceHeight: 6.5, storage: 0.57, hysteresis: 0.88,
    virtualMass: 0.009, humidity: 0.10, heat: 0.05, release: 'thumb', arrow: 'cane',
    note: 'مركّب رشيق قريب من التركي، اشتهرت صناعته في أصفهان.',
  },
  hungarian: {
    name: 'القوس المجري/السكيثي', en: 'Hungarian / Scythian', era: 'ق.م – القرن 10م',
    drawWeight: 55, drawLength: 28, braceHeight: 6.5, storage: 0.56, hysteresis: 0.88,
    virtualMass: 0.008, humidity: 0.10, heat: 0.05, release: 'thumb', arrow: 'cane',
    note: 'أقواس رماة الخيل في السهوب، قصيرة وسهلة الحمل على الفرس.',
  },
  korean: {
    name: 'القوس الكوري (غاكغونغ)', en: 'Korean Gakgung', era: 'حتى اليوم',
    drawWeight: 45, drawLength: 32, braceHeight: 6, storage: 0.60, hysteresis: 0.90,
    virtualMass: 0.005, humidity: 0.12, heat: 0.06, release: 'thumb', arrow: 'bamboo',
    note: 'من أكفأ الأقواس. الرماية التقليدية الكورية تجري على مسافة 145 م حتى اليوم.',
  },
  yumi: {
    name: 'الياباني (يومي)', en: 'Japanese Yumi', era: 'حتى اليوم',
    drawWeight: 40, drawLength: 34, braceHeight: 6, storage: 0.50, hysteresis: 0.85,
    virtualMass: 0.015, humidity: 0.04, heat: 0.03, release: 'thumb', arrow: 'bamboo',
    note: 'طوله أكثر من 2 م وغير متماثل، فمقبضه تحت المنتصف. من الخيزران والخشب.',
  },
  manchu: {
    name: 'القوس المانشوي', en: 'Manchu', era: 'القرن 17–19م',
    drawWeight: 80, drawLength: 32, braceHeight: 8, storage: 0.62, hysteresis: 0.82,
    virtualMass: 0.035, humidity: 0.12, heat: 0.05, release: 'thumb', arrow: 'longbowWar',
    note: 'سِيَة ضخمة وسهام ثقيلة جداً: سرعة أقل ولكن ضربة مدمّرة.',
  },
  longbow: {
    name: 'القوس الإنجليزي الطويل', en: 'English Longbow', era: 'القرن 13–16م',
    drawWeight: 80, drawLength: 30, braceHeight: 6.5, storage: 0.47, hysteresis: 0.88,
    virtualMass: 0.012, humidity: 0.05, heat: 0.03, release: 'mediterranean', arrow: 'longbowWar',
    note: 'قطعة واحدة من خشب الطقسوس. تُقدَّر قوة أقواس سفينة «ماري روز» (1545م) بنحو 100 إلى 180 رطلاً، وأكثرها فوق 140.',
  },
  recurve: {
    name: 'الأولمبي الحديث', en: 'Olympic recurve', era: 'حديث',
    drawWeight: 40, drawLength: 28, braceHeight: 8.75, storage: 0.56, hysteresis: 0.92,
    virtualMass: 0.004, humidity: 0, heat: 0, release: 'mediterranean', arrow: 'carbonTarget',
    note: 'أذرع من الكربون والخشب، ومعه منظار ومثبّتات. هدفه الأولمبي على 70 م.',
  },
  compound: {
    name: 'القوس المركّب (بكرات)', en: 'Compound', era: 'حديث',
    drawWeight: 60, drawLength: 29, braceHeight: 7, storage: 0.85, hysteresis: 0.90,
    virtualMass: 0.006, humidity: 0, heat: 0, release: 'mediterranean', arrow: 'carbonHunt',
    letOff: 0.8,
    note: 'البكرات تخزّن طاقة أكثر بكثير وتخفّف الحمل عند السحب الكامل (let-off).',
  },
  crossbow: {
    name: 'القوس المستعرض الحديث', en: 'Modern crossbow', era: 'حديث',
    drawWeight: 175, drawLength: 13 + 6, braceHeight: 6, storage: 0.75, hysteresis: 0.88,
    virtualMass: 0.015, humidity: 0, heat: 0, release: 'trigger', arrow: 'bolt',
    note: 'سحب ميكانيكي وزناد، فلا يتأثر بتعب اليد. شوط قصير وقوة عالية جداً.',
  },
};

/** Barometric pressure (Pa) at altitude h (m), ISA troposphere. */
export function pressureAt(altitude = 0) {
  return 101325 * Math.pow(1 - 2.25577e-5 * altitude, 5.25588);
}

/**
 * Moist-air density (kg/m³). Humid air is slightly *lighter* than dry air,
 * but the difference is under 1 %; temperature and altitude matter far more.
 */
export function airDensity(tempC = 15, rh = 50, altitude = 0) {
  const T = tempC + 273.15;
  const p = pressureAt(altitude);
  const es = 610.78 * Math.exp((17.27 * tempC) / (tempC + 237.3)); // Tetens
  const pv = Math.min(1, Math.max(0, rh / 100)) * es;
  const pd = p - pv;
  return pd / (287.058 * T) + pv / (461.495 * T);
}

/** Factor (≤ 1) for weather effects on the bow itself. */
export function bowConditionFactor(bow, env = {}) {
  const rh = env.humidity ?? 50;
  const t = env.temperature ?? 20;
  let f = 1;
  f -= (bow.humidity || 0) * Math.max(0, (rh - 40) / 60);
  f -= (bow.heat || 0) * Math.max(0, (t - 32) / 15);
  return Math.max(0.5, f);
}

/** Energy stored in the bow (J) at a given draw fraction (0..1). */
export function storedEnergy(bow, drawFraction = 1) {
  const F = bow.drawWeight * LB_TO_N;
  const stroke = (bow.drawLength - bow.braceHeight) * IN_TO_M;
  const d = Math.min(1, Math.max(0, drawFraction));
  // Force rises roughly linearly through the draw, so energy grows ~ d².
  return bow.storage * F * stroke * Math.pow(d, 1.9);
}

/** Launch speed (m/s), kinetic energy (J) and momentum for a bow/arrow pair. */
export function launch(bow, arrow, drawFraction = 1, env = {}) {
  const E = storedEnergy(bow, drawFraction) * bowConditionFactor(bow, env);
  const m = arrow.mass;
  const ke = E * bow.hysteresis * (m / (m + bow.virtualMass));
  const speed = Math.sqrt((2 * ke) / m);
  return { speed, energy: ke, momentum: m * speed, stored: E };
}

/**
 * Wind vector (m/s) from speed and the direction the wind comes *from*,
 * in degrees clockwise from straight down-range:
 *   0 = headwind (from the target), 90 = from the right,
 *   180 = tailwind, 270 = from the left.
 */
export function windVector(speed = 0, fromDeg = 90) {
  const a = (fromDeg * Math.PI) / 180;
  // Source direction is (sin a, 0, −cos a); the air moves the opposite way.
  return { x: -speed * Math.sin(a), y: 0, z: speed * Math.cos(a) };
}

/** Wind is weaker near the ground (log-law profile, open grass). */
export function windAtHeight(wind, y, refHeight = 10, roughness = 0.03) {
  const h = Math.max(roughness * 1.5, y);
  const k = Math.log(h / roughness) / Math.log(refHeight / roughness);
  return { x: wind.x * k, y: wind.y * k, z: wind.z * k };
}

/** Build the parameters the integrator needs. */
const VANE_CN = 0.12; // effective cross-flow coefficient, tuned so a fletched arrow drifts ~20 % more than a point mass

/**
 * Archer's paradox: the shaft flexes round the bow on release. When its stiffness (spine)
 * does not suit the draw weight it leaves a little off line. For a right-handed finger
 * (Mediterranean) release a weak arrow goes right and a stiff one left; a thumb release
 * rolls the string the other way, so the sides swap; a left-hander mirrors both; a
 * crossbow's trigger has no paradox. Returns degrees of yaw (+ = right).
 */
export function paradoxYaw(bow, arrow, drawWeight = bow.drawWeight, lefty = false, drawFraction = 1) {
  if (bow.release === 'trigger') return 0;
  const ideal = arrow.spineFor ?? arrow.mass * 2000;
  const m = Math.max(-1, Math.min(1, (drawWeight * Math.min(1, drawFraction) - ideal) / ideal));
  return 0.6 * m * (bow.release === 'thumb' ? -1 : 1) * (lefty ? -1 : 1);
}
/** How well the arrow's spine suits the bow: 'ok', 'weak' or 'stiff'. */
export function spineMatch(arrow, drawWeight, bow = {}) {
  if (bow.release === 'trigger') return 'ok';
  const ideal = arrow.spineFor ?? arrow.mass * 2000, m = (drawWeight - ideal) / ideal;
  return m > 0.25 ? 'weak' : m < -0.25 ? 'stiff' : 'ok';
}

export function flightParams(arrow, env = {}) {
  const rho = airDensity(env.temperature ?? 15, env.humidity ?? 50, env.altitude ?? 0);
  const area = (Math.PI * arrow.diameter * arrow.diameter) / 4;
  return {
    k: 0.5 * rho * arrow.cd * area, // drag force = k |v_rel| v_rel
    mass: arrow.mass,
    wind: env.wind || { x: 0, y: 0, z: 0 },
    windProfile: env.windProfile !== false,
    rho,
    // weathervaning: the fletching swings the shaft into the relative wind with time constant
    // tau; until it lines up, the cross-flow on the shaft pushes the arrow sideways (yaw only)
    vane: env.vane !== false,
    kn: 0.5 * rho * VANE_CN * (arrow.length ?? 0.75) * arrow.diameter,
    tau: arrow.tau ?? (arrow.cd < 1.5 ? 0.012 : 0.008),
  };
}

function accel(px, py, pz, vx, vy, vz, p, out) {
  let w = p.wind;
  if (p.windProfile) w = windAtHeight(w, py);
  const rx = vx - w.x, ry = vy - w.y, rz = vz - w.z;
  const sp = Math.hypot(rx, ry, rz);
  const c = (p.k * sp) / p.mass;
  out[0] = -c * rx;
  out[1] = -G - c * ry;
  out[2] = -c * rz;
  if (p.vane && p._ax !== undefined) {
    const along = rx * p._ax + rz * p._az, px = rx - along * p._ax, pz = rz - along * p._az;
    const cn = (p.kn * sp) / p.mass;
    out[0] -= cn * px; out[2] -= cn * pz;
  }
}

const _a = [0, 0, 0];
/** One RK4 step. state = {x,y,z,vx,vy,vz}; mutated in place and returned. */
export function step(s, dt, p) {
  const { x, y, z, vx, vy, vz } = s;
  if (p.vane) {
    if (s.ax === undefined) { const h = Math.hypot(vx, vz) || 1; s.ax = vx / h; s.az = vz / h; }
    p._ax = s.ax; p._az = s.az;
  }
  accel(x, y, z, vx, vy, vz, p, _a);
  const k1 = [vx, vy, vz, _a[0], _a[1], _a[2]];
  accel(x + k1[0] * dt / 2, y + k1[1] * dt / 2, z + k1[2] * dt / 2,
    vx + k1[3] * dt / 2, vy + k1[4] * dt / 2, vz + k1[5] * dt / 2, p, _a);
  const k2 = [vx + k1[3] * dt / 2, vy + k1[4] * dt / 2, vz + k1[5] * dt / 2, _a[0], _a[1], _a[2]];
  accel(x + k2[0] * dt / 2, y + k2[1] * dt / 2, z + k2[2] * dt / 2,
    vx + k2[3] * dt / 2, vy + k2[4] * dt / 2, vz + k2[5] * dt / 2, p, _a);
  const k3 = [vx + k2[3] * dt / 2, vy + k2[4] * dt / 2, vz + k2[5] * dt / 2, _a[0], _a[1], _a[2]];
  accel(x + k3[0] * dt, y + k3[1] * dt, z + k3[2] * dt,
    vx + k3[3] * dt, vy + k3[4] * dt, vz + k3[5] * dt, p, _a);
  const k4 = [vx + k3[3] * dt, vy + k3[4] * dt, vz + k3[5] * dt, _a[0], _a[1], _a[2]];
  s.x += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
  s.y += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
  s.z += (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
  s.vx += (dt / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);
  s.vy += (dt / 6) * (k1[4] + 2 * k2[4] + 2 * k3[4] + k4[4]);
  s.vz += (dt / 6) * (k1[5] + 2 * k2[5] + 2 * k3[5] + k4[5]);
  if (p.vane) { // the shaft swings toward the relative wind
    let w = p.wind; if (p.windProfile) w = windAtHeight(w, s.y);
    const rx = s.vx - w.x, rz = s.vz - w.z, h = Math.hypot(rx, rz) || 1, f = 1 - Math.exp(-dt / p.tau);
    s.ax += (rx / h - s.ax) * f; s.az += (rz / h - s.az) * f;
    const n = Math.hypot(s.ax, s.az) || 1; s.ax /= n; s.az /= n;
  }
  return s;
}

/** Direction vector for yaw (deg, + = right) and pitch (deg, + = up). */
export function aimVector(yawDeg, pitchDeg) {
  const y = (yawDeg * Math.PI) / 180, p = (pitchDeg * Math.PI) / 180;
  return { x: Math.sin(y) * Math.cos(p), y: Math.sin(p), z: -Math.cos(y) * Math.cos(p) };
}

export function initialState(origin, dir, speed) {
  return { x: origin.x, y: origin.y, z: origin.z, vx: dir.x * speed, vy: dir.y * speed, vz: dir.z * speed, t: 0 };
}

/**
 * Fly an arrow until it hits the ground, passes `untilRange` metres
 * down-range, or `maxTime` runs out. Returns sampled points and the end state.
 */
export function simulate(origin, dir, speed, params, opts = {}) {
  const dt = opts.dt ?? 1 / 240;
  const maxTime = opts.maxTime ?? 20;
  const sampleEvery = opts.sampleEvery ?? 4;
  const until = opts.untilRange;
  const s = initialState(origin, dir, speed);
  const pts = [{ x: s.x, y: s.y, z: s.z, t: 0 }];
  let i = 0;
  let apex = s.y;
  while (s.t < maxTime) {
    step(s, dt, params);
    s.t += dt;
    i++;
    apex = Math.max(apex, s.y);
    if (until != null && -s.z >= until) break;
    if (s.y <= 0) break;
    if (i % sampleEvery === 0) pts.push({ x: s.x, y: s.y, z: s.z, t: s.t });
  }
  pts.push({ x: s.x, y: s.y, z: s.z, t: s.t });
  return { points: pts, end: s, apex, speed: Math.hypot(s.vx, s.vy, s.vz) };
}

/**
 * Pitch (deg) that drops the arrow onto a point `range` m down-range at
 * height `targetY`, ignoring wind (that's the archer's job). Returns the
 * flatter of the two solutions, or null if out of reach.
 */
export function solvePitch(origin, speed, params, range, targetY) {
  const still = { ...params, wind: { x: 0, y: 0, z: 0 } };
  const heightAt = (pitch) => {
    const r = simulate(origin, aimVector(0, pitch), speed, still, { untilRange: range, sampleEvery: 1e9, maxTime: 30 });
    return -r.end.z >= range - 0.05 ? r.end.y - targetY : -Infinity;
  };
  // Find the pitch with the longest reach first (≈ 40–45°), then bisect below it.
  let lo = -15, hi = 44;
  if (heightAt(hi) < 0) return null;
  if (heightAt(lo) > 0) return lo;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (heightAt(mid) > 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

/** Longest flat-ground range (in the given wind) and the pitch that achieves it. */
export function maxRange(origin, speed, params) {
  let best = { range: 0, pitch: 0 };
  for (let pitch = 20; pitch <= 50; pitch += 1) {
    const r = simulate(origin, aimVector(0, pitch), speed, params, { sampleEvery: 1e9, maxTime: 60 });
    const range = -r.end.z;
    if (range > best.range) best = { range, pitch };
  }
  return best;
}

/** Rough energy a broadhead needs to pass through each kind of game (J). Educational. */
export const HUNT_ENERGY = { bird: 20, deer: 35 };
