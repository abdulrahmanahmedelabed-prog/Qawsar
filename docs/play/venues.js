// قوسر — الميادين: الساحة المفتوحة، القلعة، الواحة
// Scenery around the shooting lane. The lane itself (|x| < 6) is always left clear, so the
// physics and every lesson behave the same in any venue; only the castle's walls can stop a
// badly stray arrow.
import * as THREE from 'three';
import { layer } from './shapes.js';

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

export const VENUES = {
  open: { name: 'الساحة المفتوحة', en: 'Open field' },
  castle: { name: 'ساحة القلعة', en: 'Castle courtyard' },
  oasis: { name: 'الواحة', en: 'Oasis' },
};

// ───────────────────────────── castle ─────────────────────────────
function castle(obstacles) {
  const g = new THREE.Group();
  const stone = lambert('#b49a74'), dark = lambert('#8c7656'), wood = lambert('#6b4a24');
  const W = 11, H = 8, Z0 = 6, Z1 = -175;
  const len = Z0 - Z1;
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, H, len), stone);
    wall.position.set(s * (W + 1), H / 2, (Z0 + Z1) / 2); g.add(wall);
    // crenellations along the top
    for (let z = Z0 - 1; z > Z1; z -= 2.4) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1.2), stone); m.position.set(s * (W + 1), H + 0.5, z); g.add(m);
    }
    // arrow slits and buttresses
    for (let z = -10; z > Z1 + 5; z -= 20) {
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.6), lambert('#2a2018', layer(1)));
      slit.position.set(s * (W - 0.01), 5, z); slit.rotation.y = -s * Math.PI / 2; g.add(slit);
      const b = new THREE.Mesh(new THREE.BoxGeometry(1, H * 0.7, 2.2), dark); b.position.set(s * (W - 0.3), H * 0.35, z - 10); g.add(b);
    }
    // banners: plain geometric pennants on poles
    for (let z = -25; z > Z1 + 10; z -= 40) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3), wood); pole.position.set(s * (W + 1), H + 2.5, z); g.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), lambert(z % 80 === -25 ? '#1f6b4a' : '#f2ead8', { side: THREE.DoubleSide }));
      flag.position.set(s * (W + 1), H + 3.4, z - 0.8); flag.rotation.y = Math.PI / 2; g.add(flag);
    }
    obstacles.push({ name: 'سور القلعة', material: 'stone', test: (p0, p1) => (s * p1.x >= W && p1.y < H + 1 && p1.z < Z0 && p1.z > Z1 ? p1.clone() : null) });
  }
  // corner towers
  for (const [x, z] of [[-W - 2, Z0], [W + 2, Z0], [-W - 2, Z1], [W + 2, Z1]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.3, H + 5, 16), stone); t.position.set(x, (H + 5) / 2, z); g.add(t);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 3, 16), lambert('#7d3b26')); roof.position.set(x, H + 6.5, z); g.add(roof);
  }
  // far wall with a gate behind the targets
  const back = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 4, H + 2, 2), stone); back.position.set(0, (H + 2) / 2, Z1); g.add(back);
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(5, 6), lambert('#4a3220', layer(1))); gate.position.set(0, 3, Z1 + 1.01); g.add(gate);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.35, 8, 20, Math.PI), dark); arch.position.set(0, 6, Z1 + 1.05); g.add(arch);
  // paved courtyard
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, len), lambert('#c9b48e', layer(1)));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.005, (Z0 + Z1) / 2); g.add(floor);
  // torches on the walls
  for (let z = -15; z > Z1; z -= 30) for (const s of [-1, 1]) {
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.6), wood); tb.position.set(s * (W - 0.2), 3.2, z); g.add(tb);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 8), new THREE.MeshBasicMaterial({ color: '#ffb347' })); fl.position.set(s * (W - 0.2), 3.65, z); g.add(fl);
  }
  return g;
}

// ───────────────────────────── oasis ─────────────────────────────
/**
 * One date palm, 8 m to the crown, as a single coloured geometry: a gently curved trunk ringed with old
 * frond bases, arching fronds with narrow leaflets, a few dry ones hanging below, and bunches of dates.
 */
function palmGeometry(seed) {
  let n = seed * 7919 + 17;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const pos = [], nor = [], col = [];
  const c = new THREE.Color(), A = new THREE.Vector3(), B = new THREE.Vector3();
  const tri = (pts, color, normals) => {
    if (!normals) { A.subVectors(pts[1], pts[0]); B.subVectors(pts[2], pts[0]); const m = A.cross(B).normalize().clone(); normals = [m, m, m]; }
    c.set(color); pts.forEach((p, i) => { pos.push(p.x, p.y, p.z); nor.push(normals[i].x, normals[i].y, normals[i].z); col.push(c.r, c.g, c.b); });
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // trunk: leans, then grows upright again
  const lean = 0.3 + rnd() * 0.9, H = 8, axis = (k) => V(lean * Math.sin(k * Math.PI * 0.5), k * H, 0);
  const rings = 22, R = 9;
  const point = (i, j, out) => { const k = i / rings, p = axis(k), an = ((j + (i % 2) * 0.5) / R) * Math.PI * 2, r = (0.17 + 0.13 * Math.exp(-k * 14) + 0.03 * k) * out; return V(p.x + Math.cos(an) * r, p.y, p.z + Math.sin(an) * r); };
  for (let i = 0; i < rings; i++) for (let j = 0; j < R; j++) { // each ring flares at its top, as the cut frond bases do
    const a = point(i, j, 0.9), b = point(i, j + 1, 0.9);
    const up = point(i + 1, j, 1.16), up2 = point(i + 1, j + 1, 1.16);
    if (i % 2) { up.copy(point(i + 1, j + 1, 1.16)); up2.copy(point(i + 1, j + 2, 1.16)); }
    const shade = ['#7d6244', '#6d5438', '#8a6e4e'][(i * 5 + j * 3 + (rnd() * 2 | 0)) % 3];
    tri([a, up, b], shade); tri([b, up, up2], shade);
  }
  const top = axis(1);
  // fronds
  const frond = (az, rise, L, droop, green, dry) => {
    const dir = V(Math.cos(az), 0, Math.sin(az)), side = V(-Math.sin(az), 0, Math.cos(az));
    const at = (k) => top.clone().addScaledVector(dir, L * k * (1 - 0.18 * k) * Math.cos(rise * 0.6)).add(V(0, L * (Math.sin(rise) * k - droop * k * k), 0));
    const N = 19, w = 0.035;
    for (let i = 0; i < 5; i++) { // midrib
      const p = at(i / 5), q = at((i + 1) / 5), e = side.clone().multiplyScalar(w * (1 - i / 6));
      tri([p.clone().sub(e), q.clone().sub(e), p.clone().add(e)], dry ? '#8d7448' : '#93a052'); tri([p.clone().add(e), q.clone().sub(e), q.clone().add(e)], dry ? '#8d7448' : '#93a052');
    }
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
      const k = 0.14 + 0.86 * (i / (N - 1)), p = at(k), q = at(Math.min(1, k + 0.03)), t = at(Math.min(1, k + 0.02)).sub(at(k - 0.02)).normalize();
      const len = L * 0.21 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.72 * k)) * (0.9 + rnd() * 0.2);
      const tip = p.clone().addScaledVector(t, len * 0.75).addScaledVector(side, s * len * (dry ? 0.35 : 0.75)).add(V(0, dry ? -len * 0.3 : len * (0.22 - 0.5 * k), 0));
      const up = V(0, 1, 0).addScaledVector(side, s * -0.35).addScaledVector(dir, 0.2).normalize();
      tri([p, tip, q], green, [up, up, up]);
    }
  };
  const greens = ['#5c8436', '#4e7830', '#6b9340', '#456d2c'];
  for (let i = 0; i < 24; i++) { // young fronds stand up in the middle, older ones arch down and out
    const k = i / 23;
    frond(i * 2.39996 + rnd() * 0.2, 1.25 - 1.15 * k + rnd() * 0.1, 2.5 + 1.0 * Math.sin(Math.PI * (0.2 + 0.6 * k)) + rnd() * 0.3, 0.42 + 0.28 * k, greens[i % 4], false);
  }
  for (let i = 0; i < 5; i++) frond(i * 1.3 + rnd(), -0.75, 1.9 + rnd() * 0.4, 0.45, '#9a8050', true);
  // bunches of dates hanging on their stalks
  const fruit = new THREE.OctahedronGeometry(1, 1).toNonIndexed().attributes.position;
  for (let b = 0; b < 4; b++) {
    const az = b * 1.6 + rnd(), o = top.clone().add(V(Math.cos(az) * 0.42, -0.62, Math.sin(az) * 0.42));
    const p0 = top.clone(), e = V(-Math.sin(az) * 0.02, 0, Math.cos(az) * 0.02);
    tri([p0.clone().sub(e), o.clone().add(V(0, 0.2, 0)), p0.clone().add(e)], '#c98a2c');
    for (let i = 0; i + 2 < fruit.count; i += 3) {
      const P = [0, 1, 2].map((j) => V(fruit.getX(i + j), fruit.getY(i + j), fruit.getZ(i + j)));
      tri(P.map((v) => o.clone().add(V(v.x * 0.15, v.y * 0.3, v.z * 0.15))), ['#a8541e', '#c06a24', '#8c4218'][(i / 3) % 3]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** All the palms in a few draw calls: three different trees, repeated with their own size and turn. */
function palms(places) {
  const g = new THREE.Group(), m = lambert('#ffffff', { vertexColors: true, side: THREE.DoubleSide });
  const o = new THREE.Object3D();
  for (let k = 0; k < 3; k++) {
    const mine = places.filter((_, i) => i % 3 === k); if (!mine.length) continue;
    const im = new THREE.InstancedMesh(palmGeometry(k + 1), m, mine.length);
    mine.forEach(([x, z, h], i) => { o.position.set(x, 0, z); o.rotation.y = Math.random() * 6.28; o.scale.setScalar(h / 8); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.computeBoundingSphere(); g.add(im);
  }
  return g;
}
function oasis() {
  const g = new THREE.Group();
  // pond with reeds, off to the side of the lane
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshLambertMaterial({ color: '#3f8fa6', transparent: true, opacity: 0.9, ...layer(3) }));
  pond.rotation.x = -Math.PI / 2; pond.scale.set(16, 9, 1); pond.position.set(-30, 0.03, -60); g.add(pond);
  const bank = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 40), lambert('#6f8a3a', layer(2)));
  bank.rotation.x = -Math.PI / 2; bank.scale.set(16, 9, 1); bank.position.set(-30, 0.02, -60); g.add(bank);
  const reed = lambert('#7d9a44');
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.05 + Math.random() * 0.12;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1 + Math.random() * 0.8, 4), reed);
    m.position.set(-30 + Math.cos(a) * 16 * r, 0.5, -60 + Math.sin(a) * 9 * r); g.add(m);
  }
  // grass patches near the water
  const grass = lambert('#8ea152', layer(1));
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.5 + Math.random() * 2, 10), grass);
    m.rotation.x = -Math.PI / 2; m.position.set(-30 + (Math.random() - 0.5) * 50, 0.012, -60 + (Math.random() - 0.5) * 34); g.add(m);
  }
  // palm groves on both sides, clear of the lane, the pond, the tent and the well, and not inside one another
  const places = [];
  for (let i = 0, guard = 0; i < 46 && guard < 400; guard++) {
    const side = i < 30 ? -1 : 1;
    const x = side * (9.5 + Math.random() * (side < 0 ? 38 : 24)), z = 5 - Math.random() * 170;
    if (Math.hypot((x + 30) / 21, (z + 60) / 12.5) < 1) continue;
    if (Math.hypot(x - 16, z + 25) < 8 || Math.hypot(x - 12, z + 8) < 4) continue;
    if (places.some(([a, b]) => Math.hypot(a - x, b - z) < 3)) continue;
    places.push([x, z, 6 + Math.random() * 5]); i++;
  }
  g.add(palms(places));
  // a Bedouin tent and a well
  const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 4, 2.6, 4, 1, true), lambert('#2e2620', { side: THREE.DoubleSide }));
  tent.scale.set(1.6, 1, 1); tent.position.set(16, 1.3, -25); tent.rotation.y = Math.PI / 4; g.add(tent);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), lambert('#9b2f24', layer(3))); rug.rotation.x = -Math.PI / 2; rug.position.set(14, 0.02, -21); g.add(rug);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.9, 16, 1, true), lambert('#a08a68', { side: THREE.DoubleSide })); well.position.set(12, 0.45, -8); g.add(well);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2, 0.12), lambert('#6b4a24')); p.position.set(12 + s * 0.9, 1, -8); g.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.12), lambert('#6b4a24')); beam.position.set(12, 2, -8); g.add(beam);
  return g;
}

/** Build a venue's scenery. Returns { group, obstacles, hideShrubs }. */
export function buildVenue(kind) {
  const obstacles = [];
  if (kind === 'castle') return { group: castle(obstacles), obstacles, hideShrubs: true, ground: '#eee4d6' };
  if (kind === 'oasis') return { group: oasis(), obstacles, hideShrubs: true, ground: '#f6f0dc' };
  return { group: new THREE.Group(), obstacles, hideShrubs: false, ground: null };
}
