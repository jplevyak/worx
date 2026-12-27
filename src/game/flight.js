// ============================================================================
// The great winged beasts: how they fly, and what every joint of them does about it
// ============================================================================
// Other creatures move by a table the shader reads (creatures.js). These have a body of their own mind: they beat hard to climb, glide when they can, bank into a
// turn, flare to stop, tuck up their feet, keep their eyes on you, and come down on you out of the sky. The shader is given one turn for each bone (LIVE).
import { TAU, abs, atan2, clamp, cos, exp, hypot, max, min, qAxis, qFromY, qMul, sin } from '../engine/math.js';
import { LIVE, limpTurns, partsOf } from '../world/creatures.js';

// beats: a second, idling and hard at work; amp: radians the arm goes up and down; upright: how far it sits back as it hangs in the air; agile: radians a second it turns; perches: it stands on its place while nobody troubles it
export const FLIERS = {
  griffin: { beats: [1.35, 2.3], amp: 0.72, upright: 0.3, agile: 3.6, perches: true, hip: [0.82, 0.4], folds: [0.12, -1.35, 0, 2.95, 0, 0.95] },
  wyvern: { beats: [1.05, 1.75], amp: 0.66, upright: 0.36, agile: 3.0 },
  dragon: { beats: [0.68, 1.1], amp: 0.6, upright: 0.3, agile: 2.3 },
};
export const flies = (m) => !!FLIERS[m.mesh];

const near = (a) => atan2(sin(a), cos(a)), ease = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const to = (s, k, want, rate, dt) => { s[k] += (want - s[k]) * (1 - exp(-dt * rate)); };

// ---- the swoop: it rises, drawing off, and cries out; then comes down where you stood, and by you, and up again. One who steps aside is missed
export const SWOOP = { from: 18, first: 4, again: [9, 14], rises: 1.15, hangs: 0.4, up: 4.2, off: 12, speed: 16.5, past: 7, leads: 0.25, wide: 0.95, harm: 1.2 }; // from: no further off than this, m; hangs: seconds of the rise in which it has already chosen its way; past: m it goes beyond you; leads: how much of your own going it allows for
// e: { d, dx, dz: to you; y: of your feet; vx, vz; may: it can see you and get at you }. Returns null when it is at nothing of the kind, or what it does: 'rises', 'cries', 'dives', 'on', 'done'
export function stepSwoop(m, dt, e, rnd = Math.random) {
  const s = m.swoop;
  if (!s) {
    if (!m.aggro) { m.swoopT = max(m.swoopT ?? 0, SWOOP.first); return null; }
    m.swoopT = (m.swoopT ?? SWOOP.first) - dt; if (m.swoopT > 0 || !e.may || e.d > SWOOP.from || m.wind > 0 || m.swingT > 0) return null;
    m.swoop = { st: 'rise', t: 0, x: 0, z: 0, left: 0, hit: false }; return 'rises';
  }
  s.t += dt;
  if (s.st === 'rise') {
    if (!e.may) { m.swoop = null; m.swoopT = 3; return 'done'; }
    if (s.t < SWOOP.rises) return 'on';
    if (!s.cried) { s.cried = true; return 'cries'; }
    if (s.t < SWOOP.rises + SWOOP.hangs) return 'on';
    const far = e.d / SWOOP.speed, x = e.dx + e.vx * far * SWOOP.leads, z = e.dz + e.vz * far * SWOOP.leads, l = hypot(x, z) || 1;
    Object.assign(s, { st: 'dive', t: 0, x: x / l, z: z / l, left: l + SWOOP.past, of: l, y0: m.y, low: e.y }); return 'dives';
  }
  if (s.left <= 0) { m.swoop = null; m.swoopT = SWOOP.again[0] + (SWOOP.again[1] - SWOOP.again[0]) * rnd(); return 'done'; }
  return 'on';
}
// how high it is above where it strikes, m, with `left` still to go: down to nothing as it comes to you, and up beyond
export const swoopAt = (s, high) => { const gone = s.of + SWOOP.past - s.left, u = gone / s.of; return u < 1 ? high * (1 - ease(0, 0.92, u)) : 2.6 * ease(1.15, 1 + SWOOP.past / s.of, u); };

// ---- one step of its flight. m.fly holds all of it. e: { dt, dx, dz: what it went; yawD: and turned; ground: height under it; hover: its usual height above that; look: [x, y, z] or null; perch: it may stand here; warn: it threatens }
// Sets m.y. The rest is for the eye
export function stepFlight(m, e) {
  const K = FLIERS[m.mesh], { dt } = e; if (!(dt > 0)) return m.fly;
  const f = (m.fly ||= { y: e.perch ? e.ground : m.y, vy: 0, on: e.perch ? 1 : 0, fv: 0, sv: 0, af: 0, turn: 0, beat: (m.cseed || 0) * 977 % TAU, work: 0.6, burst: 1, glide: 0, fold: e.perch ? 1 : 0, dive: 0, brake: 0, rear: 0, reach: 0, nose: 0, roll: 0, age: (m.cseed || 0) * 700 % 60, neck: 0, side: 0, blow: 0, cry: 0, way: 0 });
  f.dt = dt; f.age += dt; const s = m.swoop, c = cos(m.yaw), n = sin(m.yaw), fv = (e.dx * n + e.dz * c) / dt, sv = (e.dx * c - e.dz * n) / dt, was = f.fv;
  to(f, 'fv', clamp(fv, -20, 20), 6, dt); to(f, 'sv', clamp(sv, -12, 12), 6, dt); to(f, 'turn', clamp(e.yawD / dt, -5, 5), 7, dt); to(f, 'af', (f.fv - was) / dt, 5, dt);
  // height: it follows the land smoothly, and lands and takes off the same way
  const want = e.ground + (e.perch ? 0 : s?.st === 'rise' ? e.hover + SWOOP.up : e.hover);
  if (s?.st === 'dive') { const y = max(e.ground + 0.15, s.low + swoopAt(s, s.y0 - s.low)); f.vy = clamp((y - f.y) / dt, -22, 22); f.y = y; }
  else {
    const w = s ? 3.4 : 2.6; f.vy += ((want - f.y) * w * w - 2 * w * f.vy) * dt; f.vy = clamp(f.vy, -9, 9); f.y += f.vy * dt;
    const least = e.ground + (e.perch ? 0 : min(0.5, e.hover * 0.3)); if (f.y < least) { const up = min(least - f.y, 14 * dt); f.y += up; f.vy = max(f.vy, 0); if (e.ground - f.y > 0.6) f.y = e.ground - 0.6; }
  }
  to(f, 'on', e.perch && f.y - e.ground < 0.35 ? 1 : 0, 6, dt);
  // how hard its wings work: hanging still is hard, going fast is easy, and then it beats a few times and glides
  const fast = ease(2.5, 6, f.fv), rising = clamp(f.vy / 3, -1, 1); f.burst -= dt; if (f.burst < -0.9 - 0.4 * sin(f.age)) f.burst = 1.5 + 0.5 * sin(f.age * 1.7);
  const work = f.on > 0.5 ? 0 : s?.st === 'dive' ? (s.left < SWOOP.past * 0.8 ? 0.9 : 0) : clamp((0.62 - 0.35 * fast) * (fast > 0.5 && f.burst < 0 && rising < 0.3 ? 0 : 1) + 0.5 * max(0, rising) + 0.05 * max(0, f.af) + (rising < -0.35 ? -0.4 : 0), 0, 1);
  to(f, 'work', work, work > f.work ? 9 : 4.5, dt); f.beat = (f.beat + TAU * (K.beats[0] + (K.beats[1] - K.beats[0]) * f.work) * (f.work > 0.04 ? 1 : 0.3) * dt) % (TAU * 64);
  to(f, 'fold', f.on > 0.6 && !e.warn ? 1 : 0, e.warn ? 7 : 4, dt); to(f, 'dive', s?.st === 'dive' && s.left > SWOOP.past * 0.8 ? 1 : 0, 9, dt);
  to(f, 'brake', f.on > 0.5 ? 0 : clamp(-f.af / 9, 0, 1), 7, dt); to(f, 'rear', e.warn && f.on > 0.5 ? 1 : 0, 5, dt); to(f, 'reach', s?.st === 'dive' && s.left > SWOOP.past - 1 && s.left < SWOOP.past + 6 ? 1 : 0, 12, dt);
  to(f, 'cry', s?.cried && s.st === 'rise' || e.warn && sin(f.age * 2.6) > 0.2 ? 1 : 0, 12, dt);
  // the whole body: sat back as it hangs, level as it goes, nose first when it drops, and over into its turns
  const nose = f.on > 0.5 ? -0.5 * f.rear : -K.upright * (1 - fast) - 0.5 * f.brake + 0.75 * f.dive - 0.16 * max(0, rising) * (1 - f.dive) + 0.1 * fast;
  to(f, 'nose', nose, 6, dt); to(f, 'roll', f.on > 0.5 ? 0 : clamp(-0.055 * f.sv - 0.075 * f.turn * max(1.5, f.fv), -0.75, 0.75), 5, dt);
  // where its eyes are
  let side = 0, down = 0; const eye = f.y + 1.2 * m.scale;
  if (e.look) { const dx = e.look[0] - m.x, dz = e.look[2] - m.z; side = clamp(near(atan2(dx, dz) - m.yaw), -1.3, 1.3); down = clamp(atan2(eye - e.look[1], max(1, hypot(dx, dz))), -0.8, 1); }
  else { side = 0.75 * sin(f.age * 0.31) * ease(0.1, 0.5, abs(sin(f.age * 0.23))) + 0.15 * sin(f.age * 1.1); down = 0.12 * sin(f.age * 0.43); }
  to(f, 'side', side, 5, dt); to(f, 'neck', down - f.nose, 5, dt);
  f.wag = 0.09 * sin(f.age * 1.3); m.y = f.y; return f;
}
// what the whole of it is turned by, before its yaw is counted in; and how far its body rides up on the beat, m
export function bearing(m, slope = null) {
  const f = m.fly, K = FLIERS[m.mesh]; let q = qMul(qAxis(0, 0, 1, f.roll), qAxis(1, 0, 0, f.nose));
  let up = -0.075 * f.work * cos(f.beat - 0.35) * m.scale; const a = f.rear * f.on * 0.5;
  if (a > 0.01 && K.hip) up += (K.hip[0] * (1 - cos(a)) + K.hip[1] * sin(a)) * m.scale; // it rears on its hind feet, which stay where they are
  q = qMul(qAxis(0, 1, 0, m.yaw), q);
  if (slope && f.on > 0.02) { const [gx, gz] = slope, l = hypot(gx, 1, gz), t = qFromY(-gx * f.on / l, 1 / l, -gz * f.on / l), k = hypot(...t); q = qMul(t.map((v) => v / k), q); }
  return [q, up];
}

// ---- every joint. blow: how far through a stroke it is, or -1; spit: how far through a shot, or -1. out: LIVE.bones numbers
const NEXT = new Float32Array(LIVE.bones);
export function poseOf(m, blow = -1, spit = -1) {
  const f = m.fly, K = FLIERS[m.mesh], P = partsOf(m.mesh), out = NEXT.fill(0), b = f.beat, W = f.work, A = K.amp, air = 1 - f.on, beat = (lag) => sin(b - lag), wide = 1 - f.fold;
  if (blow >= 0 && blow < f.was0) f.kind = (f.kind || 0) + 1; f.was0 = blow >= 0 ? blow : 2; const claws = (f.kind || 0) % 3 !== 1, beak = (f.kind || 0) % 3 !== 0; // it strikes with its claws, then its jaws, then both
  const draw = blow < 0 ? 0 : ease(0, 0.3, blow) * (1 - ease(0.3, 0.42, blow)), hit = blow < 0 ? 0 : ease(0.3, 0.44, blow) * (1 - ease(0.65, 1, blow)), shot = spit < 0 ? 0 : 1 - ease(0.25, 1, spit);
  // wings. The arm leads, the forearm and hand trail; they half close on the way up, and spread to bite the air on the way down
  const rises = max(0, cos(b)) * W, flutter = 0.035 * sin(f.age * 11) * (1 - W) * air * max(f.dive, min(1, abs(f.fv) / 6));
  P.wings.forEach(([root, arm, elbow, fore, hand, wrist], i) => {
    const sg = i ? -1 : 1, lean = sg * f.roll, G = K.folds || [0, 0, 0, 0, 0, 0], breath = 0.03 * sin(f.age * 1.5), mantle = f.rear * (0.3 + 0.12 * sin(f.age * 7 + i));
    const O = [ // spread
      0.1 * W * sin(b + 0.6) - 0.1 * f.dive - 0.35 * f.brake - 0.3 * draw + 0.25 * hit + 0.06 * lean,
      A * W * (beat(0) + 0.16 * sin(2 * b)) + 0.1 + 0.12 * (1 - W) - 0.12 * lean + 0.3 * f.brake + 0.12 * f.dive + 0.55 * draw - 0.5 * hit + mantle * 1.6,
      0.4 * rises + 0.85 * f.dive,
      A * 0.62 * W * beat(0.85) - 0.1 * (1 - W) - 0.35 * rises * 0.5 + flutter - 0.12 * hit,
      A * 0.7 * W * beat(1.6) + 0.12 * (1 - W) + flutter * 2 + 0.1 * f.brake + 0.12 * f.rear * sin(f.age * 7 - 1),
      0.35 * rises + 0.5 * f.dive - 0.12 * f.brake,
    ];
    [root, arm, elbow, fore, hand, wrist].forEach((k, j) => { out[k] = O[j] * wide + (G[j] + (j === 1 ? breath : 0)) * f.fold; });
  });
  // the back gives with each beat, and coils for a blow
  const heave = 0.09 * W * sin(b - 0.5); out[P.chest] = heave - 0.16 * draw + 0.2 * hit - 0.12 * f.brake + 0.02 * sin(f.age * 1.5) - 0.12 * f.rear * f.on + 0.1 * f.dive; out[P.rump] = -heave * 1.2 + 0.16 * f.brake + 0.14 * draw * air - 0.18 * f.dive - 0.1 * f.rear;
  // neck and head: whatever the body does, the eyes stay where they were
  const [low, nod] = P.neck, look = f.neck - out[P.chest], long = P.turn.length > 1;
  out[low] = clamp(look * 0.45, -0.8, 0.8) - (long ? 0.2 : 0.1) * draw + (beak ? 0.75 : 0.2) * hit + 0.3 * shot - 0.3 * f.cry + 0.3 * f.dive; out[nod] = clamp(look * 0.55, -0.7, 0.9) + (long ? 0.12 : 0) + 0.1 * draw - (beak ? 0.25 : 0) * hit - 0.15 * shot + 0.1 * f.cry - 0.3 * f.dive;
  P.turn.forEach((k, i) => { out[k] = f.side / P.turn.length * 0.8 + (long ? 0.07 * sin(f.age * 1.1 - i * 0.8) : 0); });
  out[P.jaw] = 0.05 + 0.03 * sin(f.age * 1.5) + (long ? 0.7 : 0.45) * max(f.cry, shot, beak ? max(draw * 0.8, hit * 0.5) : 0) + 0.2 * f.reach;
  // the tail steers: it swings out behind a turn, and lags the beat
  out[P.drop] = 0.1 * W * sin(b - 1.4) - 0.3 * f.dive + 0.25 * f.brake + (f.on ? 0.12 * f.on * sin(f.age * 0.8) : 0) - f.nose * 0.3 * air;
  P.tail.forEach((k, i) => { out[k] = clamp(f.turn * 0.09 + f.sv * 0.018, -0.24, 0.24) * (3 / P.tail.length + 0.3) + (0.05 + 0.03 * i / P.tail.length * 3 + 0.07 * f.on) * sin(f.age * (1.7 + 0.6 * f.rear) - i * 0.75); });
  // legs: hanging and swinging as it hovers, drawn up and back at speed, thrown forward to strike and to land
  const quick = clamp(f.fv / 7, 0, 1), land = air * clamp(-f.vy / 3, 0, 1) * (1 - f.dive), sway = 0.1 * W * sin(b - 1.8);
  P.legs.forEach(([up, lo, foot], i) => {
    const o = i ? 0.12 : 0, grab = P.arms.length ? 0.35 : 1; // those with no arms strike with their hind feet
    out[up] = air * (0.45 + o + 0.55 * quick + sway - 1.0 * land - (1.5 * f.reach + 0.9 * (claws ? hit : 0) + 0.4 * (claws ? draw : 0)) * grab) + f.on * 0.5 * f.rear; out[lo] = air * (0.55 - o + 0.35 * quick - 0.35 * land - 0.4 * f.reach * grab); out[foot] = air * (0.5 + 0.4 * quick - 0.6 * land - 0.7 * f.reach * grab);
  });
  P.arms.forEach(([up, lo, foot], i) => {
    const o = i ? 0.15 : 0, alt = f.rear * 0.45 * sin(f.age * 6 + i * 3.1), rake = claws ? 1 : 0.25, lion = m.mesh === 'dragon' ? 1 : 0; // a lion's elbow bends the other way from an eagle's knee
    out[up] = air * (-0.35 - o + 0.75 * quick + sway - 0.7 * land - 1.0 * f.reach) - rake * (1.25 * draw + 0.75 * hit) * (i === ((f.kind || 0) >> 1) % 2 ? 1 : 0.55) - f.on * f.rear * (0.75 + alt);
    out[lo] = air * (0.95 + 0.3 * quick - 0.6 * land - 0.7 * f.reach) + rake * (0.55 * draw - 0.7 * hit) + f.on * f.rear * (1.1 + alt) + lion * 0.1; out[foot] = air * (0.5 - 0.4 * land - 1.0 * f.reach) - rake * 0.6 * draw + 0.4 * rake * hit + f.on * f.rear * 0.5;
  });
  if (!f.pose) f.pose = out.slice(); else { const k = 1 - exp(-f.dt * 26); for (let i = 0; i < out.length; i++) f.pose[i] += (out[i] - f.pose[i]) * k; } // one thing it does runs into the next
  return f.pose;
}
// and as it dies: from the pose it was struck in to lying limp. k: 0 to 1
export function dyingPose(m, k, out) {
  const f = m.fly || m.limbs, L = (f.limp ||= limpTurns(m.mesh, m.cseed || 0)), P = f.pose; for (let i = 0; i < L.length; i++) out[i] = P[i] + (L[i] - P[i]) * k; return out;
}
