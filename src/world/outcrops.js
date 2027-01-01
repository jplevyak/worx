// ============================================================================
// outcrops: rocks that stand up out of the land, each people's country with its own
// ============================================================================
// East: tors, rounded and split in level beds. South: pillars with a wide cap and a worn neck, and now and then an arch. West: thin fins, leaning
// all one way. North: squared blocks, as if left by a quarry. The war zones: broken stumps. Drawn from the seed and the lie of the land alone, like caves.js.
// The rock itself is made by dens() in wgsl.js; landH() knows nothing of it, so what walks by landH() has to ask inOutcrop()
import { CHK, PI, TAU, abs, cos, floor, hypot, max, min, mix, sin } from '../engine/math.js';
import { cavesNear } from './caves.js';
import { isInsideDungeon, unevenness } from './dungeons.js';
import { memo } from './memo.js';
import { ARCHIPELAGO_R, ringOf } from './rings.js';
import { cardinalAt, hash2u, landH } from './terrain.js';
import { isWet } from './water.js';

export const TOR = 0, PILLAR = 1, FIN = 2, BLOCK = 3, ARCH = 4;
const CELL = 78, FAR = 30; // metres between chances of a group; the furthest a rock of it can reach from its middle
const LIE = -0.5; // prevailing strike of western basalt ridges
const groups = memo('outcrops');

// one rock: x, z its middle, y the ground there, h its height above that, r how thick it is, long half its length beyond that, yaw, and kind
function rock(kind, x, z, h, r, long, yaw) { return { kind, x, z, y: landH(x, z), h, r, long, yaw }; }
export function groupOf(i, j) {
  const key = `${i},${j}`; if (groups.has(key)) return groups.get(key);
  const u = (k) => hash2u(i, j, 99000 + k); let out = null;
  for (let t = 0; t < 5 && !out && u(0) < 0.62; t++) {
    const x = (i + 0.15 + 0.7 * u(10 + t * 2)) * CELL, z = (j + 0.15 + 0.7 * u(11 + t * 2)) * CELL, d = hypot(x, z); if (d < ARCHIPELAGO_R + 250) break;
    const y = landH(x, z), c = cardinalAt(x, z), ring = ringOf(d), big = 0.85 + ring * 0.17; if (y < 4 || y > 27) continue;
    if (unevenness(x, z, 11) > 4.5 || isWet(x, z, 20) || isInsideDungeon(x, z, 24) || cavesNear(x, z, 70).length) continue;
    out = []; const yaw = u(1) * PI, n = floor(u(2) * 3.6);
    const side = (k, baseR) => { const a = yaw + (k + 0.25 + 0.55 * u(30 + k)) * TAU / 3, q = max(5.5, baseR * 1.45) + 9 * u(33 + k); return [x + cos(a) * q, z + sin(a) * q]; };
    if (c.dominant === 'west') {
      const r0 = mix(1.0, 3.0, u(7) ** 1.35), h0 = mix(2.6, 12.2, u(3) ** 1.25) * big, l0 = mix(1.2, 7.8, u(4) ** 1.2), y0 = LIE + (u(8) - 0.5) * 1.1;
      out.push(rock(FIN, x, z, h0, r0, l0, y0));
      for (let k = 0; k < n; k++) { const [px, pz] = side(k, r0 + l0 * 0.4); out.push(rock(FIN, px, pz, mix(1.8, 7.5, u(40 + k) ** 1.3) * big, mix(0.9, 2.3, u(41 + k)), mix(0.8, 4.8, u(43 + k)), y0 + (u(46 + k) - 0.5) * 0.7)); }
    } else if (c.dominant === 'south') {
      if (u(5) < 0.2) out.push(rock(ARCH, x, z, mix(5.5, 9.5, u(3)) * big, mix(1.4, 2.1, u(4)), 0, yaw));
      else {
        const r0 = mix(1.6, 4.0, u(4) ** 1.2);
        out.push(rock(PILLAR, x, z, mix(3.8, 12.5, u(3) ** 1.15) * big, r0, mix(0, 2.2, u(6) ** 1.6), yaw));
        for (let k = 0; k < n; k++) { const [px, pz] = side(k, r0); out.push(rock(PILLAR, px, pz, mix(2.0, 8.0, u(40 + k) ** 1.2) * big, mix(1.2, 2.9, u(43 + k)), 0, yaw + (u(46 + k) - 0.5))); }
      }
    } else if (c.dominant === 'north') {
      // Wide range of Sierra-style sheared granite/slate outcrops: low broad whalebacks to towering asymmetric crags
      const r0 = mix(1.5, 5.2, u(4) ** 1.25), l0 = mix(0.3, 5.8, u(6) ** 1.35), h0 = mix(2.0, 11.2, u(3) ** 1.3) * big;
      out.push(rock(BLOCK, x, z, h0, r0, l0, yaw));
      for (let k = 0; k < n; k++) { const [px, pz] = side(k, r0 + l0 * 0.35); out.push(rock(BLOCK, px, pz, mix(1.5, 6.2, u(40 + k) ** 1.3) * big, mix(1.1, 3.2, u(43 + k)), mix(0, 3.0, u(49 + k) ** 1.3), yaw + (u(46 + k) - 0.5) * 1.4)); }
    } else {
      const k0 = c.dominant === 'warzone' ? BLOCK : TOR;
      const r0 = mix(1.6, 5.4, u(4) ** 1.25), l0 = mix(0.2, 5.2, u(6) ** 1.4), h0 = mix(2.0, 10.2, u(3) ** 1.3) * big;
      out.push(rock(k0, x, z, h0, r0, l0, yaw));
      for (let k = 0; k < n; k++) { const [px, pz] = side(k, r0 + l0 * 0.3); out.push(rock(k0, px, pz, mix(1.5, 5.4, u(40 + k) ** 1.3) * big, mix(1.1, 3.1, u(43 + k)), mix(0, 2.2, u(49 + k) ** 1.4), yaw + (u(46 + k) - 0.5) * 1.4)); }
    }
    out = out.filter((q) => q.y > 3 && !isWet(q.x, q.z, 9));
  }
  if (groups.size > 6000) groups.clear();
  groups.set(key, out);
  return out;
}
export function outcropsNear(x, z, r) {
  const out = [], R = r + FAR;
  for (let j = floor((z - R) / CELL); j <= floor((z + R) / CELL); j++) for (let i = floor((x - R) / CELL); i <= floor((x + R) / CELL); i++) for (const q of groupOf(i, j) || []) if (hypot(q.x - x, q.z - z) < r + reachOf(q)) out.push(q);
  return out;
}
const reachOf = (q) => (q.kind === ARCH ? q.h * 0.75 + q.r : q.long + q.r * 1.35) + 1.2;
// what dens() needs for chunk ci, cj: 8 numbers a rock
export function outcropCuts(ci, cj, margin) {
  const m = CHK / 2 + margin; return outcropsNear((ci + 0.5) * CHK, (cj + 0.5) * CHK, m * 1.4143 + 2).flatMap((q) => [q.x, q.y, q.z, q.h, q.r, q.long, q.yaw, q.kind]);
}
// metres a place is inside the foot of a rock (negative outside), and which rock; for an arch only its two legs count
const IN = { d: -1e3, q: null };
export function inOutcrop(x, z, pad = 0) {
  IN.d = -1e3; IN.q = null;
  for (let j = floor((z - FAR) / CELL); j <= floor((z + FAR) / CELL); j++) for (let i = floor((x - FAR) / CELL); i <= floor((x + FAR) / CELL); i++) for (const q of groupOf(i, j) || []) {
    const dx = x - q.x, dz = z - q.z, c = cos(q.yaw), s = sin(q.yaw), u = abs(c * dx + s * dz), v = -s * dx + c * dz;
    const d = (q.kind === ARCH ? q.r * 1.25 - hypot(u - q.h * 0.72, v) : q.r * 1.2 - hypot(max(u - q.long, 0), v)); if (d > IN.d) { IN.d = d; IN.q = q; }
  }
  return IN.d + pad > 0;
}
// a step to x, z, turned aside by any rock there. who, if given, remembers which way round it is going, so that a rock met square on does not hold it up
const TO = [0, 0];
export function roundRocks(fromX, fromZ, x, z, who = null) {
  TO[0] = x; TO[1] = z; if (!inOutcrop(x, z, 0.4)) { if (who?.round && ++who.clear > 60) who.round = 0; return TO; }
  const d0 = IN.d, q = IN.q, e = 0.3; inOutcrop(x + e, z); let gx = IN.d - d0; inOutcrop(x, z + e); let gz = IN.d - d0; const g = hypot(gx, gz); if (g < 1e-4) { TO[0] = fromX; TO[1] = fromZ; return TO; }
  gx /= g; gz /= g; const out = min(d0 + 0.4, 0.5); TO[0] = x - gx * out; TO[1] = z - gz * out;
  if (who) { // along the face, towards its nearer end
    who.clear = 0; who.round ||= -gz * (x - q.x) + gx * (z - q.z) < 0 ? -1 : 1; const go = hypot(x - fromX, z - fromZ);
    const bx = fromX - gz * who.round * go - gx * out, bz = fromZ + gx * who.round * go - gz * out; if (!inOutcrop(bx, bz)) { TO[0] = bx; TO[1] = bz; }
  }
  return TO;
}
