// ============================================================================
// How each family gets about when it comes for you, and how those in the air hang there
// ============================================================================
// Over some seconds each covers as much ground as it would going evenly: only how it does so differs. One with a style of hunting (styles.js) keeps to that, and the great bosses to theirs.
import { clamp, exp, hypot, max, min, qAxis, sin } from '../engine/math.js';

const OWN = new Set(['pack', 'stalker', 'swarm', 'buried', 'skirmisher']);
const GREAT = new Set(['iron_marshal', 'gate_lord', 'hollow_elder', 'heliarch', 'sun_image', 'solaris_archon', 'abyssal_gatekeeper', 'planar_elder', 'elder_dragon', 'fission_colossus']);
// goes, stops: [at least, at most] seconds; pace: times its speed as it goes; rest: and as it stops; side: how far to one side it heads; shoots: pace of one that keeps its distance and fires
export const WAYS = {
  humanoid:  { goes: [0.5, 0.85], stops: [0.2, 0.4], pace: 1.52, rest: 0, side: 0.75, shoots: 1.4 },     // darts in at a slant, stops short, darts again
  construct: { goes: [1.6, 2.4], stops: [0.25, 0.4], pace: 1.12, rest: 0, side: 0, shoots: 1.2, squares: 0.9 }, // turns to you, and strides straight in
  insect:    { goes: [0.3, 0.55], stops: [0.12, 0.28], pace: 1.34, rest: 0, side: 0.35, shoots: 1.5 },   // scuttles and freezes
  drone:     { goes: [0.35, 0.55], stops: [0.5, 0.9], pace: 2, rest: 0.2, side: 0.5, shoots: 2 },       // hangs, and darts aside
  beast:     { goes: [1.4, 2], stops: [1.1, 1.7], pace: 1.45, rest: 0.8, side: 0, round: 1.5, builds: 0.9, shoots: 1 }, // circles wide, and builds to a charge
  plant:     { pace: 0.97, side: 0.1, lunge: 1.7, shoots: 1 },                                          // steady, and lunges at the last
  shadow:    { pace: 1, side: 0.35, watched: 0.97, unseen: 1.3, shoots: 1 },                            // drifts, the quicker while you look away
};
export const LUNGE = { from: 2.2, lasts: 0.35, again: 3 }; // m beyond its reach, seconds, seconds
export const wayOf = (m, fam, style) => (OWN.has(style) || GREAT.has(m.mobId) || m.special === 'shield' || m.special === 'mirror' || m.special === 'bursts' || m.role === 'swoop' ? null : WAYS[fam] || null);

// each step. d: how far off you are; square: how squarely it faces you (cosine); seen: how squarely you face it. [times its speed, how far to one side]
const OUT = [1, 0];
export function stepWay(m, W, dt, { d, square = 1, seen = 1, shoots = false }, rnd = Math.random) {
  const s = (m.pace ||= { t: 0, on: false, side: 0, k: 1, cd: 0, age: rnd() * 9 }), among = ([a, b]) => a + (b - a) * rnd(), close = !shoots && d < m.atkRange + 1;
  let k = W.pace, side = W.side; s.age += dt; s.t -= dt; s.cd -= dt;
  if (W.goes) {
    if (s.t <= 0) { s.on = !s.on; s.t = s.of = among(s.on ? W.goes : W.stops); if (s.on) s.side = W.side * (0.4 + 0.6 * rnd()) * (rnd() < 0.5 ? -1 : 1); }
    k = s.on ? (shoots ? W.shoots : W.pace) : W.rest; side = s.on ? s.side : W.round || 0;
    if (W.builds && s.on) k = 0.7 + (W.pace - 0.7) * clamp((s.of - s.t) / W.builds, 0, 1);
    if (W.squares && !shoots && d > 6 && square < W.squares) k = 0;
  } else if (W.lunge && !shoots) {
    if (s.cd <= 0 && d < m.atkRange + LUNGE.from && d > m.atkRange * 0.82) { s.cd = LUNGE.again; s.t = LUNGE.lasts; }
    if (s.t > 0) { OUT[0] = W.lunge; OUT[1] = 0; return OUT; }
  } else if (W.unseen) { side = W.side * sin(s.age * 1.3); k = seen > 0.6 ? W.watched : W.unseen; s.k += (k - s.k) * (1 - exp(-dt * 2.5)); k = s.k; }
  if (close) { k = 1; side = d > 3.2 ? 0.48 : 0.1; } // at arm's length they all fight alike
  if (m.hoverY > 0) { s.k += (k - s.k) * (1 - exp(-dt * 9)); k = s.k; } // nothing in the air stops dead
  OUT[0] = k; OUT[1] = side; return OUT;
}

// ---- in the air: [how far it bobs, how fast] twice over, and how far it tips into its way (radians for each m/s)
const HANGS = { drone: [0.05, 3.1, 0.09, 0.9, 0.05], insect: [0.05, 15, 0.12, 2.6, 0.03], beast: [0.24, 1.9, 0.06, 4, 0.02], dragon: [0.3, 1.5, 0.06, 3.2, 0.02] }, DRIFTS = [0.24, 1.1, 0.07, 2.3, 0.025];
export function bob(m, fam, t) { const [a, f, b, g] = HANGS[fam] || DRIFTS, p = (m.cseed || 0) * 41; return a * sin(t * f + p) + b * sin(t * g + p * 1.7); }
// dx, dz: what it went this step. A quaternion to lay before its heading, or null
export function tip(m, fam, dx, dz, dt) {
  if (dt <= 0) return null; const v = (m.airy ||= [0, 0]), e = 1 - exp(-dt * 7); v[0] += (dx / dt - v[0]) * e; v[1] += (dz / dt - v[1]) * e;
  const s = hypot(v[0], v[1]); return s < 0.05 ? null : qAxis(v[1] / s, 0, -v[0] / s, min(0.35, max(0, s) * (HANGS[fam] || DRIFTS)[4]));
}
