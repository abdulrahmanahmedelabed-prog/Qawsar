// قوسر — الميادين الخاصة والعوائق
// Builds the scenery and obstacles a lesson asks for. Every obstacle has a
// test(p0, p1) that returns the impact point if the arrow segment hits it.
import * as THREE from 'three';
import { tr, isAr } from './i18n/i18n.js';

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

function label(text, w = 2.4) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const x = cv.getContext('2d');
  x.fillStyle = 'rgba(255,248,230,.9)'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#3b2a12'; x.font = 'bold 60px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.direction = isAr ? 'rtl' : 'ltr'; x.fillText(tr(text), 128, 66);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false }));
  s.scale.set(w, w / 2, 1);
  return s;
}

// segment helpers
function crossZ(p0, p1, z) {
  if (!(p0.z > z && p1.z <= z)) return null;
  const k = (p0.z - z) / (p0.z - p1.z);
  return p0.clone().lerp(p1, k);
}
function segSphere(p0, p1, c, r) {
  const d = p1.clone().sub(p0), len2 = d.lengthSq() || 1e-9;
  const t = Math.max(0, Math.min(1, c.clone().sub(p0).dot(d) / len2));
  const q = p0.clone().addScaledVector(d, t);
  return q.distanceTo(c) <= r ? q : null;
}
function segCylinder(p0, p1, cx, cz, r, h) {
  const dx = p1.x - p0.x, dz = p1.z - p0.z, len2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((cx - p0.x) * dx + (cz - p0.z) * dz) / len2));
  const q = p0.clone().lerp(p1, t);
  return Math.hypot(q.x - cx, q.z - cz) <= r && q.y <= h && q.y >= 0 ? q : null;
}

/** Special target objects (local origin = where the archer aims). */
export function buildSpecialTarget(kind) {
  const g = new THREE.Group();
  if (kind === 'gwan') { // Korean target board, 2 m × 2.67 m
    const board = new THREE.Mesh(new THREE.BoxGeometry(2, 2.67, 0.12), lambert('#2b2b2b'));
    board.position.set(0, 1.335, -0.06); g.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.47), lambert('#f2ede2')); face.position.set(0, 1.335, 0.002); g.add(face);
    const bull = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), lambert('#b3261e')); bull.position.set(0, 1.4, 0.004); g.add(bull);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), lambert('#1c1c1c')); inner.position.set(0, 1.4, 0.006); g.add(inner);
  } else if (kind === 'endwall') { // far wall of the temple veranda
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5), lambert('#f3ead2')); wall.position.set(0, 2.5, 0); g.add(wall);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 40), lambert('#1c1c1c')); ring.position.set(0, 1.4, 0.01); g.add(ring);
  } else if (kind === 'clout') { // flag on the ground with scoring rings
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8), lambert('#ddd')); pole.position.y = 0.9; g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), lambert('#d8382f', { side: THREE.DoubleSide })); flag.position.set(0.3, 1.6, 0); g.add(flag);
    const cols = ['#f3d23a', '#d8382f', '#2f8fd6', '#1c1c1c', '#f5f3ee'];
    for (let i = 0; i < 5; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(1.5 * (i + 1) - 0.12, 1.5 * (i + 1), 64), new THREE.MeshBasicMaterial({ color: cols[i] }));
      r.rotation.x = -Math.PI / 2; r.position.y = 0.02; g.add(r);
    }
  }
  return g; // 'flight' stays empty: the arrow's landing distance is the score
}

/**
 * Build arena scenery and obstacles for a lesson.
 * Returns { group, obstacles, update(archerX, dir), hideMarkers, fogFar }.
 */
export function buildArena(mech, S) {
  const group = new THREE.Group();
  const obstacles = [];
  const out = { group, obstacles, update: () => {}, fogFar: 420 };

  if (mech.arena === 'flight') {
    out.fogFar = 2200;
    for (let d = 200; d <= 900; d += 50) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2), lambert('#6b4a24'));
      post.position.set(-6, 0.6, -d); group.add(post);
      const l = label(`${d} م`, 4); l.position.set(-6, 2.2, -d); group.add(l);
    }
    if (mech.stele) {
      const [d, name] = mech.stele;
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.2, 0.4), lambert('#d9d2c3'));
      stone.position.set(4, 1.6, -d); group.add(stone);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.6, 4), lambert('#c9c0ae')); cap.position.set(4, 3.5, -d); cap.rotation.y = Math.PI / 4; group.add(cap);
      const l = label(`${name} · ${d} م`, 9); l.position.set(4, 5.2, -d); group.add(l);
    }
  }

  if (mech.arena === 'toshiya') {
    const wood = lambert('#7a4a26'), dark = lambert('#3a2414');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 122), lambert('#9c6b3c'));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.015, -60.5); group.add(floor);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6, 0.4, 122), dark);
    roof.position.set(0, 5.2, -60.5); group.add(roof);
    for (let z = -2; z >= -120; z -= 4) for (const x of [-2.4, 2.4]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5), wood); p.position.set(x, 2.5, z); group.add(p);
    }
    obstacles.push({ name: 'سقف الرواق', material: 'wood', test: (p0, p1) => (p1.y >= 5 && p1.z < -0.5 && p1.z > -121 && Math.abs(p1.x) < 2.6 ? p1.clone() : null) });
    obstacles.push({ name: 'جانب الرواق', material: 'wood', test: (p0, p1) => ((Math.abs(p1.x) > 2.3 && Math.abs(p1.x) < 2.6 && p1.z < -1 && p1.z > -121) ? p1.clone() : null) });
  }

  if (mech.arena === 'clout') {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(30, 5, 1), lambert('#b7905c'));
    wall.position.set(0, 2.5, -60); group.add(wall);
    obstacles.push({ name: 'السور', material: 'stone', test: (p0, p1) => { const q = crossZ(p0, p1, -59.5); return q && Math.abs(q.x) < 15 && q.y < 5 ? q : null; } });
  }

  if (mech.arena === 'horse') {
    const track = new THREE.Mesh(new THREE.PlaneGeometry(76, 3.2), lambert('#a07e4e'));
    track.rotation.x = -Math.PI / 2; track.position.set(0, 0.012, -0.3); group.add(track);
    for (let x = -36; x <= 36; x += 4) for (const z of [-2, 1.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1), lambert('#5b3f1f')); post.position.set(x, 0.5, z); group.add(post);
    }
    // horse under the archer (seen in third person)
    const horse = new THREE.Group();
    const coat = lambert('#5a3a22');
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), coat); body.scale.set(0.95, 0.42, 0.34); body.position.y = 1.25; horse.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.9, 8), coat); neck.position.set(0.85, 1.65, 0); neck.rotation.z = -0.7; horse.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.2), coat); head.position.set(1.25, 1.95, 0); head.rotation.z = -0.5; horse.add(head);
    const legs = [];
    for (const [lx, lz] of [[0.6, 0.16], [0.6, -0.16], [-0.6, 0.16], [-0.6, -0.16]]) {
      const pivot = new THREE.Group(); pivot.position.set(lx, 1.05, lz); horse.add(pivot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 1.05, 6), coat); leg.position.y = -0.52; pivot.add(leg);
      legs.push(pivot);
    }
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), lambert('#7a2f1c')); saddle.position.set(0, 1.66, 0); horse.add(saddle);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.26, 0.7), lambert('#1f4f7a')); cloth.position.set(0, 1.55, 0); cloth.scale.set(1, 1, 1); horse.add(cloth);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.7, 6), lambert('#2a1a10')); tail.position.set(-1, 1.2, 0); tail.rotation.z = -2.6; horse.add(tail);
    group.add(horse);
    out.update = (x, dir, t, archerVisible) => {
      horse.visible = archerVisible;
      horse.position.set(x, 0, 0); // hooves on the ground; the archer sits in the saddle
      horse.rotation.y = dir > 0 ? 0 : Math.PI;
      legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 9 + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.8 : 0)) * 0.6; });
    };
  }

  if (mech.obstacles) {
    const trunk = lambert('#5d4128'), leaf = lambert('#5f7a35');
    let made = 0, guard = 0;
    const far = Math.max(14, (S.distance || 35) - 4);
    while (made < mech.obstacles && guard++ < 200) {
      const z = -(6 + Math.random() * (far - 6));
      const x = (Math.random() * 2 - 1) * 7;
      if (Math.abs(x) < 1.3) continue; // keep a narrow lane open
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 3.4, 7), trunk); tr.position.set(x, 1.7, z); group.add(tr);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), leaf); crown.scale.y = 0.6; crown.position.set(x, 3.9, z); group.add(crown);
      const c = new THREE.Vector3(x, 3.9, z);
      obstacles.push({ name: 'شجرة', material: 'wood', test: (p0, p1) => segCylinder(p0, p1, x, z, 0.26, 3.4) || segSphere(p0, p1, c, 1.3) });
      made++;
    }
  }

  if (mech.elevation) {
    const h = mech.elevation, R = 22, d = S.distance;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16), lambert('#bf9a62'));
    hill.scale.set(1, 1, 1); hill.position.set(0, h - R, -d); group.add(hill);
    const c = hill.position.clone();
    obstacles.push({ name: 'التل', ground: true, material: 'sand', test: (p0, p1) => segSphere(p0, p1, c, R) });
  }

  if (mech.archerHeight) {
    const h = mech.archerHeight;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, h, 2.4), lambert('#7a5a36'));
    tower.position.set(0, h / 2, 0.2); group.add(tower);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.08), lambert('#5b3f1f')); rail.position.set(0, h + 1, -1); group.add(rail);
  }
  return out;
}
