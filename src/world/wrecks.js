// ============================================================================
// wrecks: regional sailing vessels aground off the beaches — climbable, enterable through breaches & hatches,
// with occasional strongboxes and cargo crates tucked inside
// ============================================================================
// Where they lie is drawn from the seed and the lie of the land alone, so the chunk worker and the game agree on it.
// The meshes are built by meshShip(type) in meshes.js.
import { abs, acos, atan2, CHK, clamp, cos, floor, hypot, max, min, mix, PI, pow, qAxis, qMul, qRot, sin } from '../engine/math.js';
import { ARCHIPELAGO_R } from './rings.js';
import { cardinalAt, hash2u, rawH as landH } from './terrain.js';

export const WRECK_TYPES = ['galleon', 'longboat', 'trimaran', 'dhow', 'junk', 'pinisi'];

// Per-vessel hull geometry, breach holes, open deck hatches, climbable ramps, and interior loot spots.
// Local frame: bow at +x, up at +y, starboard at +z.
// breaches: [x, phi, rx, rphi] where phi = 0 at keel, ±PI/2 at gunwale.
// ramps: [x0, y0, z0, x1, y1, z1, halfW, halfH] — walkable sloped spars / planks connecting water, hold, and deck.
export const WRECK_SPECS = {
  galleon: {
    kind: 0, name: 'Galleon',
    L: 17, beam: 5.6, depth: 7.6, pBow: 2.6, pStern: 3.6, sheerBase: 0.5, sheerBow: 3.0, sheerStern: 3.8,
    lift: 5.8,
    breaches: [[-2, 1.02, 3.6, 0.46], [6.5, -1.0, 2.8, 0.40], [12, 0.52, 1.8, 0.28], [-11, -0.58, 2.1, 0.30]],
    hatch: [-5.2, -0.6, -1.65, 1.65],
    masts: [[7.1, 0.1, 0.36, 9], [-3.3, 0.5, 0.42, 9]],
    stern: { x0: -16.8, x1: -10.2, yOff: 2.2, bulwark: true },
    ramps: [
      [3.6, -2.3, 10.6, 3.6, 0.55, 4.9, 0.85, 0.14],     // fallen boarding spar from water onto starboard deck
      [0.8, -3.4, 0, -5.4, 0.62, 0, 0.95, 0.14],         // collapsed hold plankway up through the main hatch
    ],
    loot: [
      [-2.2, 0.4, false], [-6.8, -1.2, false], [3.2, -1.0, false], [-13.0, 0.3, true], [8.5, -1.1, true],
    ],
  },
  longboat: {
    kind: 1, name: 'Longboat',
    L: 13.8, beam: 3.1, depth: 3.2, pBow: 2.0, pStern: 2.0, sheerBase: 0.28, sheerBow: 2.35, sheerStern: 2.2,
    lift: 3.25, openDeck: true, endDeck: 9.4,
    breaches: [[0.4, 1.12, 3.2, 0.54], [-5.2, -1.06, 2.4, 0.45]],
    hatch: null,
    masts: [[0.5, 0, 0.24, 5.5]],
    stern: null,
    ramps: [
      [4.2, -1.0, 6.2, 4.2, 0.35, 2.5, 0.85, 0.12],      // fallen yard & planks over starboard rail
      [-3.5, -1.4, -0.2, -9.8, 1.2, -0.2, 0.85, 0.12],   // sloped decking up toward the raised stern platform
    ],
    loot: [
      [-0.6, -0.3, false], [3.4, 0.4, false], [-4.8, 0.5, false], [-10.4, 0, true],
    ],
  },
  trimaran: {
    kind: 2, name: 'Trimaran',
    L: 13.2, beam: 2.2, depth: 3.4, pBow: 2.4, pStern: 2.8, sheerBase: 0.55, sheerBow: 1.55, sheerStern: 1.25,
    lift: 3.45,
    breaches: [[-0.8, 1.08, 3.0, 0.52], [4.2, -1.04, 2.3, 0.44]],
    hatch: [-3.4, 1.2, -1.15, 1.15],
    masts: [[2.4, 0, 0.22, 8.5]],
    stern: null,
    amas: { z: 5.5, L: 8.4, beam: 0.72, depth: 1.35, yOff: -0.25, akas: [-4.2, 0.2, 4.4], wingX: [-4.3, 4.5], wingZ: 4.8 },
    ramps: [
      [0.2, -0.25, 6.4, 0.2, 0.62, 1.8, 1.15, 0.14],     // starboard outrigger ama & slatted crossbeam walkway onto center deck
      [0.2, -0.25, -6.4, 0.2, 0.62, -1.8, 1.15, 0.14],   // port outrigger ama & walkway
      [1.4, -2.1, 0, -3.6, 0.58, 0, 0.85, 0.12],         // hold plankway up through center cabin hatch
    ],
    loot: [
      [-1.0, 0.1, false], [2.4, -0.2, false], [-5.2, 0.1, true], [2.0, 3.3, true],
    ],
  },
  dhow: {
    kind: 3, name: 'Dhow',
    L: 14.5, beam: 4.1, depth: 5.0, pBow: 2.1, pStern: 3.8, sheerBase: 0.42, sheerBow: 2.6, sheerStern: 3.4,
    lift: 4.55,
    breaches: [[0.5, 1.04, 3.4, 0.48], [-6.2, -0.98, 2.4, 0.42]],
    hatch: [-2.8, 1.8, -1.45, 1.45],
    masts: [[4.5, 0, 0.28, 10], [-5.4, 0, 0.24, 7]],
    stern: { x0: -14.2, x1: -8.0, yOff: 1.55, bulwark: true },
    ramps: [
      [3.8, -1.8, 8.6, 3.8, 0.55, 3.6, 0.85, 0.14],      // fallen lateen yard / plank ramp onto starboard waist
      [1.9, -2.7, 0, -3.0, 0.52, 0, 0.90, 0.14],         // hold plankway up through waist hatch
      [-5.2, 0.85, 0, -8.4, 2.35, 0, 0.95, 0.14],        // gangway up to the raised stern poop deck
    ],
    loot: [
      [-0.4, 0.4, false], [4.0, -0.8, false], [-5.8, -0.9, false], [-10.6, 0.2, true],
    ],
  },
  junk: {
    kind: 4, name: 'Junk',
    L: 15.2, beam: 4.8, depth: 5.6, pBow: 4.8, pStern: 5.0, sheerBase: 0.52, sheerBow: 2.1, sheerStern: 4.1,
    lift: 4.95, bluff: true,
    breaches: [[-1.0, 1.04, 3.7, 0.48], [5.8, -1.0, 2.8, 0.42], [-9.2, 0.95, 2.2, 0.38]],
    hatch: [-3.8, 1.2, -1.7, 1.7],
    masts: [[9.6, 0, 0.26, 8.5], [1.4, 0, 0.36, 12.5], [-8.8, 0, 0.24, 9.0]],
    stern: { x0: -15.0, x1: -9.6, yOff: 2.5, bulwark: true, gallery: true },
    ramps: [
      [3.6, -2.0, 9.8, 3.6, 0.62, 4.4, 0.90, 0.14],      // fallen battened spar & planking onto starboard waist
      [1.3, -3.0, 0, -4.0, 0.65, 0, 0.95, 0.14],         // hold plankway up through cargo hatch
      [-6.2, 1.1, 0, -10.0, 3.15, 0, 1.0, 0.14],         // steps/ramp up to the high upturned stern gallery
    ],
    loot: [
      [-1.2, 0.5, false], [4.4, -1.2, false], [-6.8, 0.9, false], [-12.0, 0.0, true], [8.0, 1.3, true],
    ],
  },
  pinisi: {
    kind: 5, name: 'Pinisi',
    L: 15.0, beam: 4.2, depth: 5.0, pBow: 2.5, pStern: 3.3, sheerBase: 0.48, sheerBow: 2.8, sheerStern: 2.95,
    lift: 4.55,
    breaches: [[-1.4, 1.04, 3.5, 0.48], [5.4, -1.0, 2.6, 0.42]],
    hatch: [-3.4, 1.2, -1.5, 1.5],
    masts: [[4.2, -0.75, 0.22, 11], [4.2, 0.75, 0.22, 11], [-5.8, 0, 0.26, 8.5]],
    stern: { x0: -14.8, x1: -9.8, yOff: 1.45, bulwark: true },
    ramps: [
      [3.0, -1.8, 8.8, 3.0, 0.58, 3.8, 0.85, 0.14],      // fallen gaff / boarding planks from water to starboard deck
      [1.3, -2.7, 0, -3.6, 0.58, 0, 0.90, 0.14],         // hold plankway up through midships hatch
      [-6.8, 1.1, 0, -10.2, 2.25, 0, 0.90, 0.14],        // gangway up onto the aft ambeng deck
    ],
    loot: [
      [-1.1, 0.4, false], [3.6, -0.9, false], [-6.2, 0.7, false], [-11.8, 0.1, true],
    ],
  },
};

// Backwards-compatible default exports (galleon hull)
export const HULL = { L: WRECK_SPECS.galleon.L, beam: WRECK_SPECS.galleon.beam, depth: WRECK_SPECS.galleon.depth };
export const BREACH = WRECK_SPECS.galleon.breaches;

export const hullBeam = (x, s = WRECK_SPECS.galleon) => {
  const u = abs(x / s.L);
  if (u >= 1) return 0;
  return s.beam * pow(max(1 - pow(u, x < 0 ? s.pStern : s.pBow), 0), 0.5);
};
export const hullDepth = (x, s = WRECK_SPECS.galleon) => s.depth * (1 - 0.36 * pow(min(abs(x / s.L), 1), 2.5));
export const hullSheer = (x, s = WRECK_SPECS.galleon) => s.sheerBase + (x > 0 ? s.sheerBow : s.sheerStern) * pow(min(abs(x / s.L), 1), 2.2);

// Regional shipwreck mix: each sea favors its own traditional craft while still allowing occasional wanderers
const ZONE_POOL = {
  neutral: [['pinisi', 0.36], ['trimaran', 0.34], ['galleon', 0.18], ['dhow', 0.12]],
  north:   [['longboat', 0.56], ['galleon', 0.28], ['pinisi', 0.16]],
  south:   [['dhow', 0.54], ['trimaran', 0.26], ['pinisi', 0.20]],
  east:    [['junk', 0.54], ['pinisi', 0.26], ['trimaran', 0.20]],
  west:    [['galleon', 0.42], ['longboat', 0.34], ['junk', 0.24]],
  warzone: [['longboat', 0.22], ['galleon', 0.20], ['dhow', 0.16], ['junk', 0.16], ['pinisi', 0.14], ['trimaran', 0.12]],
};

export function wreckTypeAt(x, z, u) {
  const card = cardinalAt(x, z);
  const zone = card.dist < ARCHIPELAGO_R ? 'neutral' : card.dominant;
  const pool = ZONE_POOL[zone] || ZONE_POOL.warzone;
  let r = u;
  for (const [type, w] of pool) {
    if ((r -= w) <= 0) return type;
  }
  return pool[0][0];
}

const REACH = 27; // nothing of any wreck is further than this from its middle
const CELL = 440, ODDS = 0.6, SUNK = [-4.2, -2.2]; // metres between chances; share that hold one; depth of the sea bed under it

const found = new Map();
function wreckOf(i, j) {
  const key = `${i},${j}`; if (found.has(key)) return found.get(key);
  const h = (k) => hash2u(i, j, 91000 + k); let w = null;
  for (let k = 0; k < 40 && !w && h(0) < ODDS; k++) {
    let x = (i + h(2 + k * 2)) * CELL, z = (j + h(3 + k * 2)) * CELL, y = landH(x, z); const want = (SUNK[0] + SUNK[1]) / 2;
    for (let q = 0; q < 6 && abs(y - want) > 0.5; q++) { // shallows are narrow: go down (or up) the slope to them
      const gx = (landH(x + 1, z) - landH(x - 1, z)) / 2, gz = (landH(x, z + 1) - landH(x, z - 1)) / 2, g = hypot(gx, gz) + 1e-3, go = clamp((want - y) / g, -14, 14) / g;
      x += gx * go; z += gz * go; y = landH(x, z);
    }
    const cx = x - floor(x / CHK) * CHK, cz = z - floor(z / CHK) * CHK;
    if (y < SUNK[0] || y > SUNK[1] || floor(x / CELL) !== i || floor(z / CELL) !== j || min(cx, cz) < 14 || max(cx, cz) > CHK - 14) continue; // it is drawn with the chunk that holds its middle
    const gx = landH(x + 6, z) - landH(x - 6, z), gz = landH(x, z + 6) - landH(x, z - 6), a = atan2(gx, gz) + (h(90) < 0.5 ? PI : 0); // lies along the shore
    const along = (d) => landH(x + cos(a) * d, z - sin(a) * d);
    if (hypot(gx, gz) / 12 > 0.8 || [-14, -7, 7, 14].some((d) => abs(along(d) - y) > 2)) continue;
    const type = wreckTypeAt(x, z, h(94)), spec = WRECK_SPECS[type];
    // List gently toward the starboard (+z) breach & boarding ramp side so the hull opening and ramp dip toward the water
    const roll = mix(0.08, 0.20, h(91)), pitch = clamp((along(13) - along(-13)) / 26, -0.1, 0.1) + mix(-0.03, 0.03, h(93));
    w = {
      id: `wreck:${key}`, type, kind: spec.kind, name: spec.name,
      x, y: y + spec.lift, z, bed: y, yaw: a, seed: h(95),
      q: qMul(qAxis(0, 1, 0, a), qMul(qAxis(0, 0, 1, pitch), qAxis(1, 0, 0, roll))),
      box: null, crates: [],
    };
    // Place occasional strongbox (~60%) and cargo crates (~72%, 1–3 crates) on clear hold sand or sheltered decks
    const placeSpot = (spot, yawOff) => {
      const [lx, lz, onDeck] = spot;
      if (onDeck) {
        let ly;
        if (spec.amas && abs(lz) > spec.beam * 0.85) {
          ly = mix(spec.sheerBase - 0.05, spec.amas.yOff + 0.28, clamp((abs(lz) - spec.beam * 0.85) / (spec.amas.wingZ - spec.beam * 0.85), 0, 1));
        } else {
          const st = spec.stern && lx >= spec.stern.x0 && lx <= spec.stern.x1 ? spec.stern.yOff : 0;
          ly = hullSheer(lx, spec) + st;
        }
        const p = fromHull(w, lx, ly, lz);
        if (wreckD(w, p[0], p[1] + 0.5, p[2]) < -0.05) return { x: p[0], y: p[1], z: p[2], yaw: a + yawOff };
      }
      const p = fromHull(w, lx, 0, lz), bed = landH(p[0], p[2]);
      if (wreckD(w, p[0], bed + 0.5, p[2]) < -0.05) return { x: p[0], y: bed, z: p[2], yaw: a + yawOff };
      return null;
    };
    const spots = spec.loot;
    const used = new Set();
    if (h(96) < 0.62) {
      for (let t = 0; t < spots.length; t++) {
        const idx = (floor(h(97) * 2) + t) % spots.length;
        const p = placeSpot(spots[idx], mix(-0.6, 0.6, h(98)));
        if (p) { w.box = p; used.add(idx); break; }
      }
    }
    if (h(99) < 0.74) {
      const wantCrates = 1 + floor(h(100) * 3); // 1..3 crates
      for (let t = 0; t < spots.length && w.crates.length < wantCrates; t++) {
        const idx = (floor(h(101) * spots.length) + t) % spots.length;
        if (used.has(idx)) continue;
        const p = placeSpot(spots[idx], mix(-1.4, 1.4, h(102 + t * 3)));
        if (!p) continue;
        used.add(idx);
        w.crates.push({
          id: `${w.id}:c${w.crates.length}`,
          ...p,
          whole: h(103 + t * 3) < 0.72,
          seed: h(104 + t * 3),
        });
      }
    }
  }
  found.set(key, w);
  return w;
}

export function wrecksNear(x, z, r) {
  const out = [];
  for (let j = floor((z - r) / CELL); j <= floor((z + r) / CELL); j++) for (let i = floor((x - r) / CELL); i <= floor((x + r) / CELL); i++) { const w = wreckOf(i, j); if (w && hypot(w.x - x, w.z - z) <= r) out.push(w); }
  return out;
}
export const fromHull = (w, x, y, z) => { const p = qRot(w.q, x, y, z); return [p[0] + w.x, p[1] + w.y, p[2] + w.z]; };
export const toHull = (w, x, y, z) => qRot([-w.q[0], -w.q[1], -w.q[2], w.q[3]], x - w.x, y - w.y, z - w.z);

export const inBreach = (x, ph, spec = WRECK_SPECS.galleon) => spec.breaches.some((h) => ((x - h[0]) / h[2]) ** 2 + ((ph - h[1]) / h[3]) ** 2 < 0.85);
export const inHatch = (x, z, spec = WRECK_SPECS.galleon) => {
  const h = spec.hatch;
  return !!(h && x > h[0] && x < h[1] && z > h[2] && z < h[3]);
};

// Oriented box SDF (positive inside) for a sloped ramp / gangway / crossbeam segment
function rampD(x, y, z, r) {
  const [x0, y0, z0, x1, y1, z1, hw, hh] = r;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = hypot(dx, dy, dz);
  if (len < 1e-4) return -1e3;
  const tx = dx / len, ty = dy / len, tz = dz / len;
  // Horizontal side vector perpendicular to tangent (fallback to +z if nearly vertical)
  let sx = tz, sz = -tx, sl = hypot(sx, sz);
  if (sl < 1e-4) { sx = 0; sz = 1; sl = 1; }
  sx /= sl; sz /= sl;
  const ux = ty * sz, uy = tz * sx - tx * sz, uz = -ty * sx;
  const qx = x - x0, qy = y - y0, qz = z - z0;
  const along = qx * tx + qy * ty + qz * tz;
  const side = qx * sx + qz * sz;
  const up = qx * ux + qy * uy + qz * uz;
  const da = abs(along - len * 0.5) - len * 0.5, ds = abs(side) - hw, du = abs(up) - hh;
  return -(hypot(max(da, 0), max(ds, 0), max(du, 0)) + min(max(da, ds, du), 0));
}

// How deep a point is in its timbers, negative outside: planking (excluding breach holes), decks (excluding hatches),
// masts, stern castles, trimaran outriggers/wings, and climbable boarding/hold ramps.
export function wreckD(w, px, py, pz) {
  const far = hypot(px - w.x, py - w.y, pz - w.z); if (far > REACH) return -1e3;
  const spec = WRECK_SPECS[w.type] || WRECK_SPECS.galleon;
  const [x, y, z] = toHull(w, px, py, pz), { L } = spec; let best = -2;
  for (const [mx, mz, r, topY] of spec.masts) if (y < topY && y > -spec.depth) best = max(best, r - hypot(x - mx, z - mz));
  for (const r of spec.ramps) best = max(best, rampD(x, y, z, r));
  // Trimaran outrigger amas and slatted wing decks
  if (spec.amas) {
    const a = spec.amas;
    if (abs(x) < a.L + 0.3) {
      const az = abs(z) - a.z, au = abs(x / a.L), ab = a.beam * pow(max(1 - au * au, 0), 0.55);
      if (abs(az) < ab + 0.35 && y > a.yOff - a.depth && y < a.yOff + 0.45) {
        best = max(best, 0.22 - max(abs(az) - ab, y - (a.yOff + 0.28), (a.yOff - a.depth) - y));
      }
    }
    if (x > a.wingX[0] && x < a.wingX[1] && abs(z) > spec.beam * 0.85 && abs(z) < a.wingZ) {
      const wy = mix(spec.sheerBase - 0.05, a.yOff + 0.28, clamp((abs(z) - spec.beam * 0.85) / (a.wingZ - spec.beam * 0.85), 0, 1));
      best = max(best, 0.14 - abs(y - wy));
    }
  }
  if (abs(x) > L + 0.4) return best;
  const s = hullSheer(x, spec), d = hullDepth(x, spec), b = hullBeam(x, spec);
  const c = clamp((s - y) / (d + s), 0, 1), ph = acos(pow(c, 1 / 0.66)), edge = b * pow(sin(ph), 0.8);
  if (y > -d - 0.4 && y < s + 0.2) {
    const slope = clamp(abs((s + y) / d) * 0.5 + 0.5, 0.5, 1), skin = 0.22 - abs(abs(z) - edge - 0.1) * slope;
    if (!inBreach(x, ph * (z < 0 ? -1 : 1), spec)) best = max(best, skin);
  }
  // Main deck (skipping open hatchway, or only end platforms for open-decked longboats)
  const decked = spec.openDeck ? (abs(x) > spec.endDeck && abs(x) < L - 1.2) : (x > -L + 1.8 && x < L - 2.6 && !inHatch(x, z, spec));
  if (decked && abs(z) < b) best = max(best, 0.16 - abs(y - s + 0.14));
  // Raised stern castle / poop deck & transom
  if (spec.stern) {
    const st = spec.stern;
    if (abs(x + L - 0.35) < 1 && y > -3 && y < s + st.yOff + 0.6 && abs(z) < max(b, 2.7)) best = max(best, 0.15 - abs(x + L - 0.35));
    if (x >= st.x0 && x <= st.x1 && abs(z) < max(b, 2.5)) {
      best = max(best, 0.16 - abs(y - (s + st.yOff - 0.14)));
      if (st.bulwark && y > s - 0.1 && y < s + st.yOff + 1.1) best = max(best, 0.12 - abs(abs(z) - max(b, 2.55) - 0.15));
    }
  }
  // Bluff flat bow transom for eastern junks
  if (spec.bluff && abs(x - L + 0.35) < 1 && y > -2.5 && y < s + 0.4 && abs(z) < max(b, 2.4)) best = max(best, 0.15 - abs(x - L + 0.35));
  return best;
}
