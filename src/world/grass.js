// ============================================================================
// grass: one clump of blades per terrain vertex on meadow ground. The blades themselves are shaped in the vertex
// shader (W_SOLID vsGrass); here are the clump lists, the blade index buffer and the density settings.
// ============================================================================
import { CHK, abs, ceil, clamp, floor, hypot, max, min, round, sin } from '../engine/math.js';
import { LV } from '../engine/quality.js';
import { BOATS } from '../game/boats.js';
import { buildingPieceD } from '../game/buildings.js';

// blades per clump (a clump covers one 0.75 m terrain cell), draw distance, distance at which half the blades are left
export const GRASS = [
  { blades: 120, range: 80, half: 10, width: 1 },
  { blades: 72, range: 60, half: 9, width: 1.25 },
  { blades: 32, range: 40, half: 8, width: 1.8 },
][LV] ?? { blades: 32, range: 40, half: 8, width: 1.8 };

// The kinds. lo, hi: height, m; wid: of a blade, against the plain one; stiff: 0..1; tuft: its radius, m, with bare ground between (else a sward); odds: that a clump's
// place has one, on lush ground and on dry; fill: share of the blades; every, headW, head: each so-manieth is a stalk, with a head so many blades wide of that colour;
// tint: against the colour of the meadow; own: how far it keeps a green of its own
export const KINDS = {
  soft: { lo: 0.08, hi: 0.3, wid: 0.9, stiff: 0.45 }, // the islands
  beach: { lo: 0.36, hi: 0.8, wid: 1.1, stiff: 0.55, tuft: 0.2, odds: [0.55, 0.55], fill: 0.8, every: 19, headW: 1.6, tint: [1.15, 1.08, 1], head: [0.36, 0.29, 0.16], own: 0.55 },
  sward: { lo: 0.12, hi: 0.4, wid: 1, stiff: 0.4 }, // the north
  tussock: { lo: 0.3, hi: 0.62, wid: 0.8, stiff: 0.62, tuft: 0.17, odds: [0.62, 0.42], every: 17, headW: 1.5, tint: [1.25, 1.12, 0.82], head: [0.21, 0.15, 0.08] },
  cotton: { lo: 0.14, hi: 0.34, wid: 0.8, stiff: 0.5, fill: 0.75, every: 14, headW: 2.5, tint: [0.95, 1, 0.9], head: [0.46, 0.45, 0.4] },
  wisps: { lo: 0.14, hi: 0.34, wid: 0.75, stiff: 0.25, tuft: 0.22, odds: [0.55, 0.3], fill: 0.35, tint: [1.05, 0.95, 0.72] }, // the south
  golden: { lo: 0.55, hi: 1.05, wid: 0.85, stiff: 0.6, tuft: 0.15, odds: [0.42, 0.26], every: 6, headW: 3.6, tint: [0.92, 0.8, 0.46], head: [0.58, 0.45, 0.27] },
  wiry: { lo: 0.18, hi: 0.46, wid: 0.7, stiff: 0.85, tuft: 0.12, odds: [0.45, 0.24], fill: 0.8, tint: [0.55, 0.55, 0.6] }, // the west
  ember: { lo: 0.18, hi: 0.46, wid: 0.7, stiff: 0.85, tuft: 0.12, odds: [0.45, 0.24], fill: 0.8, every: 4, headW: 1, tint: [0.55, 0.55, 0.6], head: [0.62, 0.13, 0.04] },
  meadow: { lo: 0.2, hi: 0.56, wid: 1, stiff: 0.4, every: 13, headW: 1.7, tint: [1.12, 1.03, 0.85], head: [0.3, 0.25, 0.12] }, // the east
  broad: { lo: 0.16, hi: 0.36, wid: 2.9, stiff: 0.1, fill: 0.6, tint: [0.82, 1.02, 0.85] },
  turf: { lo: 0.08, hi: 0.21, wid: 1.05, stiff: 0.6, fill: 0.9, tint: [1.06, 1.02, 0.85] },
  reeds: { lo: 0.85, hi: 1.55, wid: 2.1, stiff: 0.88, tuft: 0.34, odds: [0.8, 0.8], fill: 0.34, every: 6, headW: 2.6, tint: [0.85, 1.05, 0.75], head: [0.17, 0.085, 0.035], own: 0.5 },
  rushes: { lo: 0.4, hi: 0.85, wid: 0.8, stiff: 0.92, tuft: 0.16, odds: [0.7, 0.7], fill: 0.8, every: 9, headW: 2.4, tint: [0.75, 0.92, 0.75], head: [0.22, 0.13, 0.07], own: 0.4 },
};

// ---- the same choice as the shader makes, for whoever hides in the grass. Keep in step with grassKind and vsGrass in wgsl.js
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bits = new DataView(new ArrayBuffer(4)), bitsOf = (x) => { bits.setFloat32(0, x); return bits.getUint32(0); };
export function hash3(a, b, c) { // pcg3 and r01
  const s = (v) => (Math.imul(v, 1664525) + 1013904223) >>> 0; let x = s(a), y = s(b), z = s(c);
  for (let k = 0; k < 2; k++) { x = (x + Math.imul(y, z)) >>> 0; y = (y + Math.imul(z, x)) >>> 0; z = (z + Math.imul(x, y)) >>> 0; if (!k) { x = (x ^ x >>> 16) >>> 0; y = (y ^ y >>> 16) >>> 0; z = (z ^ z >>> 16) >>> 0; } }
  return [x, y, z].map((v) => (v >>> 8) / 16777216);
}
// r: weights of the regions (cardinalAt); y: height of the ground; near: to fresh water; lush; h: hash3 of the place; big, pat: noise; site: siteOf
export function kindAt(r, y, near, lush, h, big, pat, site) {
  const dry = ss(0.52, 0.3, lush), j = (h[0] - 0.5) * 0.3, q = big + (h[1] - 0.5) * 0.12; let k = 'soft';
  if (r.wN > 0.3 + j) k = q > 0.5 ? 'tussock' : q < 0.455 && dry < 0.5 ? 'cotton' : 'sward';
  else if (r.wS > 0.3 + j) k = q > 0.45 ? 'golden' : 'wisps';
  else if (r.wW > 0.3 + j) k = q > 0.49 ? 'ember' : 'wiry';
  else if (r.wE > 0.3 + j) k = q < 0.44 || site < -0.3 ? 'broad' : 'meadow';
  if (y < 3.9 + 2 * (pat - 0.5) + 2 * j && r.wW < 0.3 && near < 0.02) k = 'beach';
  if (y > 13.5 + 3 * j && r.wS < 0.3 && r.wW < 0.3) k = 'turf';
  if (near > 0.1 + 0.2 * h[2] && ss(0.72, 0.82, lush) < 0.5) k = q > 0.43 ? 'reeds' : 'rushes';
  return k;
}
// The noise that the shader reads, from a small copy of its picture. data: N x N, RGBA, rows of N * 4 bytes; repeats, smooth between
export const noiseOf = (data, N) => (u, v) => {
  const x = u * N - 0.5, y = v * N - 0.5, i = floor(x), j = floor(y), fx = x - i, fy = y - j, at = (a, b) => data[(((b % N) + N) % N * N + ((a % N) + N) % N) * 4 + 3] / 255;
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
};
// how tall the clump at p stands, m: 0 where there is none. n: slope [x, z] of the ground; crop: presence, 0..1; rg: cardinalAt(p); gm: [near, , , lush] of the ground map, 0..1
export function clumpTall(p, n, site, crop, rg, gm, noise) {
  if (crop < 0.5) return 0;
  const [x, y, z] = p, ny = Math.sqrt(max(0.04, 1 - n[0] * n[0] - n[1] * n[1])), pat = noise(x * 0.023, z * 0.023), big = noise(x * 0.0071 + 0.37, z * 0.0071 + 0.37), h = hash3(bitsOf(x), bitsOf(z), 40961), lush = gm[3];
  const id = kindAt(rg, y, gm[0], lush, h, big, pat, site), k = KINDS[id], dry = ss(0.52, 0.3, lush), shade = max(0, -site), lee = max(0, site), wood = ss(0.82, 0.95, lush) * max(ss(0.24, 0.34, rg.wN), ss(0.47, 0.57, rg.wE)), dist = hypot(x, z) || 1;
  const war = ss(0.58, 0.88, min(abs(x), abs(z)) / dist * 1.4142) * (rg.ring ? 1 : 0), open = ss(2.5, 4.2, y) * ss(21.5, 16, y) * ss(0.6, 0.8, ny); let cover;
  if (k.tuft) {
    const bare = open * (1 - 0.93 * wood) * (1 - 0.6 * war);
    if (h[2] * 0.97 + 0.015 > (k.odds[0] + (k.odds[1] - k.odds[0]) * dry) * bare * (0.55 + 0.8 * ss(0.35, 0.6, pat)) * (1 - 0.8 * shade) + 0.45 * lee * bare) return 0;
    cover = 0.55 + 0.45 * bare;
  } else cover = open * (1 - 0.28 * dry) * (1 - rg.wS * dry * 0.85) * (1 - rg.wW * (0.35 + 0.45 * dry)) * (1 - rg.wN * dry * 0.55) * (1 - war * 0.7) * (1 - 0.93 * wood) * (1 - 0.62 * shade);
  return min(GRASS_TALL, k.hi * (0.7 + 0.55 * ss(0.3, 0.65, pat)) * (0.45 + 0.55 * cover) * (1 + 0.4 * lee) * (1 - 0.5 * shade) * (k.tuft ? 0.7 + 0.45 * h[1] : cover < 0.2 ? 0 : 1) * (0.36 + 0.64 * clamp((crop - 0.55) / 0.45, 0, 1)));
}
// How well the grass about (x, z) covers one who lies low in it, 0..1. c: the chunk there, with its grass and maps; regionAt: cardinalAt
export function coverIn(c, x, z, regionAt, noise, R = 1.15) {
  const g = c?.grass, map = c?.maps?.[1]; if (!g?.n || !map || !noise) return 0;
  const X0 = c.ci * CHK, Z0 = c.cj * CHK, at = (v) => clamp(floor(v / GCELLW), 0, GCELLS - 1), f = new Float32Array(g.data.buffer), i8 = new Int8Array(g.data.buffer), rg = regionAt(x, z); let sum = 0;
  for (let r = at(z - R - Z0); r <= at(z + R - Z0); r++) for (let q = at(x - R - X0); q <= at(x + R - X0); q++) for (let i = g.start[r * GCELLS + q]; i < g.start[r * GCELLS + q + 1]; i++) {
    const px = f[i * 4], pz = f[i * 4 + 2]; if (hypot(px - x, pz - z) > R) continue;
    const o = i * 16 + 12, m = (clamp(floor((px - X0) / CHK * 128), 0, 127) + 128 * clamp(floor((pz - Z0) / CHK * 128), 0, 127)) * 4;
    sum += ss(0.45, 1, clumpTall([px, f[i * 4 + 1], pz], [i8[o] / 127, i8[o + 2] / 127], i8[o + 1] / 127, i8[o + 3] / 127, rg, [map[m] / 255, 0, 0, map[m + 3] / 255], noise));
  }
  return min(1, sum / 2.6);
}

// what lies and creeps between the grass: pieces to a clump, how far off they are drawn, and the distance at which half are left
export const LITTER = [{ pieces: 20, range: 36, half: 9 }, { pieces: 14, range: 27, half: 8 }, { pieces: 8, range: 17, half: 7 }][LV] ?? { pieces: 8, range: 17, half: 7 };
export const litterPieces = (d, det = 1) => { const q = d / (LITTER.half * det); return d >= LITTER.range * det ? 0 : min(LITTER.pieces, ceil(LITTER.pieces / (1 + q * q))); };
const LOW = 2.2, SHORE = 0.7; // m: below the first no grass grows, and down to the second the sea leaves things on the beach

export const GCELLS = 8, GCELLW = CHK / GCELLS; // culling cells per chunk side
export const GRASS_STRIDE = 16; // position f32x3, then snorm8x4: normal x, what stands by (siteOf), normal z, presence
export const GRASS_TALL = 1.8; // m: the tallest reed, for culling

// Blade k uses vertices k*8 .. k*8+6: three left/right pairs going up, then the tip. Nearer levels use more of them.
const BLADE = [[0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6], [0, 1, 2, 1, 3, 2, 2, 3, 6], [0, 1, 6]];
export function grassIndices() {
  const ib = [], lods = [];
  for (const t of BLADE) {
    lods.push({ first: ib.length, per: t.length });
    for (let k = 0; k < GRASS.blades; k++) for (const i of t) ib.push(k * 8 + i);
  }
  if (ib.length & 1) ib.push(0);
  return { ib: Uint16Array.from(ib), lods };
}

// blades per clump still standing at distance d (the shader uses the same curve)
export const grassBlades = (d, det = 1) => {
  const q = d / (GRASS.half * det);
  return d >= GRASS.range * det ? 0 : min(GRASS.blades, ceil(GRASS.blades / (1 + q * q)));
};

// What stands by each terrain cell of a chunk: above 0 the lee of a rock or log, where grass grows tall; below 0 the shade of a
// tree, or something small to pick up or look at, where it is thin and short. things: [x, z, r, how much -1..1, whether a tree], fading over the last metre.
// Given in 127ths, and odd under a tree, where its leaves lie (vsLitter)
export function siteOf(things, ci, cj) {
  const N = 128, w = CHK / N, X0 = ci * CHK, Z0 = cj * CHK, lee = new Float32Array(N * N), low = new Float32Array(N * N), leafy = new Uint8Array(N * N);
  for (const [x, z, r, k, tree] of things) {
    const to = k > 0 ? lee : low, m = abs(k), i0 = max(0, floor((x - r - X0) / w)), i1 = min(N - 1, floor((x + r - X0) / w)), j0 = max(0, floor((z - r - Z0) / w)), j1 = min(N - 1, floor((z + r - Z0) / w));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const v = m * clamp(r - hypot(X0 + (i + 0.5) * w - x, Z0 + (j + 0.5) * w - z), 0, 1); if (v > to[i + N * j]) to[i + N * j] = v; if (tree && v > 0.15) leafy[i + N * j] = 1;
    }
  }
  return (x, z) => { const o = clamp(floor((x - X0) / w), 0, N - 1) + N * clamp(floor((z - Z0) / w), 0, N - 1); const v = round((low[o] > 0.15 ? -low[o] : lee[o]) * 63) * 2 + leafy[o]; return v / 127; };
}

// Collects the clumps of a chunk, sorted by culling cell. `skip(x, y, z)` leaves ground bare.
// The limits only drop what the shader's meadow mask would zero anyway.
export function packGrass(T, ci, cj, skip, site = () => 0) {
  const { wp, wn, core } = T, X0 = ci * CHK, Z0 = cj * CHK, nC = GCELLS * GCELLS;
  const start = new Uint32Array(nC + 1), dry = new Uint32Array(nC), lo = new Float32Array(nC).fill(1e9), hi = new Float32Array(nC).fill(-1e9);
  const keep = [], cell = [];
  for (const k of core) {
    const x = wp[k], y = wp[k + 1], z = wp[k + 2];
    if (y < SHORE || y > 22.5 || wn[k + 1] < 0.58 || skip(x, y, z)) continue;
    const c = clamp(floor((x - X0) / GCELLW), 0, GCELLS - 1) + GCELLS * clamp(floor((z - Z0) / GCELLW), 0, GCELLS - 1);
    keep.push(k); cell.push(c); start[c + 1]++;
    lo[c] = min(lo[c], y); hi[c] = max(hi[c], y);
  }
  for (let c = 0; c < nC; c++) start[c + 1] += start[c];
  const n = keep.length, data = new ArrayBuffer(n * GRASS_STRIDE), f = new Float32Array(data), i8 = new Int8Array(data), at = start.slice();
  for (let i = 0; i < n; i++) if (wp[keep[i] + 1] >= LOW) dry[cell[i]]++;
  const low = dry.map((m, c) => start[c] + m); for (let c = 0; c < nC; c++) dry[c] += start[c]; // in each cell first the clumps that may have grass, up to dry, then those of the beach
  for (let i = 0; i < n; i++) {
    const k = keep[i], o = wp[k + 1] < LOW ? low[cell[i]]++ : at[cell[i]]++;
    f[o * 4] = wp[k]; f[o * 4 + 1] = wp[k + 1]; f[o * 4 + 2] = wp[k + 2];
    i8[o * 16 + 12] = Math.round(wn[k] * 127); i8[o * 16 + 13] = Math.round(site(wp[k], wp[k + 2]) * 127); i8[o * 16 + 14] = Math.round(wn[k + 2] * 127);
    i8[o * 16 + 15] = 127;
  }
  return { n, data: new Uint8Array(data), start, dry, lo, hi };
}

// Marks clumps under or against placed structures as absent, and all others as present. Returns whether any changed.
export function clearGrass(g, ci, cj, buildings) {
  const f = new Float32Array(g.data.buffer), i8 = new Int8Array(g.data.buffer), X0 = ci * CHK, Z0 = cj * CHK, R = 5;
  const bare = new Set();
  for (const b of buildings) {
    if (BOATS[b.type] || b.type === 'tank' || b.type === 'motorbike' || b.type === 'hovercar' || b.type === 'strider' || b.type === 'carpet') continue; // vehicles move
    for (const p of b.type === 'conveyor' && b.segs?.length ? b.segs : [b]) {
      if (p.x < X0 - R || p.x > X0 + CHK + R || p.z < Z0 - R || p.z > Z0 + CHK + R) continue;
      const c0 = max(0, floor((p.x - R - X0) / GCELLW)), c1 = min(GCELLS - 1, floor((p.x + R - X0) / GCELLW));
      const r0 = max(0, floor((p.z - R - Z0) / GCELLW)), r1 = min(GCELLS - 1, floor((p.z + R - Z0) / GCELLW));
      for (let r = r0; r <= r1; r++) {
        for (let i = g.start[r * GCELLS + c0]; i < g.start[r * GCELLS + c1 + 1]; i++) {
          const x = f[i * 4], y = f[i * 4 + 1], z = f[i * 4 + 2];
          if (abs(x - p.x) < R && abs(z - p.z) < R && buildingPieceD(b, x, y + 0.12, z) > -0.4) bare.add(i);
        }
      }
    }
  }
  let changed = false;
  for (let i = 0; i < g.n; i++) {
    const v = bare.has(i) ? 0 : 127; // a clump that birds have cropped stays so
    if ((i8[i * 16 + 15] < 64) !== (v === 0)) { i8[i * 16 + 15] = v; changed = true; }
  }
  return changed;
}

// Where birds feed, the grass is cropped short, and grows again once they have gone. A clump's presence says how far: 127 at
// its full height, CROPPED at its shortest (see vsGrass). chunksNear(x, z): loaded chunks about a place; write(chunk, from, to): show those clumps
const CROPPED = 70, CROP_STEPS = 8;
export function createGrazing(chunksNear, write) {
  const patches = new Map(); // place -> { x, z, r, k: 0 tall .. 1 cropped, shown }
  function show(p, only) {
    for (const c of only ? [only] : chunksNear(p.x, p.z)) {
      const g = c.grass; if (!g?.n) continue;
      const X0 = c.ci * CHK, Z0 = c.cj * CHK, at = (v) => floor(v / GCELLW), c0 = max(0, at(p.x - p.r - X0)), c1 = min(GCELLS - 1, at(p.x + p.r - X0)), r0 = max(0, at(p.z - p.r - Z0)), r1 = min(GCELLS - 1, at(p.z + p.r - Z0));
      if (c0 > c1 || r0 > r1) continue;
      const f = new Float32Array(g.data.buffer), i8 = new Int8Array(g.data.buffer); let from = 1e9, to = -1;
      for (let r = r0; r <= r1; r++) for (let i = g.start[r * GCELLS + c0]; i < g.start[r * GCELLS + c1 + 1]; i++) {
        const x = f[i * 4], z = f[i * 4 + 2], o = i * 16 + 15;
        if (i8[o] < 64 || hypot(x - p.x, z - p.z) > p.r) continue; // under a building, or outside
        let low = 0; // an uneven edge
        for (const q of patches.values()) low = max(low, q.shown * clamp((q.r - hypot(x - q.x, z - q.z) - 1.2 * abs(sin(x * 1.7 + z * 2.3))) / 1.6, 0, 1));
        const v = round(127 + (CROPPED - 127) * low);
        if (i8[o] !== v) { i8[o] = v; from = min(from, i); to = max(to, i); }
      }
      if (to >= 0) write(c, from, to + 1);
    }
  }
  return {
    update(dt, wanted) { // wanted: [{ x, z, r }] where birds are, or are about to be
      for (const w of wanted) { const key = `${w.x},${w.z}`; if (!patches.has(key)) patches.set(key, { x: w.x, z: w.z, r: w.r, k: 0, shown: 0 }); patches.get(key).wanted = true; }
      for (const [key, p] of patches) {
        p.k = clamp(p.k + (p.wanted ? dt / 1.5 : -dt / 40), 0, 1); p.wanted = false;
        const s = round(p.k * CROP_STEPS) / CROP_STEPS;
        if (s !== p.shown) { p.shown = s; show(p); }
        if (p.k <= 0) patches.delete(key);
      }
    },
    restore(c) { for (const p of patches.values()) show(p, c); },
  };
}
