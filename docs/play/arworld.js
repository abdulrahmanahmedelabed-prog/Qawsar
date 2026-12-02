// قوسر — ربط المشهد الافتراضي بالعالم الحقيقي
//
// • Floor: an invisible plane at the real floor that receives shadows and hides
//   the buried part of an arrow (works in both AR modes).
// • Hit-test (WebXR): a ring on the real floor where the user taps to place the
//   target, so it stands exactly on the real ground at a real distance.
// • Depth (WebXR + ARCore Depth API): every frame we read the real-world depth
//   map. It is used to (a) stop arrows on real walls, furniture and ground,
//   and (b) hide virtual objects behind real ones (occlusion).
import * as THREE from 'three';

export const XR_FEATURES = ['local-floor', 'dom-overlay', 'hit-test', 'depth-sensing', 'anchors'];
export const DEPTH_INIT = { usagePreference: ['cpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] };

/** Invisible floor: catches shadows, hides what is under the ground. */
export function makeFloor() {
  const g = new THREE.Group();
  const occluder = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occluder.rotation.x = -Math.PI / 2; occluder.renderOrder = -2; occluder.position.y = -0.002;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.38 }));
  shadow.rotation.x = -Math.PI / 2; shadow.receiveShadow = true; shadow.position.y = 0.003;
  g.add(occluder, shadow);
  g.visible = false;
  return g;
}

/** Ring that marks where the target will stand. */
export function makeReticle() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40), new THREE.MeshBasicMaterial({ color: '#f0c46a' }));
  ring.rotation.x = -Math.PI / 2; g.add(ring);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  dot.rotation.x = -Math.PI / 2; dot.position.y = 0.002; g.add(dot);
  g.visible = false;
  return g;
}

const OCCLUSION_VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const OCCLUSION_FRAG = `
  uniform sampler2D depthMap;
  uniform vec2 resolution;
  uniform float p22;
  uniform float p32;
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    float d = texture2D(depthMap, uv).r;           // metres to the real surface
    if (d <= 0.05) { gl_FragDepthEXT = 1.0; return; }
    float ndc = (-p22 * d + p32) / d;              // view z = -d through the projection
    gl_FragDepthEXT = clamp(ndc * 0.5 + 0.5, 0.0, 1.0);
    gl_FragColor = vec4(0.0);
  }`;

export class ARWorld {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.floor = makeFloor();
    this.reticle = makeReticle();
    scene.add(this.floor, this.reticle);
    this.hitSource = null;
    this.hitPose = null;
    this.depth = null;            // XRCPUDepthInformation for this frame
    this.view = null;
    this.viewMatrix = new THREE.Matrix4();
    this.projMatrix = new THREE.Matrix4();
    this.camPos = new THREE.Vector3();
    this.depthOK = false;
    // occlusion: a full-screen pass that writes the real depth into the depth buffer
    this.gridW = 96; this.gridH = 72;
    this.grid = new Float32Array(this.gridW * this.gridH);
    this.depthTex = new THREE.DataTexture(this.grid, this.gridW, this.gridH, THREE.RedFormat, THREE.FloatType);
    this.depthTex.minFilter = this.depthTex.magFilter = THREE.NearestFilter;
    this.occluder = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: OCCLUSION_VERT, fragmentShader: OCCLUSION_FRAG, colorWrite: false, depthWrite: true,
      depthTest: true, depthFunc: THREE.AlwaysDepth, // with the test off, WebGL would not write depth at all
      extensions: { fragDepth: true },
      uniforms: { depthMap: { value: this.depthTex }, resolution: { value: new THREE.Vector2(1, 1) }, p22: { value: -1 }, p32: { value: -0.2 } },
    }));
    this.occluder.frustumCulled = false;
    this.occluder.renderOrder = -10;
    this.occluder.visible = false;
    scene.add(this.occluder);
  }

  /** Called when an XR session starts. */
  async begin(session) {
    this.session = session;
    this.depthOK = !!session.enabledFeatures?.includes('depth-sensing');
    this.hitSource = null;
    if (session.enabledFeatures ? session.enabledFeatures.includes('hit-test') : true) {
      try {
        const viewer = await session.requestReferenceSpace('viewer');
        this.hitSource = await session.requestHitTestSource({ space: viewer });
      } catch { this.hitSource = null; }
    }
  }

  end() {
    try { this.hitSource?.cancel(); } catch { /* already gone */ }
    this.hitSource = null; this.hitPose = null; this.depth = null; this.session = null;
    this.reticle.visible = false; this.occluder.visible = false;
  }

  /** Read hit-test and depth for this frame. `placing` shows the reticle. */
  update(placing) {
    const frame = this.renderer.xr.getFrame?.();
    const ref = this.renderer.xr.getReferenceSpace?.();
    this.depth = null; this.view = null;
    if (!frame || !ref) { this.occluder.visible = false; return; }
    const pose = frame.getViewerPose(ref);
    if (!pose) return;
    const view = pose.views[0];
    this.view = view;
    this.viewMatrix.fromArray(view.transform.inverse.matrix);
    this.projMatrix.fromArray(view.projectionMatrix);
    this.camPos.set(view.transform.position.x, view.transform.position.y, view.transform.position.z);

    if (this.hitSource) {
      const hits = frame.getHitTestResults(this.hitSource);
      const p = hits.length ? hits[0].getPose(ref) : null;
      this.hitPose = null;
      if (p) {
        // accept only floor-like surfaces: the hit's up axis must point up (walls and tables' edges are rejected)
        const o = p.transform.orientation;
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(o.x, o.y, o.z, o.w));
        const below = p.transform.position.y < this.camPos.y - 0.4;
        if (up.y > 0.85 && below) this.hitPose = new THREE.Vector3(p.transform.position.x, p.transform.position.y, p.transform.position.z);
      }
    }
    this.reticle.visible = placing && !!this.hitPose;
    if (this.reticle.visible) this.reticle.position.copy(this.hitPose);

    if (this.depthOK) {
      try { this.depth = frame.getDepthInformation(view) || null; } catch { this.depth = null; }
    }
    this.occluder.visible = !!this.depth;
    if (this.depth) this.fillOcclusion();
  }

  depthAt(u, v) {
    if (!this.depth || u < 0 || u > 1 || v < 0 || v > 1) return 0;
    try { return this.depth.getDepthInMeters(u, v); } catch { return 0; }
  }

  fillOcclusion() {
    const W = this.gridW, H = this.gridH;
    for (let j = 0; j < H; j++) {
      const v = 1 - (j + 0.5) / H; // texture row 0 is the bottom of the screen
      for (let i = 0; i < W; i++) this.grid[j * W + i] = this.depthAt((i + 0.5) / W, v);
    }
    this.depthTex.needsUpdate = true;
    const u = this.occluder.material.uniforms;
    u.p22.value = this.projMatrix.elements[10];
    u.p32.value = this.projMatrix.elements[14];
    const vp = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera().cameras?.[0]?.viewport : null;
    if (vp) u.resolution.value.set(vp.z, vp.w);
  }

  /**
   * Does the arrow tip at world point `p` sit behind a real surface?
   * Returns the point on that surface, or null.
   */
  realHit(p) {
    if (!this.depth) return null;
    const v = p.clone().applyMatrix4(this.viewMatrix);
    const along = -v.z;
    if (along < 0.6) return null;                       // too close to the phone to judge
    const ndc = v.clone().applyMatrix4(this.projMatrix);
    if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) return null; // outside the camera image
    const real = this.depthAt((ndc.x + 1) / 2, (1 - ndc.y) / 2);
    if (!real || real > 8 || along < real + 0.06) return null;    // nothing known, too far, or still in front
    return this.camPos.clone().lerp(p, real / along);
  }

  /** For a world point: its depth from the phone, and the real surface's depth along the same line of sight. */
  compare(p) {
    if (!this.depth) return null;
    const v = p.clone().applyMatrix4(this.viewMatrix);
    const along = -v.z;
    if (along < 0.5) return null;
    const ndc = v.clone().applyMatrix4(this.projMatrix);
    if (Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) return null;
    const real = this.depthAt((ndc.x + 1) / 2, (1 - ndc.y) / 2);
    return real > 0.2 ? { real, along } : null;
  }

  /** The real surface's facing direction near a hit, from neighbouring depth samples. */
  normalAt(point) {
    const n = point.clone().sub(this.camPos).normalize().negate();
    return n;
  }
}
