// قوسر — نبات البرّ وصخوره وبيت الشَّعر
// Desert scenery modelled in code. Each kind of plant or rock is one coloured geometry drawn many times
// (instanced), so a whole field costs a handful of draw calls.
import * as THREE from 'three';
import { layer, smooth } from './shapes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const random = (seed) => { let n = seed * 7919 + 17; return () => ((n = (n * 16807) % 2147483647) / 2147483647); };

/** Collects coloured triangles into one geometry. */
function soup() {
  const pos = [], nor = [], col = [], c = new THREE.Color(), A = V(0, 0, 0), B = V(0, 0, 0);
  const s = {
    tri(a, b, d, color, n) {
      const f = A.subVectors(b, a).cross(B.subVectors(d, a)); if (n && f.dot(n) < 0) [b, d] = [d, b]; // a leaf's lit side is the one its normal points to
      const m = n || f.normalize().clone(); c.set(color);
      for (const p of [a, b, d]) { pos.push(p.x, p.y, p.z); nor.push(m.x, m.y, m.z); col.push(c.r, c.g, c.b); }
    },
    quad(a, b, d, e, color, n) { s.tri(a, b, d, color, n); s.tri(a, d, e, color, n); },
    /** A tapering branch, pole or rope from a to b. */
    rod(a, b, r0, r1, color, sides = 5) {
      const d = b.clone().sub(a).normalize(), u = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), x = d.clone().cross(u).normalize(), y = d.clone().cross(x);
      const at = (p, r, j) => { const k = (j / sides) * Math.PI * 2; return p.clone().addScaledVector(x, Math.cos(k) * r).addScaledVector(y, Math.sin(k) * r); };
      for (let j = 0; j < sides; j++) s.quad(at(a, r0, j), at(b, r1, j), at(b, r1, j + 1), at(a, r0, j + 1), color);
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    },
  };
  return s;
}
const painted = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

/** A low desert bush (عرفج): wiry stems fanning from the root, small leaves toward their ends. About 1 m tall. */
function bush(seed) {
  const r = random(seed), s = soup(), greens = ['#a3ab62', '#8d9750', '#b3ba76', '#7f8a48'];
  for (let i = 0; i < 40; i++) {
    const az = i * 2.4 + r(), out = 0.25 + r() * 0.65, h = 1.02 - out * 0.62 + r() * 0.14;
    const a = V(Math.cos(az) * 0.06, 0, Math.sin(az) * 0.06), m = V(Math.cos(az) * out * 0.42, h * 0.6, Math.sin(az) * out * 0.42), b = V(Math.cos(az) * out, h, Math.sin(az) * out);
    const side = V(-Math.sin(az), 0, Math.cos(az)).multiplyScalar(0.012);
    s.quad(a.clone().sub(side), m.clone().sub(side), m.clone().add(side), a.clone().add(side), '#8a7650'); s.tri(m.clone().sub(side), b, m.clone().add(side), '#8a7650');
    for (let k = 0; k < 9; k++) {
      const t = 0.25 + 0.75 * (k / 8), p = m.clone().lerp(b, t), q = r() * 6.28, l = 0.09 + r() * 0.07, up = V(Math.cos(az) * 0.4, 0.9, Math.sin(az) * 0.4).normalize();
      const tip = p.clone().add(V(Math.cos(q) * l, l * (0.2 + r() * 0.7), Math.sin(q) * l)), w = V(-Math.sin(q), 0.3, Math.cos(q)).multiplyScalar(0.032);
      s.tri(p.clone().sub(w), tip, p.clone().add(w), greens[(i + k) % 4], up);
    }
  }
  return s.geometry();
}
/** A tuft of dry desert grass (ثُمام). */
function tuft(seed) {
  const r = random(seed), s = soup(), cols = ['#c9b069', '#b39a55', '#a5a058', '#d6c07e'];
  for (let i = 0; i < 34; i++) {
    const az = r() * 6.28, out = 0.1 + r() * 0.38, h = 0.45 + r() * 0.4, w = V(-Math.sin(az), 0, Math.cos(az)).multiplyScalar(0.014);
    const a = V(Math.cos(az) * 0.05, 0, Math.sin(az) * 0.05), m = V(Math.cos(az) * out * 0.45, h * 0.72, Math.sin(az) * out * 0.45), b = V(Math.cos(az) * out, h * 0.95, Math.sin(az) * out), up = V(Math.cos(az) * 0.3, 0.95, Math.sin(az) * 0.3).normalize();
    s.quad(a.clone().sub(w), m.clone().sub(w), m.clone().add(w), a.clone().add(w), cols[i % 4], up); s.tri(m.clone().sub(w), b, m.clone().add(w), cols[i % 4], up);
  }
  return s.geometry();
}
/** An umbrella acacia (سَمُر): forked trunk and a flat, layered crown. About 4 m tall. */
function acacia(seed) {
  const r = random(seed), s = soup(), greens = ['#8a9c50', '#788a44', '#9aab5c', '#6b7c3c'], bark = '#6a5640';
  const fork = V((r() - 0.5) * 0.4, 1.1, (r() - 0.5) * 0.4);
  s.rod(V(0, -0.05, 0), fork, 0.17, 0.12, bark, 7);
  for (let i = 0; i < 6; i++) {
    const az = i * 1.047 + r() * 0.5, out = i ? 1.0 + r() * 0.7 : 0.15, top = V(fork.x + Math.cos(az) * out, 3.05 + r() * 0.45 - out * 0.12, fork.z + Math.sin(az) * out);
    const mid = fork.clone().lerp(top, 0.5).add(V(Math.cos(az) * 0.16, -0.12, Math.sin(az) * 0.16));
    s.rod(fork, mid, 0.085, 0.055, bark); s.rod(mid, top, 0.055, 0.02, bark);
    for (let k = 0; k < 3; k++) { const q = az + (k - 1) * 0.8; s.rod(mid.clone().lerp(top, 0.55), top.clone().add(V(Math.cos(q) * 0.65, 0.05, Math.sin(q) * 0.65)), 0.022, 0.008, bark, 3); }
    const R = 0.95 + r() * 0.3; // a flat cushion of small leaves on every branch
    for (let k = 0; k < 90; k++) {
      const q = r() * 6.28, d = R * Math.sqrt(r()), dome = 1 - (d / R) ** 2, y = (r() * 0.34 - 0.06) * (0.35 + 0.65 * dome);
      const p = top.clone().add(V(Math.cos(q) * d, y, Math.sin(q) * d)), z = r() * 6.28, l = 0.16 + r() * 0.12, up = V(Math.cos(q) * 0.45 * d / R, 0.5 + y * 2, Math.sin(q) * 0.45 * d / R).normalize();
      s.tri(p, p.clone().add(V(Math.cos(z) * l, 0.05 - r() * 0.07, Math.sin(z) * l)), p.clone().add(V(Math.cos(z + 0.9) * l, r() * 0.07, Math.sin(z + 0.9) * l)), greens[k % 4], up);
    }
  }
  return s.geometry();
}
/** A weathered sandstone boulder about 2 m across: broken faces, layered colour, sunk a little in the sand. */
function rock(seed) {
  const r = random(seed), g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = V(0, 0, 0), s = soup();
  const cuts = Array.from({ length: 9 }, () => { const n = V(r() - 0.5, (r() - 0.35) * 0.8, r() - 0.5).normalize(); return [n, 0.62 + r() * 0.24]; });
  const f = [2.1 + r(), 1.7 + r(), 2.6 + r()];
  const shape = (i) => { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k); } const w = 1 + 0.018 * Math.sin(v.x * f[0] * 3) * Math.cos(v.z * f[1] * 3); return V(v.x * w * 1.12, v.y * 0.78 * w, v.z * w * 0.95); };
  const cols = ['#a48e6d', '#9d8767', '#ab9574', '#978162'];
  for (let i = 0; i < p.count; i += 3) {
    const a = shape(i), b = shape(i + 1), c = shape(i + 2), y = (a.y + b.y + c.y) / 3;
    s.tri(a, b, c, y < -0.18 ? '#a98f63' : cols[(Math.floor((y + a.x * 0.12) * 6) + 40) % 4]);
  }
  return s.geometry();
}

/**
 * A sidr tree (سِدر) that stands in the archer's way in some lessons. Its trunk (0.26 m) and round crown
 * (1.3 m about a height of 3.9 m) fill exactly the space that stops an arrow.
 */
export function sidr(seed) {
  const r = random(seed), s = soup(), greens = ['#7f9548', '#6d833c', '#90a656', '#5f7434'], bark = '#6b553d', C = V(0, 3.9, 0);
  s.rod(V(0, -0.05, 0), V(0, 3.2, 0), 0.26, 0.17, bark, 9);
  for (let i = 0; i < 9; i++) { const q = i * 2.4, d = V(Math.cos(q), 0.1 + r() * 0.9, Math.sin(q)).normalize(); s.rod(V(0, 2.7 + r() * 0.5, 0), C.clone().addScaledVector(d, 0.95), 0.07, 0.02, bark, 4); }
  for (let i = 0; i < 720; i++) {
    const d = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), p = C.clone().addScaledVector(d, 1.24 * Math.cbrt(0.25 + 0.75 * r()));
    const e = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(0.19), f = e.clone().cross(d).normalize().multiplyScalar(0.12);
    s.tri(p.clone().sub(f), p.clone().add(e), p.clone().add(f), greens[i % 4], d.clone().add(V(0, 0.5, 0)).normalize());
  }
  return new THREE.Mesh(s.geometry(), painted());
}

/** Place many copies of a few geometries. items: [x, z, scale, sink]. */
function scatter(group, geometries, items, material) {
  const o = new THREE.Object3D();
  geometries.forEach((geo, k) => {
    const mine = items.filter((_, i) => i % geometries.length === k); if (!mine.length) return;
    const im = new THREE.InstancedMesh(geo, material, mine.length);
    mine.forEach(([x, z, s, sink = 0], i) => { o.position.set(x, -sink * s, z); o.rotation.y = Math.random() * 6.28; o.scale.set(s * (0.9 + Math.random() * 0.2), s * (0.88 + Math.random() * 0.24), s * (0.9 + Math.random() * 0.2)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.computeBoundingSphere(); group.add(im);
  });
}
/** The open desert around the range. `keep` metres on each side of the lane stay clear. */
export function desertScatter() {
  const g = new THREE.Group(), m = painted(), R = Math.random;
  const spot = (keep, wide) => [(R() < 0.5 ? -1 : 1) * (keep + R() ** 1.7 * wide), 14 - R() ** 1.6 * 370];
  const list = (n, f) => Array.from({ length: n }, f);
  scatter(g, [bush(1), bush(2)], list(84, () => [...spot(9, 110), 0.7 + R() * 0.8]), m);
  scatter(g, [tuft(3), tuft(4)], list(130, () => [...spot(7, 70), 0.6 + R() * 0.7]), m);
  scatter(g, [acacia(5), acacia(6)], list(18, () => [...spot(14, 110), 0.8 + R() * 0.55]), m);
  const stones = [];
  for (let i = 0; i < 26; i++) { // a boulder with a few smaller stones broken off beside it
    const [x, z] = spot(10, 110), s = 0.35 + R() * R() * 1.3; stones.push([x, z, s, -0.42]);
    for (let k = 0; k < 3; k++) { const a = R() * 6.28; stones.push([x + Math.cos(a) * s * (1.3 + R()), z + Math.sin(a) * s * (1.3 + R()), s * (0.12 + R() * 0.25), -0.4]); }
  }
  scatter(g, [rock(7), rock(8), rock(9)], stones.filter(([x]) => Math.abs(x) > 8), m);
  return g;
}

/**
 * A Bedouin tent (بيت الشَّعر): a low black goat-hair roof on three rows of poles, held by guy ropes, open
 * to the front (local −x), with a woven curtain, rugs, cushions and a coffee hearth. 9 m × 4.4 m.
 */
export function beduinTent() {
  const g = new THREE.Group(), s = soup();
  const poles = [-2.7, 0, 2.7], F = -2.1, B = 2.3, E = 4.5;
  const ridge = (z) => 2.12 + poles.reduce((h, p) => h + 0.34 * Math.exp(-(((z - p) / 0.55) ** 2)), 0) - 0.35 * smooth(3, E, Math.abs(z));
  const roof = (x, z) => { const t = x < 0 ? x / F : x / B, eave = x < 0 ? 1.68 + 0.1 * Math.cos(z * 2.33) : 1.2; return ridge(z) + (eave - 0.25 * smooth(3, E, Math.abs(z)) - ridge(z)) * Math.pow(t, 0.8); };
  const NX = 14, NZ = 36, wool = ['#2b221c', '#352a22', '#241c17', '#3d3027'];
  const X = (i) => F + ((B - F) * i) / NX, Z = (j) => -E + (2 * E * j) / NZ, P = (i, j) => V(X(i), roof(X(i), Z(j)), Z(j));
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { // woven strips run the length of the tent; the front edge carries a pale band
    const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j);
    s.quad(a, b, c, d, i === 1 ? '#d9cdb4' : i === 2 ? '#7d2a20' : wool[i % 4]);
  }
  // back and side walls
  const wall = (a, b, ya, yb, n) => { for (let k = 0; k < 5; k++) { const lo = k / 5, hi = (k + 1) / 5; s.quad(V(a.x, ya * lo, a.z), V(b.x, yb * lo, b.z), V(b.x, yb * hi, b.z), V(a.x, ya * hi, a.z), k === 3 ? '#cbbd9f' : wool[(k + n) % 4]); } };
  for (let j = 0; j < NZ; j++) wall(V(B, 0, Z(j)), V(B, 0, Z(j + 1)), roof(B, Z(j)), roof(B, Z(j + 1)), 0);
  for (const e of [-E, E]) for (let i = 3; i < NX; i++) wall(V(X(i), 0, e), V(X(i + 1), 0, e), roof(X(i), e), roof(X(i + 1), e), 1);
  // the woven curtain (سدو) between the two halves
  const cz = 1.25, bands = ['#7d2a20', '#1f1a17', '#e2d6bd', '#7d2a20', '#c8863a', '#1f1a17', '#7d2a20'];
  for (let i = 4; i < NX; i++) bands.forEach((c, k) => { const h0 = roof(X(i), cz) - 0.05, h1 = roof(X(i + 1), cz) - 0.05, a = k / 7, b = (k + 1) / 7; s.quad(V(X(i), h0 * a, cz), V(X(i + 1), h1 * a, cz), V(X(i + 1), h1 * b, cz), V(X(i), h0 * b, cz), c);
    if (k === 2 || k === 4) for (const o of [-0.012, 0.012]) s.tri(V(X(i), h0 * a, cz + o), V(X(i + 1), h1 * a, cz + o), V((X(i) + X(i + 1)) / 2, (h0 + h1) / 2 * b, cz + o), k === 2 ? '#1f1a17' : '#7d2a20'); });
  // poles, ropes and pegs
  for (const z of poles) {
    s.rod(V(0, 0, z), V(0, ridge(z) + 0.05, z), 0.05, 0.04, '#7a5c38', 7);
    s.rod(V(F + 0.05, 0, z), V(F + 0.05, roof(F, z) + 0.06, z), 0.04, 0.035, '#7a5c38', 7);
    for (const [x, far] of [[F, F - 2], [B, B + 1.7]]) { s.rod(V(x, roof(x, z), z), V(far, 0.12, z), 0.014, 0.014, '#cbb88e', 4); s.rod(V(far + (far < 0 ? 0.05 : -0.05), 0.25, z), V(far, -0.05, z), 0.025, 0.02, '#6b4f2f', 5); }
  }
  for (const e of [-1, 1]) for (const x of [F, 0.1, B]) { s.rod(V(x, roof(x, e * E), e * E), V(x * 1.3, 0.12, e * (E + 1.6)), 0.014, 0.014, '#cbb88e', 4); s.rod(V(x * 1.3, 0.25, e * (E + 1.55)), V(x * 1.3, -0.05, e * (E + 1.6)), 0.025, 0.02, '#6b4f2f', 5); }
  // cushions along the back
  const box = (x, y, z, a, b, c, col, trim) => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], lo = q.map(([i, j]) => V(x + i * a, y - b, z + j * c)), hi = q.map(([i, j]) => V(x + i * a * 0.86, y + b, z + j * c * 0.92)); for (let k = 0; k < 4; k++) s.quad(lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k], k % 2 ? trim : col); s.quad(hi[0], hi[1], hi[2], hi[3], col); };
  for (let i = 0; i < 4; i++) box(1.85, 0.28, -3.7 + i * 1.3, 0.16, 0.22, 0.42, i % 2 ? '#8c2f24' : '#a8632c', '#e2d6bd');
  box(0.9, 0.2, -1.2, 0.26, 0.15, 0.2, '#7d2a20', '#e2d6bd');
  // hearth in front of the men's side: stones, embers, brass coffee pots
  const hx = -0.9, hz = -1.8;
  for (let i = 0; i < 9; i++) { const a = i * 0.698; box(hx + Math.cos(a) * 0.38, 0.06, hz + Math.sin(a) * 0.38, 0.075, 0.06, 0.09, '#8d7b62', '#7c6b54'); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26; s.rod(V(hx + Math.cos(a) * 0.27, 0.05, hz + Math.sin(a) * 0.27), V(hx, 0.13, hz), 0.03, 0.02, '#3a2a1e', 5); }
  const m = new THREE.Mesh(s.geometry(), painted()); g.add(m);
  const embers = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 7), new THREE.MeshBasicMaterial({ color: '#ff9a3c' })); embers.position.set(hx, 0.17, hz); g.add(embers);
  const brass = new THREE.MeshLambertMaterial({ color: '#c79a3e' });
  const potShape = [[0.001, 0], [0.085, 0], [0.095, 0.05], [0.055, 0.13], [0.038, 0.19], [0.062, 0.24], [0.05, 0.26], [0.02, 0.3], [0.008, 0.34], [0.001, 0.35]].map(([x, y]) => new THREE.Vector2(x, y));
  for (const [x, z, k] of [[hx - 0.05, hz + 0.6, 1], [hx + 0.2, hz + 0.72, 0.75]]) {
    const pot = new THREE.Group(); pot.add(new THREE.Mesh(new THREE.LatheGeometry(potShape, 14), brass));
    const spout = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.16, 6), brass); spout.position.set(-0.09, 0.21, 0); spout.rotation.z = 1.05; pot.add(spout);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 6, 12, Math.PI), brass); handle.position.set(0.05, 0.14, 0); handle.rotation.z = -Math.PI / 2; pot.add(handle);
    pot.position.set(x, 0, z); pot.scale.setScalar(k * 1.2); g.add(pot);
  }
  // rugs on the sand, striped across, lying in a fixed order
  const rug = (x, z, w, l, cols, n) => cols.forEach((c, i) => { const r = new THREE.Mesh(new THREE.PlaneGeometry(w, l / cols.length), new THREE.MeshLambertMaterial({ color: c, ...layer(n) })); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.015, z - l / 2 + (l * (i + 0.5)) / cols.length); g.add(r); });
  rug(0.55, -1.7, 3, 5.2, ['#e2d6bd', '#7d2a20', '#1f1a17', '#8c2f24', '#c8863a', '#8c2f24', '#8c2f24', '#c8863a', '#8c2f24', '#1f1a17', '#7d2a20', '#e2d6bd'], 3);
  rug(0.6, 2.9, 2.6, 2.6, ['#e2d6bd', '#3b5248', '#7d2a20', '#3b5248', '#e2d6bd'], 3);
  return g;
}
