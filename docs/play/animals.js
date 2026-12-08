// قوسر — نماذج الحيوانات ومناطق الإصابة
// Low-poly animals built from primitives. Every model faces local +x and
// stands on y = 0. `hit` describes the zones the archery code tests against,
// in the model's local space.
import * as THREE from 'three';

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

function blob(g, length, width) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(length, width, 1);
  m.position.y = 0.012;
  g.add(m);
  return m;
}
function ell(g, material, [x, y, z], [sx, sy, sz], seg = 18) {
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
/** Two-segment leg hanging from a hip pivot. Returns {hip, knee}. */
function leg(g, [x, y, z], upper, lower, rTop, rBot, material, hoof) {
  const hip = new THREE.Group(); hip.position.set(x, y, z); g.add(hip);
  const u = new THREE.Mesh(new THREE.CylinderGeometry(rTop, (rTop + rBot) / 2, upper, 8), material);
  u.position.y = -upper / 2; hip.add(u);
  const knee = new THREE.Group(); knee.position.y = -upper; hip.add(knee);
  const l = new THREE.Mesh(new THREE.CylinderGeometry((rTop + rBot) / 2, rBot, lower, 8), material);
  l.position.y = -lower / 2; knee.add(l);
  if (hoof) { const h = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 1.1, rBot * 1.3, 0.05, 8), hoof); h.position.y = -lower - 0.02; knee.add(h); }
  return { hip, knee };
}
function wing(g, [x, y, z], length, chord, material, s) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  const shape = new THREE.Shape();
  shape.moveTo(-chord * 0.5, 0); shape.lineTo(chord * 0.5, 0); shape.lineTo(chord * 0.1, length); shape.lineTo(-chord * 0.6, length * 0.85);
  const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  w.rotation.x = -Math.PI / 2 * s; // lie flat, spreading to ±z
  pivot.add(w); g.add(pivot);
  return { pivot, s };
}

/** Arabian gazelle (ريم). About 0.95 m at the shoulder. */
export function gazelle() {
  const g = new THREE.Group();
  const coat = lambert('#c58f55'), stripe = lambert('#6b4526'), white = lambert('#f3ead8'), black = lambert('#1f1710');
  ell(g, coat, [0.3, 0.98, 0], [0.28, 0.27, 0.2]);   // chest
  ell(g, coat, [-0.32, 1.0, 0], [0.3, 0.26, 0.2]);   // haunch
  ell(g, coat, [0, 0.97, 0], [0.46, 0.235, 0.19]);   // barrel
  ell(g, white, [0, 0.86, 0], [0.5, 0.14, 0.175]);   // belly
  ell(g, stripe, [0.02, 0.92, 0], [0.48, 0.045, 0.197]); // dark flank stripe
  ell(g, white, [-0.55, 0.98, 0], [0.08, 0.16, 0.15]); // white rump patch
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 0.52, 10), coat);
  neck.position.set(0.55, 1.24, 0); neck.rotation.z = -0.6; g.add(neck);
  ell(g, coat, [0.79, 1.5, 0], [0.12, 0.085, 0.072]); // head
  ell(g, coat, [0.9, 1.46, 0], [0.08, 0.05, 0.045]);  // muzzle
  ell(g, black, [0.975, 1.465, 0], [0.018, 0.018, 0.025], 8); // nose
  ell(g, white, [0.84, 1.51, 0], [0.09, 0.025, 0.074]); // pale face stripe
  for (const s of [-1, 1]) {
    ell(g, black, [0.84, 1.53, 0.062 * s], [0.017, 0.017, 0.01], 8); // eye
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.15, 6), coat);
    ear.position.set(0.73, 1.6, 0.07 * s); ear.rotation.set(0.7 * s, 0, 0.5); g.add(ear);
    const horn = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.76, 1.57, 0.028 * s), new THREE.Vector3(0.73, 1.72, 0.05 * s),
      new THREE.Vector3(0.67, 1.86, 0.045 * s), new THREE.Vector3(0.69, 1.95, 0.07 * s)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(horn, 12, 0.011, 6), black));
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.16, 6), black);
  tail.position.set(-0.62, 0.96, 0); tail.rotation.z = -0.4; g.add(tail);
  const legs = [];
  for (const [x, z] of [[0.36, 0.09], [0.36, -0.09], [-0.36, 0.09], [-0.36, -0.09]]) {
    legs.push(leg(g, [x, 0.9, z], 0.42, 0.42, 0.05, 0.016, coat, black));
  }
  blob(g, 0.75, 0.28);
  const vital = vitalMesh(g, [0.28, 0.88, 0], 0.14);
  return {
    obj: g, legs, wings: [], vital, name: 'الغزال', halal: true, energy: 35, gait: 'run',
    hit: { vital: { c: vital.position, r: 0.14 }, head: { c: new THREE.Vector3(0.8, 1.49, 0), r: 0.11 },
      body: { c: new THREE.Vector3(0, 0.97, 0), sc: new THREE.Vector3(0.62, 0.27, 0.21) }, rearX: -0.3 },
  };
}

/** Desert hare (أرنب). Small, hops, zig-zags. */
export function hare() {
  const g = new THREE.Group();
  const fur = lambert('#a08a68'), pale = lambert('#efe4cf'), black = lambert('#1f1710');
  ell(g, fur, [0, 0.19, 0], [0.19, 0.11, 0.085]);
  ell(g, fur, [-0.11, 0.17, 0], [0.12, 0.11, 0.095]);
  ell(g, pale, [0.02, 0.13, 0], [0.15, 0.05, 0.075]);
  ell(g, fur, [0.2, 0.27, 0], [0.075, 0.06, 0.055]);
  ell(g, black, [0.27, 0.27, 0], [0.012, 0.012, 0.016], 8);
  for (const s of [-1, 1]) {
    ell(g, black, [0.235, 0.29, 0.045 * s], [0.011, 0.011, 0.008], 8);
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.15, 3, 8), fur);
    ear.position.set(0.15, 0.4, 0.025 * s); ear.rotation.set(0.25 * s, 0, 0.55); ear.scale.z = 0.5; g.add(ear);
    const tip = ell(g, black, [0.09, 0.47, 0.04 * s], [0.02, 0.025, 0.01], 8); tip.rotation.z = 0.55;
  }
  ell(g, pale, [-0.21, 0.22, 0], [0.035, 0.035, 0.035], 8);
  const legs = [];
  for (const [x, z] of [[0.11, 0.04], [0.11, -0.04]]) legs.push(leg(g, [x, 0.14, z], 0.07, 0.07, 0.014, 0.01, fur));
  for (const [x, z] of [[-0.12, 0.05], [-0.12, -0.05]]) legs.push(leg(g, [x, 0.12, z], 0.06, 0.06, 0.03, 0.015, fur));
  blob(g, 0.25, 0.1);
  const vital = vitalMesh(g, [0.07, 0.17, 0], 0.055);
  return {
    obj: g, legs, wings: [], vital, name: 'الأرنب', halal: true, energy: 15, gait: 'hop',
    hit: { vital: { c: vital.position, r: 0.055 }, head: { c: new THREE.Vector3(0.2, 0.27, 0), r: 0.06 },
      body: { c: new THREE.Vector3(-0.02, 0.18, 0), sc: new THREE.Vector3(0.25, 0.15, 0.12) } },
  };
}

/** Houbara bustard (حبارى). Walks, then flushes and flies when startled. */
export function houbara() {
  const g = new THREE.Group();
  const sand = lambert('#c9a874'), mottled = lambert('#8f7048'), white = lambert('#f2ede2'), black = lambert('#1f1a16'), grey = lambert('#b7b0a4'), legM = lambert('#a89a6a');
  ell(g, sand, [0, 0.52, 0], [0.27, 0.15, 0.13]);
  ell(g, mottled, [-0.02, 0.6, 0], [0.24, 0.07, 0.12]);
  ell(g, white, [0.04, 0.44, 0], [0.2, 0.09, 0.11]);
  const tail = ell(g, sand, [-0.28, 0.56, 0], [0.1, 0.035, 0.08]); tail.rotation.z = 0.2;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.3, 8), grey);
  neck.position.set(0.22, 0.7, 0); neck.rotation.z = -0.3; g.add(neck);
  const ruff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.1, 8), black);
  ruff.position.set(0.2, 0.65, 0); ruff.rotation.z = -0.3; g.add(ruff);
  ell(g, grey, [0.29, 0.86, 0], [0.055, 0.045, 0.04]);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.08, 5), white); crest.position.set(0.27, 0.92, 0); crest.rotation.z = 0.6; g.add(crest);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.06, 5), lambert('#5b5142')); beak.position.set(0.35, 0.855, 0); beak.rotation.z = -Math.PI / 2; g.add(beak);
  for (const s of [-1, 1]) ell(g, black, [0.31, 0.875, 0.032 * s], [0.008, 0.008, 0.006], 6);
  const legs = [];
  for (const z of [0.05, -0.05]) legs.push(leg(g, [0.02, 0.42, z], 0.2, 0.2, 0.014, 0.01, legM));
  const wingMat = lambert('#9c7c50', { side: THREE.DoubleSide });
  const wings = [wing(g, [0, 0.6, 0.11], 0.55, 0.3, wingMat, 1), wing(g, [0, 0.6, -0.11], 0.55, 0.3, wingMat, -1)];
  blob(g, 0.3, 0.14);
  const vital = vitalMesh(g, [0.06, 0.52, 0], 0.08);
  return {
    obj: g, legs, wings, vital, name: 'الحبارى', halal: true, energy: 20, gait: 'walk', flushes: true,
    hit: { vital: { c: vital.position, r: 0.08 }, head: { c: new THREE.Vector3(0.29, 0.86, 0), r: 0.05 },
      body: { c: new THREE.Vector3(0, 0.52, 0), sc: new THREE.Vector3(0.28, 0.16, 0.14) }, rearX: -0.2 },
  };
}

/** Flying bird (sandgrouse-sized). The colours tell a sandgrouse from a crow. */
function flyer(c) {
  const g = new THREE.Group();
  ell(g, lambert(c[0]), [0, 0, 0], [0.17, 0.07, 0.07], 12);
  ell(g, lambert(c[1]), [0.17, 0.01, 0], [0.05, 0.05, 0.05], 10);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, c[4] ? 0.06 : 0.04, 5), lambert(c[4] || '#2a2420')); beak.position.x = c[4] ? 0.24 : 0.23; beak.rotation.z = -Math.PI / 2; g.add(beak);
  const tail = ell(g, lambert(c[2]), [-0.19, 0, 0], [0.07, 0.015, 0.05], 8);
  tail.rotation.z = 0.1;
  const wm = lambert(c[3], { side: THREE.DoubleSide });
  const wings = [wing(g, [0.02, 0.02, 0.05], 0.3, 0.16, wm, 1), wing(g, [0.02, 0.02, -0.05], 0.3, 0.16, wm, -1)];
  return {
    obj: g, legs: [], wings, vital: null, energy: 20, gait: 'fly', flying: true,
    hit: { body: { c: new THREE.Vector3(0.03, 0, 0), sc: new THREE.Vector3(0.2, 0.1, 0.1) } },
  };
}
/** Sandgrouse (القطا): lawful game of the Arabian desert. */
export const bird = () => ({ ...flyer(['#8a7656', '#6e5d44', '#5a4e42', '#9a8462']), name: 'القطا', halal: true });
/** Crow: not eaten. Killing it is allowed because it is harmful, but there is no tasmiya for eating. */
export const crow = () => ({ ...flyer(['#16161a', '#0e0e12', '#121216', '#1c1c22', '#0a0a0a']), name: 'الغراب', halal: false,
  ruling: 'الغراب الأبقع والأسود الذي يأكل الجيف لا يؤكل عند الجمهور (وغراب الزرع أجازه بعضهم)، فلا يُسمّى عليه. وقتله جائز لأذاه، فهو من الفواسق الخمس التي تُقتل في الحِلّ والحرم.' });

/**
 * Hunting rulings shown in the app (Arabic). Lawful game becomes lawful to
 * eat when the archer says the name of God at the shot and the arrow kills
 * it with its point; if found alive it must be slaughtered.
 */
export const ANIMALS = { deer: gazelle, hare, houbara, bird, crow };

/** Animate legs/wings. `speed` m/s on the ground, `flying` flaps wings. */
export function animate(a, t, speed, flying) {
  if (a.legs.length) {
    if (speed > 0.05 && !flying) {
      if (a.gait === 'hop') {
        const ph = t * (6 + speed * 1.5);
        const s = Math.sin(ph);
        a.legs.forEach((l, i) => { l.hip.rotation.z = (i < 2 ? -1 : 1) * s * 0.7; l.knee.rotation.z = Math.max(0, s) * 0.6; });
        a.hop = Math.abs(Math.sin(ph / 2)) * Math.min(0.22, 0.05 + speed * 0.03);
      } else {
        const ph = t * (3 + speed * 1.3);
        const amp = Math.min(0.75, 0.2 + speed * 0.07);
        a.legs.forEach((l, i) => {
          const off = (i % 2 ? Math.PI : 0) + (i > 1 ? 0.9 : 0);
          l.hip.rotation.z = Math.sin(ph + off) * amp;
          l.knee.rotation.z = Math.max(0, -Math.sin(ph + off + 0.6)) * amp * 0.9 * (i > 1 ? -1 : 1);
        });
        a.hop = 0;
      }
    } else {
      a.legs.forEach((l) => { l.hip.rotation.z *= 0.85; l.knee.rotation.z *= 0.85; });
      a.hop = 0;
    }
    if (flying) a.legs.forEach((l) => { l.hip.rotation.z = -1.2; l.knee.rotation.z = 0.5; });
  }
  for (const { pivot, s } of a.wings) {
    if (flying) pivot.rotation.x = s * Math.sin(t * (a.flushes ? 11 : 15)) * 0.9;
    else pivot.rotation.x = s * (a.flushes ? -1.35 : 0.15); // folded along the body
  }
}
