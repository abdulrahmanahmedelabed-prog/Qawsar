// قوسر — اللاعبون والرتب والمكافآت ولوحة الشرف المحلية
// Everything stays on this device. Several players can share one device.
import { TIERS, LESSONS } from './lessons.js';

const blankStats = () => ({ shots: 0, hits: 0, clean: 0, longestHit: 0, bestFlight: 0, splits: 0 });

/** Bows that start open; the rest open when a lesson is passed. */
export const BOW_UNLOCKS = {
  arabic: null, recurve: null, longbow: null,
  persian: 'f4', hungarian: 'f6', rumi: 'f8', mongol: 'f12', compound: 'f12',
  korean: 'p3', yumi: 'p6', manchu: 'p9', turkish: 'p12', crossbow: 'p12',
};
export const GOLDEN_UNLOCK = 'l12';

/** Developer mode: open the address with ?dev=1 to unlock every tier, lesson and bow for testing (?dev=0 turns it off). Never changes saved progress. */
export const DEV = (() => {
  try {
    let q = null; // ?dev=1, ?Dev=1 and ?DEV=1 all work
    for (const [k, v] of new URLSearchParams(location.search)) if (k.toLowerCase() === 'dev') q = v.trim().toLowerCase();
    if (q === '1' || q === 'true' || q === 'on') localStorage.setItem('qawsar.dev', '1');
    if (q === '0' || q === 'false' || q === 'off') localStorage.removeItem('qawsar.dev');
    return localStorage.getItem('qawsar.dev') === '1';
  } catch { return false; }
})();
export const goldenOpen = (p) => DEV || passed(p, GOLDEN_UNLOCK);

export const RANKS = [
  { id: 0, name: 'مبتدئ', need: 'ابدأ درس التأسيس الأول' },
  { id: 1, name: 'رامٍ', need: 'أتمّ مرحلة التأسيس' },
  { id: 2, name: 'نَبّال', need: 'أتمّ مرحلة الاحتراف' },
  { id: 3, name: 'أستاذ', need: 'اجتز ستة تحديات من الأساطير' },
  { id: 4, name: 'أسطورة قوسر', need: 'اجتز تحديات الأساطير كلها' },
];

export class Profiles {
  constructor(store) {
    this.store = store;
    this.list = store.get('profiles', null);
    if (!Array.isArray(this.list) || !this.list.length) {
      // carry over progress saved by the first version (lesson ids 1..12)
      const old = store.get('progress', {});
      const progress = {};
      for (const [k, v] of Object.entries(old)) progress[/^\d+$/.test(k) ? `f${k}` : k] = v;
      this.list = [this._new('', progress)];
    }
    for (const p of this.list) { p.progress ||= {}; p.master ||= {}; p.stats = { ...blankStats(), ...(p.stats || {}) }; }
    this.activeId = store.get('activeProfile', this.list[0].id);
    if (!this.list.some((p) => p.id === this.activeId)) this.activeId = this.list[0].id;
    this.save();
  }
  _new(name, progress = {}) {
    return { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, created: Date.now(), progress, master: {}, stats: blankStats(), done: {} };
  }
  get active() { return this.list.find((p) => p.id === this.activeId); }
  save() { this.store.set('profiles', this.list); this.store.set('activeProfile', this.activeId); }
  add(name) { const p = this._new(name.trim().slice(0, 30)); this.list.push(p); this.activeId = p.id; this.save(); return p; }
  select(id) { if (this.list.some((p) => p.id === id)) { this.activeId = id; this.save(); } }
  rename(name) { this.active.name = name.trim().slice(0, 30); this.save(); }
}

export const passed = (p, key) => (p.progress[key] || 0) > 0;
export const tierDone = (p, tier) => tier.lessons.every((l) => passed(p, l.key));
/** Every lesson of every tier passed: opens the final ceremony and master mode. */
export const allDone = (p) => TIERS.every((t) => tierDone(p, t));
export const masterPassed = (p, key) => ((p.master || {})[key] || 0) > 0;
export const masterDone = (p) => LESSONS.every((l) => masterPassed(p, l.key));
export const masterStars = (p) => Object.values(p.master || {}).reduce((a, b) => a + b, 0);
export const totalStars = (p) => Object.values(p.progress).reduce((a, b) => a + b, 0);

export function lessonUnlocked(p, lesson) {
  if (DEV) return true;
  const t = lesson.tier, i = TIERS.indexOf(t);
  if (i > 0 && !tierDone(p, TIERS[i - 1])) return false;
  return lesson.n === 1 || passed(p, t.lessons[lesson.n - 2].key);
}
export function bowUnlocked(p, bowId) {
  if (DEV) return true;
  const key = BOW_UNLOCKS[bowId];
  return !key || passed(p, key);
}
export function unlockLabel(key) {
  const l = LESSONS.find((x) => x.key === key);
  return l ? `${l.tier.name} ${l.n}: ${l.title}` : '';
}

export function rankOf(p) {
  const [f, pro, leg] = TIERS;
  const legends = leg.lessons.filter((l) => passed(p, l.key)).length;
  if (tierDone(p, leg)) return RANKS[4];
  if (tierDone(p, pro) && legends >= 6) return RANKS[3];
  if (tierDone(p, pro)) return RANKS[2];
  if (tierDone(p, f)) return RANKS[1];
  return RANKS[0];
}

/** Experience points: lesson stars weighted by tier, plus clean shots. */
export function xpOf(p) {
  let xp = 0;
  for (const t of TIERS) for (const l of t.lessons) xp += (p.progress[l.key] || 0) * t.xp;
  return xp + (p.stats.clean || 0) * 5;
}

/** Things that just opened because `key` was passed for the first time. */
export function newlyUnlocked(p, key) {
  const out = [];
  for (const [bow, k] of Object.entries(BOW_UNLOCKS)) if (k === key) out.push({ type: 'bow', id: bow });
  if (key === GOLDEN_UNLOCK) out.push({ type: 'golden' });
  return out;
}
