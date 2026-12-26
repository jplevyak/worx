// ============================================================================
// What an enemy's body does as things happen to it: it starts when it sees you, flinches from a blow and is knocked back by its own shots
// ============================================================================
// All for show, but for the moment it takes to see you. Each is a lean, a turn, a lift and a swelling of the whole body, laid over whatever its limbs do.
import { PI, abs, atan2, clamp, cos, hypot, max, min, qAxis, qMul, sin } from '../engine/math.js';
import { heft } from './footwork.js';

const hump = (u, a = 0, b = 1) => (u <= a || u >= b ? 0 : sin((u - a) / (b - a) * PI));
// for each family: how long it takes, and at u, 0 to 1 through it: lean back (radians; below 0 forward), roll, turn, lift (m, for one of ordinary size), swelling
export const SEES = {
  humanoid:  [0.5,  (u) => [0.16 * hump(u, 0, 0.5), 0, 0, -0.06 * hump(u, 0, 0.35) + 0.34 * hump(u, 0.35, 0.9), 0]],                 // crouches, and hops with rage
  beast:     [0.5,  (u) => [-0.2 * hump(u, 0, 0.55) + 0.2 * hump(u, 0.5, 1), 0, 0, 0, 0]],                                          // head down, then up
  construct: [0.55, (u) => [0, 0, 0.24 * hump(u, 0, 0.4) - 0.24 * hump(u, 0.4, 0.8), -0.07 * hump(u, 0.75, 1), 0]],                 // jerks one way and the other, and settles
  drone:     [0.45, (u) => [-0.26 * hump(u, 0.3, 1), 0, 0, 0.4 * hump(u), 0]],                                                      // bobs up, and tips to look
  insect:    [0.5,  (u) => [0.38 * hump(u), 0.05 * hump(u) * sin(u * 44), 0, 0, 0]],                                                // rears, quivering
  serpent:   [0.6,  (u) => [0.24 * hump(u), 0.12 * hump(u) * sin(u * 13), 0, 0, 0]],                                                // draws back, swaying
  plant:     [0.6,  (u) => [0, 0.08 * hump(u) * sin(u * 40), 0.06 * hump(u) * sin(u * 31), 0, 0.07 * hump(u)]],                     // shivers and bristles
  ember:     [0.45, (u) => [0.12 * hump(u, 0, 0.6), 0, 0, 0.14 * hump(u, 0.3, 1), 0.09 * hump(u)]],                                 // flares up
  shadow:    [0.7,  (u) => [-0.18 * hump(u, 0.2, 1), 0, 0, 0.26 * hump(u), 0.03 * hump(u)]],                                        // rises, and leans over you
  spirit:    [0.7,  (u) => [0.1 * hump(u), 0.05 * hump(u) * sin(u * 9), 0, 0.2 * hump(u), 0]],
  stone:     [0.7,  (u) => [0, 0.09 * hump(u) * sin(u * 12), 0, -0.1 * hump(u, 0.5, 1), 0]],                                        // rocks from foot to foot
  dragon:    [0.6,  (u) => [0.3 * hump(u, 0, 0.7) - 0.16 * hump(u, 0.65, 1), 0, 0, 0.3 * hump(u), 0]],
};
export const START = { near: 5, again: 15 }; // m within which it goes for you without a start; and seconds before it starts again
export const FLINCH = 0.28, KICK = 0.24; // seconds
const nimble = (m, k) => clamp(1 / max(heft(m), 0.05) ** k, 0.35, 1.15);

// it has caught sight of you, d m off. False: it does not stop for that
export function starts(m, fam, d, now, rnd = Math.random) {
  if (!SEES[fam] || d < START.near || now < (m.sawT ?? -1e9) + START.again) return false;
  m.sawT = now; m.start = { t: 0, dur: SEES[fam][0] * (0.85 + 0.35 * rnd()), fam }; return true;
}
// was: its health a moment ago. A blow, not a burn or poison, moves it: away from dx, dz, where the blow came from
export function flinches(m, was, dx, dz) {
  const lost = was - m.hp; if (!(lost >= 1.5)) return false;
  const a = atan2(dx, dz) - m.yaw, k = clamp(0.4 + 3 * lost / m.maxHp, 0.4, 1) * 0.34 * nimble(m, 0.6); m.start = null;
  if (m.wince && m.wince.t < FLINCH * 0.4 && m.wince.k >= k) return true; // still going over from a harder one
  m.wince = { t: 0, k, x: -sin(a), z: -cos(a) }; return true;
}
// it has shot: hard is for those that do nothing else as they shoot
export function kicks(m, hard = false) { m.kick = { t: 0, k: (hard ? 0.24 : 0.13) * nimble(m, 0.5) }; if (m.go) { const v = 0.9 * nimble(m, 1); m.go[0] -= sin(m.yaw) * v; m.go[1] -= cos(m.yaw) * v; } }

// over at once, and back more slowly
const snap = (u) => (u < 0.22 ? sin(u / 0.22 * PI / 2) : (1 - (u - 0.22) / 0.78) ** 2);
// each step: null, or what to lay over how it is drawn: [turn as a quaternion in its own frame, lift, size]
export function react(m, dt) {
  let x = 0, z = 0, turn = 0, lift = 0, size = 1; // x, z: which way its top goes, and how far
  const s = m.start, j = m.wince, k = m.kick; if (!s && !j && !k) return null;
  if (s) { s.t += dt; if (s.t >= s.dur) m.start = null; else { const g = nimble(m, 0.5), [back, roll, yaw, up, swell] = SEES[s.fam][1](s.t / s.dur); z -= back * g; x += roll * g; turn += yaw * g; lift += up * min(1.4, m.scale); size += swell; } }
  if (j) { j.t += dt; if (j.t >= FLINCH) m.wince = null; else { const a = j.k * snap(j.t / FLINCH); x += j.x * a; z += j.z * a; } }
  if (k) { k.t += dt; if (k.t >= KICK) m.kick = null; else z -= k.k * snap(k.t / KICK); }
  const a = hypot(x, z); let q = qAxis(0, 1, 0, turn); if (a > 1e-4) q = qMul(q, qAxis(z / a, 0, -x / a, min(a, 0.6)));
  return abs(turn) + a + abs(lift) + abs(size - 1) < 1e-4 ? null : [q, lift, size];
}
