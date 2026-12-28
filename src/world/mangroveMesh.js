// ============================================================================
// mangroveMesh: a mangrove: a trunk held up out of the water on arched roots, a low crown of glossy leaves, and the roots it breathes by, standing up out of the mud
// ============================================================================
import { Mesh, cos, mix, pow, rr, rseed, sin } from '../engine/math.js';
import { CELLS, buildLeafCards, leafCard } from './foliage.js';
import { TALL } from './mangroves.js';

const BARK = -0.45, DEEP = -0.75; // its roots go this far under the ground, which may fall away
// foot: where the trunk begins, r: how thick; roots: how many, reach: how far out; limbs, from, len: how many, from where up, how long
const FORM = [
  { foot: 2.1, r: 0.2, roots: 10, reach: [1.1, 2.5], limbs: 8, from: 3.6, len: 3.1, leaf: 0.92 },
  { foot: 1.8, r: 0.23, roots: 11, reach: [1.2, 2.8], limbs: 8, from: 2.7, len: 3.6, leaf: 0.92 },
  { foot: 0.8, r: 0.09, roots: 7, reach: [0.5, 1.2], limbs: 6, from: 1.0, len: 1.6, leaf: 0.7 },
];

// the dead bough of each, bare, low over the water: where it leaves the trunk, and its tip, where a kingfisher sits (game/mudlife.js). None on a bush
export const BOUGH = [[[0, 2.75, 0], [1.35, 2.72, 2.05]], [[0, 2.25, 0], [1.6, 2.2, 2.3]], null];

export function meshMangrove(v = 0, lod = 0) {
  const m = new Mesh(), H = TALL[v], { foot, r, roots, reach, limbs, from, len, leaf } = FORM[v]; rseed(1913 + v * 29);
  const lean = [rr(-0.7, 0.7), rr(-0.7, 0.7)], top = H - len * 0.75, mid = (y) => { const t = Math.max(0, (y - foot) / (top - foot)); return [lean[0] * t * t + 0.12 * sin(t * 6), y, lean[1] * t * t + 0.12 * sin(t * 5 + 1)]; };
  const ys = [[foot * 0.55, foot, mix(foot, top, 0.33), mix(foot, top, 0.66), top], [foot * 0.55, mix(foot, top, 0.5), top], [foot * 0.3, top]][lod];
  m.tube(ys.map(mid), (k) => r * (k ? 1.05 - 0.5 * (ys[k] - foot) / (top - foot) : 0.7), [8, 5, 3][lod], true, () => BARK);
  for (let k = 0; k < roots; k++) { // each leaves the trunk, bows out and goes down
    const a = k * 2.39996 + rr(-0.3, 0.3), y0 = foot * rr(0.55, 1.35), L = mix(reach[0], reach[1], (k * 0.618) % 1) * rr(0.9, 1.1), c = mid(y0), bow = rr(-0.25, 0.25), w = r * rr(0.32, 0.5);
    const at = (u) => { const q = sin(u * 1.5708), d = L * q; return [c[0] + cos(a + bow * u) * d, mix(DEEP, y0, 1 - pow(u, 2.3)), c[2] + sin(a + bow * u) * d]; };
    if (lod < 2 || k % 2 === 0) m.tube([[0, 0.25, 0.5, 0.75, 1], [0, 0.5, 1], [0, 0.55, 1]][lod].map(at), (q) => w * (q ? 1 - 0.1 * q : 1.25) * (lod === 2 ? 1.5 : 1), [5, 3, 3][lod], false, () => BARK);
    const f = rr(0.35, 0.55), b = at(f), e = [b[0] + cos(a + 0.9) * 0.45, DEEP, b[2] + sin(a + 0.9) * 0.45]; // and some send down a second
    if (!lod && k % 3 === 0) m.tube([b, [mix(b[0], e[0], 0.7), mix(b[1], e[1], 0.35), mix(b[2], e[2], 0.7)], e], (q) => w * (0.7 - 0.08 * q), 4, false, () => BARK);
  }
  for (let k = 0; k < (v === 2 ? 6 : 18); k++) { // breathing roots
    const a = rr(0, 6.283), d = mix(0.6, reach[1] * 1.35, Math.sqrt(rr(0, 1))), h = rr(0.14, 0.38), x = cos(a) * d, z = sin(a) * d, tilt = rr(-0.05, 0.05); if (!lod) m.tube([[x, -0.35, z], [x + tilt, h, z + tilt]], (q) => (q ? 0.012 : 0.03), 3, true, () => BARK);
  }
  if (BOUGH[v] && lod < 2) { const [p, e] = BOUGH[v], c = mid(p[1]), k = (u, up) => [mix(c[0], e[0], u), mix(p[1], e[1], u) + up, mix(c[2], e[2], u)]; m.tube(lod ? [c, k(0.5, 0.14), e] : [c, k(0.3, 0.12), k(0.62, 0.13), k(0.85, 0.03), k(1.04, 0)], (q) => (lod ? [0.055, 0.04, 0.022] : [0.06, 0.046, 0.036, 0.029, 0.018])[q], [5, 3][lod], true, () => BARK); if (!lod) { const b = k(0.55, 0.13); m.tube([b, [b[0] + 0.42, b[1] + 0.22, b[2] + 0.12], [b[0] + 0.62, b[1] + 0.2, b[2] + 0.3]], (q) => [0.026, 0.016, 0.007][q], 4, true, () => BARK); } }
  const cards = [];
  for (let k = 0; k < limbs; k++) {
    const f = k / (limbs - 1), y = mix(from, top, f) - (k === limbs - 1 ? 0.05 : 0), a = k * 2.39996 + rr(-0.4, 0.4), c = mid(y), el = mix(0.25, 1.25, f) + rr(-0.12, 0.12), L = len * mix(1, 0.8, f) * rr(0.85, 1.1), r0 = r * mix(0.6, 0.5, f);
    const at = (u) => [c[0] + cos(a) * cos(el) * L * u, y + sin(el) * L * u + 0.12 * L * u * u * (1 - f), c[2] + sin(a) * cos(el) * L * u]; m.tube([[0, 0.45, 1], [0, 0.9], [0, 0.8]][lod].map(at), (q) => r0 * (q ? (q === 1 && !lod ? 0.6 : 0.18) : 1), [5, 3, 3][lod], false, () => BARK);
    for (let s = 0; s < 4; s++) {
      const u = mix(0.45, 1, s / 3), b = at(u), side = s === 3 ? 0 : s & 1 ? 1 : -1, a2 = a + side * rr(0.6, 1.2), l2 = (s === 3 ? 0.35 : rr(0.6, 1.15)) * len / 3.1, end = [b[0] + cos(a2) * l2, b[1] + rr(0.05, 0.45) * l2, b[2] + sin(a2) * l2];
      if (!lod) m.tube([b, end], (q) => (q ? 0.012 : r0 * 0.35), 3, false, () => BARK);
      for (let q = 0; q < 13; q++) { const g = rr(0, 6.283), w = Math.sqrt(rr(0, 1)) * 0.95 * len / 3.1; cards.push(leafCard([end[0] + cos(g) * w, end[1] + rr(-0.3, 0.45), end[2] + sin(g) * w], [cos(g), 0.35, sin(g)], rr(0.85, 1.15) * leaf, k * 4 + s)); }
    }
  }
  m.leaves = buildLeafCards(cards, lod, CELLS.oval);
  return m;
}
