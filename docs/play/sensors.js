// قوسر — فحص الحساسات المتوفرة في الجهاز
// Many budget phones (for example Redmi 15C) have no gyroscope. Probe what the
// device really reports so each feature can pick the best fallback and tell
// the user what accuracy to expect.

/**
 * Listen briefly to the motion and orientation events.
 * Returns { gyro, accel, orientation, absolute } as booleans.
 */
export function probeSensors(ms = 900) {
  return new Promise((resolve) => {
    const found = { gyro: false, accel: false, orientation: false, absolute: false };
    const motion = (e) => {
      const r = e.rotationRate;
      if (r && (r.alpha != null || r.beta != null || r.gamma != null) && (r.alpha || r.beta || r.gamma)) found.gyro = true;
      const a = e.accelerationIncludingGravity || e.acceleration;
      if (a && a.x != null) found.accel = true;
    };
    const orient = (e) => { if (e.beta != null || e.gamma != null) found.orientation = true; };
    const abs = (e) => { if (e.alpha != null) found.absolute = true; };
    addEventListener('devicemotion', motion);
    addEventListener('deviceorientation', orient);
    addEventListener('deviceorientationabsolute', abs);
    setTimeout(() => {
      removeEventListener('devicemotion', motion);
      removeEventListener('deviceorientation', orient);
      removeEventListener('deviceorientationabsolute', abs);
      resolve(found);
    }, ms);
  });
}

/** Ask iOS for motion permission (must run inside a tap). Resolves true if allowed or not needed. */
export async function requestMotionPermission() {
  const D = window.DeviceMotionEvent, O = window.DeviceOrientationEvent;
  let ok = true;
  for (const E of [D, O]) {
    if (E && typeof E.requestPermission === 'function') {
      const r = await E.requestPermission().catch(() => 'denied');
      if (r !== 'granted') ok = false;
    }
  }
  return ok;
}

/** A gravity vector from accelerationIncludingGravity, normalised so "upright phone" is +y. */
export class GravityFilter {
  constructor(k = 0.2) { this.k = k; this.g = null; this.sign = 0; }
  push(a) {
    if (!a || a.x == null) return this.g;
    let v = { x: a.x, y: a.y, z: a.z };
    if (!this.sign) this.sign = Math.abs(v.y) >= Math.abs(v.z) ? Math.sign(v.y) || 1 : Math.sign(v.z) || 1; // iOS reports the opposite sign
    v = { x: v.x * this.sign, y: v.y * this.sign, z: v.z * this.sign };
    if (!this.g) this.g = v;
    else { const k = this.k; this.g = { x: this.g.x + (v.x - this.g.x) * k, y: this.g.y + (v.y - this.g.y) * k, z: this.g.z + (v.z - this.g.z) * k }; }
    return this.g;
  }
  /** Device tilt in degrees, in deviceorientation's terms: beta (front/back) and gamma (left/right). */
  angles() {
    const g = this.g; if (!g) return null;
    const D = 180 / Math.PI;
    return { beta: Math.atan2(g.y, g.z) * D, gamma: Math.atan2(-g.x, Math.hypot(g.y, g.z)) * D };
  }
}
