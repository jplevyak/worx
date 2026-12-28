// ============================================================================
// How those on foot go: round boulders and trees, and with their legs and body the way they are really going
// ============================================================================
import { CELLS, CELLW, CHK, PI, TAU, abs, atan2, ceil, clamp, cos, exp, floor, hypot, max, min, qAxis, qRot, round, sin, sqrt } from '../engine/math.js';
import { inMaze } from '../world/dungeons.js';
import { GAIT, bonesOf, meshCreature } from '../world/creatures.js';

const OVER = 0.45; // a stone no higher than this is stepped over

// the boulders whose reach a circle of radius r about x, z may touch, from what you walk into yourself: x, y, z, r of each, one after another. And .caps, the
// trunks, logs and posts: from x, y, z to x, y, z, and r
const FOUND = [], NONE = []; FOUND.caps = [];
export function stonesBy(chunks, ckey, x, z, r) {
  FOUND.length = FOUND.caps.length = 0; const seen = [], maze = inMaze(x, z);
  for (const ex of [-r, r]) for (const ez of [-r, r]) {
    const ci = floor((x + ex) / CHK), cj = floor((z + ez) / CHK), c = chunks.get(ckey(ci, cj)); if (!c?.propCol) continue;
    const cx = min(CELLS - 1, floor((x + ex - ci * CHK) / CELLW)), cz = min(CELLS - 1, floor((z + ez - cj * CHK) / CELLW)), at = cx + CELLS * cz, a = c.propCol.sph[at]; if (seen.includes(a)) continue;
    seen.push(a); for (const v of a) FOUND.push(v); if (!maze) for (const v of c.propCol.cap[at]) FOUND.caps.push(v);
  }
  return FOUND;
}

// what stands or lies between two places, that stops a shot: how far along the way there (0 to 1) it is met, or null
const meetAt = (o, v, ax, ay, az, bx, by, bz, r) => { // the first the line o + v t has of a trunk of radius r with round ends, for t from 0 to 1
  const ux = bx - ax, uy = by - ay, uz = bz - az, wx = o[0] - ax, wy = o[1] - ay, wz = o[2] - az, uu = ux * ux + uy * uy + uz * uz, uv = ux * v[0] + uy * v[1] + uz * v[2], uw = ux * wx + uy * wy + uz * wz, vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], vw = v[0] * wx + v[1] * wy + v[2] * wz, ww = wx * wx + wy * wy + wz * wz;
  const first = (a, b, c) => { const D = b * b - a * c; return a < 1e-9 || D < 0 ? 9 : (-b - sqrt(D)) / a; }, k = uu > 1e-9 ? clamp(uw / uu, 0, 1) : 0;
  if ((wx - ux * k) ** 2 + (wy - uy * k) ** 2 + (wz - uz * k) ** 2 < r * r) return 0; // it begins inside
  let t = 9; if (uu > 1e-9) { const s = first(uu * vv - uv * uv, uu * vw - uv * uw, uu * ww - uw * uw - r * r * uu), h = uw + s * uv; if (s >= 0 && h >= 0 && h <= uu) t = s; }
  for (const [x, y, z] of [[wx, wy, wz], [wx - ux, wy - uy, wz - uz]]) { const s = first(vv, v[0] * x + v[1] * y + v[2] * z, x * x + y * y + z * z - r * r); if (s >= 0 && s < t) t = s; }
  return t;
};
const REACH = 3; // m: as far as any trunk stands over the edge of the ground it belongs to
export function coverOn(chunks, ckey, ax, ay, az, bx, by, bz) {
  const o = [ax, ay, az], v = [bx - ax, by - ay, bz - az], n = max(1, ceil(hypot(v[0], v[2]) / (CELLW / 2))), seen = new Set(); let t = 9;
  for (let k = 0; k <= n; k++) for (const ex of [-REACH, REACH]) for (const ez of [-REACH, REACH]) {
    const x = ax + v[0] * k / n + ex, z = az + v[2] * k / n + ez, ci = floor(x / CHK), cj = floor(z / CHK), c = chunks.get(ckey(ci, cj)); if (!c?.propCol) continue;
    const at = min(CELLS - 1, floor((x - ci * CHK) / CELLW)) + CELLS * min(CELLS - 1, floor((z - cj * CHK) / CELLW)), S = c.propCol.sph[at], C = c.propCol.cap[at]; if (seen.has(S)) continue; seen.add(S);
    for (let i = 0; i < S.length; i += 4) if (S[i + 3] > 0) t = min(t, meetAt(o, v, S[i], S[i + 1], S[i + 2], S[i], S[i + 1], S[i + 2], S[i + 3]));
    for (let i = 0; i < C.length; i += 7) if (C[i + 6] > 0) t = min(t, meetAt(o, v, C[i], C[i + 1], C[i + 2], C[i + 3], C[i + 4], C[i + 5], C[i + 6]));
  }
  return t <= 1 ? t : null;
}

// a step of m's from fx, fz to x, z, turned aside by any stone in the way (list: four numbers each). It keeps to the side it began with, and comes back to
// its own way only bit by bit, or it would walk back into every corner between two of them
const AT = [0, 0], WAY = [0, 0, 0], TURN = 0.1, EASE = 0.35; // radians: tried one after another; and given back for each metre gone
export function roundStones(list, m, fx, fz, x, z) {
  AT[0] = x; AT[1] = z; const dx = x - fx, dz = z - fz, go = hypot(dx, dz), body = min(0.8, m.r * 0.7), low = m.y + OVER, high = m.y + max(m.h || 1.5, 1), caps = list.caps || NONE;
  const meets = (px, pz) => { // the one it would be deepest in: which way is out, and how far
    let deep = 0;
    const by = (x, y, z, r) => {
      if (r <= 0 || y + r < low) return;
      const up = clamp(y, low, high) - y; if (abs(up) >= r) return; // as wide as it is beside the body
      const ex = px - x, ez = pz - z, d = hypot(ex, ez) || 1e-3, k = sqrt(r * r - up * up) + body - d;
      if (k > deep) { deep = k; WAY[0] = ex / d; WAY[1] = ez / d; WAY[2] = k; }
    };
    for (let i = 0; i < list.length; i += 4) by(list[i], list[i + 1], list[i + 2], list[i + 3]);
    for (let i = 0; i < caps.length; i += 7) { // the place on it that is nearest: at the height of the body if it stands, beside the body if it lies
      const ax = caps[i], ay = caps[i + 1], az = caps[i + 2], ux = caps[i + 3] - ax, uy = caps[i + 4] - ay, uz = caps[i + 5] - az, flat = ux * ux + uz * uz;
      const k = clamp(uy * uy > flat ? (clamp(ay, low, high) - ay) / uy : flat > 0 ? ((px - ax) * ux + (pz - az) * uz) / flat : 0, 0, 1); by(ax + ux * k, ay + uy * k, az + uz * k, caps[i + 6]);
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

// ---- weight: how quickly it turns (radians a second), and how quickly it gets under way (m/s a second). It stops in less than half the time
export const heft = (m) => m.r * m.scale; // a goblin 0.6, a Heavy Loader 1.2, the colossus 2.6
export const spinOf = (m) => clamp(4.2 / heft(m) ** 1.5, 2.2, 10);
export const pushOf = (m) => clamp(22 / heft(m) ** 1.5, 7, 45);
export const FACES = { starts: 0.7, lands: 0.5, wind: 0.35, slow: 0.35, spurs: 0.7 }; // cosines: how squarely it must face you to begin a blow, and for it to land; how much slower it turns meanwhile; its pace while its back is to you; and how much faster it turns for each second you have kept out of its sight, up to twice
export const facing = (m, dx, dz) => cos(atan2(dx, dz) - m.yaw);
// from its speed now towards x, z of a step it wants to take in dt: where it does get to. m.go: its speed, before anything turned it aside
export function gather(m, x, z, dt) {
  const g = (m.go ||= [0, 0]); if (dt <= 0) return [m.x, m.z];
  const ex = (x - m.x) / dt - g[0], ez = (z - m.z) / dt - g[1], d = hypot(ex, ez), k = d > 0 ? min(1, pushOf(m) * dt / d) : 0;
  g[0] += ex * k; g[1] += ez * k; return [m.x + g[0] * dt, m.z + g[1] * dt];
}
// a step when it wants none: what is left of its way on, or null
export function coast(m, dt) {
  const g = m.go, v = g ? hypot(g[0], g[1]) : 0; if (v < 0.05 || dt <= 0) { if (g) g[0] = g[1] = 0; return null; }
  const k = max(0, 1 - pushOf(m) * 2.5 * dt / v); g[0] *= k; g[1] *= k; return [m.x + g[0] * dt, m.z + g[1] * dt];
}

// ---- steps by the ground they cover. FEET: how far a foot goes from front to back at an ordinary step, from the skeleton itself (scale 1)
const FEET = new Map(), PLANT = 1.3; // a foot goes fastest under the body: for so much of the mean it seems to stand still
const GLIDES = new Set(['caller', 'reaver', 'singer', 'choir', 'elder', 'viper', 'adder', 'cobra', 'basilisk']); // robes and snakes: nothing to be seen to slip
export function feetOf(mesh) {
  if (FEET.has(mesh)) return FEET.get(mesh);
  const { p, aux: a } = meshCreature(mesh), B = bonesOf(mesh); let reach = 0;
  for (let i = 0; i < a.length; i += 3) {
    if (p[i * 3 + 1] > 0.1) continue; let lo = 9, hi = -9;
    for (let k = 0; k < 12; k++) {
      let q = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
      for (let b = round(a[i] * 127) + 127; b >= 0; b = B[b].parent) { const o = B[b], ph = o.ph + k * PI / 6, t = o.bias + o.sw * sin(ph) + o.lift * max(0, -cos(ph)); if (t) { q = qRot(qAxis(...o.axis, t), q[0] - o.piv[0], q[1] - o.piv[1], q[2] - o.piv[2]).map((v, j) => v + o.piv[j]); } }
      lo = min(lo, q[2]); hi = max(hi, q[2]);
    }
    reach = max(reach, hi - lo);
  }
  const f = { reach, beat: GAIT[mesh][0], glides: GLIDES.has(mesh) }; FEET.set(mesh, f); return f;
}
// how long its steps are and how often they come at v m/s: [times the ordinary swing, radians a second]
export function strideAt(f, scale, v) {
  const own = f.reach * scale * f.beat / PI * PLANT; if (!(own > 0)) return [1, f.beat];
  const q = v / own, long = clamp(q ** 0.6, 0.35, f.glides ? 1 : 1.6), most = f.glides ? 1.5 : 2.4 / sqrt(min(1, scale)); // small ones patter
  return [long, f.beat * min(q / long, most)];
}
// went: m this step; turned: radians. Sets m.step, 0 to 1 through a pair of steps, and m.swing, how far the legs swing
export function pace(m, went, turned, dt) {
  if (dt <= 0) return; m.step ??= m.cseed * 977 % 1; m.swing ??= 0;
  const f = feetOf(m.mesh), air = m.jumpY > 0, v = (went + (m.hoverY > 0 ? 0 : min(abs(turned), 0.5) * 0.3 * m.scale)) / dt; m.v = (m.v || 0) + (v - (m.v || 0)) * (1 - exp(-dt * 14));
  const [long, beat] = m.v > 0.12 ? strideAt(f, m.scale, m.v) : [0, 0];
  m.swing += ((air ? 1.5 : long) - m.swing) * (1 - exp(-dt * 10));
  if (f.beat && !(air && abs(sin(m.step * TAU)) > 0.9)) m.step = (m.step + beat / TAU * dt) % 1; // in the air its legs stay apart
}
// what tells the shader of it all (creaturePose): below -3 going, below -4 striking (blow: how far through it), in steps of 2 ** -20, which a float still has there
const FINE = 2 ** -20;
// other: it is its second blow (moves.js), which starts from -5
export function stepCode(m, blow = -1, other = false) {
  const s = m.swing || 0, at = m.step || 0;
  if (blow >= 0) return (other ? -5 : -4) - ((min(239, floor(blow * 240)) * 16 + min(15, round(s * 8))) * 256 + (floor(at * 256) & 255)) * FINE;
  const a = min(31, round(s * 16)); if (!a) return -2;
  return -3 - ((((round((m.tread || 0) / TAU * 56) % 56 + 56) % 56) * 32 + a) * 512 + (floor(at * 512) & 511) + 1) * FINE;
}

// ---- wolves and great cats, whose shader has a stride of its own (vsPredator): how much further through it they are for so many metres. gait: as it is told
export function lope(gait, went, size) { const run = clamp((gait - 0.8) / 1.4, 0, 1), swing = (0.24 + 0.14 * run) * clamp(gait, 0, 1.6); return swing > 0.05 ? min(went / (4 * swing * PLANT * size), 0.12) : 0; }
