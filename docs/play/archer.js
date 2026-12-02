// قوسر — الرامي: شخص ملثّم تظهر عيناه وشعره، يصلح أن يكون رجلاً أو امرأة
// A posable archer built from simple shapes. The body stands side-on to the
// target, the head turns to look down the arrow, and two-bone IK places the
// arms: the bow arm reaches along the aim, the drawing hand travels from the
// string to the anchor under the cheek as the bow is drawn.
//
// Local frame (same as the old figure): the archer faces −z, +y up. With the
// classic right-handed stance the chest faces +x and the left shoulder −z.
import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

const COLORS = {
  robe: '#d8c6a0', vest: '#5a4632', wrap: '#2c3550', litham: '#232a40', skin: '#b98a63',
  hair: '#2a1b12', leather: '#4b3322', boot: '#3a2a1c', eyeWhite: '#f1ece2', iris: '#3b2716',
};

/** Two-bone IK: elbow/knee position for a limb from S to H with lengths a, b, bending toward `pole`. */
function solveIK(S, H, a, b, pole) {
  const d = H.clone().sub(S);
  const len = Math.min(d.length(), a + b - 1e-4);
  const dir = d.normalize();
  const x = (a * a - b * b + len * len) / (2 * len);
  const y = Math.sqrt(Math.max(0, a * a - x * x));
  const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return { elbow: S.clone().addScaledVector(dir, x).addScaledVector(p, y), hand: S.clone().addScaledVector(dir, len) };
}

/** A capsule that can be stretched between two points every frame. */
function segment(parent, radius, material) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, 1, 4, 10), material);
  m.castShadow = true;
  parent.add(m);
  return (a, b) => {
    const d = b.clone().sub(a), len = d.length();
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(Y, d.normalize());
    m.scale.set(1, Math.max(0.01, len), 1);
  };
}

function lathe(points, material, segments = 28) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  return m;
}

export class ArcherRig {
  constructor() {
    this.group = new THREE.Group();
    const g = this.group;
    const M = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, lam(c, k === 'robe' || k === 'vest' ? { side: THREE.DoubleSide } : {})]));
    this.M = M;

    // ── body (fixed, turned side-on: chest toward +x)
    const body = new THREE.Group(); g.add(body);
    // long robe from the waist to the ankles (a gentle bell)
    const robe = lathe([[0.15, 1.02], [0.17, 0.9], [0.2, 0.6], [0.25, 0.3], [0.29, 0.1], [0.285, 0.08]], M.robe);
    robe.scale.set(0.85, 1, 1); body.add(robe);
    // chest and shoulders under a sleeveless vest
    const chest = lathe([[0.13, 0.98], [0.16, 1.1], [0.17, 1.28], [0.16, 1.38], [0.11, 1.46], [0.06, 1.5]], M.robe);
    chest.scale.set(0.72, 1, 1.12); body.add(chest);
    const vest = lathe([[0.145, 1.0], [0.172, 1.12], [0.178, 1.28], [0.168, 1.37]], M.vest);
    vest.scale.set(0.76, 1, 1.15); body.add(vest);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 8, 28), M.leather);
    belt.rotation.x = Math.PI / 2; belt.position.y = 1.0; belt.scale.set(0.8, 1.05, 1); body.add(belt);
    // boots peeking from under the robe, feet along the shooting line
    for (const z of [-0.2, 0.2]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.24), M.boot);
      boot.position.set(0.03, 0.05, z); boot.rotation.y = Math.PI / 2 * (z < 0 ? 0.15 : -0.1); boot.castShadow = true; body.add(boot);
    }
    // quiver on the back (−x), arrows showing
    const quiver = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.62, 12), M.leather);
    tube.castShadow = true; quiver.add(tube);
    for (let i = 0; i < 6; i++) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.2), lam('#c99b5a'));
      shaft.position.set((i % 3 - 1) * 0.018, 0.4, (Math.floor(i / 3) - 0.5) * 0.02); quiver.add(shaft);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.06, 0.022), lam(i % 2 ? '#d33c2a' : '#f1ead8'));
      fl.position.set(shaft.position.x, 0.46, shaft.position.z); quiver.add(fl);
    }
    quiver.position.set(-0.17, 1.22, 0.05); quiver.rotation.set(0.35, 0, -0.25); body.add(quiver);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 30), M.leather);
    strap.position.set(0, 1.22, 0); strap.rotation.set(0, Math.PI / 2, 0.6); strap.scale.set(1, 1.25, 0.7); body.add(strap);

    // ── head: skin, eyes, wrap over the hair, litham over nose and mouth
    const head = new THREE.Group(); g.add(head); this.head = head;
    head.position.set(0.0, 1.62, -0.02);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 18), M.skin);
    skull.scale.set(0.92, 1.12, 1); skull.castShadow = true; head.add(skull);
    // eyes look down the arrow (−z)
    for (const s of [-1, 1]) {
      const kohl = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), lam('#1a120c')); // dark kohl rim
      kohl.scale.set(0.024, 0.0135, 0.008); kohl.position.set(0.034 * s, 0.014, -0.0865); head.add(kohl);
      const white = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), M.eyeWhite);
      white.scale.set(0.02, 0.011, 0.008); white.position.set(0.034 * s, 0.014, -0.089); head.add(white);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 12, 8), M.iris);
      iris.position.set(0.034 * s, 0.014, -0.0958); head.add(iris);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      glint.position.set(0.034 * s + 0.003, 0.017, -0.1035); head.add(glint);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.006, 0.008), M.hair);
      brow.position.set(0.034 * s, 0.033, -0.093); brow.rotation.z = -0.12 * s; head.add(brow);
    }
    // turban-like wrap: upper part of a slightly larger sphere, plus a band
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.113, 26, 14, 0, Math.PI * 2, 0, 1.1), M.wrap);
    wrap.scale.set(0.95, 1.12, 1.02); wrap.castShadow = true; head.add(wrap);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.016, 8, 30), M.wrap);
    band.rotation.x = Math.PI / 2 - 0.12; band.position.y = 0.062; band.scale.set(0.94, 1.02, 1); head.add(band);
    // litham: lower part of the head, covering nose, mouth and neck
    const lit = new THREE.Mesh(new THREE.SphereGeometry(0.111, 26, 14, 0, Math.PI * 2, 1.72, Math.PI - 1.72), M.litham);
    lit.scale.set(0.95, 1.14, 1.04); lit.castShadow = true; head.add(lit);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M.litham);
    nose.position.set(0, -0.012, -0.104); nose.scale.set(0.8, 1.1, 0.7); head.add(nose);
    const neckWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.14, 14), M.litham);
    neckWrap.position.y = -0.14; head.add(neckWrap);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.32, 0.1), M.wrap); // loose end of the wrap
    tail.position.set(-0.05, -0.06, 0.1); tail.rotation.set(0.35, 0, 0.25); head.add(tail);
    // hair: locks escaping at the temples and a long braid down the back
    for (const s of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.07 * s, 0.05, -0.06), new THREE.Vector3(0.085 * s, 0.0, -0.05), new THREE.Vector3(0.09 * s, -0.05, -0.03)]), 8, 0.009, 6), M.hair);
      head.add(lock);
    }
    const braid = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0.1), new THREE.Vector3(0, -0.08, 0.13), new THREE.Vector3(-0.01, -0.2, 0.14), new THREE.Vector3(-0.02, -0.34, 0.12)]), 16, 0.022, 8), M.hair);
    braid.castShadow = true; head.add(braid);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 12), M.leather);
    tie.position.set(-0.02, -0.33, 0.12); tie.rotation.x = Math.PI / 2; head.add(tie);

    // ── arms (IK every frame)
    this.limbs = {
      lUpper: segment(g, 0.042, M.robe), lFore: segment(g, 0.036, M.robe),
      rUpper: segment(g, 0.042, M.robe), rFore: segment(g, 0.036, M.robe),
    };
    const glove = (parent) => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), M.leather); h.scale.set(1, 0.85, 1.2); h.castShadow = true; parent.add(h); return h; };
    this.lHand = glove(g); this.rHand = glove(g);
    for (const s of [-1, 1]) { // shoulders under the vest
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), M.vest); sh.position.set(0, 1.43, 0.17 * s); g.add(sh);
    }

    // ── bow and string
    this.bow = new THREE.Mesh(new THREE.BufferGeometry(), lam('#6b3d1c'));
    this.bow.castShadow = true; g.add(this.bow);
    this.string = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#f4ecd8' }));
    g.add(this.string);
    this.arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1), lam('#c99b5a'));
    g.add(this.arrow);
    this.bowKey = '';
  }

  setColors({ robe, vest, wrap, litham }) {
    if (robe) this.M.robe.color.set(robe);
    if (vest) this.M.vest.color.set(vest);
    if (wrap) this.M.wrap.color.set(wrap);
    if (litham) this.M.litham.color.set(litham);
  }

  /** Bow curve in the plane spanned by `up` and `dir`, centred on the grip. */
  _bowPoints(grip, dir, up, length, reflex, bend) {
    const back = dir.clone().negate(); // limbs curve back toward the archer
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const u = -1 + i / 10, a = Math.abs(u);
      const off = (0.14 + bend) * u * u - reflex * Math.max(0, a - 0.72) * 4 * (1 - bend * 2);
      pts.push(grip.clone().addScaledVector(up, u * length / 2).addScaledVector(back, off));
    }
    return pts;
  }

  /**
   * Pose for this frame.
   * @param {number} pitch aim elevation in radians
   * @param {number} draw 0..1
   * @param {{length:number, reflex:number, limb:string}} bowShape
   */
  update(pitch, draw, bowShape, drawing) {
    const dir = new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch));
    // head turns to the target and follows the aim a little
    this.head.rotation.set(pitch * 0.7, 0, 0);
    const LS = new THREE.Vector3(0, 1.43, -0.17), RS = new THREE.Vector3(0, 1.43, 0.17);
    // bow arm: almost straight along the aim, elbow turned slightly out
    const bowHand = LS.clone().addScaledVector(dir, 0.56);
    const L = solveIK(LS, bowHand, 0.3, 0.28, new THREE.Vector3(0.4, -1, 0));
    this.limbs.lUpper(LS, L.elbow); this.limbs.lFore(L.elbow, L.hand);
    this.lHand.position.copy(L.hand);
    // drawing hand: from the string at the bow to the anchor under the right cheek
    const anchor = new THREE.Vector3(0.055, -0.07, -0.05).applyEuler(this.head.rotation).add(this.head.position);
    const atString = bowHand.clone().addScaledVector(dir, -0.16);
    const rest = new THREE.Vector3(0.12, 1.05, 0.12); // hand down at the side when not shooting
    const d = drawing ? draw : 0;
    const target = drawing ? atString.clone().lerp(anchor, d) : rest;
    const R = solveIK(RS, target, 0.3, 0.28, drawing ? new THREE.Vector3(0.25, 0.35, 1) : new THREE.Vector3(1, 0, 0.4));
    this.limbs.rUpper(RS, R.elbow); this.limbs.rFore(R.elbow, R.hand);
    this.rHand.position.copy(R.hand);

    // bow geometry (rebuilt only when the shape or draw changes noticeably)
    const up = new THREE.Vector3(0, Math.cos(pitch), Math.sin(pitch)).applyAxisAngle(dir, -0.08);
    const key = `${bowShape.length}|${bowShape.reflex}|${bowShape.limb}|${pitch.toFixed(2)}|${d.toFixed(2)}`;
    if (key !== this.bowKey) {
      this.bowKey = key;
      const pts = this._bowPoints(L.hand, dir, up, bowShape.length, bowShape.reflex, d * 0.1);
      this.bow.geometry.dispose();
      this.bow.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.013, 6);
      this.bow.material.color.set(bowShape.limb || '#6b3d1c');
      const top = pts[20], bot = pts[0];
      const nock = drawing && d > 0.02 ? R.hand : top.clone().lerp(bot, 0.5).addScaledVector(dir, -0.01);
      this.string.geometry.dispose();
      this.string.geometry = new THREE.BufferGeometry().setFromPoints([top, nock, bot]);
      // nocked arrow while drawing
      this.arrow.visible = drawing && d > 0.02;
      if (this.arrow.visible) {
        const tip = L.hand.clone().addScaledVector(dir, 0.08);
        const a = nock.clone(), v = tip.clone().sub(a);
        this.arrow.position.copy(a).addScaledVector(v, 0.5);
        this.arrow.quaternion.setFromUnitVectors(Y, v.clone().normalize());
        this.arrow.scale.set(1, v.length(), 1);
      }
    }
  }
}
