// Duels and the archery race (سباق الرماية): skill only. No wagers, no purchases, no ads:
// the prize is a title and a medal, as in the lawful races (السَّبَق) of the early archers.
export const OPPONENTS = [
  { id: 'saad', ar: 'سعد، ابن الحيّ', en: 'Saad, the village lad', mu: 4.6, sd: 2.4, d: 15 },
  { id: 'khawla', ar: 'خولة، رامية القبيلة', en: 'Khawla, the tribe\'s archer', mu: 5.6, sd: 2.1, d: 18 },
  { id: 'amer', ar: 'عامر، حارس القافلة', en: 'Amer, caravan guard', mu: 6.4, sd: 1.9, d: 20 },
  { id: 'layla', ar: 'ليلى، صيّادة البادية', en: 'Layla, desert huntress', mu: 7.1, sd: 1.7, d: 25 },
  { id: 'abuhamza', ar: 'أبو حمزة، شيخ الرماة', en: 'Abu Hamza, the old master', mu: 7.8, sd: 1.4, d: 30 },
  { id: 'nusayba', ar: 'نُسيبة، بطلة السباق', en: 'Nusayba, race champion', mu: 8.4, sd: 1.2, d: 30 },
  { id: 'tariq', ar: 'الفارس طارق', en: 'Tariq the horseman', mu: 8.9, sd: 1.0, d: 35 },
];
export const MODES = [
  { id: 'calm', ar: 'ميدان هادئ', en: 'Calm range', need: 0, setup: { windSpeed: 1, gust: false, motion: 'static' } },
  { id: 'storm', ar: 'ريح عاصفة', en: 'Gale', need: 2, setup: { windSpeed: 7, gust: true, motion: 'static' }, harder: 0.9 },
  { id: 'moving', ar: 'هدف متحرك', en: 'Moving target', need: 4, setup: { windSpeed: 1, gust: false, motion: 'crossing', targetSpeed: 2 }, harder: 1.1 },
  { id: 'horse', ar: 'على ظهر الفرس', en: 'On horseback', need: 6, setup: { windSpeed: 1, gust: false, motion: 'static', distance: 10 }, mech: { arena: 'horse', archerMove: { speed: 7, span: 30 }, freeYaw: true }, harder: 1.3 },
];
export const TITLES = [[0, 'رامٍ ناشئ', 'Novice'], [1, 'رامٍ', 'Archer'], [3, 'رامٍ ماهر', 'Skilled archer'], [6, 'رامٍ حاذق', 'Expert archer'], [10, 'فارس الرماية', 'Knight of the bow'], [16, 'شيخ الرماة', 'Master of archers']];
export const titleOf = (wins, ar) => { let t = TITLES[0]; for (const x of TITLES) if (wins >= x[0]) t = x; return ar ? t[1] : t[2]; };
export const nextTitle = (wins) => TITLES.find((x) => x[0] > wins);
/** One arrow from the opponent: 0–10, harder conditions shake them too. */
export function oppArrow(o, mode, rnd = Math.random) {
  const g = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const v = Math.round(o.mu - (mode.harder || 0) + g * o.sd);
  return Math.max(0, Math.min(10, v));
}
/** A race: four rounds against rising opponents, ending with the champion of your level. */
export function raceBracket(beaten) {
  const top = Math.min(OPPONENTS.length - 1, Math.max(3, beaten + 1));
  return [top - 3, top - 2, top - 1, top].map((i) => OPPONENTS[i].id);
}
