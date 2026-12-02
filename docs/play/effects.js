// قوسر — مؤثرات الإصابة: غبار، قش، شظايا، ريش، اهتزاز السهم، ارتجاج الهدف
// Small particle bursts and spring animations. Works the same in the 3D range
// and in AR (everything is ordinary scene geometry).
import * as THREE from 'three';

/** What each surface does when an arrow hits it. */
export const MATERIALS = {
  straw:   { colors: ['#e8cf7a', '#c9a24c', '#f3e3a6'], count: 26, speed: 2.2, gravity: 6, size: 0.07, life: 0.9, dust: false, embed: 1.0 },
  sand:    { colors: ['#c8a46a', '#b08a52', '#dcc08a'], count: 34, speed: 1.6, gravity: 2.5, size: 0.12, life: 1.4, dust: true, embed: 1.25 },
  wood:    { colors: ['#8a5a2e', '#c49a62', '#5d3a1c'], count: 18, speed: 3.0, gravity: 9, size: 0.06, life: 0.8, dust: false, embed: 0.22 },
  stone:   { colors: ['#b9b2a4', '#8d877c', '#d9d2c3'], count: 22, speed: 3.5, gravity: 9, size: 0.05, life: 0.7, dust: true, embed: 0, bounce: true },
  flesh:   { colors: ['#9b7b5a', '#6b4e33', '#c9ab84'], count: 14, speed: 1.4, gravity: 7, size: 0.06, life: 0.7, dust: false, embed: 0.9 },
  feather: { colors: ['#f2efe8', '#cfc8bc', '#8a8075'], count: 16, speed: 1.2, gravity: 0.8, size: 0.09, life: 2.2, dust: false, embed: 0.9, flutter: true },
};

function circleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.bursts = [];
    this.wobbles = [];
    this.shakes = [];
    this.tex = circleTexture();
  }

  /** Spray particles from `point`, away from the surface along `normal`. */
  burst(kind, point, normal, strength = 1) {
    const m = MATERIALS[kind] || MATERIALS.sand;
    const n = Math.round(m.count * Math.min(1.6, 0.6 + strength * 0.6));
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = [];
    const c = new THREE.Color(), nrm = normal.clone().normalize();
    for (let i = 0; i < n; i++) {
      pos.set([point.x, point.y, point.z], i * 3);
      c.set(m.colors[i % m.colors.length]); col.set([c.r, c.g, c.b], i * 3);
      const r = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      const v = nrm.clone().multiplyScalar(0.6 + Math.random()).add(r.multiplyScalar(0.8)).normalize()
        .multiplyScalar(m.speed * (0.4 + Math.random()) * Math.min(1.5, 0.5 + strength * 0.5));
      if (m.dust) v.y = Math.abs(v.y) * 0.6 + 0.3;
      vel.push(v);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: m.size, map: this.tex, vertexColors: true, transparent: true, depthWrite: false, opacity: 1 });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.bursts.push({ pts, vel, m, t: 0 });
    if (m.dust) this.dustCloud(point, m, strength);
  }

  /** A soft, slowly rising and spreading cloud (sand, stone powder). */
  dustCloud(point, m, strength) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: m.colors[0], transparent: true, opacity: 0.55, depthWrite: false }));
    s.position.copy(point).add(new THREE.Vector3(0, 0.1, 0));
    const base = 0.6 + 0.4 * Math.min(2, strength);
    s.scale.setScalar(base);
    this.scene.add(s);
    this.bursts.push({ sprite: s, base, t: 0, m: { life: 1.6 } });
  }

  /** Arrow shivering after it sticks: a damped vibration about its tip. */
  wobble(arrow, strength = 1) {
    this.wobbles.push({ arrow, base: arrow.quaternion.clone(), amp: THREE.MathUtils.degToRad(1.2 + 2.8 * Math.min(1.5, strength)), t: 0, axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 0).normalize() });
  }

  /** A target or animal jolting from the hit. */
  shake(obj, strength = 1) {
    if (!obj) return;
    const existing = this.shakes.find((s) => s.obj === obj);
    if (existing) { existing.t = 0; existing.amp = Math.max(existing.amp, 0.05 * strength); return; }
    this.shakes.push({ obj, baseX: obj.rotation.x, amp: 0.05 * Math.min(1.5, strength), t: 0 });
  }

  update(dt) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += dt;
      const k = b.t / b.m.life;
      if (b.sprite) {
        b.sprite.position.y += dt * 0.25;
        b.sprite.scale.setScalar(b.base * (1 + k * 2.2));
        b.sprite.material.opacity = 0.55 * (1 - k);
      } else {
        const p = b.pts.geometry.attributes.position;
        for (let j = 0; j < b.vel.length; j++) {
          const v = b.vel[j];
          v.y -= b.m.gravity * dt;
          v.multiplyScalar(1 - Math.min(0.9, dt * (b.m.flutter ? 2.5 : 1.2)));
          if (b.m.flutter) v.x += Math.sin(b.t * 9 + j) * dt * 1.5;
          p.array[j * 3] += v.x * dt; p.array[j * 3 + 1] += v.y * dt; p.array[j * 3 + 2] += v.z * dt;
        }
        p.needsUpdate = true;
        b.pts.material.opacity = 1 - k * k;
      }
      if (k >= 1) {
        const o = b.sprite || b.pts;
        o.removeFromParent(); o.geometry?.dispose(); o.material.dispose();
        this.bursts.splice(i, 1);
      }
    }
    for (let i = this.wobbles.length - 1; i >= 0; i--) {
      const w = this.wobbles[i];
      w.t += dt;
      if (!w.arrow.parent || w.t > 1.2) { w.arrow.quaternion.copy(w.base); this.wobbles.splice(i, 1); continue; }
      const a = w.amp * Math.exp(-w.t * 4.5) * Math.sin(w.t * Math.PI * 2 * 14);
      w.arrow.quaternion.copy(w.base).multiply(new THREE.Quaternion().setFromAxisAngle(w.axis, a));
    }
    for (let i = this.shakes.length - 1; i >= 0; i--) {
      const s = this.shakes[i];
      s.t += dt;
      if (!s.obj.parent || s.t > 0.6) { if (s.obj.parent) s.obj.rotation.x = s.baseX; this.shakes.splice(i, 1); continue; }
      s.obj.rotation.x = s.baseX - s.amp * Math.exp(-s.t * 8) * Math.sin(s.t * Math.PI * 2 * 7);
    }
  }
}
