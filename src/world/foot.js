// ============================================================================
// the foot of a tree, seen when it has been cut through and falls: trunks are open pipes, whose lower end is in the ground
// ============================================================================
import { hypot, qRot } from '../engine/math.js';

export const CUT = -123 / 127; // aux of the sawn face, drawn by wgsl.js the same for every wood

// the open rims of a mesh that lie below y = low, each a ring of places [x, y, z] in the order its faces go round
export function rims(m, low = 0.3) {
  const P = m.p, I = m.i, key = new Map(), at = [], id = (v) => { const k = `${P[v * 3].toFixed(4)},${P[v * 3 + 1].toFixed(4)},${P[v * 3 + 2].toFixed(4)}`; let n = key.get(k); if (n === undefined) { key.set(k, n = at.length); at.push([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]); } return n; };
  const edges = new Map(); // by place, so that a seam in the skin is no rim
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; if (P[a * 3 + 1] < low && P[b * 3 + 1] < low) { const p = id(a), q = id(b); if (p !== q) { const back = `${q}>${p}`; if (edges.has(back)) edges.delete(back); else edges.set(`${p}>${q}`, [p, q]); } } }
  const next = new Map(); for (const [p, q] of edges.values()) next.set(p, q);
  const out = [];
  while (next.size) { const [s] = next.keys(), ring = []; let p = s; while (next.has(p)) { const q = next.get(p); next.delete(p); ring.push(at[p]); p = q; } if (p === s && ring.length > 2) out.push(ring); }
  return out;
}
const middle = (ring) => [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length);
// closes them with a sawn face. Twigs are left as they are
export function closeFoot(m) {
  for (const ring of rims(m)) {
    const c = middle(ring); if (ring.reduce((s, p) => s + hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), 0) / ring.length < 0.03) continue;
    const k = m.v(...c, CUT), v = ring.map((p) => m.v(...p, CUT)); for (let i = 0; i < v.length; i++) m.tri(v[(i + 1) % v.length], v[i], k);
  }
  return m;
}
// which way it leans as it was grown: how far its upper part is to the side, [x, z] for each metre up. Wood and leaves alike
export function leanOf(m) {
  let top = 0; for (let k = 1; k < m.p.length; k += 3) top = Math.max(top, m.p[k]);
  let x = 0, y = 0, z = 0; for (let k = 0; k < m.p.length; k += 3) if (m.p[k + 1] > top * 0.5) { x += m.p[k]; y += m.p[k + 1]; z += m.p[k + 2]; }
  return y > 0 ? [x / y, z / y] : [0, 0];
}
// the same for one that stands turned and tilted by q
export function leanAt([x, z], q) { const p = qRot(q, x, 1, z); return p[1] > 0.2 ? [p[0] / p[1], p[2] / p[1]] : [0, 0]; }
// a tree's mesh, ready to be drawn and felled
export function stand(m) { const lean = leanOf(m); return Object.assign(closeFoot(m).build(), { lean }); }
