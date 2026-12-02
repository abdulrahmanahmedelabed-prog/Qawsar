// قوسر — الواقع المعزز
// Two ways to put the range into the real world:
//  1. WebXR (Chrome on Android with ARCore): full world tracking.
//  2. Camera + motion sensors: the rear camera fills the screen and the phone's
//     gyroscope aims the view. Works in the Android app (WebView), in Safari on
//     iPhone and in any mobile browser with camera access. It tracks rotation
//     only, so the archer stays where they stand, which suits archery.
import * as THREE from 'three';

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
    this.data = null;
    this.yawFix = new THREE.Quaternion();
    this.target = new THREE.Quaternion();
    this.current = new THREE.Quaternion();
    this.primed = false;
    this.onOrientation = (e) => {
      if (e.alpha == null && e.beta == null) return;
      this.data = { alpha: e.alpha || 0, beta: e.beta || 0, gamma: e.gamma || 0 };
    };
  }

  static get possible() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  /** Must be called from a tap (camera and sensor permissions need a user gesture). */
  async start() {
    if (!window.isSecureContext) throw new ARError('insecure', 'insecure context');
    if (!CameraAR.possible) throw new ARError('no-camera-api', 'getUserMedia missing');
    // iOS 13+ asks permission for motion sensors
    const DOE = window.DeviceOrientationEvent;
    let denied = false;
    if (DOE && typeof DOE.requestPermission === 'function') {
      const r = await DOE.requestPermission().catch(() => 'denied');
      denied = r !== 'granted'; // only fatal if no readings arrive below
    }
    window.addEventListener('deviceorientation', this.onOrientation, true);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      window.removeEventListener('deviceorientation', this.onOrientation, true);
      throw e;
    }
    this.video.srcObject = this.stream;
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    await this.video.play().catch(() => {});
    // wait for the first sensor reading
    const t0 = performance.now();
    while (!this.data && performance.now() - t0 < 1500) await new Promise((r) => setTimeout(r, 50));
    if (!this.data) { this.stop(); throw new ARError(denied ? 'orientation-denied' : 'no-sensors', 'no orientation events'); }
    this.active = true;
    this.video.hidden = false;
    this.primed = false;
    this.recenter();
  }

  stop() {
    window.removeEventListener('deviceorientation', this.onOrientation, true);
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.video.hidden = true;
    this.active = false;
    this.data = null;
  }

  _raw(out) {
    const { alpha, beta, gamma } = this.data;
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * THREE.MathUtils.DEG2RAD;
    return deviceQuaternion(out, alpha * THREE.MathUtils.DEG2RAD, beta * THREE.MathUtils.DEG2RAD, gamma * THREE.MathUtils.DEG2RAD, angle);
  }

  /** Make the direction the phone points now become "down the range" (−z). */
  recenter() {
    if (!this.data) return;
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
    if (!this.primed) { this.current.copy(this.target); this.primed = true; }
    else this.current.slerp(this.target, 0.35); // light smoothing of sensor noise
    camera.quaternion.copy(this.current);
    // approximate the phone camera's field of view so virtual and real line up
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
