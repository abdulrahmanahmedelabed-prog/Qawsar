import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../docs/play/physics.js';

const O = { x: 0, y: 1.5, z: 0 };

test('every bow launches its default arrow at a realistic speed (35–110 m/s)', () => {
  for (const [id, bow] of Object.entries(P.BOWS)) {
    const { speed } = P.launch(bow, P.ARROWS[bow.arrow]);
    assert.ok(speed > 35 && speed < 110, `${id}: ${speed}`);
  }
});

test('partial draw gives less speed than full draw', () => {
  const b = P.BOWS.arabic, a = P.ARROWS.cane;
  assert.ok(P.launch(b, a, 0.6).speed < P.launch(b, a, 1).speed);
});

test('heavier arrow is slower but carries more momentum', () => {
  const b = P.BOWS.longbow;
  const light = P.launch(b, P.ARROWS.cane), heavy = P.launch(b, P.ARROWS.longbowWar);
  assert.ok(heavy.speed < light.speed);
  assert.ok(heavy.momentum > light.momentum);
});

test('humidity weakens a composite bow but not a modern recurve', () => {
  const dry = { humidity: 30 }, wet = { humidity: 95 };
  assert.ok(P.launch(P.BOWS.turkish, P.ARROWS.cane, 1, wet).speed < P.launch(P.BOWS.turkish, P.ARROWS.cane, 1, dry).speed);
  assert.equal(P.launch(P.BOWS.recurve, P.ARROWS.carbonTarget, 1, wet).speed, P.launch(P.BOWS.recurve, P.ARROWS.carbonTarget, 1, dry).speed);
});

test('air density: standard ≈ 1.22, lower when hot/humid or high', () => {
  const std = P.airDensity(15, 0, 0);
  assert.ok(Math.abs(std - 1.225) < 0.005, std);
  assert.ok(P.airDensity(35, 90, 0) < std);
  assert.ok(P.airDensity(15, 0, 2000) < std * 0.85);
  // humidity alone changes density by under 1 %
  assert.ok(Math.abs(P.airDensity(20, 100, 0) - P.airDensity(20, 0, 0)) / P.airDensity(20, 0, 0) < 0.01);
});

test('without drag the integrator matches the vacuum formula', () => {
  const p = { k: 0, mass: 0.03, wind: { x: 0, y: 0, z: 0 }, windProfile: false };
  const v = 50, pitch = 30, rad = pitch * Math.PI / 180;
  const r = P.simulate({ x: 0, y: 0.0001, z: 0 }, P.aimVector(0, pitch), v, p, { dt: 1 / 1000 });
  const expected = (v * v * Math.sin(2 * rad)) / P.G;
  assert.ok(Math.abs(-r.end.z - expected) < 0.2, `${-r.end.z} vs ${expected}`);
});

test('drag slows the arrow', () => {
  const a = P.ARROWS.cane, { speed } = P.launch(P.BOWS.arabic, a);
  const r = P.simulate(O, P.aimVector(0, 3), speed, P.flightParams(a), { untilRange: 50 });
  assert.ok(r.speed < speed * 0.97 && r.speed > speed * 0.7);
});

test('wind from the right pushes the arrow left; headwind shortens range', () => {
  const a = P.ARROWS.cane, { speed } = P.launch(P.BOWS.arabic, a);
  const right = P.simulate(O, P.aimVector(0, 3), speed, P.flightParams(a, { wind: P.windVector(6, 90) }), { untilRange: 50 });
  assert.ok(right.end.x < -0.05, right.end.x);
  const calm = P.maxRange(O, speed, P.flightParams(a));
  const head = P.maxRange(O, speed, P.flightParams(a, { wind: P.windVector(8, 0) }));
  assert.ok(head.range < calm.range);
});

test('solvePitch hits the requested point', () => {
  const a = P.ARROWS.carbonTarget, { speed } = P.launch(P.BOWS.recurve, a), p = P.flightParams(a);
  const pitch = P.solvePitch(O, speed, p, 70, 1.3);
  const r = P.simulate(O, P.aimVector(0, pitch), speed, p, { untilRange: 70 });
  assert.ok(Math.abs(r.end.y - 1.3) < 0.02, r.end.y);
  assert.equal(P.solvePitch(O, 20, p, 500, 1.3), null);
});
