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
function palm(x, z, h) {
  const g = new THREE.Group();
  const bark = lambert('#7a5a38'), leaf = lambert('#4f7a2e', { side: THREE.DoubleSide });
  const lean = (Math.random() - 0.5) * 0.25;
  for (let i = 0; i < 8; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2 - i * 0.008, 0.24 - i * 0.008, h / 8, 7), bark);
    seg.position.set(lean * i * h / 8, h / 16 + i * h / 8, 0); g.add(seg);
  }
  const top = new THREE.Vector3(lean * h, h, 0);
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.55), leaf);
    f.geometry.translate(1.6, 0, 0);
    f.position.copy(top); f.rotation.set(Math.PI / 2, 0.55, (i / 9) * Math.PI * 2); f.rotation.order = 'ZYX';
    g.add(f);
  }
  const dates = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), lambert('#a5501f')); dates.position.copy(top).add(new THREE.Vector3(0, -0.4, 0.2)); g.add(dates);
  g.position.set(x, 0, z); g.rotation.y = Math.random() * 6;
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
  // palm groves on both sides
  for (let i = 0; i < 46; i++) {
    const side = i < 30 ? -1 : 1;
    const x = side * (8 + Math.random() * (side < 0 ? 40 : 25)), z = 5 - Math.random() * 170;
    if (side < 0 && Math.hypot((x + 30) / 17, (z + 60) / 10) < 1.1) continue; // not in the pond
    g.add(palm(x, z, 6 + Math.random() * 5));
  }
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
