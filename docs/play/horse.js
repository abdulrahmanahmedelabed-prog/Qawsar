// قوسر — الفرس العربي
// An Arabian horse built from code: a barrel-shaped body, an arched neck, a fine wedge head with
// a dished profile, ears, eyes and nostrils, a flowing mane and a high-carried tail, and four
// legs with real joints (shoulder/hip, knee/hock, fetlock, hoof). It gallops with the four-beat
// footfall of a real gallop: the body rocks and rises, the neck nods, the mane and tail stream.
// Local frame: the horse faces +x, the ground is y = 0, the saddle seat is at about y = 1.66.
import * as THREE from 'three';
import { loft } from './shapes.js';

const lambert = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A tube along a curve whose radius varies along it: rFn(u) → [ry, rz] (u from 0 to 1). */
function vtube(curve, rFn, material, segs = 24, radial = 14) {
  // the curves lie in the side plane (xy): the normal is in that plane, the binormal across the horse (z)
  const Z = new THREE.Vector3(0, 0, 1);
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, p = curve.getPointAt(u), [ry, rz] = rFn(u);
    const tg = curve.getTangentAt(u), n = new THREE.Vector3(-tg.y, tg.x, 0).normalize(), b = Z;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(p.x + (n.x * c * ry + b.x * s * rz), p.y + (n.y * c * ry + b.y * s * rz), p.z + (n.z * c * ry + b.z * s * rz));
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.castShadow = true;
  return m;
}
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const curve = (...pts) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));

export function buildHorse({ coat = '#7a4526', points = '#1d140e', blaze = true } = {}) {
  const C = { coat: lambert(coat), dark: lambert(points), hoof: lambert('#2b2622'), eye: lambert('#0c0907'), pink: lambert('#5a3a33'), white: lambert('#efe9de') };
  const horse = new THREE.Group();     // follows the ground, turned by the riding direction
  const body = new THREE.Group();      // rocks and rises with the gait
  horse.add(body);

  // barrel: deep through the girth, a short back, the croup level and round (Arabian)
  const barrel = vtube(curve([-0.78, 1.33], [-0.45, 1.3], [0, 1.27], [0.42, 1.3], [0.7, 1.36]),
    (u) => { const r = 0.24 + 0.12 * Math.sin(Math.PI * Math.min(1, u * 1.15)); return [r * 1.05, r * 0.78]; }, C.coat, 28, 18);
  body.add(barrel);
  const croup = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), C.coat); croup.scale.set(0.32, 0.3, 0.27); croup.position.set(-0.62, 1.38, 0); croup.castShadow = true; body.add(croup);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), C.coat); chest.scale.set(0.26, 0.3, 0.25); chest.position.set(0.62, 1.3, 0); chest.castShadow = true; body.add(chest);
  for (const z of [-1, 1]) { // shoulders and thighs give the side its muscle
    const sh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), C.coat); sh.scale.set(0.22, 0.3, 0.08); sh.position.set(0.5, 1.28, 0.17 * z); sh.rotation.z = -0.35; body.add(sh);
    const th = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), C.coat); th.scale.set(0.25, 0.3, 0.08); th.position.set(-0.6, 1.25, 0.17 * z); th.rotation.z = 0.25; body.add(th);
  }

  // arched neck and the fine head with a dished face
  const neckG = new THREE.Group(); neckG.position.set(0.66, 1.45, 0); body.add(neckG);
  neckG.add(vtube(curve([0, 0], [0.18, 0.28], [0.34, 0.52], [0.45, 0.66]), (u) => { const r = 0.21 - 0.11 * u; return [r * 1.15, r * 0.72]; }, C.coat, 20, 16));
  const headG = new THREE.Group(); headG.position.set(0.45, 0.66, 0); neckG.add(headG);
  // head: a broad cheek (jowl) under the poll, a long straight-to-dished face tapering to a soft muzzle
  const coatC = new THREE.Color(coat), white = new THREE.Color('#efe9de');
  headG.add(loft([[-0.07, 0.0], [0.03, -0.04], [0.12, -0.05], [0.27, -0.17], [0.39, -0.28], [0.45, -0.34]], (u) => {
    const ry = 0.135 - 0.073 * smooth(0, 0.75, u) + 0.014 * smooth(0.8, 0.95, u) - 0.03 * smooth(0.95, 1, u);
    const rz = 0.088 - 0.034 * smooth(0, 0.7, u) + 0.012 * smooth(0.8, 0.95, u) - 0.02 * smooth(0.95, 1, u);
    return [ry, rz];
  }, (p, n, u) => (blaze && n.y > 0 && u > 0.3 && u < 0.86 && Math.abs(p.z) < 0.019 - 0.012 * smooth(0.45, 0.86, u) ? white : coatC), { segs: 44, radial: 48 })); // the blaze is painted into the skin
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), lambert('#4a2e1e')); muzzle.scale.set(0.068, 0.06, 0.056); muzzle.position.set(0.415, -0.33, 0); headG.add(muzzle);
  const lip = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), C.dark); lip.scale.set(0.045, 0.02, 0.04); lip.position.set(0.385, -0.37, 0); headG.add(lip);
  for (const z of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 8), C.coat); ear.scale.set(1, 1, 0.6); ear.position.set(-0.04, 0.15, 0.045 * z); ear.rotation.set(0.18 * z, 0, -0.15); headG.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), C.eye); eye.position.set(0.1, -0.02, 0.078 * z); headG.add(eye);
    const brow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), C.coat); brow.scale.set(0.03, 0.012, 0.02); brow.position.set(0.1, 0.0, 0.074 * z); headG.add(brow);
    const nost = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), C.eye); nost.scale.set(0.022, 0.012, 0.01); nost.position.set(0.44, -0.31, 0.038 * z); nost.rotation.z = -0.8; headG.add(nost);
  }
  // bridle and reins
  const strap = lambert('#3a2414');
  const nb = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 20), strap); nb.position.set(0.3, -0.21, 0); nb.rotation.set(Math.PI / 2, 0, 0.55); nb.scale.set(1, 0.8, 1); headG.add(nb);

  // mane along the crest and a forelock, in strands that stream
  const mane = [];
  const hair = lambert('#1a110b', { side: THREE.DoubleSide });
  const crest = curve([0, 0.14], [0.16, 0.42], [0.3, 0.64], [0.42, 0.8]);
  for (let i = 0; i < 18; i++) {
    const u = i / 17, p = crest.getPointAt(u);
    const s = new THREE.Group(); s.position.copy(p); neckG.add(s);
    const len = 0.2 - u * 0.06, lock = new THREE.Mesh(new THREE.ConeGeometry(0.035, len, 5, 1, true), hair);
    lock.scale.set(1, 1, 0.35); lock.position.set(0, -len / 2, 0.035 * (i % 2 ? 1 : 0.6)); lock.rotation.z = Math.PI; s.add(lock);
    mane.push(s);
  }
  const forelock = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 5, 1, true), hair); forelock.position.set(0.04, 0.08, 0); forelock.rotation.z = Math.PI + 0.9; headG.add(forelock);
  // tail: carried high from the croup, flowing down
  const tailG = new THREE.Group(); tailG.position.set(-0.94, 1.48, 0); body.add(tailG);
  const tail = vtube(curve([0, 0], [-0.12, 0.04], [-0.24, -0.12], [-0.3, -0.42], [-0.28, -0.78]), (u) => { const r = 0.05 + 0.05 * Math.sin(Math.PI * Math.min(1, u * 1.4)); return [r, r * 0.7]; }, C.dark, 20, 10);
  tailG.add(tail);

  // legs: shoulder/hip → knee (or hock) → fetlock → hoof, each joint a pivot
  const legs = [];
  const leg = (x, z, fore) => {
    const top = new THREE.Group(); top.position.set(x, fore ? 1.18 : 1.2, z); body.add(top);
    const upperLen = fore ? 0.46 : 0.5;
    top.add(vtube(curve([0, 0.1], [fore ? 0.02 : -0.03, -upperLen / 2], [0, -upperLen]), (u) => { const r = (fore ? 0.105 : 0.13) * (1 - 0.55 * u); return [r * 1.2, r]; }, C.coat, 10, 12));
    const knee = new THREE.Group(); knee.position.set(0, -upperLen, 0); top.add(knee);
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(fore ? 0.05 : 0.055, 12, 8), C.coat); knee.add(kneeCap);
    const cannonLen = fore ? 0.4 : 0.42;
    knee.add(vtube(curve([0, 0], [0, -cannonLen]), (u) => [0.042 - 0.006 * u, 0.034], C.dark, 8, 10));
    const fet = new THREE.Group(); fet.position.set(0, -cannonLen, 0); knee.add(fet);
    const fj = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), C.dark); fet.add(fj);
    fet.add(vtube(curve([0, 0], [0.04, -0.12]), () => [0.036, 0.032], C.dark, 4, 10));
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.08, 14), C.hoof); hoof.position.set(0.05, -0.16, 0); fet.add(hoof);
    legs.push({ top, knee, fet, fore });
  };
  for (const z of [-0.15, 0.15]) { leg(0.56, z, true); leg(-0.62, z, false); }

  // saddle: a shaped leather seat with a raised pommel and cantle, a woven saddle cloth, girth and stirrups
  const tack = new THREE.Group(); body.add(tack);
  const seat = vtube(curve([-0.34, 1.64], [0, 1.6], [0.3, 1.64]), (u) => [0.04 + 0.02 * Math.sin(u * Math.PI), 0.22], lambert('#5a2e18'), 12, 16);
  tack.add(seat);
  const leather = lambert('#5a2e18', { side: THREE.DoubleSide });
  const arch = (x, r, tilt) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 8, 18, Math.PI), leather); m.scale.set(1, 0.55, 1); m.rotation.set(0, Math.PI / 2, 0); m.rotateX(tilt); m.position.set(x, 1.6, 0); m.castShadow = true; tack.add(m); };
  arch(0.3, 0.2, -0.35);   // pommel, leaning forward
  arch(-0.33, 0.23, 0.4);  // cantle, leaning back
  
  // the saddle cloth drapes over the barrel, edged in gold
  const drape = (r, len, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28, 1, true, 0.42, 2.3), m); c.rotation.z = Math.PI / 2; c.position.set(-0.02, 1.27, 0); c.castShadow = true; tack.add(c); };
  drape(0.375, 0.84, lambert('#d9b348', { side: THREE.DoubleSide }));
  drape(0.385, 0.76, lambert('#8c1f24', { side: THREE.DoubleSide }));
  const girth = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 6, 26), lambert('#3a2414')); girth.position.set(0.25, 1.28, 0); girth.rotation.y = Math.PI / 2; girth.scale.set(0.82, 1.12, 1); tack.add(girth);
  const stirrups = [];
  for (const z of [-1, 1]) {
    const leather = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.01), lambert('#3a2414')); leather.position.set(0.12, 1.4, 0.3 * z); tack.add(leather);
    const iron = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14), lambert('#8d8a82')); iron.position.set(0.12, 1.17, 0.31 * z); iron.rotation.y = Math.PI / 2; tack.add(iron); stirrups.push(iron);
  }
  // reins from the bit to the pommel
  const rein = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#2a1a0e' })); horse.add(rein);

  let lastX = null, speed = 0, phase = 0;
  const out = { group: horse, bob: 0 };
  out.update = (x, dir, t, visible, dt = 1 / 60) => {
    horse.visible = visible;
    if (lastX != null && dt > 0) speed += (Math.abs(x - lastX) / dt - speed) * Math.min(1, dt * 4);
    lastX = x;
    horse.position.set(x, 0, 0);
    horse.rotation.y = dir > 0 ? 0 : Math.PI;
    const gallop = smooth(0.8, 3, speed), f = 1.6 + 0.25 * speed; // strides per second
    phase += dt * f;
    const P = (o) => 2 * Math.PI * (phase + o);
    // four-beat gallop: hind left, hind right, fore left, fore right, then a moment of suspension
    const offs = [0.42, 0.0, 0.52, 0.1]; // order of the legs array: fore z−, hind z−, fore z+, hind z+
    legs.forEach((l, i) => {
      const a = P(offs[i]), sw = Math.sin(a);
      if (l.fore) {
        l.top.rotation.z = gallop * (0.55 * sw);
        l.knee.rotation.z = -gallop * 1.1 * Math.max(0, Math.sin(a + 1.2)); // the knee folds as the leg swings forward
        l.fet.rotation.z = gallop * 0.5 * Math.max(0, Math.sin(a + 0.6)) - 0.05;
      } else {
        l.top.rotation.z = gallop * (0.5 * sw);
        l.knee.rotation.z = gallop * 0.9 * Math.max(0, Math.sin(a - 1.3)) + 0.12; // the hock bends the other way
        l.fet.rotation.z = -gallop * 0.45 * Math.max(0, Math.sin(a - 0.7)) - 0.1;
      }
      if (!gallop) { l.top.rotation.z = 0; }
    });
    // body: rocks nose-up/nose-down once a stride and rises in the suspension
    const rock = Math.sin(P(0.25));
    body.rotation.z = gallop * 0.07 * rock;
    out.bob = gallop * 0.06 * (0.5 + 0.5 * Math.sin(P(0.75))) + (1 - gallop) * 0.006 * Math.sin(t * 1.4);
    body.position.y = out.bob;
    neckG.rotation.z = -gallop * 0.12 * rock + (1 - gallop) * 0.03 * Math.sin(t * 0.7);
    headG.rotation.z = gallop * 0.08 * rock;
    mane.forEach((m, i) => { m.rotation.z = 0.2 + gallop * (0.35 + 0.15 * Math.sin(P(0.1) + i * 0.6)) + 0.05 * Math.sin(t * 2 + i); });
    tailG.rotation.z = gallop * (0.5 + 0.1 * Math.sin(P(0.3))) + (1 - gallop) * 0.08 * Math.sin(t * 1.3);
    tailG.rotation.x = (1 - gallop) * 0.15 * Math.sin(t * 0.9); // swish at rest
    stirrups.forEach((s, i) => { s.position.x = 0.12 + 0.02 * Math.sin(P(0.2) + i); });
    // reins
    body.updateMatrixWorld(true);
    const bit = headG.localToWorld(V(0.34, -0.24, 0)), hand = V(0.3, 1.82 + out.bob, 0).applyMatrix4(horse.matrixWorld);
    const toLocal = (p) => horse.worldToLocal(p.clone());
    rein.geometry.dispose(); rein.geometry = new THREE.BufferGeometry().setFromPoints([toLocal(bit), toLocal(bit).lerp(toLocal(hand), 0.5).add(V(0, -0.08, 0)), toLocal(hand)]);
  };
  return out;
}
