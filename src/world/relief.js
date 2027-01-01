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
// Asymmetric Sierra-style fault-block / sheared-wall uplift: one flank shears steeply (varying in height
// and steepness along its length with an irregular concave talus apron at the foot), while the far side
// rolls away naturally — avoiding uniform-height cookie-cutter tiers.
function faultWall(qx, qz, freq, seed, easy, maxH) {
  const f = gfbm2(qx * freq, qz * freq, 2, seed);
  // Broad amplitude envelope so walls rise to dramatic heights in some stretches and fade into hills elsewhere
  const env = sstep(0.26, 0.62, gfbm2(qx * freq * 0.62 + 4.3, qz * freq * 0.62 - 2.9, 2, seed + 7));
  if (env <= 0.001) return 0;
  // Wall steepness varies organically along the escarpment: sheer sheared rock in places, sloped ramps in others
  const steepVar = gfbm2(qx * 0.0062 - 1.4, qz * 0.0062 + 3.7, 2, seed + 13);
  const w = mix(0.0032, 0.11, Math.min(1, easy * 0.52 + sstep(0.50, 0.75, steepVar) * 0.85));
  const H = maxH * env * mix(0.55, 1.40, gfbm2(qx * freq * 1.15 - 6.1, qz * freq * 1.15 + 2.4, 2, seed + 17));
  // Steep sheared front across f = 0.5, immediately sloping down the tilted back-slope (true Sierra fault block, no flat shelf)
  const front = sstep(0.5 - w, 0.5 + w * 0.55, f);
  const back = max(0, 1 - max(0, f - 0.5) / 0.30) ** 1.15;
  // Irregular concave talus/scree apron heaped against the foot of sheer stretches (keeps upper cliff face crisp)
  const sheer = 1 - sstep(0.009, 0.045, w);
  const fan = 0.45 + 0.55 * gfbm2(qx * 0.024 + 2.1, qz * 0.024 - 5.3, 2, seed + 23);
  const apronW = mix(0.026, 0.072, fan);
  const talus = sstep(0.5 - w - apronW, 0.5 - w, f) * (1 - front) * sheer * fan * 0.24;
  return H * (front * back + talus);
}

function north8(x, z, qx, qz, inland, ridges, ring) {
  // Glacial U-valleys, multi-scale massifs (broad domes + spurs + sharp crags) and asymmetric Sierra-style sheared walls
  const easy = EASY8(x, z);
  const trough = sstep(0.24, 0.64, gfbm2(qx * 0.0028, qz * 0.0028, 3, 1411));
  const massif = sstep(0.22, 0.78, gfbm2(qx * 0.0021 + 6.4, qz * 0.0021 - 3.8, 3, 1413));
  const crags = ridge2(qx * 0.0085, qz * 0.0085, 3, 1417);
  const v = inland * (3.2 + massif * (7.2 + ring * 0.9) + hills8(qx, qz) * 7.5 * (0.4 + 0.6 * trough) + (ridges * 10.5 + crags * 6.5) * (0.3 + 0.7 * trough));
  const w1 = faultWall(qx, qz, 0.0031, 1415, easy, 9.2 + ring * 1.8);
  const w2 = faultWall(qx + 42, qz - 31, 0.0046, 1419, easy, 6.0 + ring * 1.4);
  return v + (w1 + w2 * 0.65) * sstep(0.16, 0.44, inland);
}

const WIND = [0.8, 0.6]; // the way the dunes travel
function south8(x, z, qx, qz, inland, ridges, ring) {
  const far = sstep(0.12, 0.4, inland), easy = EASY8(x, z);
  // Multi-scale desert inselbergs / weathered layered sandstone buttes varying in footprint, height, and side slope
  const bx = qx + (gfbm2(x * 0.0085 + 1.4, z * 0.0085 - 2.1, 2, 1421) - 0.5) * 46;
  const bz = qz + (gfbm2(x * 0.0085 - 3.2, z * 0.0085 + 1.8, 2, 1427) - 0.5) * 46;
  const mBig = gfbm2(bx * 0.0038, bz * 0.0038, 3, 1423);
  const mSmall = gfbm2(bx * 0.0076 + 5.7, bz * 0.0076 - 4.1, 3, 1425);
  const m = max(mBig, mSmall * 0.96), T = 0.625;
  const slopeVar = gfbm2(bx * 0.0055 - 2.1, bz * 0.0055 + 3.4, 2, 1426);
  const soft = mix(0.011, 0.115, Math.min(1, easy * 0.75 + sstep(0.45, 0.72, slopeVar) * 0.75));
  const apron = sstep(T - 0.095, T - 0.01, m) * (2.2 + ring * 0.65) * far;
  const rock = sstep(T - soft, T + 0.005, m) * far, upper = sstep(T + 0.07, T + 0.098, m) * far;
  const cap = ridge2(bx * 0.015, bz * 0.015, 2, 1429) * 3.4;
  // Wide height variation per butte so they aren't all the same height
  const hScale = mix(0.55, 1.45, gfbm2(bx * 0.0029 + 1.9, bz * 0.0029 - 6.3, 2, 1431));
  // Sweeping warped erg dunes: gentle windward climb, crisp leeward slip face
  const L = 54 + ring * 14;
  const along = x * WIND[0] + z * WIND[1] + (gfbm2(x * 0.0048, z * 0.0048, 3, 1433) - 0.5) * 165;
  const u = along / L - floor(along / L), across = z * WIND[0] - x * WIND[1];
  const crest = u < 0.78 ? sstep(0, 0.78, u) : 1 - sstep(0.78, 1, u);
  const field = sstep(0.28, 0.44, gfbm2(qx * 0.0032 + 7, qz * 0.0032, 3, 1439));
  const dune = crest * (3.3 + ring * 1.6) * mix(0.35, 1.35, gfbm2(across * 0.016, floor(along / L) * 0.37 + u * 0.37, 2, 1447)) * field * far * (1 - rock);
  const v = inland * (4.4 + hills8(qx, qz) * 7.6) + dune + apron;
  const top = (8.5 + ring * 2.4) * hScale + (m - T) * 20 + cap + upper * (3.5 + ring * 1.4) * hScale;
  return mix(v, max(v, top), rock);
}

function west8(x, z, qx, qz, inland, ridges, ring) {
  // Multi-scale volcanic massifs, basalt dikes, asymmetric sheared fault walls, and smooth winding rift valleys
  const easy = EASY8(x, z);
  const dome = sstep(0.20, 0.80, gfbm2(qx * 0.0020 - 1.7, qz * 0.0020 + 2.9, 3, 1454));
  const spur = gfbm2(qx * 0.0052 + 3.4, qz * 0.0052 - 5.1, 3, 1456);
  const slopeN = (gfbm2(qx * 0.013, qz * 0.013, 3, 1457) - 0.5) * 4.2;
  let v = inland * (4.2 + dome * (12.0 + ring * 1.5) + spur * 7.5 + ridges * 15.0 + slopeN);
  // Asymmetric sheared volcanic escarpment (varied height & steepness, concave talus foot — no uniform height tiers)
  v += faultWall(qx, qz, 0.0030, 1455, easy, 10.5 + ring * 2.6) * sstep(0.18, 0.46, inland);
  // Basalt dikes / jagged obsidian blades along highland crests
  const b = ridge2(qx * 0.020, qz * 0.020, 2, 1451);
  v += pow(b, 2.5) * (6.2 + ring * 1.3) * sstep(11, 18, v) * sstep(0.42, 0.60, gfbm2(qx * 0.011, qz * 0.011, 2, 1453));
  // Smooth, sweeping primary rift canyon (2 octaves, variable depth & wall steepness along its length)
  const g1 = abs(gfbm2(qx * 0.0032, qz * 0.0032, 2, 1459) - 0.5), w1 = 0.0075 + 0.0025 * ring;
  const riftSteep = gfbm2(qx * 0.0055 + 7.2, qz * 0.0055 - 1.9, 2, 1460);
  const wallW = mix(0.0032, 0.068, Math.min(1, easy * 0.5 + sstep(0.52, 0.76, riftSteep) * 0.85));
  const cut1 = 1 - sstep(w1, w1 + wallW, g1);
  const riftDepth = mix(0.48, 1.0, gfbm2(qx * 0.0022 - 4.1, qz * 0.0022 + 6.3, 2, 1461));
  const bed = 2.5 + v * mix(0.36, 0.12, riftDepth);
  return mix(v, min(v, bed), cut1 * riftDepth * sstep(0.20, 0.46, inland));
}

function east8(x, z, qx, qz, inland, ridges, ring) {
  // Sweeping isotropic rolling hills, broad lush vales and soft rounded spurs (no square pillows, always gentle)
  const broad = gfbm2(qx * 0.0035, qz * 0.0035, 4, 1471);
  const mid = gfbm2(qx * 0.0082, qz * 0.0082, 3, 1481);
  return inland * (5.5 + sstep(0.22, 0.82, broad) * (16.5 + ring * 1.2) + sstep(0.24, 0.78, mid) * 7.5 + sstep(0.15, 0.88, ridges) * 6.0);
}

function war8(x, z, qx, qz, inland, ridges, ring) {
  // Shattered fractured ridgelines, asymmetric sheared fault walls and organically-rimmed blast craters
  const easy = EASY8(x, z);
  const dome = gfbm2(qx * 0.0024 + 2.8, qz * 0.0024 - 4.2, 3, 1482);
  let v = inland * (5.0 + dome * 9.5 + hills8(qx, qz) * 8.0 + ridges * 12.0 + ridge2(qx * 0.011, qz * 0.011, 2, 1485) * 4.8);
  v += faultWall(qx, qz, 0.0033, 1483, easy, 7.5 + ring * 2.0) * sstep(0.16, 0.44, inland);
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

// True when a walker or jumper at height `feet` is at the top lip of a cliff (the ground levels off just past (nx, nz))
// so they can step or jump cleanly over the crest rather than hitting an invisible rim wall.
export function crestOver(x, z, nx, nz, feet, airborne = false) {
  const dx = nx - x, dz = nz - z, dl = hypot(dx, dz);
  if (dl < 1e-5) return false;
  const ux = dx / dl, uz = dz / dl;
  const top = landH(nx, nz), h1 = landH(nx + ux * 1.2, nz + uz * 1.2), h2 = landH(nx + ux * 2.4, nz + uz * 2.4);
  if (top > feet + (airborne ? 0.92 : 0.65)) return false;
  return max(h1, h2) <= feet + (airborne ? 1.35 : 1.05) && h2 - h1 < 1.1;
}
