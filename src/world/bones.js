// ============================================================================
// bones: the castaway who was here before you, slumped against a driftwood log with an open journal by one hand
// ============================================================================
// +z is the way the feet point, y = 0 the sand. Bone is aux 0.3 (deep in a hollow) to 1 (open to the sky), drawn by wgsl.js as material 16
// with BONE for its seed. Wood, rags and rope are marked as in carpentry.js
import { Mesh, PI, TAU, abs, clamp, cos, hypot, max, min, mix, rseed, sin, surfaceNetsAll } from '../engine/math.js';
import { BOARD, CLOTH, POLE, ROPE, log, partCode } from './carpentry.js';
import { bend, block, plate, rod } from './shapes.js';

export const BONE = 0.85;
const CREAM = partCode(CLOTH, 0), RED = partCode(CLOTH, 1), BLUE = partCode(CLOTH, 2);
const add = (p, d, k = 1) => p.map((v, i) => v + d[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), unit = (v) => { const l = hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// distances, for what is sculpted. smin joins two softly, carve takes one out of another
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, carve = (a, b, k) => -smin(-a, b, k);
const egg = (p, c, r) => { const q = [0, 1, 2].map((i) => (p[i] - c[i]) / r[i]), l = hypot(...q), g = hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]); return g > 0 ? l * (l - 1) / g : -min(...r); };
const stick = (p, a, b, r0, r1 = r0) => { const d = sub(b, a), q = sub(p, a), t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), 0, 1); return hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) - mix(r0, r1, t); };

// the surface of D between lo and hi, set down by put. Hollows are darker: what room there is in front of the surface
function sculpt(m, D, lo, hi, cell, put, pit = () => 1) {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell)), G = new Float32Array(nx * ny * nz), at = (x, y, z) => [lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell];
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
    G[o] = -D(at(i, j, k)); for (let q = Math.floor((abs(G[o]) / cell - 2) / 2); q > 0 && i < nx - 1; q--) { i++; o++; G[o] = G[o - 1]; } // far from the surface: skip ahead
  }
  const { pos, idx, nv, ni } = surfaceNetsAll(G, nx, ny, nz), first = m.p.length / 3, e = cell * 0.3;
  for (let v = 0; v < nv; v++) {
    let p = at(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); const d = D(p), n = unit([0, 1, 2].map((i) => { const q = [...p]; q[i] += e; return D(q) - d; }));
    p = add(p, n, -clamp(d, -cell, cell)); m.v(...put(p), clamp(0.3 + 0.7 * (0.5 * D(add(p, n, 0.012)) / 0.012 + 0.5 * D(add(p, n, 0.035)) / 0.035) * pit(p), 0.3, 1));
  }
  for (let i = 0; i < ni; i += 3) m.tri(first + idx[i], first + idx[i + 1], first + idx[i + 2]);
}

// a skull looking along z, the middle of its brain case at 0. x is taken as |x|: both sides are alike
function skull([x0, y, z]) {
  const x = abs(x0), p = [x, y, z];
  let d = egg(p, [0, 0.022, -0.018], [0.072, 0.071, 0.090]); d = smin(d, egg(p, [0, 0.012, 0.030], [0.056, 0.052, 0.050]), 0.03);
  d = smin(d, stick(p, [0, 0.006, 0.071], [0.036, 0.004, 0.062], 0.010, 0.009), 0.016); // the brow
  d = smin(d, stick(p, [0, -0.044, 0.052], [0, -0.062, 0.056], 0.027, 0.022), 0.022); // the upper jaw
  d = smin(d, stick(p, [0, -0.008, 0.074], [0, -0.024, 0.084], 0.0065, 0.005), 0.008); // the bridge of the nose
  d = smin(d, stick(p, [0.030, -0.040, 0.062], [0.053, -0.030, 0.044], 0.010, 0.0095), 0.012); // cheeks, and the arch back from them
  d = smin(d, stick(p, [0.053, -0.030, 0.044], [0.066, -0.024, -0.004], 0.0065, 0.005), 0.007); d = smin(d, stick(p, [0.050, 0.000, 0.055], [0.053, -0.028, 0.046], 0.006, 0.007), 0.006);
  d = smin(d, stick(p, [0.052, -0.044, -0.030], [0.050, -0.058, -0.026], 0.012, 0.007), 0.012); // the knob behind the ear
  d = carve(d, egg(p, [0.030, -0.015, 0.079], [0.0185, 0.0165, 0.034]), 0.006); // eyes
  d = carve(d, egg(p, [0.004, -0.036, 0.090], [0.0075, 0.0135, 0.026]), 0.004); // nose
  d = carve(d, egg(p, [0.078, 0.000, 0.034], [0.016, 0.026, 0.028]), 0.014); // temples
  return d;
}
const sockets = ([x, y, z]) => (z < 0.074 && z > 0.03 && min(egg([abs(x), y, z], [0.030, -0.015, 0.079], [0.0185, 0.0165, 0.034]), egg([abs(x), y, z], [0.004, -0.036, 0.090], [0.0075, 0.0135, 0.026])) < 0.003 ? 0.35 : 1);
function jaw([x0, y, z]) {
  const p = [abs(x0), y, z]; let d = smin(stick(p, [0, -0.108, 0.058], [0.026, -0.106, 0.045], 0.0125, 0.0105), stick(p, [0.026, -0.106, 0.045], [0.050, -0.088, -0.004], 0.0105, 0.0085), 0.010);
  d = smin(d, stick(p, [0.050, -0.088, -0.004], [0.055, -0.036, -0.010], 0.0095, 0.0055), 0.012); return smin(d, stick(p, [0, -0.116, 0.064], [0.010, -0.115, 0.062], 0.007), 0.010);
}
// the hips from inside a bowl: two flaring wings, the ring below them and the wedge of the back
function hips([x0, y, z]) {
  const x = abs(x0), p = [x, y, z]; let d = egg(p, [0.082, 0.062, -0.012], [0.058, 0.074, 0.060]); d = carve(d, egg(p, [0.048, 0.090, 0.028], [0.062, 0.088, 0.066]), 0.010); // a wing, scooped out
  d = smin(d, stick(p, [0.096, 0.004, 0.012], [0.050, -0.024, 0.058], 0.024, 0.012), 0.016); d = smin(d, stick(p, [0.050, -0.024, 0.058], [0, -0.022, 0.068], 0.012, 0.013), 0.010);
  d = smin(d, stick(p, [0.090, -0.004, 0.002], [0.062, -0.060, 0.000], 0.020, 0.016), 0.014); d = smin(d, stick(p, [0.062, -0.060, 0.000], [0.046, -0.028, 0.052], 0.013, 0.010), 0.010);
  return smin(d, egg(p, [0, 0.044, -0.056], [0.046, 0.062, 0.020]), 0.014);
}

// one long bone from a to b: thin in the middle, a knuckle at each end
const SHAFT = [[0, 0.25], [0.012, 1.15], [0.045, 1.6], [0.09, 1.45], [0.17, 1.0], [0.32, 0.86], [0.5, 0.82], [0.68, 0.87], [0.83, 1.05], [0.91, 1.5], [0.955, 1.65], [0.988, 1.2], [1, 0.25]];
const SMALL = [[0, 0.3], [0.05, 1.35], [0.2, 1.0], [0.5, 0.8], [0.82, 1.0], [0.95, 1.3], [1, 0.3]]; // the same for a finger
const long = (m, a, b, r, { bow = [0, 0, 0], sides = 9, aux = 0.92, form = SHAFT } = {}) => m.tube(form.map(([t]) => add(lerp(a, b, t), bow, sin(t * PI))), (k) => r * form[k][1], sides, true, () => aux);
const ball = (m, c, r, aux = 0.9) => { const p = [c[0], c[1], c[2]]; m.tube([-1, -0.9, -0.55, 0, 0.55, 0.9, 1].map((t) => add(p, [0, r * t, 0])), (k) => r * [0.05, 0.45, 0.84, 1, 0.84, 0.45, 0.05][k], 8, true, () => aux); };
// a hand or a foot: rays from the wrist, each of so many bones, spread across `side` and bent towards `down`
function rays(m, at, fwd, side, down, list) {
  for (const [u, spread, lens, r, curl] of list) {
    let p = add(add(at, side, u), fwd, 0.012), a = curl[0]; const f = unit(add(fwd, side, spread));
    lens.forEach((l, k) => { a += k ? curl[k] : 0; const q = add(add(p, f, l * cos(a)), down, l * sin(a)); long(m, p, q, r * (1 - 0.13 * k), { sides: 5, aux: 0.9, form: SMALL }); p = add(q, sub(q, p), 0.04); });
  }
}
const FINGERS = (c) => [[-0.024, -0.62, [0.040, 0.030, 0.024], 0.0050, [0.1, 0.2, 0.3]], [-0.015, -0.16, [0.062, 0.038, 0.022, 0.016], 0.0046, c], [-0.004, -0.02, [0.060, 0.042, 0.026, 0.017], 0.0046, c], [0.007, 0.12, [0.055, 0.038, 0.024, 0.016], 0.0043, c], [0.017, 0.28, [0.050, 0.030, 0.018, 0.015], 0.0040, c]];
const TOES = [[-0.020, -0.10, [0.066, 0.034, 0.024], 0.0080, [0.1, -0.1, 0.25]], [-0.007, -0.03, [0.074, 0.026, 0.013], 0.0052, [0.1, 0.1, 0.4]], [0.004, 0.04, [0.070, 0.023, 0.012], 0.0048, [0.12, 0.15, 0.4]], [0.014, 0.12, [0.066, 0.020, 0.011], 0.0046, [0.14, 0.2, 0.4]], [0.024, 0.20, [0.060, 0.017, 0.010], 0.0046, [0.16, 0.2, 0.4]]];

// a leg of a pair of torn breeches, fallen in on the bone: from a to b, its end in tatters
function rag(m, a, b, w, h, aux) {
  const d = sub(b, a), t = unit(d), s = unit(cross([0, 1, 0], t)), u = cross(t, s), R = 7, K = 26, rows = [];
  for (const inside of [0, 1]) { rows.length = 0;
    for (let i = 0; i < R; i++) rows.push(Array.from({ length: K }, (_, k) => {
      const an = k / K * TAU, f = i / (R - 1), end = i === R - 1 ? 0.07 * sin(an * 5 + 1) + 0.09 * sin(an * 11) - 0.05 : 0, fold = 1 + 0.10 * sin(an * 4 + f * 5) + 0.06 * sin(an * 9 - f * 7) - inside * 0.05, c = add(a, d, f + end);
      return m.v(...add(add(c, s, cos(an) * w * fold * (1 - 0.12 * f)), u, (sin(an) * (sin(an) > 0 ? 0.75 : 1) - 0.1) * h * fold), aux);
    }));
    for (let i = 0; i < R - 1; i++) for (let k = 0; k < K; k++) { const n = (k + 1) % K, q = [rows[i][k], rows[i][n], rows[i + 1][n], rows[i + 1][k]]; m.quad(...(inside ? q : q.reverse())); }
  }
}

export function meshSkeleton() {
  const m = new Mesh(); rseed(7311);
  // back and neck: each bone of it with its spines
  const BACK = bend([[0, 0.175, -0.085], [0, 0.29, -0.075], [0.005, 0.42, -0.115], [0.012, 0.545, -0.135], [0.022, 0.65, -0.115], [0.034, 0.735, -0.062]], 8), spine = (t) => { const f = clamp(t, 0, 1) * (BACK.length - 1), i = min(Math.floor(f), BACK.length - 2); return lerp(BACK[i], BACK[i + 1], f - i); };
  const N = 23; for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, c = spine(t), up = unit(sub(spine(t + 0.02), spine(t - 0.02))), r = mix(0.024, 0.0135, t), h = 0.36 * 0.6 / N * 1.05, back = unit(cross([1, 0, 0], up)).map((v) => v * (cross([1, 0, 0], up)[2] < 0 ? 1 : -1));
    m.tube([-1, -0.96, -0.7, 0, 0.7, 0.96, 1].map((k) => add(c, up, h * k)), (k) => r * [0.1, 0.92, 1, 0.84, 1, 0.92, 0.1][k], 10, true, () => 0.84);
    m.tube([add(c, back, r * 0.7), add(add(c, back, r * 1.5), up, -0.004), add(add(c, back, r * 1.5 + mix(0.022, 0.010, t)), up, -0.016)], (k) => [0.008, 0.006, 0.0035][k], 6, true, () => 0.88);
    for (const s of [-1, 1]) m.tube([add(c, back, r * 0.8), add(add(c, back, r * 1.1), [s, 0, 0], r * 1.1), add(add(c, back, r * 1.2), [s, 0.1, 0], r * 1.1 + 0.012)], (k) => [0.007, 0.005, 0.0035][k], 5, true, () => 0.86);
  }
  // the cage of the ribs. The lowest are short; one on the right has snapped and one has gone
  const T = (i) => 0.80 - i * 0.047, front = (i) => lerp([0.018, 0.590, 0.012], [0.008, 0.435, 0.052], min(i / 6.5, 1));
  for (let i = 0; i < 11; i++) for (const s of [-1, 1]) {
    if (s > 0 && i === 7) continue;
    const b = spine(T(i)), w = [0.062, 0.088, 0.106, 0.119, 0.128, 0.133, 0.135, 0.132, 0.124, 0.112, 0.092][i], f = front(i), D = f[2] - b[2] + 0.004, drop = 0.03 + i * 0.006, x = b[0];
    const run = [[x + s * 0.012, b[1], b[2] - 0.012], [x + s * w * 0.46, b[1] + 0.004, b[2] - 0.034], [x + s * w * 0.92, b[1] - drop * 0.3, b[2] + D * 0.16], [x + s * w, b[1] - drop * 0.72, b[2] + D * 0.50], [x + s * w * 0.78, b[1] - drop * 1.1, b[2] + D * 0.83]];
    if (i < 7) run.push([mix(x + s * w * 0.4, f[0] + s * 0.02, 0.4), mix(b[1] - drop, f[1], 0.6), b[2] + D * 0.98], [f[0] + s * 0.014, f[1], f[2]]); else if (i > 8) run.pop();
    if (s > 0 && i === 5) run.length = 4;
    const p = bend(run, 3); m.tube(p, (k) => (k === 0 ? 0.004 : k === p.length - 1 ? 0.0045 : 0.0066 + 0.0014 * sin(k / p.length * PI)), 6, true, () => 0.93);
  }
  sculpt(m, (p) => smin(smin(egg(p, [0.018, 0.584, 0.014], [0.026, 0.026, 0.010]), egg(p, [0.013, 0.512, 0.035], [0.018, 0.058, 0.009]), 0.012), stick(p, [0.009, 0.455, 0.048], [0.008, 0.432, 0.050], 0.007, 0.004), 0.010), [-0.014, 0.420, -0.002], [0.050, 0.616, 0.062], 0.0066, (p) => p); // the breastbone
  for (const s of [-1, 1]) {
    m.tube(bend([[0.018 + s * 0.020, 0.598, 0.014], [0.02 + s * 0.075, 0.622, 0.018], [0.02 + s * 0.125, 0.640, -0.036], [0.014 + s * 0.160, 0.630, -0.066]], 4), (k) => (k ? 0.0075 : 0.011), 7, true, () => 0.95); // collar bones
    const at = (a, b, t) => [0.012 + s * (0.062 + a), 0.480 + b, -0.158 - 0.05 * (a - 0.05) * -4 * 0.5 + b * 0.16 + t]; // shoulder blades
    plate(m, [[0.010, -0.005], [0.030, 0.0], [0.085, 0.105], [0.100, 0.135], [0.070, 0.145], [0.012, 0.150], [0.0, 0.110]], 0.007, at, 0.88, 0.96); m.tube([at(0.004, 0.112, -0.004), at(0.06, 0.140, -0.012), at(0.098, 0.152, 0.000)], (k) => [0.004, 0.006, 0.007][k], 6, true, () => 0.9);
  }
  // hips, and both legs thrown out in front: one straight, one fallen aside
  sculpt(m, hips, [-0.165, -0.095, -0.095], [0.165, 0.155, 0.095], 0.0095, (p) => [p[0], p[1] + 0.112, p[2] - 0.03]);
  const leg = (hip, knee, ankle, toe, top, bow) => {
    const out = unit(cross(sub(knee, hip), [0, 1, 0])), k2 = add(knee, unit(sub(ankle, knee)), 0.021); ball(m, hip, 0.022, 0.86); long(m, add(hip, [0, 0, 0.012]), knee, 0.0150, { bow, sides: 10 }); ball(m, add(knee, top, 0.030), 0.018, 0.95);
    long(m, k2, ankle, 0.0128, { sides: 9 }); long(m, add(k2, out, 0.026), add(ankle, out, 0.019), 0.0064, { sides: 6, aux: 0.88 });
    const f = unit(toe), s = unit(cross(f, unit(sub(ankle, knee)))), heel = add(ankle, unit(sub(ankle, knee)), 0.026); ball(m, heel, 0.019); ball(m, add(heel, f, -0.026), 0.017); ball(m, add(heel, f, 0.026), 0.016);
    rays(m, add(heel, f, 0.036), f, s, unit(sub(ankle, knee)), TOES);
  };
  leg([0.097, 0.116, -0.018], [0.170, 0.110, 0.415], [0.215, 0.050, 0.800], [0.30, 0.90, 0.16], [0, 1, 0.1], [0, 0.012, 0]);
  leg([-0.097, 0.116, -0.018], [-0.350, 0.085, 0.330], [-0.105, 0.045, 0.640], [0.62, 0.06, 0.75], [-0.5, 0.8, 0.3], [0, 0.012, 0]);
  // arms: one hand in the lap, the other palm down by the journal
  const arm = (sh, el, wr, fwd, side, down, curl) => {
    ball(m, sh, 0.0205, 0.93); long(m, sh, el, 0.0115, { sides: 9 }); const a = unit(sub(wr, el)), s = unit(side), e = add(el, a, 0.020); long(m, add(e, s, 0.010), add(wr, s, 0.011), 0.0070, { sides: 7, bow: s.map((v) => v * 0.007) }); long(m, add(e, s, -0.010), add(wr, s, -0.011), 0.0068, { sides: 7, bow: s.map((v) => v * -0.006) });
    const f = unit(fwd), h = add(wr, f, 0.014); for (const [u, v] of [[-0.014, 0], [0, 0.002], [0.013, 0], [-0.008, 0.013], [0.006, 0.014]]) ball(m, add(add(h, s, u), f, v), 0.0085, 0.86); rays(m, add(h, f, 0.012), f, s, unit(down), FINGERS(curl));
  };
  arm([0.182, 0.606, -0.072], [0.288, 0.338, -0.010], [0.352, 0.100, 0.085], [0.42, -0.32, 0.72], [0.86, 0, -0.5], [0, -1, 0], [0.02, -0.18, 0.18, 0.2]);
  arm([-0.158, 0.606, -0.072], [-0.262, 0.342, 0.020], [-0.112, 0.205, 0.190], [0.45, -0.22, 0.86], [-0.88, 0, 0.45], [0, -1, 0], [0.1, 0.3, 0.45, 0.4]);
  // the head has sunk forward and to one side
  { const a = 0.16, b = -0.22, c = 0.22, put = ([x, y, z]) => { const x1 = x * cos(b) - y * sin(b), y1 = x * sin(b) + y * cos(b), y2 = y1 * cos(a) - z * sin(a), z2 = y1 * sin(a) + z * cos(a); return [0.050 + x1 * cos(c) + z2 * sin(c), 0.812 + y2, -0.030 - x1 * sin(c) + z2 * cos(c)]; };
    sculpt(m, skull, [-0.084, -0.098, -0.120], [0.084, 0.104, 0.104], 0.0054, put, sockets); sculpt(m, jaw, [-0.072, -0.134, -0.028], [0.072, -0.022, 0.082], 0.0050, put);
    for (const [y, dy, r, n, gone] of [[-0.080, -0.007, 0.0245, 12, 3], [-0.094, 0.0065, 0.0225, 12, 8]]) for (let k = 0; k < n; k++) { if (k === gone) continue; const t = (k + 0.5) / n * 2 - 1, an = t * 1.35, x = sin(an) * r, z = 0.044 + cos(an) * r * 1.15 - (dy > 0 ? 0.003 : 0), w = 0.0027; m.tube([put([x, y - dy, z]), put([x, y, z]), put([x, y + dy * 0.75, z]), put([x, y + dy * 0.9, z])], (q) => [w * 0.7, w * 1.15, w * 1.1, w * 0.5][q], 6, true, () => 1); }
  }
  // breeches in rags, tied with a cord, and what is left of a shirt over one shoulder
  rag(m, [0.085, 0.118, -0.030], [0.150, 0.112, 0.300], 0.066, 0.050, BLUE); rag(m, [-0.085, 0.116, -0.030], [-0.262, 0.100, 0.215], 0.066, 0.050, BLUE);
  { const K = 40, ring = (y, r, f) => Array.from({ length: K }, (_, k) => { const an = k / K * TAU, q = r * (1 + 0.05 * sin(an * 7 + y * 30)); return m.v(cos(an) * 0.150 * q, y + f * (0.012 * sin(an * 5) + 0.010 * sin(an * 9 + 1)), -0.034 + sin(an) * 0.098 * q, BLUE); });
    for (const inside of [0, 1]) { const rows = [ring(0.060, 1.04 - inside * 0.03, 0), ring(0.105, 1.10 - inside * 0.03, 0.2), ring(0.150, 1.02 - inside * 0.03, 0.4), ring(0.182, 1.04 - inside * 0.03, 1)]; for (let i = 0; i < 3; i++) for (let k = 0; k < K; k++) { const n = (k + 1) % K, q = [rows[i][k], rows[i][n], rows[i + 1][n], rows[i + 1][k]]; m.quad(...(inside ? q : q.reverse())); } }
    m.tube(Array.from({ length: 33 }, (_, k) => { const an = k / 32 * TAU + PI / 2; return [cos(an) * 0.158, 0.160 + 0.004 * sin(an * 3), -0.034 + sin(an) * 0.106]; }), () => 0.007, 6, true, () => partCode(ROPE, 0)); for (const s of [-1, 1]) m.tube([[0, 0.160, 0.074], [s * 0.022, 0.140, 0.092], [s * 0.030, 0.100, 0.100]], () => 0.005, 5, true, () => partCode(ROPE, 1)); }
  // the journal, open on the sand, a pencil in its fold
  { const c = [0.545, 0.030, 0.300], yaw = 0.5, P = (x, y, z) => [c[0] + x * cos(yaw) + z * sin(yaw), c[1] + y, c[2] - x * sin(yaw) + z * cos(yaw)];
    for (const s of [-1, 1]) {
      block(m, P(s * 0.082, 0.000, 0), [0.080, 0.0045, 0.116], RED, { yaw, bev: 0.002 });
      for (const [top, wide, n] of [[0.026, 0.150, 0], [0.031, 0.142, 1]]) { // the leaves, arched from the fold
        const at = (u, v) => P(s * (0.003 + u * wide), 0.006 + (top - 0.006) * (0.35 + 0.65 * sin(min(u * 2.1, 1.25))) * (1 - 0.42 * u * u) + (n && u > 0.8 ? 0.010 * (u - 0.8) * 5 * (v > 0 ? 1 : 0.2) : 0), v * (0.107 - n * 0.004)), U = 8, g = [];
        for (let i = 0; i <= U; i++) g.push([m.v(...at(i / U, -1), CREAM), m.v(...at(i / U, 1), CREAM)]);
        for (let i = 0; i < U; i++) { const q = [g[i][0], g[i][1], g[i + 1][1], g[i + 1][0]]; m.quad(...(s > 0 ? q : q.reverse())); }
        for (const v of [-1, 1]) { const e = Array.from({ length: U + 1 }, (_, i) => { const p = at(i / U, v); return [m.v(...p, CREAM), m.v(p[0], c[1] + 0.004, p[2], CREAM)]; }); for (let i = 0; i < U; i++) { const q = [e[i][0], e[i + 1][0], e[i + 1][1], e[i][1]]; m.quad(...(s * v > 0 ? q : q.reverse())); } }
        const o = [-1, 1].map((v) => { const p = at(1, v); return [m.v(...p, CREAM), m.v(p[0], c[1] + 0.004, p[2], CREAM)]; }), q = [o[0][0], o[1][0], o[1][1], o[0][1]]; m.quad(...(s > 0 ? q : q.reverse()));
      }
    }
    rod(m, P(0.02, 0.036, -0.07), P(0.055, 0.037, 0.06), 0.0042, partCode(BOARD, 2), { sides: 6 }); }
  // the log at its back
  log(m, [-0.80, 0.115, -0.36], [0.74, 0.150, -0.30], 0.165, 0, { part: POLE, sides: 16, rings: 9, rough: 0.10, bow: 0.016, taper: 0.22 }); log(m, [0.34, 0.24, -0.34], [0.46, 0.50, -0.42], 0.040, 1, { part: POLE, sides: 8, rings: 4, rough: 0.12, taper: 0.45 });
  return m;
}
