// ============================================================================
// swamps: low, drowned hollows in the first two rings of the west: black water at one level, islets of firm ground, and the trees that stand in it. The trees themselves: swampMesh.js
// ============================================================================
// They shape the land, so only worlds begun since there were any have them (kindOf in terrain.js). The road, the outposts and the capital all lie in the ring beyond, and are not touched
import { CHK, PI, TAU, abs, clamp, cos, floor, hypot, max, min, mix, sin, sstep } from '../engine/math.js';
import { memo } from './memo.js';
import { ARCHIPELAGO_R, RING_R } from './rings.js';
import { SHORES, dryH, fbm2, hash2u, inlandOf } from './terrain.js';

export const KINDS = 4; // meshes: 0 a tall one with a flared foot, 1 a broad one on the islets, 2 a dead one, 3 a broken stump
export const TALL = [17, 11, 12, 4.2], GIRTH = [0.62, 0.55, 0.36, 0.42]; // metres at full size: height, and how thick at the height of a head
const CELL = 1150, EDGE = 1.3; // metres between chances of one; how many radii its edge may bulge to
const FIRST = ARCHIPELAGO_R + 700, LAST = RING_R[2] - 900, CLIMB = 0.15; // CLIMB: about how steeply its bed falls from the water's edge
const HOW = ['Weeping', 'Unlit', 'Hollow', 'Widow\'s', 'Drowned', 'Mourner\'s', 'Ashen', 'Long', 'Lanternless', 'Raven', 'Sunken'], WHAT = ['Fen', 'Mire', 'Slough', 'Carr', 'Moss', 'Water', 'Bog'];

const found = memo('swamps');
// the swamp of a cell, { x, z, r, level, name }, or null. It asks only for the land as it would be without any
export function swampOf(i, j) {
  if (SHORES < 6 || i >= 0) return null;
  const key = `${i},${j}`; if (found.has(key)) return found.get(key);
  const h = (k) => hash2u(i, j, 99700 + k); let best = null, least = SHORES >= 8 ? 18 : 14; // the west of new worlds stands higher
  if (h(0) < 0.8) for (let t = 0; t < 14; t++) {
    const r = mix(270, 160, t / 13) * mix(0.88, 1.12, h(40 + t)), e = min(0.5, r * EDGE / CELL), x = (i + mix(e, 1 - e, h(1 + t * 2))) * CELL, z = (j + mix(e, 1 - e, h(2 + t * 2))) * CELL, d = hypot(x, z);
    if (d < FIRST + r || d > LAST - r || -x / d < 0.8 || inlandOf(x, z, d) < r * EDGE + 160) continue;
    let lo = 99, sum = 0; for (let k = 0; k < 20 && lo > 3; k++) { const a = k * PI / 10, y = dryH(x + cos(a) * r * 1.05, z + sin(a) * r * 1.05); lo = min(lo, y); sum += y / 20; }
    if (lo <= 3 || sum >= least) continue; // the lowest country in reach that the sea does not come into
    least = sum; best = { x: Math.round(x), z: Math.round(z), r: Math.round(r), level: Math.round(clamp(lo - 0.7, 2.5, 3) * 100) / 100, name: `The ${HOW[floor(h(90) * HOW.length)]} ${WHAT[floor(h(91) * WHAT.length)]}` };
  }
  found.set(key, best); return best;
}
let S = null; // the one swampAt last found
// how much of a swamp is at x, z: 0 outside, 1 well inside. lastSwamp() says which it was
export function swampAt(x, z) {
  if (SHORES < 6 || x > -FIRST * 0.8 || x < -LAST) return 0;
  const s = swampOf(floor(x / CELL), floor(z / CELL)); if (!s) return 0;
  const d = hypot(x - s.x, z - s.z) / s.r; if (d >= EDGE) return 0;
  S = s; return sstep(1, 0.62, d + (fbm2(x * 0.009, z * 0.009, 3, 2601) - 0.5) * 0.75 * sstep(EDGE, 1, d));
}
export const lastSwamp = () => S;
const SHORE = 0.4; // where its water ends, of swampAt

// the land with the swamp in it: h is what it would be without. Flat, half under water: islets, tussocks, and winding leads deep enough for a canoe. A lip all round holds the water in
export function drown(h, x, z, m = swampAt(x, z)) {
  if (m <= 0) return h; const L = S.level;
  const isles = sstep(0.5, 0.68, fbm2(x * 0.021, z * 0.021, 3, 2611)), tuft = fbm2(x * 0.11, z * 0.11, 2, 2621) - 0.5, lead = 1 - sstep(0.022, 0.05, abs(fbm2(x * 0.0085, z * 0.0085, 2, 2631) - 0.5));
  const bed = L + mix(mix(-0.62, 1.25, isles) + tuft * 0.95, -1.15 + tuft * 0.2, lead * sstep(0.45, 0.65, m));
  const lip = mix(h, max(h, L + 0.4), sstep(0, 0.12, m)), y = mix(lip, max(bed, 1), sstep(0.06, 0.55, m)); // no bed so low that it is taken for the sea's
  return y + max(0, L + 0.4 - y) * sstep(0.02, 0.1, m) * sstep(0.62, SHORE, m);
}
// its water: { level, vx, vz, o } as waterAt() in water.js has it, or null. h: the height of the land there
export function swampWater(x, z, pad, h) {
  const m = swampAt(x, z); if (m < SHORE) return null;
  const o = ((h === undefined ? drown(dryH(x, z), x, z, m) : h) - S.level) / CLIMB; return o < pad ? { level: S.level, vx: 0, vz: 0, o } : null;
}
// whether one comes within r of a place
export function swampNear(x, z, r) {
  if (SHORES < 6 || x > 0) return null;
  for (let j = floor((z - r) / CELL); j <= floor((z + r) / CELL); j++) for (let i = floor((x - r) / CELL); i <= floor((x + r) / CELL); i++) { const s = swampOf(i, j); if (s && hypot(s.x - x, s.z - z) < s.r * EDGE + r) return s; }
  return null;
}
export function nearestSwamp(x, z, far = 9000) {
  let best = null, least = far;
  for (let j = floor((z - far) / CELL); j <= floor((z + far) / CELL); j++) for (let i = floor((x - far) / CELL); i <= min(-1, floor((x + far) / CELL)); i++) { const s = swampOf(i, j), d = s ? hypot(s.x - x, s.z - z) : 1e9; if (d < least) { least = d; best = s; } }
  return best;
}

// every place a tree may stand in chunk (ci, cj): { id, x, z, y, v, sc, yaw, tint }
const GAP = 6.2;
export function swampTreesIn(ci, cj) {
  const out = [], X0 = ci * CHK, Z0 = cj * CHK; if (!swampNear(X0 + CHK / 2, Z0 + CHK / 2, CHK * 0.75)) return out;
  const u = (i, j, k) => hash2u(i, j, 2641 + k);
  for (let i = floor(X0 / GAP); i * GAP < X0 + CHK; i++) for (let j = floor(Z0 / GAP); j * GAP < Z0 + CHK; j++) {
    const x = (i + 0.5) * GAP + (u(i, j, 0) - 0.5) * 4, z = (j + 0.5) * GAP + (u(i, j, 1) - 0.5) * 4; if (x < X0 || x >= X0 + CHK || z < Z0 || z >= Z0 + CHK) continue;
    const m = swampAt(x, z); if (m < 0.35) continue; const L = S.level, y = drown(dryH(x, z), x, z, m), up = y - L; if (up < -0.92) continue; // the leads are kept clear
    const thick = sstep(0.38, 0.6, fbm2(x * 0.03, z * 0.03, 2, 2651)); if (u(i, j, 2) > 0.16 + 0.44 * thick) continue;
    const a = u(i, j, 3), v = up > 0.35 ? (a < 0.5 ? 1 : a < 0.75 ? 0 : a < 0.9 ? 2 : 3) : a < 0.5 ? 0 : a < 0.8 ? 2 : 3;
    out.push({ id: `sw:${i}:${j}`, x, z, y, v, sc: 0.72 + 0.5 * u(i, j, 4), yaw: u(i, j, 5) * TAU, tint: u(i, j, 6) });
  }
  return out;
}

// what lies in wait in the water of chunk (ci, cj) (game/lurker.js): one, or none, where it is deep enough to hide in. { x, z }
const LURKS = [0, 0.4, 0.7]; // the chance of one, by ring
export function lurkerIn(ci, cj, ring) {
  const X0 = ci * CHK, Z0 = cj * CHK; if (!swampNear(X0 + CHK / 2, Z0 + CHK / 2, CHK * 0.6)) return null;
  const h = (k) => hash2u(ci, cj, 2701 + k); if (h(0) > (LURKS[ring] ?? 0.7)) return null; let best = null, most = 0.62;
  for (let k = 0; k < 24; k++) { const x = X0 + 6 + h(1 + k * 2) * (CHK - 12), z = Z0 + 6 + h(2 + k * 2) * (CHK - 12), m = swampAt(x, z); if (m < 0.6) continue; const deep = S.level - drown(dryH(x, z), x, z, m); if (deep > most) { most = deep; best = { x, z }; } }
  return best;
}
// what there is to gather in chunk (ci, cj), in patches: { id, k, x, z, sc, yaw }, k: 0 hushwort, on the islets; 1 cranberries, by the water's edge; 2 peat, on low wet ground
const PATCH = 15, GROWS = [[0.4, 1.6, 0.26, 3], [0.06, 0.42, 0.5, 5], [0.16, 0.8, 0.3, 2]]; // of each: between which heights above the water, how often, and how many together at most
export function swampHerbsIn(ci, cj) {
  const out = [], X0 = ci * CHK, Z0 = cj * CHK; if (!swampNear(X0 + CHK / 2, Z0 + CHK / 2, CHK * 0.75)) return out;
  for (let i = floor(X0 / PATCH); i * PATCH < X0 + CHK; i++) for (let j = floor(Z0 / PATCH); j * PATCH < Z0 + CHK; j++) for (let k = 0; k < 3; k++) {
    const h = (n) => hash2u(i, j, 2761 + k * 40 + n), [lo, hi, odds, most] = GROWS[k]; if (h(0) > odds) continue;
    const px = (i + h(1)) * PATCH, pz = (j + h(2)) * PATCH;
    for (let n = 0, many = 1 + floor(h(3) * most); n < many; n++) {
      const a = h(4) * TAU + n * 2.4, d = n ? 0.8 + 1.5 * h(5 + n) : 0, x = px + cos(a) * d, z = pz + sin(a) * d; if (x < X0 || x >= X0 + CHK || z < Z0 || z >= Z0 + CHK) continue;
      const m = swampAt(x, z); if (m < 0.42) continue; const up = drown(dryH(x, z), x, z, m) - S.level; if (up < lo || up > hi) continue;
      out.push({ id: `hbs:${i}:${j}:${k}:${n}`, k, x, z, sc: 0.85 + 0.4 * h(12 + n), yaw: h(20 + n) * TAU });
    }
  }
  return out;
}
