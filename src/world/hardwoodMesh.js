// ============================================================================
// hardwoodMesh: the great oaks and beeches of the east, standing, hollow and fallen
// ============================================================================
import { Mesh, clamp, cos, max, mix, pow, rr, rseed, sin } from '../engine/math.js';
import { CELLS, buildLeafCards, leafCard } from './foliage.js';
import { GIRTH, LOG, LOG_L, LOG_R } from './hardwoods.js';
import { BARK, bole, fallen } from './redwoodMesh.js';

// fork: how high the trunk goes before it is all limbs; from: where the first limb leaves it; n: limbs; up, len: how steep and how long, from the lowest to the topmost
const FORM = [
  { fork: 14, from: 6.5, n: 13, up: [0.28, 1.35], len: [12.5, 16.5], root: 0.75, ribs: 0.05, leaf: 2.3 },
  { fork: 24, from: 13, n: 14, up: [0.62, 1.42], len: [9, 13], root: 0.6, ribs: 0.015, leaf: 2.1 },
  { fork: 10, from: 6, n: 12, up: [0.25, 1.3], len: [10, 14.5], root: 0.5, ribs: 0.07, leaf: 2.2 },
];
const logR = (x) => mix(LOG_R[0], LOG_R[1], clamp(x / LOG_L + 0.5, 0, 1));

// as in redwoodMesh.js
const bendOf = (v) => { rseed(1701 + v * 23); return [rr(-0.7, 0.7), rr(-0.7, 0.7)]; }, BENDS = FORM.map((_, v) => bendOf(v));
const trunk = (v, bend = BENDS[v]) => {
  const { fork: T, root, ribs } = FORM[v];
  return {
    mid: (y) => { const t = y / T; return [bend[0] * sin(t * 2.6) * t, y, bend[1] * sin(t * 2.2) * t]; },
    wide: (r, h, y) => r * (1 - 0.42 * clamp(y / h, 0, 1)) * (1 + root * pow(max(0, 1 - y / 3.6), 2.6)),
    furrow: (a, y, far) => (far ? 1 : 1 + ribs * sin(9 * a + 0.6 * sin(y * 0.4)) + 0.16 * sin(5 * a + 0.8) * pow(max(0, 1 - y / 4), 1.5)), // the roots stand out at its foot
  };
};
export const barkOf = (v) => { const { mid, wide, furrow } = trunk(v), { fork, from } = FORM[v]; return { clear: Math.min(8, from - 0.9), at: (y, a) => { const c = mid(y); return [c[0], c[2], wide(GIRTH[v], fork, y) * furrow(a, y, false)]; } }; };

export function meshHardwood(v = 0, lod = 0) {
  if (v >= LOG) return fallen(lod, LOG_L, logR, v - LOG);
  const m = new Mesh(), { fork: T, from, n, up, len, leaf } = FORM[v], R = GIRTH[v], { mid, wide, furrow } = trunk(v, bendOf(v));
  bole(m, { R, H: T, lod, mid, wide, furrow, stop: 1, hollow: v === 2, broken: false, sides: [30, 12, 6][lod], ys: [[-0.6, 0.3, 0.9, 1.7, 2.8, 4.4, 7, 10.5, 15, 20], [-0.6, 0.9, 3, 8, 15], [-0.6, 4]][lod].filter((y) => y < T - 1.5) });
  const cards = [];
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1), y = k === n - 1 ? T - 0.3 : mix(from, T - 0.4, pow(f, 0.85)), a = k * 2.39996 + rr(-0.35, 0.35), c = mid(y), el = mix(up[0], up[1], f) + rr(-0.08, 0.08), L = mix(len[0], len[1], f) * rr(0.9, 1.06), wob = rr(-0.16, 0.16), r0 = wide(R, T, y) * mix(0.42, 0.72, f);
    const dx = cos(a), dz = sin(a), at = (u) => { const s = L * u, w = wob * L * sin(u * 5) * 0.35, h = cos(el) * s; return [c[0] + dx * h - dz * w, y + sin(el) * s + 0.09 * L * u * u * (1 - f) + 0.03 * L * sin(u * 7 + k), c[2] + dz * h + dx * w]; };
    const us = [[0, 0.16, 0.36, 0.58, 0.8, 1], [0, 0.4, 0.95], [0, 0.85]][lod]; m.tube(us.map(at), (q) => r0 * (1 - 0.88 * us[q]), [7, 4, 3][lod], true, () => BARK);
    for (let s = 0; s < 6; s++) { // side branches, and the clump of leaves each carries
      const u = mix(0.34, 1, s / 5), b = at(u), side = s === 5 ? 0 : s & 1 ? 1 : -1, a2 = a + side * rr(0.6, 1.15), e2 = s === 5 ? el : rr(0.12, 0.75), l2 = (s === 5 ? 1.6 : rr(2.4, 4.1)) * mix(1, 0.8, u), end = [b[0] + cos(a2) * cos(e2) * l2, b[1] + sin(e2) * l2, b[2] + sin(a2) * cos(e2) * l2];
      if (!lod) m.tube([b, [mix(b[0], end[0], 0.5), mix(b[1], end[1], 0.42), mix(b[2], end[2], 0.5)], end], (q) => r0 * (1 - 0.88 * u) * [0.62, 0.4, 0.12][q] + 0.02, 4, true, () => BARK);
      for (let q = 0; q < 10; q++) { const g = rr(0, 6.283), w = Math.sqrt(rr(0, 1)) * 2.05; cards.push(leafCard([end[0] + cos(g) * w, end[1] + rr(-0.55, 0.9) - 0.12 * w * w, end[2] + sin(g) * w], [cos(g), 0.25, sin(g)], rr(0.85, 1.15) * leaf, k * 6 + s)); }
    }
  }
  m.leaves = buildLeafCards(cards, lod, CELLS.oak);
  return m;
}
