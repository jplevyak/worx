// ============================================================================
// How those on legs go: the four-legged that walk, trot, gallop and pounce, and the two giants whose every step falls heavily
// ============================================================================
// Their feet are set down on the ground and stay there while the body goes over them, and the leg is bent to fit. Every joint is worked out here, as for the fliers (flight.js).
// All measures inside a pose are for a body of scale 1, y up and z ahead.
import { PI, TAU, abs, acos, asin, atan2, clamp, cos, exp, hypot, max, min, qAxis, qMul, sin, sqrt } from '../engine/math.js';
import { LIVE, bonesOf, partsOf } from '../world/creatures.js';

// step: how far ahead of its hip a foot is set down, walking and galloping, in parts of the leg's length; bends: how much its back gives, radians; bounds: how high it rises between strides, in legs;
// low: how much it crouches to pounce; fights: what it does by turns ('bite', 'claw', 'gore'); heavy: its steps shake it, and are heard; toe: how far its foot reaches ahead, to be rolled over
export const BEASTS = {
  wolf:    { step: [0.36, 0.66], bends: 0.24, bounds: 0.07, low: 0.36, fights: ['bite'] },
  hound:   { step: [0.36, 0.72], bends: 0.3, bounds: 0.08, low: 0.36, fights: ['bite'] },
  lynx:    { step: [0.36, 0.7], bends: 0.32, bounds: 0.08, low: 0.42, fights: ['claw', 'bite', 'claw'] },
  chimera: { step: [0.36, 0.62], bends: 0.24, bounds: 0.06, low: 0.36, fights: ['claw', 'bite'] },
  stag:    { step: [0.34, 0.6], bends: 0.15, bounds: 0.09, low: 0.2, fights: ['gore'] },
  rivet:   { step: [0.34, 0.6], bends: 0.12, bounds: 0.05, low: 0.32, fights: ['bite'] },
  hulk:    { step: [0.32, 0.52], bends: 0.12, bounds: 0.05, low: 0.12, fights: ['gore'] },
  golem:   { step: [0.4, 0.58], biped: true, heavy: 1, rocks: 0.075, stoops: 0.09, toe: 0.24 },
  siege:   { step: [0.3, 0.44], biped: true, heavy: 1, rocks: 0.055, stoops: 0.05, toe: 0.5 },
};
export const paced = (m) => !!BEASTS[m.mesh];

const near = (a) => atan2(sin(a), cos(a)), ease = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a, b, t) => a + (b - a) * t;
const to = (s, k, want, rate, dt) => { s[k] += (want - s[k]) * (1 - exp(-dt * rate)); };

// ---- when each foot comes down, in parts of a stride. By [ahead or behind, side]: walking, trotting, galloping
const WHEN = { fr: [0.25, 0.5, 0.52], fl: [0.75, 1, 0.64], hr: [0, 0, 0], hl: [0.5, 0.5, 0.12] };
const LEGS = new Map();
// the legs as they were built: lengths, and the angles they stand at
export function legsOf(mesh) {
  if (LEGS.has(mesh)) return LEGS.get(mesh);
  const B = bonesOf(mesh), P = partsOf(mesh), two = BEASTS[mesh].biped, out = P.feet.map(({ b, sole, hind }) => {
    const [p0, p1, p2] = b.slice(1).map((i) => B[i].piv), y = [p1[1] - p0[1], p2[1] - p1[1], sole[0] - p2[1]], z = [p1[2] - p0[2], p2[2] - p1[2], sole[1] - p2[2]], th = y.map((v, i) => atan2(z[i], v)), l = y.map((v, i) => hypot(v, z[i]));
    const right = p0[0] > 0, whole = atan2(p2[2] - p0[2], p2[1] - p0[1]);
    return { b, hip: [p0[1], p0[2]], from: hind ? 'rump' : 'chest', hind, l, th, sole, bow: near(th[0] - whole) < 0 ? -1 : 1, when: two ? [right ? 0 : 0.5, right ? 0 : 0.5, right ? 0 : 0.5] : WHEN[(hind ? 'h' : 'f') + (right ? 'r' : 'l')], side: right ? 1 : -1 };
  });
  const v = { legs: out, h: out.reduce((a, q) => a + q.hip[0], 0) / out.length }; LEGS.set(mesh, v); return v;
}
// where the foot of a leg is, u: 0 to 1 through a stride from when it comes down. [ahead, up, on its toe], ahead in steps, up in 0..1
const FOOT = [0, 0, 0];
export function footAt(u, down) {
  if (u < down) { const k = u / down; FOOT[0] = 1 - 2 * k; FOOT[1] = 0; FOOT[2] = 0.45 * ease(0.4, 1, k); return FOOT; }
  const k = (u - down) / (1 - down), go = k - sin(TAU * k) / TAU * 0.75; // it leaves as it was going, and comes down so
  FOOT[0] = -1 + 2 * go; FOOT[1] = sin(PI * k ** 0.9) ** 1.6; FOOT[2] = 0.45 * (1 - k) + 0.75 * sin(PI * min(1, k * 1.15)) - 0.12 * ease(0.7, 1, k); return FOOT;
}

// ---- one step of how it goes. e: { dt, went: m; turned: radians; look: [x, y, z] or null; blow: how far through a stroke, or -1; coil: 0..1 drawn back to pounce; leaps: in the air; vy: how fast it rises; warn; angry: it has just begun to threaten; stalks }
// Keeps it all in m.limbs. Returns how many feet came down this step
export function stepBeast(m, e) {
  const K = BEASTS[m.mesh], { h } = legsOf(m.mesh), { dt, slow = 1 } = e, L = h * m.scale;
  const b = (m.limbs ||= { at: (m.cseed || 0) * 977 % 1, v: 0, turn: 0, run: 0, trot: 0, amp: 0, air: 0, coil: 0, rear: 0, stalk: 0, paw: 0, side: 0, down: 0, dip: 0, vdip: 0, nose: 0, roll: 0, age: (m.cseed || 0) * 700 % 60, kind: 0, was: 2, up: false, lean: 0, blow: -1, shift: 0, lift: 0, sniff: 0, ahead: 1 });
  b.dt = dt; if (!(dt > 0)) return 0; b.age += dt * slow; b.blow = e.blow ?? -1;
  if (b.blow >= 0 && b.blow < b.was) b.kind++; b.was = b.blow >= 0 ? b.blow : 2;
  to(b, 'v', min(e.went / dt, 16), 9, dt); to(b, 'turn', clamp(e.turned / dt, -5, 5), 8, dt);
  // which gait: by its speed against the length of its legs, as for real ones
  const quick = b.v * b.v / (9.8 * L), tread = m.tread || 0; to(b, 'ahead', cos(tread), 10, dt); to(b, 'trot', ease(0.25, 0.7, quick), 5, dt); to(b, 'run', K.biped ? ease(0.4, 1.4, quick) : ease(1.5, 2.6, quick) * max(0, b.ahead), 5, dt);
  const pace = b.v + (e.leaps ? 0 : min(abs(b.turn), 4) * 0.22 * L), step = mix(K.step[0], K.step[1], b.run) * min(1, sqrt(pace / (0.55 * sqrt(9.8 * L)))), down = downOf(K, b);
  to(b, 'amp', pace > 0.12 ? step : 0, 9, dt);
  let fell = 0; if (pace > 0.12 && !e.leaps) { const was = b.at; b.at += min(5, pace * down / (2 * max(step, 0.06) * L)) * dt; for (const q of legsOf(m.mesh).legs) { const w = whenOf(q, b); if (Math.floor(b.at - w) > Math.floor(was - w)) fell++; } }
  // its weight: it sinks as it lands, and comes up again
  if (b.up && !e.leaps) b.vdip += 1.9; b.up = !!e.leaps; if (K.heavy && fell) b.vdip += 1.1 * (0.5 + 0.5 * b.run);
  b.vdip += (-b.dip * 150 - b.vdip * 17) * dt; b.dip = clamp(b.dip + b.vdip * dt, -0.05, 0.28);
  to(b, 'air', e.leaps ? 1 : 0, e.leaps ? 16 : 22, dt); to(b, 'coil', e.coil || 0, e.coil ? 14 : 20, dt); to(b, 'rear', e.angry ? 1 : 0, 6, dt); to(b, 'paw', e.warn && !e.angry && sin(b.age * 0.9) > -0.3 ? 1 : 0, 6, dt); to(b, 'stalk', e.stalks ? 1 : 0, 3, dt);
  b.vy = e.vy || 0; b.high = (e.high || 0) / m.scale; to(b, 'lean', e.leaps ? clamp(b.vy * -0.075, -0.42, 0.34) : 0, 14, dt);
  to(b, 'roll', K.biped ? 0 : clamp(-0.03 * b.turn * min(b.v, 9), -0.3, 0.3), 5, dt);
  // where it looks
  let side, look; if (e.look) { const dx = e.look[0] - m.x, dz = e.look[2] - m.z; side = clamp(near(atan2(dx, dz) - m.yaw - (m.twist || 0)), -1.1, 1.1); look = clamp(atan2(m.y + 1.25 * L - e.look[1], max(1, hypot(dx, dz))), -0.6, 0.6); b.sniff = 0; }
  else { side = 0.7 * sin(b.age * 0.37) * ease(0.15, 0.5, abs(sin(b.age * 0.21))); look = 0.08 * sin(b.age * 0.5); to(b, 'sniff', !K.biped && b.v < 0.3 && sin(b.age * 0.17) > 0.55 ? 1 : 0, 2.2, dt); }
  to(b, 'side', side, 6, dt); to(b, 'down', look, 6, dt); return fell;
}
const downOf = (K, b) => (K.biped ? mix(0.62, 0.48, b.run) : mix(mix(0.64, 0.5, b.trot), 0.31, b.run)); // the part of a stride a foot is on the ground
const whenOf = (q, b) => mix(mix(q.when[0], q.when[1], b.trot), q.when[2], b.run);

// ---- every joint of it
const NEXT = new Float32Array(LIVE.bones);
export function poseBeast(m) {
  const K = BEASTS[m.mesh], b = m.limbs, B = bonesOf(m.mesh), P = partsOf(m.mesh), { legs, h } = legsOf(m.mesh), out = NEXT.fill(0), at = TAU * b.at, S = b.amp, still = 1 - min(1, S / 0.25), T = b.age;
  // a blow: drawn back, struck, let go
  const p = b.blow, on = p >= 0, draw = on ? ease(0, 0.27, p) * (1 - ease(0.3, 0.42, p)) : 0, hit = on ? ease(0.3, 0.43, p) * (1 - ease(0.62, 1, p)) : 0, kind = K.fights ? K.fights[b.kind % K.fights.length] : '', bite = kind === 'bite' ? 1 : 0, claw = kind === 'claw' ? 1 : 0, gore = kind === 'gore' ? 1 : 0;
  const chop = on ? ease(0, 0.3, p) * (1 - ease(0.3, 0.45, p)) + 0.35 * ease(0.3, 0.45, p) * (1 - ease(0.7, 1, p)) : 0, snap = on ? ease(0, 0.3, p) * (1 - ease(0.38, 0.48, p)) : 0;
  // what nothing below says anything of goes by the table the shader has: ears, horns, tongues, the goat
  B.forEach((q, i) => { out[i] = q.bias + q.idle * sin(T * q.rate + q.ph) + (q.mode === 1 ? snap : q.mode === 2 ? hit + draw * 0.5 : q.mode === 3 ? chop : hit - 0.5 * draw) * q.atk; });
  let chest = 0, rump = 0, lift = 0, nose = 0, shift = 0;
  if (K.biped) {
    // the weight goes over the foot that stands, and the body comes down on it
    const rock = sin(at + PI * 0.2) * min(1, S / 0.3); lift = -0.03 * h - 0.05 * h * S + 0.05 * h * S * cos(2 * at - 0.9) - b.dip * 0.75 * h * 0.6; nose = K.stoops * min(1, S / 0.4) + 0.05 * b.dip + 0.1 * hit - 0.06 * draw; b.rock = K.rocks * rock; shift = 0.1 * h * (hit - 0.6 * draw);
    if (P.torso >= 0) { out[P.twist] = -0.2 * cos(at) * min(1, S / 0.3); out[P.torso] += 0.06 * S * cos(2 * at - 1.6) + b.dip * 0.5; out[P.head] = -nose * 0.8 + clamp(b.down * 0.6, -0.3, 0.4) - b.dip * 0.7 + 0.05 * sin(T * 0.6); }
    P.arms.forEach(([up, fore], i) => { const s = i ? -1 : 1; out[up] += 0.34 * S / 0.5 * cos(at - 0.35) * s * (on ? 0.2 : 1); out[fore] += -0.12 * S * (1 + cos(at - 0.9) * s) - b.dip * 0.8; });
    if (P.turret >= 0) out[P.turret] = clamp(b.side, -0.9, 0.9);
  } else {
    // the back gathers and opens with the gallop, sways with a walk
    const fold = cos(at + 0.2), run = b.run * min(1, S / 0.3), warp = K.bends, breath = 0.012 * sin(T * mix(1.7, 4.5, b.run)), A = b.air, C = b.coil;
    const opens = clamp(0.4 + b.vy * 0.16, -0.7, 1); // in the air: stretched as it goes up, gathering its hind legs under it as it comes down
    chest = warp * 0.62 * run * fold * (1 - A) + breath - 0.5 * warp * A * opens + 0.12 * C - 0.1 * draw * (bite + claw) + 0.16 * hit * bite - 0.1 * b.rear; rump = -warp * 0.95 * run * fold * (1 - A) - breath + 0.75 * warp * A * opens - 0.16 * C + 0.08 * b.stalk - 0.05 * b.rear;
    out[P.back.turn] = clamp(b.turn * 0.075, -0.24, 0.24) + 0.05 * S * sin(at) * (1 - b.run) + 0.12 * claw * (hit - draw) * (b.kind % 2 ? 1 : -1); out[P.back.sway] = clamp(-b.turn * 0.085, -0.28, 0.28) + 0.09 * S * sin(at) * (1 - b.run) + 0.1 * C * sin(T * 17);
    lift = -h * (0.012 + 0.1 * S * S + 0.02 * b.trot) + h * K.bounds * run * cos(2 * at - 5.65) + 0.022 * h * b.trot * (1 - b.run) * cos(2 * at - 0.4) - h * (K.low * C + 0.11 * b.stalk + 0.1 * draw * (bite + claw)) - b.dip * h + 0.36 * h * b.rear;
    nose = 0.075 * run * cos(at + 1.5) + b.lean - 0.62 * b.rear - 0.2 * claw * draw + 0.05 * claw * hit + 0.03 * C; shift = h * (0.22 * hit - 0.14 * draw - 0.12 * C); b.rock = 0.02 * S * sin(at) * (1 - b.run);
    out[P.back.chest] = chest; out[P.back.rump] = rump;
    // neck and head: level, on you, whatever the body does; low when it stalks or sniffs
    const tilt = nose + chest, tall = m.mesh === 'stag' ? 1 : 0, horns = gore * (0.95 * draw - (0.35 - 0.55 * tall) * hit), low = 0.32 * b.stalk + (tall ? 1.35 : 0.85) * b.sniff + 0.35 * C + 0.18 * run * (1 + 0.6 * tall);
    out[P.neck] = clamp(-tilt * 0.7 + low, -0.8, 1.5) - 0.4 * bite * draw + 0.5 * bite * hit + horns - 0.2 * claw * draw + 0.15 * claw * hit - 0.15 * A - 0.25 * b.rear + 0.4 * b.paw + 0.03 * S * sin(2 * at) * (1 - b.run);
    out[P.head] = clamp(-tilt * 0.3 - low * 0.75 + b.down * 0.7, -0.9, 0.7) + 0.3 * bite * draw - 0.3 * bite * hit + (0.35 + 0.25 * tall) * gore * draw - 0.3 * gore * hit * (1 - 0.6 * tall) + 0.25 * b.paw + (0.35 * b.sniff + 0.05 * run) * sin(T * (b.sniff > 0.3 ? 6 : 3)) * 0.2;
    out[P.face] = b.side * 0.75 * (1 - 0.6 * b.sniff) + 0.16 * bite * hit * sin(T * 34) + 0.35 * gore * (hit - draw) * (b.kind % 2 ? 1 : -1) + 0.12 * b.paw * sin(T * 5) - 0.6 * out[P.back.turn];
    out[P.jaw] = 0.03 + 0.1 * run * (0.5 + 0.5 * sin(T * 9)) + (tall ? 0.12 : 0.8) * max(bite * (draw + ease(0.28, 0.33, p) * (1 - ease(0.38, 0.45, p))), 0.6 * claw * (draw + hit), 0.8 * A, 0.35 * C, 0.7 * b.rear) + 0.25 * b.paw;
    // the tail: streaming behind at a run, low when it stalks, lashing before a pounce
    if (P.drop !== undefined) out[P.drop] = 0.5 * run - rump * 0.7 - nose * 0.5 - 0.25 * b.stalk + 0.12 * run * sin(at - 1.2) + 0.35 * A;
    P.tail.forEach((k, i) => { const n = P.tail.length; out[k] = B[k].bias + (0.22 * still * (1 - C) * sin(T * 2.1 - i * 0.8) + 0.1 * S * sin(at - i * 0.7) + clamp(-b.turn * 0.13, -0.4, 0.4) + (0.4 * C + 0.25 * b.stalk) * sin(T * 11 - i)) * (n > 1 ? 0.6 : 1); });
  }
  b.lift = lift; b.nose = nose; b.shift = shift;
  // legs: each foot is where it is on the ground, and the leg reaches to it
  const down = downOf(K, b), cN = cos(-nose), sN = sin(-nose), tread = m.tread || 0, strikes = b.kind % 2 ? 1 : -1;
  for (const q of legs) {
    let u = (b.at - whenOf(q, b)) % 1; if (u < 0) u += 1; const [f, up, toe] = footAt(u, down), hop = h * (K.biped ? mix(0.16, 0.24, b.run) : mix(mix(0.13, 0.2, b.trot), q.hind ? 0.3 : 0.36, b.run)) * min(1, S / 0.2);
    let z = q.sole[1] + f * S * h * cos(tread) - (K.biped ? 0 : (q.hind ? 0.02 : -0.02) * h * b.run), y = q.sole[0] + up * hop, x = f * S * h * sin(tread), foot = toe * min(1, S / 0.25) * (K.biped ? 0.65 : 1); if (K.toe && foot > 0) { y += K.toe * sin(foot); z += K.toe * (1 - cos(foot)); }
    // from the ground into its own frame, which is raised, brought forward and tipped
    let gy = y - lift, gz = z - shift; [gy, gz] = [gy * cN - gz * sN, gy * sN + gz * cN]; foot -= nose;
    const set = (k, ty, tz, tf) => { if (k > 0) { gy = mix(gy, ty, k); gz = mix(gz, tz, k); foot = mix(foot, tf, k); } };
    if (!K.biped) {
      const [hy, hz] = q.hip, lag = q.side > 0 ? 0 : 0.1;
      if (b.air > 0.01) { const o = clamp(0.4 + b.vy * 0.16, -0.7, 1), land = ease(0, -4, b.vy); // reaching out ahead and trailing behind; then the hind feet come under
        if (q.hind) set(b.air, hy - h * mix(0.62, 0.78, land), hz - h * (mix(-0.3, 0.72, (o + 0.7) / 1.7) + lag), mix(1.1, 0.1, land)); else set(b.air, hy - h * mix(0.5, 0.9, land), hz + h * (mix(0.6, 0.42, land) - lag), mix(0.7, -0.1, land)); }
      if (!q.hind && b.rear > 0.01) set(b.rear, hy - h * (0.42 + 0.12 * sin(T * 8 + q.side * 1.4)), hz + h * (0.34 + 0.12 * cos(T * 8 + q.side * 1.4)), 0.9);
      if (!q.hind && b.paw > 0.01 && q.side > 0) { const w = (T * 1.5) % 1, k = b.paw * ease(0, 0.1, w) * (1 - ease(0.9, 1, w)); set(k, gy + 0.2 * h * sin(PI * ease(0, 0.5, w)), gz + h * (0.28 * ease(0, 0.45, w) - 0.5 * ease(0.5, 0.95, w)), 0.6 * (1 - w)); }
      if (!q.hind && claw && on && q.side === strikes) { set(ease(0.03, 0.25, p) * (1 - ease(0.6, 0.95, p)), hy - h * mix(0.22, 0.62, ease(0.3, 0.46, p)), hz + h * mix(0.5, 0.62, ease(0.3, 0.42, p)) - 0.25 * h * ease(0.42, 0.6, p), mix(-0.5, 0.5, ease(0.3, 0.45, p))); }
    }
    if (b.air > 0.01) gy = max(gy, -b.high - lift + gz * sN); // not into the ground
    // hip to ankle by the two long bones; the foot as it wants to be
    const c = q.from === 'rump' ? rump : chest, pv = K.biped ? null : B[P.back[q.from]].piv, dy = pv ? q.hip[0] - pv[1] : 0, dz = pv ? q.hip[1] - pv[2] : 0, y0 = pv ? pv[1] + dy * cos(c) - dz * sin(c) : q.hip[0], z0 = pv ? pv[2] + dy * sin(c) + dz * cos(c) : q.hip[1];
    const tf = q.th[2] + foot, ty = gy - q.l[2] * cos(tf) - y0, tz = gz - q.l[2] * sin(tf) - z0, wide = asin(clamp(x / h, -0.5, 0.5)), d0 = hypot(ty / cos(wide), tz), [l1, l2] = q.l, d = clamp(d0, abs(l1 - l2) + 0.02 * h, (l1 + l2) * 0.985), way = atan2(tz, ty);
    const t1 = way + q.bow * acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), ky = l1 * cos(t1), kz = l1 * sin(t1), t2 = atan2(d * sin(way) - kz, d * cos(way) - ky), a1 = near(t1 - q.th[0]), a2 = near(t2 - q.th[1]);
    out[q.b[0]] = wide * q.side; out[q.b[1]] = near(a1 - c); out[q.b[2]] = near(a2 - a1); out[q.b[3]] = near(foot - a2);
  }
  if (!b.pose) b.pose = out.slice(); else { const k = 1 - exp(-b.dt * 45); for (let i = 0; i < out.length; i++) b.pose[i] += (out[i] - b.pose[i]) * k; }
  return b.pose;
}
// what the whole of it is turned by in its own frame; how far it is raised; how far brought forward, m
export function stanceOf(m) { const b = m.limbs; return [qMul(qAxis(0, 0, 1, b.roll + (b.rock || 0)), qAxis(1, 0, 0, b.nose)), b.lift * m.scale, b.shift * m.scale]; }
