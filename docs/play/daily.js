// قوسر — التحدي اليومي: سهم واحد في اليوم، الظروف نفسها للجميع
// The conditions come from the date alone (UTC), so every player in the world
// gets the same bow, distance and wind without any server.

const EPOCH = Date.UTC(2026, 11, 1); // challenge #1
const BOWS = ['arabic', 'turkish', 'mongol', 'korean', 'persian', 'hungarian', 'recurve', 'longbow'];
const FROM = [90, 270, 45, 315, 0, 180, 135, 225];

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Challenge number for a date (1 on 1 Dec 2026). */
export function dayNumber(date = new Date()) {
  const d = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((d - EPOCH) / 86400000) + 1;
}

/** The day's conditions. */
export function dailyConditions(n) {
  const r = mulberry32(n * 2654435761);
  const pick = (a) => a[Math.floor(r() * a.length)];
  return {
    n,
    bow: pick(BOWS),
    target: r() < 0.3 ? 'qirtas' : 'face',
    distance: 20 + Math.round(r() * 55),
    windSpeed: Math.round(r() * r() * 70) / 10,
    windFrom: pick(FROM),
    gust: r() < 0.6,
    temperature: 10 + Math.round(r() * 30),
    humidity: 20 + Math.round(r() * 60),
  };
}

/** Milliseconds until the next challenge (UTC midnight). */
export function msUntilNext(now = new Date()) {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();
}
