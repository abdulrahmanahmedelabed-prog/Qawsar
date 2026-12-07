import test from 'node:test';
import assert from 'node:assert/strict';
import { BowTrainer } from '../docs/play/trainer.js';

/** Feed a scripted shot at 60 Hz: raise, hold (with sway), optional flinch, shock, follow-through. */
function shoot(tr, { sway = 2, flinch = 0, jump = 0, hold = 2.5, t0 = 0 } = {}) {
  const dt = 1 / 60;
  let t = t0;
  const ev = (gx, gy, acc) => tr.sample({ timeStamp: t * 1000, rotationRate: { beta: gx, gamma: gy, alpha: 0 }, acceleration: { x: acc, y: 0, z: 0 } });
  for (let i = 0; i < 30; i++, t += dt) ev(45, 10, 0);                   // raising the bow
  for (let i = 0; i < hold * 60; i++, t += dt) {
    const late = hold * 60 - i < 15;                                    // the last quarter second
    const k = late && flinch ? flinch : 1;
    ev(sway * k * Math.sin(i * 0.3), sway * k * Math.cos(i * 0.23), 0);
  }
  ev(0, 0, 40); t += dt;                                                // the shock of the shot
  for (let i = 0; i < 40; i++, t += dt) ev(-20, jump * Math.exp(-i / 6), 2);
  for (let i = 0; i < 60; i++, t += dt) ev(40, 0, 0);                   // lowering the bow
  return t;
}

test('a steady, clean shot scores high with no warnings', () => {
  const tr = new BowTrainer();
  const shots = []; tr.on((type, s) => type === 'shot' && shots.push(s));
  shoot(tr, { sway: 1.5 });
  assert.equal(shots.length, 1);
  assert.ok(shots[0].steadiness >= 70, `steadiness ${shots[0].steadiness}`);
  assert.ok(shots[0].flinch < 1.8);
  assert.ok(Math.abs(shots[0].jumpSide) < 120);
});

test('movement just before the release is reported as a flinch', () => {
  const tr = new BowTrainer();
  const shots = []; tr.on((type, s) => type === 'shot' && shots.push(s));
  shoot(tr, { sway: 1.5, flinch: 5 });
  assert.ok(shots[0].flinch > 1.8, `flinch ${shots[0].flinch}`);
  assert.match(shots[0].tips.join(' '), /توقّع الإطلاق/);
});

test('a bow that jumps left after the shot is flagged as grip torque', () => {
  const tr = new BowTrainer();
  const shots = []; tr.on((type, s) => type === 'shot' && shots.push(s));
  shoot(tr, { sway: 1.5, jump: -300 });
  assert.ok(shots[0].jumpSide < -120);
  assert.match(shots[0].tips.join(' '), /اليسار/);
});

test('several shots build a session summary', () => {
  const tr = new BowTrainer();
  let t = 0;
  for (let i = 0; i < 3; i++) t = shoot(tr, { sway: 2, t0: t + 1 });
  const s = tr.summary();
  assert.equal(s.count, 3);
  assert.ok(s.hold > 2 && s.hold < 3, `hold ${s.hold}`);
});

/** Same shot as a phone without a gyroscope reports it: only accelerationIncludingGravity. */
function shootNoGyro(tr, { cantDeg = 0, sway = 0.3, noise = 0.03, t0 = 0, seed = 1 } = {}) {
  const dt = 1 / 60, G = 9.81, D = Math.PI / 180;
  let t = t0, s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const ev = (pitchDeg, lin = 0) => {
    const p = pitchDeg * D, c = cantDeg * D;
    const g = { x: G * Math.sin(c) + lin + noise * rnd(), y: G * Math.cos(c) * Math.cos(p) + noise * rnd(), z: -G * Math.sin(p) + noise * rnd() };
    tr.sample({ timeStamp: t * 1000, rotationRate: null, acceleration: null, accelerationIncludingGravity: g });
  };
  for (let i = 0; i < 40; i++, t += dt) ev(-50 + i * 1.25);                       // raising the bow fast
  for (let i = 0; i < 150; i++, t += dt) ev(sway * Math.sin(i * 0.15));            // holding, 2.5 s
  ev(0, 35); t += dt;                                                              // the shock of the shot
  for (let i = 0; i < 30; i++, t += dt) ev(-i * 0.8, i < 3 ? 10 : 0);
  for (let i = 0; i < 60; i++, t += dt) ev(-24 - i * 1.2);                         // lowering
  return t;
}

test('without a gyroscope the trainer still detects the shot from tilt and shock', () => {
  const tr = new BowTrainer();
  const shots = [], modes = [];
  tr.on((type, d) => { if (type === 'shot') shots.push(d); if (type === 'mode') modes.push(d.mode); });
  shootNoGyro(tr, { cantDeg: 5 });
  assert.deepEqual(modes, ['tilt']);
  assert.equal(shots.length, 1);
  const s = shots[0];
  assert.equal(s.mode, 'tilt');
  assert.equal(s.jumpSide, null);                       // cannot be measured without a gyroscope
  assert.ok(s.holdTime > 1.8 && s.holdTime < 3.2, `hold ${s.holdTime}`);
  assert.ok(Math.abs(s.cant - 5) < 1, `cant ${s.cant}`);
  assert.match(s.tips.join(' '), /مائل 5°/);
  assert.ok(s.steadiness > 40, `steadiness ${s.steadiness}`);
});

test('a steady hold signals once, and calibration zeroes the cant', () => {
  const tr = new BowTrainer();
  const ev = []; tr.on((type) => ev.push(type));
  shoot(tr, { sway: 0.3 });
  assert.equal(ev.filter((e) => e === 'steady').length, 1);
  const t2 = new BowTrainer();
  const end = shootNoGyro(t2, { cantDeg: 6 });
  assert.equal(t2.calibrate(), false);                       // the bow is being lowered: refused
  const G = 9.81, c = 6 * Math.PI / 180;                     // hold it upright and still for a second
  for (let i = 0; i < 60; i++) t2.sample({ timeStamp: (end + i / 60) * 1000, accelerationIncludingGravity: { x: G * Math.sin(c), y: G * Math.cos(c), z: 0 } });
  assert.ok(t2.calibrate());
  const after = []; t2.on((type, s) => type === 'shot' && after.push(s));
  shootNoGyro(t2, { cantDeg: 6, t0: end + 3 });
  assert.ok(Math.abs(after[0].cant) < 1.5, `cant after calibration ${after[0].cant}`);
});

test('falling steadiness over a session raises a fatigue warning', () => {
  const tr = new BowTrainer();
  const warn = []; tr.on((type, d) => type === 'fatigue' && warn.push(d));
  let t = 0;
  for (let i = 0; i < 3; i++) t = shoot(tr, { sway: 0.8, t0: t + 1 });
  for (let i = 0; i < 3; i++) t = shoot(tr, { sway: 6, t0: t + 1 });
  assert.equal(warn.length, 1);
  assert.ok(warn[0].first - warn[0].recent >= 15);
});
