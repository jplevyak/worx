// ============================================================================
// shots in flight that glow, drip or trail, and what is left of them where they strike (game/shots.js)
// ============================================================================
// Each is one square facing you, stretched back along its path. a = its head, its radius; b = from its head back to the end of its tail, its look
// (GLOWS in game/shots.js; + 10 for the burst where it struck, whose b.x is how far through that is); c = colour, seed
import { S_B } from './wgsl.js';

export const SHOT_FLOATS = 12;
export const W_SHOT = S_B + /*wgsl*/`
struct TI { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
struct TO { @builtin(position) cp: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) @interpolate(flat) e: vec4f };
@vertex fn vsShot(@builtin(vertex_index) vi: u32, i: TI) -> TO {
  var o: TO; let v = i.a.xyz - g.cam.xyz; let d = length(v); let f = v / max(d, .01); let R = i.a.w; let burst = i.b.w > 9.5;
  let c = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.;
  let flat_ = i.b.xyz - f * dot(i.b.xyz, f); let far = select(length(flat_), 0., burst); let u = select(g.right.xyz, flat_ / max(far, 1e-4), far > .01); // how long its tail looks from here
  let s = cross(f, u); let big = select(1.6, 5., burst); let x = select(-R * big, far + R * big, c.x > 0.);
  o.cp = g.vp * vec4f(i.a.xyz + u * x + s * c.y * R * big, 1.);
  o.q = vec2f(x / R, c.y * big); o.c = i.c; o.e = vec4f(i.b.w, far / R, i.b.x, exp(-d * g.cM.w)); // look, how long the tail is in radii, how far through a burst is, haze
  return o;
}
fn wisp(p: vec2f) -> f32 { let a = sin(p.x * 2.1 + 1.7 * sin(p.y * 1.7)) * sin(p.y * 2.6 + 1.3 * sin(p.x * 1.3)); return .5 + .35 * a + .15 * sin(p.x * 5.3 + p.y * 4.1) * sin(p.y * 6.7 - p.x * 2.9); }
// q: from its head back along its tail, and across, in radii
@fragment fn fsShot(i: TO) -> @location(0) vec4f {
  let look = i32(i.e.x + .5); let t = g.cam.w; let sd = i.c.w; let q = i.q; let col = i.c.rgb; let far = max(i.e.y, .3);
  let k = sat(q.x / far); let r = length(vec2f(min(q.x, 0.) + max(q.x - far, 0.), q.y)); let hr = length(q); let ends = ss(1., .75, k) * step(q.x, far); let day = .25 + .75 * g.skyH.w;
  var L = vec3f(0.); var al = 0.;
  if (look >= 10) { // where it struck: a flash, and bits of it thrown out and falling
    let age = i.e.z; let kind = look - 10; let wet = kind == 2 || kind == 7; var bits = 0.;
    for (var n = 0; n < 11; n++) {
      let h = h22(vec2f(f32(n) * 1.31 + sd, sd * 3.7)); let an = f32(n) * 2.399 + h.x; let go = (1. - pow(1. - age, 2.4)) * (1.3 + 2.9 * h.y);
      let p = vec2f(cos(an), sin(an)) * go; let w = p - vec2f(0., 0.); let y = dot(vec2f(q.x, q.y) - w, vec2f(cos(an), sin(an))); let z = dot(q - w, vec2f(-sin(an), cos(an)));
      let len = select(.55 * (1. - age) + .08, .20, wet); bits = max(bits, ss(1., .3, length(vec2f(y / len, z / select(.09, .18, wet || kind == 5)))));
    }
    let fade = 1. - age * age; let ball = ss(2.6 * (1. - pow(1. - age, 3.)) + .4, 0., hr);
    if (kind == 6) { al = ball * fade * .8 * wisp(q * 1.6 + t); L = col * (bits + ball * .35 * wisp(q * 2. - t * 2.)) * fade; }
    else if (kind == 1) { let f = ball * (.4 + 1.1 * wisp(q * 1.5 + vec2f(sd, -t * 6.))) * (1. - age); L = vec3f(4., .3 + 1.6 * f, .05 + .5 * f * f) * f + vec3f(5., 1.8, .3) * bits * fade; al = ball * .35 * fade; }
    else if (wet) { al = bits * fade; L = col * bits * fade * day * .8 + col * ball * .25 * (1. - age); }
    else if (kind == 0 || kind == 8) { al = ball * .38 * fade * (.5 + wisp(q * 1.7 + sd)); L = vec3f(.30, .27, .23) * day * al + vec3f(5., 2.6, .8) * bits * pow(1. - age, 3.) * select(0., 1., kind == 0); }
    else { L = col * (bits * 1.6 + ball * pow(1. - age, 3.)) * fade; }
    return vec4f(L * i.e.w, sat(al) * i.e.w);
  }
  if (look == 0) { // a slug: a short bright streak
    let w = .55 * (1. - k * .85); L = col * (ss(w, 0., abs(q.y)) * pow(1. - k, 1.5) * step(0., q.x) + ss(.8, 0., hr)) * ends;
  } else if (look == 1) { // fire: a ball of it, its tail torn into tongues, and embers left behind
    let n = wisp(vec2f(q.x * 1.1 - t * 17., q.y * 2.3 + sd)) * .6 + wisp(vec2f(q.x * 2.3 - t * 25., q.y * 4.1 - sd)) * .4;
    let m = sat((1.15 - k * .95) - max(r, abs(q.y)) - (1. - n) * (.35 + 1.1 * k)) * ends; let h = sat(m * 1.9);
    L = vec3f(1., .07 + .5 * h * h, .006 + .22 * h * h * h) * mix(.3, 7., h * h) * ss(0., .12, m); al = ss(0., .35, m) * .7;
    for (var n1 = 0; n1 < 6; n1++) { let e = h22(vec2f(f32(n1) * 2.7, sd)); let x = fract(e.x + t * (.9 + e.y)); let p = vec2f(x * far, (e.y - .5) * 2.2 * x + .2 * sin(t * 9. + e.x * 20.)); L += vec3f(6., 1.9, .25) * ss(.11, .02, length(q - p)) * (1. - x); }
  } else if (look == 2) { // venom: a glob that wobbles, and drips
    let an = atan2(q.y, q.x); let R = .95 + .10 * sin(an * 3. + t * 13. + sd) + .07 * sin(an * 5. - t * 17.); var d = hr - R; var c2 = q;
    for (var n = 1; n < 4; n++) { let x = fract(f32(n) * .333 + t * 1.3 + sd); let p = vec2f(x * far, .25 * sin(f32(n) * 4. + t * 5.)); let b = length(q - p) - .42 * (1. - x); let h = sat(.5 + .5 * (d - b) / .4); d = mix(d, b, h) - .4 * h * (1. - h); }
    al = ss(.08, -.06, d) * .92; let in_ = sat(-d); let shine = ss(.30, .08, length(q - vec2f(-.30, -.34)));
    L = al * (col * (.35 + .5 * day) * (.45 + .75 * ss(.8, .0, in_)) + vec3f(.9, 1., .8) * shine * day) + col * .10 * ss(1.6, .6, r);
  } else if (look == 3) { // electric: a jagged line that will not keep still
    let tick = floor(t * 24.) + sd * 7.; let x = q.x * 1.25; let j = floor(x); let f = fract(x);
    let y = mix(hs(j + tick), hs(j + 1. + tick), f) - .5; let y2 = mix(hs(j * 1.7 + tick + 9.), hs((j + 1.) * 1.7 + tick + 9.), f) - .5; let keep = ss(0., .8, q.x) * step(0., q.x);
    let a = abs(q.y - y * 1.7 * keep); let b = abs(q.y - y2 * 2.6 * keep);
    L = (col * (.10 / (a + .035)) * .55 + vec3f(3.) * ss(.09, .0, a) + col * ss(.06, .0, b) * 1.3) * ss(1.5, .7, abs(q.y)) * ends * step(-.1, q.x) * (1. - .7 * k) + (col * 1.6 + 1.2) * ss(.75, 0., hr);
  } else if (look == 4) { // light: one straight beam
    let a = abs(q.y); L = (col * ss(1.3, 0., a) * .4 + (col + 1.5) * ss(.30, .08, a)) * ends * (1. - k) * step(0., q.x) + (col + 1.) * ss(.6, 0., hr);
  } else if (look == 5) { // ice: a long shard turning about its length, and frost behind it
    let a = t * 9. + sd; let x = q.x - .1; let w = .52 * select(1. - x / 1.4, 1. + x / 1.0, x < 0.); let e = w - abs(q.y); let face = q.y / max(w, .01); let edge = sin(a) * .8;
    let lit = select(.45, 1., face > edge) * (.75 + .25 * sin(a * 2.)); al = ss(0., .05, e) * .9;
    L = al * (col * lit * (.3 + .7 * day) + vec3f(1.3) * ss(.10, .0, abs(face - edge)) * .6);
    let fr = ss(.7, 0., abs(q.y)) * (1. - k) * ends * step(0., q.x) * wisp(vec2f(q.x * 2. - t * 11., q.y * 5.)); L += col * fr * .30; al = max(al, fr * .2);
  } else if (look == 6) { // the dark: a hole with a burning rim, and what it drags behind it
    let n = wisp(vec2f(q.x * 1.3 - t * 9., q.y * 2.4 + sd)); let core = ss(.80, .55, hr); let rim = ss(.30, 0., abs(hr - .82)); let tail = sat(1.1 - k - abs(q.y) * (1. + .6 * k) - (1. - n) * .9) * ends * step(0., q.x);
    al = max(core, tail * .75); L = col * (rim * 1.7 + tail * (1. - core) * .9 + .12 * ss(1.5, .8, hr)) * (1. - core);
  } else { // smoke, behind a shell
    let n = wisp(vec2f(q.x * 1.1 - t * 8., q.y * 2. + sd)); al = sat(((.6 + .9 * k) - abs(q.y)) * 1.6) * (.35 + .9 * n) * ends * (1. - k) * step(0., q.x); L = vec3f(.34, .33, .32) * day * al + vec3f(3., 1.1, .2) * ss(.5, 0., length(q - vec2f(.3, 0.)));
  }
  return vec4f(L * i.e.w, sat(al) * i.e.w);
}
`;
