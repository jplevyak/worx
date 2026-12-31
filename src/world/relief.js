// ============================================================================
// the shape of the land: each people's country has its own
// ============================================================================
// North: glacial U-valleys, sharp cinder crags and localized tilted escarpments (legacy SHORES < 8: stepped plateaus).
// South: wandering erg dunes with isolated wind-scoured inselbergs and talus aprons (legacy: flat-topped mesas).
// West: shield-volcano highlands cut by branching gorges and jagged basalt dikes (legacy: terraced black ground).
// East: sweeping multi-octave rolling hills and broad vales. The war zones: shattered ridges and impact craters.
// All of it larger from ring to ring. Heights are metres above the beach; `inland` runs from 0 at the shore to 1 deep inside.
import { abs, exp, floor, hypot, max, min, mix, pow, sstep } from '../engine/math.js';
import { SHORES, fbm2, gfbm2, hash2u, landH, ridge2 } from './terrain.js';

export const STEEP = 1.5; // rise over run that cannot be walked up (56 degrees)
const EASY = (x, z) => sstep(0.52, 0.6, fbm2(x * 0.013, z * 0.013, 2, 1409)); // where an edge falls away gently enough to be a way up: every hundred metres or so
const EASY8 = (x, z) => sstep(0.50, 0.62, gfbm2(x * 0.0115, z * 0.0115, 2, 1409));

// v in steps of H, each step level but for a little, with a cliff of width w (a share of the step) at its edge
const steps = (v, H, w, flat = 0.14) => { const t = v / H, n = floor(t), u = t - n; return H * (n + flat * u + (1 - flat) * sstep(1 - w, 1, u)); };
const hillsAt = (x, z) => fbm2(x * 0.0075, z * 0.0075, 4, 401);
const hills8 = (x, z) => gfbm2(x * 0.0068, z * 0.0068, 4, 401);

// ---------------------------------------------------------------------------
// SHORES >= 8 natural isotropic continental relief
// ---------------------------------------------------------------------------
function north8(x, z, qx, qz, inland, ridges, ring) {
  // Broad glacial U-valleys carving through ridged iron-country highlands
  const trough = sstep(0.26, 0.62, gfbm2(qx * 0.0031, qz * 0.0031, 3, 1411));
  const crags = ridge2(qx * 0.0082, qz * 0.0082, 3, 1417);
  const v = inland * (5.5 + hills8(qx, qz) * 10.5 * (0.45 + 0.55 * trough) + (ridges * 14 + crags * 8) * (0.35 + 0.65 * trough));
  // Localized tilted escarpment cliffs (~45% of the landscape, sloped tops instead of flat mini-plateaus)
  const benchMask = sstep(0.38, 0.58, gfbm2(qx * 0.0029 + 3.1, qz * 0.0029 - 1.9, 2, 1415));
  const H = 7.2 + ring * 1.9;
  const scarp = steps(v, H, mix(0.045, 0.78, EASY8(x, z)), 0.34);
  return mix(v, scarp, benchMask * sstep(2.5, 6.5, v));
}

const WIND = [0.8, 0.6]; // the way the dunes travel
function south8(x, z, qx, qz, inland, ridges, ring) {
  const far = sstep(0.12, 0.4, inland), easy = EASY8(x, z);
  // Isolated, organically-warped desert inselbergs / sandstone buttes with talus aprons and wind-scoured crests
  const bx = qx + (gfbm2(x * 0.009 + 1.4, z * 0.009 - 2.1, 2, 1421) - 0.5) * 42;
  const bz = qz + (gfbm2(x * 0.009 - 3.2, z * 0.009 + 1.8, 2, 1427) - 0.5) * 42;
  const m = gfbm2(bx * 0.0054, bz * 0.0054, 4, 1423), T = 0.64, soft = mix(0.013, 0.095, easy);
  const apron = sstep(T - 0.085, T - 0.012, m) * (2.6 + ring * 0.6) * far;
  const rock = sstep(T - soft, T + 0.005, m) * far, upper = sstep(T + 0.075, T + 0.098, m) * far;
  const cap = ridge2(bx * 0.016, bz * 0.016, 2, 1429) * 3.2;
  // Sweeping warped erg dunes: gentle windward climb, crisp leeward slip face
  const L = 54 + ring * 14;
  const along = x * WIND[0] + z * WIND[1] + (gfbm2(x * 0.0048, z * 0.0048, 3, 1433) - 0.5) * 165;
  const u = along / L - floor(along / L), across = z * WIND[0] - x * WIND[1];
  const crest = u < 0.78 ? sstep(0, 0.78, u) : 1 - sstep(0.78, 1, u);
  const field = sstep(0.28, 0.44, gfbm2(qx * 0.0032 + 7, qz * 0.0032, 3, 1439));
  const dune = crest * (3.3 + ring * 1.6) * mix(0.35, 1.35, gfbm2(across * 0.016, floor(along / L) * 0.37 + u * 0.37, 2, 1447)) * field * far * (1 - rock);
  const v = inland * (4.8 + hills8(qx, qz) * 7.2) + dune + apron;
  const top = 11.5 + ring * 3.0 + (m - T) * 18 + cap + upper * (3.8 + ring * 1.4);
  return mix(v, max(v, top), rock);
}

function west8(x, z, qx, qz, inland, ridges, ring) {
  // Shield-volcano slopes, localized lava rims, sharp basalt dikes, and branching two-scale rift gorges
  const easy = EASY8(x, z);
  const slopeN = (gfbm2(qx * 0.014, qz * 0.014, 3, 1457) - 0.5) * 4.8;
  let v = inland * (9.5 + hills8(qx, qz) * 10.0 + ridges * 16.5 + slopeN);
  const rimMask = sstep(0.56, 0.74, gfbm2(qx * 0.003, qz * 0.003, 2, 1455));
  v = mix(v, steps(v, 11 + ring, mix(0.042, 0.82, easy), 0.42), 0.5 * rimMask * sstep(6, 11, v));
  // Basalt dikes / jagged obsidian blades along highland crests
  const b = ridge2(qx * 0.022, qz * 0.022, 2, 1451);
  v += pow(b, 3.0) * (5.0 + ring * 1.1) * sstep(10, 17, v) * sstep(0.45, 0.62, gfbm2(qx * 0.011, qz * 0.011, 2, 1453));
  // Primary deep rift canyon + secondary tributary ravines
  const g1 = abs(gfbm2(qx * 0.0044, qz * 0.0044, 4, 1459) - 0.5), w1 = 0.017 + 0.005 * ring;
  const cut1 = 1 - sstep(w1, w1 + mix(0.012, 0.09, easy), g1);
  const g2 = abs(gfbm2(qx * 0.0092 + 5.1, qz * 0.0092 - 3.7, 3, 1463) - 0.5), w2 = 0.012 + 0.003 * ring;
  const cut2 = (1 - sstep(w2, w2 + mix(0.014, 0.095, easy), g2)) * sstep(0.24, 0.06, g1);
  const cut = max(cut1, cut2 * 0.85), bed = 2.4 + v * 0.11;
  return mix(v, min(v, bed), cut * sstep(0.18, 0.44, inland));
}

function east8(x, z, qx, qz, inland, ridges, ring) {
  // Sweeping isotropic rolling hills, broad lush vales and soft rounded spurs (no square pillows, always gentle)
  const broad = gfbm2(qx * 0.0035, qz * 0.0035, 4, 1471);
  const mid = gfbm2(qx * 0.0082, qz * 0.0082, 3, 1481);
  return inland * (5.5 + sstep(0.22, 0.82, broad) * (16.5 + ring * 1.2) + sstep(0.24, 0.78, mid) * 7.5 + sstep(0.15, 0.88, ridges) * 6.0);
}

function war8(x, z, qx, qz, inland, ridges, ring) {
  // Shattered fractured ridgelines, sparse broken scarps and organically-rimmed blast craters
  const easy = EASY8(x, z);
  let v = inland * (7.2 + hills8(qx, qz) * 10.0 + ridges * 12.0 + ridge2(qx * 0.011, qz * 0.011, 2, 1485) * 4.5);
  const scarpMask = sstep(0.54, 0.72, gfbm2(qx * 0.0036, qz * 0.0036, 2, 1483));
  v = mix(v, steps(v, 7 + ring, mix(0.065, 0.85, easy), 0.35), 0.45 * scarpMask * sstep(3.5, 8, v));
  const C = 42 + ring * 8, i0 = floor(x / C), j0 = floor(z / C); let pit = 0, rim = 0;
  const cw = 1 + (gfbm2(x * 0.055, z * 0.055, 2, 1491) - 0.5) * 0.24;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    if (hash2u(i, j, 1487) > 0.62) continue;
    const r = mix(5, 9.5 + ring * 3.5, hash2u(i, j, 1489) ** 2), d = hypot(x - (i + 0.2 + 0.6 * hash2u(i, j, 1493)) * C, z - (j + 0.2 + 0.6 * hash2u(i, j, 1499)) * C) * cw / r;
    if (d < 1) pit = max(pit, r * 0.36 * (1 - d * d)); if (d < 2) rim = max(rim, r * 0.14 * exp(-(((d - 1) / 0.32) ** 2)));
  }
  return v + (rim - min(pit, max(v - 1.5, 0))) * sstep(0.1, 0.3, inland);
}

// ---------------------------------------------------------------------------
// Legacy continental relief (SHORES < 8, untouched for save backwards compatibility)
// ---------------------------------------------------------------------------
function north(x, z, qx, qz, inland, ridges, ring) {
  const v = inland * (8 + hillsAt(x, z) * 11 + ridges * 19), H = 5.5 + ring * 1.7;
  return mix(v, steps(v, H, mix(0.07, 0.85, EASY(x, z))), sstep(2.5, 6, v));
}

function south(x, z, qx, qz, inland, ridges, ring) {
  const far = sstep(0.12, 0.4, inland), easy = EASY(x, z);
  // rocks: flat on top, a second storey on the largest
  const m = fbm2(qx * 0.0062, qz * 0.0062, 3, 1423), T = 0.62, soft = mix(0.016, 0.1, easy);
  const rock = sstep(T - soft, T + 0.004, m) * far, upper = sstep(T + 0.09, T + 0.108, m) * far;
  // dunes: a long rise on the windward side and a short steep slip face, their crests wandering
  const L = 52 + ring * 14, along = x * WIND[0] + z * WIND[1] + (fbm2(x * 0.0055, z * 0.0055, 2, 1433) - 0.5) * 150, u = along / L - floor(along / L), across = z * WIND[0] - x * WIND[1];
  const crest = u < 0.8 ? sstep(0, 0.8, u) : 1 - sstep(0.8, 1, u), field = sstep(0.3, 0.42, fbm2(qx * 0.0034 + 7, qz * 0.0034, 2, 1439));
  const dune = crest * (3.4 + ring * 1.7) * mix(0.4, 1.4, fbm2(across * 0.018, floor(along / L) * 0.37 + u * 0.37, 2, 1447)) * field * far * (1 - rock);
  const v = inland * (5 + hillsAt(x, z) * 8) + dune, top = 11.5 + ring * 3 + (m - T) * 12 + upper * (4 + ring * 1.5);
  return mix(v, max(v, top), rock);
}

function west(x, z, qx, qz, inland, ridges, ring) {
  let v = inland * (11 + hillsAt(x, z) * 9 + ridges * 15); const easy = EASY(x, z);
  v = mix(v, steps(v, 11 + ring, mix(0.06, 0.9, easy)), 0.75 * sstep(5, 9, v));
  // outcrops: thin blades of rock on the high ground
  const b = 1 - abs(fbm2(x * 0.026, z * 0.026, 2, 1451) * 2 - 1); v += pow(max(b, 0), 9) * (4 + ring) * sstep(11, 17, v) * sstep(0.5, 0.62, fbm2(x * 0.012, z * 0.012, 2, 1453));
  // gorges: they wind, meet, and have level floors
  const g = abs(fbm2(qx * 0.005, qz * 0.005, 3, 1459) - 0.5), wide = 0.018 + 0.006 * ring;
  const cut = 1 - sstep(wide, wide + mix(0.022, 0.12, easy), g), bed = 2.5 + v * 0.1;
  return mix(v, min(v, bed), cut * sstep(0.2, 0.45, inland));
}

function east(x, z, qx, qz, inland, ridges, ring) {
  return inland * (6.5 + sstep(0.22, 0.8, fbm2(x * 0.0048, z * 0.0048, 2, 1471)) * (17 + ring) + sstep(0.25, 0.75, fbm2(x * 0.0105, z * 0.0105, 2, 1481)) * 8 + ridges * 5);
}

function war(x, z, qx, qz, inland, ridges, ring) {
  let v = inland * (8 + hillsAt(x, z) * 10 + ridges * 9); v = mix(v, steps(v, 6 + ring, mix(0.08, 0.9, EASY(x, z))), 0.6 * sstep(3, 7, v));
  const C = 40 + ring * 8, i0 = floor(x / C), j0 = floor(z / C); let pit = 0, rim = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    if (hash2u(i, j, 1487) > 0.62) continue;
    const r = mix(5, 9 + ring * 3.5, hash2u(i, j, 1489) ** 2), d = hypot(x - (i + 0.2 + 0.6 * hash2u(i, j, 1493)) * C, z - (j + 0.2 + 0.6 * hash2u(i, j, 1499)) * C) / r;
    if (d < 1) pit = max(pit, r * 0.36 * (1 - d * d)); if (d < 2) rim = max(rim, r * 0.13 * exp(-(((d - 1) / 0.32) ** 2)));
  }
  return v + (rim - min(pit, max(v - 1.5, 0))) * sstep(0.1, 0.3, inland);
}

const LAND_OF = [east, war, south, war, west, war, north, war]; // by the eight ways, eastward and then round by south
const LAND_OF8 = [east8, war8, south8, war8, west8, war8, north8, war8];
export const relief = (way, ring, x, z, qx, qz, inland, ridges) => (SHORES >= 8 ? LAND_OF8 : LAND_OF)[way](x, z, qx, qz, inland, ridges, ring);

// Cliffs stop whoever walks into them: takes a step from x, z to nx, nz and gives back as much of it as can be made, sliding along the foot.
// Ground near the sea never stops anyone, so nobody is left in the water
const SHORE = 3.2, E = 0.5, STEP = [0, 0];
// how steep the land is, as rise over run measured `e` to each side; 0 where it never stops anyone
export const steepness = (x, z, e = E) => (landH(x, z) < SHORE ? 0 : hypot(landH(x + e, z) - landH(x - e, z), landH(x, z + e) - landH(x, z - e)) / (2 * e));
export function upCliff(x, z, nx, nz, steep = STEEP) {
  STEP[0] = nx; STEP[1] = nz;
  const y = landH(nx, nz); if (y < SHORE || y <= landH(x, z)) return STEP;
  const gx = (landH(nx + E, nz) - landH(nx - E, nz)) / (2 * E), gz = (landH(nx, nz + E) - landH(nx, nz - E)) / (2 * E), g = hypot(gx, gz);
  if (g < steep) return STEP;
  const up = ((nx - x) * gx + (nz - z) * gz) / (g * g); if (up <= 0) return STEP;
  STEP[0] = nx - gx * up; STEP[1] = nz - gz * up;
  if (landH(STEP[0], STEP[1]) > landH(x, z) + 0.02 + steep * hypot(STEP[0] - x, STEP[1] - z)) { STEP[0] = x; STEP[1] = z; } // a corner
  return STEP;
}
