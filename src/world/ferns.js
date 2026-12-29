// ============================================================================
// ferns and mana crystals: the shapes they come in, how big, and how they stand together
// ============================================================================
// Ferns are of five kinds, and stand about trunks and logs and in hollows, an old one with its young round it. Crystals are of four, one great one with
// small ones at its foot. Worlds begun before these (SHORES in terrain.js) have the shapes, but each where it stood
import { Mesh, PI, TAU, cos, floor, hypot, max, mix, rnd, rr, rseed, sin, sstep } from '../engine/math.js';
import { CELLS, LeafMesh, leafStrip } from './foliage.js';
import { SHORES, fbm2, landH } from './terrain.js';

export const GROUPED = SHORES > 6;
export const SWORD = 0, LADY = 1, BROAD = 2, CURLED = 3, OLD = 4, FERN_KINDS = 5, CRYSTAL_KINDS = 4;
const fr = (v) => v - floor(v);

// ---- how big. v: 0 to 1, evenly spread; there are many small and few large, from 0.42 to 1.75
export const fernSize = (v) => 0.42 * 4.17 ** (v ** 1.25);
// which kind, by where it is ('north', 'east', 'swamp', or the warm coasts) and its size. v: 0 to 1
const COMMON = { north: [0.66, 0.14, 0, 0.2], east: [0.12, 0.66, 0, 0.22], swamp: [0.3, 0.5, 0, 0.2], warm: [0.08, 0.16, 0.6, 0.16] }; // the rest: old ones, or, of the small, those still curled up
export function fernKind(home, sc, v) {
  const C = COMMON[home] || COMMON.warm, last = sc < 0.75 ? CURLED : sc > 0.95 ? OLD : null; let k = 0;
  if (last !== null) { if (v < C[3]) return last; v = (v - C[3]) / (1 - C[3]); }
  for (v *= C[0] + C[1] + C[2]; k < 2 && v >= C[k]; k++) v -= C[k];
  return k;
}
// what the shader has of it (mat 6): from 2 on, a fern, and of which kind
export const fernSeed = (kind, v) => 2 + kind + 0.98 * fr(v);

const frond = (lm, a, L, { from = 0.03, y = 0.06, up, drop, width, roll = 0.2, aux = (u) => 0.12 + 0.73 * u, segs = 5 }) => {
  const dx = cos(a), dz = sin(a);
  leafStrip(lm, { path: (u) => [dx * (from + L * u), y + L * (up * u - drop * u * u), dz * (from + L * u)], yaw: a, width, sag: 0.05 * L, roll: rr(-roll, roll), cell: CELLS.fern[0], segs, aux });
};
const ring = (n, off, f) => { for (let i = 0; i < n; i++) f(off + i / n * TAU + rr(-0.22, 0.22), i); };
const DEAD = () => -0.5; // aux of a frond that has gone brown
export function meshFern(kind = BROAD) {
  const m = new Mesh(), lm = new LeafMesh(); rseed(191 + kind * 37);
  m.tube([[0, -0.22, 0], [0, -0.02, 0], [0, 0.07, 0]], (k) => [0.09, 0.085, 0.045][k], 7, true, () => -0.35); // the crown: mostly in the ground, and deep enough for a slope
  if (kind === SWORD) { // stiff, narrow, standing up like a shuttlecock
    ring(9, 0, (a) => frond(lm, a, rr(0.62, 0.86), { up: 1.75, drop: 0.72, width: 0.3 })); ring(6, 0.4, (a) => frond(lm, a, rr(0.34, 0.5), { up: 2.6, drop: 0.7, width: 0.27 }));
  } else if (kind === LADY) { // low and lacy, its tips on the ground
    ring(8, 0, (a) => frond(lm, a, rr(0.95, 1.28), { up: 0.72, drop: 0.7, width: 0.44 })); ring(6, 0.5, (a) => frond(lm, a, rr(0.55, 0.8), { up: 1.1, drop: 0.78, width: 0.36 }));
  } else if (kind === BROAD) {
    ring(9, 0, (a) => frond(lm, a, rr(0.9, 1.3), { up: 0.95, drop: 0.62, width: 0.62 })); ring(6, PI / 5, (a) => frond(lm, a, rr(0.62, 0.92), { up: 1.35, drop: 0.56, width: 0.48 }));
  } else if (kind === CURLED) { // a few open, and the rest still rolled up at the top
    ring(4, 0, (a) => frond(lm, a, rr(0.6, 0.9), { up: 1.15, drop: 0.6, width: 0.36 }));
    ring(5, 0.6, (a, i) => {
      const H = rr(0.42, 0.8), out = 0.07 + 0.05 * (i % 3), dx = cos(a), dz = sin(a), r = 0.075, P = [];
      for (let k = 0; k <= 4; k++) { const u = k / 4; P.push([dx * (0.04 + out * u), 0.04 + H * u, dz * (0.04 + out * u)]); }
      for (let k = 1; k <= 15; k++) { const t = k / 15 * 1.6 * TAU, q = r * (1 - 0.8 * k / 15), c = 0.04 + out - r; P.push([dx * (c + q * cos(t)), 0.04 + H + q * sin(t), dz * (c + q * cos(t))]); }
      m.tube(P, (k) => (k < 4 ? 0.02 - 0.0015 * k : 0.017 - 0.0005 * k), 5, true, () => 0.45);
    });
  } else { // old: half of it brown and lying about its foot
    ring(7, 0.2, (a) => frond(lm, a, rr(0.85, 1.2), { up: 0.98, drop: 0.62, width: 0.54 })); ring(4, 0.7, (a) => frond(lm, a, rr(0.55, 0.8), { up: 1.4, drop: 0.6, width: 0.42 }));
    ring(6, 0.6, (a) => frond(lm, a, rr(0.8, 1.2), { y: 0.05, up: 0.2, drop: 0.24, width: 0.42, roll: 0.45, aux: DEAD, segs: 4 }));
  }
  m.leaves = lm.build(); return m;
}

// ---- how they stand. about: [x, z, r] of the trunks and logs of this ground; within: is a place in it; grows: 0 to 1, how well they grow at a place;
// n: how many clumps to try. Returns { x, z, sc, v, w, yaw } for each: v and w are numbers of its own, 0 to 1. Draws from rnd()
export function clumps(X0, Z0, size, { about = [], n, within, grows }) {
  const out = [], apart = (x, z, sc) => out.every((f) => hypot(f.x - x, f.z - z) > 0.45 * (f.sc + sc));
  const put = (x, z, sc, v) => { const w = rnd(), yaw = rnd() * TAU; if (within(x, z) && apart(x, z, sc)) out.push({ x, z, sc, v, w, yaw }); };
  for (let c = 0; c < n; c++) {
    const by = about.length && rnd() < 0.62 ? about[floor(rnd() * about.length)] : null, a0 = rnd() * TAU; let x = X0 + rnd() * size, z = Z0 + rnd() * size;
    const luck = rnd(), sc = fernSize(rr(0.55, 1)), kin = rnd(), many = 2 + floor(rnd() * 6);
    if (by) { const d = by[2] + 0.35 + 0.5 * sc; x = by[0] + cos(a0) * d; z = by[1] + sin(a0) * d; }
    const well = grows(x, z); if (luck > well || luck > well * (by ? 0.68 : mix(0.35, 1, hollow(x, z)))) continue;
    put(x, z, sc, kin);
    for (let k = 0; k < many; k++) { // its young: near it, and round the trunk rather than out from it
      const s = fernSize(rnd() * 0.62), d = (0.55 + 1.5 * rnd()) * (0.5 + 0.5 * sc) + 0.3 * s, a = by ? a0 + (rnd() < 0.5 ? 1 : -1) * rr(0.9, 1.9) : rnd() * TAU, own = rnd();
      put(x + cos(a) * d, z + sin(a) * d, s, own < 0.75 ? kin : fr(own * 4)); // most are of its own kind
    }
  }
  return out;
}
// 0 on a rise, 1 in a hollow, where it is damp
export const hollow = (x, z) => sstep(-0.25, 0.35, (landH(x + 4, z) + landH(x - 4, z) + landH(x, z + 4) + landH(x, z - 4)) / 4 - landH(x, z) + 0.35 * (fbm2(x * 0.06, z * 0.06, 2, 2957) - 0.5));

// ---- crystals
export const crystalKind = (seed, sc) => { const v = fr(seed * 29.3); return sc < 0.6 ? (v < 0.5 ? 2 : v < 0.8 ? 1 : 3) : v < 0.34 ? 0 : v < 0.6 ? 1 : v < 0.76 ? 2 : 3; };
// each shard: where its foot is, how it leans, how long and how thick
const SHARDS = [
  [[0, 0, 0, 0, 0, 2.1, 0.28], [0.24, 0, 0.14, 0.32, 0.20, 1.55, 0.21], [-0.22, 0, 0.18, -0.36, 0.26, 1.40, 0.19], [0.06, 0, -0.26, 0.12, -0.40, 1.30, 0.18], [-0.28, 0, -0.16, -0.48, -0.28, 1.05, 0.16], [0.32, 0, -0.18, 0.52, -0.25, 0.92, 0.14]],
  [[0, 0, 0, 0.05, -0.04, 2.75, 0.33], [0.30, 0, 0.10, 0.22, 0.10, 1.05, 0.17], [-0.16, 0, 0.28, -0.16, 0.30, 0.78, 0.15], [-0.24, 0, -0.20, -0.42, -0.30, 0.55, 0.12]], // a spire
  [[0, 0, 0, 0.12, 0.08, 0.95, 0.20], ...Array.from({ length: 9 }, (_, i) => { const a = i * 2.39996, r = 0.16 + 0.03 * i, t = 0.55 + 0.09 * i; return [cos(a) * r, 0, sin(a) * r, cos(a) * t, sin(a) * t, 1.12 - 0.05 * i - 0.12 * (i % 3), 0.15 - 0.006 * i]; })], // low, and spread like a hand
  [[0, 0, 0, 0.42, 0.06, 2.05, 0.27], [0.10, 0, 0.30, 0.52, 0.10, 1.65, 0.20], [-0.06, 0, -0.30, 0.36, -0.02, 1.45, 0.21], [-0.32, 0, 0.06, 0.30, 0.10, 1.15, 0.17], [0.34, 0, -0.12, 0.70, -0.08, 0.95, 0.15], [-0.30, 0, -0.30, -0.34, -0.36, 0.5, 0.12]], // all leaning one way
];
export function meshCrystal(kind = 0) {
  const m = new Mesh();
  for (const [ox, oy, oz, tx, tz, len, rad] of SHARDS[kind]) {
    const l = hypot(tx, 1, tz), uy = 1 / l, ux = tx / l, uz = tz / l, rl = hypot(uz, ux), rx = rl < 0.01 ? 1 : uz / rl, ry = 0, rz = rl < 0.01 ? 0 : -ux / rl;
    const fx = uy * rz - uz * ry, fy = uz * rx - ux * rz, fz = ux * ry - uy * rx;
    const pt = (h, a, r) => [ox + ux * h + (rx * cos(a) + fx * sin(a)) * r, oy + uy * h + (ry * cos(a) + fy * sin(a)) * r, oz + uz * h + (rz * cos(a) + fz * sin(a)) * r];
    const h1 = len * 0.76, tip = pt(len, 0, 0);
    for (let s = 0; s < 6; s++) { // hard-edged facets: vertices of its own for each
      const a0 = s / 6 * TAU, a1 = (s + 1) / 6 * TAU;
      m.quad(m.v(...pt(0, a0, rad), 0), m.v(...pt(0, a1, rad), 0), m.v(...pt(h1, a1, rad * 0.78), 0.75), m.v(...pt(h1, a0, rad * 0.78), 0.75));
      m.tri(m.v(...pt(h1, a0, rad * 0.78), 0.78), m.v(...pt(h1, a1, rad * 0.78), 0.78), m.v(...tip, 1));
    }
  }
  return m;
}
// a great one and the small ones at its foot, about x, z: { x, z, sc, seed } of each. Draws from rnd()
export function crystalGroup(x, z) {
  const big = rr(1.15, 1.95), seed = rnd(), out = [{ x, z, sc: big, seed }], n = 1 + floor(rnd() * 4), a0 = rnd() * TAU;
  for (let k = 0; k < n; k++) { const a = a0 + k * 2.1 + rr(-0.5, 0.5), sc = rr(0.32, 0.8), d = 0.62 * big + 0.55 * sc + rr(0.15, 1.1); out.push({ x: x + cos(a) * d, z: z + sin(a) * d, sc, seed: fr(seed + rr(0, 0.012)) }); } // of nearly one colour
  return out;
}

// ---- all of one buffer lie in the order of their kinds, so that each kind is drawn at one go. Returns how many there are of each; the nodes are told their new places
export function inOrder(flat, kinds, most, nodes, buf) {
  const n = new Array(most).fill(0), was = flat.slice(), at = []; for (const k of kinds) n[k]++;
  const next = n.map((_, k) => n.slice(0, k).reduce((a, b) => a + b, 0)); kinds.forEach((k, i) => { at[i] = next[k]++; for (let q = 0; q < 12; q++) flat[at[i] * 12 + q] = was[i * 12 + q]; });
  for (const nd of nodes) if (nd.bufKind === buf) { nd.variant = kinds[nd.instIdx]; nd.instIdx = at[nd.instIdx]; if (nd.finalIdx !== undefined) nd.finalIdx = nd.instIdx; } // by either it is taken out of view
  return n;
}
export const reachOf = (mesh) => { let r = 0; const f = new Float32Array(mesh.leaves.vb); for (let i = 0; i < mesh.leaves.nv; i++) r = max(r, hypot(f[i * 5], f[i * 5 + 2])); return r; };
