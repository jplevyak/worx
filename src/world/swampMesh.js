// ============================================================================
// swampMesh: the trees of the swamps: a tall one with a flared, fluted foot and knees standing up round it, a broad one, a dead one and a stump, all hung with grey moss
// ============================================================================
import { Mesh, clamp, cos, max, mix, pow, rr, rseed, sin } from '../engine/math.js';
import { CELLS, buildLeafCards, leafCard } from './foliage.js';
import { BARK, bole } from './redwoodMesh.js';
import { GIRTH, TALL } from './swamps.js';

// top: how far up the trunk goes, of its height; from: where the first limb leaves it; n: limbs; up, len: how steep and how long, from the lowest to the topmost; flare: how much wider at the foot; leaf: cards to a branch
const FORM = [
  { top: 0.96, from: 0.5, n: 13, up: [0.05, 0.75], len: [3.6, 1.7], flare: 1.55, leaf: 8, moss: 5 },
  { top: 0.55, from: 0.24, n: 9, up: [0.35, 1.2], len: [5.2, 5], flare: 0.8, leaf: 11, moss: 7 },
  { top: 0.98, from: 0.3, n: 8, up: [0.2, 0.9], len: [3.4, 1.2], flare: 1, leaf: 0, moss: 3 },
  { top: 0.9, from: 0.45, n: 3, up: [0.3, 0.7], len: [1.1, 0.7], flare: 1.1, leaf: 0, moss: 2 },
];
export function meshSwampTree(v = 0, lod = 0) {
  const m = new Mesh(), H = TALL[v], R = GIRTH[v], { top, from, n, up, len, flare, leaf, moss } = FORM[v], T = H * top; rseed(2003 + v * 31);
  const lean = [rr(-1, 1) * (v === 1 ? 1.3 : 0.6), rr(-1, 1) * (v === 1 ? 1.3 : 0.6)], mid = (y) => { const t = y / T; return [lean[0] * t * t + 0.14 * sin(t * 7) * t, y, lean[1] * t * t + 0.14 * sin(t * 6 + 1) * t]; };
  const wide = (r, h, y) => r * (1 - (v === 3 ? 0.25 : 0.72) * clamp(y / h, 0, 1)) * (1 + flare * pow(max(0, 1 - y / (v === 1 ? 1.8 : 3)), 2)), furrow = (a, y, far) => (far ? 1 : 1 + (0.17 * sin(7 * a + 0.4) + 0.06 * sin(13 * a)) * pow(max(0, 1 - y / 3.6), 1.2));
  bole(m, { R, H: T, lod, mid, wide, furrow, stop: 1, hollow: false, broken: v > 1, sides: [18, 9, 5][lod], ys: [[-0.6, 0.2, 0.7, 1.3, 2.1, 3.2, 5, 8, 12], [-0.6, 0.7, 2.2, 7], [-0.6, 1.6]][lod].filter((y) => y < T - 0.7) });
  if (!v && lod < 2) for (let k = 0; k < 9; k++) { const a = k * 2.39996, d = rr(1.3, 2.7), h = rr(0.5, 1.25), x = cos(a) * d, z = sin(a) * d, w = rr(0.11, 0.19); if (lod && k > 4) break; m.tube([[x, -0.6, z], [x * 0.98, h * 0.6, z * 0.98], [x * 0.95, h, z * 0.95]], (q) => w * [1.5, 0.95, 0.45][q], lod ? 3 : 6, true, () => BARK); } // its knees
  const cards = [], hang = (p, k) => { const L = rr(1, 2.5) * (v === 3 ? 0.6 : 1), a = rr(0, 6.283); cards.push({ c: [p[0], p[1] - L * 0.48, p[2]], d: [0, -1, 0], s: [cos(a), 0, sin(a)], size: L, thin: 0.42, clump: 900 + k, cell: k, cells: CELLS.moss, tone: rr(-0.12, 0.12) }); };
  for (let k = 0; k < n; k++) {
    const f = n > 1 ? k / (n - 1) : 0, y = mix(from, 0.985, f) * T, a = k * 2.39996 + rr(-0.4, 0.4), c = mid(y), el = mix(up[0], up[1], f) + rr(-0.12, 0.12), L = mix(len[0], len[1], f) * rr(0.8, 1.15), r0 = wide(R, T, y) * mix(0.42, 0.7, f), droop = v < 2 ? 0.1 : -0.04;
    const at = (u) => [c[0] + cos(a) * cos(el) * L * u - sin(a) * 0.12 * L * sin(u * 5), y + sin(el) * L * u - droop * L * u * u, c[2] + sin(a) * cos(el) * L * u + cos(a) * 0.12 * L * sin(u * 5)];
    const us = [[0, 0.3, 0.65, 1], [0, 0.5, 1], [0, 0.9]][lod]; m.tube(us.map(at), (q) => r0 * (1 - 0.86 * us[q]), [6, 4, 3][lod], true, () => BARK);
    for (let s = 0; s < 4; s++) {
      const u = mix(0.4, 1, s / 3), b = at(u), side = s === 3 ? 0 : s & 1 ? 1 : -1, a2 = a + side * rr(0.6, 1.2), l2 = L * (s === 3 ? 0.2 : rr(0.24, 0.42)), end = [b[0] + cos(a2) * l2, b[1] + rr(-0.05, 0.4) * l2, b[2] + sin(a2) * l2];
      if (!lod) m.tube([b, end], (q) => (q ? 0.014 : r0 * (1 - 0.86 * u) * 0.6), 3, false, () => BARK);
      for (let q = 0; q < leaf; q++) { const g = rr(0, 6.283), w = Math.sqrt(rr(0, 1)) * (v ? 1.15 : 0.85); cards.push(leafCard([end[0] + cos(g) * w, end[1] + rr(-0.12, 0.35), end[2] + sin(g) * w], [cos(g), 0.15, sin(g)], rr(0.85, 1.15) * (v ? 1 : 0.85), k * 4 + s)); }
    }
    for (let q = 0; q < moss; q++) hang(at(mix(0.25, 1, (q + rr(0, 0.8)) / moss)), k * 8 + q);
  }
  m.leaves = buildLeafCards(cards, lod, v ? CELLS.oval : CELLS.long);
  return m;
}
