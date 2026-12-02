// قوسر — الواقع المعزز
// Two ways to put the range into the real world:
//  1. WebXR (Chrome on Android with ARCore): full world tracking.
//  2. Camera + motion sensors: the rear camera fills the screen and the phone's
//     gyroscope aims the view. Works in the Android app (WebView), in Safari on
//     iPhone and in any mobile browser with camera access. It tracks rotation
//     only, so the archer stays where they stand, which suits archery.
import * as THREE from 'three';
import { GravityFilter, requestMotionPermission } from './sensors.js';

const ZEE = new THREE.Vector3(0, 0, 1);
const Q_WORLD = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // camera looks out the back of the device
const _euler = new THREE.Euler();
const _q0 = new THREE.Quaternion();

function deviceQuaternion(out, alpha, beta, gamma, screenAngle) {
  _euler.set(beta, alpha, -gamma, 'YXZ');
  out.setFromEuler(_euler);
  out.multiply(Q_WORLD);
  out.multiply(_q0.setFromAxisAngle(ZEE, -screenAngle));
  return out;
}

export class ARError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** Arabic explanation for an AR failure, shown to the user. */
export function explainARError(e) {
  const code = e?.code || e?.name;
  switch (code) {
    case 'insecure': return 'الواقع المعزز يحتاج صفحة آمنة (https). افتح الرابط الرسمي للموقع أو تطبيق قوسر.';
    case 'no-camera-api': return 'هذا المتصفح لا يسمح بالوصول إلى الكاميرا. جرّب Chrome أو Safari، أو تطبيق قوسر على Android.';
    case 'NotAllowedError': case 'PermissionDeniedError':
      return 'لم يُسمح باستخدام الكاميرا. اسمح لقوسر بالكاميرا من إعدادات الجهاز (التطبيقات ← قوسر ← الأذونات)، أو من إعدادات الموقع في المتصفح، ثم حاول مجدداً.';
    case 'NotFoundError': case 'OverconstrainedError': return 'لم نجد كاميرا خلفية في هذا الجهاز.';
    case 'NotReadableError': return 'الكاميرا مشغولة بتطبيق آخر. أغلقه ثم حاول مجدداً.';
    case 'orientation-denied': return 'لم يُسمح بقراءة حساسات الحركة. اسمح بها عند السؤال (في iPhone: الإعدادات ← Safari ← الحركة والاتجاه).';
    case 'no-sensors': return 'لم تصل أي بيانات من حساسات الحركة (الجيروسكوب). الواقع المعزز يحتاج جوالاً أو جهازاً لوحياً، ولا يعمل على الكمبيوتر.';
    default: return `تعذّر تشغيل الواقع المعزز: ${e?.message || code || 'خطأ غير معروف'}`;
  }
}

export class CameraAR {
  constructor(video) {
    this.video = video;
    this.active = false;
    this.stream = null;
    this.yawFix = new THREE.Quaternion();
    this.target = new THREE.Quaternion();
    this.current = new THREE.Quaternion();
    this.primed = false;
    // every source the device may offer; the best one is chosen in start()
    this.rel = null; this.abs = null; this.gyro = false;
    this.grav = new GravityFilter(0.18);
    this.source = null;   // 'gyro' | 'fused' | 'gravity'
    this.dragYaw = 0;     // degrees, left/right aim by finger in 'gravity' mode
    this.onRel = (e) => { if (e.beta != null) this.rel = { alpha: e.alpha || 0, beta: e.beta, gamma: e.gamma || 0 }; };
    this.onAbs = (e) => { if (e.beta != null) this.abs = { alpha: e.alpha || 0, beta: e.beta, gamma: e.gamma || 0 }; };
    this.onMotion = (e) => {
      const r = e.rotationRate;
      if (r && (r.alpha || r.beta || r.gamma)) this.gyro = true;
      this.grav.push(e.accelerationIncludingGravity);
    };
  }

  static get possible() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  get data() {
    if (this.source === 'gravity') {
      const a = this.grav.angles();
      return a && { alpha: this.dragYaw, beta: a.beta, gamma: a.gamma };
    }
    return this.source === 'fused' ? (this.rel || this.abs) : this.rel;
  }

  /** How good the tracking is, and a message for the user (null when all is well). */
  get quality() {
    if (this.source === 'gyro') return { level: 'high', note: null };
    if (this.source === 'fused') return { level: 'medium', note: 'جوالك بلا جيروسكوب: الاتجاه يُحسب من البوصلة وحساس التسارع، فقد يرتجف المشهد قليلاً ويتأخر. ابتعد عن المعادن والمغناطيس، وحرّك الجوال ببطء.' };
    return { level: 'low', note: 'جوالك بلا جيروسكوب ولا تصله بيانات البوصلة: الميلان يُحسب من حساس التسارع، والتصويب يميناً ويساراً يكون بسحب إصبعك على الشاشة.' };
  }
  get needsDragYaw() { return this.source === 'gravity'; }

  /** Must be called from a tap (camera and sensor permissions need a user gesture). */
  async start() {
    if (!window.isSecureContext) throw new ARError('insecure', 'insecure context');
    if (!CameraAR.possible) throw new ARError('no-camera-api', 'getUserMedia missing');
    const allowed = await requestMotionPermission(); // iOS asks; elsewhere this is a no-op
    addEventListener('deviceorientation', this.onRel, true);
    addEventListener('deviceorientationabsolute', this.onAbs, true);
    addEventListener('devicemotion', this.onMotion, true);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      this.removeListeners();
      throw e;
    }
    this.video.srcObject = this.stream;
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    await this.video.play().catch(() => {});
    // give every sensor a moment to report, then pick the best source
    const t0 = performance.now();
    while (performance.now() - t0 < 1200 && !(this.rel && this.gyro)) await new Promise((r) => setTimeout(r, 60));
    if (this.rel && this.gyro) this.source = 'gyro';
    else if (this.rel || this.abs) this.source = 'fused';
    else if (this.grav.g) this.source = 'gravity';
    else { this.stop(); throw new ARError(allowed ? 'no-sensors' : 'orientation-denied', 'no orientation data'); }
    this.dragYaw = 0;
    this.active = true;
    this.video.hidden = false;
    this.primed = false;
    this.recenter();
  }

  removeListeners() {
    removeEventListener('deviceorientation', this.onRel, true);
    removeEventListener('deviceorientationabsolute', this.onAbs, true);
    removeEventListener('devicemotion', this.onMotion, true);
  }

  stop() {
    this.removeListeners();
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.video.hidden = true;
    this.active = false;
    this.rel = this.abs = null; this.gyro = false; this.grav = new GravityFilter(0.18); this.source = null;
  }

  _raw(out) {
    const { alpha, beta, gamma } = this.data;
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * THREE.MathUtils.DEG2RAD;
    return deviceQuaternion(out, alpha * THREE.MathUtils.DEG2RAD, beta * THREE.MathUtils.DEG2RAD, gamma * THREE.MathUtils.DEG2RAD, angle);
  }

  /** Make the direction the phone points now become "down the range" (−z). */
  recenter() {
    if (!this.data) return;
    if (this.source === 'gravity') this.dragYaw = 0;
    const q = this._raw(new THREE.Quaternion());
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const heading = Math.atan2(-f.x, -f.z);
    this.yawFix.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -heading);
    this.primed = false;
  }

  /** Apply the phone's orientation to the camera; call once per frame. */
  update(camera) {
    if (!this.active || !this.data) return;
    this._raw(this.target);
    this.target.premultiply(this.yawFix);
    // without a gyroscope the readings are noisier, so smooth them more
    const k = this.source === 'gyro' ? 0.35 : this.source === 'fused' ? 0.12 : 0.25;
    if (!this.primed) { this.current.copy(this.target); this.primed = true; }
    else this.current.slerp(this.target, k);
    camera.quaternion.copy(this.current);
    const portrait = innerHeight > innerWidth;
    const fov = portrait ? 62 : 46;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
}

/**
 * Start a WebXR immersive-ar session. Prefers a floor-level reference space;
 * falls back to 'local' (origin at the phone) and reports the floor offset to use.
 */
export async function startWebXR(renderer, overlayRoot, features = ['local-floor', 'dom-overlay'], depthSensing) {
  const init = { optionalFeatures: features, domOverlay: { root: overlayRoot } };
  if (depthSensing) init.depthSensing = depthSensing;
  const session = await navigator.xr.requestSession('immersive-ar', init);
  const granted = session.enabledFeatures;
  const hasFloor = !granted || granted.includes('local-floor');
  try {
    renderer.xr.setReferenceSpaceType(hasFloor ? 'local-floor' : 'local');
    await renderer.xr.setSession(session);
    return { session, floorOffset: hasFloor ? 0 : -1.4 };
  } catch (e) {
    if (!hasFloor) throw e;
    // the device granted the feature but could not build the space: retry with 'local'
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    return { session, floorOffset: -1.4 };
  }
}

export async function webXRSupported() {
  try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch { return false; }
}
