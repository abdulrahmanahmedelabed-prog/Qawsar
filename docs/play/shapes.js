// قوسر — أدوات الأشكال: ترتيب الطبقات المسطّحة، وجسم متصل بمقطع متغيّر
import * as THREE from 'three';

/**
 * Material options for a flat layer lying on another surface. A gap of a few millimetres is below the
 * depth buffer's resolution at long range, so layers flicker or vanish; the offset gives them a fixed
 * order at any distance. n = 1 lies on the ground or a board, 2 on top of 1, and so on.
 */
export const layer = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -4 * n });

export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Interpolate rows [u, a, b, …] at u, smoothly. */
export function table(rows) {
  return (u) => {
    let i = 0;
    while (i < rows.length - 2 && u > rows[i + 1][0]) i++;
    const A = rows[i], B = rows[i + 1], k = smooth(A[0], B[0], u);
    return A.slice(1).map((v, j) => v + (B[j + 1] - v) * k);
  };
}

/**
 * One continuous body along a curve in the side plane (xy).
 * radii(u) → [up, side, down]; paint(p, n, u) → THREE.Color for each vertex (so markings are part of
 * the skin, not extra layers); weights(u) → [[bone, weight], …] with `bones` makes it a SkinnedMesh.
 */
export function loft(points, radii, paint, { segs = 36, radial = 20, bones = null, weights = null } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const pos = [], idx = [], us = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, p = curve.getPointAt(u), t = curve.getTangentAt(u), [up, side, down = up] = radii(u);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = c > 0 ? up : down;
      pos.push(p.x - t.y * c * r, p.y + t.x * c * r, s * side); us.push(u);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + (j + 1) % radial, c = a + radial, d = b + radial;
    idx.push(a, b, c, c, b, d);
  }
  for (const [ring, flip] of [[0, false], [segs, true]]) { // close both ends
    const k = pos.length / 3, u = ring / segs, p = curve.getPointAt(u);
    pos.push(p.x, p.y, 0); us.push(u);
    for (let j = 0; j < radial; j++) { const a = ring * radial + j, b = ring * radial + (j + 1) % radial; idx.push(k, flip ? a : b, flip ? b : a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const col = [], P = new THREE.Vector3(), N = new THREE.Vector3();
  us.forEach((u, i) => { P.fromBufferAttribute(g.attributes.position, i); N.fromBufferAttribute(g.attributes.normal, i); const c = paint(P, N, u); col.push(c.r, c.g, c.b); });
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (!bones) return new THREE.Mesh(g, m);
  const si = [], sw = [];
  for (const u of us) { const w = weights(u); for (let k = 0; k < 4; k++) { si.push(w[k]?.[0] || 0); sw.push(w[k]?.[1] || 0); } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const mesh = new THREE.SkinnedMesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
