// ============================================================================
// the shores of the starting islands, and of those in the sea lanes: soft beaches, low rocks and headlands
// ============================================================================
// Everything here goes by one length: how far in from the water's edge a place is (below 0: how far out). What the shore is like changes along it, and how high the
// land behind it climbs from one island to the next. Worlds begun before these keep the islands they had (SHORES in terrain.js)
// From SHORES >= 8, islands use isotropic rotated gradient noise and four distinct geological archetypes:
//   0) Coral atolls & sand cays (low sandy rims, breached tidal passes, shallow inner lagoons)
//   1) Rocky fault-block spines & skerries (asymmetric sea cliffs, sharp crested ridges, offshore sea stacks)
//   2) Volcanic islands (concave cones, radial lava ribs & pocket coves, summit calderas)
//   3) Rolling multi-hill lagoon isles (crescent beaches, saddles & undulating hills — also used for the starter island)
import { clamp, cos, exp, hypot, max, min, mix, pow, sin, sstep } from '../engine/math.js';
import { SHORES, fbm2, gfbm2, ridge2 } from './terrain.js';
import { ARCHIPELAGO_R, INNER_R } from './rings.js';

const EDGE = 0.582, STEP = 5; // the value of the island noise at the water's edge; metres over which its slope is taken
const HOME = 66;              // how far the island you wake on reaches, more or less
const THIN = 0.145;           // how much rarer islands are in the outer part
// above 0 on land. Steepness has no meaning yet: the slope of the noise differs from place to place
const field = (x, z, wx, wz) => { const d = hypot(x, z); return fbm2((x + wx) * 0.0068, (z + wz) * 0.0068, 3, 211) - EDGE - THIN * sstep(INNER_R, INNER_R + 280, d) - 0.3 * sstep(155, 95, d) - 0.4 * sstep(ARCHIPELAGO_R - 150, ARCHIPELAGO_R - 40, d); };
const field8 = (x, z, wx, wz) => { const d = hypot(x, z); return gfbm2((x + wx) * 0.0064, (z + wz) * 0.0064, 4, 211) - 0.576 - 0.14 * sstep(INNER_R, INNER_R + 280, d) - 0.3 * sstep(155, 95, d) - 0.4 * sstep(ARCHIPELAGO_R - 150, ARCHIPELAGO_R - 40, d); };
const S = [0, 0, 0]; // metres in from the edge, and which way the sea lies
export function shoreAt(x, z, d0) {
  if (SHORES >= 8) {
    const wx = (gfbm2(x * 0.0022, z * 0.0022, 3, 11) - 0.5) * 135 + (gfbm2(x * 0.0085 + 2.3, z * 0.0085 - 1.4, 2, 1601) - 0.5) * 26;
    const wz = (gfbm2(x * 0.0022 + 5.2, z * 0.0022 + 1.3, 3, 29) - 0.5) * 135 + (gfbm2(x * 0.0085 - 3.7, z * 0.0085 + 2.9, 2, 1607) - 0.5) * 26;
    const f = field8(x, z, wx, wz), gx = (field8(x + STEP, z, wx, wz) - f) / STEP, gz = (field8(x, z + STEP, wx, wz) - f) / STEP, g = hypot(gx, gz);
    let s = f / hypot(g, 0.0022, f / (f > 0 ? 78 : 260)); S[1] = -gx / (g + 0.003); S[2] = -gz / (g + 0.003);
    if (d0 < 185) { // starter island: organic multi-lobe outline
      const h = (HOME + 2) + (gfbm2(x * 0.013, z * 0.013, 3, 1487) - 0.5) * 52 - d0, k = max(0, 12 - Math.abs(h - s)) / 12;
      if (h > s) { S[1] = x / (d0 + 1e-6); S[2] = z / (d0 + 1e-6); }
      s = max(h, s) + k * k * 3;
    }
    S[0] = s; return S;
  }
  const wx = (fbm2(x * 0.0022, z * 0.0022, 3, 11) - 0.5) * 140, wz = (fbm2(x * 0.0022 + 5.2, z * 0.0022 + 1.3, 3, 29) - 0.5) * 140;
  const f = field(x, z, wx, wz), gx = (field(x + STEP, z, wx, wz) - f) / STEP, gz = (field(x, z + STEP, wx, wz) - f) / STEP, g = hypot(gx, gz);
  let s = f / hypot(g, 0.0022, f / (f > 0 ? 75 : 260)); S[1] = -gx / (g + 0.003); S[2] = -gz / (g + 0.003); // neither way on the crest between two seas. The small number: the tops of little islands, where the noise lies flat, are not far inland
  if (d0 < 180) { // home
    const h = HOME + (fbm2(x * 0.014, z * 0.014, 2, 1487) - 0.5) * 56 - d0, k = max(0, 12 - Math.abs(h - s)) / 12; if (h > s) { S[1] = x / (d0 + 1e-6); S[2] = z / (d0 + 1e-6); } s = max(h, s) + k * k * 3;
  }
  S[0] = s; return S;
}

// Smooth archetype weights across the Castaway Archipelago (SHORES >= 8): [coral, rocky, volcanic, rolling]
const AW = [0, 0, 0, 1];
export function archWeights(x, z, d0) {
  const a = gfbm2(x * 0.0021, z * 0.0021, 2, 1613), b = gfbm2(x * 0.0021 + 7.3, z * 0.0021 - 4.1, 2, 1619);
  const loA = sstep(0.535, 0.465, a), hiA = 1 - loA, loB = sstep(0.535, 0.465, b), hiB = 1 - loB;
  const home = sstep(175, 115, d0); // starter island is always a friendly multi-hill lagoon isle
  const inv = 1 - home;
  AW[0] = loA * loB * inv;
  AW[1] = hiA * loB * inv;
  AW[2] = hiA * hiB * inv;
  AW[3] = loA * hiB * inv + home;
  return AW;
}

// what kind of shore: how much of it is rock, and how much a headland (the rest is beach)
export function kindAt(x, z, out, d0) {
  if (SHORES >= 8) {
    const [wC, wR, wV, wL] = archWeights(x, z, d0);
    const c = gfbm2(x * 0.0085, z * 0.0085, 3, 1493) + 0.07 * out * sstep(120, 400, d0) - 0.14 * sstep(115, 45, d0) - 0.18 * wC + 0.12 * wR + 0.06 * wV - 0.04 * wL;
    return [sstep(0.475, 0.525, c), sstep(0.585, 0.625, c)];
  }
  const c = fbm2(x * 0.0085, z * 0.0085, 2, 1493) + 0.07 * out * sstep(120, 400, d0) - 0.12 * sstep(110, 40, d0); // headlands stand more to the open sea; the first beach is a beach
  return [sstep(0.485, 0.525, c), sstep(0.6, 0.625, c)];
}

export function islandH(x, z, d0) {
  const [s, ox, oz] = shoreAt(x, z, d0), [rock, head] = kindAt(x, z, (ox * x + oz * z) / (d0 + 1e-6), d0);
  if (SHORES < 8) return profile(x, z, s, rock, head, fbm2(x * 0.0036 + 3.1, z * 0.0036, 2, 1499));
  const [wC, wR, wV, wL] = archWeights(x, z, d0);
  const tall = gfbm2(x * 0.0034 + 3.1, z * 0.0034 - 1.7, 2, 1499);
  let h = 0;
  if (wC > 0.001) h += wC * coralProfile(x, z, s, 0);
  if (wR > 0.001) h += wR * rockyProfile(x, z, s, rock, head, tall, ox, oz, 0);
  if (wV > 0.001) h += wV * volcanicProfile(x, z, s, rock, head, tall, ox, oz, 56, 0);
  if (wL > 0.001) h += wL * rollingProfile(x, z, s, rock, head, tall);
  return h;
}

// an island of the chains in the sea lanes. lee: how squarely this is the side that ships come by (-1..1), where there is always a beach; tall: what kind it is (0.36 a cay, 0.5 hills, 0.75 a peak)
export function chainH(x, z, s, lee, tall, kind = 3, rx = 0, rz = 0, rad = 60) {
  if (SHORES < 8) {
    const c = fbm2(x * 0.0085, z * 0.0085, 2, 1493) + 0.02 - 0.3 * sstep(0.45, 0.85, lee);
    return profile(x, z, s, sstep(0.485, 0.525, c), sstep(0.6, 0.625, c), tall) - 12 * sstep(66, 88, -s);
  }
  const c = gfbm2(x * 0.0085, z * 0.0085, 3, 1493) + 0.02 - 0.34 * sstep(0.42, 0.82, lee);
  const rock = sstep(0.48, 0.525, c), head = sstep(0.59, 0.63, c);
  const rl = hypot(rx, rz) + 1e-6, ox = rx / rl, oz = rz / rl;
  let h;
  if (kind === 0) h = coralProfile(x, z, s, lee);
  else if (kind === 1) h = rockyProfile(x, z, s, rock, head, tall, ox, oz, lee);
  else if (kind === 2) h = volcanicProfile(x, z, s, rock, head, tall, ox, oz, max(rad * 0.62, 28), lee);
  else h = rollingProfile(x, z, s, rock, head, tall);
  return h - 12 * sstep(66, 88, -s);
}

// ---------------------------------------------------------------------------
// SHORES >= 8 archetype profiles (all strictly 0 and continuous across s = 0)
// ---------------------------------------------------------------------------

// 0. Coral Atoll / Sand Cay: gentle white-sand berm + breached tidal channels + shallow inner lagoon
function coralProfile(x, z, s, lee) {
  if (s <= 0) {
    const d = -s, floorN = (gfbm2(x * 0.012, z * 0.012, 3, 307) - 0.5) * 6.5;
    const shelf = 0.062 * d + 0.35 * sstep(14, 24, d), drop = sstep(22, 56, d);
    return -shelf - drop * 34 + floorN * (0.12 * sstep(4, 22, d) + 0.88 * drop);
  }
  const bermN = gfbm2(x * 0.016, z * 0.016, 3, 1621);
  const rim = (0.095 * min(s, 17) + 0.025 * max(0, min(s, 28) - 17)) * (0.72 + 0.9 * bermN);
  // Tidal pass breaching the sand ring (never wiping out the leeward landing beach completely)
  const breachN = sstep(0.57, 0.71, gfbm2(x * 0.012 + 4.2, z * 0.012 - 2.7, 2, 1627)) * (1 - 0.75 * sstep(0.45, 0.85, lee));
  const chan = breachN * sstep(2, 10, s) * (1 - sstep(22, 32, s));
  const lagoon = sstep(19, 34, s);
  const lagFloor = -1.05 - 1.75 * gfbm2(x * 0.022, z * 0.022, 2, 1631);
  const detail = (gfbm2(x * 0.038, z * 0.038, 2, 607) - 0.5) * 0.35 * sstep(0, 6, s);
  return mix(rim - 2.45 * chan, lagFloor, lagoon) + detail;
}

// 1. Rocky Fault-Block / Spine & Skerry Island: asymmetric sheer cliffs, jagged spine, offshore sea stacks
function rockyProfile(x, z, s, rock, head, tall, ox, oz, lee) {
  const ang = gfbm2(x * 0.0024, z * 0.0024, 2, 1637) * 6.2831853;
  const tilt = ox * cos(ang) + oz * sin(ang);
  const safeLee = sstep(0.38, 0.8, lee);
  const scarp = clamp(head * 0.65 + sstep(-0.2, 0.45, tilt) * 0.62, 0, 1) * (1 - safeLee);
  const rockF = max(rock, scarp) * (1 - 0.85 * safeLee);
  if (s <= 0) {
    const d = -s, floorN = (gfbm2(x * 0.012, z * 0.012, 3, 307) - 0.5) * 7.5, deep = sstep(19, 58, d);
    const beach = 0.072 * d + 0.4 * sstep(12, 24, d), ledge = 1.4 * sstep(0, 3, d) + 0.12 * d, sheer = 7.6 * sstep(0, 6, d) + 0.38 * d;
    // Detached offshore sea stacks / skerries flanking rocky cliff faces (kept clear of leeward landing)
    const skMask = sstep(26, 15, d) * sstep(3, 8, d) * (1 - safeLee);
    const skN = ridge2(x * 0.044, z * 0.044, 2, 1643);
    const skerry = pow(sstep(0.60, 0.88, skN), 1.55) * (7.5 + 4.5 * tall) * skMask * (0.3 + 0.7 * scarp);
    return -mix(mix(beach, ledge, rockF), sheer, scarp) - deep * 34 + floorN * (0.12 * sstep(4, 24, d) + 0.88 * deep) + skerry;
  }
  const n = gfbm2(x * 0.075, z * 0.075, 2, 1511);
  const beach = 0.075 * min(s, 18) + 0.035 * max(0, s - 18);
  const ledge = (0.85 + 1.05 * n) * sstep(0, 1.9, s) + 1.3 * sstep(0, 2.2, s - 3.5 - 8.5 * n) + 0.06 * s;
  const face = (8.2 + 6.5 * sstep(0.35, 0.7, tall) + 5.2 * n) * (1 - exp(-s / 4.2)), cliff = min(face, 2.85 * s);
  const shore = mix(mix(beach, ledge, rockF), cliff, scarp);
  // Sharp tilted rocky spine rising smoothly inland (starts past the beach skirt so coves stay soft)
  const sp = ridge2(x * 0.014, z * 0.014, 3, 1649);
  const rise = pow(clamp((s - 10 * (1 - scarp)) / 48, 0, 1), 0.9);
  const spine = rise * (4.0 + (9.5 + 10.5 * tall) * sp + (gfbm2(x * 0.018, z * 0.018, 3, 1651) - 0.42) * 4.8);
  const rough = (gfbm2(x * 0.036, z * 0.036, 2, 607) - 0.5) * mix(0.4, 1.9, max(rockF, sstep(10, 26, s))) * sstep(0, 8, s);
  return shore + spine * mix(1, 0.65, scarp) + rough;
}

// 2. Volcanic Island: concave cone, radiating lava ribs & pocket coves, summit caldera
function volcanicProfile(x, z, s, rock, head, tall, ox, oz, coneSpan, lee) {
  const safeLee = sstep(0.38, 0.8, lee);
  // Radiating erosion ribs & lava tongues aligned outward along the shore normal
  const ribN = ridge2(x * 0.020 - ox * 0.55, z * 0.020 - oz * 0.55, 3, 1663);
  const vHead = clamp(head * 0.5 + sstep(0.46, 0.78, ribN) * 0.72, 0, 1) * (1 - safeLee);
  const vRock = max(rock, sstep(0.34, 0.58, ribN) * 0.85) * (1 - 0.85 * safeLee);
  if (s <= 0) {
    const d = -s, floorN = (gfbm2(x * 0.012, z * 0.012, 3, 307) - 0.5) * 7.5, deep = sstep(18, 56, d);
    const beach = 0.078 * d + 0.4 * sstep(12, 24, d), ledge = 1.4 * sstep(0, 3, d) + 0.13 * d, sheer = 8.0 * sstep(0, 6, d) + 0.4 * d;
    return -mix(mix(beach, ledge, vRock), sheer, vHead) - deep * 34 + floorN * (0.12 * sstep(4, 24, d) + 0.88 * deep);
  }
  const n = gfbm2(x * 0.08, z * 0.08, 2, 1511);
  const beach = 0.075 * min(s, 18) + 0.03 * max(0, s - 18);
  const ledge = (0.8 + 1.0 * n) * sstep(0, 1.9, s) + 1.1 * sstep(0, 2.2, s - 4 - 8 * n) + 0.06 * s;
  const face = (7.2 + 5.5 * sstep(0.35, 0.7, tall) + 4.5 * n) * (1 - exp(-s / 4.4)), cliff = min(face, 2.75 * s);
  const shore = mix(mix(beach, ledge, vRock), cliff, vHead);
  // Concave exponential volcanic cone (gentle skirt on pocket beaches, steepening toward a dramatic summit)
  const u = clamp((s - 9 * (1 - vHead)) / coneSpan, 0, 1);
  const peakH = mix(17, 30, sstep(0.32, 0.82, tall));
  const cone = pow(u, 1.4) * peakH;
  const ribs = (ribN - 0.36) * (4.5 + 3.8 * tall) * sstep(0.1, 0.42, u) * (1 - 0.65 * sstep(0.75, 0.96, u));
  // Summit caldera rim & sunken crater bowl on taller volcanic peaks
  const caldera = sstep(0.36, 0.56, gfbm2(x * 0.0042 + 9.1, z * 0.0042 - 3.3, 2, 1669)) * sstep(0.42, 0.62, tall);
  const rim = sstep(0.64, 0.82, u) * (1 - sstep(0.82, 0.96, u)) * 3.6 * caldera;
  const crater = sstep(0.80, 0.98, u) * (8.5 + 5.0 * tall) * caldera;
  const rough = (gfbm2(x * 0.036, z * 0.036, 2, 607) - 0.5) * mix(0.35, 1.6, max(vRock, sstep(10, 26, s))) * sstep(0, 8, s);
  return shore + cone * mix(1, 0.78, vHead) + ribs + rim - crater + rough;
}

// 3. Rolling Multi-Hill Lagoon Isle: crescent beaches, saddles & distinct hills (no flat dome)
function rollingProfile(x, z, s, rock, head, tall) {
  if (s <= 0) {
    const d = -s, floorN = (gfbm2(x * 0.012, z * 0.012, 3, 307) - 0.5) * 7.5, deep = sstep(21, 62, d);
    const beach = 0.068 * d + 0.38 * sstep(13, 25, d), ledge = 1.3 * sstep(0, 3, d) + 0.11 * d, sheer = 7 * sstep(0, 6, d) + 0.35 * d;
    return -mix(mix(beach, ledge, rock), sheer, head) - deep * 34 + floorN * (0.12 * sstep(4, 24, d) + 0.88 * deep);
  }
  const n = gfbm2(x * 0.085, z * 0.085, 2, 1511);
  const beach = 0.075 * min(s, 20) + 0.028 * max(0, s - 20);
  const ledge = (0.7 + 0.9 * n) * sstep(0, 1.8, s) + 1.1 * sstep(0, 2, s - 3 - 9 * n) + 0.05 * s;
  const face = (7 + 5.5 * sstep(0.35, 0.65, tall) + 4.8 * n) * (1 - exp(-s / 4.5)), cliff = min(face, 2.85 * s);
  const shore = mix(mix(beach, ledge, rock), cliff, head);
  const ramp = sstep(10, 38, s);
  const hN = gfbm2(x * 0.0115, z * 0.0115, 4, 401), rN = ridge2(x * 0.015, z * 0.015, 3, 1693);
  const hillBase = mix(4.2, 16.5, sstep(0.32, 0.78, tall));
  const hills = ramp * (hillBase * (0.28 + 1.18 * hN) + rN * 4.4 * sstep(16, 44, s)) * mix(1, 0.68, head);
  const rough = (gfbm2(x * 0.034, z * 0.034, 2, 607) - 0.5) * mix(0.35, 1.5, max(rock, sstep(10, 28, s))) * sstep(0, 8, s);
  return shore + hills + rough;
}

// ---------------------------------------------------------------------------
// Legacy profile (SHORES 1..7, untouched for save backwards compatibility)
// ---------------------------------------------------------------------------
// the height of the land s metres in from the water's edge
function profile(x, z, s, rock, head, tall) {
  const rough = fbm2(x * 0.032, z * 0.032, 2, 607) - 0.5;
  if (s <= 0) {
    const d = -s, floorN = (fbm2(x * 0.012, z * 0.012, 3, 307) - 0.5) * 7.5, deep = sstep(20, 62, d);
    const beach = 0.07 * d + 0.4 * sstep(12, 24, d), ledge = 1.3 * sstep(0, 3, d) + 0.11 * d, sheer = 7 * sstep(0, 6, d) + 0.35 * d;
    return -mix(mix(beach, ledge, rock), sheer, head) - deep * 34 + floorN * (0.12 * sstep(4, 24, d) + 0.88 * deep);
  }
  // how high the land behind it climbs: low cays, hills, and here and there a peak
  const hill = mix(mix(2.5, 11, sstep(0.36, 0.56, tall)), 21, sstep(0.6, 0.72, tall));
  const climb = sstep(0, 1, max(0, s - 11) / 38), knoll = (fbm2(x * 0.0135, z * 0.0135, 3, 401) - 0.35) * 5 * sstep(12, 36, s);
  const beach = 0.075 * min(s, 20) + 0.03 * max(0, s - 20);
  const n = fbm2(x * 0.09, z * 0.09, 2, 1511), ledge = (0.7 + 0.9 * n) * sstep(0, 1.8, s) + 1.1 * sstep(0, 2, s - 3 - 9 * n) + 0.05 * s;
  const face = (7 + 6 * sstep(0.35, 0.65, tall) + 5 * n) * (1 - exp(-s / 4.5)), sheer = min(face, 2.9 * s);
  return mix(mix(beach, ledge, rock), sheer, head) + hill * climb * mix(1, 0.7, head) + knoll + rough * mix(0.35, 1.6, max(rock, sstep(10, 30, s))) * sstep(0, 8, s);
}
