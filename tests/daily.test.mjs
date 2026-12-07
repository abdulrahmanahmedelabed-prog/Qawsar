import test from 'node:test';
import assert from 'node:assert/strict';
import { dayNumber, dailyConditions, msUntilNext } from '../docs/play/daily.js';
import * as P from '../docs/play/physics.js';

test('challenge numbers count UTC days from 1 Dec 2026', () => {
  assert.equal(dayNumber(new Date(Date.UTC(2026, 11, 1, 0, 0))), 1);
  assert.equal(dayNumber(new Date(Date.UTC(2026, 11, 1, 23, 59))), 1);
  assert.equal(dayNumber(new Date(Date.UTC(2026, 11, 7, 12))), 7);
});

test('the same day gives everyone the same conditions; days differ', () => {
  assert.deepEqual(dailyConditions(7), dailyConditions(7));
  const seen = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(dailyConditions(i + 1))));
  assert.equal(seen.size, 30);
});

test('conditions stay in fair ranges and every bow can reach the target', () => {
  for (let n = 1; n <= 365; n++) {
    const c = dailyConditions(n);
    assert.ok(P.BOWS[c.bow], c.bow);
    assert.ok(c.distance >= 20 && c.distance <= 75);
    assert.ok(c.windSpeed >= 0 && c.windSpeed <= 7);
    const b = P.BOWS[c.bow], a = P.ARROWS[b.arrow];
    const L = P.launch(b, a, 1, { temperature: c.temperature, humidity: c.humidity });
    assert.ok(P.maxRange({ x: 0, y: 1.5, z: -0.3 }, L.speed, P.flightParams(a, {})).range > c.distance + 50);
  }
});

test('the next challenge is less than a day away', () => {
  const ms = msUntilNext(new Date(Date.UTC(2026, 11, 7, 18)));
  assert.equal(ms, 6 * 3600000);
});
