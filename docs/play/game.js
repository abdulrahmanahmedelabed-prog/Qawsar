// قوسر — ميدان الرماية (نموذج أولي للويب + WebXR)
import * as THREE from 'three';
import { tr, LANG, isAr, setLang, startDomTranslation } from './i18n/i18n.js';
import * as DU from './duel.js';
import { CameraAR, startWebXR, explainARError } from './ar.js';
import * as P from './physics.js';
import { ANIMALS, animate } from './animals.js';
import { layer } from './shapes.js';
import { desertScatter } from './nature.js';
import { Sfx } from './audio.js';
import { TIERS, LESSONS, starsFor, goalText, metricValue } from './lessons.js';
import { Profiles, rankOf, xpOf, totalStars, tierDone, lessonUnlocked, bowUnlocked, unlockLabel, newlyUnlocked, BOW_UNLOCKS, GOLDEN_UNLOCK, passed, DEV, goldenOpen, allDone, masterPassed, masterDone, masterStars } from './profile.js';
import { drawCertificate, saveImage } from './certificate.js';
import * as CH from './challenge.js';
import { buildArena, buildSpecialTarget } from './arenas.js';
import { VENUES, buildVenue } from './venues.js';
import { Effects, MATERIALS } from './effects.js';
import { ARWorld, XR_FEATURES, DEPTH_INIT } from './arworld.js';
import { ArcherRig } from './archer.js';
import { initTrainerUI } from './trainerui.js';
import { initPostureUI } from './posture.js';
import { say, hasArabicVoice } from './speech.js';
import { initLab } from './labui.js';
import { initScorebook } from './scorebookui.js';
import { buildCustom } from './lab.js';
import { probeSensors, requestMotionPermission } from './sensors.js';
import { dayNumber, dailyConditions, msUntilNext } from './daily.js';

const APP_VERSION = '0.9.46';
const $ = (id) => document.getElementById(id);
// show unexpected errors instead of failing silently (helps when testing on a phone)
addEventListener('error', (e) => { try { showToast(`خطأ: ${e.message}`); } catch { /* UI not ready */ } });
addEventListener('unhandledrejection', (e) => { try { showToast(`خطأ: ${e.reason?.message || e.reason}`); } catch { /* UI not ready */ } });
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
  assist: 'mid', sway: true, slow: false, strength: 45, pip: true, tasmiya: true, backstop: 0, look: 'man', lefty: false, replaySpeed: 0.5,
  arPlace: 'indoor', ceiling: 2.7, roomWidth: 4, power: 'auto',
};
// the archer's own bow from the bow lab, usable in the range
function registerCustom(bow, arrow) { P.BOWS.custom = bow; P.ARROWS.custom = arrow; }
if (store.get('customInRange', false)) { const c = buildCustom(store.get('customBow', undefined)); registerCustom(c.bow, c.arrow); }
const S = { ...DEFAULTS, ...store.get('settings', {}) };
if (!P.BOWS[S.bow]) S.bow = DEFAULTS.bow;
if (!P.ARROWS[S.arrow]) S.arrow = P.BOWS[S.bow].arrow;
// A lesson, duel or daily challenge borrows the settings for its own conditions. While one runs, what is
// stored is the archer's own set, so its target or wind never leaks into free practice; a preference
// changed meanwhile (wall, venue, look, sound…) goes into that set, so it holds after a retry and on exit.
const CONDITIONS = new Set(['bow', 'arrow', 'drawWeight', 'target', 'distance', 'motion', 'targetSpeed', 'windSpeed', 'windFrom', 'gust', 'temperature', 'humidity', 'altitude']);
const save = (key) => {
  const run = lesson || challenge || daily;
  if (key && run?.saved && !CONDITIONS.has(key) && !(lesson && key in lesson.L.setup)) run.saved[key] = S[key];
  store.set('settings', run?.saved || S);
};
// first visit: an easy, calm first shot
const FIRST_VISIT = !store.get('onboarded', false) && !store.get('settings', null);
if (FIRST_VISIT) { S.distance = 15; S.windSpeed = 0; }
const sfx = new Sfx();
const profiles = new Profiles(store);
const prof = () => profiles.active;
let mech = {};        // special mechanics of the running lesson (see applyMech)
let arena = null;     // scenery + obstacles for the running lesson
let challenge = null; // running challenge round
const rider = { x: 0, dir: 1, speed: 0, span: 0 }; // archer walking / riding along x
if (!bowUnlocked(profiles.active, S.bow)) { S.bow = 'arabic'; S.arrow = P.BOWS.arabic.arrow; S.drawWeight = P.BOWS.arabic.drawWeight; }
sfx.setMuted(store.get('muted', false));

const bow = () => ({ ...P.BOWS[S.bow], drawWeight: S.drawWeight, ...(mech.bowPatch || {}) });
const arrow = () => P.ARROWS[S.arrow];
const env = () => ({ temperature: S.temperature, humidity: S.humidity, altitude: S.altitude });

// ───────────────────────────── renderer / scene ─────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color('#a9c9dc');
scene.background = SKY;
scene.fog = new THREE.Fog('#d9d3c2', 90, 420);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.03, 4000);
scene.add(camera);

const hemi = new THREE.HemisphereLight('#fff6e0', '#7a6440', 1.4);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 1.6);
sun.position.set(-40, 80, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 160 });
sun.shadow.bias = -0.0008;
scene.add(sun.target);
const SUN_OFFSET = new THREE.Vector3(-30, 60, 22);
scene.add(sun);

const world = new THREE.Group(); // hidden in AR
scene.add(world);

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

// ground with a little colour noise (tinted by the venue through the material colour)
let groundMesh = null;
{
  const g = new THREE.PlaneGeometry(2600, 2600, 120, 120);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -900); // the range runs far for flight shooting
  const cols = [];
  const c = new THREE.Color();
  for (let i = 0; i < g.attributes.position.count; i++) {
    c.set('#c8a86e').offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
    cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  groundMesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  groundMesh.receiveShadow = true;
  world.add(groundMesh);
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(8, 170), mat('#b89a62', layer(2)));
  lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.01, -85);
  world.add(lane);
}

// sky dome (vertical gradient) and distant dunes
let skyDome = null;
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#4f8fc6') }, mid: { value: new THREE.Color('#c9dde6') }, bot: { value: new THREE.Color('#e6d3aa') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.55)) : bot; gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n}',
  }));
  world.add(sky);
  skyDome = sky;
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
const markers = new THREE.Group();
world.add(markers);
for (let d = 10; d <= 150; d += 10) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6), mat('#6b4a24'));
  post.position.set(-4.4, 0.3, -d); markers.add(post);
  const l = labelSprite(String(d)); l.position.set(-4.4, 0.95, -d); markers.add(l);
}
// shrubs and rocks for depth cues (hidden in the castle and the oasis)
const shrubs = desertScatter(); world.add(shrubs);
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
let tpZoom = 0, tpClock = 0; // third-person camera: 0 whole body, 1 close on the draw
const Y_AXIS = new THREE.Vector3(0, 1, 0);
function windWorld(w) {
  const v = P.windVector(w.speed, w.from);
  const yawR = targetRoot.rotation.y;
  if (!yawR) return v;
  const r = new THREE.Vector3(v.x, 0, v.z).applyAxisAngle(Y_AXIS, yawR);
  return { x: r.x, y: 0, z: r.z };
}
function currentWind() {
  const t = challenge ? clock - challenge.t0 : clock;
  return CH.windAt({ windSpeed: S.windSpeed, windFrom: S.windFrom, gust: S.gust, windShift: !!mech.windShift }, t);
}

// ───────────────────────────── targets ─────────────────────────────
const targetRoot = new THREE.Group(); // the range's frame: moved and turned when the target is placed in AR
const effects = new Effects(scene);
let debugDepth = false; // test hook: simulate a phone depth map in the 3D range
let backstop = null; // optional wall behind the target: { group, z }
function buildBackstop() {
  if (backstop) backstop.group.removeFromParent();
  backstop = null;
  if (!T.obj || mech.arena) return;
  const indoor = !!arMode && S.arPlace === 'indoor';
  // indoors there is always a wall behind the target: 1 m if none was set
  const behind = S.backstop || (indoor ? 1 : 0);
  if (!behind) return;
  const g = new THREE.Group();
  // in the 3D range the wall is mud brick; in AR the surfaces are invisible but
  // hide the buried part of an arrow and catch shadows, standing in for the real ones
  const solid = (w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), arMode ? new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }) : mat('#b48a5a', { side: THREE.DoubleSide }));
    if (arMode) m.renderOrder = -2;
    m.receiveShadow = true;
    return m;
  };
  const shade = (w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShadowMaterial({ opacity: 0.3, side: THREE.DoubleSide })); m.receiveShadow = true; return m; };
  const height = indoor ? S.ceiling : 4;
  const z = -(T.dist + behind);
  const width = indoor ? S.roomWidth : 12;
  if (arMode) {
    const back = solid(width, height); back.position.set(0, height / 2, z); g.add(back);
    const sh = shade(width, height); sh.position.set(0, height / 2, z + 0.004); g.add(sh);
  } else {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.5), mat('#b48a5a'));
    wall.position.set(0, height / 2, z - 0.25); wall.receiveShadow = true; g.add(wall);
  }
  const room = indoor ? { ceil: S.ceiling, half: S.roomWidth / 2 } : null;
  if (room) {
    const len = -z + 3;
    const ceil = solid(S.roomWidth, len); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, S.ceiling, z + len / 2); g.add(ceil);
    for (const sgn of [-1, 1]) {
      const side = solid(len, S.ceiling); side.rotation.y = Math.PI / 2; side.position.set(sgn * room.half, S.ceiling / 2, z + len / 2); g.add(side);
      const sh = shade(len, S.ceiling); sh.rotation.y = Math.PI / 2; sh.position.set(sgn * (room.half - 0.004), S.ceiling / 2, z + len / 2); g.add(sh);
    }
  }
  targetRoot.add(g);
  backstop = { group: g, z, height, width, room };
}
scene.add(targetRoot);
const T = { kind: null, obj: null, dir: 1, state: 'alive', timer: 0, baseZ: -30, flee: 0, legs: [], wings: [], vital: null };

// the face and its lines are pulled toward the camera in depth so they never flicker against the boss behind them
const FACE_OFF = layer(1), LINE_OFF = layer(2);
function buildFace(qirtas) {
  const g = new THREE.Group();
  const boss = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 0.35), mat('#c9b37a'));
  boss.position.z = -0.18; g.add(boss);
  const legGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.0);
  for (const sx of [-0.55, 0.55]) {
    const l = new THREE.Mesh(legGeo, mat('#5b3f1f')); l.position.set(sx, -0.55, -0.45); l.rotation.x = 0.25; g.add(l);
  }
  if (qirtas) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), mat('#e9dcc0', FACE_OFF)); disc.position.z = 0.002; g.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.42, 48), mat('#6b4a24', LINE_OFF)); ring.position.z = 0.003; g.add(ring);
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), mat('#2e2316', LINE_OFF)); c.position.z = 0.004; g.add(c);
  } else {
    // World Archery 122 cm face: 10 rings, 6.1 cm each
    const colors = ['#f5f3ee', '#f5f3ee', '#1c1c1c', '#1c1c1c', '#2f8fd6', '#2f8fd6', '#d8382f', '#d8382f', '#f3d23a', '#f3d23a'];
    // each ring is its own band (no stacked discs), so nothing fights for depth at long range or when zoomed in;
    // thin dividing lines between the bands as on a real face
    for (let i = 0; i < 10; i++) {
      const r = 0.61 - i * 0.061, inner = i === 9 ? 0.0305 : r - 0.061;
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, r, 96, 1), mat(colors[i], FACE_OFF));
      m.position.z = 0.004; g.add(m);
      const line = new THREE.Mesh(new THREE.RingGeometry(r - 0.0012, r, 96, 1), mat(i === 2 || i === 3 ? '#f5f3ee' : '#1c1c1c', LINE_OFF));
      line.position.z = 0.0045; if (i) g.add(line);
    }
    const x = new THREE.Mesh(new THREE.CircleGeometry(0.0305, 48), mat('#e6c22e', FACE_OFF)); x.position.z = 0.004; g.add(x);
    const xl = new THREE.Mesh(new THREE.RingGeometry(0.0293, 0.0305, 48, 1), mat('#1c1c1c', LINE_OFF)); xl.position.z = 0.0045; g.add(xl);
  }
  g.position.y = 1.3;
  return g;
}

const isFace = (k) => k === 'face' || k === 'qirtas';
const flier = (k) => k === 'bird' || k === 'crow';
const SPECIAL = ['flight', 'gwan', 'endwall', 'clout'];
let A = null; // current animal: { obj, legs, wings, vital, hit, name, energy, ... }

function resetTarget() {
  for (let i = stuck.length - 1; i >= 0; i--) if (stuck[i].parent !== scene) stuck.splice(i, 1);
  T.obj?.traverse((m) => { m.geometry?.dispose(); m.skeleton?.dispose(); }); // free the old target's memory (anything still in use is uploaded again)
  targetRoot.clear();
  if (venue) targetRoot.add(venue.group);
  if (arena) targetRoot.add(arena.group); // keep the lesson's trees, hill and walls when a new target appears
  T.kind = S.target;
  A = null;
  if (isFace(T.kind)) { T.obj = buildFace(T.kind === 'qirtas'); if (mech.faceScale) T.obj.scale.setScalar(mech.faceScale); }
  else if (SPECIAL.includes(T.kind)) T.obj = buildSpecialTarget(T.kind);
  else { A = (ANIMALS[T.kind] || ANIMALS.deer)(); T.obj = A.obj; }
  const rnd = ([a, b]) => a + Math.random() * (b - a);
  T.dist = mech.perShot ? Math.round(rnd(mech.perShot.dist)) : mech.distRange ? Math.round(rnd(mech.distRange)) : S.distance;
  T.x = mech.perShot ? rnd(mech.perShot.x) : 0;
  T.fleeAt = mech.fleeAfter ? clock + mech.fleeAfter : 0;
  T.vital = A?.vital || null;
  targetRoot.add(T.obj);
  T.obj.rotation.order = 'YXZ';
  T.state = 'alive'; T.timer = 0; T.flee = 0; T.fall = 0; T.dir = 1; T.zig = 1; T.resting = false;
  T.flying = flier(T.kind) && S.motion !== 'static';
  placeTarget();
  T.obj.traverse((m) => { if (m.isMesh && !m.material.transparent) m.castShadow = true; });
  buildBackstop();
}

function placeTarget() {
  const o = T.obj;
  o.position.set(T.x || 0, 0, -T.dist);
  o.rotation.set(0, 0, 0);
  T.baseY = mech.elevation || 0;
  o.position.y = T.baseY;
  if (isFace(T.kind)) o.position.y = 1.3 + T.baseY;
  else if (flier(T.kind)) {
    o.position.y = T.baseY + (S.motion === 'static' ? 3 : 6 + Math.random() * 4);
    if (S.motion === 'static') { // perched on a post
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 3), mat('#6b4a24'));
      post.position.y = -1.5 - 0.07; o.add(post);
    }
  }
  if (S.motion === 'crossing') o.position.x = -crossSpan() * (0.4 + Math.random() * 0.6);
  T.baseZ = -T.dist;
  if (T.vital) T.vital.visible = S.assist === 'beginner';
  orientTarget();
}

const crossSpan = () => Math.min(30, 6 + S.distance * 0.4);

function orientTarget() {
  if (!A) return;
  const o = T.obj;
  if (S.motion === 'approaching') o.rotation.y = -Math.PI / 2;
  else if (S.motion === 'receding') o.rotation.y = Math.PI / 2;
  else o.rotation.y = T.dir > 0 ? 0 : Math.PI;
}

function wound(time) { T.state = 'wounded'; T.timer = time; }
function scare(time = 2.5) {
  T.state = 'fleeing'; T.timer = time;
  if (A?.flushes) { T.flying = true; sfx.flutter(); }
  if (flier(T.kind)) sfx.flutter();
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
  if (T.state === 'alive' && T.fleeAt && clock > T.fleeAt) { T.fleeAt = 0; scare(3); }
  let speed = S.motion === 'static' ? 0 : S.targetSpeed;
  if (A?.gait === 'walk' && !T.flying) speed = Math.min(speed, 2.5);
  if (T.state === 'fleeing') {
    T.timer -= dt;
    speed = T.flying ? 14 : T.kind === 'hare' ? 10 : 11;
    if (T.timer <= 0) { resetTarget(); return; }
  } else if (T.state === 'wounded') { // runs off, slowing, then falls
    T.timer -= dt;
    speed = (T.kind === 'hare' ? 7 : 8) * Math.min(1, T.timer / 1.5 + 0.3);
    if (T.timer <= 0) { T.state = 'down'; T.timer = 3; T.flee = 0; sfx.chime(1); }
  }
  const step = speed * dt;
  if (T.state === 'fleeing' || T.state === 'wounded') {
    if (S.motion === 'crossing') o.position.x += T.dir * step;
    else { o.rotation.y = Math.PI / 2; o.position.z -= step; }
    if (T.flying) o.position.y = Math.min(14, o.position.y + step * (flier(T.kind) ? 0.3 : 0.45));
  } else if (S.motion === 'crossing') {
    if (T.kind === 'hare') { // runs a stretch, sits a moment, runs again; never leaves the field
      T.zig -= dt;
      if (T.zig <= 0) { T.resting = !T.resting; T.zig = T.resting ? 0.9 + Math.random() * 1.1 : 1.4 + Math.random() * 1.4; }
      if (T.resting) speed = 0;
    }
    o.position.x += T.dir * speed * dt;
    const span = crossSpan();
    if (Math.abs(o.position.x) > span && Math.sign(o.position.x) === T.dir) { o.position.x = T.dir * span; T.dir *= -1; orientTarget(); }
  } else if (S.motion === 'approaching') {
    o.position.z += step;
    if (-o.position.z < Math.max(5, S.distance * 0.2)) o.position.z = T.baseZ;
  } else if (S.motion === 'receding') {
    o.position.z -= step;
    if (-o.position.z > S.distance + 45) o.position.z = T.baseZ;
  }
  T.lastSpeed = speed;
  if (A) {
    animate(A, clock, speed, T.flying);
    if (!T.flying && !flier(T.kind)) o.position.y = (T.baseY || 0) + (A.hop || 0);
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
  const st = S.golden && goldenOpen(prof()) ? ['#c9a227', '#7a5a10', '#f4e2a1'] : BOW_STYLE[S.bow] || BOW_STYLE.arabic;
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

// third-person archer: a masked figure, eyes and hair showing, man or woman alike
const archerRig = new ArcherRig();
const archer = archerRig.group;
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
let arMode = false; // false | 'xr' (WebXR world tracking) | 'cam' (camera + motion sensors)
let groundY = 0;    // floor height in the current frame of reference
const history = store.get('history', []);
let totalScore = store.get('score', 0);

const EYE = new THREE.Vector3(0, 1.62, 0);
const SHOT_ORIGIN = { x: 0, y: 1.5, z: -0.3 }; // moves with the archer (walking, riding, tower, kneeling)

function maxDrawFor(b) {
  if (S.bow === 'crossbow') return 1;
  const ratio = (S.strength * 1.7) / b.drawWeight;
  return Math.min(1, Math.sqrt(ratio)); // overbowed archers can't reach full draw
}

// ── the quiver: six arrows per end in free practice, then walk out and pull them (as on a real range)
const END_ARROWS = 6;
let quiverLeft = END_ARROWS;
const freeQuiver = () => !lesson && !challenge && !daily && !arMode;
function quiverCount() {
  if (lesson) return Math.max(0, lesson.L.arrows - lesson.shots);
  if (challenge) return Math.max(0, CH.ARROWS_PER_ROUND - challenge.shots.length);
  if (daily) return daily.shot ? 0 : 1;
  return quiverLeft;
}
function collectArrows() { quiverLeft = END_ARROWS; showToast(isAr ? 'جمعت سهامك: 6 في الجعبة' : 'Arrows collected: 6 in the quiver'); }
function emptyQuiver() {
  showPanel(isAr ? 'الجعبة فارغة' : 'Quiver empty', isAr
    ? 'رميت سهامك الستة. في الميدان الحقيقي يتوقف الجميع، ثم يمشون إلى الهدف معاً ويسجّلون النتيجة قبل نزع السهام، ويبحثون عن السهام الطائشة، ثم يعودون إلى خط الرمي.\nافتح «بطاقة الرامي» لترى تجمّع جولتك وتصحيحها.'
    : 'You have shot your six arrows. On a real range everyone stops, walks to the target together, scores before pulling the arrows, looks for any misses, then returns to the line.\nOpen the archer\'s card to see this end\'s grouping and correction.',
  [[isAr ? 'اجمع السهام' : 'Collect arrows', collectArrows, true], [isAr ? 'بطاقة الرامي' : "Archer's card", () => { collectArrows(); openCard(); }]]);
}

function startDraw() {
  sfx.unlock();
  if (xrPlacing) return;
  if (phase === 'flying' || phase === 'replay') return;
  if (lesson && lesson.shots >= lesson.L.arrows) return;
  if (challenge && challenge.shots.length >= CH.ARROWS_PER_ROUND) return;
  if (daily && daily.shot) return;
  if (freeQuiver() && quiverLeft <= 0) { emptyQuiver(); return; }
  if (lesson && mech.timeLimit && !lesson.deadline && !lesson.timeUp) lesson.deadline = clock + mech.timeLimit;
  phase = 'drawing'; draw = 0; hold = 0;
  { const ob = document.querySelector('.onboard'); if (ob && store.get('onboarded', false)) ob.hidden = true; } // the first-shot card steps aside once you shoot again
  if (A?.halal && T.state !== 'down' && S.tasmiya) tasmiya(); // said while drawing, before the shot
  $('readout').hidden = true;
  $('shotBar').hidden = true;
}

// التسمية: عند الرمي على صيد يحلّ أكله يقول البرنامج «بسم الله»
// التسمية عند الرمي: «بسم الله» (شرط عند الجمهور)، ويُستحب أن يُزاد «والله أكبر» كما في الذبح
// recorded at full draw, with the archer's effort (sounds/tasmiya.mp3); device speech is the fallback
let lastTasmiya = -9;
function tasmiya() {
  if (clock - lastTasmiya < 3.5) return; // not again on a quick let-down and redraw
  lastTasmiya = clock;
  showToast('بسم الله، والله أكبر');
  if (sfx.muted) return;
  const v = 'tasmiya-' + (S.look || 'man'); // a voice that fits the archer
  sfx.loadClip(v, `sounds/${v}.mp3`).then(() => {
    if (sfx.tasmiya(v)) return;
    if (hasArabicVoice()) say('بسم الله، والله أكبر', { keepArabic: true, rate: 0.9 });
    else say('Bismillah, Allahu Akbar', { keepArabic: true, lang: 'en-US', rate: 0.85 });
  });
}
function releaseShot(originOverride, dirOverride) {
  if (phase !== 'drawing') return;
  if (draw < 0.15) { phase = 'idle'; draw = 0; updateDrawUI(); if (COARSE) showToast('أبقِ إصبعك على الشاشة حتى يكتمل الشد، ثم ارفعه لتطلق'); return; } // a quick tap: nothing drawn yet
  const b = bow(), a = arrow();
  let dir = dirOverride || P.aimVector(yaw + swayYaw, pitch + swayPitch);
  let w = currentWind(), shotDraw = draw;
  if (challenge) { // record a reproducible shot: rounded time, aim and draw
    const q = CH.quantize(clock - challenge.t0, yaw + swayYaw, pitch + swayPitch, draw);
    challenge.shots.push(q);
    shotDraw = q[3]; dir = P.aimVector(q[1], q[2]); w = CH.windAt(challenge.cfg, q[0]);
  }
  const L = P.launch(b, a, shotDraw, env());
  const params = P.flightParams(a, { ...env(), wind: windWorld(w) });
  const origin = originOverride || { ...SHOT_ORIGIN };
  if (!dirOverride) { // archer's paradox: a poorly spined shaft leaves a little off line
    const py = P.paradoxYaw(b, a, S.drawWeight, !!S.lefty, shotDraw);
    if (py) { const yy = Math.atan2(dir.x, -dir.z) / DEG + py, pp = Math.asin(Math.max(-1, Math.min(1, dir.y))) / DEG; dir = P.aimVector(yy, pp); }
  }
  flight = {
    s: P.initialState(origin, dir, L.speed), params, path: [{ ...origin }], origin, dir, launch: L,
    draw: shotDraw, hold, wind: w, aimYaw: yaw + swayYaw, aimPitch: pitch + swayPitch, apex: origin.y,
    riderX: rider.x, riderDir: rider.dir, acc: 0, tpath: [targetPose()],
  };
  if (rider.speed && !arMode) flight.s.vx += rider.dir * rider.speed; // the arrow keeps the archer's speed
  phase = 'flying';
  if (freeQuiver()) { quiverLeft--; if (quiverLeft === 1) showToast(isAr ? 'بقي سهم واحد في الجعبة' : 'One arrow left in the quiver'); }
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
  // real walls, furniture and floor seen by the phone's depth sensor (WebXR)
  if (arMode === 'xr' || debugDepth) {
    const q = arWorld.realHit(p1w);
    if (q) return q.y - groundY < 0.12 ? { kind: 'ground', point: q, material: 'sand' } : { kind: 'obstacle', name: 'سطح حقيقي', material: 'stone', real: true, point: q };
  }
  // trees, walls, roofs, hills and the back wall, tested in the range's own frame
  const r0 = targetRoot.worldToLocal(p0w.clone()), r1 = targetRoot.worldToLocal(p1w.clone());
  for (const ob of [...(arena ? arena.obstacles : []), ...(venue ? venue.obstacles : [])]) {
    const q = ob.test(r0, r1);
    if (q) return { kind: ob.ground ? 'ground' : 'obstacle', name: ob.name, material: ob.material, point: targetRoot.localToWorld(q.clone()) };
  }
  if (backstop) {
    const z = backstop.z;
    if (r0.z > z && r1.z <= z) {
      const q = r0.clone().lerp(r1, (r0.z - z) / (r0.z - r1.z));
      if (Math.abs(q.x) < backstop.width / 2 && q.y < backstop.height) return { kind: 'obstacle', name: 'الحائط', material: 'stone', point: targetRoot.localToWorld(q) };
    }
    const room = backstop.room;
    if (room) {
      if (r0.y < room.ceil && r1.y >= room.ceil) {
        const q = r0.clone().lerp(r1, (room.ceil - r0.y) / (r1.y - r0.y));
        return { kind: 'obstacle', name: 'السقف', material: 'stone', normal: new THREE.Vector3(0, -1, 0), point: targetRoot.localToWorld(q) };
      }
      for (const sgn of [-1, 1]) {
        const wx = sgn * room.half;
        if ((r0.x - wx) * sgn < 0 && (r1.x - wx) * sgn >= 0) {
          const q = r0.clone().lerp(r1, (wx - r0.x) / (r1.x - r0.x));
          return { kind: 'obstacle', name: 'الجدار الجانبي', material: 'stone', point: targetRoot.localToWorld(q) };
        }
      }
    }
  }
  // ground
  if (p1w.y <= groundY) {
    const t = (p0w.y - groundY) / (p0w.y - p1w.y);
    const point = p0w.clone().lerp(p1w, t);
    if (T.kind === 'clout' && T.obj) { // ground target: score by distance from the flag
      const wp = T.obj.getWorldPosition(new THREE.Vector3());
      const r = Math.hypot(point.x - wp.x, point.z - wp.z);
      return { kind: 'target', point, r, dx: point.x - wp.x, dy: wp.z - point.z, score: r < 7.5 ? 5 - Math.floor(r / 1.5) : 0 };
    }
    if (T.kind === 'flight') return { kind: 'flight', point };
    return { kind: 'ground', point };
  }
  const o = T.obj;
  if (!o || T.state === 'down' || T.kind === 'flight' || T.kind === 'clout') return null;
  if (isFace(T.kind) || T.kind === 'gwan' || T.kind === 'endwall') {
    // the target's face is its local z = 0 plane, whatever way the range is turned
    o.updateMatrixWorld(true);
    const l0 = o.worldToLocal(p0w.clone()), l1 = o.worldToLocal(p1w.clone());
    if (l0.z > 0 && l1.z <= 0) {
      const lp = l0.clone().lerp(l1, l0.z / (l0.z - l1.z));
      const pt = o.localToWorld(lp.clone());
      const sc = o.scale.x;
      if (T.kind === 'gwan') return Math.abs(lp.x) <= 1 && lp.y >= 0 && lp.y <= 2.67 ? { kind: 'target', point: pt, dx: lp.x, dy: lp.y - 1.4, r: Math.hypot(lp.x, lp.y - 1.4), score: 10 } : null;
      if (T.kind === 'endwall') return Math.abs(lp.x) <= 2.2 && lp.y >= 0 && lp.y <= 5 ? { kind: 'target', point: pt, dx: lp.x, dy: lp.y - 1.4, r: Math.hypot(lp.x, lp.y - 1.4), score: 10 } : null;
      if (Math.abs(lp.x) <= 0.675 && Math.abs(lp.y) <= 0.675) {
        const r = Math.hypot(lp.x, lp.y);
        return { kind: 'target', point: pt, dx: lp.x * sc, dy: lp.y * sc, r: r * sc, score: CH.faceScore(T.kind, r) };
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
    // the arrow goes on through the skin: does its path reach the heart and lungs (or the head)?
    const deep = l1.clone().addScaledVector(l1.clone().sub(l0).normalize(), 0.6);
    if (H.vital && segSphere(lp, deep, H.vital.c, H.vital.r)) return here('vital', H.vital.c);
    if (H.head && segSphere(lp, deep, H.head.c, H.head.r)) return here('head', H.head.c);
    // how close the arrow's line passes to the body's core: near the skin it only grazes the side
    const dir = e1.clone().sub(e0), u = Math.max(0, Math.min(1, -e0.dot(dir) / Math.max(1e-9, dir.lengthSq())));
    const q = e0.clone().addScaledVector(dir, u); // closest point, in units of the body's half-size
    if (Math.abs(q.y) > 0.8 || Math.abs(q.x) > 0.93) return here('graze', lp); // skims the back, the belly line or the very ends
    return here(H.rearX != null && lp.x < H.rearX ? 'rear' : 'body', lp);
  }
  // elsewhere: only if the arrow really touches the animal's shape (a leg, the neck, a horn…),
  // not the empty space between its legs; the shadow and the beginner's vital marker don't count
  const seg = p1w.clone().sub(p0w), len = seg.length();
  _ray.set(p0w, seg.normalize()); _ray.far = len;
  const hits = _ray.intersectObject(o, true).filter((x) => x.object.isMesh && !x.object.material?.transparent && x.object.visible);
  if (!hits.length) return null;
  const at = hits[0].point, lp = o.worldToLocal(at.clone());
  const belly = H.body ? H.body.c.y - H.body.sc.y : 0, front = H.body ? H.body.c.x + H.body.sc.x * 0.8 : 0;
  const zone = H.body && lp.y < belly ? 'leg' : H.head && lp.y > H.head.c.y + H.head.r ? 'horn' : H.body && lp.x > front ? 'neck' : 'limb';
  return { kind: 'animal', zone, point: at };
}
const _ray = new THREE.Raycaster();

const SUBSTEP = 1 / 240;
function updateFlight(dt) {
  const f = flight;
  f.acc += dt;
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  while (f.acc >= SUBSTEP) {
    f.acc -= SUBSTEP;
    p0.set(f.s.x, f.s.y, f.s.z);
    P.step(f.s, SUBSTEP, f.params);
    f.s.t += SUBSTEP;
    p1.set(f.s.x, f.s.y, f.s.z);
    f.apex = Math.max(f.apex, f.s.y);
    f.path.push({ x: f.s.x, y: f.s.y, z: f.s.z });
    f.tpath.push(targetPose()); // where the target was at this instant, for an exact replay
    const hit = testHit(p0, p1);
    if (hit || f.s.t > 25 || -f.s.z > 2000) { land(hit || { kind: 'lost', point: p1.clone() }); return; }
  }
  // the shaft points along its own axis (turned into the wind), not along its path
  const h = Math.hypot(f.s.vx, f.s.vz);
  const v = f.s.ax !== undefined ? new THREE.Vector3(f.s.ax * h, f.s.vy, f.s.az * h) : new THREE.Vector3(f.s.vx, f.s.vy, f.s.vz);
  // archer's paradox: the shaft snakes round the bow for the first few metres
  const wob = 0.05 * (1 + 4 * Math.abs(P.paradoxYaw(bow(), arrow(), S.drawWeight))) * Math.exp(-f.s.t / 0.06) * Math.sin(f.s.t * 2 * Math.PI * 45);
  if (S.bow !== 'crossbow') v.applyAxisAngle(Y_AXIS, wob);
  flyingArrow.position.set(f.s.x, f.s.y, f.s.z);
  flyingArrow.lookAt(flyingArrow.position.clone().add(v));
}

function impactMaterial(hit) {
  if (hit.material) return hit.material;
  if (hit.kind === 'target') return T.kind === 'gwan' || T.kind === 'endwall' ? 'wood' : T.kind === 'clout' ? 'sand' : 'straw';
  if (hit.kind === 'animal') return flier(T.kind) || T.kind === 'houbara' ? 'feather' : 'flesh';
  return 'sand';
}
function surfaceNormal(hit, v) {
  if (hit.normal) return hit.normal.clone().transformDirection(targetRoot.matrixWorld);
  if (hit.kind === 'ground' || hit.kind === 'flight' || (hit.kind === 'target' && T.kind === 'clout')) return new THREE.Vector3(0, 1, 0);
  if (hit.kind === 'target' && T.obj) return new THREE.Vector3(0, 0, 1).transformDirection(T.obj.matrixWorld);
  return v.clone().negate();
}

function land(hit) {
  const f = flight;
  phase = 'idle';
  flyingArrow.visible = false;
  const v = new THREE.Vector3(f.s.vx, f.s.vy, f.s.vz);
  const impactSpeed = v.length();
  v.normalize();
  const impactEnergy = 0.5 * arrow().mass * impactSpeed * impactSpeed;
  const matName = impactMaterial(hit), M = MATERIALS[matName];
  const normal = surfaceNormal(hit, v);
  const facing = Math.max(0, -v.dot(normal)); // 1 = straight in, 0 = grazing
  const a = makeArrowMesh();
  a.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  const lying = M.bounce || (matName === 'sand' && hit.kind !== 'target' && facing < 0.17);
  if (lying) {
    // stone: the arrow glances off and drops; grazing sand: it skids along
    const along = new THREE.Vector3(v.x, 0, v.z).normalize();
    const pos = hit.point.clone();
    if (M.bounce) pos.addScaledVector(along, -0.4 - Math.random() * 0.6); else pos.addScaledVector(along, Math.min(4, impactSpeed * 0.05));
    pos.y = groundY + 0.009;
    along.applyAxisAngle(Y_AXIS, (Math.random() - 0.5) * (M.bounce ? 2.4 : 0.5));
    a.position.copy(pos);
    a.lookAt(pos.clone().add(along));
    scene.add(a);
  } else {
    // penetration grows with the arrow's energy and depends on the material
    const depth = THREE.MathUtils.clamp(0.04 + impactEnergy / 160, 0.06, 0.5) * M.embed * (0.4 + 0.6 * facing);
    a.position.copy(hit.point).addScaledVector(v, depth);
    a.lookAt(a.position.clone().add(v));
    if (hit.kind === 'target' || hit.kind === 'animal') T.obj.attach(a); else scene.add(a);
    effects.wobble(a, impactEnergy / 50);
  }
  stuck.push(a);
  while (stuck.length > 14) { const old = stuck.shift(); old.removeFromParent(); }
  effects.burst(matName, hit.point, normal, impactEnergy / 50);
  if (hit.kind === 'target' && T.kind !== 'clout') effects.shake(T.obj, impactEnergy / 60);
  // sound: delayed and quieter with distance, placed left or right
  const camPos = new THREE.Vector3(); camera.getWorldPosition(camPos);
  const toHit = hit.point.clone().sub(camPos);
  const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
  sfx.impact(matName, { distance: toHit.length(), energy: impactEnergy, pan: toHit.clone().normalize().dot(camRight) });

  // trail
  const pts = f.path.filter((_, i) => i % 3 === 0).map((p) => new THREE.Vector3(p.x, p.y, p.z));
  pts.push(hit.point.clone());
  const tr = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), trailMat.clone());
  tr.frustumCulled = false;
  scene.add(tr); trails.push(tr);
  while (trails.length > 3) trails.shift().removeFromParent();
  trails.forEach((t, i) => { t.material.opacity = 0.25 + 0.65 * ((i + 1) / trails.length); });

  const H = hit.point, O = f.origin, D = f.dir;
  const dist = Math.hypot(H.x - O.x, H.z - O.z);
  // wind drift: the same shot in still air for the same time, measured sideways
  const still = P.simulate(O, D, f.launch.speed, { ...f.params, wind: { x: 0, y: 0, z: 0 } }, { maxTime: f.s.t, sampleEvery: 1e9 });
  const right = new THREE.Vector3(-D.z, 0, D.x).normalize();
  const drift = new THREE.Vector3(H.x - still.end.x, 0, H.z - still.end.z).dot(right);
  // drop below the straight line the arrow was pointing along
  const lineY = O.y + D.y * (dist / Math.max(1e-6, Math.hypot(D.x, D.z)));
  const drop = lineY - H.y;

  lastHit = { kind: hit.kind, dx: hit.dx, dy: hit.dy, zone: hit.zone };
  const res = scoreShot(hit, impactEnergy, f);
  if (!store.get('onboarded', false)) setTimeout(() => finishOnboarding(true), 900);
  if (mech.perShot && lesson && lesson.shots < lesson.L.arrows) {
    const L0 = lesson; // a new target after each arrow, but never during a replay or after the lesson ended
    setTimeout(function again() { if (lesson !== L0) return; if (phase === 'replay') { setTimeout(again, 300); return; } if (phase !== 'flying') resetTarget(); }, 1200);
  }
  lastFlight = { path: f.path.slice(), tpath: f.tpath.slice(), point: hit.point.clone(), obj: T.obj };
  $('fastReplayBtn').disabled = false;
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
  if (daily && !daily.shot) dailyShot(res, hit, f, drift, dist);
}

let lastHit = null;
function scoreShot(hit, energy, f) {
  let text = '', good = false, pts = 0, clean = false;
  const extra = { hit: false, reach: false, split: false, distance: 0 };
  const st = prof().stats;
  st.shots++;
  const shotDist = Math.hypot(hit.point.x - f.origin.x, hit.point.z - f.origin.z);
  if (hit.kind === 'flight') {
    extra.distance = shotDist; good = true;
    st.bestFlight = Math.max(st.bestFlight, shotDist);
    text = `بلغ السهم ${shotDist.toFixed(0)} م`;
    if (mech.stele) text += shotDist >= mech.stele[0] ? ` — تجاوزت ${mech.stele[1]}!` : ` · ${mech.stele[1]} على ${mech.stele[0]} م`;
    if (mech.stele && shotDist >= mech.stele[0]) sfx.chime(3);
  } else if (hit.kind === 'obstacle') {
    text = `اصطدم السهم بـ${hit.name}`;
  } else if (hit.kind === 'target') {
    pts = hit.score;
    good = pts >= 7; clean = pts >= 9;
    if (T.kind === 'clout') { good = pts >= 3; clean = pts === 5; text = pts ? `${pts} من 5 · على ${hit.r.toFixed(1)} م من الراية` : `بعيد عن الراية (${hit.r.toFixed(1)} م)`; }
    else if (T.kind === 'gwan') text = 'إصابة اللوح!';
    else if (T.kind === 'endwall') { text = 'بلغ السهم نهاية الرواق!'; extra.reach = true; }
    else text = pts === 0 ? 'أصبت المِخدّة خارج الحلقات' : T.kind === 'qirtas' && pts === 10 ? 'خَسَق! أصبت قلب القرطاس' : `${pts} نقاط${pts >= 9 ? ' — في الذهب!' : ''}`;
    if (mech.parthian) {
      const past = f.riderDir > 0 ? f.riderX > 5 : f.riderX < -5;
      if (!past) { pts = 0; good = clean = false; text = 'ليست رمية بارثية: أطلق بعد أن تتجاوز الهدف وأنت تبتعد'; }
    }
    if (mech.split && lesson && pts > 0) {
      const sc = T.obj.scale.x;
      if (lesson.impacts.some(([x, y]) => Math.hypot(x - hit.dx, y - hit.dy) < 0.02 * sc)) {
        extra.split = true; st.splits++; text = 'شققت السهم! أسطورة تحققت'; sfx.chime(3);
      }
      lesson.impacts.push([hit.dx, hit.dy]);
    }
    extra.hit = pts > 0;
    if (isFace(T.kind)) history.push({ dx: hit.dx, dy: hit.dy, draw: f.draw, hold: f.hold, wx: f.params.wind.x, kind: T.kind, dist: T.dist });
    if (!extra.split && (pts >= 9 || T.kind === 'gwan' || T.kind === 'endwall')) sfx.chime(pts === 10 ? 2 : 1);
  } else if (hit.kind === 'animal') {
    const name = A.name, enough = energy >= A.energy;
    // a bird hit anywhere by a broadhead comes down; for game the vitals and the head kill at once
    const zone = hit.zone === 'head' ? 'head' : 'vital'; // any penetrating hit on any bird or animal brings it down
    // ruling: lawful game killed by the arrow's point, with the name of God said at the shot, is lawful to eat
    const lawful = A.halal ? (S.tasmiya ? ' قتله سهمك بحدّه مع التسمية، فيحلّ إن أدركته ميتاً أو بلا حياة مستقرة؛ فإن أدركته حيّاً حياةً مستقرة وجبت تذكيته بالذبح.' : ' سهمك قتله بحدّه، لكن التسمية مطفأة في الإعدادات؛ والتسمية عند الرمي شرطٌ لحِلّ الصيد عند الجمهور (الحنفية والمالكية والحنابلة)، فلا يحلّ إن تُركت عمداً، ويُعذر الناسي عند بعضهم؛ وهي سنّة عند الشافعية.') : '';
    const finish = A.halal ? ' فإن أدركته حيّاً وجبت تذكيته بالذبح.' : '';
    extra.hit = true;
    if (!enough) {
      pts = zone === 'vital' ? 3 : 1;
      text = `السهم لم ينفذ بما يكفي (${energy.toFixed(0)} من ${A.energy} جول): جرحٌ سطحي، و${name} فرّ. اقترب أو استخدم قوساً أقوى.`; scare(3);
    } else if (zone === 'vital') {
      // any penetrating hit brings it down (the house rule), but say truly where the arrow went
      const where = { vital: 'في القلب والرئتين', body: 'في الجوف', rear: 'في الفخذ', graze: 'في الجنب', leg: 'في القائمة (الساق)', neck: 'في العنق', horn: 'في القرن', limb: 'في الجسم' }[hit.zone] || 'في القلب والرئتين';
      pts = { vital: 10, body: 6, rear: 5, neck: 7, graze: 3, leg: 2, horn: 2, limb: 4 }[hit.zone] ?? 10; good = clean = true; // every kill counts in the lessons (the house rule); the points still reward the vitals
      text = flier(T.kind) && T.flying ? `أسقطت ${name} في الجو!` : `إصابة ${where}: سقط ${name}${hit.zone === 'vital' ? ' بعد عدْوٍ قصير' : ''}.${hit.zone !== 'vital' ? ' المقتل خلف الكتف أرحم وأضمن.' : ''}`;
      text += lawful; T.state = 'down'; T.timer = 3; T.flee = 0; sfx.chime(2);
    } else if (zone === 'head') {
      pts = 9; good = clean = true;
      text = `إصابة في الرأس أسقطت ${name} في مكانه.` + lawful; T.state = 'down'; T.timer = 3; T.flee = 0; sfx.chime(2);
    } else if (zone === 'body') {
      // a broadhead through the belly/liver kills, but slowly: the animal runs, then falls
      pts = 5; good = true;
      text = `إصابة في الجوف: قاتلة لكنها بطيئة. جرى ${name} جريحاً ثم سقط بعد مسافة، وفي الواقع يُتتبّع أثر الدم.`
        + (A.halal ? ' ويحلّ إن وُجد ميتاً وليس فيه إلا أثر سهمك، ولم يقع في ماء، ولم يتغيّر (يُنتن).' + finish : '');
      wound(T.kind === 'deer' ? 4 : 2.5);
    } else if (zone === 'rear') {
      // a broadhead deep through the haunch cuts the big leg arteries: the animal runs further, then falls
      pts = 4; good = true;
      text = `إصابة في الفخذ قطعت العروق الكبيرة: جرى ${name} جريحاً ثم سقط بعد مسافة أطول.`
        + (A.halal ? ' ويحلّ إن وُجد ميتاً وليس فيه إلا أثر سهمك، ولم يقع في ماء، ولم يتغيّر (يُنتن).' + finish : '');
      wound(T.kind === 'deer' ? 5.5 : 3.5);
    } else {
      // a glancing hit on the side: the arrow cuts the skin but does not reach the body cavity
      pts = 1;
      text = `إصابة جانبية خدشت الجلد ولم تنفذ إلى الجوف، فهرب ${name}. صوّب على المقتل خلف الكتف.`; scare(3);
    }
    if (A.ruling) text += ' ' + A.ruling;
    history.push({ kind: T.kind, zone: hit.zone });
  } else {
    text = 'خطأ';
    if (T.obj && !SPECIAL.includes(T.kind) && hit.point) { // tell the archer where the arrow went
      const tp = T.obj.getWorldPosition(new THREE.Vector3()); if (A) tp.y += 0.3; else tp.y += 1.3;
      const dy = hit.point.y - tp.y, dx = hit.point.x - tp.x;
      if (hit.kind !== 'ground' && Math.abs(dy) < 5 && Math.abs(dx) < 10) text += ` · ${dy > 0 ? 'فوق' : 'تحت'} الهدف ${Math.abs(dy * 100).toFixed(0)} سم و${dx > 0 ? 'يمينه' : 'يساره'} ${Math.abs(dx * 100).toFixed(0)} سم`;
      else if (hit.kind === 'ground') text += -hit.point.z < T.dist - 1 ? ' · سقط السهم قبل الهدف: ارفع قوسك' : ' · تجاوز السهم الهدف: اخفض قوسك';
    }
    if (A && T.obj && hit.point.distanceTo(T.obj.getWorldPosition(new THREE.Vector3())) < 6 && T.state === 'alive') { text = `خطأ قريب: فزِع ${A.name} وهرب`; scare(2.5); }
    history.push({ kind: T.kind, miss: true });
  }
  if (extra.hit) { st.hits++; st.longestHit = Math.max(st.longestHit, shotDist); }
  if (clean) st.clean++;
  profiles.save();
  while (history.length > 40) history.shift();
  totalScore += pts;
  store.set('score', totalScore); store.set('history', history);
  $('scoreChip').textContent = totalScore;
  lessonRecord(pts, clean, extra);
  challengeRecord(pts);
  return { text, good, pts };
}

function coach(hit, f, drift) {
  const tips = [];
  const moving = S.motion !== 'static';
  const tof = f.s.t;
  if (moving && (hit.kind === 'ground' || hit.kind === 'lost')) {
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
  const spine = P.spineMatch(arrow(), S.drawWeight, bow());
  if (spine !== 'ok' && Math.abs(hit.dx ?? 0) > 0.05) {
    const off = Math.abs(Math.tan(P.paradoxYaw(bow(), arrow(), S.drawWeight, !!S.lefty) * DEG) * T.dist * 100).toFixed(0);
    tips.push(spine === 'weak'
      ? `هذا السهم ليّن (ضعيف الصلابة) على قوس ${S.drawWeight} رطلاً، فينثني حول المقبض أكثر من اللازم («مفارقة الرامي») ويخرج منحرفاً نحو ${off} سم على هذه المسافة. اختر سهماً أصلب أو قوساً أخف.`
      : `هذا السهم أصلب من اللازم لقوس ${S.drawWeight} رطلاً، فلا ينثني حول المقبض كما ينبغي («مفارقة الرامي») ويخرج منحرفاً نحو ${off} سم على هذه المسافة. اختر سهماً أليَن أو قوساً أقوى.`);
  }
  if (maxDrawFor(bow()) < 0.98) tips.push(`هذا القوس (${S.drawWeight} رطل) أقوى من طاقتك المريحة (${S.strength} رطل)، فلا تستطيع السحب الكامل. اختر قوساً أخف للتعلّم.`);
  const face = history.filter((h) => h.dx !== undefined && h.kind === T.kind && h.dist === S.distance).slice(-6);
  if (face.length >= 4) {
    const mx = face.reduce((s, h) => s + h.dx, 0) / face.length;
    const my = face.reduce((s, h) => s + h.dy, 0) / face.length;
    const spread = Math.sqrt(face.reduce((s, h) => s + (h.dx - mx) ** 2 + (h.dy - my) ** 2, 0) / face.length);
    const dSpread = Math.sqrt(face.reduce((s, h) => s + (h.draw - face[0].draw) ** 2, 0) / face.length);
    if (spread < 0.15 && Math.hypot(mx, my) > 0.15) tips.push(`تجمّعك ممتاز (${(spread * 100).toFixed(0)} سم)، لكن مركزه منزاح ${[my > 0.1 ? 'للأعلى' : my < -0.1 ? 'للأسفل' : '', Math.abs(mx) > 0.1 ? (mx > 0 ? 'لليمين' : 'لليسار') : ''].filter(Boolean).join(' و')}. المشكلة في نقطة التصويب لا في ثباتك.`);
    else if (dSpread > 0.05) tips.push('طول سحبك يتغيّر بين رمية وأخرى، وهذا أكبر سبب لتشتت السهام صعوداً ونزولاً. ثبّت نقطة الارتكاز.');
    else if (my < -0.2) tips.push('سهامك تقع تحت المركز باستمرار: ارفع زاوية القوس قليلاً.');
    else if (my > 0.2) tips.push('سهامك تقع فوق المركز باستمرار: اخفض زاوية القوس قليلاً.');
  }
  return tips.slice(0, 2).join(' ');
}

let shotBarTimer = 0;
function showReadout(res, rows, tip) {
  // full details stay in a side sheet that opens only on request
  const r = $('resultText');
  r.textContent = res.text;
  r.className = 'result ' + (res.good ? 'good' : res.pts === 0 ? 'bad' : '');
  $('shotStats').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('coachText').textContent = tip;
  // a slim line at the top edge that fades after a few seconds
  const val = (k) => rows.find((x) => x[0] === k)?.[1];
  const drift = val('انحراف الريح');
  const bits = [val('المسافة'), drift && !drift.startsWith('0 ') ? `ريح ${drift}` : null].filter(Boolean);
  $('shotResult').textContent = res.text;
  $('shotResult').className = res.good ? 'good' : res.pts === 0 ? 'bad' : '';
  $('shotMeta').textContent = bits.join(' · ');
  const firstTip = tr(tip || '').split(/(?<=[.:])\s/)[0];
  $('shotTip').textContent = firstTip.length > 110 ? firstTip.slice(0, 108) + '…' : firstTip;
  $('shotBar').hidden = false;
  clearTimeout(shotBarTimer);
  shotBarTimer = setTimeout(() => { $('shotBar').hidden = true; }, tip ? 7000 : 4500);
}
$('detailsBtn').addEventListener('click', () => { $('readout').hidden = false; $('shotBar').hidden = true; });
$('closeReadout').addEventListener('click', () => { $('readout').hidden = true; });

// ───────────────────────────── replay ─────────────────────────────
let replay = null;
/** The target's pose right now (moving faces, animals and birds). */
function targetPose() {
  const o = T.obj;
  return o ? { x: o.position.x, y: o.position.y, z: o.position.z, rx: o.rotation.x, ry: o.rotation.y, sp: T.lastSpeed || 0, fl: !!T.flying } : null;
}
function setTargetPose(q) {
  const o = T.obj; if (!o || !q) return;
  o.position.set(q.x, q.y, q.z); o.rotation.x = q.rx; o.rotation.y = q.ry;
  if (A) animate(A, clock, q.sp, q.fl);
}
// slow: one fifth of real speed. fast: real speed, sped up so no replay lasts over 3 s.
function startReplay() {
  if (!lastFlight || phase !== 'idle') return;
  const duration = lastFlight.path.length / 240;
  // speed from the settings; "auto" plays at least half speed, sped up so a long flight lasts about 4 s
  replay = { t: 0, speed: Math.min(2, Math.max(0.05, Number(S.replaySpeed) || 0.5)), live: targetPose(), same: lastFlight.obj === T.obj }; // the target is posed only if it is still the one that was shot at
  if (replay.same) setTargetPose(lastFlight.tpath?.[0]);
  camera.position.copy(EYE); // the chase camera starts at the archer and glides after the arrow
  phase = 'replay';
  $('readout').hidden = true;
  flyingArrow.visible = true;
}
$('fastReplayBtn').addEventListener('click', () => startReplay());
function updateReplay(dt) {
  replay.t += dt * replay.speed * 240; // path is sampled every 1/240 s
  const i = Math.min(lastFlight.path.length - 1, Math.floor(replay.t));
  const p = lastFlight.path[i], n = lastFlight.path[Math.min(lastFlight.path.length - 1, i + 1)];
  flyingArrow.position.set(p.x, p.y, p.z);
  if (n !== p) flyingArrow.lookAt(n.x, n.y, n.z);
  const tp = lastFlight.tpath; // the target moves exactly as it did during the shot
  if (tp?.length && replay.same) setTargetPose(tp[Math.min(tp.length - 1, i)]);
  if (i >= lastFlight.path.length - 1) {
    replay.end = (replay.end || 0) + dt;
    if (replay.end > 1.4) { if (replay.same) setTargetPose(replay.live); phase = 'idle'; flyingArrow.visible = false; replay = null; }
  }
}

// ───────────────────────────── ghost trajectory ─────────────────────────────
function updateGhost() {
  const show = S.assist === 'beginner' && phase === 'drawing' && draw > 0.1;
  ghost.visible = show;
  if (!show) return;
  const L = P.launch(bow(), arrow(), draw, env());
  const w = currentWind();
  const params = P.flightParams(arrow(), { ...env(), wind: windWorld(w) });
  const { origin, dir } = aimNow();
  const r = P.simulate(origin, dir, L.speed, params, { dt: 1 / 120, sampleEvery: 3, maxTime: 12 });
  ghost.geometry.dispose();
  ghost.geometry = new THREE.BufferGeometry().setFromPoints(r.points.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
  ghost.computeLineDistances();
}

function aimNow() {
  if (arMode === 'cam') {
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    return { origin: { x: camera.position.x, y: camera.position.y - 0.1, z: camera.position.z }, dir: { x: d.x, y: d.y, z: d.z } };
  }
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
  if (arMode === 'xr') return;
  if (arMode === 'cam') {
    const v = $('arVideo'); if (v.paused) v.play().catch(() => {}); // some WebViews need a tap to start video
    pointerId = e.pointerId; lastX = e.clientX; lastY = e.clientY; el.setPointerCapture(e.pointerId); startDraw(); return;
  }
  pointerId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
  el.setPointerCapture(e.pointerId);
  startDraw();
});
el.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointerId) return;
  if (arMode === 'cam' && camAR.needsDragYaw) { // no gyroscope or compass: aim left/right with the finger
    camAR.dragYaw -= (e.clientX - lastX) * 0.12; lastX = e.clientX; lastY = e.clientY; return;
  }
  if (arMode) return;
  if (motionAim()) { lastX = e.clientX; lastY = e.clientY; return; } // aiming with the phone itself
  const k = 0.07 * (camera.fov / 60);
  yaw += (e.clientX - lastX) * k;
  pitch -= (e.clientY - lastY) * k;
  pitch = Math.max(-25, Math.min(60, pitch));
  if (!mech.freeYaw) yaw = Math.max(-80, Math.min(80, yaw));
  lastX = e.clientX; lastY = e.clientY;
});
const endPointer = (e) => {
  if (e.pointerId !== pointerId) return;
  pointerId = null;
  if (arMode === 'cam') { const { origin, dir } = aimNow(); releaseShot(origin, dir); } else releaseShot();
};
el.addEventListener('pointerup', endPointer);
el.addEventListener('pointercancel', endPointer);

const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('select,input')) return;
  sfx.unlock();
  if (e.code === 'Space' && !e.repeat) { e.preventDefault(); startDraw(); }
  if (e.code === 'KeyR' && !e.repeat) startReplay();
  keys.add(e.code);
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space') releaseShot();
});

// ───────────────────────────── UI ─────────────────────────────
const VIEW_NAMES = { fp: 'منظور: أول', tp: 'منظور: ثالث', arrow: 'منظور: السهم' };
$('viewBtn').textContent = VIEW_NAMES[view];
function setView(v) { view = v; $('viewBtn').textContent = VIEW_NAMES[view]; store.set('view', view); }
$('viewBtn').addEventListener('click', () => setView(view === 'fp' ? 'tp' : view === 'tp' ? 'arrow' : 'fp'));
$('settingsBtn').addEventListener('click', () => { $('settings').hidden = false; });
$('closeSettings').addEventListener('click', () => { $('settings').hidden = true; });
$('resetStats').addEventListener('click', () => {
  history.length = 0; totalScore = 0; store.set('history', history); store.set('score', 0);
  $('scoreChip').textContent = '0';
});

for (const [id, b] of Object.entries(P.BOWS)) $('bowSel').add(new Option(isAr ? `${b.name} — ${b.en}` : b.en, id));
for (const [id, a] of Object.entries(P.ARROWS)) $('arrowSel').add(new Option(isAr ? `${a.name} (${Math.round(a.mass * 1000)} غ)` : `${a.en} (${Math.round(a.mass * 1000)} g)`, id));
function lockedText(key) {
  if (isAr) return ` (مقفل: ${unlockLabel(key)})`;
  const l = LESSONS.find((x) => x.key === key);
  return l ? ` (locked: ${tr(l.tier.name)} ${l.n}: ${tr(l.title)})` : ' (locked)';
}

const syncers = [];
const syncControls = () => syncers.forEach((f) => f());
function bindRange(inId, outId, key, parse = Number) {
  const i = $(inId);
  syncers.push(() => { i.value = S[key]; $(outId).textContent = S[key]; });
  i.value = S[key];
  $(outId).textContent = S[key];
  i.addEventListener('input', () => { S[key] = parse(i.value); $(outId).textContent = S[key]; save(key); onSettings(key); });
}
function bindSelect(id, key, parse = (v) => v) {
  const s = $(id);
  syncers.push(() => { s.value = String(S[key]); });
  s.value = String(S[key]);
  s.addEventListener('change', () => { S[key] = parse(s.value); save(key); onSettings(key); });
}
function bindCheck(id, key) {
  const c = $(id); c.checked = S[key];
  syncers.push(() => { c.checked = S[key]; });
  c.addEventListener('change', () => { S[key] = c.checked; save(key); onSettings(key); });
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
bindCheck('goldenIn', 'golden');
bindCheck('pipIn', 'pip');
bindCheck('tasmiyaIn', 'tasmiya');
bindSelect('backstopSel', 'backstop', Number);
bindSelect('powerSel', 'power');
bindSelect('lookSel', 'look');
if (!VENUES[S.venue]) S.venue = 'open';
bindSelect('venueSel', 'venue');
if (!(Number(S.replaySpeed) > 0)) S.replaySpeed = 0.5; // older saved value ('auto' etc.)
bindRange('replaySpeedIn', 'replaySpeedOut', 'replaySpeed');
bindCheck('leftyIn', 'lefty');
if (S.tiltLetdown === undefined) S.tiltLetdown = true;
bindCheck('tiltIn', 'tiltLetdown');
if (!matchMedia('(pointer: coarse)').matches) $('tiltIn').closest('label').hidden = true;
bindCheck('aimMotionIn', 'aimMotion');
if (!matchMedia('(pointer: coarse)').matches) $('aimMotionIn').closest('label').hidden = true;
$('aimMotionIn').addEventListener('change', async (e) => { // iPhone asks permission for the motion sensors
  if (e.target.checked && !(await requestMotionPermission())) { e.target.checked = false; S.aimMotion = false; save('aimMotion'); showToast(isAr ? 'لم يُسمح بحساسات الحركة' : 'Motion sensors were not allowed'); }
});
bindSelect('arPlaceSel', 'arPlace');
bindRange('ceilIn', 'ceilOut', 'ceiling');
bindRange('roomIn', 'roomOut', 'roomWidth');
bindRange('strIn', 'strOut', 'strength');

function onSettings(key) {
  if (key === 'venue') applyVenue();
  if (key === 'bow') {
    const b = P.BOWS[S.bow];
    S.arrow = b.arrow; S.drawWeight = b.drawWeight;
    $('arrowSel').value = S.arrow; $('dwIn').value = S.drawWeight; $('dwOut').textContent = S.drawWeight;
    save(); lastDrawBuilt = -1;
  }
  if (['target', 'distance', 'motion'].includes(key)) resetTarget();
  if (key === 'golden') lastDrawBuilt = -1;
  if (['backstop', 'arPlace', 'ceiling', 'roomWidth'].includes(key)) buildBackstop();
  if (key === 'power') applyPower(true);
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
  $('letdownBtn').hidden = phase !== 'drawing';
}

// Let down: ease the string back without shooting (button with a second finger, Esc, or right-click)
function cancelDraw() {
  if (phase !== 'drawing') return;
  phase = 'idle'; draw = 0; hold = 0; pointerId = null;
  showToast('أرخيت الوتر دون إطلاق');
  updateDrawUI();
}
// Phones: turning the phone about 90° while drawing (portrait ⇄ landscape) lets down.
// Windows and other computers have no tilt sensor, so nothing changes there.
const COARSE = matchMedia('(pointer: coarse)').matches;
let flatSince = 0, turnRef = null;
// Aim by moving the phone: while drawing, turning and tilting the phone turns and tilts the bow.
// The aim at the moment you start drawing is the centre; it uses the back camera's direction, so
// portrait and landscape both work.
const motionAim = () => COARSE && S.aimMotion && !arMode && phase === 'drawing';
let mRef = null, mHead = 0, mElev = 0;
if (COARSE) addEventListener('deviceorientation', (e) => {
  if (e.alpha == null) return;
  const a = e.alpha * DEG, b = e.beta * DEG, g = e.gamma * DEG;
  const x = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
  const y = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  const z = -Math.cos(b) * Math.cos(g);
  mHead = Math.atan2(x, y) / DEG; mElev = Math.asin(Math.max(-1, Math.min(1, z))) / DEG;
  if (!motionAim()) { mRef = null; return; }
  if (!mRef) { mRef = { h: mHead, e: mElev, yaw, pitch }; return; }
  let dh = mHead - mRef.h; dh = ((dh + 540) % 360) - 180;
  yaw = yaw + ((mRef.yaw + dh) - yaw) * 0.5; // light smoothing against sensor jitter
  pitch = pitch + ((mRef.pitch + (mElev - mRef.e)) - pitch) * 0.5;
  pitch = Math.max(-25, Math.min(60, pitch));
  if (!mech.freeYaw) yaw = Math.max(-80, Math.min(80, yaw));
});
if (COARSE) addEventListener('deviceorientation', (e) => {
  // let down by turning the phone about 90° (portrait ⇄ landscape) while drawing
  if (!S.tiltLetdown || phase !== 'drawing' || e.beta == null) { flatSince = 0; turnRef = null; return; }
  const b = e.beta * DEG, g = (e.gamma || 0) * DEG;
  const gx = Math.cos(b) * Math.sin(g), gy = Math.sin(b); // gravity in the screen plane
  if (Math.hypot(gx, gy) < 0.5) { flatSince = 0; return; } // lying flat: the roll is meaningless
  const roll = Math.atan2(gx, gy) / DEG;
  if (turnRef == null) { turnRef = roll; return; }
  const d = Math.abs(((roll - turnRef + 540) % 360) - 180);
  if (d < 60) { flatSince = 0; return; }
  const now = performance.now();
  if (!flatSince) flatSince = now;
  else if (now - flatSince > 250) { flatSince = 0; turnRef = null; cancelDraw(); }
});
$('letdownBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); cancelDraw(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && phase === 'drawing') { e.preventDefault(); cancelDraw(); } });
// right-click lets down on a computer; on a phone a long press fires contextmenu too, and that must not cancel the draw
addEventListener('contextmenu', (e) => { if (phase !== 'drawing') return; e.preventDefault(); if (!COARSE && e.pointerType !== 'touch' && e.button === 2) cancelDraw(); });

function updateHUD() {
  const w = currentWind();
  $('windText').textContent = mech.hideWind ? '؟' : `${w.speed.toFixed(1)} م/ث`;
  $('windArrow').style.visibility = mech.hideWind ? 'hidden' : 'visible';
  sfx.wind(arMode ? 0 : w.speed);
  $('windArrow').parentNode.style.transform = `rotate(${w.from + 180 - yaw}deg)`;
  if (T.obj) {
    let d = Math.hypot(T.obj.position.x, T.obj.position.z);
    if (arMode) { // from where you stand now to the target
      const c = new THREE.Vector3(), t = new THREE.Vector3();
      (arMode === 'xr' ? renderer.xr.getCamera() : camera).getWorldPosition(c); T.obj.getWorldPosition(t);
      d = Math.hypot(t.x - c.x, t.z - c.z);
    }
    $('distChip').textContent = mech.hideDistance ? '؟ م' : `${d.toFixed(0)} م`;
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

// ───────────────────────────── lessons, ranks and rewards ─────────────────────────────
let lesson = null; // { L, shots, total, clean, hits, reach, split, best, impacts, saved, deadline }
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const DEFAULT_SETUP = { motion: 'static', targetSpeed: 3, windSpeed: 0, windFrom: 90, gust: false };

function atmosphere() {
  if (arMode) return;
  const dawn = mech.light === 'dawn';
  hemi.intensity = dawn ? 0.45 : 1.4;
  sun.intensity = dawn ? 0.3 : 1.6;
  scene.fog = new THREE.Fog(dawn ? '#3d4257' : '#d9d3c2', dawn ? 25 : 90, dawn ? 160 : (arena?.fogFar || 420));
  scene.background = dawn ? new THREE.Color('#2a3048') : SKY;
  if (skyDome) skyDome.visible = !dawn;
}

/** The venue's scenery (open field, castle, oasis). Lessons with their own arena, long ranges
 *  or hills and trees keep the open field so nothing changes their conditions. */
let venue = null, venueKind = null;
function applyVenue() {
  const hunt = lesson && ANIMALS[S.target] && S.venue === 'castle'; // hunting lessons are out in the open, not between castle walls
  const want = (hunt || mech.arena || mech.obstacles || mech.elevation || mech.archerHeight || T.dist > 160 || !VENUES[S.venue]) ? 'open' : S.venue;
  if (want === venueKind) return;
  if (venue) { venue.group.removeFromParent(); venue.group.traverse((o) => o.geometry?.dispose()); }
  venueKind = want; venue = buildVenue(want);
  targetRoot.add(venue.group);
  shrubs.visible = !venue.hideShrubs;
  groundMesh.material.color.set(venue.ground || '#ffffff');
}

/** Switch special mechanics on or off. Builds the arena after the target is placed. */
function applyMech(m) {
  if (arena) arena.group.removeFromParent();
  mech = m || {};
  resetTarget();
  arena = buildArena(mech, { distance: T.dist });
  targetRoot.add(arena.group);
  applyVenue();
  markers.visible = !mech.hideDistance;
  Object.assign(rider, { x: 0, dir: 1, speed: mech.archerMove?.speed || 0, span: mech.archerMove?.span || 0 });
  if (!mech.freeYaw) yaw = Math.max(-80, Math.min(80, yaw));
  atmosphere();
}

function updateArcherPose(dt) {
  if (rider.speed && phase !== 'replay') {
    rider.x += rider.dir * rider.speed * dt;
    if (Math.abs(rider.x) > rider.span) { rider.x = Math.sign(rider.x) * rider.span; rider.dir *= -1; }
  }
  const lift = (mech.archerHeight || 0) + (mech.kneel ? -0.45 : 0) + (mech.arena === 'horse' ? 0.7 : 0);
  SHOT_ORIGIN.x = rider.x; SHOT_ORIGIN.y = 1.5 + lift;
  EYE.set(rider.x, 1.62 + lift, 0);
  archer.position.set(rider.x, lift, 0);
  archerRig.setSeated(mech.arena === 'horse');
  archerRig.setQuiver(Math.min(6, quiverCount() - (phase === 'drawing' || (phase === 'flying' && !freeQuiver()) ? 1 : 0)));
  if (arena) arena.update(rider.x, rider.dir, clock, view !== 'fp');
  if (mech.arena === 'horse') { archer.position.y = lift + (arena?.bob || 0); archerRig.setRideDir(rider.dir); } // the rider rises with the gait (visual only)
}

// ── master mode: after the whole plan, every lesson again under harder conditions
let masterMode = store.get('master', false);
const masterOpen = () => DEV || allDone(prof());
const FIXED_RANGE = ['flight', 'endwall', 'gwan', 'clout'];
function hardenSetup(su, m = {}) {
  const h = { ...su };
  if (h.target === 'flight') { h.windSpeed = Math.max(0, (h.windSpeed || 0) - 1); h.windFrom = 0; return h; } // a light headwind, not a helping tailwind
  const horse = m.arena === 'horse';
  if (h.distance && !FIXED_RANGE.includes(h.target) && !horse) h.distance = Math.round(h.distance * 1.25);
  h.windSpeed = Math.round(((h.windSpeed || 0) + 2.5) * 10) / 10; h.gust = true;
  if (h.targetSpeed) h.targetSpeed = Math.round(Math.min(h.targetSpeed * 1.3, h.targetSpeed + 2) * 10) / 10;
  if (!FIXED_RANGE.includes(h.target) && !h.assist && !horse) h.assist = 'expert';
  return h;
}
function hardenMech(m = {}) {
  const h = { ...m };
  if (h.timeLimit) h.timeLimit = Math.max(Math.round(h.timeLimit * 0.8), Math.ceil(h.timeLimit * 0.9)); // never below a fair draw time
  if (h.distRange) h.distRange = h.distRange.map((d) => Math.round(d * 1.2));
  if (h.perShot?.dist) h.perShot = { ...h.perShot, dist: h.perShot.dist.map((d) => Math.round(d * 1.2)) };
  if (h.fleeAfter) h.fleeAfter = Math.max(2, h.fleeAfter - 1);
  return h;
}

function tierUnlocked(t) { if (DEV || (masterMode && masterOpen())) return true; const i = TIERS.indexOf(t); return i === 0 || tierDone(prof(), TIERS[i - 1]); }

function renderLessons() {
  const list = $('lessonList');
  list.textContent = '';
  const p = prof();
  if (masterOpen()) {
    const m = document.createElement('button');
    m.className = 'btn master-toggle' + (masterMode ? ' primary' : '');
    m.textContent = masterMode ? `وضع الأستاذ: مفعّل · ${masterStars(p)} نجمة` : 'وضع الأستاذ: الدروس كلها بشروط أصعب';
    m.addEventListener('click', () => { masterMode = !masterMode; store.set('master', masterMode); renderLessons(); });
    list.appendChild(m);
  } else if (masterMode) masterMode = false;
  const mm = masterMode && masterOpen();
  for (const t of TIERS) {
    const done = t.lessons.filter((l) => (mm ? masterPassed(p, l.key) : passed(p, l.key))).length;
    const head = document.createElement('div');
    head.className = 'tier-head';
    head.innerHTML = '<b></b><span></span>';
    head.querySelector('b').textContent = `${t.name}`;
    head.querySelector('span').textContent = tierUnlocked(t) ? `${done}/12 · لقبها: ${t.rank}` : `مقفلة: أتمّ ${TIERS[TIERS.indexOf(t) - 1].name} أولاً`;
    list.appendChild(head);
    if (!tierUnlocked(t)) continue;
    for (const L of t.lessons) {
      const b = document.createElement('button');
      b.className = 'lesson';
      b.disabled = !mm && !lessonUnlocked(p, L);
      b.innerHTML = '<span class="num"></span><span class="t"></span><span class="stars"></span>';
      b.querySelector('.num').textContent = L.n;
      b.querySelector('.t').textContent = L.title;
      b.querySelector('.stars').textContent = b.disabled ? 'مقفل' : starText((mm ? p.master : p.progress)[L.key] || 0);
      b.addEventListener('click', () => openLesson(L));
      list.appendChild(b);
    }
  }
}

/** Modal panel. buttons: [label, fn(inputValue), primary]. opts: { input, multiline, image, code }. */
function showPanel(title, body, buttons, opts = {}) {
  $('panelTitle').textContent = title;
  $('panelBody').textContent = body;
  const inp = $('panelInput'), area = $('panelArea'), img = $('panelImg');
  inp.hidden = !(opts.input && !opts.multiline);
  area.hidden = !(opts.code != null || (opts.input && opts.multiline));
  img.hidden = !opts.image;
  if (!inp.hidden) { inp.value = opts.input.value || ''; inp.placeholder = opts.input.placeholder || ''; }
  if (!area.hidden) { area.value = opts.code != null ? tr(opts.code) : (opts.input?.value ?? ''); area.readOnly = opts.code != null; area.placeholder = opts.input?.placeholder || ''; }
  if (opts.image) img.src = opts.image;
  const row = $('panelBtns');
  row.textContent = '';
  for (const [label, fn, primary, keepOpen] of buttons) {
    const b = document.createElement('button');
    b.className = 'btn' + (primary ? ' primary' : '');
    b.textContent = label;
    b.addEventListener('click', () => {
      const v = !inp.hidden ? inp.value : area.value;
      if (!keepOpen) $('panel').hidden = true;
      fn && fn(v, b);
    });
    row.appendChild(b);
  }
  $('panel').hidden = false;
  if (!inp.hidden) setTimeout(() => inp.focus(), 50);
}

function openLesson(L) {
  $('lessons').hidden = true;
  const mm = masterMode && masterOpen();
  showPanel(`${mm ? 'الأستاذ · ' : ''}${L.tier.name} ${L.n}: ${L.title}`, `${L.tip}\n\n${mm ? 'وضع الأستاذ: مسافة أبعد، وريح أقوى بهبّات، وهدف أسرع، ووقت أقصر، ولا مساعدة في التصويب.\n' : ''}الهدف: ${goalText(L)}.`, [['ابدأ', () => startLesson(L), true], ['رجوع', () => { renderLessons(); $('lessons').hidden = false; }]]);
}

function startLesson(L) {
  if (challenge) endChallenge(false);
  if (arMode === 'cam' && L.mech?.arena) leaveAR();
  const saved = lesson ? lesson.saved : { ...S };
  if (lesson?.viewBefore) setView(lesson.viewBefore);
  const mm = masterMode && masterOpen();
  lesson = { L, master: mm, shots: 0, total: 0, clean: 0, hits: 0, reach: 0, split: 0, best: 0, impacts: [], saved, deadline: null, timeUp: false };
  Object.assign(S, saved, DEFAULT_SETUP, { backstop: 0 }, mm ? // a wall chosen for free practice does not follow into a lesson
 hardenSetup(L.setup, L.mech) : L.setup);
  if (L.setup.bow && L.setup.drawWeight == null) S.drawWeight = P.BOWS[S.bow].drawWeight;
  if (L.setup.bow && !L.setup.arrow) S.arrow = P.BOWS[S.bow].arrow;
  syncControls();
  applyMech(mm ? hardenMech(L.mech) : L.mech || {});
  refreshSpecs();
  $('settings').hidden = true; $('readout').hidden = true; $('lessons').hidden = true;
  if (mech.arena === 'flight' && view !== 'arrow') { lesson.viewBefore = view; setView('arrow'); }
  updateLessonBar();
}

function updateLessonBar() {
  const bar = $('lessonBar');
  bar.hidden = !lesson && !challenge && !daily;
  if (daily) { $('lessonText').textContent = `التحدي اليومي #${daily.c.n} · سهم واحد · ${P.BOWS[daily.c.bow].name} · ${daily.c.distance} م`; document.body.classList.toggle('with-bar', true); return; }
  document.body.classList.toggle('with-bar', !bar.hidden);
  requestAnimationFrame(() => { if (!bar.hidden) document.body.style.setProperty('--bar-bottom', bar.getBoundingClientRect().bottom + 'px'); });
  if (challenge) {
    const n = challenge.shots.length, total = challenge.ps.reduce((a, b) => a + b, 0);
    const du = challenge.duel;
    if (du) { $('lessonText').textContent = isAr ? `${du.tour ? `السباق ${du.tour.round + 1}/4 · ` : ''}${du.m.ar} · السهم ${Math.min(n + 1, 6)}/6 · أنت ${total} · ${du.o.ar} ${du.os.reduce((a, b) => a + b, 0)}` : `${du.tour ? `Race ${du.tour.round + 1}/4 · ` : ''}${du.m.en} · arrow ${Math.min(n + 1, 6)}/6 · you ${total} · ${du.o.en} ${du.os.reduce((a, b) => a + b, 0)}`; return; }
    $('lessonText').textContent = `تحدٍّ: السهم ${Math.min(n + 1, CH.ARROWS_PER_ROUND)}/${CH.ARROWS_PER_ROUND} · المجموع ${total}` + (challenge.vs ? ` · خصمك ${challenge.vs.s}` : '');
    return;
  }
  if (!lesson) return;
  const { L, shots } = lesson;
  const v = metricValue(L, lesson);
  const metric = { avg: `المتوسط ${shots ? (lesson.total / shots).toFixed(1) : '—'}`, clean: `نظيفة ${lesson.clean}`, hits: `إصابات ${lesson.hits}`, reach: `بلغت النهاية ${lesson.reach}`, split: `شقّ ${lesson.split}`, distance: `أبعد رمية ${v ? v.toFixed(0) + ' م' : '—'}` }[L.goal.metric];
  $('lessonText').textContent = `${lesson.master ? 'الأستاذ · ' : ''}${L.tier.name} ${L.n}: ${L.title} · السهم ${Math.min(shots + 1, L.arrows)}/${L.arrows} · ${metric} (المطلوب ${L.goal.stars[0]})`;
}

function lessonRecord(pts, clean, extra) {
  if (!lesson) return;
  lesson.shots++; lesson.total += pts;
  if (clean) lesson.clean++;
  if (extra.hit) lesson.hits++;
  if (extra.reach) lesson.reach++;
  if (extra.split) lesson.split++;
  lesson.best = Math.max(lesson.best, extra.distance || 0);
  updateLessonBar();
  if (lesson.shots >= lesson.L.arrows) setTimeout(finishLesson, 1800);
}

function finishLesson() {
  if (!lesson || lesson.finished) return;
  lesson.finished = true;
  const { L } = lesson;
  const p = prof();
  const stars = starsFor(L, lesson);
  if (lesson.master) { finishMaster(L, stars, p); return; }
  const firstPass = stars > 0 && !passed(p, L.key);
  const wasAllDone = allDone(p);
  const tierWasDone = tierDone(p, L.tier);
  const rankBefore = rankOf(p).name, xpBefore = xpOf(p);
  if (stars > (p.progress[L.key] || 0)) { p.progress[L.key] = stars; profiles.save(); }
  const lines = [];
  const v = metricValue(L, lesson);
  lines.push(L.goal.metric === 'avg' ? `متوسطك ${v.toFixed(1)} من 10.` : L.goal.metric === 'distance' ? `أبعد رمياتك ${v.toFixed(0)} م.` : `نتيجتك ${v} من ${L.arrows}.`);
  const xpGain = xpOf(p) - xpBefore;
  if (xpGain > 0) lines.push(`+${xpGain} نقطة خبرة.`);
  if (firstPass) for (const u of newlyUnlocked(p, L.key)) lines.push(u.type === 'bow' ? `فُتح قوس جديد: ${P.BOWS[u.id].name}.` : 'فُتح «القوس الذهبي» في الإعدادات.');
  const rankAfter = rankOf(p).name;
  if (rankAfter !== rankBefore) lines.push(`رتبتك الجديدة: ${rankAfter}!`);
  if (!stars) lines.push(`المطلوب: ${goalText(L)}.`, L.tip);
  sfx.chime(stars);
  refreshBowLocks();
  const idx = LESSONS.indexOf(L), next = LESSONS[idx + 1];
  const btns = [];
  if (stars && !tierWasDone && tierDone(p, L.tier)) btns.push(['استلم شهادتك', () => certificateFor(L.tier), true]);
  if (stars && !wasAllDone && allDone(p)) btns.unshift(['الحفل الختامي', finale, true]);
  if (stars && next && lessonUnlocked(p, next)) btns.push([`التالي: ${next.title}`, () => startLesson(next), !btns.length]);
  btns.push(['أعد الدرس', () => startLesson(L), !stars]);
  btns.push(['إنهاء التدريب', exitLesson]);
  showPanel(stars ? `نجحت! ${starText(stars)}` : 'لم تنجح هذه المرة', lines.join('\n'), btns);
}

function finishMaster(L, stars, p) {
  const was = masterDone(p);
  if (stars > (p.master[L.key] || 0)) { p.master[L.key] = stars; profiles.save(); }
  const v = metricValue(L, lesson);
  const lines = [L.goal.metric === 'avg' ? `متوسطك ${v.toFixed(1)} من 10.` : L.goal.metric === 'distance' ? `أبعد رمياتك ${v.toFixed(0)} م.` : `نتيجتك ${v} من ${L.arrows}.`];
  lines.push(`نجوم الأستاذ: ${masterStars(p)} من ${LESSONS.length * 3}.`);
  if (!stars) lines.push(`المطلوب: ${goalText(L)}.`);
  sfx.chime(stars);
  const next = LESSONS[LESSONS.indexOf(L) + 1];
  const btns = [];
  if (stars && !was && masterDone(p)) btns.push(['شهادة الأستاذ', () => grandCertificate(true), true]);
  if (stars && next) btns.push([`التالي: ${next.title}`, () => startLesson(next), !btns.length]);
  btns.push(['أعد الدرس', () => startLesson(L), !stars]);
  btns.push(['إنهاء التدريب', exitLesson]);
  showPanel(stars ? `نجحت في وضع الأستاذ! ${starText(stars)}` : 'لم تنجح هذه المرة', lines.join('\n'), btns);
}

// ── the final ceremony: the whole plan is done
function finale() {
  sfx.chime(3); setTimeout(() => sfx.chime(2), 450); setTimeout(() => sfx.chime(3), 900);
  document.body.classList.add('finale'); setTimeout(() => document.body.classList.remove('finale'), 6000);
  const p = prof();
  showPanel('أتممت قوسر!', [
    `أتممت الدروس الستة والثلاثين كلها: التأسيس والاحتراف والأساطير، و${totalStars(p)} نجمة من ${LESSONS.length * 3}.`,
    'صرت من رماة قوسر الكاملين: تقرأ الريح، وتقدّر المسافة، وتصيب الهدف العابر، وتصيد على هدي الشريعة.',
    'فُتح لك «وضع الأستاذ»: الدروس كلها من جديد بمسافة أبعد وريح أقوى وهدف أسرع ولا مساعدة. اجمع نجومه لتنال شهادة الأستاذ.',
    'وأنت الآن معلّم: أرسل رمز تحدٍّ لأصدقائك من لوحة الشرف ودرّبهم.',
  ].map((x) => tr(x)).join('\n\n'), [
    ['الشهادة الكبرى', () => grandCertificate(false), true],
    ['ابدأ وضع الأستاذ', () => { masterMode = true; store.set('master', true); exitLesson(); renderLessons(); $('lessons').hidden = false; }],
    ['إغلاق', exitLesson],
  ]);
}

function grandCertificate(master, askedName) {
  const p = prof();
  if (!p.name && !askedName) {
    showPanel('ما اسمك؟', 'يُكتب على شهادتك وفي لوحة الشرف على هذا الجهاز فقط، ولا يُرسل إلى أي مكان.', [['متابعة', (v) => { if (v.trim()) profiles.rename(v); grandCertificate(master, true); }, true]], { input: { placeholder: 'اسمك' } });
    return;
  }
  const url = drawCertificate({
    name: p.name, rank: master ? 'أستاذ قوسر' : 'رامي قوسر الكامل', tierName: '',
    line: master ? 'قد اجتاز دروس قوسر كلها في وضع الأستاذ، فنال رتبة' : 'قد أتمّ خطة التدريب كاملة بمراحلها الثلاث، فنال رتبة',
    stars: master ? masterStars(p) : totalStars(p), xp: xpOf(p), date: new Date().toLocaleDateString(isAr ? 'ar' : 'en-GB'),
  });
  showPanel(master ? 'شهادة الأستاذ' : 'الشهادة الكبرى', 'احفظها أو شاركها.', [
    ['حفظ / مشاركة', () => saveImage(url, `qawsar-${master ? 'master' : 'complete'}.png`).catch(() => showToast('تعذّر الحفظ: اضغط مطوّلاً على الصورة')), true, true],
    ['إغلاق', null],
  ], { image: url });
}

function exitLesson() {
  if (!lesson) return;
  Object.assign(S, lesson.saved);
  if (lesson.viewBefore) setView(lesson.viewBefore);
  lesson = null;
  save(); syncControls(); applyMech({}); refreshSpecs(); updateLessonBar();
}

$('lessonsBtn').addEventListener('click', () => { renderLessons(); $('lessons').hidden = false; });
$('closeLessons').addEventListener('click', () => { $('lessons').hidden = true; });
$('exitLesson').addEventListener('click', () => { if (daily) endDaily(); else if (challenge) endChallenge(false); else exitLesson(); });
$('restartLesson').addEventListener('click', () => { if (phase === 'flying') return; if (challenge) startChallenge(challenge.vs); else if (lesson) startLesson(lesson.L); });

// ── bows that are still locked
function refreshBowLocks() {
  const p = prof();
  for (const opt of $('bowSel').options) {
    const b = P.BOWS[opt.value], ok = bowUnlocked(p, opt.value);
    opt.disabled = !ok && opt.value !== S.bow;
    opt.textContent = `${isAr ? `${b.name} — ` : ''}${b.en}${ok ? '' : lockedText(BOW_UNLOCKS[opt.value])}`;
  }
  $('goldenRow').hidden = !goldenOpen(p);
}

// ── certificates
function certificateFor(tier, askedName) {
  const p = prof();
  if (!p.name && !askedName) {
    showPanel('ما اسمك؟', 'يُكتب على شهادتك وفي لوحة الشرف على هذا الجهاز فقط، ولا يُرسل إلى أي مكان.', [['متابعة', (v) => { if (v.trim()) profiles.rename(v); certificateFor(tier, true); }, true]], { input: { placeholder: 'اسمك' } });
    return;
  }
  const url = drawCertificate({ name: p.name, rank: tier.rank, tierName: tier.name, stars: totalStars(p), xp: xpOf(p), date: new Date().toLocaleDateString(isAr ? 'ar' : 'en-GB') });
  showPanel(`شهادة ${tier.name}`, 'احفظها أو شاركها.', [
    ['حفظ / مشاركة', () => saveImage(url, `qawsar-${tier.id}.png`).catch(() => showToast('تعذّر الحفظ: اضغط مطوّلاً على الصورة')), true, true],
    ['إغلاق', null],
  ], { image: url });
}

// ── hall of fame (this device only)
function renderHall() {
  const p = prof(), st = p.stats;
  $('hallName').textContent = p.name || 'رامٍ بلا اسم';
  $('hallRank').textContent = `${rankOf(p).name} · ${xpOf(p)} نقطة خبرة · ${totalStars(p)} نجمة`;
  $('hallTiers').innerHTML = TIERS.map((t) => {
    const n = t.lessons.filter((l) => passed(p, l.key)).length;
    return `<div class="bar"><span>${t.name}</span><i style="width:${(n / 12) * 100}%"></i><b>${n}/12</b></div>`;
  }).join('');
  const acc = st.shots ? Math.round((st.hits / st.shots) * 100) : 0;
  const rec = [['الأسهم', st.shots], ['نسبة الإصابة', `${acc}%`], ['إصابات نظيفة', st.clean], ['أبعد إصابة', `${st.longestHit.toFixed(0)} م`], ['أبعد رمية مسافات', `${st.bestFlight.toFixed(0)} م`], ['أسهم مشقوقة', st.splits]];
  $('hallRecords').innerHTML = rec.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const certs = $('hallCerts'); certs.textContent = '';
  for (const t of TIERS) if (tierDone(p, t)) {
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = `شهادة ${t.name}`;
    b.addEventListener('click', () => certificateFor(t)); certs.appendChild(b);
  }
  for (const [ok, label, master] of [[allDone(p), 'الشهادة الكبرى', false], [masterDone(p), 'شهادة الأستاذ', true]]) if (ok) {
    const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = label;
    b.addEventListener('click', () => grandCertificate(master)); certs.appendChild(b);
  }
  if (!certs.children.length) certs.textContent = 'تظهر شهاداتك هنا عند إتمام كل مرحلة.';
  const rows = [...profiles.list].sort((a, b) => xpOf(b) - xpOf(a));
  const tb = $('hallTable'); tb.textContent = '';
  rows.forEach((q, i) => {
    const tr = document.createElement('tr');
    if (q.id === p.id) tr.className = 'me';
    for (const v of [i + 1, q.name || 'بلا اسم', rankOf(q).name, totalStars(q), xpOf(q)]) { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); }
    tr.addEventListener('click', () => { profiles.select(q.id); afterProfileChange(); });
    tb.appendChild(tr);
  });
}
function afterProfileChange() {
  if (lesson) exitLesson();
  if (!bowUnlocked(prof(), S.bow)) { S.bow = 'arabic'; S.arrow = P.BOWS.arabic.arrow; S.drawWeight = P.BOWS.arabic.drawWeight; save(); syncControls(); lastDrawBuilt = -1; }
  refreshBowLocks(); refreshSpecs(); renderHall();
}
$('hallBtn').addEventListener('click', () => { renderHall(); $('hall').hidden = false; });
$('closeHall').addEventListener('click', () => { $('hall').hidden = true; });
$('renameBtn').addEventListener('click', () => showPanel('تغيير الاسم', 'يبقى على هذا الجهاز فقط.', [['حفظ', (v) => { if (v.trim()) profiles.rename(v); renderHall(); }, true], ['إلغاء', null]], { input: { value: prof().name, placeholder: 'اسمك' } }));
$('newPlayerBtn').addEventListener('click', () => showPanel('لاعب جديد', 'لكل لاعب تقدّمه ونجومه وشهاداته على هذا الجهاز.', [['إضافة', (v) => { profiles.add(v || ''); afterProfileChange(); }, true], ['إلغاء', null]], { input: { placeholder: 'الاسم' } }));

// ── challenge codes
function startChallenge(vs) {
  if (arMode) { showToast('التحدّي يُلعب في الميدان العادي، لا في الواقع المعزز'); return; }
  if (lesson) exitLesson();
  const saved = challenge ? challenge.saved : { ...S }; // restarting keeps the original settings
  if (vs?.cb) { // the challenger's own bow from the bow lab
    P.BOWS.vsCustom = { release: 'fingers', humidity: 0, heat: 0, ...vs.cb, name: 'قوس المتحدّي', en: "Challenger's bow", drawWeight: vs.dw, arrow: 'vsCustom' };
    P.ARROWS.vsCustom = vs.ca;
    if (![...$('bowSel').options].some((o) => o.value === 'vsCustom')) $('bowSel').add(new Option(isAr ? 'قوس المتحدّي' : "Challenger's bow", 'vsCustom'));
    if (![...$('arrowSel').options].some((o) => o.value === 'vsCustom')) $('arrowSel').add(new Option(isAr ? 'سهم المتحدّي' : "Challenger's arrow", 'vsCustom'));
  }
  if (vs) Object.assign(S, { bow: vs.cb ? 'vsCustom' : vs.bow, drawWeight: vs.dw, arrow: vs.ca ? 'vsCustom' : vs.arrow, target: vs.tg, distance: vs.d, windSpeed: vs.windSpeed, windFrom: vs.windFrom, gust: vs.gust, temperature: vs.T, humidity: vs.H, altitude: vs.A });
  Object.assign(S, { motion: 'static', backstop: 0 });
  if (!isFace(S.target)) S.target = 'face';
  syncControls(); applyMech({}); refreshSpecs();
  challenge = {
    saved, vs, shots: [], ps: [], t0: clock,
    cfg: { v: 2, lf: !!S.lefty, n: prof().name || '', bow: P.BOWS[S.bow].custom || S.bow === 'vsCustom' ? 'custom' : S.bow, dw: S.drawWeight, arrow: S.arrow, tg: S.target, d: S.distance, windSpeed: S.windSpeed, windFrom: S.windFrom, gust: !!S.gust, T: S.temperature, H: S.humidity, A: S.altitude, ...(P.BOWS[S.bow].custom || S.bow === 'vsCustom' ? CH.customForCode(P.BOWS[S.bow], P.ARROWS[S.arrow]) : {}) },
  };
  $('hall').hidden = true; $('readout').hidden = true;
  updateLessonBar();
  showToast(vs ? `تحدّي ${vs.n || 'صديقك'}: ${vs.s} نقطة. ستة أسهم!` : 'ستة أسهم. يُسجَّل كل سهم في الرمز');
}
// ───────────────────────────── duels and the archery race ─────────────────────────────
const duelStats = () => ({ wins: 0, losses: 0, medals: 0, beaten: 0, ...store.get('duel', {}) });
const oppName = (o) => (isAr ? o.ar : o.en);
function openDuels() {
  $('menu').hidden = true;
  if (arMode) { showToast(isAr ? 'المبارزة تُلعب في الميدان العادي' : 'Duels are played on the normal range'); return; }
  const st = duelStats(), ar = isAr, nt = DU.nextTitle(st.wins);
  const body = (ar
    ? `لقبك: ${DU.titleOf(st.wins, true)} · انتصارات ${st.wins} · خسارات ${st.losses} · أوسمة السباق ${st.medals}${nt ? `\nاللقب التالي «${nt[1]}» بعد ${nt[0] - st.wins === 1 ? 'انتصار واحد' : `${nt[0] - st.wins} انتصارات`}.` : ''}\n\nستة أسهم لكل منكما بالتناوب، والأعلى مجموعاً يفوز. لا رهان ولا مال: الجائزة لقب ووسام، كالسَّبَق المشروع في الرماية.\nالمبارزة: اختر خصماً تغلّبت على من قبله.\nسباق الرماية: أربع جولات متتالية، تخرج إن خسرت جولة، ومن يُتمّها ينال وسام السباق.`
    : `Title: ${DU.titleOf(st.wins, false)} · wins ${st.wins} · losses ${st.losses} · race medals ${st.medals}${nt ? `\nNext title "${nt[2]}" after ${nt[0] - st.wins} more wins.` : ''}\n\nSix arrows each, in turn; the higher total wins. No wagers and no money: the prize is a title and a medal.\nDuel: pick an opponent once you have beaten the one before.\nArchery race: four rounds in a row; lose one and you are out; finish it for a race medal.`);
  const btns = [[ar ? 'سباق الرماية (4 جولات)' : 'Archery race (4 rounds)', () => pickMode((m) => startDuel(DU.raceBracket(st.beaten)[0], m, { round: 0, ids: DU.raceBracket(st.beaten) })), true]];
  DU.OPPONENTS.forEach((o, i) => {
    if (i > st.beaten) return;
    btns.push([`${oppName(o)} · ${o.d} ${ar ? 'م' : 'm'}${i < st.beaten ? ' ✓' : ''}`, () => pickMode((m) => startDuel(o.id, m, null))]);
  });
  btns.push([ar ? 'إغلاق' : 'Close', null]);
  showPanel(ar ? 'المبارزة وسباق الرماية' : 'Duels & archery race', body, btns);
}
function pickMode(go) {
  const st = duelStats(), ar = isAr;
  const btns = DU.MODES.map((m) => {
    const open = st.wins >= m.need;
    return [open ? (ar ? m.ar : m.en) : `🔒 ${ar ? m.ar : m.en} (${ar ? `بعد ${m.need} انتصارات` : `after ${m.need} wins`})`, open ? () => go(m.id) : () => pickMode(go), m.need === 0];
  });
  showPanel(ar ? 'اختر الميدان' : 'Choose the range', ar ? 'كل ميدان مهارة: الريح العاصفة تعلّم قراءة الريح، والهدف المتحرك يعلّم التقدير أمام الهدف، والفرس يعلّم الرمي وأنت تعدو.' : 'Each range is a skill: the gale teaches reading wind, the moving target teaches leading, the horse teaches shooting at a gallop.', [...btns, [ar ? 'رجوع' : 'Back', openDuels]]);
}
function startDuel(oppId, modeId, tour) {
  const o = DU.OPPONENTS.find((x) => x.id === oppId), m = DU.MODES.find((x) => x.id === modeId);
  startChallenge(null);
  if (!challenge) return;
  Object.assign(S, { distance: o.d, ...m.setup });
  syncControls(); applyMech(m.mech || {}); refreshSpecs(); quiverLeft = END_ARROWS;
  challenge.duel = { o, m, tour, os: [] };
  updateLessonBar();
  showToast(isAr ? `${tour ? `سباق الرماية · الجولة ${tour.round + 1}/4 · ` : ''}مبارزة ${o.ar} على ${S.distance} م. ابدأ أنت.` : `${tour ? `Race round ${tour.round + 1}/4 · ` : ''}Duel with ${o.en} at ${S.distance} m. You shoot first.`);
}
function duelArrow() {
  const d = challenge.duel, v = DU.oppArrow(d.o, d.m);
  d.os.push(v);
  setTimeout(() => showToast(isAr ? `${d.o.ar} يرمي… ${v ? `${v} نقاط` : 'أخطأ!'}` : `${d.o.en} shoots… ${v ? `${v} points` : 'a miss!'}`), 1700);
}
function endDuel(c) {
  const d = c.duel, me = c.ps.reduce((a, b) => a + b, 0), him = d.os.reduce((a, b) => a + b, 0);
  const st = duelStats(), ar = isAr, won = me > him, tie = me === him;
  if (won) { st.wins++; const i = DU.OPPONENTS.indexOf(d.o); if (i >= st.beaten) st.beaten = Math.min(DU.OPPONENTS.length - 1, i + 1); }
  else if (!tie) st.losses++;
  const before = DU.titleOf(st.wins - (won ? 1 : 0), ar), after = DU.titleOf(st.wins, ar);
  let title = won ? (ar ? 'فزت!' : 'You won!') : tie ? (ar ? 'تعادل' : 'A tie') : (ar ? 'فاز خصمك' : 'Your opponent won');
  const lines = [ar ? `أنت ${me} · ${d.o.ar} ${him}` : `You ${me} · ${d.o.en} ${him}`, ar ? `سهامك: ${c.ps.join('، ')}\nسهامه: ${d.os.join('، ')}` : `Yours: ${c.ps.join(', ')}\nTheirs: ${d.os.join(', ')}`];
  if (before !== after) lines.push(ar ? `🏅 لقب جديد: ${after}` : `🏅 New title: ${after}`);
  const btns = [];
  if (d.tour) {
    if (won && d.tour.round === 3) { st.medals++; title = ar ? 'أتممت سباق الرماية!' : 'You finished the archery race!'; lines.push(ar ? `🥇 نلت وسام السباق (${st.medals}).` : `🥇 Race medal earned (${st.medals}).`); }
    else if (won) { const t = { ...d.tour, round: d.tour.round + 1 }; btns.push([ar ? `الجولة ${t.round + 1}: ${DU.OPPONENTS.find((x) => x.id === t.ids[t.round]).ar}` : `Round ${t.round + 1}`, () => startDuel(t.ids[t.round], d.m.id, t), true]); }
    else if (tie) btns.push([ar ? 'رمية فاصلة: أعد الجولة' : 'Shoot-off: replay the round', () => startDuel(d.o.id, d.m.id, d.tour), true]);
    else lines.push(ar ? 'خرجت من السباق هذه المرة. تدرّب وعُد.' : 'You are out of this race. Train and come back.');
  } else btns.push([ar ? 'مبارزة أخرى' : 'Another duel', openDuels, true]);
  store.set('duel', st);
  sfx.chime(won ? 3 : tie ? 1 : 0);
  showPanel(title, lines.join('\n'), [...btns, [ar ? 'إغلاق' : 'Close', null]]);
}
$('duelBtn').addEventListener('click', openDuels);

function challengeRecord(pts) {
  if (!challenge) return;
  challenge.ps.push(pts);
  if (challenge.duel) duelArrow();
  updateLessonBar();
  if (challenge.ps.length >= CH.ARROWS_PER_ROUND) setTimeout(() => endChallenge(true), 1500);
}
function endChallenge(completed) {
  const c = challenge;
  if (!c) return;
  challenge = null;
  Object.assign(S, c.saved); save(); syncControls(); applyMech({}); refreshSpecs(); updateLessonBar();
  if (!completed) return;
  if (c.duel) { endDuel(c); return; }
  const cfg = { ...c.cfg, shots: c.shots, ps: c.ps, s: c.ps.reduce((a, b) => a + b, 0) };
  const code = CH.encode(cfg);
  const check = CH.verify(cfg);
  let body = `مجموعك ${cfg.s} من 60.`;
  if (c.vs) body += cfg.s > c.vs.s ? ` فزت على ${c.vs.n || 'صديقك'} (${c.vs.s})!` : cfg.s === c.vs.s ? ' تعادل!' : ` ${c.vs.n || 'صديقك'} متقدّم عليك (${c.vs.s}).`;
  body += check.ok ? '\nأرسل هذا الرمز لصديقك: جهازه سيعيد رمياتك بالفيزياء نفسها ويتأكد منها.' : '\nتنبيه: لم يتطابق التحقق الداخلي من الرمز.';
  showPanel('انتهى التحدّي', body, [
    ['نسخ الرمز', (v, btn) => copyText(code, btn), true, true],
    ['مشاركة', () => shareText(`تحدّاني في قوسر! مجموعي ${cfg.s} من 60.\n${code}`), false, true],
    ['إغلاق', null],
  ], { code });
}
async function copyText(text, btn) {
  text = tr(text);
  try { await navigator.clipboard.writeText(text); btn.textContent = 'نُسخ ✓'; }
  catch { const a = $('panelArea'); a.focus(); a.select(); btn.textContent = 'انسخ المحدَّد'; }
}
async function shareText(text) {
  text = tr(text);
  const cap = window.Capacitor;
  try {
    if (cap?.isNativePlatform?.() && cap.Plugins?.Share) await cap.Plugins.Share.share({ text });
    else if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); showToast('نُسخ النص، الصقه حيث تريد'); }
  } catch { /* cancelled */ }
}
$('challengeBtn').addEventListener('click', () => startChallenge(null));
$('verifyBtn').addEventListener('click', () => showPanel('رمز تحدٍّ', 'الصق الرمز الذي وصلك.', [['تحقّق', (v) => {
  let cfg;
  try { cfg = CH.decode(v); } catch { showPanel('رمز غير صالح', 'تأكد أنك نسخت الرمز كاملاً، ويبدأ بـ QWS1.', [['حسناً', null, true]]); return; }
  const r = CH.verify(cfg);
  const who = cfg.n || 'رامٍ مجهول';
  if (!r.ok) { showPanel('النتيجة غير مطابقة', `أعاد جهازك رميات ${who} فكان المجموع ${r.total}، لا ${cfg.s} كما يدّعي الرمز.`, [['حسناً', null, true]]); return; }
  showPanel('رمز صحيح ✓', `أعاد جهازك الرميات الست فتأكدت النتيجة: ${who} سجّل ${cfg.s} من 60 بـ${(cfg.cb ? (isAr ? 'قوس مخصّص' : 'a custom bow') : P.BOWS[cfg.bow].name)} على ${cfg.d} م، والريح ${cfg.windSpeed} م/ث.`, [['اقبل التحدّي', () => startChallenge(cfg), true], ['إغلاق', null]]);
}, true], ['إلغاء', null]], { input: { placeholder: 'QWS1....' }, multiline: true }));

// ───────────────────────────── daily challenge ─────────────────────────────
let daily = null; // { c, saved, shot }
const SITE = 'https://abdulrahmanahmedelabed-prog.github.io/Qawsar/play/#daily';
function dailyCard(r) {
  return `قوسر · التحدي اليومي #${r.n}\n🎯 ${r.pts}/10 · ${r.dist} م · ريح ${r.ws} م/ث\n${r.bowName}${r.drift ? ` · انحراف الريح ${r.drift}` : ''}\n${SITE}`;
}
function hm(ms) { const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000); return `${h} س ${m} د`; }
function openDaily() {
  if (arMode) { showToast('التحدي اليومي يُلعب في الميدان العادي'); return; }
  const n = dayNumber(), c = dailyConditions(n), done = store.get('daily', null);
  if (done && done.n === n) {
    showPanel(`التحدي اليومي #${n}`, `نتيجتك اليوم: ${done.pts} من 10.\nالتحدي التالي بعد ${hm(msUntilNext())}.`, [
      ['مشاركة النتيجة', () => shareText(dailyCard(done)), true, true],
      ['نسخ', (v, btn) => copyText(dailyCard(done), btn), false, true],
      ['إغلاق', null],
    ], { code: dailyCard(done) });
    return;
  }
  const from = { 90: 'من اليمين', 270: 'من اليسار', 0: 'في الوجه', 180: 'من الخلف', 45: 'من الأمام يميناً', 315: 'من الأمام يساراً', 135: 'من الخلف يميناً', 225: 'من الخلف يساراً' }[c.windFrom];
  showPanel(`التحدي اليومي #${n}`, `الظروف نفسها لكل الرماة حول العالم اليوم:\n${P.BOWS[c.bow].name} · ${c.target === 'qirtas' ? 'القرطاس' : 'هدف أولمبي'} على ${c.distance} م\nالريح ${c.windSpeed} م/ث ${from}${c.gust ? '، متقلّبة' : ''} · ${c.temperature}°م\n\nلديك سهم واحد فقط. خذ وقتك.`, [
    ['ابدأ', () => startDaily(c), true], ['ليس الآن', null],
  ]);
}
function startDaily(c) {
  if (lesson) exitLesson();
  if (challenge) endChallenge(false);
  const saved = { ...S };
  const b = P.BOWS[c.bow];
  Object.assign(S, { bow: c.bow, drawWeight: b.drawWeight, arrow: b.arrow, strength: Math.max(S.strength, b.drawWeight), target: c.target, distance: c.distance,
    motion: 'static', backstop: 0, windSpeed: c.windSpeed, windFrom: c.windFrom, gust: c.gust, temperature: c.temperature, humidity: c.humidity, altitude: 0 });
  daily = { c, saved, shot: false };
  syncControls(); applyMech({}); refreshSpecs(); lastDrawBuilt = -1;
  $('settings').hidden = true; $('readout').hidden = true;
  updateLessonBar();
}
function dailyShot(res, hit, f, drift, dist) {
  daily.shot = true;
  const r = { n: daily.c.n, pts: res.pts, dist: daily.c.distance, ws: daily.c.windSpeed, bowName: P.BOWS[daily.c.bow].name,
    drift: Math.abs(drift) > 0.01 ? `${(Math.abs(drift) * 100).toFixed(0)} سم` : '' };
  store.set('daily', r);
  setTimeout(() => {
    endDaily();
    showPanel(res.pts >= 9 ? 'رمية رائعة!' : res.pts > 0 ? 'أصبت!' : 'أخطأت اليوم', `التحدي اليومي #${r.n}: ${r.pts} من 10.\nشارك نتيجتك، وعُد غداً لتحدٍّ جديد بعد ${hm(msUntilNext())}.`, [
      ['مشاركة النتيجة', () => shareText(dailyCard(r)), true, true],
      ['نسخ', (v, btn) => copyText(dailyCard(r), btn), false, true],
      ['إغلاق', null],
    ], { code: dailyCard(r) });
  }, 1600);
}
function endDaily() {
  if (!daily) return;
  Object.assign(S, daily.saved);
  daily = null;
  save(); syncControls(); applyMech({}); refreshSpecs(); lastDrawBuilt = -1;
  document.body.classList.remove('with-bar'); updateLessonBar();
}
$('dailyBtn').addEventListener('click', openDaily);

// ───────────────────────────── settings tabs, menu, first visit, power, install ─────────────────────────────
function setTab(adv) {
  $('settings').classList.toggle('show-adv', adv);
  $('tabQuick').classList.toggle('on', !adv); $('tabAdv').classList.toggle('on', adv);
  store.set('settingsTab', adv ? 'adv' : 'quick');
}
setTab(store.get('settingsTab', 'quick') === 'adv');
$('tabQuick').addEventListener('click', () => setTab(false));
$('tabAdv').addEventListener('click', () => setTab(true));

$('menuBtn').addEventListener('click', () => { $('menu').hidden = !$('menu').hidden; });
$('menu').addEventListener('click', (e) => { if (e.target.closest('button')) $('menu').hidden = true; });
el.addEventListener('pointerdown', () => { $('menu').hidden = true; }, true);

function finishOnboarding(afterShot) {
  store.set('onboarded', true);
  const box = $('onboard');
  if (!afterShot) { box.hidden = true; return; }
  box.innerHTML = '<b>أحسنت! هذا أول سهم لك.</b><span class="keys">تعلّم خطوة بخطوة في الدروس، أو جرّب التحدي اليومي: سهم واحد في اليوم للجميع حول العالم.</span><div class="row"><button class="btn primary" data-go="lessons">ابدأ الدروس</button><button class="btn daily" data-go="daily">التحدي اليومي</button><button class="btn ghost" data-go="free">العب بحرية</button></div>';
  box.hidden = false;
  box.onclick = (e) => {
    const go = e.target.closest('button')?.dataset.go;
    if (!go) return;
    box.hidden = true;
    if (go === 'lessons') { renderLessons(); $('lessons').hidden = false; }
    if (go === 'daily') $('dailyBtn').click();
  };
}
if (!store.get('onboarded', false)) $('onboard').hidden = false;
$('skipOnboard').addEventListener('click', () => finishOnboarding(false));

// power saving: lower resolution, no shadows, 30 fps (never inside a WebXR session)
let lowBattery = false, powerOn = false, powerNoted = false, hotDevice = false;
// Browsers cannot read the device temperature, but a hot phone throttles its processor: a frame
// rate that stays low for ~8 s (not a single hiccup) is the sign, and "auto" then saves power too.
let heatT = 0, heatN = 0;
function watchHeat(ms) {
  if (S.power !== 'auto' || powerOn || document.hidden || renderer.xr.isPresenting || ms > 500) { heatT = heatN = 0; return; }
  heatT += ms; heatN++;
  if (heatT < 8000) return;
  const avg = heatT / heatN; heatT = heatN = 0;
  if (avg > 45) { hotDevice = true; applyPower(); }
}
function applyPower(fromSettings) {
  const on = S.power === 'on' || (S.power === 'auto' && (lowBattery || hotDevice));
  powerOn = on;
  renderer.setPixelRatio(on ? 1 : Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  sun.castShadow = !on;
  if (on && S.power === 'auto' && !powerNoted && !fromSettings) { powerNoted = true; showToast(lowBattery ? 'البطارية منخفضة: فعّلنا توفير الطاقة. غيّره من الإعدادات المتقدمة' : 'الجهاز يسخن أو يتباطأ: فعّلنا توفير الطاقة. غيّره من الإعدادات المتقدمة', 6000); }
}
navigator.getBattery?.().then((b) => {
  const upd = () => { lowBattery = b.level < 0.2 && !b.charging; applyPower(); };
  b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd); upd();
}).catch(() => {});
applyPower(true);

// "install the app" (browsers that support it)
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; $('installBtn').hidden = false; });
$('installBtn').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => {});
  installPrompt = null; $('installBtn').hidden = true;
});
addEventListener('appinstalled', () => { $('installBtn').hidden = true; showToast('ثُبّت قوسر على جهازك، ويعمل دون إنترنت'); });

// ───────────────────────────── AR ─────────────────────────────
const camAR = new CameraAR($('arVideo'));
const arWorld = new ARWorld(renderer, scene, camera);
let xrPlacing = false, ignoreSelectEnd = false;

/** Stand the range on the real floor at H, facing away from the archer. */
function placeRange(H) {
  const cam = new THREE.Vector3(); renderer.xr.getCamera().getWorldPosition(cam);
  const U = new THREE.Vector3(cam.x, H.y, cam.z);
  const d = H.clone().sub(U); d.y = 0;
  let len = d.length();
  if (len < 0.5) d.set(0, 0, -1); d.normalize();
  len = Math.max(1.5, len);
  targetRoot.position.copy(U);
  targetRoot.rotation.set(0, Math.atan2(-d.x, -d.z), 0);
  groundY = H.y; arWorld.floor.position.y = H.y;
  if (!lesson && !challenge) {
    if (arDistanceBefore == null) arDistanceBefore = S.distance;
    S.distance = Math.round(len * 10) / 10; syncControls();
  }
  resetTarget();
  xrPlacing = false;
  $('recenterBtn').textContent = 'نقل الهدف';
  showToast(`الهدف على الأرض الحقيقية على بُعد ${len.toFixed(1)} م`);
}
function placeAhead() {
  const cam = new THREE.Vector3(), q = new THREE.Quaternion();
  const c = renderer.xr.getCamera(); c.getWorldPosition(cam); c.getWorldQuaternion(q);
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); f.y = 0; f.normalize();
  const dist = lesson || challenge ? T.dist : Math.min(S.distance, 10);
  placeRange(new THREE.Vector3(cam.x, groundY, cam.z).addScaledVector(f, dist));
}

function enterAR(mode) {
  arMode = mode;
  world.visible = false; archer.visible = false; vm.visible = false;
  scene.background = null; scene.fog = null;
  arWorld.floor.visible = true; arWorld.floor.position.y = groundY;
  buildBackstop();
  $('arBtn').textContent = 'إيقاف الواقع المعزز';
  $('recenterBtn').hidden = false;
  $('recenterBtn').textContent = mode === 'xr' ? 'ضع الهدف أمامي' : 'توسيط';
  document.body.classList.add('ar');
  updateDrawUI();
}
function leaveAR() {
  if (arMode === 'cam') camAR.stop();
  setTimeout(restoreDistanceAfterAR, 0);
  if (arMode === 'xr') arWorld.end();
  arMode = false; groundY = 0; xrPlacing = false;
  targetRoot.position.set(0, 0, 0); targetRoot.rotation.set(0, 0, 0);
  arWorld.floor.visible = false;
  buildBackstop();
  world.visible = true; vm.visible = true;
  scene.background = SKY; scene.fog = new THREE.Fog('#d9d3c2', 90, 420);
  camera.fov = fovNow = 60; camera.updateProjectionMatrix();
  $('arBtn').textContent = 'واقع معزز';
  $('recenterBtn').hidden = true;
  document.body.classList.remove('ar');
  updateDrawUI();
}

/** What this device and browser can do, for the AR chooser and error messages. */
async function arCapabilities() {
  let xrAR = false;
  try { xrAR = !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch { /* unsupported */ }
  const ua = navigator.userAgent;
  return {
    secure: window.isSecureContext,
    camera: !!navigator.mediaDevices?.getUserMedia,
    motion: 'DeviceOrientationEvent' in window,
    touch: navigator.maxTouchPoints > 0,
    xrAR,
    inApp: /FBAN|FBAV|Instagram|WhatsApp|Line\/|Telegram|Snapchat|; wv\)/.test(ua) && !window.Capacitor,
    app: !!window.Capacitor?.isNativePlatform?.(),
    sensors: await probeSensors(700),
  };
}
function capabilityText(c) {
  const yes = (b) => (b ? '✓' : '✗');
  const lines = [
    `${yes(c.secure)} اتصال آمن (https)`,
    `${yes(c.camera)} الوصول إلى الكاميرا`,
    `${yes(c.sensors.accel)} حساس التسارع`,
    `${c.sensors.gyro ? '✓' : c.sensors.accel ? '⚠️' : '✗'} الجيروسكوب${!c.sensors.gyro && c.sensors.accel ? ': غير موجود، وسنستعمل بديلاً أقل دقة' : ''}`,
    `${c.sensors.absolute || c.sensors.orientation ? '✓' : '✗'} الاتجاه (بوصلة أو دمج الحساسات)`,
    `${yes(c.xrAR)} التتبّع الكامل للمكان (ARCore في Chrome)`,
  ];
  if (c.inApp) lines.push('', 'يبدو أنك فتحت الرابط داخل تطبيق آخر (واتساب أو غيره). افتحه في Chrome أو Safari مباشرة.');
  if (!c.touch) lines.push('', 'الواقع المعزز يحتاج جوالاً أو جهازاً لوحياً.');
  else if (c.sensors.accel && !c.sensors.gyro) lines.push('', 'جوالك بلا جيروسكوب، فلا يدعم التتبّع الكامل. وضع الكاميرا يعمل ببديل: البوصلة وحساس التسارع، أو الميلان مع التصويب الأفقي بالإصبع. الدقة أقل والمشهد قد يرتجف قليلاً.');
  lines.push('', `الإصدار ${APP_VERSION}`);
  return lines.join('\n');
}

let arDistanceBefore = null;
function closerTargetForAR() {
  // a 1.2 m target 30 m away is a speck on a phone screen: bring it to 10 m outside lessons
  const near = S.arPlace === 'indoor' ? 4 : 10;
  if (lesson || challenge || S.distance <= near + 2) return;
  arDistanceBefore = S.distance; S.distance = near; syncControls(); resetTarget();
  showToast(S.arPlace === 'indoor'
    ? `وضع الغرفة: الهدف على ${near} م، والسقف ${S.ceiling} م، وعرض الغرفة ${S.roomWidth} م. غيّرها من الإعدادات، أو اختر «في الخارج»`
    : 'قرّبنا الهدف إلى 10 م ليظهر بوضوح. غيّر المسافة من الإعدادات', 7000);
}
function restoreDistanceAfterAR() {
  if (arDistanceBefore == null) return;
  S.distance = arDistanceBefore; arDistanceBefore = null;
  if (!lesson && !challenge) { syncControls(); resetTarget(); }
}

async function startCameraAR(c) {
  try {
    await camAR.start();
    enterAR('cam');
    closerTargetForAR();
    const q = camAR.quality;
    const after = arDistanceBefore != null ? 3600 : 0;
    setTimeout(() => showToast(q.note || 'وجّه الجوال نحو الهدف. زر «توسيط» يعيده أمامك', q.note ? 8000 : 3500), after);
  } catch (e) {
    showPanel('تعذّر تشغيل الواقع المعزز', `${explainARError(e)}\n\n${capabilityText(c)}`, [['حسناً', null, true]]);
  }
}
async function startTrackedAR(c) {
  try {
    const { session, floorOffset } = await startWebXR(renderer, $('overlay'), XR_FEATURES, DEPTH_INIT);
    groundY = floorOffset; targetRoot.position.set(0, floorOffset, 0); targetRoot.rotation.set(0, 0, 0);
    await arWorld.begin(session);
    enterAR('xr');
    xrPlacing = true;
    const depthNote = arWorld.depthOK ? ' جهازك يقيس العمق: السهم سيصطدم بالجدران والأشياء الحقيقية.' : '';
    showToast(arWorld.hitSource ? `وجّه الجوال نحو الأرض حتى تظهر الحلقة الذهبية، ثم المس الشاشة لوضع الهدف.${depthNote}` : 'اضغط «ضع الهدف أمامي»');
  } catch (e) {
    const msg = e?.name === 'NotSupportedError' ? 'هذا الجهاز لا يدعم التتبّع الكامل. ثبّت «Google Play Services for AR» من المتجر، أو استعمل وضع الكاميرا.' : explainARError(e);
    showPanel('تعذّر تشغيل التتبّع الكامل', `${msg}\n\n${capabilityText(c)}`, [['جرّب وضع الكاميرا', () => startCameraAR(c), true], ['إغلاق', null]]);
  }
}

async function toggleAR() {
  sfx.unlock();
  if (arMode === 'xr') { renderer.xr.getSession()?.end(); return; }
  if (arMode === 'cam') { leaveAR(); return; }
  const c = await arCapabilities();
  const btns = [];
  if (c.camera) btns.push(['بالكاميرا والحساسات', () => startCameraAR(c), true]);
  if (c.xrAR) btns.push(['تتبّع كامل للمكان (ARCore)', () => startTrackedAR(c), !c.camera]);
  btns.push(['إغلاق', null]);
  const intro = c.camera || c.xrAR
    ? 'وضع الكاميرا يعمل على أغلب الجوالات: ترمي من مكانك وتصوّب بتحريك الجوال. التتبّع الكامل يثبّت الهدف في المكان الحقيقي ويحتاج ARCore.'
    : 'الواقع المعزز غير متاح هنا.';
  showPanel('الواقع المعزز', `${intro}\n\n${capabilityText(c)}`, btns);
}
$('arBtn').addEventListener('click', toggleAR);
$('recenterBtn').addEventListener('click', () => {
  if (arMode === 'cam') camAR.recenter();
  else if (arMode === 'xr') { if (xrPlacing) placeAhead(); else { xrPlacing = true; $('recenterBtn').textContent = 'ضع الهدف أمامي'; showToast('المس الشاشة على الحلقة لوضع الهدف'); } }
});

let toastTimer = 0;
function showToast(text, ms = 3500) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

$('overlay').addEventListener('beforexrselect', (e) => { if (e.target.closest('button,select,input,aside,label,.panel')) e.preventDefault(); });
const controller = renderer.xr.getController(0);
controller.addEventListener('selectstart', () => {
  if (arMode !== 'xr') return;
  if (xrPlacing) { ignoreSelectEnd = true; if (arWorld.hitPose) placeRange(arWorld.hitPose.clone()); return; }
  startDraw();
});
controller.addEventListener('selectend', () => {
  if (arMode !== 'xr') return;
  if (ignoreSelectEnd) { ignoreSelectEnd = false; return; }
  const { origin, dir } = aimNow(); releaseShot(origin, dir);
});
scene.add(controller);
renderer.xr.addEventListener('sessionend', () => { if (arMode === 'xr') leaveAR(); });

// ───────────────────────────── AR: the target never stands inside or behind a real wall ─────────────────────────────
const fit = { t: 0, strikes: 0 };
function fitTargetToRoom(dt) {
  fit.t -= dt;
  if (fit.t > 0 || !arWorld.depth || xrPlacing || !T.obj || phase === 'flying' || T.state !== 'alive') return;
  fit.t = 0.35;
  const p = T.obj.getWorldPosition(new THREE.Vector3());
  if (!isFace(T.kind)) p.y += flier(T.kind) ? 0 : 0.5; // look at the body, not the feet
  const c = arWorld.compare(p);
  if (!c || c.real > c.along - 0.35) { fit.strikes = 0; return; }
  if (++fit.strikes < 2) return;            // two readings in a row, so a passer-by does not move it
  fit.strikes = 0;
  const newDist = Math.round((T.dist - (c.along - c.real) - 0.6) * 10) / 10;
  if (newDist < 1.2) { showToast('لا توجد مساحة كافية أمامك: الجدار قريب جداً'); return; }
  T.dist = newDist; T.baseZ = -newDist; T.obj.position.z = -newDist;
  if (!lesson && !challenge) { if (arDistanceBefore == null) arDistanceBefore = S.distance; S.distance = newDist; syncControls(); }
  buildBackstop();
  showToast(`قرّبنا الهدف إلى ${newDist.toFixed(1)} م ليكون أمام الجدار الحقيقي`);
}

// ───────────────────────────── arrow camera window (picture in picture) ─────────────────────────────
let pip = null;
function pipWanted() {
  if (!S.pip) return false;
  if (phase === 'replay') return !!arMode;               // in the 3D range the main view chases the arrow
  if (phase === 'flying') return !!arMode || view !== 'arrow';
  return pip?.hold > 0;
}
function updatePip(dt) {
  const el = $('pip');
  if (pip) pip.hold -= dt;
  if (!pipWanted()) { el.hidden = true; return; }
  if (!pip) {
    const r = new THREE.WebGLRenderer({ canvas: el, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputColorSpace = THREE.SRGBColorSpace;
    pip = { r, cam: new THREE.PerspectiveCamera(55, 16 / 9, 0.03, 4000), hold: 0, fresh: true };
  }
  if (el.hidden) { el.hidden = false; pip.fresh = true; }
  const w = el.clientWidth, h = el.clientHeight;
  if (pip.w !== w || pip.h !== h) { pip.r.setSize(w, h, false); pip.cam.aspect = w / h; pip.cam.updateProjectionMatrix(); pip.w = w; pip.h = h; }
  const p = flyingArrow.visible ? flyingArrow.position : (stuck.length ? stuck[stuck.length - 1].getWorldPosition(new THREE.Vector3()) : null);
  if (!p) return;
  const fwd = flyingArrow.visible ? new THREE.Vector3(0, 0, 1).applyQuaternion(flyingArrow.quaternion) : new THREE.Vector3(0, 0, -1).applyAxisAngle(Y_AXIS, targetRoot.rotation.y);
  const want = p.clone().addScaledVector(fwd, flyingArrow.visible ? -1.3 : -2.2).add(new THREE.Vector3(0.25, 0.3, 0));
  if (pip.fresh) { pip.cam.position.copy(want); pip.fresh = false; }
  pip.cam.position.lerp(want, 1 - Math.exp(-dt * 10));
  const look = p.clone().addScaledVector(fwd, 3);
  if (T.obj && !SPECIAL.includes(T.kind)) { // as the arrow closes in, turn toward the target (face, animal or bird) so it stays in frame
    const tp = T.obj.getWorldPosition(new THREE.Vector3()); tp.y += A ? 0.25 : 0;
    look.lerp(tp, THREE.MathUtils.clamp(1 - (p.distanceTo(tp) - 2) / 12, 0, 1));
  }
  pip.cam.lookAt(look);
  if (phase === 'flying' || phase === 'replay') pip.hold = 1.4; // stay a moment on the impact
  const bg = scene.background;
  if (!bg) pip.r.setClearColor('#9cb8c9');
  pip.r.render(scene, pip.cam);
}

// ───────────────────────────── camera ─────────────────────────────
function updateCamera(dt) {
  if (arMode === 'xr') return;
  if (arMode === 'cam') { camera.position.copy(EYE); camAR.update(camera); return; }
  const ay = yaw + swayYaw, ap = pitch + swayPitch;
  const fpPose = () => {
    camera.position.copy(EYE);
    camera.rotation.set(ap * DEG, -ay * DEG, 0, 'YXZ');
  };
  vm.visible = view === 'fp' && phase !== 'replay';
  archer.visible = view === 'tp';
  archer.rotation.y = -yaw * DEG;
  archerRig.setLook(S.look, S.lefty);
  { // left-handed: mirror the first-person bow too
    const sx = Math.abs(vm.scale.x) * (S.lefty ? -1 : 1);
    if (vm.scale.x !== sx) { vm.scale.x = sx; vm.position.x = S.lefty ? 0.06 : -0.06; if (S.bow !== 'crossbow') vm.rotation.z = S.lefty ? 0.06 : -0.06; }
  }
  if (archer.visible) {
    const [len, reflex] = BOW_SHAPE[S.bow] || BOW_SHAPE.arabic;
    const limb = S.golden && goldenOpen(prof()) ? '#c9a227' : (BOW_STYLE[S.bow] || BOW_STYLE.arabic)[0];
    archerRig.update(ap * DEG, draw, { length: Math.min(len, 1.9), reflex, limb }, phase === 'drawing', clock, currentWind().speed);
  }
  const following = (phase === 'flying' || phase === 'replay') && (view === 'arrow' || phase === 'replay');
  if (following) {
    const p = flyingArrow.position;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(flyingArrow.quaternion);
    // chase camera: glide toward a spot just behind and above the arrow
    const want = p.clone().addScaledVector(fwd, -1.3).add(new THREE.Vector3(0.2, 0.25, 0));
    camera.position.lerp(want, 1 - Math.exp(-dt * (phase === 'replay' ? 10 / Math.max(0.2, replay.speed) : 14)));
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
    // standing: far enough behind and beside the archer to show the whole body, head to feet (the stance);
    // while drawing the camera eases in to the upper body (anchor, drawing elbow, bow arm), and eases back out after the shot
    const want = phase === 'drawing' ? Math.min(1, draw * 1.2) : 0;
    tpZoom += (want - tpZoom) * (1 - Math.exp(-Math.max(0, clock - tpClock) * (want > tpZoom ? 2.2 : 3.5)));
    tpClock = clock;
    const portrait = camera.aspect < 1;
    const far = portrait ? new THREE.Vector3(0.45, 1.7, 5.6) : new THREE.Vector3(1.8, 1.6, 4.8);
    const near = portrait ? new THREE.Vector3(0.7, 1.8, 3.3) : new THREE.Vector3(1.1, 1.75, 2.7);
    const back = far.lerp(near, tpZoom).applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw * DEG);
    camera.position.copy(back).add(new THREE.Vector3(rider.x, SHOT_ORIGIN.y - 1.5, 0));
    const d = P.aimVector(ay, ap), drop = -1.6 + 1.0 * tpZoom;
    camera.lookAt(SHOT_ORIGIN.x + d.x * 40, SHOT_ORIGIN.y + drop + d.y * 40, SHOT_ORIGIN.z + d.z * 40);
    return;
  }
  fpPose();
}

// ───────────────────────────── main loop ─────────────────────────────
let last = performance.now();
let lastDrawn = 0;
function loop(now) {
  if (powerOn && !renderer.xr.isPresenting && now - lastDrawn < 31) return; // ~30 fps when saving power
  lastDrawn = now;
  watchHeat(now - last);
  const rdt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += rdt;
  const b = bow();
  updateArcherPose(rdt);
  if (lesson?.deadline) {
    const left = lesson.deadline - clock;
    $('lessonTimer').textContent = left > 0 ? `${left.toFixed(1)} ث` : '';
    if (left <= 0 && phase !== 'flying') {
      lesson.deadline = null; lesson.timeUp = true;
      const missing = lesson.L.arrows - lesson.shots;
      if (missing > 0) { showToast(`انتهى الوقت! ${missing} سهم لم يُرمَ`); lesson.shots = lesson.L.arrows; updateLessonBar(); setTimeout(finishLesson, 900); }
    }
  } else $('lessonTimer').textContent = '';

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
  if (phase !== 'replay') updateTarget(simDt); // the replay drives the target itself
  if (phase === 'flying') updateFlight(simDt);
  if (phase === 'replay') updateReplay(rdt);

  if (view === 'fp' && !arMode) { buildBowVM(phase === 'drawing' ? draw : 0); placeVM(); }
  updateGhost();
  updateCamera(rdt);
  if (skyDome) skyDome.position.copy(camera.position);
  effects.update(rdt);
  if (arMode === 'xr') arWorld.update(xrPlacing);
  if (T.obj) { // keep the shadow map centred on the target
    const tp = T.obj.getWorldPosition(new THREE.Vector3());
    sun.target.position.copy(tp); sun.position.copy(tp).add(SUN_OFFSET);
  }
  updatePip(rdt);
  if (arMode === 'xr' || debugDepth) fitTargetToRoom(rdt);
  updateDrawUI();
  updateHUD();
  updateZoomAndMarker(rdt);
  renderer.render(scene, camera);
}


// Small screens: zoom in automatically by distance, a 2× zoom button, and a marker for tiny or off-screen targets
let zoomK = Number(store.get('zoomK', 1)) || 1, fovNow = 60; // 1 → ×2 → ×4 → 1
const zoomBtn = $('zoomBtn'), tgtMark = $('tgtMark');
const syncZoomBtn = () => { zoomBtn.setAttribute('aria-pressed', zoomK > 1); zoomBtn.classList.toggle('on', zoomK > 1); zoomBtn.textContent = zoomK > 1 ? `🔍 ×${zoomK}` : tr('🔍 تكبير'); };
zoomBtn.addEventListener('click', () => { zoomK = zoomK === 1 ? 2 : zoomK === 2 ? 4 : 1; store.set('zoomK', zoomK); syncZoomBtn(); });
syncZoomBtn();
const zBox = new THREE.Box3(), zC = new THREE.Vector3(), zS = new THREE.Vector3();
function updateZoomAndMarker(dt) {
  if (arMode) { tgtMark.hidden = true; return; }
  const d = Math.max(5, T.dist || S.distance || 20);
  const small = Math.min(innerWidth, innerHeight) < 620;
  // keep a 1 m target at least ~22 px tall on phones (vertical FOV is what sets size on screen)
  let want = small ?Math.min(60, Math.max(24, innerHeight * 57.3 / (22 * d))) : 60;
  if (zoomK > 1) want = Math.max(6, want / zoomK);
  if (Math.abs(fovNow - want) > 0.05) { fovNow += (want - fovNow) * (1 - Math.exp(-dt * 6)); camera.fov = fovNow; camera.updateProjectionMatrix(); }
  if (!T.obj || phase === 'replay') { tgtMark.hidden = true; return; }
  zBox.setFromObject(T.obj); if (zBox.isEmpty()) { tgtMark.hidden = true; return; }
  zBox.getCenter(zC); zBox.getSize(zS);
  const dist = zC.distanceTo(camera.position);
  const px = (Math.max(zS.x, zS.y) / dist) * innerHeight / (2 * Math.tan(camera.fov * DEG / 2));
  const p = zC.clone().project(camera);
  const behind = p.z > 1, off = behind || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
  if (!off && px >= 26) { tgtMark.hidden = true; return; }
  let x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight;
  if (off) { // arrow at the screen edge, pointing toward the target
    let dx = behind ? -p.x : p.x, dy = behind ? p.y : -p.y; const m = Math.max(Math.abs(dx), Math.abs(dy)) || 1; dx /= m; dy /= m;
    x = innerWidth / 2 + dx * (innerWidth / 2 - 28); y = innerHeight / 2 + dy * (innerHeight / 2 - 90);
    tgtMark.className = 'tgt-mark edge'; tgtMark.style.setProperty('--rot', Math.atan2(dy, dx) + 'rad');
  } else tgtMark.className = 'tgt-mark';
  tgtMark.style.transform = `translate(${x}px, ${y}px)`; tgtMark.hidden = false;
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const bowTrainer = initTrainerUI({ $, sfx, showToast });
initPostureUI({ say: (t) => say(t, { rate: 0.95 }), showToast });
// direct links from the landing page: play/#lessons, #hall, #trainer, #ar, #settings
function openFromHash() {
  const h = location.hash.slice(1);
  if (h === 'lessons') { renderLessons(); $('lessons').hidden = false; }
  else if (h === 'hall') { renderHall(); $('hall').hidden = false; }
  else if (h === 'lab') lab.open();
  else if (h === 'scorebook') book.open();
  else if (h === 'trainer') $('trainerBtn').click();
  else if (h === 'settings') $('settings').hidden = false;
  else if (h === 'daily') openDaily();
  else if (h === 'ar') toggleAR(); // shows the AR chooser; starting still needs a tap
}
addEventListener('hashchange', openFromHash);
setTimeout(openFromHash, 300);
$('scoreChip').textContent = totalScore;
$('versionText').innerHTML = `قوسر ${APP_VERSION} · <a href="https://github.com/abdulrahmanahmedelabed-prog/Qawsar" target="_blank" rel="noopener">الكود المصدري (AGPL)</a> · abdulrahman.ahmed.elabed@gmail.com`;
refreshBowLocks();
applyMech({});
refreshSpecs();
const lab = initLab({ $, store, showToast, currentBowId: () => S.bow, useCustom(b, a) {
  registerCustom(b, a); store.set('customInRange', true);
  if (![...$('bowSel').options].some((o) => o.value === 'custom')) $('bowSel').add(new Option(isAr ? `${b.name} — ${b.en}` : b.en, 'custom'));
  if (![...$('arrowSel').options].some((o) => o.value === 'custom')) $('arrowSel').add(new Option(isAr ? a.name : a.en, 'custom'));
  Object.assign(S, { bow: 'custom', arrow: 'custom', drawWeight: b.drawWeight, strength: Math.max(S.strength, b.drawWeight) });
  save(); syncControls(); refreshSpecs(); lastDrawBuilt = -1;
  $('lab').hidden = true;
} });
if (DEV) document.querySelector('.brand')?.insertAdjacentHTML('beforeend', ' <small style="color:#ff6b5b;font-size:.6em">DEV</small>');
const book = initScorebook({ $, store, showToast, copyText, shareText });
startDomTranslation();
$('langSel').value = LANG;
$('langSel').addEventListener('change', (e) => setLang(e.target.value));
renderer.setAnimationLoop(loop);
// ───────────────────────────── archer's card: range, distance table, sight marks, grouping ─────────────────────────────
function cardTable() {
  const b = bow(), a = arrow(), L = P.launch(b, a, maxDrawFor(b), env());
  const still = P.flightParams(a, { ...env(), wind: { x: 0, y: 0, z: 0 } });
  const side = P.flightParams(a, { ...env(), wind: { x: 1, y: 0, z: 0 } });
  const O = { ...SHOT_ORIGIN }, ty = 1.3, rows = [];
  for (const d of [10, 15, 20, 30, 40, 50, 60, 70, 90]) {
    const p = P.solvePitch(O, L.speed, still, d, ty);
    if (p == null) break;
    const r0 = P.simulate(O, P.aimVector(0, p), L.speed, still, { untilRange: d, sampleEvery: 1e9, maxTime: 30 });
    const r1 = P.simulate(O, P.aimVector(0, p), L.speed, side, { untilRange: d, sampleEvery: 1e9, maxTime: 30 });
    const over = (Math.tan(p * DEG) - (ty - O.y) / d) * d * 100;
    rows.push({ d, p, t: r0.end.t ?? r0.t ?? 0, over, drift: Math.abs(r1.end.x - r0.end.x) * 100 });
  }
  return rows;
}
function trajPaths(d) {
  const b = bow(), a = arrow(), O = { ...SHOT_ORIGIN }, ty = 1.3;
  const out = [];
  const L0 = P.launch(b, a, maxDrawFor(b), env()), still = P.flightParams(a, { ...env(), wind: { x: 0, y: 0, z: 0 } });
  const p = P.solvePitch(O, L0.speed, still, d, ty);
  if (p == null) return { p: null, out };
  const run = (speed, params, pp) => P.simulate(O, P.aimVector(0, pp), speed, params, { untilRange: d * 1.15, sampleEvery: 4, maxTime: 30 }).points.map((q) => [-(q.z ?? q[2]) , q.y ?? q[1]]);
  out.push({ col: '#1a7f37', pts: run(L0.speed, still, p), k: 'full' });
  const L1 = P.launch(b, a, maxDrawFor(b) * 0.92, env());
  out.push({ col: '#c0392b', pts: run(L1.speed, still, p), k: 'short' });
  const head = P.flightParams(a, { ...env(), wind: { x: 0, y: 0, z: 5 } });
  out.push({ col: '#2b6cd6', pts: run(L0.speed, head, p), k: 'head' });
  return { p, out };
}
function cardSvg(rows, face) {
  const ar = isAr, W = 360, d = Math.max(5, T.dist || S.distance), tp = trajPaths(d);
  tp.out.reverse();
  const all = tp.out.flatMap((o) => o.pts.filter((q) => q[0] <= d * 1.15)), X = d * 1.15;
  const minY = Math.min(0.6, ...all.map((q) => q[1])) - 0.1, maxY = Math.max(2.0, ...all.map((q) => q[1])) + 0.1;
  const gx = (x) => 20 + (x / X) * (W - 40), gy = (y) => 165 - ((y - minY) / (maxY - minY)) * 135;
  let s = `<rect width="${W}" height="190" fill="#f6efe0"/>` + (minY <= 0 ? `<line x1="20" y1="${gy(0)}" x2="${W - 20}" y2="${gy(0)}" stroke="#8a6d3b" stroke-width="2"/>` : '');
  s += `<line x1="${gx(0)}" y1="${gy(SHOT_ORIGIN.y)}" x2="${gx(d)}" y2="${gy(1.3)}" stroke="#555" stroke-dasharray="5 4"/>`;
  s += `<rect x="${gx(d) - 3}" y="${gy(1.3 + 0.61)}" width="6" height="${gy(1.3 - 0.61) - gy(1.3 + 0.61)}" fill="#d63b2b"/>`;
  for (const o of tp.out) s += `<polyline fill="none" stroke="${o.col}" stroke-width="2.5" points="${o.pts.filter((q) => q[0] <= X).map((q) => `${gx(q[0]).toFixed(1)},${gy(q[1]).toFixed(1)}`).join(' ')}"/>`;
  const lab = ar ? [['#1a7f37', 'سحب كامل'], ['#c0392b', 'سحب ناقص 8%'], ['#2b6cd6', 'ريح أمامية 5 م/ث']] : [['#1a7f37', 'full draw'], ['#c0392b', 'draw 8% short'], ['#2b6cd6', '5 m/s headwind']];
  lab.forEach(([c, t], i) => { s += `<rect x="${24 + i * 112}" y="8" width="12" height="12" fill="${c}"/><text x="${40 + i * 112}" y="18" font-size="11" fill="#222">${t}</text>`; });
  s += `<text x="${W / 2}" y="186" font-size="11" text-anchor="middle" fill="#444">${ar ? `مسار السهم من الجانب حتى ${d} م (الخط المتقطع خط النظر)` : `Arrow path from the side to ${d} m (dashed: line of sight)`}</text>`;
  // the table
  let y = 215;
  const head = ar ? ['المسافة', 'الزاوية', 'التصويب فوق المركز', 'الزمن', 'ريح 1 م/ث'] : ['Range', 'Angle', 'Aim above centre', 'Time', 'Drift/1 m/s'];
  const cx = [30, 90, 175, 265, 325];
  s += `<rect y="195" width="${W}" height="${30 + rows.length * 20}" fill="#fff"/>`;
  head.forEach((h, i) => { s += `<text x="${cx[i]}" y="${y}" font-size="11" font-weight="bold" text-anchor="middle" fill="#7a4b12">${h}</text>`; });
  for (const r of rows) {
    y += 20;
    if (r.d === S.distance) s += `<rect x="0" y="${y - 14}" width="${W}" height="19" fill="#fde9b5"/>`;
    [`${r.d} ${ar ? 'م' : 'm'}`, `${r.p.toFixed(1)}°`, `${r.over.toFixed(0)} ${ar ? 'سم' : 'cm'}`, `${r.t.toFixed(2)} ${ar ? 'ث' : 's'}`, `${r.drift.toFixed(0)} ${ar ? 'سم' : 'cm'}`]
      .forEach((v, i) => { s += `<text x="${cx[i]}" y="${y}" font-size="12" text-anchor="middle" fill="#222">${v}</text>`; });
  }
  y += 20;
  let H = y;
  if (face.length) { s += `<g transform="translate(20 ${y})">${groupInner(face)}</g>`; H = y + 330; }
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" direction="ltr" font-family="sans-serif">${s}</svg>`);
}
function groupInner(face) {
  return groupSvg(face, true);
}
function groupSvg(face, inner) {
  const R = 0.61, sc = 140 / R, c = 160;
  const rings = ['#fff', '#fff', '#222', '#222', '#2b7bd6', '#2b7bd6', '#d63b2b', '#d63b2b', '#f2c21b', '#f2c21b']
    .map((col, i) => `<circle cx="${c}" cy="${c}" r="${(140 * (10 - i)) / 10}" fill="${col}" stroke="#888" stroke-width="0.6"/>`).join('');
  const dots = face.map((h) => `<circle cx="${c + h.dx * sc}" cy="${c - h.dy * sc}" r="6" fill="#0b0" stroke="#fff" stroke-width="2"/>`).join('');
  let mean = '';
  if (face.length) {
    const mx = face.reduce((s, h) => s + h.dx, 0) / face.length, my = face.reduce((s, h) => s + h.dy, 0) / face.length;
    mean = `<path d="M${c + mx * sc - 10} ${c - my * sc}h20M${c + mx * sc} ${c - my * sc - 10}v20" stroke="#f0f" stroke-width="4"/>`;
  }
  if (inner) return `<rect width="320" height="320" fill="#e9dcc0"/>${rings}${dots}${mean}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" fill="#e9dcc0"/>${rings}${dots}${mean}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function openCard() {
  $('menu').hidden = true;
  const ar = isAr, L = [];
  const live = !(lesson && (mech.hideDist || mech.perShot || mech.distRange));
  L.push(live ? (ar ? `📏 المسافة إلى الهدف الآن: ${T.dist} م` : `📏 Range to target now: ${T.dist} m`) : (ar ? '📏 قياس المسافة مخفي في هذا الدرس.' : '📏 The rangefinder is off in this lesson.'));
  const w = currentWind();
  L.push(mech.hideWind ? (ar ? '🌬 الريح: اقرأها من الكمّ والأعشاب.' : '🌬 Wind: read it from the socks and grass.') : (ar ? `🌬 الريح الآن ${w.speed.toFixed(1)} م/ث` : `🌬 Wind now ${w.speed.toFixed(1)} m/s`));
  { const sm = P.spineMatch(arrow(), S.drawWeight, bow()), py = P.paradoxYaw(bow(), arrow(), S.drawWeight, !!S.lefty), cm20 = Math.abs(Math.tan(py * DEG) * 20 * 100).toFixed(0);
    L.push(ar ? `🏹 صلابة السهم على قوسك (${S.drawWeight} رطلاً): ${sm === 'ok' ? 'مناسبة' : sm === 'weak' ? `ليّن، ينحرف ${py > 0 ? 'يميناً' : 'يساراً'} نحو ${cm20} سم على 20 م` : `صلب، ينحرف ${py > 0 ? 'يميناً' : 'يساراً'} نحو ${cm20} سم على 20 م`} («مفارقة الرامي»).`
      : `🏹 Arrow spine for your ${S.drawWeight} lb bow: ${sm === 'ok' ? 'well matched' : `${sm}, goes ${cm20} cm ${py > 0 ? 'right' : 'left'} at 20 m`} (archer's paradox).`); }
  L.push('', ar ? `بطاقة المسافات (${P.BOWS[S.bow].name}، سحب كامل، هدف بارتفاع 1.3 م):` : 'Distance card (this bow, full draw, target centre 1.3 m high):');
  L.push(ar ? 'في الرسم: مسار السهم من الجانب، ثم الجدول، ثم تجمّع سهامك.' : 'Below: the arrow path from the side, the table, then your grouping.');
  const face = history.filter((h) => h.dx !== undefined && h.dist === S.distance).slice(-12);
  L.push('');
  if (face.length < 3) L.push(ar ? `🎯 تجمّع السهام: ارمِ ${3 - face.length} على الأقل على وجه هدف من ${S.distance} م ليظهر التحليل.` : `🎯 Grouping: shoot at least ${3 - face.length} more at a target face from ${S.distance} m to see it.`);
  else {
    const mx = face.reduce((s, h) => s + h.dx, 0) / face.length, my = face.reduce((s, h) => s + h.dy, 0) / face.length;
    const spread = Math.sqrt(face.reduce((s, h) => s + (h.dx - mx) ** 2 + (h.dy - my) ** 2, 0) / face.length);
    const cm = (v) => Math.abs(v * 100).toFixed(0);
    L.push(ar ? `🎯 آخر ${face.length} سهام على ${S.distance} م: قطر التجمّع ≈ ${cm(spread * 2)} سم، ومركزه ${cm(my)} سم ${my >= 0 ? 'أعلى' : 'أسفل'} و${cm(mx)} سم ${mx >= 0 ? 'يميناً' : 'يساراً'}.`
      : `🎯 Last ${face.length} arrows at ${S.distance} m: group ≈ ${cm(spread * 2)} cm wide, centred ${cm(my)} cm ${my >= 0 ? 'high' : 'low'} and ${cm(mx)} cm ${mx >= 0 ? 'right' : 'left'}.`);
    const fix = [];
    if (Math.abs(my) > 0.05) fix.push(ar ? `صوّب ${my > 0 ? 'أخفض' : 'أعلى'} بنحو ${cm(my)} سم` : `aim ${cm(my)} cm ${my > 0 ? 'lower' : 'higher'}`);
    if (Math.abs(mx) > 0.05) fix.push(ar ? `و${mx > 0 ? 'يساراً' : 'يميناً'} بنحو ${cm(mx)} سم` : `and ${cm(mx)} cm ${mx > 0 ? 'left' : 'right'}`);
    L.push(fix.length ? (ar ? 'التصحيح: ' : 'Correction: ') + fix.join(' ') + '.' : (ar ? 'مركز تجمّعك على المركز، أحسنت. اعمل على تضييقه.' : 'Your group is centred. Now make it tighter.'));
    if (spread > 0.2) L.push(ar ? 'التجمّع واسع: ثبّت نقطة الارتكاز وأطلق خلال 2–4 ثوانٍ.' : 'Wide group: keep the same anchor and release within 2–4 s.');
  }
  showPanel(ar ? 'بطاقة الرامي' : "Archer's card", L.join('\n'), [[ar ? 'إغلاق' : 'Close', null, true]], { image: cardSvg(cardTable(), face) });
}
$('cardBtn').addEventListener('click', openCard);
addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) openCard(); });

// test/demo hook: aim exactly at the face centre or the animal's vitals, wind included
function autoAim() {
  const o = T.obj; if (!o) return null;
  o.updateMatrixWorld(true);
  const tp = A ? o.localToWorld((A.hit.vital || A.hit.body).c.clone()) : o.getWorldPosition(new THREE.Vector3());
  const b = bow(), a = arrow(), L = P.launch(b, a, maxDrawFor(b), env());
  const params = P.flightParams(a, { ...env(), wind: windWorld(currentWind()) });
  const O = { ...SHOT_ORIGIN }, dist = Math.hypot(tp.x - O.x, tp.z - O.z);
  let y = Math.atan2(tp.x - O.x, -(tp.z - O.z)) / DEG, p = P.solvePitch(O, L.speed, params, -tp.z, tp.y) ?? 5;
  for (let i = 0; i < 12; i++) {
    const r = P.simulate(O, P.aimVector(y, p), L.speed, params, { untilRange: -tp.z, sampleEvery: 1e9, maxTime: 30 });
    p -= (r.end.y - tp.y) / dist / DEG; y -= (r.end.x - tp.x) / dist / DEG;
  }
  y -= P.paradoxYaw(b, a, S.drawWeight, !!S.lefty, maxDrawFor(b)); // releaseShot adds it back
  yaw = y; pitch = p;
  return { yaw: y, pitch: p };
}
window.__qawsar = { get targetObj() { return T.obj; }, get arena() { return arena; }, S, P, finale, grandCertificate, get lesson() { return lesson; }, get phase() { return phase; }, startDraw, releaseShot, autoAim, set aim([y, p]) { yaw = y; pitch = p; }, aimNow: () => [+yaw.toFixed(2), +pitch.toFixed(2)], startLessonKey: (k) => startLesson(LESSONS.find((l) => l.key === k)), exitLesson, sceneCount: () => scene.children.length, solve: (range, y) => P.solvePitch({ ...SHOT_ORIGIN }, P.launch(bow(), arrow(), maxDrawFor(bow()), env()).speed, P.flightParams(arrow(), env()), range, y), setView,
  /** Simulate a phone depth map: every real surface `d` metres from the camera. */
  occl: () => arWorld.occluder,
  /** Test hook: load a range setup (bow, arrow, distance, wind…) and list the bows. */
  setup(o) { Object.assign(S, o); syncControls(); applyMech({}); refreshSpecs(); lastDrawBuilt = -1; },
  maxRange: () => P.maxRange(SHOT_ORIGIN, P.launch(bow(), arrow(), maxDrawFor(bow()), env()).speed, P.flightParams(arrow(), { ...env(), wind: { x: 0, y: 0, z: 0 } })).range,
  arrows: () => Object.keys(P.ARROWS).filter((k) => !P.ARROWS[k].custom && k !== 'vsCustom'),
  bows: () => Object.entries(P.BOWS).filter(([, b]) => !b.custom).map(([k, b]) => ({ k, arrow: b.arrow, dw: b.drawWeight })),
  rig: () => archerRig, cam: () => camera, tdist: () => T.dist, trainer: () => bowTrainer,
  /** Test hook: aim like a skilled archer — leads a moving target (vel, m/s), allows for the
   *  rider's speed, wind and the paradox, then adds a human aiming error (noise, degrees). */
  smartAim(vel = { x: 0, y: 0, z: 0 }, noise = 0, point = null) {
    const o = T.obj; if (!o && !point) return null;
    if (o) o.updateMatrixWorld(true);
    const tp0 = point ? new THREE.Vector3(...point) : A ? o.localToWorld((A.hit.vital || A.hit.body).c.clone()) : (T.kind === 'gwan' || T.kind === 'endwall') ? o.localToWorld(new THREE.Vector3(0, 1.4, 0)) : o.getWorldPosition(new THREE.Vector3());
    const b = bow(), a = arrow(), dr = phase === 'drawing' ? draw : maxDrawFor(b), L = P.launch(b, a, dr, env());
    const params = P.flightParams(a, { ...env(), wind: windWorld(currentWind()) });
    const O = { ...SHOT_ORIGIN }, rv = rider.speed ? rider.dir * rider.speed : 0;
    const fly = (y, p, range) => { const s = P.initialState(O, P.aimVector(y, p), L.speed); s.vx += rv; while (-s.z < range && s.t < 20 && s.y > -5) { P.step(s, 1 / 240, params); s.t += 1 / 240; } const k = s.vz < 0 ? (-s.z - range) / -s.vz : 0; s.x -= s.vx * k; s.y -= s.vy * k; s.t -= k; return s; };
    let y = yaw, p = pitch, t = 0.5;
    for (let i = 0; i < 25; i++) {
      const tp = tp0.clone().addScaledVector(new THREE.Vector3(vel.x, vel.y, vel.z), t);
      if (i === 0) { y = Math.atan2(tp.x - O.x, -(tp.z - O.z)) / DEG; p = P.solvePitch(O, L.speed, params, -tp.z, tp.y) ?? 5; }
      const s = fly(y, p, -tp.z), d = Math.max(1, Math.hypot(tp.x - O.x, tp.z - O.z)); t = s.t;
      p -= (s.y - tp.y) / d / DEG; y -= (s.x - tp.x) / d / DEG;
    }
    y -= P.paradoxYaw(b, a, S.drawWeight, !!S.lefty, dr);
    const g =() => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    yaw = y - swayYaw + g() * noise; pitch = p - swayPitch + g() * noise; // a perfect archer aims through the hand sway
    return { yaw, pitch, t };
  },
  rider: () => ({ ...rider }), dbg: () => ({ lesson: lesson && { key: lesson.L.key, shots: lesson.shots }, kind: T.kind, dist: T.dist, clock, tstate: T.state, flee: T.flee, phase, draw, swayYaw, swayPitch, yaw, pitch, origin: { ...SHOT_ORIGIN }, lastHit }),
  /** Test hook: stop the loop and render one frame from a given camera pose. */
  renderOnce(pos, look) { renderer.setAnimationLoop(null); archer.visible = true; camera.position.set(...pos); camera.lookAt(...look); renderer.render(scene, camera); },
  fakeDepth(d) {
    debugDepth = d > 0;
    camera.updateMatrixWorld();
    arWorld.depth = d > 0 ? { getDepthInMeters: () => d } : null;
    arWorld.viewMatrix.copy(camera.matrixWorldInverse); arWorld.projMatrix.copy(camera.projectionMatrix);
    camera.getWorldPosition(arWorld.camPos);
    arWorld.occluder.visible = d > 0;
    if (d > 0) { arWorld.fillOcclusion(); arWorld.occluder.material.uniforms.resolution.value.set(renderer.domElement.width, renderer.domElement.height); }
  } };
