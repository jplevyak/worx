// ============================================================================
// draws the textures of the ground and of bark (world/ground.js): first height, gloss and colour, then slope and hollows from the height
// ============================================================================
import { GROUND, GROUND_PX, SLOPE } from '../world/ground.js';
import { W_TILE } from './wgsl.js';

const of = (k) => GROUND.map((d) => d[k].toFixed(4)).join(', ');
const VS = /*wgsl*/`
struct VG { @builtin(position) cp: vec4f, @location(0) @interpolate(flat) k: u32 };
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> VG { return VG(vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.), k); }
`;
export const W_MAKE = W_TILE + VS + /*wgsl*/`
struct Made { h: f32, gloss: f32, col: vec3f };
struct Cell { d1: f32, d2: f32, r: vec2f, id: vec3f, r2: vec2f }; // the nearest middle and the next, the way from it, three numbers of its own, and the way from the next
fn cells(p: vec2f, per: vec2f, k: f32) -> Cell {
  let i = floor(p); let f = p - i; var o = Cell(9., 9., vec2f(0.), vec3f(0.), vec2f(1.));
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) {
    let c = vec2f(f32(x), f32(y)); let w = i + c; let q = w - per * floor(w / per); let e = h33(vec3f(q, k)); let r = f - c - e.xy; let l = dot(r, r);
    if (l < o.d1) { o.d2 = o.d1; o.r2 = o.r; o.d1 = l; o.r = r; o.id = h33(vec3f(q.yx, k + 19.)); } else if (l < o.d2) { o.d2 = l; o.r2 = r; }
  } }
  o.d1 = sqrt(o.d1); o.d2 = sqrt(o.d2); return o;
}
// broken rock: flat faces that lean each its own way, flaked in places, a few long cracks, weathered over
fn rock(uv: vec2f) -> Made {
  let wa = vec2f(tf(uv, 3., 6), tf(uv + .37, 3., 6)) - .5; let wb = vec2f(tf(uv + .71, 11., 5), tf(uv + .13, 11., 5)) - .5;
  let wc = vec2f(tf(uv + .57, 40., 4), tf(uv + .07, 40., 4)) - .5; let u = uv + wa * .22 + wb * .05 + wc * .012;
  let a = cells(u * vec2f(3., 4.), vec2f(3., 4.), 1.); let b = cells(u * vec2f(7., 10.), vec2f(7., 10.), 2.); let c = cells((u + wb * .02) * vec2f(19., 26.), vec2f(19., 26.), 3.);
  let fa = a.id.x * .5 + dot(a.r, a.id.yz - .5) * 1.1; let fb = b.id.x * .6 + dot(b.r, b.id.yz - .5) * 1.3; let fc = c.id.x * .45 + dot(c.r, c.id.yz - .5) * 1.1;
  let worn = tf(uv + .5, 4., 7); let flake = ss(.46, .60, tf(uv + .23, 5., 5)); let grit = tf(uv, 60., 4); let mid = tf(uv + .9, 17., 6);
  let ca = (1. - ss(.0, .028, a.d2 - a.d1)) * ss(.55, .66, tf(uv + .61, 5., 3)); let cb = (1. - ss(.0, .04, b.d2 - b.d1)) * ss(.66, .74, tf(uv + .81, 6., 3));
  let ridge = 1. - abs(tf(u + .29, 6., 7) * 2. - 1.); let pit = ss(.62, .74, tf(uv + .47, 34., 4));
  let h = fa * .40 + fb * mix(.09, .20, flake) + fc * .12 * flake + (worn - .5) * .34 + (ridge - .8) * .30 + (mid - .5) * .22 + (grit - .5) * .07 - pit * .035 - ca * .13 - cb * .07 + .24;
  let stain = tf(uv * vec2f(1., 1.) + wa * .3 + .17, 4., 6); let warm = tf(uv + .43, 3., 6);
  var col = mix(vec3f(.80, .80, .82), vec3f(1.18, 1.04, .88), ss(.38, .62, warm)) * mix(.86, 1.12, b.id.y * .5 + a.id.y * .5);
  col = mix(col, vec3f(1.34, 1.27, 1.16) * mix(.92, 1.08, c.id.y), flake * ss(.35, .75, c.id.x) * .6); // where it broke lately it is pale
  col = mix(col, col * vec3f(.50, .47, .45), ss(.54, .70, stain) * .75);                            // water has run here
  col = mix(col, vec3f(1.08, 1.12, .90), ss(.66, .74, tf(uv + .33, 23., 4)) * .55);                // lichen
  col *= (.72 + .56 * mid) * (.80 + .40 * grit) * (1. - .5 * max(ca, cb * .8)) * (1. - .22 * pit) * (.72 + .36 * ss(.35, 1., ridge));
  return Made(h, .10 + .10 * ss(.5, .7, stain), col);
}
// sand: ripples that wander, fork and die away, grains of every shade, the heavy dark ones in the troughs, and here and there a pebble
fn sand(uv: vec2f) -> Made {
  let w = tf(uv, 3., 4) - .5; let w2 = tf(uv + .4, 9., 3) - .5; let ph = uv.y * 17. + uv.x * 2. + w * 4. + w2 * .45; let f = fract(ph);
  let crest = select((1. - f) / .36, f / .64, f < .64); let rp = crest * crest * (3. - 2. * crest); // long to windward, short to leeward
  let am = ss(.34, .64, tf(uv + .77, 3., 3)) * .8; let lump = tf(uv + .19, 8., 5);
  let px = floor(uv * ${GROUND_PX}.); let g1 = h33(vec3f(px, 5.)); let g2 = tn(uv * ${GROUND_PX / 2}., ${GROUND_PX / 2}.);
  var h = .30 + rp * .34 * am + (lump - .5) * .42 + (g2 - .5) * .035 + (g1.x - .5) * .02;
  var col = vec3f(1.) * (.88 + .24 * lump) * mix(1., .84 + .22 * rp, am) * (.86 + .28 * g2);
  col *= mix(vec3f(1.), select(vec3f(.52, .48, .46), select(vec3f(1.30, 1.27, 1.20), vec3f(1.18, .92, .78), g1.z > .6), g1.y > .5), step(.80, g1.x) * .75);
  var gloss = .06 + .22 * step(.985, g1.z); // a grain that glints
  let c = cells(uv * 21., vec2f(21.), 7.); let R = mix(.07, .20, c.id.y * c.id.y) * step(.955, c.id.x); let pa = c.id.z * 6.28; let e = length(vec2f(cos(pa) * c.r.x + sin(pa) * c.r.y, 1.4 * (cos(pa) * c.r.y - sin(pa) * c.r.x))) * (.8 + .4 * tf(uv, 50., 3)) / max(R, .001);
  if (e < 1.) { let d = sqrt(1. - e * e); h = max(h, h * .55 + .22 + d * R * 1.7); col = mix(vec3f(.62, .60, .60), vec3f(1.22, 1.14, 1.04), c.id.z) * (.85 + .3 * tf(uv, 90., 2)); gloss = .2; }
  else if (R > .0) { h -= .10 * ss(1.7, 1., e); col *= 1. - .16 * ss(1.6, 1., e); }
  return Made(h, gloss, col);
}
// one fallen thing: a its half length in cells, thin its width as a share of that. Returns how far up it, how far across, and whether at all
fn lies(p: vec2f, per: f32, k: f32, thin: vec2f, len: vec2f, best: ptr<function, vec4f>, id: ptr<function, vec3f>) {
  let i = floor(p); let f = p - i;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) {
    let c = vec2f(f32(x), f32(y)); let w = i + c; let q = w - per * floor(w / per); let e = h33(vec3f(q, k)); let e2 = h33(vec3f(q.yx, k + 31.));
    let an = e.z * 6.2832; let r = f - c - e.xy; let v = vec2f(cos(an) * r.x + sin(an) * r.y, cos(an) * r.y - sin(an) * r.x);
    let a = mix(len.x, len.y, e2.x); let s = v.x / a; if (abs(s) >= 1.) { continue; }
    let bend = (e2.y - .5) * .5 * a * (s * s - .3); let wd = a * mix(thin.x, thin.y, e2.z) * pow(1. - s * s, .75) * (1. - .28 * s); let t = (v.y - bend) / wd; if (abs(t) >= 1.) { continue; }
    let up = e.x * .6 + .4 * e2.y; if (up > (*best).w) { *best = vec4f(s, t, wd, up); *id = e2.zxy; }
  } }
}
// leaves, one over another, from the crumbled dark ones below to those just fallen
fn leaves(uv: vec2f) -> Made {
  let soil = tf(uv, 24., 6); let cr = cells(uv * 60., vec2f(60.), 3.); var h = soil * .22 + (1. - cr.d1) * .05; var col = vec3f(.46, .38, .31) * (.6 + .8 * soil) * (.75 + .5 * cr.id.x); var gloss = .04;
  for (var n = 0; n < 8; n++) {
    let k = f32(n); let per = 12. + f32(n % 3) * 2.; var b = vec4f(0., 0., 0., -1.); var id = vec3f(0.);
    lies(uv * per + k * .37, per, 40. + k, vec2f(.36, .52), vec2f(.30, .50), &b, &id); if (b.w < 0.) { continue; }
    let fresh = k / 7.; let curl = mix(.05, .16, id.y); let lev = .20 + .075 * k + .05 * b.w;
    let hn = lev + curl * b.y * b.y + (id.z - .5) * .16 * b.x - .025 * (1. - ss(.0, .10, abs(b.y))); // cupped, with a sunken rib
    if (hn < h) { continue; }
    let vein = ss(.75, 1., abs(fract((b.x + abs(b.y) * .45) * 5.) * 2. - 1.)) * .5; let rib = 1. - ss(.03, .10, abs(b.y));
    var c = mix(vec3f(.72, .56, .42), vec3f(1.42, 1.10, .72), id.x); c = mix(c, vec3f(1.05, .98, .84), step(.62, id.y) * .7); c = mix(c, vec3f(1.60, 1.0, .42), step(.90, id.z)); c = mix(c, vec3f(1.30, .68, .42), step(.955, id.x)); c = mix(c, vec3f(1.12, 1.16, .56), step(.965, id.y));
    let spot = ss(.60, .72, tf(uv + id.xy, 46., 3));
    h = hn; col = c * mix(.52, 1.12, fresh) * (.80 + .4 * tf(uv + id.yz, 30., 3)) * (1. + .22 * rib - .16 * vein) * (1. - .45 * spot * (1. - .5 * fresh)) * (1. - .28 * ss(.75, 1., abs(b.y))); gloss = mix(.05, .16, fresh * id.z);
  }
  return Made(h, gloss, col);
}
// needles of the great conifers, matted, with scales of cones and crumbs of bark
fn needles(uv: vec2f) -> Made {
  let soil = tf(uv, 20., 6); let cr = cells(uv * 44., vec2f(44.), 3.); var h = soil * .34 + (1. - cr.d1) * .07; var col = vec3f(.62, .50, .42) * (.55 + .85 * soil) * (.7 + .6 * cr.id.x); var gloss = .04; let clump = tf(uv + .3, 6., 4);
  for (var n = 0; n < 11; n++) {
    let k = f32(n); let bark = n == 4 || n == 7; let per = select(20. + f32(n % 4) * 3., 13., bark); var b = vec4f(0., 0., 0., -1.); var id = vec3f(0.);
    lies(uv * per + k * .37, per, 70. + k, select(vec2f(.045, .075), vec2f(.4, .7), bark), select(vec2f(.45, .85), vec2f(.10, .24), bark), &b, &id); if (b.w < 0. || (bark && id.x < .55)) { continue; }
    let hn = .26 + .045 * k + .10 * (clump - .5) + .05 * (1. - b.y * b.y) + (id.z - .5) * .14 * b.x; if (hn < h) { continue; }
    var c = mix(vec3f(.78, .55, .40), vec3f(1.55, 1.08, .74), id.x); c = mix(c, vec3f(1.2, 1.12, 1.), step(.8, id.y)); c = mix(c, vec3f(.85, 1.05, .5), step(.94, id.z)); if (bark) { c = vec3f(.85, .52, .40) * (.7 + .7 * tf(uv, 60., 3)); }
    h = hn; col = c * mix(.62, 1.15, k / 10.) * (1.06 - .3 * b.y * b.y); gloss = .07;
  }
  return Made(h, gloss, col);
}
// how far from the edge of a cell that is drawn out 1 / a times as long as wide, so that a gap is as narrow across as along
fn edge(c: Cell, a: f32) -> f32 { return (c.d2 - c.d1) / length(normalize(c.r2 - c.r + vec2f(.0001)) * vec2f(1., a)); }
// bark, up the tile. Of the great conifers: soft cords that part and join again, shredding into fibres, with deep furrows between
fn cords(uv: vec2f) -> Made {
  let wa = tf(uv, 3., 5) - .5; let wb = tf(uv * vec2f(3., 1.) + .3, 5., 4) - .5; let u = uv + vec2f(wa * .10 + wb * .022, wb * .05);
  let a = cells(u * vec2f(15., 4.), vec2f(15., 4.), 11.); let b = cells(u * vec2f(38., 7.), vec2f(38., 7.), 12.);
  let fib = tf(u * vec2f(14., 1.) + .19, 8., 5); let shred = tf(u * vec2f(30., 1.) + .61, 6., 3); let worn = tf(uv + .5, 4., 6);
  let ea = a.d2 - a.d1; let eb = b.d2 - b.d1; let ra = ss(.0, .42, ea); let rb = ss(.0, .35, eb); let top = ra * (.55 + .45 * a.id.x);
  let h = .05 + top * .50 + rb * .14 * (.4 + .6 * ra) + (fib - .5) * .42 * (.35 + .65 * ra) + (shred - .5) * .16 + (worn - .5) * .16 + .10;
  var col = mix(vec3f(.36, .28, .24), vec3f(1.12, 1.02, .96), ss(.05, .75, top + (rb - .5) * .25)) * (.62 + .76 * fib) * (.78 + .44 * shred);
  col = mix(col, vec3f(dot(col, vec3f(.36))) * vec3f(1.22, 1.20, 1.16), ss(.45, .7, worn) * ra * .55);   // greyed by the weather
  col = mix(col, col * vec3f(1.42, 1.02, .80), ss(.55, .72, tf(uv * vec2f(4., 1.) + .77, 5., 4)) * .7); // and fresh where a strip has gone
  return Made(h, .04, col * (.85 + .3 * b.id.y));
}
// of oaks, and most others: thick ridges that part and join, cracked across into blocks, flaking, with lichen on them
fn plates(uv: vec2f) -> Made {
  let wa = tf(uv, 4., 5) - .5; let wb = vec2f(tf(uv + .3, 14., 4), tf(uv + .8, 14., 4)) - .5; let wc = vec2f(tf(uv + .2, 45., 3), tf(uv + .6, 45., 3)) - .5; let u = uv + vec2f(wa * .11, 0.) + wb * vec2f(.035, .030) + wc * vec2f(.012, .010);
  let a = cells(u * vec2f(14., 4.), vec2f(14., 4.), 21.); let b = cells(u * vec2f(11., 19.), vec2f(11., 19.), 22.); let c = cells((u + wb * .02) * vec2f(44., 22.), vec2f(44., 22.), 23.);
  let fib = tf((uv + vec2f(wa * .11 + wb.x * .010, 0.)) * vec2f(9., 1.) + .19, 9., 4); let grit = tf(uv, 70., 3); let worn = tf(uv + .5, 5., 6); let ra = ss(.04, .50, edge(a, .30) + (fib - .5) * .30);
  let rb = mix(1., ss(.0, .13, edge(b, 1.15)), ss(.42, .56, tf(uv + .9, 7., 4))); let rc = ss(.0, .25, edge(c, .4)); // it does not crack across everywhere
  let h = .05 + ra * (.46 + .12 * a.id.x) + ra * (rb * .16 + (b.id.x - .5) * .12 + dot(b.r, b.id.yz - .5) * .16 + rc * .08 + (c.id.x - .5) * .08) + (fib - .5) * .40 + (grit - .5) * .10 + (worn - .5) * .16;
  var col = mix(vec3f(.36, .30, .25), vec3f(1.14, 1.08, 1.01), ss(.1, .9, ra)) * mix(.62, 1., rb) * mix(.86, 1., rc) * (.52 + .92 * fib) * (.72 + .56 * grit) * (.88 + .24 * b.id.y) * (.86 + .28 * c.id.y);
  col = mix(col, vec3f(1.10, .84, .62) * (.5 + 1. * fib), ss(.72, .86, c.id.z) * ra * .45);             // a flake off, brown beneath
  col = mix(col, vec3f(1.24, 1.34, 1.14) * (.6 + .8 * grit), ss(.58, .70, tf(uv + .33, 15., 5)) * ra * .5); // lichen
  return Made(h, .05, col);
}
struct Out { @location(0) col: vec4f, @location(1) hg: vec4f };
@fragment fn fs(i: VG) -> Out {
  let uv = i.cp.xy / ${GROUND_PX}.; var m: Made;
  switch i.k { case 0u: { m = rock(uv); } case 1u: { m = sand(uv); } case 2u: { m = leaves(uv); } case 3u: { m = needles(uv); } case 4u: { m = cords(uv); } default: { m = plates(uv); } }
  let h = clamp(m.h, 0., 1.); return Out(vec4f(clamp(m.col * .5, vec3f(0.), vec3f(1.)), h), vec4f(h, m.gloss, 0., 1.));
}
`;
export const W_SHAPE = VS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
const SIZE = array<f32, ${GROUND.length}>(${of('size')}); const DEEP = array<f32, ${GROUND.length}>(${of('deep')});
fn at(p: vec2i) -> f32 { return textureLoad(t, p & vec2i(${GROUND_PX - 1}), 0).r; }
@fragment fn fs(i: VG) -> @location(0) vec4f {
  let p = vec2i(i.cp.xy); let px = SIZE[i.k] / ${GROUND_PX}.; let deep = DEEP[i.k]; let h = at(p);
  let s = -vec2f(at(p + vec2i(1, 0)) - at(p - vec2i(1, 0)), at(p + vec2i(0, 1)) - at(p - vec2i(0, 1))) * deep / (2. * px);
  var shut = 0.; // how much of the sky what stands round about takes
  for (var a = 0; a < 12; a++) {
    let an = (f32(a) + .5) * .5236; let d = vec2f(cos(an), sin(an)); var top = 0.;
    for (var r = 0; r < 5; r++) { let q = ${(GROUND_PX / 512).toFixed(1)} * pow(1.9, f32(r)); top = max(top, (at(p + vec2i(round(d * q))) - h) * deep / (max(q, 1.) * px)); }
    shut += top / sqrt(1. + top * top);
  }
  return vec4f(clamp(s / ${2 * SLOPE}. + .5, vec2f(0.), vec2f(1.)), textureLoad(t, p, 0).g, clamp(1. - shut / 12. * 1.15, 0., 1.));
}
`;
