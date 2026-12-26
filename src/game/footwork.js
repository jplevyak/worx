// ============================================================================
// How those on foot go: round boulders, and with their legs and body the way they are really going
// ============================================================================
import { CELLS, CELLW, CHK, PI, TAU, abs, atan2, clamp, cos, exp, floor, hypot, max, min, sin, sqrt } from '../engine/math.js';

const OVER = 0.45; // a stone no higher than this is stepped over

// the boulders whose reach a circle of radius r about x, z may touch, from what you walk into yourself: x, y, z, r of each, one after another
const FOUND = [];
export function stonesBy(chunks, ckey, x, z, r) {
  FOUND.length = 0; const seen = [];
  for (const ex of [-r, r]) for (const ez of [-r, r]) {
    const ci = floor((x + ex) / CHK), cj = floor((z + ez) / CHK), c = chunks.get(ckey(ci, cj)); if (!c?.propCol) continue;
    const cx = min(CELLS - 1, floor((x + ex - ci * CHK) / CELLW)), cz = min(CELLS - 1, floor((z + ez - cj * CHK) / CELLW)), a = c.propCol.sph[cx + CELLS * cz]; if (seen.includes(a)) continue;
    seen.push(a); for (const v of a) FOUND.push(v);
  }
  return FOUND;
}

// a step of m's from fx, fz to x, z, turned aside by any stone in the way (list: four numbers each). It keeps to the side it began with, and comes back to
// its own way only bit by bit, or it would walk back into every corner between two of them
const AT = [0, 0], WAY = [0, 0, 0], TURN = 0.1, EASE = 0.35; // radians: tried one after another; and given back for each metre gone
export function roundStones(list, m, fx, fz, x, z) {
  AT[0] = x; AT[1] = z; const dx = x - fx, dz = z - fz, go = hypot(dx, dz), body = min(0.8, m.r * 0.7);
  const meets = (px, pz) => { // the one it would be deepest in: which way is out, and how far
    let deep = 0;
    for (let i = 0; i < list.length; i += 4) {
      const r = list[i + 3], y = list[i + 1]; if (r <= 0 || y + r < m.y + OVER) continue;
      const up = clamp(y, m.y + OVER, m.y + max(m.h || 1.5, 1)) - y; if (abs(up) >= r) continue; // as wide as it is beside the body
      const ex = px - list[i], ez = pz - list[i + 2], d = hypot(ex, ez) || 1e-3, k = sqrt(r * r - up * up) + body - d;
      if (k > deep) { deep = k; WAY[0] = ex / d; WAY[1] = ez / d; WAY[2] = k; }
    }
    return deep > 0;
  };
  if (meets(fx, fz)) { const out = min(WAY[2] + 0.01, go + 0.03); AT[0] = fx + WAY[0] * out; AT[1] = fz + WAY[1] * out; return AT; } // it stood in one: out it comes
  if (go < 1e-6) return AT;
  if (!m.by) { if (!meets(x, z)) return AT; m.by = WAY[0] * dz - WAY[1] * dx < 0 ? 1 : -1; m.bend = 0; }
  const from = max(0, m.bend - EASE * go);
  for (let side = 0; side < 2; side++) {
    for (let a = side ? 0 : from; a < PI; a += TURN) {
      const c = cos(a), s = sin(a) * m.by, px = fx + dx * c - dz * s, pz = fz + dz * c + dx * s; if (meets(px, pz)) continue;
      AT[0] = px; AT[1] = pz; m.bend = a; if (a === 0) m.by = 0; return AT;
    }
    m.by = -m.by; // shut in on that side
  }
  AT[0] = fx; AT[1] = fz; return AT;
}

// ---- it looks at you, and goes another way. The body turns with the feet as far as it can and still face you, and the hips swing along the rest
export const TWIST = 0.6; // radians: at most so far from where it looks
const near = (a) => atan2(sin(a), cos(a));
// dx, dz: what it went this step. Sets m.twist, to be added to its yaw, and m.tread, which way it steps as seen from its body (0: ahead, PI: backwards)
export function stepFeet(m, dx, dz, dt, square = false) {
  const going = hypot(dx, dz) > 0.005, off = going ? near(atan2(dx, dz) - m.yaw) : 0, back = abs(off) > 2; // one that backs away turns its back foot to where it goes
  const want = square || !going ? 0 : clamp(back ? near(off + PI) : off, -TWIST, TWIST);
  m.twist = (m.twist || 0) + (want - (m.twist || 0)) * (1 - exp(-dt * 7));
  if (going) { const to = near(off - m.twist - (m.tread || 0)); m.tread = near((m.tread || 0) + to * (1 - exp(-dt * 12))); }
  return going;
}
// what tells the shader of it (creaturePose): -3 ahead, and on to -3.9 for all the way round
export const treadCode = (tread) => { const a = ((tread % TAU) + TAU) % TAU; return a < 0.05 || a > TAU - 0.05 ? -3 : -3 - 0.9 * a / TAU; };
