// Posture analysis: synthetic poses (pixels, y down) for good and faulty form.
import assert from 'node:assert/strict';
import { analyse } from '../docs/play/posture.js';

function pose(o = {}) {
  const P = Array.from({ length: 33 }, () => ({ x: 0, y: 0, v: 1 }));
  const s = (i, x, y) => { P[i] = { x, y, v: 1 }; };
  // archer seen from the front, shooting to the viewer's left: left arm is the bow arm
  s(0, 500, 300); s(7, 520, 300 + (o.headTilt || 0)); s(8, 480, 300);            // nose, ears
  s(11, 560, 380); s(12, 440, 380 + (o.shoulderDrop || 0));                       // shoulders (left, right)
  s(13, 690, 380 - (o.bowElbowBend || 0)); s(15, 820, 380);                       // bow elbow, bow wrist
  s(14, 380, 335 + (o.drawElbowDrop || 0)); s(16, 470 + (o.anchorGap || 0), 340); // draw elbow, draw wrist near the face
  s(23, 540, 600); s(24, 460, 600); s(25, 545, 750); s(26, 455, 750);
  s(27, 560 + (o.feet || 0), 900); s(28, 440 - (o.feet || 0), 900);
  return P;
}
const byKey = (a) => Object.fromEntries(a.checks.map((c) => [c.key, c.ok]));

const good = analyse(pose());
assert.ok(good, 'a full draw is recognised');
assert.deepEqual(Object.values(byKey(good)).every(Boolean), true, JSON.stringify(good.checks));
assert.equal(good.score, 100);
assert.equal(good.bowLeft, true);

assert.equal(byKey(analyse(pose({ bowElbowBend: 60 }))).bowArm, false, 'bent bow arm');
assert.equal(byKey(analyse(pose({ drawElbowDrop: 70 }))).drawElbow, false, 'dropped draw elbow');
assert.equal(byKey(analyse(pose({ shoulderDrop: 30 }))).shoulders, false, 'tilted shoulders');
assert.equal(byKey(analyse(pose({ headTilt: 20 }))).head, false, 'tilted head');
assert.equal(byKey(analyse(pose({ feet: -50 }))).stance, false, 'feet too close');
assert.equal(analyse(pose({ anchorGap: 300 })), null, 'draw hand far from the face is not a full draw');
console.log('posture tests ok');
