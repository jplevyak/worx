// ============================================================================
// redwoodMesh: the giants of the north, standing, hollow and fallen
// ============================================================================
import { CUT } from './foot.js';
import { Mesh, TAU, clamp, cos, max, mix, pow, round, rr, rseed, sin } from '../engine/math.js';
import { CELLS, buildLeafCards, sprayCard } from './foliage.js';
import { LOG_PARTS } from './groves.js';
import { GIRTH, HOLLOW, LOG, LOG_L, LOG_R, TALL } from './redwoods.js';

// bark: below 0, as on every tree (mat 12 in wgsl.js); CHAR is what fire has blackened, WOOD where it is broken
export const BARK = -0.45, CHAR = -0.7, WOOD = -0.6;
const FLUTES = 13;
// the trunk is furrowed all the way up, and spreads towards the ground
const wide = (R, H, y) => R * (1 - 0.8 * pow(clamp(y / H, 0, 1), 0.9)) * (1 + 0.5 * pow(max(0, 1 - y / 5), 3));
const furrow = (a, y, far) => (far ? 1 : 1 + 0.055 * sin(FLUTES * a + 0.5 * sin(y * 0.23)) + 0.07 * sin(5 * a + 1.3) * max(0, 1 - y / 9));

const bendOf = (v) => { rseed(1301 + v * 17); return [rr(-0.5, 0.5), rr(-0.5, 0.5)]; }, BENDS = [0, 1, 2].map(bendOf), midOf = (v, [bx, bz] = BENDS[v]) => (y) => { const t = y / TALL[v]; return [bx * sin(t * 2.4) * t, y, bz * sin(t * 2.1) * t]; };
// the bark of a standing one at full size, at height y on its side a: [x, z] of the middle there, and how far out it is. clear: how far up it before the first bough
export const barkOf = (v) => { const mid = midOf(v); return { clear: 7.6, at: (y, a) => { const c = mid(y); return [c[0], c[2], wide(GIRTH[v], TALL[v], y) * furrow(a, y, false)]; } }; };

// a trunk, from under the ground to H * stop. wide(R, H, y): its radius; furrow(a, y, far): what is cut into it all round; mid(y): the middle of it
export function bole(m, { R, H, lod, mid, wide, furrow, stop, hollow, broken, sides, ys }) {
  ys.push(H * stop);
  // a hollow one has its door towards +x, a pointed arch
  const gap = (y) => (hollow && lod < 2 && y < HOLLOW.high ? HOLLOW.door * Math.sqrt(max(0, 1 - y / HOLLOW.high)) : 0);
  if (hollow && lod < 2) ys.splice(0, ys.findIndex((y) => y > HOLLOW.high), -0.6, 0.6, 1.5, 2.4, 3.2, 3.9, HOLLOW.high);
  const rings = ys.map((y) => { const c = mid(max(y, 0)), g = gap(max(y, 0)); return Array.from({ length: sides + 1 }, (_, s) => {
    const a = g + (TAU - 2 * g) * s / sides, r = wide(R, H, max(y, 0)) * furrow(a, y, lod === 2); return m.v(c[0] + cos(a) * r, y, c[2] + sin(a) * r, BARK); }); });
  for (let i = 0; i + 1 < rings.length; i++) for (let s = 0; s < sides; s++) m.quad(rings[i][s], rings[i + 1][s], rings[i + 1][s + 1], rings[i][s + 1]);
  if (lod < 2) { // the cut face underneath, seen when it has been felled
    const y = -0.6, g = gap(0), c = mid(0), r0 = hollow ? HOLLOW.r : 0, ring = (far) => Array.from({ length: sides + 1 }, (_, s) => { const a = g + (TAU - 2 * g) * s / sides, r = far ? wide(R, H, 0) * furrow(a, y, false) : r0; return m.v(c[0] + cos(a) * r, y, c[2] + sin(a) * r, CUT); });
    const o = ring(true), i = r0 ? ring(false) : null, k = i ? 0 : m.v(c[0], y, c[2], CUT);
    for (let s = 0; s < sides; s++) if (i) m.quad(i[s], o[s], o[s + 1], i[s + 1]); else m.tri(k, o[s], o[s + 1]);
  }
  if (broken && lod < 2) { // jagged where the wind took its top
    const c = mid(H * stop), r = wide(R, H, H * stop), n = 7; const t = m.v(c[0], H * stop - 0.3, c[2], WOOD);
    for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, p = m.v(c[0] + cos(a) * r, H * stop, c[2] + sin(a) * r, WOOD), q = m.v(c[0] + cos(b) * r, H * stop, c[2] + sin(b) * r, WOOD), e = m.v(c[0] + cos((a + b) / 2) * r * 0.8, H * stop + rr(0.5, 2.2), c[2] + sin((a + b) / 2) * r * 0.8, WOOD); m.tri(p, e, q); m.tri(p, t, e); m.tri(e, t, q); }
  }
  if (hollow && lod < 2) { // the room inside, burnt black, closing to a point, and the thickness of the wall at its door
    const N = lod ? 9 : 18, hs = [-0.6, 0.6, 1.5, 2.4, 3.2, 3.9, HOLLOW.high], inR = (y) => HOLLOW.r * Math.sqrt(max(0.02, 1 - pow(max(y, 0) / (HOLLOW.high + 0.9), 3)));
    const inner = hs.map((y) => { const g = gap(max(y, 0)); return Array.from({ length: N + 1 }, (_, s) => { const a = g + (TAU - 2 * g) * s / N; return m.v(cos(a) * inR(y), y, sin(a) * inR(y), CHAR); }); });
    for (let i = 0; i + 1 < hs.length; i++) for (let s = 0; s < N; s++) m.quad(inner[i][s + 1], inner[i + 1][s + 1], inner[i + 1][s], inner[i][s]);
    const top = m.v(0, HOLLOW.high + 0.8, 0, CHAR), last = inner[hs.length - 1]; for (let s = 0; s < N; s++) m.tri(last[s + 1], top, last[s]);
    const jamb = (s, y, r) => { const a = (s ? -1 : 1) * gap(max(y, 0)); return m.v(cos(a) * r, y, sin(a) * r, CHAR); };
    for (let s = 0; s < 2; s++) for (let i = 0; i + 1 < hs.length; i++) { const o = (y) => wide(R, H, max(y, 0)) * furrow(s ? TAU - gap(max(y, 0)) : gap(max(y, 0)), y, false), q = [jamb(s, hs[i], inR(hs[i])), jamb(s, hs[i + 1], inR(hs[i + 1])), jamb(s, hs[i + 1], o(hs[i + 1])), jamb(s, hs[i], o(hs[i]))]; if (s) q.reverse(); m.quad(...q); }
  }
}

export function meshRedwood(v = 0, lod = 0) {
  if (v >= LOG) return fallen(lod, LOG_L, logR, v - LOG);
  const m = new Mesh(), H = TALL[v], R = GIRTH[v], broken = v === 1, stop = broken ? 0.93 : 1, mid = midOf(v, bendOf(v));
  bole(m, { R, H, lod, mid, wide, furrow, stop, hollow: v === 2, broken, sides: [39, 13, 7][lod], ys: [[-0.6, 0.4, 1.2, 2.4, 4, 6.5, 10, 15, 21, 28, 36, 43], [-0.6, 1, 4, 11, 22, 36], [-0.6, 5, 24]][lod].filter((y) => y < H * stop - 2) });
  // the crown: short, drooping boughs in no order, from well above the ground, and a few dead stubs below it
  const from = 0.36, cards = [], n = 92;
  for (let k = 0; k < n; k++) {
    const f = pow((k + 0.5) / n, 0.9), y = H * mix(from, stop - 0.015, f) + rr(-0.5, 0.5), a = k * 2.39996 + rr(-0.5, 0.5), c = mid(y), r0 = wide(R, H, y);
    const L = (broken ? mix(5.6, 2.6, f * f) : mix(5.4, 0.9, pow(f, 1.4))) * rr(0.72, 1.22) * (f < 0.1 ? 0.7 : 1), dx = cos(a), dz = sin(a), lift = mix(-0.12, 0.35, f), droop = rr(0.35, 0.6) * (1 - 0.5 * f);
    const at = (u) => [c[0] + dx * (r0 * 0.7 + L * u), c[1] + lift * L * u - droop * L * u * u, c[2] + dz * (r0 * 0.7 + L * u)];
    if (lod < 2) m.tube(lod ? [at(0), at(0.9)] : [at(0), at(0.5), at(0.95)], (q) => (q ? (q === 1 && !lod ? 0.08 : 0.025) : 0.16) * (0.5 + L / 9), lod ? 3 : 5, false, () => -0.5);
    const N = max(3, round(L * 2.1));
    for (let q = 0; q < N; q++) {
      const u = mix(0.22, 0.88, q / (N - 1)), side = q === N - 1 ? 0 : q & 1 ? 1 : -1, a2 = a + side * rr(0.5, 1);
      cards.push(sprayCard(at(u), [cos(a2), lift - 2 * droop * u + rr(-0.3, 0.05), sin(a2)], rr(1.7, 2.35) * (side ? 1 - 0.2 * u : 1) * mix(1, 0.72, f), side * rr(0.25, 0.9) + rr(-0.25, 0.25), [dx, 0, dz], clamp(0.16 + 0.5 * u + 0.18 * f + rr(-0.1, 0.12), 0, 1), k));
    }
  }
  if (!broken) { const c = mid(H); for (let k = 0; k < 9; k++) { const a = k * 2.399, w = 0.8 - 0.08 * k; cards.push({ ...sprayCard([c[0], H - 1.3 + 0.2 * k, c[2]], [cos(a) * w, 0.9, sin(a) * w], 1.7, rr(-0.4, 0.4), [cos(a), 0, sin(a)], 0.8, 9999), fixed: true }); } }
  if (lod < 2) for (let k = 0; k < 7; k++) { const y = H * mix(0.16, 0.36, k / 7), a = k * 2.2 + 0.4, c = mid(y), r = wide(R, H, y), L = rr(0.6, 1.7); m.tube([[c[0] + cos(a) * r * 0.8, y, c[2] + sin(a) * r * 0.8], [c[0] + cos(a) * (r + L), y - 0.15 * L, c[2] + sin(a) * (r + L)]], (q) => (q ? 0.04 : 0.11), 4, true, () => -0.95); }
  m.leaves = buildLeafCards(cards, lod, CELLS.pine);
  return m;
}

// one that lies: along x, its roots at -x, the middle of its girth on the axis. part: which length of it, the root's being 0
export const logR = (x) => mix(LOG_R[0], LOG_R[1], clamp(x / LOG_L + 0.5, 0, 1));
export function fallen(lod, LOG_L, logR, part = 0) {
  const m = new Mesh(), sides = [26, 13, 7][lod], t0 = part / LOG_PARTS - 0.5, t1 = t0 + 1 / LOG_PARTS, xs = lod ? [t0, t1] : [t0, t0 + (part ? 0.5 : 0.32) / LOG_PARTS, t1]; rseed(1411 + part);
  const rings = xs.map((t) => { const x = t * LOG_L, r = logR(x) * (t < -0.49 ? 1.12 : 1); return Array.from({ length: sides }, (_, s) => { const a = s / sides * TAU, q = r * (lod === 2 ? 1 : 1 + 0.045 * sin(FLUTES * a + x * 0.2)); return m.v(x, cos(a) * q, sin(a) * q, BARK); }); });
  for (let i = 0; i + 1 < xs.length; i++) for (let s = 0; s < sides; s++) { const t = (s + 1) % sides; m.quad(rings[i][s], rings[i][t], rings[i + 1][t], rings[i + 1][s]); }
  for (const [x, d] of [[t0 * LOG_L, 1], [t1 * LOG_L, -1]]) { // its ends: broken at the root and the top, sawn between
    const torn = Math.abs(x) > LOG_L * 0.49;
    const c = m.v(x + (torn ? d * 0.35 : 0), 0, 0, WOOD), rim = Array.from({ length: sides }, (_, s) => { const a = s / sides * TAU, q = logR(x) * (torn && d > 0 ? 1.12 : 1) * (lod === 2 ? 1 : 1 + 0.045 * sin(FLUTES * a + x * 0.2)); return m.v(x + (lod || !torn ? 0 : -d * rr(0, 0.25)), cos(a) * q, sin(a) * q, WOOD); });
    for (let s = 0; s < sides; s++) { const t = (s + 1) % sides; if (d > 0) m.tri(rim[s], c, rim[t]); else m.tri(rim[t], c, rim[s]); }
  }
  if (!part && lod < 2) for (let k = 0; k < 9; k++) { // the stumps of its roots
    const a = k / 9 * TAU + rr(-0.2, 0.2), r = logR(-LOG_L / 2), L = rr(0.7, 1.7), x = -LOG_L / 2; m.tube([[x + 0.5, cos(a) * r * 0.6, sin(a) * r * 0.6], [x - 0.15, cos(a) * (r + L * 0.5), sin(a) * (r + L * 0.5)], [x - 0.1 + rr(-0.5, 0.2), cos(a + 0.15) * (r + L), sin(a + 0.15) * (r + L)]], (q) => [0.34, 0.2, 0.06][q], lod ? 4 : 6, true, () => BARK);
  }
  return m;
}
