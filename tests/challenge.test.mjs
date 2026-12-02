import test from 'node:test';
import assert from 'node:assert/strict';
import * as CH from '../docs/play/challenge.js';
import * as P from '../docs/play/physics.js';

const base = { v: 1, n: 'تجربة', bow: 'arabic', dw: 60, arrow: 'cane', tg: 'face', d: 30, windSpeed: 2, windFrom: 90, gust: true, T: 25, H: 40, A: 0 };
const pitch = P.solvePitch(CH.SHOT_ORIGIN, P.launch(P.BOWS.arabic, P.ARROWS.cane).speed, P.flightParams(P.ARROWS.cane, { temperature: 25, humidity: 40 }), 30, 1.3);

function round(shots) {
  const cfg = { ...base, shots: shots.map((s) => CH.quantize(...s)) };
  cfg.ps = cfg.shots.map((s) => CH.flyShot(cfg, s));
  cfg.s = cfg.ps.reduce((a, b) => a + b, 0);
  return cfg;
}

test('a well-aimed round scores and verifies', () => {
  const cfg = round([[1, 0.2, pitch, 1], [3, 0.2, pitch, 1], [5, 0.1, pitch, 1], [7, 0.3, pitch, 1], [9, 0.2, pitch, 1], [11, 0.2, pitch, 1]]);
  assert.ok(cfg.s >= 40, `score ${cfg.s}`);
  const back = CH.decode(CH.encode(cfg));
  assert.deepEqual(back, cfg);
  assert.equal(CH.verify(back).ok, true);
});

test('a tampered score is rejected', () => {
  const cfg = round([[1, 0, pitch, 1], [2, 0, pitch, 1], [3, 0, pitch, 1], [4, 0, pitch, 1], [5, 0, pitch, 1], [6, 0, pitch, 1]]);
  const fake = { ...cfg, s: cfg.s + 10, ps: cfg.ps.map((p, i) => (i === 0 ? p + 10 : p)) };
  assert.equal(CH.verify(CH.decode(CH.encode(fake))).ok, false);
});

test('bad codes throw', () => {
  assert.throws(() => CH.decode('hello'));
  assert.throws(() => CH.decode('QWS1.@@@'));
});

test('gusts and wind shift change the wind deterministically', () => {
  const a = CH.windAt({ windSpeed: 5, windFrom: 90, gust: true }, 3.21);
  const b = CH.windAt({ windSpeed: 5, windFrom: 90, gust: true }, 3.21);
  assert.deepEqual(a, b);
  assert.notEqual(CH.windAt({ windSpeed: 5, windFrom: 90, gust: true, windShift: true }, 20).from, a.from);
});
