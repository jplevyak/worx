// ============================================================================
// How snakes go: the body follows the head along its own track, coils to strike, and shoots out
// ============================================================================
// Every joint is worked out here, as for the fliers (flight.js). The curve they slide along stays where it is on the ground, and they go through it.
import { TAU, atan2, clamp, cos, exp, floor, hypot, max, min, sin } from '../engine/math.js';
import { LIVE, bonesOf, partsOf } from '../world/creatures.js';

// bends: how far it swings to either side of its way, radians; rears: how much further its neck comes up when it is roused; coils: it lies in a ring while nobody troubles it
export const SNAKES = { viper: { bends: 0.75, rears: 0.55 }, adder: { bends: 0.75, rears: 0.55 }, cobra: { bends: 0.6, rears: 0.12, coils: true }, basilisk: { bends: 0.5, rears: 0.1 } };
export const slides = (m) => !!SNAKES[m.mesh];

const near = (a) => atan2(sin(a), cos(a)), ease = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const to = (s, k, want, rate, dt) => { s[k] += (want - s[k]) * (1 - exp(-dt * rate)); };
const SHAPE = new Map(), FINE = 4; // steps of its track for each bone
export function backOf(mesh) {
  if (SHAPE.has(mesh)) return SHAPE.get(mesh);
  const P = partsOf(mesh).rest, way = P.slice(1).map((p, k) => atan2(P[k][0] - p[0], P[k][2] - p[2])), long = P.slice(1).map((p, k) => hypot(p[0] - P[k][0], p[2] - P[k][2])); // way: which way each bone of it lies, as built, from tail to head
  const s = { way, seg: long.reduce((a, v) => a + v, 0) / long.length, n: way.length }; SHAPE.set(mesh, s); return s;
}
// e: { dt, went, turned; look: [x, y, z] or null; blow, spit: how far through, or -1; roused; coil: 0..1 it gathers itself }
export function stepSnake(m, e) {
  const K = SNAKES[m.mesh], S = backOf(m.mesh), { dt, slow = 1 } = e, seg = S.seg * m.scale;
  const b = (m.limbs ||= { at: 0, v: 0, turn: 0, track: Array(S.n * FINE + 2).fill(m.yaw), gone: 0, bends: 0.5, ring: K.coils ? 1 : 0, gather: 0, up: 0, side: 0, down: 0, age: (m.cseed || 0) * 700 % 60, nose: 0, roll: 0, lift: 0, shift: 0, off: 0, hand: (m.cseed || 0) * 977 % 1 > 0.5 ? 1 : -1, blow: -1 });
  b.dt = dt; if (!(dt > 0)) return; b.age += dt * slow; b.blow = e.blow ?? -1; b.spit = e.spit ?? -1; to(b, 'v', min(e.went / dt, 14), 9, dt); to(b, 'turn', clamp(e.turned / dt, -5, 5), 8, dt);
  // the track: which way it was going, every so far back. m.tread: it may go another way than it looks
  const way = m.yaw + (m.twist || 0), back = cos(m.tread || 0) < 0 ? -1 : 1; b.at += back * e.went; b.gone += e.went; b.track[0] = way;
  while (b.gone > seg / FINE) { b.gone -= seg / FINE; b.track.unshift(way); b.track.pop(); }
  to(b, 'bends', K.bends * (0.55 + 0.45 * min(1, b.v / (2.5 * m.scale))), 4, dt); to(b, 'ring', K.coils && !e.roused && b.v < 0.2 ? 1 : 0, 2.2, dt); to(b, 'gather', max(e.coil || 0, b.v < 0.4 && e.roused ? 0.45 : 0), e.coil ? 12 : 4, dt); to(b, 'up', e.roused ? 1 - 0.5 * min(1, b.v / 5) : 0, 5, dt);
  let side = 0.5 * sin(b.age * 0.4), down = 0; if (e.look) { const dx = e.look[0] - m.x, dz = e.look[2] - m.z; side = clamp(near(atan2(dx, dz) - way), -1.2, 1.2); down = clamp(atan2(m.y + 0.8 * m.scale - e.look[1], max(1, hypot(dx, dz))), -0.5, 0.5); }
  to(b, 'side', side, 7, dt); to(b, 'down', down, 6, dt);
}
const NEXT = new Float32Array(LIVE.bones);
export function poseSnake(m) {
  const K = SNAKES[m.mesh], S = backOf(m.mesh), b = m.limbs, B = bonesOf(m.mesh), P = partsOf(m.mesh), out = NEXT.fill(0), T = b.age, seg = S.seg * m.scale;
  const p = b.blow, on = p >= 0, draw = on ? ease(0, 0.27, p) * (1 - ease(0.3, 0.38, p)) : 0, hit = on ? ease(0.3, 0.38, p) * (1 - ease(0.55, 1, p)) : 0, spit = b.spit >= 0 ? 1 - ease(0.2, 1, b.spit) : 0, G = max(b.gather, draw);
  B.forEach((q, i) => { out[i] = q.bias + q.idle * sin(T * q.rate + q.ph); });
  // the curve lies still on the ground, and it slides through it: which way it goes there, so many bones behind its neck
  const wave = TAU / 5, bend = (k) => b.bends * (1 - 0.75 * hit) * sin((b.at / seg - k) * wave), way = (k) => { const s = k * FINE + b.gone / seg * FINE, i = min(floor(s), b.track.length - 2), t = min(1, s - i); return b.track[i] + near(b.track[i + 1] - b.track[i]) * t + bend(k); };
  const head = m.yaw + (m.twist || 0); b.off = bend(0) * 0.7 * (1 - b.ring) * (1 - G * 0.6); let last = head + b.off, was = 0;
  P.body.forEach((k, i) => {
    const w = way(i + 0.5), ring = b.hand * (0.62 + 0.085 * i), fold = 1.15 * sin(i * TAU / 4 + 0.9) * b.hand, bent = near(w - last); // ring: round and round, tighter to the tail; fold: gathered up in bends, ready
    let a = clamp(bent, -0.85, 0.85); a += (fold - a) * G * (1 - b.ring); a += (ring - a) * b.ring; last += a; out[k] = a - near(S.way[i] - was); was = S.way[i];
  });
  // the neck: up when it is roused, drawn back in a bend, and out like a whip
  const [n0, n1, n2] = P.neck, big = K.rears > 0.3 ? 1 : 0, up = K.rears * b.up, sway = (0.05 + 0.1 * b.up) * (1 - on);
  out[n0] = -up - 0.05 * sin(T * 1.1) - (0.35 + 0.2 * big) * draw + (0.55 + 0.05 * big) * hit + 0.3 * b.ring * (1 - big) + 0.1 * spit; out[n1] = up * 0.25 - 0.45 * draw + 0.35 * hit + 0.25 * b.ring - 0.15 * spit; out[n2] = up * 0.6 + 0.75 * draw - 0.35 * hit + 0.05 * sin(T * 0.9) + 0.35 * spit;
  out[P.face] = b.side * 0.8 - b.off + sway * sin(T * 1.7); out[P.head] = b.down * 0.7 + 0.1 * draw - 0.15 * hit * big - 0.2 * spit + 0.03 * sin(T * 1.3); out[P.jaw] = 0.04 + 0.95 * max(ease(0.16, 0.3, p) * (1 - ease(0.4, 0.5, p)) * (on ? 1 : 0), spit * 0.6);
  b.shift = 0.34 * hit - 0.12 * draw - 0.05 * G;
  if (!b.pose) b.pose = out.slice(); else { const k = 1 - exp(-b.dt * 24); for (let i = 0; i < out.length; i++) b.pose[i] += (out[i] - b.pose[i]) * k; }
  return b.pose;
}

