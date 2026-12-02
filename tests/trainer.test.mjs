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
