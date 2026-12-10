// قوسر — الرامي: شخص ملثّم بأسلوب الأنمي، تظهر عيناه وشعره، يصلح رجلاً أو امرأة
// A posable archer drawn in a toon (anime) style: banded shading plus dark
// outlines. The body stands side-on to the target; the head looks down the
// arrow; two-bone IK places the arms; the hands have fingers that close on the
// grip and hook the string. Built from code so it needs no downloaded model.
//
// Local frame: the archer faces −z (the target), +y is up. Right-handed stance:
// the chest faces +x, the left (bow) shoulder points at the target.
import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);

// three-band toon ramp
const RAMP = (() => {
  const t = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
})();
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: RAMP, ...o });

// inverted-hull outline: the back faces pushed out along their normals
const OUTLINE = new THREE.MeshBasicMaterial({ color: '#1b130d', side: THREE.BackSide });
OUTLINE.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.0065;');
};
function outlined(mesh) {
  const o = new THREE.Mesh(mesh.geometry, OUTLINE);
  o.raycast = () => {};
  mesh.add(o);
  mesh.castShadow = true;
  return mesh;
}

const COLORS = {
  robe: '#dccaa4', sleeve: '#cfbb93', vest: '#5a4632', wrap: '#28324e', litham: '#1f2740', skin: '#c3916a',
  hair: '#2a1b12', leather: '#5a3b24', glove: '#6b4a2e', boot: '#3a2a1c', eyeWhite: '#f6f1e6', iris: '#5a3a1e',
};

function solveIK(S, H, a, b, pole) {
  const d = H.clone().sub(S);
  const len = Math.min(d.length(), a + b - 1e-4);
  const dir = d.normalize();
  const x = (a * a - b * b + len * len) / (2 * len);
  const y = Math.sqrt(Math.max(0, a * a - x * x));
  const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return { elbow: S.clone().addScaledVector(dir, x).addScaledVector(p, y), hand: S.clone().addScaledVector(dir, len) };
}

/** A limb piece shaped like a real arm segment (muscle swell, narrower joint), rounded at both joints, re-aimed every frame. */
function limb(parent, r0, r1, material, swell = 1.12) {
  const prof = [[0.001, 0], [r0 * 0.72, 0.02], [r0 * 0.95, 0.1], [r0 * swell, 0.32], [(r0 + r1) * 0.53, 0.6], [r1 * 0.98, 0.86], [r1 * 0.78, 0.98], [0.001, 1]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 18);
  const m = outlined(new THREE.Mesh(geo, material));
  parent.add(m);
  const cap = outlined(new THREE.Mesh(new THREE.SphereGeometry(r0 * 0.92, 14, 10), material));
  parent.add(cap);
  const end = outlined(new THREE.Mesh(new THREE.SphereGeometry(r1 * 0.8, 12, 8), material));
  parent.add(end);
  return (a, b) => {
    const d = b.clone().sub(a), len = d.length();
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(Y, d.normalize());
    m.scale.set(1, Math.max(0.01, len), 1);
    cap.position.copy(a); end.position.copy(b);
  };
}

/** A hand: palm, four curled fingers and a thumb. Local +y runs from wrist to knuckles. */
function makeHand(material, curl) {
  const h = new THREE.Group();
  const palm = outlined(new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), material));
  palm.scale.set(0.036, 0.045, 0.018); palm.position.y = 0.035; h.add(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    f.position.set(-0.024 + i * 0.016, 0.075, 0);
    let parent = f;
    [0.026, 0.02, 0.016].forEach((l, k) => {
      const joint = new THREE.Group();
      joint.rotation.x = curl * (k === 0 ? 0.9 : 1.2); // curl toward the palm
      const seg = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(0.0075 - k * 0.0008, l, 3, 8), material));
      seg.position.y = l / 2; joint.add(seg);
      parent.add(joint);
      const next = new THREE.Group(); next.position.y = l; joint.add(next);
      parent = next;
    });
    h.add(f);
  }
  const thumb = new THREE.Group();
  thumb.position.set(0.032, 0.03, -0.012); thumb.rotation.set(curl * 0.6, 0, -0.7);
  const t1 = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.03, 3, 8), material));
  t1.position.y = 0.02; thumb.add(t1);
  h.add(thumb);
  return h;
}

/** Orient a hand: `along` = wrist→knuckles, `palm` = the way the palm faces. */
function aimHand(hand, at, along, palm) {
  const y = along.clone().normalize();
  const z = palm.clone().sub(y.clone().multiplyScalar(palm.dot(y))).normalize().negate();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  hand.position.copy(at);
}

function lathe(points, material, segments = 32) {
  return outlined(new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments), material));
}

export class ArcherRig {
  constructor() {
    this.group = new THREE.Group();
    const g = this.group;
    const M = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, toon(c, ['robe', 'vest', 'sleeve'].includes(k) ? { side: THREE.DoubleSide } : {})]));
    this.M = M;

    // ── body, turned side-on (chest toward +x)
    const robe = lathe([[0.15, 1.02], [0.165, 0.9], [0.2, 0.62], [0.25, 0.32], [0.3, 0.1], [0.295, 0.08]], M.robe);
    robe.scale.set(0.82, 1, 1.02); g.add(robe); this.robe = robe;
    const chest = lathe([[0.13, 0.98], [0.155, 1.1], [0.165, 1.27], [0.15, 1.38], [0.1, 1.46], [0.05, 1.5]], M.robe);
    chest.scale.set(0.7, 1, 1.12); g.add(chest);
    const vest = lathe([[0.14, 0.98], [0.168, 1.1], [0.174, 1.27], [0.162, 1.38]], M.vest);
    vest.scale.set(0.74, 1, 1.15); g.add(vest); this.vest = vest;
    const belt = outlined(new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.024, 8, 30), M.leather));
    belt.rotation.x = Math.PI / 2; belt.position.y = 1.0; belt.scale.set(0.8, 1.06, 1); g.add(belt); this.belt = belt;
    const sash = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.07), M.wrap));
    sash.position.set(0.12, 0.86, -0.05); sash.rotation.z = 0.08; g.add(sash); this.sash = sash;
    this.boots = [];
    for (const z of [-0.2, 0.2]) {
      const boot = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.15, 4, 10), M.boot));
      boot.rotation.z = Math.PI / 2; boot.position.set(0.04, 0.05, z); boot.rotation.y = z < 0 ? -0.25 : 0.2; g.add(boot); this.boots.push(boot);
    }
    const quiver = new THREE.Group(); this.quiverArrows = [];
    quiver.add(outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.62, 14), M.leather)));
    for (let i = 0; i < 6; i++) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.2), toon('#c99b5a'));
      sh.position.set((i % 3 - 1) * 0.018, 0.4, (Math.floor(i / 3) - 0.5) * 0.02); quiver.add(sh); this.quiverArrows.push([sh]);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.06, 0.024), toon(i % 2 ? '#c8402c' : '#f1ead8'));
      fl.position.set(sh.position.x, 0.46, sh.position.z); quiver.add(fl); this.quiverArrows[i].push(fl);
    }
    quiver.position.set(-0.17, 1.22, 0.05); quiver.rotation.set(0.35, 0, -0.25); g.add(quiver);

    // ── head: the wrap covers everything except a window for the eyes at the front
    const head = new THREE.Group(); g.add(head); this.head = head;
    head.position.set(0, 1.63, -0.02);
    const face = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.1, 28, 20), M.skin));
    face.scale.set(0.9, 1.1, 0.98); head.add(face);
    // in three.js spheres the front (−z) is at phi = 3π/2; the eye window spans ±55° around it
    const WIN = THREE.MathUtils.degToRad(55), FRONT = Math.PI * 1.5;
    const sph = (r, phiS, phiL, thS, thL, m) => outlined(new THREE.Mesh(new THREE.SphereGeometry(r, 30, 16, phiS, phiL, thS, thL), m));
    const cap = sph(0.112, 0, Math.PI * 2, 0, 1.12, M.wrap); cap.scale.set(0.94, 1.1, 1.02); head.add(cap); this.turban = [cap];
    const backBand = sph(0.111, FRONT + WIN, Math.PI * 2 - 2 * WIN, 1.08, 0.7, M.wrap); backBand.scale.set(0.94, 1.1, 1.02); head.add(backBand); this.turban.push(backBand);
    const lit = sph(0.11, 0, Math.PI * 2, 1.74, Math.PI - 1.74, M.litham); lit.scale.set(0.95, 1.12, 1.04); head.add(lit); this.lit = lit;
    // full white beard hanging below the chin, with a moustache
    const beard = new THREE.Group(); head.add(beard); this.beard = beard; beard.visible = false;
    const beardM = toon('#eeebe2');
    const bb = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6), beardM));
    bb.position.set(0, -0.06, -0.05); bb.scale.set(1.05, 1.6, 1.0); beard.add(bb);
    const tip = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 14), beardM));
    tip.rotation.x = Math.PI; tip.position.set(0, -0.19, -0.075); beard.add(tip);
    const stache = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.05, 4, 8), beardM));
    stache.rotation.z = Math.PI / 2; stache.position.set(0, -0.04, -0.098); beard.add(stache);
    // ── per-look headwear, all hidden until setLook picks one
    const latheOpen = (pts, m, open) => outlined(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32, Math.PI + open, Math.PI * 2 - 2 * open), m));
    const sphM = (r, thS, thL, m) => outlined(new THREE.Mesh(new THREE.SphereGeometry(r, 30, 16, 0, Math.PI * 2, thS, thL), m));
    // hijab / khimar: covers hair, ears, neck and chin; face oval left open
    M.hijab = toon('#6b2e5a', { side: THREE.DoubleSide });
    const hijab = new THREE.Group(); head.add(hijab); this.hijab = hijab;
    const hTop = sphM(0.122, 0, 1.25, M.hijab); hTop.scale.set(0.96, 1.08, 1.04); hTop.position.y = 0.004; hijab.add(hTop);
    hijab.add(latheOpen([[0.118, 0.04], [0.12, -0.02], [0.112, -0.09], [0.1, -0.15], [0.11, -0.2]], M.hijab, 0.85));
    const chin = sphM(0.112, 2.05, Math.PI - 2.05, M.hijab); chin.scale.set(0.95, 1.2, 1.05); chin.position.y = -0.01; hijab.add(chin);
    // the khimar drapes over shoulders and chest (body-space, so it does not pitch with the head)
    // one smooth cloth surface: bell profile from the neck over the shoulders; short at the chest (+x), long down the back (−x)
    const NU = 64, NV = 24, dg = new THREE.PlaneGeometry(1, 1, NU, NV), pa = dg.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const u = pa.getX(i) + 0.5, v = 0.5 - pa.getY(i), phi = u * Math.PI * 2;
      const back = (1 - Math.sin(phi)) / 2, bs = back * back * (3 - 2 * back);
      const yEnd = 1.21 - 0.2 * bs + 0.012 * Math.sin(phi * 7) * v;
      const r = 0.075 + 0.165 * Math.sin(Math.min(1, v * 1.7) * Math.PI / 2) + 0.022 * v * v * bs;
      pa.setXYZ(i, r * Math.sin(phi) * 0.84, 1.585 + (yEnd - 1.585) * v, r * Math.cos(phi));
    }
    dg.computeVertexNormals();
    const drape = new THREE.Mesh(dg, M.hijab); drape.castShadow = true; g.add(drape); this.drape = drape;
    // ghutra + agal for the elder
    M.ghutra = toon('#f2efe6', { side: THREE.DoubleSide });
    const ghutra = new THREE.Group(); head.add(ghutra); this.ghutra = ghutra;
    const gTop = sphM(0.122, 0, 1.3, M.ghutra); gTop.scale.set(0.96, 1.1, 1.04); ghutra.add(gTop);
    ghutra.add(latheOpen([[0.12, 0.03], [0.13, -0.05], [0.15, -0.16], [0.18, -0.3], [0.19, -0.34]], M.ghutra, 1.15));
    for (const y of [0.068, 0.085]) {
      const agal = outlined(new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.011, 8, 32), toon('#16120e')));
      agal.rotation.x = Math.PI / 2 - 0.12; agal.position.y = y; agal.scale.set(0.92, 1.04, 1); ghutra.add(agal);
    }
    // kufi cap for the boy
    M.kufi = toon('#f3efe4');
    const kufi = sphM(0.116, 0, 1.05, M.kufi); kufi.scale.set(0.95, 1.05, 1.03); kufi.position.y = 0.01; head.add(kufi); this.kufi = kufi;
    const kband = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.107, 0.107, 0.025, 30, 1, true), toon('#b08a3e', { side: THREE.DoubleSide })));
    kband.position.y = 0.055; kband.scale.set(0.95, 1, 1.03); kufi.add(kband);
    // short hair fringe at the back for the boy
    const nape = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.104, 20, 10, Math.PI / 2 - 1.1, 2.2, 1.1, 0.75), M.hair)); nape.rotation.y = 0; nape.scale.set(0.93, 1.1, 1.02); head.add(nape); this.nape = nape;
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.004), toon('#7a3b2c')); mouth.position.set(0, -0.052, -0.093); head.add(mouth); this.mouth = mouth;
    this.locks = [];
    const band = outlined(new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.017, 8, 32), M.wrap));
    band.rotation.x = Math.PI / 2 - 0.1; band.position.y = 0.064; band.scale.set(0.93, 1.03, 1); head.add(band); this.turban.push(band);
    const nose = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), M.litham));
    nose.position.set(0, -0.014, -0.1); nose.scale.set(0.7, 0.95, 0.55); head.add(nose); this.nose = nose;
    const neck = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.15, 16), M.litham));
    neck.position.y = -0.14; head.add(neck); this.neck = neck;
    // loose ends of the wrap hang behind and sway
    this.tails = [];
    for (const [x, len] of [[-0.03, 0.36], [0.0, 0.3]]) {
      const pivot = new THREE.Group(); pivot.position.set(x, 0.02, 0.1);
      const cloth = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.06, len, 0.01), M.wrap));
      cloth.position.y = -len / 2; pivot.add(cloth); pivot.rotation.x = 0.35;
      head.add(pivot); this.tails.push(pivot); this.turban.push(pivot);
    }
    // large expressive eyes with kohl, highlights and brows; hair at the temples
    for (const s of [-1, 1]) {
      const kohl = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), toon('#140e09'));
      kohl.scale.set(0.027, 0.016, 0.008); kohl.position.set(0.035 * s, 0.016, -0.0865); head.add(kohl);
      const white = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: COLORS.eyeWhite }));
      white.scale.set(0.023, 0.0135, 0.008); white.position.set(0.035 * s, 0.016, -0.089); head.add(white);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0098, 14, 10), new THREE.MeshBasicMaterial({ color: COLORS.iris }));
      iris.scale.z = 0.5; iris.position.set(0.034 * s, 0.0155, -0.0962); head.add(iris);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 10, 8), new THREE.MeshBasicMaterial({ color: '#0d0805' }));
      pupil.scale.z = 0.5; pupil.position.set(0.034 * s, 0.0155, -0.1); head.add(pupil);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      glint.position.set(0.034 * s + 0.0035, 0.0195, -0.102); head.add(glint);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0065, 0.008), toon(COLORS.hair));
      brow.position.set(0.035 * s, 0.037, -0.093); brow.rotation.z = -0.16 * s; head.add(brow);
      const lock = outlined(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.072 * s, 0.06, -0.06), new THREE.Vector3(0.088 * s, 0.01, -0.06), new THREE.Vector3(0.09 * s, -0.05, -0.045)]), 10, 0.011, 7), toon(COLORS.hair)));
      head.add(lock); this.locks.push(lock);
    }
    const braid = outlined(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0.1), new THREE.Vector3(0, -0.1, 0.13), new THREE.Vector3(-0.01, -0.22, 0.14), new THREE.Vector3(-0.02, -0.36, 0.12)]), 18, 0.022, 8), M.hair));
    head.add(braid); this.braid = braid;

    // ── arms: wide cloth sleeves, leather bracer on the bow forearm
    this.L = { up: limb(g, 0.058, 0.046, M.sleeve), fore: limb(g, 0.04, 0.03, M.leather) };
    this.R = { up: limb(g, 0.058, 0.046, M.sleeve), fore: limb(g, 0.042, 0.032, M.sleeve) };
    this.lHand = makeHand(M.glove, 1.0); g.add(this.lHand);
    this.rHand = makeHand(M.glove, 0.75); g.add(this.rHand);
    for (const s of [-1, 1]) {
      const sh = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 10), M.vest)); sh.position.set(0, 1.43, 0.17 * s); g.add(sh); (this.pads ||= []).push(sh);
    }

    // ── bow, string, nocked arrow
    this.bow = outlined(new THREE.Mesh(new THREE.BufferGeometry(), toon('#6b3d1c')));
    g.add(this.bow);
    this.string = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#f4ecd8' }));
    g.add(this.string);
    this.arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 1), toon('#c99b5a'));
    g.add(this.arrow);
    this.bowKey = '';
  }

  /** man | woman | elder | oldwoman | boy | girl — colours, height, veil, beard and hair. */
  setLook(type = 'man', lefty = false) {
    const key = type + lefty;
    if (key === this.lookKey) return;
    this.lookKey = key;
    const L = {
      man: { h: 1, wrap: '#28324e', lit: '#1f2740', robe: '#dccaa4', vest: '#5a4632', head: 'turban', veil: true, hair: true, braid: true, armour: true },
      woman: { h: 0.95, robe: '#2c2433', vest: '#2c2433', head: 'hijab', hij: '#5b3a6e', abaya: true },
      elder: { h: 0.96, robe: '#e8e0cc', vest: '#7a6a52', head: 'ghutra', beard: true, stoop: 1, slim: true, armour: 'vest' },
      oldwoman: { h: 0.9, robe: '#22201f', vest: '#22201f', head: 'hijab', hij: '#3b3532', abaya: true, stoop: 1.3 },
      boy: { h: 0.76, robe: '#f1ead8', vest: '#2f7a5a', head: 'kufi', child: true, armour: 'vest' },
      girl: { h: 0.74, robe: '#e7a8b4', vest: '#e7a8b4', head: 'hijab', hij: '#e8a33a', abaya: true, child: true },
    }[type] || {};
    const M = this.M;
    if (L.wrap) M.wrap.color.set(L.wrap);
    M.litham.color.set(L.lit || (L.head === 'ghutra' ? '#f2efe6' : COLORS.skin));
    M.robe.color.set(L.robe); M.sleeve.color.set(L.robe).multiplyScalar(0.94); M.vest.color.set(L.vest);
    if (L.hij) M.hijab.color.set(L.hij);
    M.hair.color.set(COLORS.hair);
    this.turban.forEach((m) => (m.visible = L.head === 'turban'));
    this.hijab.visible = this.drape.visible = L.head === 'hijab';
    this.ghutra.visible = L.head === 'ghutra'; this.kufi.visible = L.head === 'kufi'; this.nape.visible = L.head === 'kufi';
    this.lit.visible = !!L.veil; this.nose.visible = !!L.veil; this.mouth.visible = !L.veil && !L.beard;
    this.beard.visible = !!L.beard; this.braid.visible = !!L.braid;
    this.locks.forEach((l) => (l.visible = !!L.hair));
    this.vest.visible = !!L.armour; this.pads.forEach((p) => (p.visible = L.armour === true));
    this.belt.visible = this.sash.visible = !L.abaya;
    // abaya flares wider and longer; slim elders; children get a big head
    this.robe.scale.set(L.abaya ? 0.95 : L.slim ? 0.76 : 0.82, 1, L.abaya ? 1.12 : L.slim ? 0.95 : 1.02);
    const hs = L.child ? 1.3 : 1;
    this.arm = L.child ? 0.86 : 1; this.shW = L.child ? 0.145 : 0.17;
    this.head.scale.setScalar(hs); this.neck.scale.set(1 / hs, 1, 1 / hs);
    const st = L.stoop || 0;
    this.head.position.set(0.05 * st, 1.63 - 0.03 * st + (hs - 1) * 0.09, -0.02);
    this.headTilt = 0.22 * st;
    this.group.scale.set(L.h * (lefty ? -1 : 1), L.h * (L.child ? 0.97 : 1), L.h * (L.child ? 0.92 : 1));
  }

  /** Arrows left in the quiver (0–6 shown). */
  setQuiver(n) { this.quiverArrows.forEach((a, i) => a.forEach((m) => (m.visible = i < n))); }

  /** Riding: the robe splits over the saddle and the legs hang on both sides of the horse. */
  setSeated(on) {
    if (!!on === !!this._seated) return;
    this._seated = !!on;
    if (on && !this.legs) {
      this.legs = new THREE.Group();
      const limb = (a, b, r, m) => {
        const len = a.distanceTo(b), c = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m));
        c.position.copy(a).add(b).multiplyScalar(0.5);
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        this.legs.add(c);
      };
      for (const z of [-1, 1]) {
        const hip = new THREE.Vector3(0.02, 0.98, 0.09 * z), knee = new THREE.Vector3(0.2, 0.74, 0.3 * z), ankle = new THREE.Vector3(0.12, 0.38, 0.3 * z);
        limb(hip, knee, 0.085, this.M.robe); limb(knee, ankle, 0.065, this.M.robe);
        const boot = outlined(new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.13, 4, 10), this.M.boot));
        boot.rotation.z = Math.PI / 2; boot.position.set(0.17, 0.33, 0.3 * z); this.legs.add(boot);
      }
      // the skirt of the robe draped over the saddle
      const skirt = lathe([[0.15, 1.02], [0.2, 0.92], [0.27, 0.8], [0.3, 0.74]], this.M.robe);
      skirt.scale.set(0.9, 1, 1.25); this.legs.add(skirt);
      this.group.add(this.legs);
    }
    if (this.legs) this.legs.visible = !!on;
    this.robe.visible = !on; this.boots.forEach((b) => (b.visible = !on));
  }

  _bowPoints(grip, dir, up, length, reflex, bend) {
    const back = dir.clone().negate();
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const u = -1 + i / 10, a = Math.abs(u);
      const off = (0.14 + bend) * u * u - reflex * Math.max(0, a - 0.72) * 4 * (1 - bend * 2);
      pts.push(grip.clone().addScaledVector(up, u * length / 2).addScaledVector(back, off));
    }
    return pts;
  }

  /** Pose for this frame. pitch in radians, draw 0..1, t in seconds (cloth sway), wind in m/s. */
  update(pitch, draw, bowShape, drawing, t = 0, wind = 0) {
    const dir = new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch));
    this.head.rotation.set(pitch * 0.7, 0, -(this.headTilt || 0));
    this.tails.forEach((p, i) => { p.rotation.x = 0.35 + 0.12 * Math.sin(t * 2.3 + i) + Math.min(0.6, wind * 0.05); p.rotation.z = 0.12 * Math.sin(t * 1.7 + i * 2); });
    const k = this.arm || 1, w = this.shW || 0.17;
    const LS = new THREE.Vector3(0, 1.43, -w), RS = new THREE.Vector3(0, 1.43, w);
    const up = new THREE.Vector3(0, Math.cos(pitch), Math.sin(pitch)).applyAxisAngle(dir, -0.08);

    // bow arm along the aim, elbow rolled slightly out and down
    const anchor0 = new THREE.Vector3(0.05, -0.075, -0.05).multiply(this.head.scale).applyEuler(this.head.rotation).add(this.head.position);
    // the bow hand sits on the line from the anchor along the aim, so the arrow is level with the eye line, not dipping
    let wristL = anchor0.clone().addScaledVector(dir, 0.5 * k);
    if (wristL.distanceTo(LS) > 0.535 * k) wristL = LS.clone().add(wristL.sub(LS).setLength(0.535 * k));
    const L = solveIK(LS, wristL, 0.29 * k, 0.25 * k, new THREE.Vector3(0.4, -1, 0));
    this.L.up(LS, L.elbow); this.L.fore(L.elbow, L.hand);
    aimHand(this.lHand, L.hand, up.clone().multiplyScalar(-0.2).add(dir), new THREE.Vector3(1, 0, 0));
    const grip = L.hand.clone().addScaledVector(dir, 0.07);

    // drawing hand: from the string to the anchor under the right cheek
    const d = drawing ? draw : 0;
    const anchor = new THREE.Vector3(0.05, -0.075, -0.05).multiply(this.head.scale).applyEuler(this.head.rotation).add(this.head.position);
    const atString = grip.clone().addScaledVector(dir, -0.17);
    const rest = new THREE.Vector3(0.05, 1.43 - 0.47 * k, w + 0.07);
    const wristR = drawing ? atString.clone().lerp(anchor, d).addScaledVector(dir, -0.05) : rest;
    const R = solveIK(RS, wristR, 0.29 * k, 0.25 * k, drawing ? new THREE.Vector3(-0.8, 0.4, 0.5) : new THREE.Vector3(-0.3, 0, 1));
    if (drawing) {
      // at full draw the forearm lies along the arrow and the elbow sits behind, at arrow height, a little away from the body
      const behind = R.hand.clone().addScaledVector(dir, -0.25).add(new THREE.Vector3(-0.07, 0.02, 0));
      R.elbow.lerp(behind, Math.min(1, 0.35 + d));
    }
    this.R.up(RS, R.elbow); this.R.fore(R.elbow, R.hand);
    const foreR = R.hand.clone().sub(R.elbow).normalize();
    aimHand(this.rHand, R.hand, drawing ? dir.clone().negate().lerp(foreR, 0.5) : foreR, drawing ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, -1));
    const nock = R.hand.clone().addScaledVector(dir, 0.045);

    const key = `${bowShape.length}|${bowShape.reflex}|${bowShape.limb}|${pitch.toFixed(2)}|${d.toFixed(2)}|${drawing}`;
    if (key !== this.bowKey) {
      this.bowKey = key;
      const pts = this._bowPoints(grip, dir, up, bowShape.length, bowShape.reflex, d * 0.1);
      this.bow.geometry.dispose();
      this.bow.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.013, 6);
      this.bow.children[0].geometry = this.bow.geometry; // keep the outline in step
      this.bow.material.color.set(bowShape.limb || '#6b3d1c');
      const top = pts[20], bot = pts[0];
      const s = drawing && d > 0.02 ? nock : top.clone().lerp(bot, 0.5).addScaledVector(dir, -0.012);
      this.string.geometry.dispose();
      this.string.geometry = new THREE.BufferGeometry().setFromPoints([top, s, bot]);
      this.arrow.visible = drawing && d > 0.02;
      if (this.arrow.visible) {
        const tip = grip.clone().addScaledVector(dir, 0.1), v = tip.clone().sub(s);
        this.arrow.position.copy(s).addScaledVector(v, 0.5);
        this.arrow.quaternion.setFromUnitVectors(Y, v.clone().normalize());
        this.arrow.scale.set(1, v.length(), 1);
      }
    }
  }
}
