// ============================================================================
// the meshes of the outposts' parts (outposts.js says where they stand, and what of them is solid), each for near by and for a distance
// ============================================================================
import { Mesh, PI, TAU, cos, rr, rseed, sin } from '../engine/math.js';
import { BARK, partCode } from './carpentry.js';
import { GROVE } from './grovemesh.js';
import { AMBER, BRONZE, CELL, CERAMIC, CONCRETE, COPPER, DARK, DRY, FOLIAGE, GLOW, PLATE, ROUGH, RUNE, STEEL } from './masonry.js';
import { block, bolt, gem, hoop, pipe, rod, turned } from './shapes.js';
import { meshCity } from './citymesh.js';
import { meshRoad } from './roadmesh.js';
import { CORNERS, DECKS, FLIGHTS, NEEDLE, RAILS, SCREENS } from './outposts.js';

const WOOD = partCode(BARK, 1);
const B = (m, x0, x1, y0, y1, z0, z1, aux, bev = 0.05) => block(m, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], aux, { bev });
// four legs that lean in as they rise, from half width a at y0 to b at y1, braced n times
function lattice(m, a, b, y0, y1, n, r, far, aux = STEEL) {
  const w = (t) => a + (b - a) * t, y = (t) => y0 + (y1 - y0) * t;
  for (const s of [-1, 1]) for (const q of [-1, 1]) rod(m, [s * a, y0, q * a], [s * b, y1, q * b], r, aux, { sides: far ? 4 : 8 });
  for (let k = 0; k < n; k++) {
    const t = k / n, u = (k + 1) / n, c = w(t), d = w(u);
    for (const s of [-1, 1]) { rod(m, [s * c, y(t), -c * s], [s * d, y(u), d * s], r * 0.5, COPPER, { sides: far ? 3 : 5 }); rod(m, [-c * s, y(t), s * c], [d * s, y(u), s * d], r * 0.5, COPPER, { sides: far ? 3 : 5 }); if (!far) { rod(m, [s * d, y(u), -d], [s * d, y(u), d], r * 0.55, aux, { sides: 5 }); rod(m, [-d, y(u), s * d], [d, y(u), s * d], r * 0.55, aux, { sides: 5 }); } }
  }
}
const wheel = (m, y, z, r, far, aux) => { hoop(m, [0, y, z], r, 0.05, aux, { dir: [0, 0, 1], n: far ? 10 : 22, sides: far ? 4 : 6 }); for (let k = 0; k < 4; k++) rod(m, [0, y, z], [r * cos(k * TAU / 4), y + r * sin(k * TAU / 4), z], 0.035, aux, { sides: 5 }); };
const valve = (m, far, shut) => {
  B(m, -0.5, 0.5, -1, 0.25, -0.5, 0.5, CONCRETE, 0.08); turned(m, [0, 0.2, 0], [[0.32, 0], [0.32, 0.12], [0.2, 0.2], [0.2, 0.8], [0.34, 0.9], [0.34, 1.35], [0.2, 1.5], [0, 1.5]], (k) => (k < 2 || k === 4 ? STEEL : COPPER), { sides: far ? 8 : 18 });
  rod(m, [0, 1.2, 0.3], [0, 1.2, 0.62], 0.05, STEEL, { sides: 6 }); wheel(m, 1.2, 0.62, 0.42, far, shut ? DARK : AMBER); gem(m, [0, 1.82, 0], 0.09, 0.12, shut ? 0.935 : AMBER, { sides: 6 });
};
const plates = (m, far) => {
  B(m, -3, 3, -4, 0.5, -0.45, 0.45, CONCRETE, 0.1); B(m, -3, 3, 0.4, 4.8, -0.16, 0.16, PLATE, 0.03); B(m, -3, 3, 4.75, 5, -0.3, 0.3, STEEL, 0.04);
  for (const x of [-2.9, 0, 2.9]) { B(m, x - 0.16, x + 0.16, 0.3, 4.9, -0.34, 0.34, STEEL, 0.04); if (far) continue; for (const y of [1, 2, 3, 4]) for (const s of [-1, 1]) bolt(m, [x, y, s * 0.34], [0, 0, s], 0.05, COPPER); }
  if (far) return; for (const x of [-1.45, 1.45]) for (const s of [-1, 1]) { B(m, x - 1.2, x + 1.2, 2.5, 2.62, s * 0.2 - 0.05, s * 0.2 + 0.05, STEEL, 0.02); B(m, x - 1.1, x + 1.1, 0.7, 2.3, s * 0.17 - 0.03, s * 0.17 + 0.03, x * s > 0 ? 0.2 : DARK, 0.02); } for (let k = 0; k < 7; k++) rod(m, [-2.7 + k * 0.9, 4.95, 0], [-2.7 + k * 0.9, 5.45, 0], 0.045, STEEL, { sides: 4, r1: 0.01 });
};
const beaconArm = (m, y, far, k = 1) => { rod(m, [-1.9 * k, y, 0], [1.9 * k, y, 0], 0.1 * k, STEEL, { sides: 6 }); for (const s of [-1, 1]) { gem(m, [s * 1.9 * k, y - 0.45 * k, 0], 0.3 * k, 0.42 * k, AMBER, { sides: far ? 5 : 8 }); block(m, [s * 1.05 * k, y + 0.5 * k, 0], [0.7 * k, 0.24 * k, 0.05 * k], s > 0 ? COPPER : PLATE, { roll: s * 0.45, bev: 0.02 }); } };
// where they slept
const hut = (m, far, [WALL, TRIM, ROOF, FOOT = CONCRETE, PIN = COPPER, GLIM = AMBER]) => {
  B(m, -3.6, 3.6, -3, 0.1, -2.8, 2.8, FOOT, 0.08); for (const s of [-1, 1]) B(m, s * 3.35 - 0.15, s * 3.35 + 0.15, 0.05, 3.35, -2.7, 2.7, WALL, 0.03); B(m, -3.5, 3.5, 0.05, 3.35, -2.7, -2.4, WALL, 0.03); for (const s of [-1, 1]) B(m, s > 0 ? 0.9 : -3.5, s > 0 ? 3.5 : -0.9, 0.05, 3.35, 2.4, 2.7, WALL, 0.03); B(m, -0.95, 0.95, 2.5, 3.35, 2.4, 2.7, TRIM, 0.03);
  B(m, -3.85, 3.85, 3.3, 3.55, -3.05, 3.05, ROOF, 0.06); block(m, [0, 3.68, 0], [3.4, 0.14, 1.6], TRIM, { bev: 0.06 }); B(m, -0.9, 0.9, -1.4, -0.2, 2.8, 3.5, FOOT, 0.06); if (far) return;
  for (const s of [-1, 1]) { B(m, s * 0.98 - 0.09, s * 0.98 + 0.09, 0.05, 2.6, 2.34, 2.78, TRIM, 0.03); block(m, [s * 2.2, 1.9, 2.72], [0.45, 0.3, 0.04], GLIM, { bev: 0.02 }); for (const y of [1.55, 2.25]) B(m, s * 2.2 - 0.55, s * 2.2 + 0.55, y - 0.05, y + 0.05, 2.68, 2.8, TRIM, 0.02); for (const x of [-3.4, 3.4]) for (const y of [0.5, 1.6, 2.7]) bolt(m, [x, y, s * 2.71], [0, 0, s], 0.05, PIN); }
  turned(m, [2.4, 3.4, -1.4], [[0.18, 0], [0.18, 1.3], [0.3, 1.4], [0.3, 1.55], [0, 1.6]], ROOF, { sides: 10 });
};
// a mirror on its post, tipped to the sky; cracked, a corner of it is gone and lies below
const helio = (m, far, bad) => {
  turned(m, [0, -1, 0], [[0.42, 0], [0.42, 1.15], [0.16, 1.35], [0.12, 2.8]], (k) => (k < 2 ? CERAMIC : COPPER), { sides: far ? 5 : 10 }); const T = -0.62, at = (y, z) => [1.75 + y * cos(T) - z * sin(T), y * sin(T) + z * cos(T)], slab = (x, y, w, h, d, z, aux, bev) => { const [Y, Z] = at(y, z); block(m, [x, Y, Z], [w, h, d], aux, { tilt: T, bev }); };
  if (!bad) { slab(0, 0, 1.6, 1.15, 0.05, 0.04, 0.2, 0.02); slab(0, 0, 1.68, 1.23, 0.05, -0.05, COPPER, 0.03); if (!far) { for (const x of [-0.53, 0.53]) slab(x, 0, 0.025, 1.15, 0.03, 0.09, COPPER, 0.005); slab(0, 0, 1.6, 0.025, 0.03, 0.09, COPPER, 0.005); } } else {
    slab(-0.55, 0, 1.05, 1.15, 0.05, 0.04, 0.2, 0.02); slab(-0.55, 0, 1.13, 1.23, 0.05, -0.05, COPPER, 0.03); slab(1.02, -0.62, 0.55, 0.5, 0.05, 0.04, DARK, 0.02); if (far) return;
    for (const [x, y, r] of [[-0.9, 0.3, 0.9], [-0.5, 0.1, -0.5], [-0.2, 0.5, 0.2], [-1, -0.5, 1.3]]) { const [Y, Z] = at(y, 0.095); block(m, [x, Y, Z], [0.015, 0.5, 0.012], DARK, { tilt: T, roll: r, bev: 0.004 }); }
    for (const [x, z, r, q] of [[1.2, 1.1, 0.5, 0.4], [0.6, 1.5, 1.4, 0.26], [1.7, 0.6, 2.3, 0.3]]) block(m, [x, 0.06, z], [q, 0.03, q * 0.7], 0.2, { yaw: r, tilt: 0.12, bev: 0.01 });
  }
};
// the tower of glass that the mirrors feed: dark, or alight from foot to crown
const glasstower = (m, far, lit) => {
  const L = lit ? AMBER : DARK, G = lit ? 0.935 : CELL; B(m, -3, 3, -4, 0.8, -3, 3, CERAMIC, 0.15); B(m, -2.6, 2.6, 0.8, 1.6, -2.6, 2.6, CERAMIC, 0.12); B(m, -2.3, 2.3, 1.6, 2.4, -2.3, 2.3, COPPER, 0.08);
  turned(m, [0, 2.3, 0], [[1.9, 0], [1.6, 8], [1.35, 18], [1.2, 27], [0, 27]], (k) => (k === 1 ? 0.2 : G), { sides: 8, flat: true }); turned(m, [0, 2.3, 0], [[2.02, 0], [2.02, 0.3], [1.96, 0.3], [1.96, 0]], L, { sides: 8 });
  for (const y of [7, 12, 17, 22, 27]) { const r = 2.05 - (y - 2.3) * 0.028; hoop(m, [0, y, 0], r, 0.13, L, { n: far ? 8 : 28, sides: far ? 4 : 6 }); if (!far) hoop(m, [0, y + 0.32, 0], r - 0.02, 0.06, COPPER, { n: 28 }); }
  for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4, c = cos(a), q = sin(a); pipe(m, [[3.3 * c, -0.5, 3.3 * q], [2.5 * c, 9, 2.5 * q], [1.8 * c, 21, 1.8 * q], [2.1 * c, 30, 2.1 * q], [1.1 * c, 33.4, 1.1 * q]], 0.2, CERAMIC, far ? 5 : 9, far ? 2 : 6); }
  turned(m, [0, 29, 0], [[1.2, 0], [2.3, 0.4], [2.3, 0.7], [0.9, 1]], (k) => (k === 1 ? L : COPPER), { sides: far ? 8 : 24 }); gem(m, [0, 32, 0], 1.15, 2, L, { sides: 8 }); rod(m, [0, 33.8, 0], [0, 37, 0], 0.1, COPPER, { sides: 5, r1: 0.02 });
  if (!far) for (const y of [4, 9.5, 14.5, 19.5, 24.5]) for (let k = 0; k < 4; k++) { const a = k * PI / 2, r = 1.95 - (y - 2.3) * 0.028; block(m, [r * sin(a), y, r * cos(a)], [0.3, 0.9, 0.05], G, { yaw: a, bev: 0.02 }); }
};
// the leaning needle and its dish, and the stair about it: alive, or with the dish hanging
const needle = (m, far, live) => {
  const X = (y) => -NEEDLE.lean * y, L = live ? 0.935 : DARK, dir = [-NEEDLE.lean, 1, 0], l = Math.hypot(...dir), up = dir.map((v) => v / l);
  turned(m, [0.42, -4, 0], [[4, 0], [3.7, 4], [3.1, 9.5], [2.5, 16], [2, 22], [1.7, 26], [1.25, 33], [0.8, 41], [0.45, 49], [0, 49.4]], (k) => (k === 4 ? COPPER : k === 7 ? 0.2 : CERAMIC), { sides: far ? 8 : 26, dir: up, smooth: !far });
  for (const y of [6, 12, 20.5, 27, 34]) hoop(m, [X(y), y, 0], 3.35 - y * 0.063, 0.14, y === 20.5 || y === 34 ? L : COPPER, { dir: up, n: far ? 8 : 28, sides: far ? 4 : 6 }); rod(m, [X(44), 44, 0], [X(49), 49, 0], 0.12, COPPER, { sides: 5, r1: 0.02 }); gem(m, [X(49.4), 49.4, 0], 0.5, 0.8, L, { sides: far ? 5 : 8 });
  // the dish looks out over the sand; dead, it hangs by its arm
  const D = live ? [-0.86, 0.5, 0] : [-0.3, -0.95, 0], h = Math.hypot(...D), d = D.map((v) => v / h), o = live ? [X(38) - 1.4, 38, 0] : [X(38) - 2.4, 35.2, 0], at = (k) => [o[0] + d[0] * k, o[1] + d[1] * k, 0];
  rod(m, [X(38), 38, 0], at(0), 0.32, COPPER, { sides: far ? 5 : 9 }); turned(m, at(-0.2), [[0, 0], [1.1, 0.1], [3, 0.8], [4.6, 1.9], [5, 2.4], [4.8, 2.4], [2.9, 1.1], [1, 0.4], [0, 0.32]], (k) => (k > 4 ? 0.2 : k === 4 ? COPPER : CERAMIC), { sides: far ? 10 : 34, dir: d });
  rod(m, at(0.2), at(4), 0.09, COPPER, { sides: 5 }); gem(m, at(4.2), 0.4, 0.6, L, { sides: 6, dir: d }); if (!far) hoop(m, at(2.25), 4.98, 0.09, L, { dir: d, n: 36 });
  // the stair
  for (const [x0, x1, y0, y1, z0, z1] of DECKS) B(m, x0, x1, y0, y1, z0, z1, CERAMIC, 0.06); for (const [x0, x1, y0, y1, z0, z1] of SCREENS) B(m, x0, x1, y0, y1, z0, z1, 0.2, 0.05); for (const [x0, x1, y0, y1, z0, z1] of RAILS) { B(m, x0, x1, y1 - 0.14, y1, z0, z1, COPPER, 0.03); B(m, x0 + 0.04, x1 - 0.04, y0, y1 - 0.14, z0 + 0.04, z1 - 0.04, CERAMIC, 0.02); }
  const n = far ? 5 : 15; for (const [x0, x1, y0, y1, z0, z1, way] of [...FLIGHTS, [-12.5, -NEEDLE.out, -3, 0, NEEDLE.in, NEEDLE.out, 2]]) for (let k = 0; k < n; k++) {
    const a = k / n, b = (k + 1) / n, y = y0 + (y1 - y0) * b, X0 = x0 + (x1 - x0), Z0 = z0 + (z1 - z0), s = way === 2 ? [x0 + (x1 - x0) * a, x0 + (x1 - x0) * b, z0, z1] : way === 4 ? [X0 - (x1 - x0) * b, X0 - (x1 - x0) * a, z0, z1] : way === 1 ? [x0, x1, z0 + (z1 - z0) * a, z0 + (z1 - z0) * b] : [x0, x1, Z0 - (z1 - z0) * b, Z0 - (z1 - z0) * a];
    B(m, s[0], s[1], y - 0.55, y, s[2], s[3], k % 5 === 4 ? COPPER : CERAMIC, 0.02);
  }
  for (const k of [0, 1, 2, 3, 4]) { const [a, b] = CORNERS[k % 4], y = k * 3 + 2.6; rod(m, [X(y), y - 0.6, 0], [a * 4.6, y, b * 4.6], 0.16, COPPER, { sides: far ? 4 : 7 }); } for (const [a, b] of CORNERS) rod(m, [X(14), 14, 0], [a * 5, 17.6, b * 5], 0.2, COPPER, { sides: far ? 4 : 7 });
  for (const [a, b] of CORNERS) rod(m, [a * 6, -4, b * 6], [a * 6, a > 0 ? 15 : 17.6, b * 6], 0.17, CERAMIC, { sides: far ? 4 : 8 }); if (far) return;
  for (let k = 0; k < 22; k++) { const y = 21.5 + k * 0.9, r = 1.95 - (y - 18) * 0.062; block(m, [X(y) + r + 0.02, y, 0], [0.06, 0.16, 0.22], k % 4 ? DARK : L, { bev: 0.01 }); }
};
const lens = (m, far, out) => { B(m, -0.1, 0.5, 0, 0.5, -0.5, 0.5, COPPER, 0.05); hoop(m, [-0.05, 1.25, 0], 0.66, 0.11, COPPER, { dir: [1, 0, 0], n: far ? 10 : 26 }); rod(m, [0, 1.25, 0], [0.6, 1.25, 0], 0.45, CERAMIC, { sides: far ? 8 : 18 }); if (out) { rod(m, [-0.08, 1.25, 0], [0.02, 1.25, 0], 0.4, DARK, { sides: 12 }); return; } turned(m, [-0.32, 1.25, 0], [[0, 0], [0.34, 0.05], [0.56, 0.22], [0.56, 0.3], [0, 0.34]], 0.935, { sides: far ? 8 : 22, dir: [1, 0, 0] }); if (!far) for (let k = 0; k < 6; k++) { const a = k * TAU / 6; bolt(m, [-0.16, 1.25 + 0.66 * cos(a), 0.66 * sin(a)], [-1, 0, 0], 0.06, AMBER); } };
// a black spire over the graves, and the flame that stands on it once the lamps below are lit
const spire = (m, far, lit) => {
  B(m, -2.2, 2.2, -2, 0.5, -2.2, 2.2, DRY, 0.12); B(m, -1.8, 1.8, 0.4, 1.2, -1.8, 1.8, 0.1, 0.1); block(m, [0, 13, 0], [1.3, 12, 1.3], 0.1, { bev: 0.08, warp: (x, y, z) => { const k = 1 - (y + 12) * 0.024; return [x * k, y, z * k]; } });
  for (const y of [4, 9, 14, 19]) { const w = 1.36 - (y - 1) * 0.031; B(m, -w, w, y - 0.16, y + 0.16, -w, w, BRONZE, 0.04); if (!far) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) B(m, -0.3 + k * 0.3 - 0.06, -0.3 + k * 0.3 + 0.06, y + 1, y + 2.2 + (k % 2) * 0.5, s * (w - 0.06) - 0.04, s * (w - 0.06) + 0.04, lit ? GLOW : RUNE, 0.01); }
  turned(m, [0, 24.8, 0], [[0.5, 0], [0.7, 0.3], [1.5, 1.1], [1.6, 1.5], [1.3, 1.5], [0, 0.9]], BRONZE, { sides: far ? 7 : 18 }); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; rod(m, [1.4 * cos(a), 26, 1.4 * sin(a)], [0.9 * cos(a), 28.4, 0.9 * sin(a)], 0.09, BRONZE, { sides: 5 }); } if (lit) { gem(m, [0, 27.4, 0], 0.95, 1.9, GLOW, { sides: 7 }); gem(m, [0.5, 26.6, 0.3], 0.4, 0.8, GLOW, { sides: 5 }); }
};
// a stone that bears a sign: 0 a crown, 1 a moth, 2 a lamp. on: it has been touched
const wordstone = (m, far, sign, on) => {
  const L = on ? GLOW : RUNE; B(m, -0.8, 0.8, -1, 0.3, -0.8, 0.8, DRY, 0.08); turned(m, [0, 0.2, 0], [[0.62, 0], [0.5, 0.3], [0.42, 0.9], [0.6, 1.2], [0.6, 1.35], [0, 1.35]], 0.1, { sides: far ? 6 : 8, flat: true }); hoop(m, [0, 1.48, 0], 0.56, 0.05, L, { n: far ? 10 : 24 });
  if (sign === 0) { hoop(m, [0, 1.85, 0], 0.36, 0.08, BRONZE, { n: far ? 9 : 20 }); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; rod(m, [0.36 * cos(a), 1.85, 0.36 * sin(a)], [0.44 * cos(a), 2.4, 0.44 * sin(a)], 0.07, BRONZE, { sides: 5, r1: 0.02 }); gem(m, [0.45 * cos(a), 2.44, 0.45 * sin(a)], 0.07, 0.1, L, { sides: 5 }); } }
  else if (sign === 1) { gem(m, [0, 2.15, 0], 0.1, 0.42, BRONZE, { sides: 6 }); for (const s of [-1, 1]) { block(m, [s * 0.48, 2.36, 0], [0.42, 0.28, 0.03], DRY, { roll: s * 0.45, bev: 0.02 }); block(m, [s * 0.34, 1.95, 0], [0.26, 0.2, 0.03], DRY, { roll: s * -0.5, bev: 0.02 }); gem(m, [s * 0.52, 2.4, 0], 0.11, 0.11, L, { sides: 7 }); rod(m, [0, 2.5, 0], [s * 0.2, 2.85, 0], 0.02, BRONZE, { sides: 4 }); } }
  else { turned(m, [0, 1.6, 0], [[0.3, 0], [0.34, 0.12], [0.16, 0.2]], BRONZE, { sides: 10 }); gem(m, [0, 2.12, 0], 0.22, 0.36, L, { sides: 7 }); for (let k = 0; k < 4; k++) { const a = k * PI / 2; rod(m, [0.3 * cos(a), 1.7, 0.3 * sin(a)], [0.26 * cos(a), 2.6, 0.26 * sin(a)], 0.03, BRONZE, { sides: 4 }); } turned(m, [0, 2.55, 0], [[0.36, 0], [0.2, 0.2], [0, 0.32]], BRONZE, { sides: 10 }); }
};
const MAKE = {
  // the tower over the well: a tank on its head, and the beam that lifted the rods
  derrick(m, far) {
    for (const s of [-1, 1]) for (const q of [-1, 1]) B(m, s * 2.6 - 0.7, s * 2.6 + 0.7, -3, 0.5, q * 2.6 - 0.7, q * 2.6 + 0.7, CONCRETE, 0.12);
    lattice(m, 2.6, 2.3, 0.4, 35.5, 8, 0.3, far); turned(m, [0, -1, 0], [[0.75, 0], [0.75, 1.5], [0.5, 1.7], [0.42, 36]], (k) => (k < 2 ? STEEL : COPPER), { sides: far ? 6 : 14 });
    turned(m, [0, 35, 0], [[0, 0], [3.2, 0.7], [4.6, 1.8], [4.6, 9], [4.9, 9.4], [3.5, 11.6], [0.7, 13], [0, 13]], (k) => (k === 3 ? PLATE : k === 4 ? COPPER : STEEL), { sides: far ? 10 : 24 }); rod(m, [0, 47.5, 0], [0, 50.6, 0], 0.12, STEEL, { sides: 5 }); gem(m, [0, 51.2, 0], 0.7, 1, AMBER, { sides: far ? 5 : 8 });
    if (far) return; hoop(m, [0, 38.4, 0], 4.67, 0.11, COPPER, { n: 32 }); hoop(m, [0, 42.4, 0], 4.67, 0.11, COPPER, { n: 32 }); hoop(m, [0, 35.7, 0], 4.9, 0.06, STEEL, { n: 32 }); for (let k = 0; k < 14; k++) { const a = k * TAU / 14; rod(m, [4.9 * cos(a), 34.6, 4.9 * sin(a)], [4.9 * cos(a), 35.7, 4.9 * sin(a)], 0.04, STEEL, { sides: 4 }); } turned(m, [0, 34.5, 0], [[0, 0], [5, 0], [5, 0.14], [0, 0.14]], DARK, { sides: 24 });
    for (let k = 0; k < 62; k++) rod(m, [-0.3, 0.8 + k * 0.54, 2.62 - k * 0.005], [0.3, 0.8 + k * 0.54, 2.62 - k * 0.005], 0.025, STEEL, { sides: 4 }); for (const s of [-0.3, 0.3]) rod(m, [s, 0.4, 2.64], [s, 34.5, 2.3], 0.035, STEEL, { sides: 4 });
  },
  // a boiler on its side, its fire to the front, and the stack
  boiler(m, far) {
    for (const z of [-2.8, 0, 2.6]) B(m, -1.7, 1.7, -3, 0.9, z - 0.4, z + 0.4, CONCRETE, 0.08); turned(m, [0, 2.3, -4], [[0, 0], [1.2, 0.1], [1.9, 0.6], [2, 1.1], [2, 6.4], [1.9, 6.9], [1.3, 7.3], [0, 7.4]], (k) => (k === 3 ? PLATE : STEEL), { sides: far ? 10 : 26, dir: [0, 0, 1] });
    B(m, -0.7, 0.7, 1.2, 2.5, 3.2, 3.5, DARK, 0.05); B(m, -0.5, 0.5, 1.4, 1.75, 3.42, 3.55, AMBER, 0.02); turned(m, [0, 3.8, -2.8], [[0.95, 0], [0.75, 0.6], [0.6, 9.4], [0.85, 9.7], [0.85, 10.1], [0.6, 10.1], [0.5, 8.6]], (k) => (k === 3 ? COPPER : k > 4 ? DARK : STEEL), { sides: far ? 8 : 18 });
    turned(m, [0, 4.2, 0.9], [[0.6, 0], [0.6, 0.55], [0.35, 0.9], [0, 1]], COPPER, { sides: far ? 6 : 14 });
    if (far) return; for (const z of [-2.7, -0.9, 0.9, 2.4]) hoop(m, [0, 2.3, z], 2.04, 0.07, COPPER, { dir: [0, 0, 1], n: 28 }); for (let k = 0; k < 14; k++) { const a = k * TAU / 14; bolt(m, [1.6 * cos(a), 2.3 + 1.6 * sin(a), 3.22], [0, 0, 1], 0.06, COPPER); }
    pipe(m, [[1.9, 2.6, 1.6], [2.5, 2.6, 1.6], [2.6, 1.4, 1.6], [2.6, -0.6, 1.6]], 0.18, COPPER, 9, 4); hoop(m, [0.95, 2.9, 3.35], 0.24, 0.045, STEEL, { dir: [0, 0, 1], n: 14 });
  },
  main(m, far) { pipe(m, [[-3, 0.65, 0], [3, 0.65, 0]], 0.42, PLATE, far ? 7 : 16, 1); for (const x of [-2.9, 0, 2.9]) turned(m, [x - 0.09, 0.65, 0], [[0, 0], [0.55, 0], [0.55, 0.18], [0, 0.18]], COPPER, { sides: far ? 7 : 16, dir: [1, 0, 0] }); for (const x of [-1.6, 1.6]) B(m, x - 0.18, x + 0.18, -2, 0.4, -0.42, 0.42, CONCRETE, 0.05); },
  sump(m, far) { B(m, -1.6, 0.9, -2, 0.35, -0.9, 0.9, CONCRETE, 0.1); pipe(m, [[1.9, 0.65, 0], [0.4, 0.65, 0], [-0.4, 0.4, 0], [-0.5, -1.4, 0]], 0.42, PLATE, far ? 7 : 16, 4); if (!far) { hoop(m, [-0.5, 0.36, 0], 0.62, 0.08, COPPER, { n: 20 }); for (let k = 0; k < 6; k++) bolt(m, [-0.5 + 0.62 * cos(k), 0.42, 0.62 * sin(k)], [0, 1, 0], 0.05, STEEL); } },
  valve: (m, far) => valve(m, far, false), valve_shut: (m, far) => valve(m, far, true),
  // where they slept: iron over a floor of concrete, the doorway open
  hut: (m, far) => hut(m, far, [PLATE, STEEL, DARK]), cabin: (m, far) => hut(m, far, [CERAMIC, COPPER, CELL]), crypt: (m, far) => hut(m, far, [ROUGH, 0.1, DRY, DRY, BRONZE, RUNE]), cottage: (m, far) => hut(m, far, [partCode(BARK, 0), WOOD, FOLIAGE, ROUGH, WOOD, GLOW]),
  plates, corner(m, far) { B(m, -1.3, 1.3, -4, 0.8, -1.3, 1.3, CONCRETE, 0.12); B(m, -1.1, 1.1, 0.7, 6.6, -1.1, 1.1, PLATE, 0.06); B(m, -1.4, 1.4, 6.5, 7.2, -1.4, 1.4, STEEL, 0.08); for (const s of [-1, 1]) for (const q of [-1, 1]) { B(m, s * 1.05 - 0.16, s * 1.05 + 0.16, 0.6, 6.6, q * 1.05 - 0.16, q * 1.05 + 0.16, STEEL, 0.03); B(m, s * 1.1 - 0.25, s * 1.1 + 0.25, 7.1, 7.7, q * 1.1 - 0.25, q * 1.1 + 0.25, STEEL, 0.04); } for (const s of [-1, 1]) { B(m, -0.6, 0.6, 4.6, 4.95, s * 1.1 - 0.06, s * 1.1 + 0.06, AMBER, 0.02); B(m, s * 1.1 - 0.06, s * 1.1 + 0.06, 4.6, 4.95, -0.6, 0.6, AMBER, 0.02); } if (!far) for (const s of [-1, 1]) for (const y of [1.6, 3, 5.8]) for (const x of [-0.6, 0, 0.6]) { bolt(m, [x, y, s * 1.1], [0, 0, s], 0.06, COPPER); bolt(m, [s * 1.1, y, x], [s, 0, 0], 0.06, COPPER); } },
  bars(m, far) {
    for (const s of [-1, 1]) { B(m, s > 0 ? 0.04 : -2.95, s > 0 ? 2.95 : -0.04, -0.2, 4.6, -0.14, 0.14, 0.2, 0.03); rod(m, [s * 0.15, 0.3, 0.2], [s * 2.8, 4.3, 0.2], 0.12, STEEL, { sides: 6 }); for (const y of [0.3, 2.3, 4.3]) B(m, s > 0 ? 0.06 : -2.9, s > 0 ? 2.9 : -0.06, y - 0.14, y + 0.14, -0.24, 0.24, STEEL, 0.03); if (!far) for (const y of [0.3, 2.3, 4.3]) for (let k = 0; k < 4; k++) for (const q of [-1, 1]) bolt(m, [s * (0.5 + k * 0.7), y, q * 0.24], [0, 0, q], 0.06, COPPER); }
    B(m, -1.1, 1.1, 1.6, 1.95, 0.2, 0.42, COPPER, 0.04);
  },
  // broken: one leaf hangs by a corner, the other lies in the way in
  bars_down(m) { block(m, [-2.75, 1.9, -0.9], [0.14, 2.2, 1.4], 0.2, { roll: 0.2, bev: 0.03 }); block(m, [1.4, 0.16, -2.6], [1.4, 0.13, 2.2], 0.2, { yaw: 0.35, bev: 0.03 }); rod(m, [0.6, 0.34, -4.2], [2.4, 0.34, -0.8], 0.11, STEEL, { sides: 6 }); block(m, [0.4, 0.12, 1.2], [0.5, 0.1, 0.3], STEEL, { yaw: 0.8, bev: 0.03 }); },
  siding(m, far) {
    block(m, [0, -1.9, 0], [1.7, 1.86, 11.1], DARK, { bev: 0.2 }); const n = far ? 0 : 30; for (let k = 0; k < n; k++) block(m, [rr(-0.03, 0.03), 0, -10.7 + k * 0.738], [1.3, 0.07, 0.13], k % 3 ? DARK : -0.17, { bev: 0.02, yaw: rr(-0.03, 0.03) });
    for (const s of [-0.85, 0.85]) B(m, s - 0.05, s + 0.05, 0.05, 0.2, -11, 11, STEEL, 0.015); for (const z of [-10.8, 10.8]) { B(m, -1.3, 1.3, 0.7, 1.15, z - 0.2, z + 0.2, z > 0 ? AMBER : STEEL, 0.05); for (const s of [-0.85, 0.85]) B(m, s - 0.15, s + 0.15, -0.5, 1, z - 0.18, z + 0.18, STEEL, 0.03); }
  },
  // the tall mast that passed word from one to the next
  mast(m, far) { B(m, -1, 1, -3, 0.5, -1, 1, CONCRETE, 0.12); lattice(m, 0.8, 0.45, 0.4, 41, 13, 0.13, far); rod(m, [0, 40.5, 0], [0, 45, 0], 0.13, STEEL, { sides: 6 }); gem(m, [0, 45.6, 0], 0.7, 1, AMBER, { sides: far ? 5 : 8 }); for (const y of [21, 31, 41]) beaconArm(m, y, far, 1.9); if (!far) { B(m, -0.45, 0.45, 0.5, 1.7, 0.75, 1.15, STEEL, 0.05); rod(m, [0, 1.3, 1.15], [0.32, 1.95, 1.35], 0.05, COPPER, { sides: 6 }); gem(m, [0.34, 2, 1.36], 0.08, 0.1, AMBER, { sides: 6 }); } },
  glasstower: (m, far) => glasstower(m, far, false), glasstower_lit: (m, far) => glasstower(m, far, true), helio: (m, far) => helio(m, far, false), helio_cracked: (m, far) => helio(m, far, true),
  needle: (m, far) => needle(m, far, true), needle_dead: (m, far) => needle(m, far, false), lens: (m, far) => lens(m, far, false), lens_out: (m, far) => lens(m, far, true),
  spire: (m, far) => spire(m, far, false), spire_lit: (m, far) => spire(m, far, true), ...Object.fromEntries([0, 1, 2].flatMap((k) => [[`wordstone${k}`, (m, far) => wordstone(m, far, k, false)], [`wordstone${k}_on`, (m, far) => wordstone(m, far, k, true)]])),
  // the way up into a tree, what of it goes down into the ground, and the foot of the tree it leads to
  boughstair(m, far) { GROVE.rootstair(m, far); const n = far ? 3 : 9; for (let k = 0; k < n; k++) B(m, -2, 2, -3.5 + 3 * k / n, -3 + 3 * (k + 1) / n, -18 + 6 * k / n, -18 + 6 * (k + 1) / n, partCode(BARK, 0), 0.05); turned(m, [0, -6, 18], [[3, 0], [2.7, 4], [2.5, 6.5]], WOOD, { sides: far ? 7 : 13 }); },
  plinth(m, far) { turned(m, [0, -5, 0], [[0.95, 0], [0.8, 4], [0.95, 4.7], [1, 4.75], [1, 4.97], [0, 4.98]], (k) => (k === 3 ? COPPER : CERAMIC), { sides: far ? 8 : 20 }); },
  screen(m, far) { B(m, -2, 2, -3, 0.5, -0.25, 0.25, CERAMIC, 0.08); B(m, -1.95, 1.95, 0.5, 2.15, -0.12, 0.12, 0.2, 0.03); B(m, -2, 2, 2.1, 2.3, -0.2, 0.2, COPPER, 0.04); for (const x of [-1.95, 0, 1.95]) B(m, x - 0.09, x + 0.09, 0.4, 2.2, -0.2, 0.2, COPPER, 0.03); if (!far) for (const s of [-1, 1]) B(m, -1.8, 1.8, 0.28, 0.36, s * 0.26 - 0.02, s * 0.26 + 0.02, 0.935, 0.01); },
  mast_down(m, far) {
    B(m, -1, 1, -3, 0.5, -1, 1, CONCRETE, 0.12); lattice(m, 0.75, 0.68, 0.4, 3.4, 1, 0.1, far); // and the rest of it across the yard
    const t = new Mesh(); lattice(t, 0.62, 0.36, 0, 15, 6, 0.09, far); beaconArm(t, 11, far); fold(m, t, PI / 2 + 0.15, [0, 2.9, 0.8]);
  },
};
// one mesh laid into another, tipped over towards +z by a and set at p
function fold(m, t, a, p) {
  const c = cos(a), s = sin(a), n = m.p.length / 3;
  for (let k = 0; k < t.p.length; k += 3) m.v(t.p[k] + p[0], t.p[k + 1] * c - t.p[k + 2] * s + p[1], t.p[k + 1] * s + t.p[k + 2] * c + p[2], t.aux[k / 3]);
  for (const i of t.i) m.i.push(i + n);
}
const OF_CITY = ['bunk', 'crates', 'lamp', 'barrier', 'beacon', 'won', 'mirror', 'lantern', 'eye', 'eye_lit', 'beam', 'beam1', 'tomb', 'graves', 'sarcophagus', 'soullamp', 'soullamp_lit', 'stele', 'stele_read', 'column', 'obelisk', 'deadgate', 'livegate', 'cot', 'flame', 'flame_won', 'spring', 'hearttree', 'hearttree_well', 'knot', 'knot_cut', 'deck', 'stall', 'bloom', 'glowpod', 'glowpod_dim', 'mossbed'], OF_ROAD = ['crane', 'wagon'];
export const OUTPOST_KINDS = [...Object.keys(MAKE), ...OF_CITY, ...OF_ROAD];
export function meshOutpost(kind, far) { if (OF_CITY.includes(kind)) return meshCity(kind, far); if (OF_ROAD.includes(kind)) return meshRoad(kind, far); rseed(7300 + OUTPOST_KINDS.indexOf(kind) * 19); rr(0, 1); const m = new Mesh(); MAKE[kind](m, far); return m; }
export const FINE = { spire: 100, tomb: 60, deadgate: 90, column: 50, obelisk: 60, graves: 45, sarcophagus: 40, soullamp: 45, stele: 45, wordstone: 45, hearttree: 90, deck: 80, boughstair: 70, knot: 60, spring: 60, stall: 45, bloom: 34, glasstower: 110, needle: 130, helio: 60, helio_cracked: 60, screen: 50, plinth: 50, mirror: 60, lantern: 60, eye: 60, lens: 60, derrick: 110, mast: 110, crane: 90, boiler: 90, hut: 70, plates: 70, corner: 70, bars: 70, siding: 60, wagon: 60, main: 55, sump: 55, valve: 55, valve_shut: 55, bunk: 40, crates: 50, barrier: 50 };
export const SEEN = { spire: 1500, tomb: 700, deadgate: 1300, column: 600, obelisk: 700, graves: 260, sarcophagus: 200, soullamp: 320, stele: 160, wordstone: 220, hearttree: 1500, deck: 1300, boughstair: 700, knot: 260, spring: 260, stall: 220, bloom: 110, glasstower: 1500, needle: 1500, helio: 520, helio_cracked: 520, screen: 320, plinth: 260, mirror: 260, lantern: 260, eye: 260, lens: 260, beam: 330, beam1: 330, derrick: 1500, mast: 1500, crane: 1300, boiler: 1000, hut: 700, plates: 900, corner: 900, bars: 900, siding: 400, wagon: 500, main: 320, sump: 260, valve: 200, bunk: 60, crates: 260, lamp: 420, barrier: 260, beacon: 420 };
