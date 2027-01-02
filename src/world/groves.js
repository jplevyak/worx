// ============================================================================
// groves: where great trees stand, and which have come down. One rule for the giants of the north (redwoods.js) and the old wood of the east (hardwoods.js)
// ============================================================================
// A grove is a place of its own: nothing else of any size grows in it, the ground is brown with what has fallen and the grass thin
import { CHK, TAU, clamp, floor, hypot, max, min, sstep } from '../engine/math.js';
import { cardinalAt, fbm2, hash2u, landH } from './terrain.js';

export const LOG_PARTS = 4; // one that lies is cut up in so many lengths, each a mesh, and wood, of its own
export const HOLLOW = { r: 1.75, high: 4.4, door: 0.42 }; // the room in a hollow one: how wide, how high, and half the angle its door takes

// spec: tag (of the ids), seed, side(card) 0..1: how far it lies in their part of the world, thick: [from, to] of the noise that makes a grove, low, high: the land they like, [none, all],
// level: about how high it lies, open(x, z) 0..1: less where a way is kept clear, fit(x, z): whether the heart of one may be looked for there,
// cell: metres between places, loose: how far one strays from the middle of its place, kind(a, s) => { v, young, sc }, logs: at most this many in a chunk
export function groves({ tag, seed, side, thick, low, high, cell: CELL, loose, kind, logs, level = 10, open = null, fit = () => true }) {
  // 0: no grove; up to 1 in the middle of one
  const wholeAt = (x, z, h = landH(x, z), card = cardinalAt(x, z)) => {
    const n = side(card); if (n <= 0 || h < low[0] || h > high[0]) return 0;
    return n * sstep(...thick, fbm2(x * 0.0042, z * 0.0042, 3, seed)) * sstep(...low, h) * sstep(...high, h);
  };
  const groveAt = open ? (x, z, h, card) => { const g = wholeAt(x, z, h, card); return g > 0 ? g * open(x, z) : 0; } : wholeAt; // less the ways through it
  const r01 = (i, j, k) => hash2u(i, j, seed + 22 + k);
  // every place one may stand in chunk (ci, cj): { id, x, z, v, sc, yaw, tint }. Of the land only its height is asked, so this is the same whatever has been built or felled there
  const treesIn = (ci, cj) => {
    const out = [], X0 = ci * CHK, Z0 = cj * CHK;
    for (let i = floor(X0 / CELL); i * CELL < X0 + CHK; i++) for (let j = floor(Z0 / CELL); j * CELL < Z0 + CHK; j++) {
      const x = (i + 0.5) * CELL + (r01(i, j, 0) - 0.5) * loose, z = (j + 0.5) * CELL + (r01(i, j, 1) - 0.5) * loose; if (x < X0 || x >= X0 + CHK || z < Z0 || z >= Z0 + CHK) continue;
      const g = groveAt(x, z); if (g < 0.45 || r01(i, j, 2) > 0.35 + 0.55 * g) continue;
      out.push({ id: `${tag}:${i}:${j}`, x, z, ...kind(r01(i, j, 3), r01(i, j, 4)), yaw: r01(i, j, 5) * TAU, tint: r01(i, j, 6) });
    }
    return out;
  };
  // and every place one may lie: { id, x, z, yaw } of its middle
  const logsIn = (ci, cj) => {
    const out = [];
    for (let k = 0; k < 7 && out.length < logs; k++) {
      const x = (ci + 0.16 + 0.68 * r01(ci * 7 + k, cj, 7)) * CHK, z = (cj + 0.16 + 0.68 * r01(ci * 7 + k, cj, 8)) * CHK;
      if (groveAt(x, z) > 0.6 && r01(ci * 7 + k, cj, 9) < 0.75) out.push({ id: `${tag}L:${ci}:${cj}:${k}`, x, z, yaw: r01(ci * 7 + k, cj, 10) * TAU, sc: 0.8 + 0.4 * r01(ci * 7 + k, cj, 11), tint: r01(ci * 7 + k, cj, 12) });
    }
    return out;
  };
  // the ids of those that would stand among what was built before there were any
  const amongBuilt = (built, near = 14) => {
    const ids = new Set(), done = new Map();
    for (const b of built) {
      const r = near + (b.length || 0) * 0.5; if (groveAt(b.x, b.z, level) <= 0 && groveAt(b.x + r, b.z, level) <= 0 && groveAt(b.x - r, b.z, level) <= 0 && groveAt(b.x, b.z + r, level) <= 0 && groveAt(b.x, b.z - r, level) <= 0) continue;
      for (let i = floor((b.x - r) / CHK); i <= floor((b.x + r) / CHK); i++) for (let j = floor((b.z - r) / CHK); j <= floor((b.z + r) / CHK); j++) {
        const k = `${i},${j}`; if (!done.has(k)) done.set(k, treesIn(i, j));
        for (const t of done.get(k)) if (hypot(t.x - b.x, t.z - b.z) < r) ids.add(t.id);
      }
    }
    return [...ids];
  };
  // the heart of the nearest grove to (x, z), or null: [x, z]
  const nearestGrove = (x, z, far = 9000) => {
    for (let r = 0; r <= far; r += 60) {
      let best = null, most = 0.92; const n = max(1, min(240, floor(r * TAU / 60)));
      for (let k = 0; k < n; k++) { const a = k / n * TAU, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, g = groveAt(X, Z) + clamp(groveAt(X + 40, Z) + groveAt(X - 40, Z) + groveAt(X, Z + 40) + groveAt(X, Z - 40), 0, 4) * 0.01; if (g > most && fit(X, Z)) { most = g; best = [X, Z]; } }
      if (best) return best;
    }
    return null;
  };
  return { groveAt, wholeAt, treesIn, logsIn, amongBuilt, nearestGrove };
}

// where a look from o along the unit vector d, no farther than `far`, meets a length of one that lies ({ a, b: the ends of its axis, r: [radius at a, at b] }): metres, or null
export function onLog({ a, b, r }, o, d, far) {
  const ab = b.map((v, i) => v - a[i]), l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  for (let s = 0.2; s < far; s += 0.08) {
    const p = o.map((v, i) => v + d[i] * s - a[i]), t = (p[0] * ab[0] + p[1] * ab[1] + p[2] * ab[2]) / l2; if (t < 0 || t > 1) continue;
    if (hypot(p[0] - ab[0] * t, p[1] - ab[1] * t, p[2] - ab[2] * t) < r[0] + (r[1] - r[0]) * t) return s;
  }
  return null;
}
