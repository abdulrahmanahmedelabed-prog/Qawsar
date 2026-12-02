// قوسر — ميدان الرماية (نموذج أولي للويب + WebXR)
import * as THREE from 'three';
import { ARButton } from './vendor/ARButton.js';
import * as P from './physics.js';
import { ANIMALS, animate } from './animals.js';
import { Sfx } from './audio.js';
import { LESSONS, starsFor } from './lessons.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const store = {
  get(k, d) { try { const v = localStorage.getItem('qawsar.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('qawsar.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

// ───────────────────────────── settings ─────────────────────────────
const DEFAULTS = {
  bow: 'arabic', arrow: 'cane', drawWeight: 60,
  target: 'face', distance: 30, motion: 'static', targetSpeed: 3,
  windSpeed: 2, windFrom: 90, gust: true, temperature: 25, humidity: 40, altitude: 0,
  assist: 'mid', sway: true, slow: false, strength: 45,
};
const S = { ...DEFAULTS, ...store.get('settings', {}) };
if (!P.BOWS[S.bow]) S.bow = DEFAULTS.bow;
if (!P.ARROWS[S.arrow]) S.arrow = P.BOWS[S.bow].arrow;
const save = () => store.set('settings', S);
const sfx = new Sfx();
sfx.setMuted(store.get('muted', false));

const bow = () => ({ ...P.BOWS[S.bow], drawWeight: S.drawWeight });
const arrow = () => P.ARROWS[S.arrow];
const env = () => ({ temperature: S.temperature, humidity: S.humidity, altitude: S.altitude });

// ───────────────────────────── renderer / scene ─────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color('#a9c9dc');
scene.background = SKY;
scene.fog = new THREE.Fog('#d9d3c2', 90, 420);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.03, 1200);
scene.add(camera);

scene.add(new THREE.HemisphereLight('#fff6e0', '#7a6440', 1.4));
const sun = new THREE.DirectionalLight('#ffffff', 1.6);
sun.position.set(-40, 80, 30);
scene.add(sun);

const world = new THREE.Group(); // hidden in AR
scene.add(world);

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

// ground with a little colour noise
{
  const g = new THREE.PlaneGeometry(900, 900, 90, 90);
  g.rotateX(-Math.PI / 2);
  const cols = [];
  const c = new THREE.Color();
  for (let i = 0; i < g.attributes.position.count; i++) {
    c.set('#c8a86e').offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
    cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  world.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })));
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(8, 170), mat('#b89a62'));
  lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.01, -85);
  world.add(lane);
}

// sky dome (vertical gradient) and distant dunes
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#4f8fc6') }, mid: { value: new THREE.Color('#c9dde6') }, bot: { value: new THREE.Color('#e6d3aa') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.55)) : bot; gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n}',
  }));
  world.add(sky);
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(18, 32), new THREE.MeshBasicMaterial({ color: '#fff6dc', fog: false }));
  sunDisc.position.set(-260, 420, -380); sunDisc.lookAt(0, 0, 0); world.add(sunDisc);
  const duneMat = mat('#c49d63');
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, r = 330 + Math.random() * 120;
    const d = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), duneMat);
    d.scale.set(60 + Math.random() * 70, 10 + Math.random() * 16, 40 + Math.random() * 30);
    d.position.set(Math.sin(a) * r, -2, -Math.cos(a) * r); d.rotation.y = Math.random() * 3;
    world.add(d);
  }
}

function labelSprite(text, size = 0.9, color = '#3b2a12') {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const x = cv.getContext('2d');
  x.fillStyle = 'rgba(255,248,230,.85)'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = color; x.font = 'bold 72px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 128, 66);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false }));
  s.scale.set(size, size / 2, 1);
  return s;
}
// distance markers every 10 m
for (let d = 10; d <= 150; d += 10) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6), mat('#6b4a24'));
  post.position.set(-4.4, 0.3, -d); world.add(post);
  const l = labelSprite(String(d)); l.position.set(-4.4, 0.95, -d); world.add(l);
}
// shrubs and rocks for depth cues
{
  const shrub = new THREE.ConeGeometry(1, 2.2, 7);
  const rock = new THREE.DodecahedronGeometry(1);
  for (let i = 0; i < 160; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (9 + Math.random() * 120), z = -Math.random() * 380 + 20;
    const isRock = Math.random() < 0.4;
    const m = new THREE.Mesh(isRock ? rock : shrub, mat(isRock ? '#9c8a6c' : '#6f7d43'));
    const s = 0.4 + Math.random() * (isRock ? 0.8 : 1.4);
    m.scale.setScalar(s); m.position.set(x, isRock ? s * 0.4 : s * 1.1, z);
    world.add(m);
  }
}
// wind socks
const socks = [];
function makeSock(x, z) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4), mat('#ddd'));
  pole.position.y = 2; g.add(pole);
  const pivot = new THREE.Group(); pivot.position.y = 3.9; g.add(pivot);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.2, 12, 1, true), mat('#e8602c', { side: THREE.DoubleSide }));
  sock.rotation.x = Math.PI / 2; sock.position.z = 0.6; // cone tip points +z (downwind)
  pivot.add(sock);
  g.position.set(x, 0, z); world.add(g);
  socks.push(pivot);
}
makeSock(-5.5, -8); makeSock(5.5, -40);

// ───────────────────────────── wind (with gusts) ─────────────────────────────
let clock = 0;
function currentWind() {
  let speed = S.windSpeed, from = S.windFrom;
  if (S.gust && speed > 0) {
    speed *= 1 + 0.28 * Math.sin(clock * 0.53) + 0.12 * Math.sin(clock * 1.7 + 1.3);
    from += 12 * Math.sin(clock * 0.31 + 0.7);
  }
  return { speed: Math.max(0, speed), from };
}

// ───────────────────────────── targets ─────────────────────────────
const targetRoot = new THREE.Group();
scene.add(targetRoot);
const T = { kind: null, obj: null, dir: 1, state: 'alive', timer: 0, baseZ: -30, flee: 0, legs: [], wings: [], vital: null };

function buildFace(qirtas) {
  const g = new THREE.Group();
  const boss = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 0.35), mat('#c9b37a'));
  boss.position.z = -0.18; g.add(boss);
  const legGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.0);
  for (const sx of [-0.55, 0.55]) {
    const l = new THREE.Mesh(legGeo, mat('#5b3f1f')); l.position.set(sx, -0.55, -0.45); l.rotation.x = 0.25; g.add(l);
  }
  if (qirtas) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), mat('#e9dcc0')); disc.position.z = 0.002; g.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.42, 48), mat('#6b4a24')); ring.position.z = 0.003; g.add(ring);
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), mat('#2e2316')); c.position.z = 0.004; g.add(c);
  } else {
    // World Archery 122 cm face: 10 rings, 6.1 cm each
    const colors = ['#f5f3ee', '#f5f3ee', '#1c1c1c', '#1c1c1c', '#2f8fd6', '#2f8fd6', '#d8382f', '#d8382f', '#f3d23a', '#f3d23a'];
    for (let i = 0; i < 10; i++) {
      const r = 0.61 - i * 0.061;
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), mat(colors[i]));
      m.position.z = 0.001 + i * 0.0006; g.add(m);
    }
    const x = new THREE.Mesh(new THREE.CircleGeometry(0.0305, 32), mat('#e6c22e')); x.position.z = 0.008; g.add(x);
  }
  g.position.y = 1.3;
  return g;
}

const isFace = (k) => k === 'face' || k === 'qirtas';
let A = null; // current animal: { obj, legs, wings, vital, hit, name, energy, ... }

function resetTarget() {
  for (let i = stuck.length - 1; i >= 0; i--) if (stuck[i].parent !== scene) stuck.splice(i, 1);
  targetRoot.clear();
  T.kind = S.target;
  A = null;
  if (isFace(T.kind)) T.obj = buildFace(T.kind === 'qirtas');
  else { A = (ANIMALS[T.kind] || ANIMALS.deer)(); T.obj = A.obj; }
  T.vital = A?.vital || null;
  targetRoot.add(T.obj);
  T.obj.rotation.order = 'YXZ';
  T.state = 'alive'; T.timer = 0; T.flee = 0; T.fall = 0; T.dir = 1; T.zig = 1;
  T.flying = T.kind === 'bird' && S.motion !== 'static';
  placeTarget();
}

function placeTarget() {
  const o = T.obj;
  o.position.set(0, 0, -S.distance);
  o.rotation.set(0, 0, 0);
  if (isFace(T.kind)) o.position.y = 1.3;
  else if (T.kind === 'bird') {
    o.position.y = S.motion === 'static' ? 3 : 6 + Math.random() * 4;
    if (S.motion === 'static') { // perched on a post
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 3), mat('#6b4a24'));
      post.position.y = -1.5 - 0.07; o.add(post);
    }
  }
  if (S.motion === 'crossing') o.position.x = -crossSpan() * (0.4 + Math.random() * 0.6);
  T.baseZ = -S.distance;
  if (T.vital) T.vital.visible = S.assist === 'beginner';
  orientTarget();
}

const crossSpan = () => Math.min(30, 6 + S.distance * 0.4);

function orientTarget() {
  if (isFace(T.kind)) return;
  const o = T.obj;
  if (S.motion === 'approaching') o.rotation.y = -Math.PI / 2;
  else if (S.motion === 'receding') o.rotation.y = Math.PI / 2;
  else o.rotation.y = T.dir > 0 ? 0 : Math.PI;
}

function scare(time = 2.5) {
  T.state = 'fleeing'; T.timer = time;
  if (A?.flushes) { T.flying = true; sfx.flutter(); }
  if (T.kind === 'bird') sfx.flutter();
}

function updateTarget(dt) {
  const o = T.obj;
  if (!o) return;
  if (T.state === 'down') {
    T.timer -= dt;
    if (T.flying && o.position.y > 0.02) { T.flee += 9.8 * dt; o.position.y = Math.max(0.02, o.position.y - T.flee * dt); }
    else if (A) { T.fall = Math.min(Math.PI / 2, T.fall + dt * 3); o.rotation.x = T.fall; }
    if (T.timer <= 0) resetTarget();
    return;
  }
  let speed = S.motion === 'static' ? 0 : S.targetSpeed;
  if (A?.gait === 'walk' && !T.flying) speed = Math.min(speed, 2.5);
  if (T.state === 'fleeing') {
    T.timer -= dt;
    speed = T.flying ? 14 : T.kind === 'hare' ? 13 : 11;
    if (T.timer <= 0) { resetTarget(); return; }
  }
  const step = speed * dt;
  if (T.state === 'fleeing') {
    if (S.motion === 'crossing') o.position.x += T.dir * step;
    else { o.rotation.y = Math.PI / 2; o.position.z -= step; }
    if (T.flying) o.position.y = Math.min(14, o.position.y + step * (T.kind === 'bird' ? 0.3 : 0.45));
  } else if (S.motion === 'crossing') {
    o.position.x += T.dir * step;
    let flip = Math.abs(o.position.x) > crossSpan() && Math.sign(o.position.x) === T.dir;
    if (T.kind === 'hare') { T.zig -= dt; if (T.zig <= 0) { T.zig = 0.6 + Math.random() * 1.2; if (Math.random() < 0.45) flip = true; } }
    if (flip) { T.dir *= -1; orientTarget(); }
  } else if (S.motion === 'approaching') {
    o.position.z += step;
    if (-o.position.z < Math.max(5, S.distance * 0.2)) o.position.z = T.baseZ;
  } else if (S.motion === 'receding') {
    o.position.z -= step;
    if (-o.position.z > S.distance + 45) o.position.z = T.baseZ;
  }
  if (A) {
    animate(A, clock, speed, T.flying);
    if (!T.flying && T.kind !== 'bird') o.position.y = A.hop || 0;
  }
}

// ───────────────────────────── bow view-model & archer ─────────────────────────────
const BOW_SHAPE = { // length (m), reflex at tips, asym grip offset
  arabic: [1.25, 0.10, 0], rumi: [1.3, 0.10, 0], mongol: [1.55, 0.16, 0], turkish: [1.1, 0.12, 0],
  persian: [1.2, 0.11, 0], hungarian: [1.3, 0.12, 0], korean: [1.25, 0.14, 0], yumi: [2.2, 0.04, -0.4],
  manchu: [1.7, 0.18, 0], longbow: [1.85, 0, 0], recurve: [1.7, 0.09, 0], compound: [0.85, 0, 0], crossbow: [0.75, 0.03, 0],
};
const vm = new THREE.Group(); // attached to the camera in first-person
camera.add(vm);
const bowMat = new THREE.MeshLambertMaterial({ color: '#6a3f1b' });
// [limbs, tips/siyahs, grip] per bow
const BOW_STYLE = {
  arabic: ['#6b3d1c', '#3b2414', '#c8b28a'], rumi: ['#5e3820', '#2e1c10', '#bfa57a'], mongol: ['#7a5530', '#4a3018', '#3a2a1a'],
  turkish: ['#7a2418', '#2a1a10', '#d8c49a'], persian: ['#5c2a1a', '#24140c', '#c9a46a'], hungarian: ['#6a4020', '#e0d2b0', '#4a2c14'],
  korean: ['#1d1a18', '#5a3a1e', '#7a1f1f'], yumi: ['#c9a35c', '#b08a48', '#e8e0d0'], manchu: ['#4a2a1c', '#2c1a10', '#8a6a3a'],
  longbow: ['#c48a4a', '#e8dcc0', '#4a3020'], recurve: ['#22262b', '#2c3238', '#8a9097'], compound: ['#3a3f45', '#22262b', '#5a6068'],
  crossbow: ['#4a3a2a', '#2a2a2a', '#5a4a3a'],
};
const stringMat = new THREE.LineBasicMaterial({ color: '#f4ecd8' });
let bowMesh = null, stringLine = null, nockArrow = null, lastDrawBuilt = -1;

function bowCurve(draw) {
  const [L, reflex, asym] = BOW_SHAPE[S.bow] || BOW_SHAPE.arabic;
  const brace = 0.17, pts = [];
  for (let i = 0; i <= 24; i++) {
    const u = -1 + (2 * i) / 24;
    const a = Math.abs(u);
    let z = (brace + draw * 0.12) * u * u; // limbs bend toward the archer (+z)
    z -= reflex * Math.max(0, a - 0.72) * 4 * (1 - draw * 0.6); // recurved / siyah tips
    pts.push(new THREE.Vector3(0, u * L / 2, z));
  }
  const yOff = asym * L / 2; // yumi: grip sits low, so shift the bow up
  pts.forEach((p) => { p.y -= yOff; });
  return { pts, L, top: pts[24], bot: pts[0], brace };
}

function buildBowVM(draw) {
  if (Math.abs(draw - lastDrawBuilt) < 0.01 && bowMesh) return;
  lastDrawBuilt = draw;
  vm.clear();
  const { pts, top, bot, brace } = bowCurve(draw);
  const st = BOW_STYLE[S.bow] || BOW_STYLE.arabic;
  const rad = S.bow === 'longbow' || S.bow === 'yumi' ? 0.018 : S.bow === 'recurve' ? 0.016 : 0.014;
  bowMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, rad, 8), mat(st[0]));
  vm.add(bowMesh);
  for (const seg of [pts.slice(0, 6), pts.slice(19)]) { // siyahs / horn nocks
    vm.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seg), 10, rad * 1.12, 8), mat(st[1])));
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.7, rad * 1.7, S.bow === 'recurve' ? 0.3 : 0.13, 10), mat(st[2])); vm.add(grip);
  if (S.bow === 'compound') for (const p of [top, bot]) {
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 16), mat('#333')); cam.rotation.z = Math.PI / 2; cam.position.copy(p); vm.add(cam);
  }
  const b = P.BOWS[S.bow];
  const nockZ = brace * 1.25 + draw * (b.drawLength - b.braceHeight) * 0.0254 + 0.0;
  const g = new THREE.BufferGeometry().setFromPoints([top, new THREE.Vector3(0, 0.02, nockZ), bot]);
  stringLine = new THREE.Line(g, stringMat); vm.add(stringLine);
  // arrow on the string
  nockArrow = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.8), mat('#c99b5a'));
  shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.4; nockArrow.add(shaft);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.03, 0.12), mat('#d33c2a')); fl.position.z = -0.08; nockArrow.add(fl);
  nockArrow.position.set(0, 0.02, nockZ);
  nockArrow.visible = phase !== 'flying';
  vm.add(nockArrow);
  if (S.bow === 'crossbow') vm.rotation.z = Math.PI / 2; else vm.rotation.z = -0.06; // slight cant
}

function placeVM() {
  // bow held out at arm's length, scaled down so it fits the first-person view
  vm.position.set(-0.06, -0.075, -0.52);
  vm.scale.setScalar(camera.aspect < 1 ? 0.3 : 0.42); // narrower view in portrait
}

const archer = new THREE.Group();
{
  const cloth = mat('#e9dfc8'), skin = mat('#b9875e');
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.75, 4, 12), cloth); body.position.y = 1.0; archer.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin); head.position.y = 1.62; archer.add(head);
  const sh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mat('#7a2e22')); sh.scale.set(1, 0.55, 1); sh.position.y = 1.72; archer.add(sh);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.62), cloth); arm.rotation.x = Math.PI / 2; arm.position.set(-0.06, 1.42, -0.33); archer.add(arm);
  const tpBow = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.014, 6, 30, Math.PI * 0.9), bowMat);
  tpBow.rotation.set(0, Math.PI / 2, Math.PI / 2 + Math.PI * 0.05); tpBow.position.set(-0.06, 1.42, -0.1); archer.add(tpBow);
}
scene.add(archer);

// ───────────────────────────── arrows in flight / stuck ─────────────────────────────
function makeArrowMesh() {
  const g = new THREE.Group(); // points along +z (use lookAt)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.78), mat('#d9b27a'));
  shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.39; g.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.05, 6), mat('#555'));
  head.rotation.x = Math.PI / 2; head.position.z = 0.02; g.add(head);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.028, 0.11), mat(i ? '#f1ead8' : '#d33c2a'));
    f.position.z = -0.72; f.rotation.z = (i * 2 * Math.PI) / 3; f.translateY(0.016); g.add(f);
  }
  return g;
}
const flyingArrow = makeArrowMesh();
flyingArrow.visible = false;
scene.add(flyingArrow);
const stuck = []; // arrows stuck in the world / target

const trailMat = new THREE.LineBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.9 });
const ghostMat = new THREE.LineDashedMaterial({ color: '#7fe3ff', dashSize: 0.6, gapSize: 0.35, transparent: true, opacity: 0.85 });
const trails = [];
const ghost = new THREE.Line(new THREE.BufferGeometry(), ghostMat);
ghost.frustumCulled = false;
scene.add(ghost);

// ───────────────────────────── shot state ─────────────────────────────
let phase = 'idle'; // idle | drawing | flying | replay
let draw = 0, hold = 0, yaw = 0, pitch = 3;
let swayYaw = 0, swayPitch = 0;
let flight = null; // { s, params, path, origin, dir, launch, t, startWind }
let lastFlight = null, landedHold = 0;
let view = store.get('view', 'fp'); // fp | tp | arrow
let arMode = false;
const history = store.get('history', []);
let totalScore = store.get('score', 0);

const EYE = new THREE.Vector3(0, 1.62, 0);
const SHOT_ORIGIN = { x: 0, y: 1.5, z: -0.3 };

function maxDrawFor(b) {
  if (S.bow === 'crossbow') return 1;
  const ratio = (S.strength * 1.7) / b.drawWeight;
  return Math.min(1, Math.sqrt(ratio)); // overbowed archers can't reach full draw
}

function startDraw() {
  sfx.unlock();
  if (phase === 'flying' || phase === 'replay') return;
  if (lesson && lesson.shots >= lesson.L.arrows) return;
  phase = 'drawing'; draw = 0; hold = 0;
  $('readout').hidden = true;
}

function releaseShot(originOverride, dirOverride) {
  if (phase !== 'drawing') return;
  if (draw < 0.15) { phase = 'idle'; draw = 0; updateDrawUI(); return; } // let-down
  const b = bow(), a = arrow();
  const L = P.launch(b, a, draw, env());
  const w = currentWind();
  const params = P.flightParams(a, { ...env(), wind: P.windVector(w.speed, w.from) });
  const dir = dirOverride || P.aimVector(yaw + swayYaw, pitch + swayPitch);
  const origin = originOverride || SHOT_ORIGIN;
  flight = {
    s: P.initialState(origin, dir, L.speed), params, path: [{ ...origin }], origin, dir, launch: L,
    draw, hold, wind: w, aimYaw: yaw + swayYaw, aimPitch: pitch + swayPitch, apex: origin.y,
  };
  phase = 'flying';
  sfx.twang(b.drawWeight, S.bow === 'crossbow');
  sfx.whoosh(Math.hypot(T.obj?.position.x || 0, T.obj?.position.z || S.distance) / L.speed);
  flyingArrow.visible = true;
  if (nockArrow) nockArrow.visible = false;
  draw = 0; lastDrawBuilt = -1;
  ghost.visible = false;
  updateDrawUI();
}

// segment / sphere helpers
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
function segSphere(p0, p1, c, r) {
  _v.subVectors(p1, p0);
  const len2 = _v.lengthSq() || 1e-9;
  const t = Math.max(0, Math.min(1, _a.subVectors(c, p0).dot(_v) / len2));
  _b.copy(p0).addScaledVector(_v, t);
  return _b.distanceTo(c) <= r ? { t, point: _b.clone() } : null;
}

function testHit(p0w, p1w) {
  // ground
  if (p1w.y <= 0) {
    const t = p0w.y / (p0w.y - p1w.y);
    return { kind: 'ground', point: p0w.clone().lerp(p1w, t) };
  }
  const o = T.obj;
  if (!o || T.state === 'down') return null;
  if (T.kind === 'face' || T.kind === 'qirtas') {
    const tz = o.position.z;
    if (p0w.z > tz && p1w.z <= tz) {
      const t = (p0w.z - tz) / (p0w.z - p1w.z);
      const pt = p0w.clone().lerp(p1w, t);
      const dx = pt.x - o.position.x, dy = pt.y - o.position.y;
      if (Math.abs(dx) <= 0.675 && Math.abs(dy) <= 0.675) {
        const r = Math.hypot(dx, dy);
        let score = 0;
        if (T.kind === 'face') score = r <= 0.61 ? Math.min(10, 10 - Math.floor(r / 0.061)) : 0;
        else score = r <= 0.1 ? 10 : r <= 0.42 ? 5 : 0;
        return { kind: 'target', point: pt, dx, dy, r, score };
      }
    }
    return null;
  }
  // animals: test in local space
  o.updateMatrixWorld(true);
  const l0 = o.worldToLocal(p0w.clone()), l1 = o.worldToLocal(p1w.clone());
  const H = A.hit;
  const here = (zone, pt) => ({ kind: 'animal', zone, point: o.localToWorld(pt.clone()) });
  if (H.vital) { const v = segSphere(l0, l1, H.vital.c, H.vital.r); if (v) return here('vital', v.point); }
  if (H.head) { const h = segSphere(l0, l1, H.head.c, H.head.r); if (h) return here('head', h.point); }
  // body ellipsoid: scale into a unit sphere
  const e0 = l0.clone().sub(H.body.c).divide(H.body.sc), e1 = l1.clone().sub(H.body.c).divide(H.body.sc);
  const body = segSphere(e0, e1, new THREE.Vector3(), 1);
  if (body) {
    const lp = l0.clone().lerp(l1, body.t);
    return here(H.rearX != null && lp.x < H.rearX ? 'rear' : 'body', lp);
  }
  return null;
}

const SUBSTEP = 1 / 240;
function updateFlight(dt) {
  const f = flight;
  let remaining = dt;
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  while (remaining > 1e-6) {
    const h = Math.min(SUBSTEP, remaining);
    remaining -= h;
    p0.set(f.s.x, f.s.y, f.s.z);
    P.step(f.s, h, f.params);
    f.s.t += h;
    p1.set(f.s.x, f.s.y, f.s.z);
    f.apex = Math.max(f.apex, f.s.y);
    f.path.push({ x: f.s.x, y: f.s.y, z: f.s.z });
    const hit = testHit(p0, p1);
    if (hit || f.s.t > 25 || -f.s.z > 600) { land(hit || { kind: 'lost', point: p1.clone() }); return; }
  }
  const v = new THREE.Vector3(f.s.vx, f.s.vy, f.s.vz);
  flyingArrow.position.set(f.s.x, f.s.y, f.s.z);
  flyingArrow.lookAt(flyingArrow.position.clone().add(v));
}

function land(hit) {
  const f = flight;
  phase = 'idle';
  flyingArrow.visible = false;
  // stick a copy of the arrow
  const a = makeArrowMesh();
  a.position.copy(hit.point);
  const v = new THREE.Vector3(f.s.vx, f.s.vy, f.s.vz).normalize();
  a.lookAt(hit.point.clone().add(v));
  a.position.addScaledVector(v, 0.12); // embed the point
  if (hit.kind === 'target' || hit.kind === 'animal') { T.obj.attach(a); stuck.push(a); }
  else { scene.add(a); stuck.push(a); }
  while (stuck.length > 14) { const old = stuck.shift(); old.removeFromParent(); }

  // trail
  const pts = f.path.filter((_, i) => i % 3 === 0).map((p) => new THREE.Vector3(p.x, p.y, p.z));
  pts.push(hit.point.clone());
  const tr = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), trailMat.clone());
  tr.frustumCulled = false;
  scene.add(tr); trails.push(tr);
  while (trails.length > 3) trails.shift().removeFromParent();
  trails.forEach((t, i) => { t.material.opacity = 0.25 + 0.65 * ((i + 1) / trails.length); });

  const impactSpeed = Math.hypot(f.s.vx, f.s.vy, f.s.vz);
  const impactEnergy = 0.5 * arrow().mass * impactSpeed * impactSpeed;
  const dist = Math.hypot(hit.point.x - f.origin.x, hit.point.z - f.origin.z);
  // wind drift: re-fly the same shot in still air to the same range
  const still = P.simulate(f.origin, f.dir, f.launch.speed, { ...f.params, wind: { x: 0, y: 0, z: 0 } }, { untilRange: -hit.point.z, sampleEvery: 1e9 });
  const drift = hit.point.x - still.end.x;
  // drop below the line of the arrow
  const along = -hit.point.z / Math.max(1e-3, -f.dir.z);
  const lineY = f.origin.y + f.dir.y * along;
  const drop = lineY - hit.point.y;

  const res = scoreShot(hit, impactEnergy, f);
  lastFlight = { path: f.path.slice(), point: hit.point.clone() };
  $('replayBtn').disabled = false;
  landedHold = view === 'arrow' ? 1.3 : 0;

  showReadout(res, [
    ['سرعة الإطلاق', `${f.launch.speed.toFixed(1)} م/ث (${(f.launch.speed * 3.281).toFixed(0)} fps)`],
    ['طاقة الإطلاق', `${f.launch.energy.toFixed(0)} جول`],
    ['طاقة الإصابة', `${impactEnergy.toFixed(0)} جول`],
    ['زمن الطيران', `${f.s.t.toFixed(2)} ث`],
    ['المسافة', `${dist.toFixed(1)} م`],
    ['أقصى ارتفاع', `${f.apex.toFixed(1)} م`],
    ['سقوط عن خط السهم', `${(drop * 100).toFixed(0)} سم`],
    ['انحراف الريح', `${(Math.abs(drift) * 100).toFixed(0)} سم ${drift > 0.005 ? 'لليمين' : drift < -0.005 ? 'لليسار' : ''}`],
    ['السحب / الإمساك', `${Math.round(f.draw * 100)}% / ${f.hold.toFixed(1)} ث`],
  ], coach(hit, f, drift));
}

function scoreShot(hit, energy, f) {
  let text = '', good = false, pts = 0, clean = false;
  if (hit.kind === 'target') {
    pts = hit.score;
    good = pts >= 7; clean = pts >= 9;
    text = pts === 0 ? 'أصبت المِخدّة خارج الحلقات' : T.kind === 'qirtas' && pts === 10 ? 'خَسَق! أصبت قلب القرطاس' : `${pts} نقاط${pts >= 9 ? ' — في الذهب!' : ''}`;
    history.push({ dx: hit.dx, dy: hit.dy, draw: f.draw, hold: f.hold, wx: f.params.wind.x, kind: T.kind, dist: S.distance });
    sfx.impact('target');
    if (pts >= 9) sfx.chime(pts === 10 ? 2 : 1);
  } else if (hit.kind === 'animal') {
    const name = A.name, enough = energy >= A.energy, small = T.kind !== 'deer';
    sfx.impact('animal');
    if ((hit.zone === 'vital' || T.kind === 'bird') && enough) {
      pts = 10; good = clean = true;
      text = T.kind === 'deer' ? 'إصابة قاتلة نظيفة في القلب والرئتين' : T.flying ? `أسقطت ${name} في الجو!` : `إصابة قاتلة نظيفة: سقط ${name}`;
      T.state = 'down'; T.timer = 3; T.flee = 0; sfx.chime(2);
    } else if (hit.zone === 'head' && small && enough) {
      pts = 6; good = clean = true; text = `إصابة في الرأس أسقطت ${name}`; T.state = 'down'; T.timer = 3; T.flee = 0;
    } else if (hit.zone === 'vital' || T.kind === 'bird') {
      pts = 4; text = `أصبت المقتل لكن طاقة السهم ضعيفة (${energy.toFixed(0)} من ${A.energy} جول). ${name} فرّ`; scare(3);
    } else if (hit.zone === 'head') {
      pts = 2; text = 'إصابة في الرأس: هدف صغير وخطِر، والأخلاقي التصويب على المقتل'; scare(3);
    } else {
      pts = 1; text = hit.zone === 'rear' ? `إصابة في المؤخرة: جرح غير قاتل، و${name} فرّ` : `إصابة غير قاتلة في الجسم، و${name} فرّ`; scare(3);
    }
    history.push({ kind: T.kind, zone: hit.zone });
  } else {
    text = 'خطأ';
    sfx.impact('ground');
    if (A && T.obj && hit.point.distanceTo(T.obj.position) < 6 && T.state === 'alive') { text = `خطأ قريب: فزِع ${A.name} وهرب`; scare(2.5); }
    history.push({ kind: T.kind, miss: true, missX: hit.point.x - (T.obj?.position.x || 0), missZ: hit.point.z - (T.obj?.position.z || 0) });
  }
  while (history.length > 40) history.shift();
  totalScore += pts;
  store.set('score', totalScore); store.set('history', history);
  $('scoreChip').textContent = totalScore;
  lessonRecord(pts, clean);
  return { text, good, pts };
}

function coach(hit, f, drift) {
  const tips = [];
  const moving = S.motion !== 'static';
  const tof = f.s.t;
  if (moving && (hit.kind === 'ground' || hit.kind === 'lost' || hit.zone === 'rear')) {
    const lead = S.targetSpeed * tof;
    if (S.motion === 'crossing') tips.push(`الهدف يتحرك بسرعة ${S.targetSpeed} م/ث وسهمك يطير ${tof.toFixed(2)} ث، فصوّب أمامه بنحو ${lead.toFixed(1)} م في اتجاه حركته.`);
    else if (S.motion === 'approaching') tips.push(`الهدف يقترب ${lead.toFixed(1)} م أثناء طيران السهم، فصوّب أخفض قليلاً مما تراه.`);
    else tips.push(`الهدف يبتعد ${lead.toFixed(1)} م أثناء طيران السهم، فصوّب أعلى قليلاً.`);
  }
  if (Math.abs(drift) > 0.08) {
    const side = drift < 0 ? 'اليسار' : 'اليمين', opp = drift < 0 ? 'اليمين' : 'اليسار';
    tips.push(`الريح دفعت سهمك ${(Math.abs(drift) * 100).toFixed(0)} سم نحو ${side}. صوّب إلى ${opp} بقدرها (راقب كمّ الريح).`);
  }
  if (f.hold > 4.5 && S.sway && S.bow !== 'crossbow') tips.push('أمسكت السحب طويلاً فزاد التعب والاهتزاز. أطلق خلال 2–4 ثوانٍ من اكتمال السحب.');
  if (f.draw < maxDrawFor(bow()) - 0.06) tips.push('لم تكمل السحب حتى نقطة الارتكاز، فخرج السهم أبطأ وسقط أكثر. اسحب حتى يمتلئ المؤشر.');
  if (maxDrawFor(bow()) < 0.98) tips.push(`هذا القوس (${S.drawWeight} رطل) أقوى من طاقتك المريحة (${S.strength} رطل)، فلا تستطيع السحب الكامل. اختر قوساً أخف للتعلّم.`);
  const face = history.filter((h) => h.dx !== undefined && h.kind === T.kind && h.dist === S.distance).slice(-6);
  if (face.length >= 4) {
    const mx = face.reduce((s, h) => s + h.dx, 0) / face.length;
    const my = face.reduce((s, h) => s + h.dy, 0) / face.length;
    const spread = Math.sqrt(face.reduce((s, h) => s + (h.dx - mx) ** 2 + (h.dy - my) ** 2, 0) / face.length);
    const dSpread = Math.sqrt(face.reduce((s, h) => s + (h.draw - face[0].draw) ** 2, 0) / face.length);
    if (spread < 0.15 && Math.hypot(mx, my) > 0.15) tips.push(`تجمّعك ممتاز (${(spread * 100).toFixed(0)} سم)، لكن مركزه منزاح ${my > 0.1 ? 'للأعلى' : my < -0.1 ? 'للأسفل' : ''}${Math.abs(mx) > 0.1 ? (mx > 0 ? ' لليمين' : ' لليسار') : ''}. المشكلة في نقطة التصويب لا في ثباتك.`);
    else if (dSpread > 0.05) tips.push('طول سحبك يتغيّر بين رمية وأخرى، وهذا أكبر سبب لتشتت السهام صعوداً ونزولاً. ثبّت نقطة الارتكاز.');
    else if (my < -0.2) tips.push('سهامك تقع تحت المركز باستمرار: ارفع زاوية القوس قليلاً.');
    else if (my > 0.2) tips.push('سهامك تقع فوق المركز باستمرار: اخفض زاوية القوس قليلاً.');
  }
  return tips.slice(0, 2).join(' ');
}

function showReadout(res, rows, tip) {
  const r = $('resultText');
  r.textContent = res.text;
  r.className = 'result ' + (res.good ? 'good' : res.pts === 0 ? 'bad' : '');
  $('shotStats').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('coachText').textContent = tip;
  $('readout').hidden = false;
}

// ───────────────────────────── replay ─────────────────────────────
let replay = null;
$('replayBtn').addEventListener('click', () => {
  if (!lastFlight || phase !== 'idle') return;
  replay = { i: 0, t: 0 };
  phase = 'replay';
  flyingArrow.visible = true;
});
function updateReplay(dt) {
  replay.t += dt * 0.2 * 240; // 0.2× speed in substeps
  const i = Math.min(lastFlight.path.length - 1, Math.floor(replay.t));
  const p = lastFlight.path[i], n = lastFlight.path[Math.min(lastFlight.path.length - 1, i + 1)];
  flyingArrow.position.set(p.x, p.y, p.z);
  if (n !== p) flyingArrow.lookAt(n.x, n.y, n.z);
  if (i >= lastFlight.path.length - 1) { replay.end = (replay.end || 0) + dt; if (replay.end > 1) { phase = 'idle'; flyingArrow.visible = false; replay = null; } }
}

// ───────────────────────────── ghost trajectory ─────────────────────────────
function updateGhost() {
  const show = S.assist === 'beginner' && phase === 'drawing' && draw > 0.1;
  ghost.visible = show;
  if (!show) return;
  const L = P.launch(bow(), arrow(), draw, env());
  const w = currentWind();
  const params = P.flightParams(arrow(), { ...env(), wind: P.windVector(w.speed, w.from) });
  const { origin, dir } = aimNow();
  const r = P.simulate(origin, dir, L.speed, params, { dt: 1 / 120, sampleEvery: 3, maxTime: 12 });
  ghost.geometry.dispose();
  ghost.geometry = new THREE.BufferGeometry().setFromPoints(r.points.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
  ghost.computeLineDistances();
}

function aimNow() {
  if (arMode) {
    const xrCam = renderer.xr.getCamera();
    const pos = new THREE.Vector3(), q = new THREE.Quaternion();
    xrCam.getWorldPosition(pos); xrCam.getWorldQuaternion(q);
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    return { origin: { x: pos.x, y: pos.y - 0.05, z: pos.z }, dir: { x: d.x, y: d.y, z: d.z } };
  }
  return { origin: SHOT_ORIGIN, dir: P.aimVector(yaw + swayYaw, pitch + swayPitch) };
}

// ───────────────────────────── input ─────────────────────────────
const el = renderer.domElement;
let pointerId = null, lastX = 0, lastY = 0;
el.addEventListener('pointerdown', (e) => {
  if (arMode) return;
  pointerId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
  el.setPointerCapture(e.pointerId);
  startDraw();
});
el.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointerId) return;
  const k = 0.07 * (camera.fov / 60);
  yaw += (e.clientX - lastX) * k;
  pitch -= (e.clientY - lastY) * k;
  pitch = Math.max(-25, Math.min(60, pitch));
  yaw = Math.max(-80, Math.min(80, yaw));
  lastX = e.clientX; lastY = e.clientY;
});
const endPointer = (e) => { if (e.pointerId !== pointerId) return; pointerId = null; releaseShot(); };
el.addEventListener('pointerup', endPointer);
el.addEventListener('pointercancel', endPointer);

const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('select,input')) return;
  sfx.unlock();
  if (e.code === 'Space' && !e.repeat) { e.preventDefault(); startDraw(); }
  keys.add(e.code);
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space') releaseShot();
});

// ───────────────────────────── UI ─────────────────────────────
const VIEW_NAMES = { fp: 'منظور: أول', tp: 'منظور: ثالث', arrow: 'منظور: السهم' };
$('viewBtn').textContent = VIEW_NAMES[view];
$('viewBtn').addEventListener('click', () => {
  view = view === 'fp' ? 'tp' : view === 'tp' ? 'arrow' : 'fp';
  $('viewBtn').textContent = VIEW_NAMES[view];
  store.set('view', view);
});
$('settingsBtn').addEventListener('click', () => { $('settings').hidden = false; });
$('closeSettings').addEventListener('click', () => { $('settings').hidden = true; });
$('resetStats').addEventListener('click', () => {
  history.length = 0; totalScore = 0; store.set('history', history); store.set('score', 0);
  $('scoreChip').textContent = '0';
});

for (const [id, b] of Object.entries(P.BOWS)) $('bowSel').add(new Option(`${b.name} — ${b.en}`, id));
for (const [id, a] of Object.entries(P.ARROWS)) $('arrowSel').add(new Option(`${a.name} (${Math.round(a.mass * 1000)} غ)`, id));

const syncers = [];
const syncControls = () => syncers.forEach((f) => f());
function bindRange(inId, outId, key, parse = Number) {
  const i = $(inId);
  syncers.push(() => { i.value = S[key]; $(outId).textContent = S[key]; });
  i.value = S[key];
  $(outId).textContent = S[key];
  i.addEventListener('input', () => { S[key] = parse(i.value); $(outId).textContent = S[key]; save(); onSettings(key); });
}
function bindSelect(id, key, parse = (v) => v) {
  const s = $(id);
  syncers.push(() => { s.value = String(S[key]); });
  s.value = String(S[key]);
  s.addEventListener('change', () => { S[key] = parse(s.value); save(); onSettings(key); });
}
function bindCheck(id, key) {
  const c = $(id); c.checked = S[key];
  syncers.push(() => { c.checked = S[key]; });
  c.addEventListener('change', () => { S[key] = c.checked; save(); onSettings(key); });
}

bindSelect('bowSel', 'bow');
bindSelect('arrowSel', 'arrow');
bindRange('dwIn', 'dwOut', 'drawWeight');
bindSelect('targetSel', 'target');
bindRange('distIn', 'distOut', 'distance');
bindSelect('motionSel', 'motion');
bindRange('tspIn', 'tspOut', 'targetSpeed');
bindRange('wsIn', 'wsOut', 'windSpeed');
bindSelect('wdSel', 'windFrom', Number);
bindCheck('gustIn', 'gust');
bindRange('tIn', 'tOut', 'temperature');
bindRange('rhIn', 'rhOut', 'humidity');
bindRange('altIn', 'altOut', 'altitude');
bindSelect('assistSel', 'assist');
bindCheck('swayIn', 'sway');
bindCheck('slowIn', 'slow');
bindRange('strIn', 'strOut', 'strength');

function onSettings(key) {
  if (key === 'bow') {
    const b = P.BOWS[S.bow];
    S.arrow = b.arrow; S.drawWeight = b.drawWeight;
    $('arrowSel').value = S.arrow; $('dwIn').value = S.drawWeight; $('dwOut').textContent = S.drawWeight;
    save(); lastDrawBuilt = -1;
  }
  if (['target', 'distance', 'motion'].includes(key)) resetTarget();
  if (key === 'assist' && T.vital) T.vital.visible = S.assist === 'beginner';
  refreshSpecs();
}

function refreshSpecs() {
  const b = bow(), a = arrow(), e = env();
  const L = P.launch(b, a, maxDrawFor(b), e);
  const prm = P.flightParams(a, e);
  const mr = P.maxRange(SHOT_ORIGIN, L.speed, prm);
  const p = P.solvePitch(SHOT_ORIGIN, L.speed, prm, S.distance, 1.3);
  $('bowNote').textContent = `${b.era} · ${b.note}`;
  $('bowSpec').innerHTML = `سرعة الإطلاق <b>${L.speed.toFixed(1)} م/ث</b> · الطاقة <b>${L.energy.toFixed(0)} جول</b><br>
    أقصى مدى تقريبي <b>${mr.range.toFixed(0)} م</b> بزاوية ${mr.pitch}° · زاوية الإصابة على ${S.distance} م: <b>${p == null ? 'خارج المدى' : p.toFixed(1) + '°'}</b><br>
    حالة القوس في هذا الطقس: <b>${Math.round(P.bowConditionFactor(b, e) * 100)}%</b>${maxDrawFor(b) < 0.98 ? ` · <span style="color:var(--red)">أثقل من طاقتك: سحب ${Math.round(maxDrawFor(b) * 100)}%</span>` : ''}`;
  const rho = P.airDensity(e.temperature, e.humidity, e.altitude);
  $('airSpec').innerHTML = `كثافة الهواء <b>${rho.toFixed(3)} كغ/م³</b> (المعيارية 1.225). الحرارة والارتفاع يغيّران الكثافة أكثر من الرطوبة. أما أثر الرطوبة الحقيقي فهو على الأقواس المركّبة المصنوعة من القرن والعصب والغراء.`;
}

function updateDrawUI() {
  const fill = $('drawFill');
  fill.style.width = `${Math.round(draw * 100)}%`;
  const md = maxDrawFor(bow());
  fill.className = draw >= md - 0.01 ? (hold > 4.5 && S.sway && S.bow !== 'crossbow' ? 'tired' : 'full') : '';
  $('drawLabel').textContent = phase === 'drawing'
    ? (draw >= md - 0.01 ? (hold > 4.5 && S.sway && S.bow !== 'crossbow' ? 'يدك تتعب! أطلق الآن' : `اكتمل السحب ${hold.toFixed(1)} ث، ارفع للإطلاق`) : `السحب ${Math.round(draw * 100)}%`)
    : arMode ? 'المس الشاشة مطوّلاً للسحب، وصوّب بتحريك الجوال، وارفع للإطلاق' : 'اضغط مطوّلاً للسحب، حرّك للتصويب، ارفع إصبعك للإطلاق';
}

function updateHUD() {
  const w = currentWind();
  $('windText').textContent = `${w.speed.toFixed(1)} م/ث`;
  sfx.wind(arMode ? 0 : w.speed);
  $('windArrow').parentNode.style.transform = `rotate(${w.from + 180 - yaw}deg)`;
  if (T.obj) {
    const d = Math.hypot(T.obj.position.x, T.obj.position.z);
    $('distChip').textContent = `${d.toFixed(0)} م`;
  }
  // wind socks: point downwind, droop less as speed rises
  const wv = P.windVector(w.speed, w.from);
  const heading = Math.atan2(wv.x, wv.z);
  const lift = Math.min(1, w.speed / 8);
  for (const s of socks) { s.rotation.set(0, 0, 0); s.rotation.y = heading; s.rotateX((1 - lift) * 1.2); }
}

// ───────────────────────────── sound toggle ─────────────────────────────
const soundLabel = () => { $('soundBtn').textContent = sfx.muted ? 'الصوت: مغلق' : 'الصوت: يعمل'; };
soundLabel();
$('soundBtn').addEventListener('click', () => { sfx.unlock(); sfx.setMuted(!sfx.muted); store.set('muted', sfx.muted); soundLabel(); });

// ───────────────────────────── lessons ─────────────────────────────
const progress = store.get('progress', {});
let lesson = null; // { L, shots, total, clean, saved }
const unlocked = (id) => id === 1 || (progress[id - 1] || 0) > 0;
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const goalText = (L) => L.goal.type === 'avg'
  ? `متوسط ${L.goal.pass} نقاط أو أكثر في ${L.arrows} أسهم`
  : `${L.goal.pass} إصابة نظيفة على الأقل من ${L.arrows} أسهم`;

function renderLessons() {
  const list = $('lessonList');
  list.textContent = '';
  for (const L of LESSONS) {
    const b = document.createElement('button');
    b.className = 'lesson';
    b.disabled = !unlocked(L.id);
    b.innerHTML = '<span class="num"></span><span class="t"></span><span class="stars"></span>';
    b.querySelector('.num').textContent = L.id;
    b.querySelector('.t').textContent = L.title;
    b.querySelector('.stars').textContent = b.disabled ? 'مقفل' : starText(progress[L.id] || 0);
    b.addEventListener('click', () => openLesson(L));
    list.appendChild(b);
  }
}

function showPanel(title, body, buttons) {
  $('panelTitle').textContent = title;
  $('panelBody').textContent = body;
  const row = $('panelBtns');
  row.textContent = '';
  for (const [label, fn, primary] of buttons) {
    const b = document.createElement('button');
    b.className = 'btn' + (primary ? ' primary' : '');
    b.textContent = label;
    b.addEventListener('click', () => { $('panel').hidden = true; fn && fn(); });
    row.appendChild(b);
  }
  $('panel').hidden = false;
}

function openLesson(L) {
  $('lessons').hidden = true;
  showPanel(`الدرس ${L.id}: ${L.title}`, `${L.tip}\n\nالهدف: ${goalText(L)}.`, [['ابدأ الدرس', () => startLesson(L), true], ['رجوع', () => { $('lessons').hidden = false; }]]);
}

function startLesson(L) {
  const saved = lesson ? lesson.saved : { ...S };
  lesson = { L, shots: 0, total: 0, clean: 0, saved };
  Object.assign(S, { motion: 'static', targetSpeed: 3, windFrom: 90, gust: false }, L.setup);
  syncControls(); resetTarget(); refreshSpecs();
  $('settings').hidden = true; $('readout').hidden = true;
  updateLessonBar();
}

function updateLessonBar() {
  const bar = $('lessonBar');
  bar.hidden = !lesson;
  if (!lesson) return;
  const { L, shots, total, clean } = lesson;
  $('lessonText').textContent = `الدرس ${L.id}: ${L.title} · السهم ${Math.min(shots + 1, L.arrows)}/${L.arrows} · ` +
    (L.goal.type === 'avg' ? `المتوسط ${shots ? (total / shots).toFixed(1) : '—'} (المطلوب ${L.goal.pass})` : `إصابات نظيفة ${clean}/${L.goal.pass}`);
}

function lessonRecord(pts, clean) {
  if (!lesson) return;
  lesson.shots++; lesson.total += pts; if (clean) lesson.clean++;
  updateLessonBar();
  if (lesson.shots >= lesson.L.arrows) setTimeout(finishLesson, 1800);
}

function finishLesson() {
  if (!lesson) return;
  const { L } = lesson;
  const stars = starsFor(L, lesson);
  if (stars > (progress[L.id] || 0)) { progress[L.id] = stars; store.set('progress', progress); }
  const next = LESSONS.find((x) => x.id === L.id + 1);
  const summary = L.goal.type === 'avg' ? `متوسطك ${(lesson.total / L.arrows).toFixed(1)} من 10.` : `إصاباتك النظيفة ${lesson.clean} من ${L.arrows}.`;
  sfx.chime(stars ? stars : 0);
  const btns = [['أعد الدرس', () => startLesson(L), !stars]];
  if (stars && next) btns.unshift([`الدرس التالي: ${next.title}`, () => startLesson(next), true]);
  btns.push(['إنهاء التدريب', exitLesson]);
  showPanel(stars ? `نجحت! ${starText(stars)}` : 'لم تنجح هذه المرة', `${summary}\n${stars ? 'أحسنت.' : `المطلوب: ${goalText(L)}. ${L.tip}`}`, btns);
}

function exitLesson() {
  if (!lesson) return;
  Object.assign(S, lesson.saved);
  lesson = null;
  save(); syncControls(); resetTarget(); refreshSpecs(); updateLessonBar();
}

$('lessonsBtn').addEventListener('click', () => { renderLessons(); $('lessons').hidden = false; });
$('closeLessons').addEventListener('click', () => { $('lessons').hidden = true; });
$('exitLesson').addEventListener('click', exitLesson);

// ───────────────────────────── AR (WebXR) ─────────────────────────────
if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-ar').then((ok) => {
    if (!ok) return;
    const btn = ARButton.createButton(renderer, { optionalFeatures: ['local-floor', 'dom-overlay'], domOverlay: { root: $('overlay') } });
    const tr = () => { if (btn.textContent === 'START AR') btn.textContent = 'واقع معزز AR'; else if (btn.textContent === 'STOP AR') btn.textContent = 'إيقاف AR'; };
    new MutationObserver(tr).observe(btn, { childList: true, characterData: true, subtree: true }); tr();
    $('arSlot').appendChild(btn);
  }).catch(() => {});
}
for (const id of ['overlay']) $(id).addEventListener('beforexrselect', (e) => { if (e.target.closest('button,select,input,aside,label')) e.preventDefault(); });
const controller = renderer.xr.getController(0);
controller.addEventListener('selectstart', () => { if (arMode) startDraw(); });
controller.addEventListener('selectend', () => { if (!arMode) return; const { origin, dir } = aimNow(); releaseShot(origin, dir); });
scene.add(controller);
renderer.xr.addEventListener('sessionstart', () => {
  arMode = true; world.visible = false; archer.visible = false; vm.visible = false;
  scene.background = null; scene.fog = null; updateDrawUI();
});
renderer.xr.addEventListener('sessionend', () => {
  arMode = false; world.visible = true; vm.visible = true;
  scene.background = SKY; scene.fog = new THREE.Fog('#d9d3c2', 90, 420); updateDrawUI();
});

// ───────────────────────────── camera ─────────────────────────────
function updateCamera(dt) {
  if (arMode) return;
  const ay = yaw + swayYaw, ap = pitch + swayPitch;
  const fpPose = () => {
    camera.position.copy(EYE);
    camera.rotation.set(ap * DEG, -ay * DEG, 0, 'YXZ');
  };
  vm.visible = view === 'fp' && phase !== 'replay';
  archer.visible = view !== 'fp';
  archer.rotation.y = -yaw * DEG;
  const following = (phase === 'flying' || phase === 'replay') && (view === 'arrow' || phase === 'replay');
  if (following) {
    const p = flyingArrow.position;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(flyingArrow.quaternion);
    camera.position.copy(p).addScaledVector(fwd, -1.1).add(new THREE.Vector3(0.18, 0.22, 0));
    camera.lookAt(p.clone().addScaledVector(fwd, 3));
    return;
  }
  if (landedHold > 0 && view === 'arrow' && stuck.length) {
    landedHold -= dt;
    const p = new THREE.Vector3(); stuck[stuck.length - 1].getWorldPosition(p);
    camera.position.lerp(p.clone().add(new THREE.Vector3(0.9, 0.5, 2.2)), Math.min(1, dt * 4));
    camera.lookAt(p);
    return;
  }
  if (view === 'tp') {
    const back = new THREE.Vector3(1.25, 2.3, 3.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw * DEG);
    camera.position.copy(back);
    const d = P.aimVector(ay, ap);
    camera.lookAt(SHOT_ORIGIN.x + d.x * 40, SHOT_ORIGIN.y + d.y * 40, SHOT_ORIGIN.z + d.z * 40);
    return;
  }
  fpPose();
}

// ───────────────────────────── main loop ─────────────────────────────
let last = performance.now();
function loop(now) {
  const rdt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += rdt;
  const b = bow();

  // keyboard aim
  const ks = 30 * rdt;
  if (keys.has('ArrowLeft')) yaw -= ks;
  if (keys.has('ArrowRight')) yaw += ks;
  if (keys.has('ArrowUp')) pitch = Math.min(60, pitch + ks);
  if (keys.has('ArrowDown')) pitch = Math.max(-25, pitch - ks);

  if (phase === 'drawing') {
    const md = maxDrawFor(b);
    const drawTime = S.bow === 'crossbow' ? 0.15 : 0.9 * Math.max(0.6, Math.min(2.5, b.drawWeight / S.strength));
    if (draw < md) draw = Math.min(md, draw + rdt / drawTime);
    else hold += rdt;
  }
  // hand sway: grows with an over-heavy bow and with holding time (fatigue)
  if (S.sway && phase === 'drawing' && !arMode && S.bow !== 'crossbow') {
    const over = Math.max(0, b.drawWeight / S.strength - 0.8);
    const letOff = b.letOff ? 1 - b.letOff * 0.7 : 1;
    const amp = (0.12 + 0.45 * over + 0.22 * Math.max(0, hold - 3) * letOff) * draw;
    swayYaw = amp * (Math.sin(clock * 1.9) + 0.5 * Math.sin(clock * 4.3 + 1));
    swayPitch = amp * (Math.sin(clock * 1.3 + 2) + 0.5 * Math.sin(clock * 3.7));
  } else if (phase !== 'flying') { swayYaw *= 0.9; swayPitch *= 0.9; }

  const simDt = (phase === 'flying' && S.slow) ? rdt * 0.25 : rdt;
  updateTarget(simDt);
  if (phase === 'flying') updateFlight(simDt);
  if (phase === 'replay') updateReplay(rdt);

  if (view === 'fp' && !arMode) { buildBowVM(phase === 'drawing' ? draw : 0); placeVM(); }
  updateGhost();
  updateCamera(rdt);
  updateDrawUI();
  updateHUD();
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

$('scoreChip').textContent = totalScore;
resetTarget();
refreshSpecs();
renderer.setAnimationLoop(loop);
window.__qawsar = { S, P, get phase() { return phase; }, startDraw, releaseShot, set aim([y, p]) { yaw = y; pitch = p; } };
