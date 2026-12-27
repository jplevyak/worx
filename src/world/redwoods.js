// ============================================================================
// redwoods: where the giants of the north stand, and which have come down. The trees themselves are in redwoodMesh.js
// ============================================================================
// A grove is a place of its own: nothing else of any size grows in it, the ground is brown with needles and the grass thin
import { CHK, TAU, clamp, floor, hypot, max, min, sstep } from '../engine/math.js';
import { cardinalAt, fbm2, hash2u, landH } from './terrain.js';

export const KINDS = 4, LOG = 3; // meshes: 0 a tree in its prime, 1 an old one with a broken top, 2 one hollowed by fire, 3 a trunk that lies
export const TALL = [50, 54, 47], GIRTH = [1.65, 2.05, 2.5]; // metres at full size: height, and radius a little above the roots
export const HOLLOW = { r: 1.75, high: 4.4, door: 0.42 }; // the room in a hollow one: how wide, how high, and half the angle its door takes
export const LOG_L = 24, LOG_R = [1.35, 0.5]; // a fallen one: length, and radius at its root and at its top
const CELL = 11, EDGE = 0.45;
// how far north a place is: the shader has the same (duffOf in wgsl.js)
export const northerly = (card) => (card.ring >= 1 ? sstep(0.3, 0.45, card.wN) : 0);

// 0: no grove; up to 1 in the middle of one
export function groveAt(x, z, h = landH(x, z), card = cardinalAt(x, z)) {
  const n = northerly(card); if (n <= 0 || h < 3.6 || h > 23.5) return 0;
  return n * sstep(0.555, 0.63, fbm2(x * 0.0042, z * 0.0042, 3, 2311)) * sstep(3.6, 5.4, h) * sstep(23.5, 20, h);
}
const r01 = (i, j, k) => hash2u(i, j, 2333 + k);

// every place a giant may stand in chunk (ci, cj): { id, x, z, v, sc, yaw, tint }. Of the land only its height is asked, so this is the same whatever has been built or felled there
export function redwoodsIn(ci, cj) {
  const out = [], X0 = ci * CHK, Z0 = cj * CHK;
  for (let i = floor(X0 / CELL); i * CELL < X0 + CHK; i++) for (let j = floor(Z0 / CELL); j * CELL < Z0 + CHK; j++) {
    const x = (i + 0.5) * CELL + (r01(i, j, 0) - 0.5) * 7, z = (j + 0.5) * CELL + (r01(i, j, 1) - 0.5) * 7; if (x < X0 || x >= X0 + CHK || z < Z0 || z >= Z0 + CHK) continue;
    const g = groveAt(x, z); if (g < EDGE || r01(i, j, 2) > 0.35 + 0.55 * g) continue;
    const a = r01(i, j, 3), s = r01(i, j, 4), v = a < 0.3 ? 0 : a < 0.62 ? 0 : a < 0.95 ? 1 : 2, young = a < 0.3;
    out.push({ id: `rw:${i}:${j}`, x, z, v, young, sc: young ? 0.24 + 0.24 * s : v === 2 ? 1 + 0.12 * s : 0.8 + 0.42 * s, yaw: r01(i, j, 5) * TAU, tint: r01(i, j, 6) });
  }
  return out;
}
// and every place one may lie: { x, z, yaw } of its middle
export function logsIn(ci, cj) {
  const out = [];
  for (let k = 0; k < 7 && out.length < 4; k++) {
    const x = (ci + 0.16 + 0.68 * r01(ci * 7 + k, cj, 7)) * CHK, z = (cj + 0.16 + 0.68 * r01(ci * 7 + k, cj, 8)) * CHK;
    if (groveAt(x, z) > 0.6 && r01(ci * 7 + k, cj, 9) < 0.75) out.push({ x, z, yaw: r01(ci * 7 + k, cj, 10) * TAU, sc: 0.8 + 0.4 * r01(ci * 7 + k, cj, 11), tint: r01(ci * 7 + k, cj, 12) });
  }
  return out;
}

// the ids of those that would stand among what was built before there were any
export function amongBuilt(built, near = 14) {
  const ids = new Set(), done = new Map();
  for (const b of built) {
    const r = near + (b.length || 0) * 0.5; if (groveAt(b.x, b.z, 10) <= 0 && groveAt(b.x + r, b.z, 10) <= 0 && groveAt(b.x - r, b.z, 10) <= 0 && groveAt(b.x, b.z + r, 10) <= 0 && groveAt(b.x, b.z - r, 10) <= 0) continue;
    for (let i = floor((b.x - r) / CHK); i <= floor((b.x + r) / CHK); i++) for (let j = floor((b.z - r) / CHK); j <= floor((b.z + r) / CHK); j++) {
      const k = `${i},${j}`; if (!done.has(k)) done.set(k, redwoodsIn(i, j));
      for (const t of done.get(k)) if (hypot(t.x - b.x, t.z - b.z) < r) ids.add(t.id);
    }
  }
  return [...ids];
}

// the heart of the nearest grove to (x, z), or null: [x, z]
export function nearestGrove(x, z, far = 9000) {
  for (let r = 0; r <= far; r += 60) {
    let best = null, most = 0.92; const n = max(1, min(240, floor(r * TAU / 60)));
    for (let k = 0; k < n; k++) { const a = k / n * TAU, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, g = groveAt(X, Z) + clamp(groveAt(X + 40, Z) + groveAt(X - 40, Z) + groveAt(X, Z + 40) + groveAt(X, Z - 40), 0, 4) * 0.01; if (g > most) { most = g; best = [X, Z]; } }
    if (best) return best;
  }
  return null;
}
