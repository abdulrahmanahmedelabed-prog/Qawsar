import test from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, LESSONS, starsFor, goalText } from '../docs/play/lessons.js';
import * as P from '../docs/play/physics.js';

test('three tiers of twelve lessons with unique keys', () => {
  assert.equal(TIERS.length, 3);
  for (const t of TIERS) assert.equal(t.lessons.length, 12);
  assert.equal(new Set(LESSONS.map((l) => l.key)).size, 36);
});

test('every lesson has a tip, a goal text and valid bows/arrows', () => {
  for (const l of LESSONS) {
    assert.ok(l.tip.length > 20, l.key);
    assert.ok(goalText(l).length > 5, l.key);
    assert.equal(l.goal.stars.length, 3, l.key);
    if (l.setup.bow) assert.ok(P.BOWS[l.setup.bow], l.key);
    if (l.setup.arrow) assert.ok(P.ARROWS[l.setup.arrow], l.key);
  }
});

test('stars follow the thresholds', () => {
  const l = LESSONS.find((x) => x.key === 'f1');
  assert.equal(starsFor(l, { total: 30 }), 0);
  assert.equal(starsFor(l, { total: 36 }), 1);
  assert.equal(starsFor(l, { total: 60 }), 3);
});

test('the legendary distance goals are reachable with the lesson bow', () => {
  const O = { x: 0, y: 1.5, z: -0.3 };
  for (const key of ['l1', 'l2']) {
    const l = LESSONS.find((x) => x.key === key);
    const b = { ...P.BOWS[l.setup.bow], drawWeight: l.setup.drawWeight, ...(l.mech.bowPatch || {}) };
    const a = P.ARROWS[l.setup.arrow];
    const L = P.launch(b, a, 1, { temperature: 25, humidity: 40 });
    const best = P.maxRange(O, L.speed, P.flightParams(a, { temperature: 25, humidity: 40 }));
    assert.ok(best.range >= l.goal.stars[2], `${key}: ${best.range.toFixed(0)} < ${l.goal.stars[2]}`);
  }
});
