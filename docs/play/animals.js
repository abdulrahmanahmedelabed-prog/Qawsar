// قوسر — نماذج الحيوانات ومناطق الإصابة
// Animals modelled in code: each body is one continuous skin over a small skeleton, with its markings
// painted into the skin. Every model faces local +x and stands on y = 0. `hit` describes the zones the
// archery code tests against, in the model's local space; the animation keeps the body inside them.
import * as THREE from 'three';
import { layer, smooth, table, loft } from './shapes.js';

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const C = (h) => new THREE.Color(h);
const mix = (a, b, k) => a.clone().lerp(b, Math.max(0, Math.min(1, k)));
/** Repeatable mottling from a position, 0..1. */
const speck = (p, f) => { const s = Math.sin(Math.round(p.x * f) * 12.9 + Math.round(p.y * f) * 78.2 + Math.round(p.z * f) * 37.7) * 43758.5; return s - Math.floor(s); };

function blob(g, length, width) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false, ...layer(5) }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(length, width, 1);
  m.position.y = 0.012;
  g.add(m);
  return m;
}
function ell(g, material, [x, y, z], [sx, sy, sz], seg = 16) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.max(8, seg * 0.6 | 0)), material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  g.add(m);
  return m;
}
function vitalMesh(g, [x, y, z], r) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.3, depthWrite: false }));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
const bone = (parent, x, y) => { const b = new THREE.Bone(); b.position.set(x, y, 0); parent.add(b); return b; };
/** Put a part modelled in the animal's own space under one of its bones. */
const attach = (b, part, g) => { g.updateMatrixWorld(true); g.add(part); b.attach(part); return part; };

/** An eye with a small light in it, on both sides of the head. */
function eyes(head, x, y, z, r) {
  const black = lambert('#120c08'), glint = new THREE.MeshBasicMaterial({ color: '#fff' });
  for (const s of [-1, 1]) {
    ell(head, black, [x, y, z * s], [r, r, r * 0.6], 12);
    ell(head, glint, [x + r * 0.3, y + r * 0.4, (z + r * 0.5) * s], [r * 0.22, r * 0.22, r * 0.15], 6);
  }
}
/** A leaf-shaped ear, hollow side forward. */
function ear(length, width, outer, inner, tip) {
  const g = new THREE.Group();
  const o = C(outer), t = C(tip || outer), i = C(inner);
  const r = table([[0, width * 0.45, 0.35 * width], [0.45, width, 0.3 * width], [1, 0.002, 0.002]]);
  const m = loft([[0, 0], [-length * 0.04, length * 0.5], [0, length]], (u) => { const [w, d] = r(u); return [d, w, d * 0.35]; },
    (p, n, u) => (n.x > 0.35 && u < 0.88 ? mix(i, o, u * 0.4) : mix(o, t, smooth(0.72, 0.8, u))), { segs: 14, radial: 12 });
  g.add(m);
  return g;
}

/**
 * A leg with real joints. Fore: shoulder → knee → fetlock → hoof. Hind: hip → hock (pointing back) → fetlock.
 * `rest` holds the standing angles; animate() adds the stride to them.
 */
function leg(parent, g, [x, y, z], fore, upper, cannon, foot, r, paintUp, paintLow, hoofM) {
  const lean = fore ? 0.03 : -0.27;
  const hip = new THREE.Group(); hip.position.set(x, y, z); g.add(hip);
  hip.add(loft([[fore ? 0 : 0.03, 0.06], [fore ? 0.012 : 0.035, -upper * 0.45], [0, -upper]],
    fore ? table([[0, r * 0.9, r * 0.6], [0.3, r * 0.95, r * 0.7], [0.75, r * 0.42, r * 0.38], [1, r * 0.4, r * 0.36]])
      : table([[0, r * 1.5, r * 0.75], [0.3, r * 1.45, r * 0.85], [0.75, r * 0.5, r * 0.42], [1, r * 0.42, r * 0.36]]), paintUp, { segs: 14, radial: 12 }));
  const knee = new THREE.Group(); knee.position.y = -upper; hip.add(knee);
  knee.add(loft([[0, 0.012], [fore ? 0.002 : -0.004, -cannon * 0.5], [0, -cannon]], table([[0, r * 0.42, r * 0.38], [0.25, r * 0.28, r * 0.25], [0.8, r * 0.25, r * 0.23], [1, r * 0.34, r * 0.3]]), paintLow, { segs: 10, radial: 10 }));
  const fet = new THREE.Group(); fet.position.y = -cannon; knee.add(fet);
  fet.add(loft([[0, 0], [foot * 0.25, -foot * 0.55]], () => [r * 0.27, r * 0.25], paintLow, { segs: 3, radial: 8 }));
  const hoof = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.4, foot * 0.5, 10), hoofM); hoof.position.set(foot * 0.32, -foot * 0.75, 0); fet.add(hoof);
  const rest = { hip: lean, knee: fore ? -0.03 : 0.33, fet: fore ? 0 : -0.06 };
  hip.rotation.z = rest.hip; knee.rotation.z = rest.knee; fet.rotation.z = rest.fet;
  if (parent !== g) parent.attach(hip);
  return { hip, knee, fet, fore, rest };
}

/** Arabian gazelle (ريم). About 0.95 m at the shoulder. */
export function gazelle() {
  const g = new THREE.Group();
  const coat = C('#c2894e'), back = C('#a8713c'), stripe = C('#5a3720'), white = C('#f6efe0'), dark = C('#2a1a10'), black = lambert('#1c140e');
  // skeleton: 0 loins, 1 chest, 2 neck
  const hind = bone(g, 0, 1.0), chest = bone(hind, 0, 0), neck = bone(chest, 0.42, 0.08);
  const head = bone(neck, 0.29, 0.43);
  g.updateMatrixWorld(true);
  const paint = (p, n, u) => {
    if (u > 0.62) return mix(coat, white, smooth(0.35, 0.75, n.x - n.y * 0.5) * smooth(0.6, 0.7, u) * 0.9); // pale throat
    if (p.x < -0.5 && p.y < 1.1) return mix(coat, white, smooth(0.5, 0.54, -p.x));       // white rump
    const side = 0.885 + 0.05 * smooth(0.1, -0.5, p.x);                                    // the flank line rises to the hip
    if (p.y < side - 0.03) return white;
    if (p.y < side + 0.045) return mix(stripe, coat, smooth(-0.32, -0.5, p.x) + smooth(0.3, 0.42, p.x));
    return mix(coat, back, smooth(0.3, 0.9, n.y));
  };
  const body = loft([[-0.6, 1.02], [-0.45, 1.04], [-0.2, 1.0], [0.08, 0.98], [0.3, 1.0], [0.46, 1.12], [0.57, 1.28], [0.66, 1.43], [0.72, 1.53]],
    table([[0, 0.02, 0.02, 0.03], [0.05, 0.1, 0.1, 0.13], [0.16, 0.16, 0.165, 0.18], [0.33, 0.15, 0.17, 0.165], [0.5, 0.15, 0.175, 0.22], [0.6, 0.125, 0.145, 0.22], [0.7, 0.085, 0.09, 0.14], [0.84, 0.06, 0.062, 0.075], [1, 0.055, 0.055, 0.06]]),
    paint, { segs: 64, radial: 32, bones: true, weights: (u) => { const a = smooth(0.2, 0.42, u), b = smooth(0.58, 0.76, u); return [[0, 1 - a], [1, a * (1 - b)], [2, a * b]]; } });
  g.add(body); body.bind(new THREE.Skeleton([hind, chest, neck]));
  // head: fine and wedge-shaped, with the dark cheek line and pale band of a gazelle
  const H = new THREE.Group(); H.position.set(0.71, 1.51, 0); g.add(H);
  H.add(loft([[-0.05, 0.0], [0.03, 0.01], [0.12, -0.025], [0.21, -0.07], [0.265, -0.1]],
    table([[0, 0.03, 0.03, 0.03], [0.14, 0.06, 0.055, 0.065], [0.35, 0.062, 0.056, 0.07], [0.65, 0.04, 0.037, 0.045], [0.9, 0.03, 0.029, 0.03], [1, 0.012, 0.014, 0.014]]),
    (p, n, u) => {
      if (u > 0.965) return dark;
      const line = -0.42 * p.x + 0.015 - p.y; // height below the brow line
      if (Math.abs(n.z) < 0.45 && n.y > 0) return mix(coat, C('#7a4a28'), smooth(0.35, 0.6, u)); // blaze
      if (line < 0.018) return white; if (line < 0.04 && u > 0.35) return stripe; if (line > 0.062) return white;
      return coat;
    }, { segs: 34, radial: 28 }));
  eyes(H, 0.055, 0.018, 0.051, 0.019);
  for (const s of [-1, 1]) {
    ell(H, black, [0.262, -0.09, 0.012 * s], [0.008, 0.006, 0.005], 8);
    const e = ear(0.17, 0.034, '#b98048', '#f0dcc0'); e.position.set(-0.035, 0.035, 0.045 * s); e.rotation.set(0.75 * s, -0.4 * s, 0.35); e.name = 'ear'; H.add(e);
    // ringed horns, sweeping back and turning forward at the tips
    const horn = new THREE.CatmullRomCurve3([[0.02, 0.045, 0.024], [0.0, 0.17, 0.045], [-0.055, 0.31, 0.06], [-0.05, 0.43, 0.045]].map(([x, y, z]) => new THREE.Vector3(x, y, z * s)));
    for (let i = 0; i < 16; i++) {
      const p = horn.getPointAt(i / 16), q = horn.getPointAt((i + 1) / 16), r = 0.0135 * (1 - i / 19);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, i < 11 ? r * 1.15 : r, p.distanceTo(q) * 1.05, 8), black);
      c.position.copy(p).lerp(q, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); H.add(c);
    }
  }
  attach(head, H, g);
  const tail = new THREE.Group(); tail.position.set(-0.575, 1.06, 0); g.add(tail);
  tail.add(loft([[0, 0], [-0.05, -0.05], [-0.06, -0.17]], table([[0, 0.02, 0.018], [0.6, 0.02, 0.018], [1, 0.004, 0.004]]), (p, n, u) => mix(coat, dark, smooth(0.2, 0.45, u)), { segs: 10, radial: 8 }));
  attach(hind, tail, g);
  const up = (p, n) => (n.z * p.s < -0.3 ? white : coat);
  const legs = [];
  for (const [x, z] of [[0.33, 0.085], [0.33, -0.085], [-0.38, 0.095], [-0.38, -0.095]]) {
    const fore = x > 0, inner = (p, n) => up({ s: Math.sign(z) }, n);
    legs.push(leg(fore ? chest : hind, g, [x, 0.9, z], fore, fore ? 0.4 : 0.43, 0.4, 0.09, 0.075, inner, inner, black));
  }
  blob(g, 0.75, 0.28);
  const vital = vitalMesh(g, [0.28, 0.88, 0], 0.14);
  return {
    obj: g, legs, wings: [], vital, name: 'الغزال', halal: true, energy: 35, gait: 'run', rig: { hind, chest, neck, head, tail, ears: H.children.filter((c) => c.name === 'ear') },
    hit: { vital: { c: vital.position, r: 0.14 }, head: { c: new THREE.Vector3(0.8, 1.49, 0), r: 0.11 },
      body: { c: new THREE.Vector3(0, 0.97, 0), sc: new THREE.Vector3(0.62, 0.27, 0.21) }, rearX: -0.3 },
  };
}

/** Desert hare (أرنب). Small, hops, zig-zags. */
export function hare() {
  const g = new THREE.Group();
  const fur = C('#a58c66'), back = C('#7f6847'), pale = C('#f0e6d2'), black = C('#1c140e');
  const hind = bone(g, -0.03, 0.17), chest = bone(hind, 0, 0), neck = bone(chest, 0.14, 0.04);
  const head = bone(neck, 0.05, 0.05);
  g.updateMatrixWorld(true);
  const paint = (p, n) => {
    const c = mix(fur, back, smooth(0.1, 0.9, n.y) * (0.6 + 0.4 * speck(p, 70)));
    return mix(c, pale, smooth(-0.45, -0.8, n.y));
  };
  const body = loft([[-0.23, 0.16], [-0.16, 0.18], [-0.06, 0.185], [0.05, 0.17], [0.13, 0.19], [0.18, 0.24]],
    table([[0, 0.02, 0.02, 0.03], [0.12, 0.075, 0.06, 0.075], [0.3, 0.095, 0.082, 0.085], [0.55, 0.075, 0.07, 0.07], [0.8, 0.055, 0.052, 0.06], [1, 0.035, 0.035, 0.035]]),
    paint, { segs: 36, radial: 24, bones: true, weights: (u) => { const a = smooth(0.3, 0.6, u), b = smooth(0.72, 0.9, u); return [[0, 1 - a], [1, a * (1 - b)], [2, a * b]]; } });
  g.add(body); body.bind(new THREE.Skeleton([hind, chest, neck]));
  const H = new THREE.Group(); H.position.set(0.185, 0.265, 0); g.add(H);
  H.add(loft([[-0.045, 0], [0.0, 0.012], [0.05, 0.0], [0.088, -0.018]], table([[0, 0.015, 0.015, 0.02], [0.25, 0.043, 0.038, 0.043], [0.6, 0.036, 0.034, 0.038], [0.9, 0.02, 0.022, 0.022], [1, 0.006, 0.008, 0.008]]),
    (p, n, u) => (u > 0.97 ? C('#6d4a3c') : mix(mix(fur, back, smooth(0.2, 0.9, n.y) * 0.8), pale, Math.max(smooth(-0.3, -0.7, n.y), 0.6 * smooth(0.016, 0.004, Math.hypot(p.x - 0.03, p.y - 0.012) - 0.012)))), { segs: 24, radial: 20 }));
  eyes(H, 0.03, 0.012, 0.0325, 0.0105);
  const whisk = new THREE.LineBasicMaterial({ color: '#e8dfcf', transparent: true, opacity: 0.6 });
  for (const s of [-1, 1]) {
    const e = ear(0.17, 0.021, '#9a8059', '#e2bfa4', '#1c140e'); e.position.set(-0.022, 0.032, 0.016 * s); e.rotation.set(0.2 * s, -0.5 * s, 0.32); e.name = 'ear'; H.add(e);
    for (const d of [-0.5, 0, 0.5]) H.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.075, -0.018, 0.015 * s), new THREE.Vector3(0.06, -0.018 + d * 0.03, 0.07 * s)]), whisk));
  }
  attach(head, H, g);
  // scut: white below, black above
  const tail = loft([[-0.215, 0.18], [-0.25, 0.2], [-0.265, 0.235]], table([[0, 0.018, 0.018], [0.6, 0.028, 0.026], [1, 0.006, 0.006]]), (p, n) => (n.x > 0.2 ? black : pale), { segs: 8, radial: 12 });
  attach(hind, tail, g);
  const legs = [], hoof = lambert('#8d7550');
  const plain = (p, n) => mix(fur, pale, smooth(-0.2, -0.8, n.y));
  for (const z of [0.035, -0.035]) { // slim forelegs with small paws
    const hip = new THREE.Group(); hip.position.set(0.1, 0.15, z); g.add(hip);
    hip.add(loft([[0, 0.02], [-0.004, -0.04], [0, -0.075]], table([[0, 0.028, 0.02], [0.5, 0.018, 0.015], [1, 0.012, 0.011]]), plain, { segs: 8, radial: 10 }));
    const knee = new THREE.Group(); knee.position.y = -0.072; hip.add(knee);
    knee.add(loft([[0, 0.004], [0.002, -0.06]], () => [0.0105, 0.01], plain, { segs: 4, radial: 8 }));
    const fet = new THREE.Group(); fet.position.y = -0.064; knee.add(fet); ell(fet, hoof, [0.01, -0.003, 0], [0.021, 0.011, 0.012], 10);
    chest.attach(hip); legs.push({ hip, knee, fet, fore: true, rest: { hip: 0, knee: 0, fet: 0 } });
  }
  for (const z of [0.058, -0.058]) { // powerful haunches and long hind feet
    const hip = new THREE.Group(); hip.position.set(-0.13, 0.155, z); g.add(hip);
    hip.add(loft([[-0.03, 0.035], [0.015, -0.02], [-0.015, -0.09]], table([[0, 0.03, 0.02], [0.35, 0.062, 0.034], [0.8, 0.03, 0.02], [1, 0.012, 0.011]]), plain, { segs: 14, radial: 14 }));
    const knee = new THREE.Group(); knee.position.set(-0.015, -0.09, 0); hip.add(knee);
    knee.add(loft([[-0.006, 0.006], [0, -0.04]], () => [0.012, 0.011], plain, { segs: 4, radial: 8 }));
    const fet = new THREE.Group(); fet.position.y = -0.044; knee.add(fet);
    fet.add(loft([[-0.018, 0.0], [0.03, -0.004], [0.088, -0.008]], table([[0, 0.01, 0.01], [0.5, 0.013, 0.014], [1, 0.006, 0.01]]), plain, { segs: 8, radial: 10 }));
    hind.attach(hip); legs.push({ hip, knee, fet, fore: false, rest: { hip: 0, knee: 0, fet: 0 } });
  }
  blob(g, 0.25, 0.1);
  const vital = vitalMesh(g, [0.07, 0.17, 0], 0.055);
  return {
    obj: g, legs, wings: [], vital, name: 'الأرنب', halal: true, energy: 15, gait: 'hop', rig: { hind, chest, neck, head, ears: H.children.filter((c) => c.name === 'ear') },
    hit: { vital: { c: vital.position, r: 0.055 }, head: { c: new THREE.Vector3(0.2, 0.27, 0), r: 0.06 },
      body: { c: new THREE.Vector3(-0.02, 0.18, 0), sc: new THREE.Vector3(0.25, 0.15, 0.12) } },
  };
}

// ───────────────────────────── birds ─────────────────────────────
/** A flat feathered panel: outline points [x, distance along the wing]. */
function panel(points, s, material) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  const geo = new THREE.ShapeGeometry(shape), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), 0, p.getY(i) * s);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}
/** A spread wing in two parts, arm and hand, so it bends as it beats. The trailing edge shows the feathers. */
function wing(g, [x, y, z], length, chord, colors, s) {
  const [cover, flight, tip] = colors.map((c) => lambert(c, { side: THREE.DoubleSide }));
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  const a = length * 0.45, h = length - a;
  const edge = (n, z0, z1, x0, x1, notch) => { const out = []; for (let i = 0; i < n; i++) { const k = i / n, k1 = (i + 0.75) / n; out.push([x0 + (x1 - x0) * k, z0 + (z1 - z0) * k], [x0 + (x1 - x0) * k1, z0 + (z1 - z0) * k1], [x0 + (x1 - x0) * k1 + notch, z0 + (z1 - z0) * (i + 0.88) / n]); } return out; };
  pivot.add(panel([[chord * 0.42, 0], [chord * 0.5, a], ...edge(5, a, 0, -chord * 0.5, -chord * 0.45, chord * 0.07)], s, flight));
  const cov = panel([[chord * 0.43, 0], [chord * 0.51, a], [-chord * 0.08, a], [-chord * 0.12, 0]], s, cover); cov.position.y = 0.006; pivot.add(cov);
  const hand = new THREE.Group(); hand.position.z = a * s; pivot.add(hand);
  hand.add(panel([[chord * 0.5, 0], [chord * 0.36, h * 0.45], [-chord * 0.02, h], ...edge(6, h * 0.94, 0, -chord * 0.22, -chord * 0.5, chord * 0.1)], s, tip));
  const cov2 = panel([[chord * 0.51, 0], [chord * 0.36, h * 0.42], [chord * 0.02, h * 0.5], [-chord * 0.08, 0]], s, cover); cov2.position.y = 0.006; hand.add(cov2);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(chord * 0.045, a, 4, 8), cover); arm.rotation.x = Math.PI / 2; arm.position.set(chord * 0.44, 0, s * a / 2); pivot.add(arm);
  g.add(pivot);
  return { pivot, hand, s };
}
/** A wing folded against the body, painted in rows of feathers. */
function foldedWing(g, [x, y, z], length, height, s, cover, flight) {
  const a = C(cover), b = C(flight), m = loft([[length * 0.5, 0.01], [0.05 * length, 0.004], [-length * 0.62, -height * 0.1]], table([[0, 0.01, 0.01], [0.25, height * 0.5, 0.022], [0.6, height * 0.42, 0.02], [1, 0.006, 0.005]]),
    (p, n, u) => mix(a, b, smooth(0.45, 0.6, u + 0.12 * Math.sin(p.y / height * 9)) * 0.9 + 0.25 * (Math.sin(u * 40) > 0.4 ? 1 : 0)), { segs: 30, radial: 16 });
  m.position.set(x, y, z * s); m.rotation.y = 0.05 * s; g.add(m);
  return m;
}
/** A bird's foot: three toes forward, one back. */
function foot(g, m, size) { for (const a of [-0.5, 0, 0.5, Math.PI]) { const t = new THREE.Mesh(new THREE.CapsuleGeometry(size * 0.12, size, 3, 6), m); t.rotation.set(0, a, Math.PI / 2, 'YXZ'); t.position.set(Math.cos(a) * size * 0.5, 0, -Math.sin(a) * size * 0.5); g.add(t); } }

/** Houbara bustard (حبارى). Walks, then flushes and flies when startled. */
export function houbara() {
  const g = new THREE.Group();
  const sand = C('#caa873'), brown = C('#86663c'), white = C('#f5f0e4'), black = C('#1c1712'), grey = C('#c4bba8'), legM = lambert('#b3a468');
  const chest = bone(g, 0, 0.52), neck = bone(chest, 0.2, 0.08), head = bone(neck, 0.08, 0.25);
  g.updateMatrixWorld(true);
  const body = loft([[-0.27, 0.56], [-0.15, 0.54], [0.02, 0.52], [0.15, 0.56], [0.215, 0.66], [0.24, 0.76], [0.275, 0.85]],
    table([[0, 0.012, 0.03], [0.12, 0.05, 0.07, 0.06], [0.35, 0.1, 0.125, 0.12], [0.52, 0.09, 0.115, 0.13], [0.65, 0.05, 0.065, 0.08], [0.76, 0.035, 0.042, 0.045], [1, 0.028, 0.028, 0.028]]),
    (p, n, u) => {
      if (u > 0.64) return Math.abs(n.z) > 0.72 && u < 0.92 ? black : mix(grey, white, smooth(0.2, 0.8, n.x)); // black stripe down each side of the neck
      if (n.y < -0.35) return white;
      return speck(p, 45) > 0.62 ? brown : mix(sand, brown, 0.15);
    }, { segs: 60, radial: 30, bones: true, weights: (u) => { const b = smooth(0.56, 0.74, u); return [[0, 1 - b], [1, b]]; } });
  g.add(body); body.bind(new THREE.Skeleton([chest, neck]));
  const H = new THREE.Group(); H.position.set(0.285, 0.865, 0); g.add(H);
  H.add(loft([[-0.04, 0.0], [0.0, 0.006], [0.045, -0.002]], table([[0, 0.012, 0.012], [0.4, 0.034, 0.028], [1, 0.013, 0.012]]), (p, n) => mix(grey, sand, smooth(0, 0.8, n.y) * 0.7), { segs: 14, radial: 16 }));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.055, 8), lambert('#4f463a')); beak.position.set(0.068, -0.005, 0); beak.rotation.z = -Math.PI / 2 - 0.08; H.add(beak);
  eyes(H, 0.016, 0.01, 0.0245, 0.0075);
  for (let i = -1; i <= 1; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.075, 5), lambert(i ? '#2a211a' : '#f5f0e4')); c.position.set(-0.03, 0.04, 0.008 * i); c.rotation.set(0.2 * i, 0, 1.0); H.add(c); }
  attach(head, H, g);
  const tail = new THREE.Group(); tail.position.set(-0.24, 0.56, 0); g.add(tail);
  for (let i = -3; i <= 3; i++) { const f = panel([[0.03, -0.018], [0.03, 0.018], [-0.15, 0.024], [-0.17, 0], [-0.15, -0.024]], 1, lambert(i % 2 ? '#b08d58' : '#8d6c40', { side: THREE.DoubleSide })); f.rotation.set(0, i * 0.13, -0.12, 'YXZ'); f.position.y = -Math.abs(i) * 0.004; tail.add(f); }
  const legs = [];
  for (const z of [0.05, -0.05]) {
    const hip = new THREE.Group(); hip.position.set(0.02, 0.42, z); g.add(hip);
    hip.add(loft([[0, 0.05], [-0.01, -0.05], [-0.02, -0.19]], table([[0, 0.045, 0.035], [0.35, 0.034, 0.028], [0.65, 0.012, 0.011], [1, 0.011, 0.01]]), (p, n, u) => (u < 0.5 ? white : C('#b3a468')), { segs: 14, radial: 10 }));
    const knee = new THREE.Group(); knee.position.set(-0.02, -0.19, 0); hip.add(knee);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.21, 8), legM); shank.position.set(0.008, -0.105, 0); shank.rotation.z = 0.08; knee.add(shank);
    const fet = new THREE.Group(); fet.position.set(0.017, -0.215, 0); knee.add(fet); foot(fet, legM, 0.045);
    legs.push({ hip, knee, fet, fore: false, bird: true, rest: { hip: 0, knee: 0, fet: 0 } });
  }
  const cols = ['#b8935c', '#efe6d2', '#2a211a'];
  const wings = [wing(g, [0.02, 0.6, 0.09], 0.62, 0.27, cols, 1), wing(g, [0.02, 0.6, -0.09], 0.62, 0.27, cols, -1)];
  const folded = [foldedWing(g, [-0.03, 0.56, 0.105], 0.36, 0.15, 1, '#c09a62', '#7d5d36'), foldedWing(g, [-0.03, 0.56, 0.105], 0.36, 0.15, -1, '#c09a62', '#7d5d36')];
  blob(g, 0.3, 0.14);
  const vital = vitalMesh(g, [0.06, 0.52, 0], 0.08);
  return {
    obj: g, legs, wings, folded, vital, name: 'الحبارى', halal: true, energy: 20, gait: 'walk', flushes: true, rig: { chest, neck, head, tail },
    hit: { vital: { c: vital.position, r: 0.08 }, head: { c: new THREE.Vector3(0.29, 0.86, 0), r: 0.05 },
      body: { c: new THREE.Vector3(0, 0.52, 0), sc: new THREE.Vector3(0.28, 0.16, 0.14) }, rearX: -0.2 },
  };
}

/** Flying bird (sandgrouse-sized). The colours tell a sandgrouse from a crow. */
function flyer(o) {
  const g = new THREE.Group();
  const neck = bone(g, 0.12, 0.01);
  g.updateMatrixWorld(true);
  g.add(loft([[-0.2, 0.01], [-0.1, 0.0], [0.03, -0.004], [0.11, 0.012], [0.16, 0.03]], table([[0, 0.01, 0.02], [0.3, 0.04, 0.045, 0.045], [0.6, 0.056, 0.06, 0.066], [0.85, 0.038, 0.04, 0.046], [1, 0.026, 0.026, 0.028]]), o.paint, { segs: 34, radial: 22 }));
  const H = new THREE.Group(); H.position.set(0.175, 0.036, 0); g.add(H);
  H.add(loft([[-0.04, -0.008], [0.0, 0.004], [0.04, -0.002]], table([[0, 0.022, 0.022], [0.4, 0.034, 0.03], [1, 0.012, 0.012]]), o.headPaint, { segs: 14, radial: 16 }));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(o.beakR, o.beakL, 8), lambert(o.beak)); beak.position.set(0.034 + o.beakL / 2, -0.003, 0); beak.rotation.z = -Math.PI / 2 - 0.1; H.add(beak);
  eyes(H, 0.012, 0.01, 0.026, 0.0065);
  attach(neck, H, g);
  const tail = new THREE.Group(); tail.position.set(-0.17, 0.008, 0); g.add(tail);
  for (let i = -3; i <= 3; i++) { const L = o.pin ? 0.12 - Math.abs(i) * 0.022 : 0.1 - Math.abs(i) * 0.005; const f = panel([[0.02, -0.01], [0.02, 0.01], [-L * 0.85, 0.013], [-L, 0], [-L * 0.85, -0.013]], 1, lambert(o.tail[(i + 4) % 2], { side: THREE.DoubleSide })); f.rotation.y = i * 0.12; f.position.y = -Math.abs(i) * 0.002; tail.add(f); }
  const wings = [wing(g, [0.03, 0.025, 0.035], 0.33, 0.15, o.wing, 1), wing(g, [0.03, 0.025, -0.035], 0.33, 0.15, o.wing, -1)];
  const folded = [1, -1].map((s) => foldedWing(g, [-0.03, 0.012, 0.05], 0.25, 0.085, s, o.wing[0], o.wing[2]));
  // feet that grip the post when it perches, tucked away in flight
  const perch = new THREE.Group(), m = lambert(o.leg); g.add(perch); folded.push(perch);
  for (const z of [0.018, -0.018]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 6), m); l.position.set(0.01, -0.06, z); perch.add(l); const f = new THREE.Group(); f.position.set(0.01, -0.069, z); foot(f, m, 0.02); perch.add(f); }
  return {
    obj: g, legs: [], wings, folded, vital: null, energy: 20, gait: 'fly', flying: true, beat: o.beat, rig: { neck, tail },
    hit: { body: { c: new THREE.Vector3(0.03, 0, 0), sc: new THREE.Vector3(0.2, 0.1, 0.1) } },
  };
}
/** Sandgrouse (القطا): lawful game of the Arabian desert. */
export const bird = () => {
  const sand = C('#b2935f'), brown = C('#6e5434'), breast = C('#d6ad68'), belly = C('#3a2a1c'), cream = C('#eadcbc');
  return { ...flyer({
    paint: (p, n, u) => { if (n.y > 0.15) return speck(p, 90) > 0.55 ? brown : sand; if (u < 0.5) return mix(belly, sand, smooth(0.12, 0, u)); if (u < 0.56) return cream; if (u > 0.7 && u < 0.735) return belly; return breast; },
    headPaint: (p, n) => (n.y > 0.5 ? brown : n.y < -0.5 ? cream : breast),
    beak: '#5b5a55', beakR: 0.009, beakL: 0.03, tail: ['#8d7046', '#6e5434'], wing: ['#b2935f', '#8a6d45', '#3b2f24'], leg: '#8c7a5a', beat: 17, pin: true,
  }), name: 'القطا', halal: true };
};
/** Crow: not eaten. Killing it is allowed because it is harmful, but there is no tasmiya for eating. */
export const crow = () => {
  const black = C('#141419'), sheen = C('#2a2c40');
  const paint = (p, n) => mix(black, sheen, smooth(0.2, 0.9, n.y) * (0.5 + 0.5 * speck(p, 80)));
  return { ...flyer({ paint, headPaint: paint, beak: '#0c0c0e', beakR: 0.013, beakL: 0.058, tail: ['#17171d', '#101014'], wing: ['#1d1e28', '#15151b', '#0d0d11'], leg: '#0c0c0e', beat: 12 }), name: 'الغراب', halal: false,
    ruling: 'الغراب الأبقع والأسود الذي يأكل الجيف لا يؤكل عند الجمهور (وغراب الزرع أجازه بعضهم)، فلا يُسمّى عليه. وقتله جائز لأذاه، فهو من الفواسق الخمس التي تُقتل في الحِلّ والحرم.' };
};

/**
 * Hunting rulings shown in the app (Arabic). Lawful game becomes lawful to
 * eat when the archer says the name of God at the shot and the arrow kills
 * it with its point; if found alive it must be slaughtered.
 */
export const ANIMALS = { deer: gazelle, hare, houbara, bird, crow };

// footfalls within one stride, in the order of `legs`: fore, fore, hind, hind
const WALK = [0.25, 0.75, 0, 0.5], GALLOP = [0.5, 0.62, 0.02, 0.12], BOUND = [0.5, 0.6, 0, 0.03];

/**
 * Animate for this frame. `speed` m/s on the ground, `flying` beats the wings. The stride's phase is
 * accumulated, so a wounded animal slows down smoothly instead of its legs jumping about.
 */
export function animate(a, t, speed, flying) {
  const dt = a.lastT == null ? 0 : Math.max(0, Math.min(0.1, t - a.lastT)); a.lastT = t;
  a.moving = (a.moving || 0) + ((speed > 0.05 && !flying ? 1 : 0) - (a.moving || 0)) * Math.min(1, dt * 8 || 0);
  const go = a.moving, R = a.rig, hop = a.gait === 'hop', bird = a.gait === 'walk';
  const stride = hop ? 0.5 + 0.16 * speed : bird ? 0.42 : 0.9 + 0.24 * speed;
  a.ph = (a.ph || 0) + dt * speed / stride;
  const run = hop ? 1 : bird ? 0 : smooth(2, 4.5, speed);
  const wave = (o) => Math.sin(2 * Math.PI * (a.ph + o));
  a.legs.forEach((l, i) => {
    if (flying) { // legs trail behind
      l.hip.rotation.z += (-1.35 - l.hip.rotation.z) * 0.2; l.knee.rotation.z += (-0.15 - l.knee.rotation.z) * 0.2; return;
    }
    const off = l.bird ? i * 0.5 : hop ? BOUND[i] : WALK[i] + (GALLOP[i] - WALK[i]) * run;
    const swing = wave(off), lift = Math.max(0, wave(off + 0.25)); // folded while it comes forward
    const amp = go * (hop ? 0.85 : bird ? 0.42 : 0.3 + 0.45 * run);
    l.hip.rotation.z = l.rest.hip + amp * swing;
    l.knee.rotation.z = l.rest.knee + go * lift * (l.bird ? -0.8 : l.fore ? -(0.5 + 0.9 * run) : 0.35 + (hop ? 0.3 : 0.55 * run));
    l.fet.rotation.z = l.rest.fet + go * lift * (l.bird ? 0.5 : l.fore ? -0.4 : -0.5);
  });
  a.hop = go * (hop ? Math.max(0, wave(0.3)) * Math.min(0.2, 0.04 + speed * 0.02) : 0.05 * run * Math.max(0, wave(0.35)));
  // the back bends and stretches with the bound; at rest the animal breathes, looks round and flicks its ears
  const still = 1 - go, look = still * Math.sin(t * 0.5) * Math.sin(t * 0.23 + 1);
  if (R.hind) {
    const flex = go * run * wave(0.05);
    R.hind.rotation.z = flex * (hop ? 0.16 : 0.07); R.chest.rotation.z = -flex * (hop ? 0.3 : 0.13);
    R.neck.rotation.z = flex * (hop ? 0.18 : 0.1) - go * run * 0.06 + still * 0.015 * Math.sin(t * 1.7);
  } else if (R.chest) R.neck.rotation.z = flying ? -0.75 : go * 0.1 * wave(0) * wave(0.25) + still * 0.02 * Math.sin(t * 1.6);
  if (R.head) { R.head.rotation.y = look * 0.35; if (R.chest && !R.hind) R.head.rotation.z = flying ? 0.7 : 0; }
  R.ears?.forEach((e, i) => { e.userData.z ??= e.rotation.z; const flick = Math.max(0, Math.sin(t * 1.3 + i * 2.4) - 0.93) * 6 * still; e.rotation.z = e.userData.z + flick + go * run * (hop ? 0.55 : 0.4); });
  if (R.tail && R.hind) R.tail.rotation.set(still * 0.5 * Math.sin(t * 7) * Math.max(0, Math.sin(t * 0.8)), 0, -go * run * 0.9);
  const beat = a.beat || 11;
  for (const { pivot, hand, s } of a.wings) {
    pivot.visible = !!flying;
    const w = Math.sin(t * beat);
    pivot.rotation.x = -s * (0.18 + 0.75 * w);                          // up and down, a little above level
    hand.rotation.x = -s * (0.1 - 0.55 * Math.max(0, Math.cos(t * beat)) + 0.2 * w); // the hand folds on the way up
    pivot.rotation.z = 0.12 * Math.cos(t * beat);
  }
  a.folded?.forEach((f) => (f.visible = !flying));
}
