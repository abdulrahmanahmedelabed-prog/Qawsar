import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../docs/play/physics.js';
import { analyze, buildCustom, sightTape, DEFAULT_CUSTOM, verdict } from '../docs/play/lab.js';
import { scoreAt, newSession, addArrow, undoArrow, stats, advice, toCSV, finished } from '../docs/play/scorebook.js';

test('heavier bows shoot faster and farther', () => {
  const a = P.ARROWS.carbonTarget;
  const light = analyze({ ...P.BOWS.arabic, drawWeight: 30 }, a);
  const heavy = analyze({ ...P.BOWS.arabic, drawWeight: 60 }, a);
  assert.ok(heavy.speed > light.speed && heavy.maxRange > light.maxRange);
  // drop and wind drift grow with distance
  const r = heavy.rows.filter((x) => x.reach);
  for (let i = 1; i < r.length; i++) { assert.ok(r[i].drop > r[i - 1].drop); assert.ok(r[i].drift > r[i - 1].drift); }
});

test('a measured chronograph speed is matched exactly', () => {
  const { bow, arrow } = buildCustom({ ...DEFAULT_CUSTOM, measuredFps: 190 });
  assert.ok(Math.abs(P.launch(bow, arrow).speed / 0.3048 - 190) < 0.01);
});

test('sight tape marks go down with distance and fit real marks', () => {
  const { bow, arrow } = buildCustom(DEFAULT_CUSTOM);
  const t = sightTape(bow, arrow, {});
  assert.equal(t.marks[0].mm, 0);
  for (let i = 1; i < t.marks.length; i++) assert.ok(t.marks[i].mm > t.marks[i - 1].mm);
  const c = sightTape(bow, arrow, {}, { calib: [{ d: 20, mm: 10 }, { d: 50, mm: 40 }] });
  const at = (d) => c.marks.find((m) => m.d === d).mm;
  assert.ok(c.calibrated && Math.abs(at(20) - 10) < 0.01 && Math.abs(at(50) - 40) < 0.01);
});

test('arrows that are too light for the bow are flagged', () => {
  const { bow, arrow } = buildCustom({ ...DEFAULT_CUSTOM, drawWeight: 70, arrowGrains: 300 });
  assert.match(verdict(analyze(bow, arrow)).join(' '), /خفيف جداً/);
});

test('scoring follows the ring lines, touching a line scores higher', () => {
  assert.deepEqual(scoreAt(0, 0, 122), { s: 10, X: true });
  assert.equal(scoreAt(6.2, 0, 122).s, 10); // 10 ring radius 6.1 cm, arrow touches it
  assert.equal(scoreAt(7, 0, 122).s, 9);
  assert.equal(scoreAt(61, 0, 122).s, 1);
  assert.equal(scoreAt(70, 0, 122).s, 0);
});

test('sessions: ends, undo, totals and sight advice', () => {
  const s = newSession('wa30');
  for (let i = 0; i < 36; i++) addArrow(s, 8, 6, null); // a tight group high and to the right
  assert.equal(s.ends.length, 6);
  assert.ok(finished(s));
  undoArrow(s); assert.ok(!finished(s));
  addArrow(s, null, null, 'X');
  const st = stats(s);
  assert.equal(st.n, 36);
  assert.ok(st.sightMm.up > 0 && st.sightMm.right > 0); // pin follows the arrows
  assert.match(advice(s, st).join(' '), /حرّك المِهداف للأعلى/);
  assert.equal(toCSV([s]).split('\n').length, 37);
});

test('a challenge with a bow-lab bow verifies on a device without that bow', async () => {
  const CH = await import('../docs/play/challenge.js');
  const { bow, arrow } = buildCustom({ ...DEFAULT_CUSTOM, drawWeight: 35 });
  const cfg = { v: 1, n: 'x', bow: 'custom', dw: 35, arrow: 'custom', tg: 'face', d: 18, windSpeed: 0, windFrom: 90, gust: false, T: 20, H: 50, A: 0, ...CH.customForCode(bow, arrow) };
  // find a pitch that hits, then score six identical shots
  const pitch = P.solvePitch({ x: 0, y: 1.5, z: 0 }, P.launch({ ...bow }, arrow, 1, { temperature: 20, humidity: 50 }).speed, P.flightParams(arrow, { temperature: 20, humidity: 50 }), 18, 1.3);
  const shots = Array.from({ length: 6 }, (_, i) => CH.quantize(i * 3, 0, pitch, 1));
  const scores = shots.map((q) => CH.flyShot(cfg, q));
  assert.ok(scores.every((s) => s > 0));
  const code = CH.encode({ ...cfg, shots, ps: scores, s: scores.reduce((a, b) => a + b, 0) });
  const back = CH.decode(code);
  assert.equal(back.cb.drawLength, bow.drawLength);
  assert.ok(CH.verify(back).ok);
  assert.throws(() => CH.decode(CH.encode({ ...cfg, cb: { ...cfg.cb, storage: 9 }, shots, s: 1 })));
});
