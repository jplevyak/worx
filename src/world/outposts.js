// ============================================================================
// The outposts of the third ring: where they lie, what stands in them and how solid it is. Found from the land alone, so the game and those who make its chunks agree.
// Each is a small city to the rest of the game (cities.js, game/conquest.js): it has parts, a ward with its guards, and a gate; but the land under it is left as it was
// ============================================================================
import { abs, floor, hypot, max, min } from '../engine/math.js';
import { HALF, KINDS, allCities, outOf } from './cities.js';
import { getDungeonSites } from './dungeons.js';
import { outcropsNear } from './outcrops.js';
import { allPlaces } from './places.js';
import { onRoad, roadOf } from './roads.js';
import { RING_R } from './rings.js';
import { SHORES, hash2u, landH, rawH } from './terrain.js';
import { isWet } from './water.js';

export const MANY = 24, REACH = 24; // of one people; how much ground one takes up, from its middle
const GRID = 440, SAMPLE = 560; // squares looked at for a site, and those the walk from which is to be made shorter

const { bunk, crates, lamp, barrier, beacon, mirror, lantern, eye, tomb, graves, sarcophagus, soullamp, stele, column, obelisk, deadgate, spring, hearttree, knot, deck, stall, bloom } = KINDS;
// the relay tower: a needle that leans, within a square stair of six flights that climbs to a platform. Shared with its mesh
export const NEEDLE = { lean: 0.105, high: 45, step: 3, flights: 6, in: 4.1, out: 6.3, deck: 18, body: [[-4, 5, 3.4], [5, 11, 2.9], [11, 17.6, 2.4], [17.6, 23, 1.9], [23, 30, 1.5], [30, 38, 1.1], [38, 45, 0.6]] };
export const CORNERS = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; // where each flight ends, one side after another
// ramps: [x0, x1, y0, y1, z0, z1, way, whether solid to the ground]: way 1 to 4: rises along +z, +x, -z, -x
const { in: I, out: E, deck: D } = NEEDLE, SIDES = [[-I, I, I, E, 2], [I, E, -I, I, 3], [-I, I, -E, -I, 4], [-E, -I, -I, I, 1]];
export const FLIGHTS = Array.from({ length: NEEDLE.flights }, (_, k) => { const [a, b, c, d, way] = SIDES[k % 4]; return [a, b, k * 3, k * 3 + 3, c, d, way]; });
// something to hide behind half way up each flight, on its outer edge
export const SCREENS = FLIGHTS.map(([, , y], k) => { const s = k % 4, a = [-1.5, 1.5], b = s === 0 || s === 1 ? [E - 0.12, E + 0.12] : [-E - 0.12, -E + 0.12]; return s % 2 ? [...b, y + 0.9, y + 3.7, ...a] : [...a, y + 0.9, y + 3.7, ...b]; });
export const RAILS = [[-E, E, D, D + 1.1, -E, -E + 0.25], [-E, -E + 0.25, D, D + 1.1, -E, E], [-E, E, D, D + 1.1, E - 0.25, E], [E - 0.25, E, D, D + 1.1, I, E], [E - 0.25, E, D, D + 1.1, -E, -I], [I - 0.25, I, D, D + 1.1, -I, I], [I, E, D, D + 1.1, I, I + 0.25],
  ...FLIGHTS.slice(0, -1).flatMap((_, k) => { const [a, b] = CORNERS[k % 4], y = k * 3 + 3, o = (s) => (s > 0 ? [E - 0.2, E] : [-E, -E + 0.2]), w = (s) => (s > 0 ? [I, E] : [-E, -I]); return [[...o(a), y, y + 1, ...w(b)], [...w(a), y, y + 1, ...o(b)]]; })];
export const DECKS = [[-E, E, D - 0.5, D, -E, -I], [-E, -I, D - 0.5, D, -I, E], [-I, E, D - 0.5, D, I, E], [-I, I, D - 0.5, D, -I, I], ...FLIGHTS.slice(0, -1).map((_, k) => { const [a, b] = CORNERS[k % 4], y = k * 3 + 3; return [min(a * I, a * E), max(a * I, a * E), y - 0.5, y, min(b * I, b * E), max(b * I, b * E)]; }), [-E, -I, -4, 0, I, E]];
const FOOT = [-12.5, -E, -3, 0, I, E, 2, true]; // down from its first step into the sand
// the solid parts of each kind in its own frame, as in cities.js. level: it stands at the height of the highest ground under it; those that share a name stand at one height. wide: half its size each way
export const OUT_KINDS = {
  bunk, crates, lamp, barrier, beacon, mirror, lantern, eye, graves, sarcophagus, soullamp, stele, column, obelisk, spring, hearttree: { ...hearttree, high: 40 }, knot, stall, bloom,
  derrick: { r: 7, high: 52, solid: [...[[-2.9, -1.9], [1.9, 2.9]].flatMap(([a, b]) => [[a, b, -3, 36, -2.9, -1.9], [a, b, -3, 36, 1.9, 2.9]]), [-0.7, 0.7, -3, 36, -0.7, 0.7], [-4.4, 4.4, 34.5, 46, -4.4, 4.4]] },
  boiler: { r: 6, high: 15, wide: [2, 4], solid: [[-2.2, 2.2, -3, 4.4, -4.2, 3.6], [-0.8, 0.8, 4, 14, -3.6, -2]] },
  main: { r: 4, high: 2, wide: [3, 0.5], solid: [[-3, 3, 0.1, 1.1, -0.5, 0.5]] },
  sump: { r: 3, high: 2, wide: [1.6, 1], solid: [[-1.6, 3, -2, 1.3, -0.9, 0.9]] },
  valve: { r: 2, high: 2, solid: [[-0.55, 0.55, -1, 1.75, -0.55, 0.55]] },
  hut: { r: 6, high: 5, wide: [3.5, 2.7], solid: [[-3.5, 3.5, -3, 0.1, -2.7, 2.7], [-3.5, 3.5, 0, 3.4, -2.7, -2.4], [-3.5, -3.2, 0, 3.4, -2.7, 2.7], [3.2, 3.5, 0, 3.4, -2.7, 2.7], [-3.5, -0.9, 0, 3.4, 2.4, 2.7], [0.9, 3.5, 0, 3.4, 2.4, 2.7], [-0.9, 0.9, 2.5, 3.4, 2.4, 2.7], [-3.8, 3.8, 3.3, 3.8, -3, 3]] },
  plates: { r: 4, high: 6, solid: [[-3, 3, -4, 5, -0.3, 0.3]] },
  corner: { r: 3, high: 9, solid: [[-1.2, 1.2, -4, 7.4, -1.2, 1.2]] },
  bars: { r: 4, high: 6, solid: [[-3, 3, -3, 4.6, -0.25, 0.25]] }, // the gate, until it is broken
  crane: { r: 13, high: 17, wide: [3, 3], solid: [[-3.6, -2.4, -4, 11, -3.6, -2.4], [2.4, 3.6, -4, 11, -3.6, -2.4], [-3.6, -2.4, -4, 11, 2.4, 3.6], [2.4, 3.6, -4, 11, 2.4, 3.6], [-3.8, 3.8, 10.4, 14, -3.8, 3.8]] },
  siding: { r: 12, high: 2, wide: [1.6, 11], solid: [[-1.7, 1.7, -4, 0.05, -11, 11]] },
  wagon: { r: 5, high: 4, solid: [[-1.7, 1.7, 0.2, 3.1, -3.7, 3.7]] },
  mast: { r: 4, high: 47, solid: [[-0.8, 0.8, -3, 41, -0.8, 0.8]] },
  // the south's
  glasstower: { r: 4, high: 37, wide: [2.6, 2.6], solid: [[-3, 3, -4, 2.4, -3, 3], [-2, 2, 2, 33, -2, 2]] },
  plinth: { r: 2, high: 4, solid: [[-0.9, 0.9, -5, -0.02, -0.9, 0.9]] }, // what keeps the light at one height, however the ground lies
  helio: { r: 3, high: 4, solid: [[-1.6, 1.6, 0.6, 2.9, -0.65, 0.65], [-0.3, 0.3, -1, 1, -0.3, 0.3]] },
  helio_cracked: { r: 3, high: 4, solid: [[-1.6, 0.5, 0.6, 2.9, -0.65, 0.65], [-0.3, 0.3, -1, 1, -0.3, 0.3]] },
  needle: { r: 13, high: 50, wide: [6.3, 6.3], solid: [...NEEDLE.body.map(([a, b, w]) => { const x = -NEEDLE.lean * max(0, (a + b) / 2); return [x - w, x + w, a, b, -w, w]; }), ...DECKS, ...FLIGHTS, FOOT, ...SCREENS, ...RAILS] },
  lens: { r: 2, high: 2, solid: [[-0.3, 0.35, 0.5, 2, -0.7, 0.7]] },
  screen: { r: 3, high: 3, solid: [[-2, 2, -3, 2.3, -0.25, 0.25]] },
  // the west's
  tomb: { ...tomb, wide: [4, 5] }, deadgate: { ...deadgate, high: 17, wide: [8, 1] },
  spire: { r: 4, high: 30, solid: [[-2, 2, -2, 1, -2, 2], [-1.3, 1.3, 1, 25, -1.3, 1.3]] },
  wordstone: { r: 2, high: 3, solid: [[-0.7, 0.7, -1, 2, -0.7, 0.7]] },
  // the east's
  deck: { ...deck, high: 30, wide: [5, 5] },
  boughstair: { r: 24, high: 14, solid: [[-2, 2, 0, 12, -12, 12, 1], [-2, 2, 11.4, 12, 11.8, 12.6], [-2, 2, -3, 0, -18, -12, 1, true]] },
};
const FALLEN = [[-0.8, 0.8, -3, 3.4, -0.8, 0.8]]; // what is left of a mast that has been pulled down
const HUT = (u, v, turn) => { const o = { x: u, z: v, turn }, at = (x, z) => outOf(o, x, z); return [['hut', u, v, turn], ['bunk', ...at(-2.3, -0.9), turn, 'bunk', { level: 'hut', up: 0.1, ward: 'post' }], ['beacon', u, v, 0, 'beacon', { level: 'hut', up: 3.6, ward: 'post' }], ['box', ...at(1.9, -1.7), turn, null, { level: 'hut', up: 0.1 }]]; };
const men = (l) => l.map(([id, mob, u, v, stars = 0, on]) => ({ id, mob, u, v, stars, ...(on && { on }) })); // on: [a kind of part, how high over its foot]: it keeps to that storey
export const SIGNS = ['crown', 'moth', 'lamp'], ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; // what the stones of a little door bear, and the orders they may have to be touched in
export const LIT = { m0: 3, m1: 1, m2: 3 }; // how the mirrors of a farm stand when the light reaches its tower, before the whole is turned
const POST = (kind, u, v, turn, id) => [['plinth', u, v, 0, null, { level: 'light' }], [kind, u, v, turn, id, { level: 'light' }]];
const PLANS = {
  station: { name: 'Pumping Station', jobs: ['valve1', 'valve2', 'valve3'], gates: {},
    guard: men([['husk', 'fission_husk', 4, 4], ['weld', 'arc_welder', -1, 5], ['j1', 'scrap_jack', -7, 8], ['j2', 'scrap_jack', 2, 11]]),
    parts: [['derrick', 0, -9, 0], ['boiler', 9, -3, 0], ['main', 3.6, -2, 0, null, { level: 'main' }], ['main', -2.4, -2, 0, null, { level: 'main' }], ['sump', -7, -2, 0, null, { level: 'main' }],
      ['valve', 9, 2.6, 0, 'valve1'], ['valve', -4.6, -9, 3, 'valve2'], ['valve', -9, 4, 0, 'valve3'], ...HUT(-12, -8, 1), ['lamp', 4, 7, 0], ['crates', 11, 7, 1], ['crates', -14, 2, 0], ['barrier', -4, 14, 0], ['barrier', 4, 14, 0], ['barrier', 15, 2, 1]] },
  fort: { name: 'Rail Fort', jobs: ['mast'], gates: { gate: { name: 'The Fort Gate', hp: 1800 } },
    guard: men([['load', 'heavy_loader', 0, 3], ['c1', 'mortar_crab', -4, -8], ['c2', 'mortar_crab', 4, -10], ['j1', 'scrap_jack', 3, 8]]),
    parts: [...[-12, -6, 6, 12].map((u) => ['plates', u, 12, 0]), ...[-12, -6, 0, 6, 12].map((u) => ['plates', u, -12, 0]), ...[-9, -3, 3, 9].flatMap((v) => [['plates', -15, v, 1], ['plates', 15, v, 1]]), ...[[-15, 12], [15, 12], [-15, -12], [15, -12]].map(([u, v]) => ['corner', u, v, 0]),
      ['bars', 0, 12, 0, 'gate'], ['crane', 9.4, -5.4, 0], ['siding', -9, 0, 0], ['wagon', -9, -4, 0, null, { level: 'siding' }], ['mast', 0, -6, 0, 'mast'], ...HUT(10.4, 5, 3), ['lamp', 4, 10, 0], ['crates', -4.4, 1, 1], ['barrier', -5, 18, 0], ['barrier', 5, 17, 0]] },
  // from the lantern along to the first mirror, back to the second, across to the third, and so into the tower. light: the ground over whose highest point all of it stands
  farm: { name: 'Mirror Farm', jobs: ['eye'], gates: {}, light: [-12, 12, -6, 12],
    guard: men([['mant1', 'glass_mantis', -7, 9.5], ['mant2', 'glass_mantis', 14.5, 3], ['skim1', 'scout_skimmer', -4, 3.4], ['skim2', 'scout_skimmer', 5, 14], ['sentry', 'mirror_sentry', 3.4, -2]]),
    parts: [['glasstower', 0, -9, 0], ...POST('eye', 0, -5, 0, 'eye'), ...POST('lantern', -11, 1, 1, 'lantern'), ...POST('mirror', 11, 1, 0, 'm0'), ...POST('mirror', 11, 11, 0, 'm1'), ...POST('mirror', 0, 11, 0, 'm2'), ...HUT(-13.4, -12.5, 1),
      ...[[-14.5, 6], [-9.8, 6, 1], [-5, 6], [5.5, 6, 1], [-14.5, -4.5, 1], [-9.8, -4.5], [6, -4.5], [10.8, -4.5], [15.6, -4.5, 1], [7, -10.5, 1], [11.8, -10.5], [16.6, -10.5], [-13, 15, 1], [-8.2, 15], [-3.4, 15.5, 1], [6.6, 16.5], [11.4, 16.5, 1], [16.2, 16]].map(([u, v, bad]) => [bad ? 'helio_cracked' : 'helio', u, v, 0]), ['lamp', 3.4, -9, 0]] },
  // three lamps to light, and until they are its dead get up again
  yard: { name: 'Soul Yard', jobs: ['lamp1', 'lamp2', 'lamp3'], gates: {},
    guard: men([['g1', 'tomb_guard', -2, 4], ['g2', 'tomb_guard', 7, 5], ['g3', 'tomb_guard', -5, -9], ['hex', 'hex_lantern', 3, -8], ['shade', 'wraith', -6, 13]]),
    parts: [['spire', 0, -3, 0], ['soullamp', -6, 9, 0, 'lamp1'], ['soullamp', 13, 1, 0, 'lamp2'], ['soullamp', 1, -14, 0, 'lamp3'], ...HUT(-13.4, -12.5, 1), ['tomb', 11.5, -12, 0, null, { up: -0.5 }], ['tomb', -14, 3, 1, null, { up: -0.5 }], ['graves', 4, 10, 0], ['graves', -13, 14, 1], ['graves', 13, 12, 0], ['graves', 16, 5, 1],
      ['sarcophagus', 5, -1, 1], ['sarcophagus', -5, -2, 0], ['obelisk', -4, 17, 0], ['obelisk', 4, 17, 0]] },
  // a door that is not quite shut: its three stones are touched in the order that is written before it
  rift: { name: 'Little Door', jobs: ['word'], gates: {},
    guard: men([['reaver', 'void_reaver', 0, -5], ['caller', 'grave_caller', -5, 0], ['w1', 'wraith', 6, 8], ['w2', 'wraith', -6, 8]]),
    parts: [['deadgate', 0, -10, 0, null, { up: -0.4 }], ['stele', 0, 5, 0, 'word'], ['wordstone', -9.5, 2, 0, 's0', { sign: 0 }], ['wordstone', 9.5, 2, 0, 's1', { sign: 1 }], ['wordstone', 0, 13, 0, 's2', { sign: 2 }], ...HUT(-15, -13, 1), ['column', -14, 9, 0], ['column', 14, 9, 0], ['column', -8, 16, 0], ['column', 8, 16, 0], ['column', 15, -4, 0], ['column', 13, -13, 0],
      ['sarcophagus', -4.6, -4, 1], ['sarcophagus', 5, -3, 1], ['soullamp', -3, -7.4, 0], ['soullamp', 3, -7.4, 0], ['graves', 15, 3, 1]] },
  // a heart-tree that is choked: its knots are cut, and it is given living water
  grove: { name: 'Choked Grove', jobs: ['knot1', 'knot2', 'tree'], gates: {},
    guard: men([['brute', 'briar_brute', -4, 5], ['spit', 'spore_spitter', 4, -12], ['r1', 'rootling', 9, 6], ['r2', 'rootling', 1, 10], ['pod', 'burst_pod', -9, 11]]),
    parts: [['hearttree', -5, -7, 0, 'tree'], ['knot', -12, 2, 0, 'knot1'], ['knot', 4, -4, 1, 'knot2'], ['spring', 14, 13, 0, 'spring'], ...HUT(14, -12.5, 3), ['stall', -14, 14, 0], ['stall', 7, 1, 1], ['lamp', 4, 15, 0], ['lamp', -15, -13, 1], ['lamp', 16, 2, 3], ...[[-15, 7], [-8, 16], [10, 16], [2, -17], [16, 7], [-16, -3]].map(([u, v], k) => ['bloom', u, v, k & 3])] },
  // a tree with a deck in it, from which one sings and the others take no harm: the gall it sings to is cut out
  song: { name: 'Song Tree', jobs: ['gall'], gates: {},
    guard: men([['voice', 'blight_singer', -4, -12, 0, ['deck', 12]], ['brute', 'briar_brute', 6, 8], ['l1', 'bramble_lynx', -7, 7], ['l2', 'bramble_lynx', 10, -4]]),
    parts: [['deck', 0, -13, 0], ['boughstair', 0, 5, 2, null, { level: 'deck' }], ['knot', 3.7, -15.6, 0, 'gall', { level: 'deck', up: 12 }], ...HUT(-14, -6, 1), ['lamp', 6, 15, 0], ['lamp', -6, 15, 2], ['stall', 11, 6, 1], ['stall', -10, 13, 0], ['stall', 7, -4, 1], ...[[-15, 8], [14, 13], [15, -12], [-9, -17], [9, -17], [-5, 3]].map(([u, v], k) => ['bloom', u, v, k & 3])] },
  relay: { name: 'Relay Tower', jobs: ['lens'], gates: {},
    guard: men([['node', 'sniper_node', -5.1, -5, 0, ['needle', D]], ['dr1', 'corona_drone', 9, 9], ['dr2', 'corona_drone', -9, -8], ['strider', 'mirror_strider', 2, 11]]),
    parts: [['needle', 0, 0, 0], ['lens', -4.3, 0, 0, 'lens', { level: 'needle', up: D }], ...HUT(-14, -13, 1), ['lamp', 9, 13, 0], ['crates', 13, -10, 1], ['screen', -6, 13, 0], ['screen', 5, 16, 0], ['screen', 12.5, 5, 1], ['screen', 12.5, -4, 1], ['screen', 0, -13, 0], ['screen', -15.5, 0, 1], ['screen', -12, 10, 0]] },
};
const NAMES = {
  north: { station: ['Cinder Well', 'Blackwater', 'Old Thirst', 'Number Nine', 'Rust Hollow', 'Deepdraw', 'Ashford Lift', 'The Long Stroke', 'Kettle Rise', 'Saltsump', 'Grindle Bore', 'Last Pressure'],
    fort: ['Anvil Halt', 'Coldrail', 'Sleeper Gate', 'Fort Buffer', 'Slagcross', 'Iron Siding', 'Hammer Junction', 'The Turntable', 'Fort Couple', 'Greyspur', 'Tallow Points', 'End of Steel'] },
  south: { farm: ['And Then', 'First Night', 'The Patient Glass', 'Morning Withheld', 'Seven Mirrors', 'The Long Pause', 'Dunya’s Field', 'Bright Orchard', 'The Listening Rows', 'Half a Tale', 'Noon Kept', 'The Unfinished'],
    relay: ['Last Word', 'The Tall Silence', 'Whisper Nine', 'Far Caller', 'The Needle’s Ear', 'Say Again', 'No Reply', 'The Leaning Voice', 'Old Signal', 'Hush', 'Two Listeners', 'End of Message'] },
  west: { yard: ['Quiet Acre', 'Nine Candles', 'The Late Kings', 'Cold Lamps', 'Widow’s Row', 'The Unlit', 'Mourner’s Rest', 'Ossery Field', 'Last Vigil', 'The Short Grave', 'Ashlight', 'Sleepers’ Hill'],
    rift: ['The Small Door', 'Ajar', 'Salt Threshold', 'Not Yet', 'The Wrong Door', 'Low Lintel', 'Who Knocks', 'The Broken Vow', 'Cracked Seal', 'Latch of Bone', 'Two Ways Out', 'Good Morning'] },
  east: { grove: ['Old Soup', 'Root and Rain', 'The Kind Shade', 'Needs Peaches', 'Greenwell', 'The Sick Elm', 'Mossgather', 'Deep Loam', 'The Slow Garden', 'Thornless', 'First Leaf', 'Where It Fell'],
    song: ['High Branch', 'The Held Note', 'Windsong', 'Sparrow’s Loft', 'The Long Breath', 'Crow Choir', 'Humming Oak', 'The Low Note', 'Leafwatch', 'The Swaying Room', 'Canopy’s End', 'Evensong'] },
};
// raw goods, and never what is made of them
const GOODS = { north: [[['ore_tungsten', 6], ['coal', 14]], [['ore_iron', 16], ['ore_copper', 12]], [['ore_tungsten', 4], ['ore_iron', 10], ['resin', 6]], [['coal', 18], ['ore_copper', 14]]],
  south: [[['static_quartz', 10], ['ore_copper', 12]], [['astral_prism', 6], ['static_quartz', 6]], [['photonic_paste', 8], ['ore_copper', 12]], [['astral_prism', 5], ['photonic_paste', 6]]],
  west: [[['obsidian', 8], ['coal', 12]], [['void_salt', 8], ['obsidian', 6]], [['blood_quartz', 5], ['void_salt', 6]], [['blood_quartz', 4], ['coal', 14]]],
  east: [[['resin', 14], ['spirit_dew', 6]], [['worldroot_bough', 4], ['resin', 10]], [['spirit_dew', 8], ['fiber', 20]], [['worldroot_bough', 3], ['spirit_dew', 6]]] };
export const LANDS = Object.keys(NAMES); // those that have them
const MAT = { north: [18, 0.42], south: [18, 0.88], west: [17, 0.42], east: [17, 0.88] };

// ---------------------------------------------------------------- where
const WAY = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }, out = (civ, x, z) => WAY[civ][0] * x + WAY[civ][1] * z, side = (civ, x, z) => abs(WAY[civ][0] ? z : x), inside = (civ, x, z) => out(civ, x, z) > side(civ, x, z), landOf = (x, z) => LANDS.find((c) => inside(c, x, z)) || null, R0 = RING_R[2] + 700, R1 = RING_R[3] - 700;
// Those squares of dry level ground, clear of the sea and of all that stands there already, that take the most from the way to the nearest place, one after another
function seek(civ) {
  const land = [], open = [], n = floor(R1 / GRID), taken = [...allPlaces(), ...getDungeonSites(), ...allCities(), ...(roadOf(civ)?.pieces || [])].filter((p) => out(civ, p.x, p.z) * 1.4 > side(civ, p.x, p.z) && hypot(p.x, p.z) > R0 - 4000);
  const off = (x, z) => { let d = 1e9; for (const p of taken) d = min(d, hypot(p.x - x, p.z - z) - (p.type === 'city' ? HALF : 0)); return d; };
  const [a, b] = WAY[civ]; for (let j = b > 0 ? 0 : -n; j < (b < 0 ? 0 : n + 1); j++) for (let i = a > 0 ? 0 : -n; i <= (a < 0 ? 0 : n); i++) {
    const x = floor((i + hash2u(i, j, 99400)) * GRID), z = floor((j + hash2u(i, j, 99401)) * GRID), r = hypot(x, z); if (r < R0 || r > R1 || !inside(civ, x, z)) continue;
    const y = rawH(x, z); if (y < 1) continue; const d = off(x, z); if (hash2u(i, j, 99402) < (GRID / SAMPLE) ** 2) land.push([x, z, d]);
    if (y < 4 || y > 27 || d < 420 || side(civ, x, z) > out(civ, x, z) * 0.94) continue;
    open.push([x, z, 0]);
  }
  const won = ([x, z]) => { let w = 0; for (const s of land) { const dx = s[0] - x, dz = s[1] - z; if (abs(dx) < s[2] && abs(dz) < s[2]) w += max(0, s[2] - hypot(dx, dz)); } return w; };
  const got = []; for (const o of open) o[2] = won(o); open.sort((a, b) => a[2] - b[2]);
  while (got.length < MANY && open.length) {
    // what a square takes off the way only ever grows less as others are chosen: the best of old is looked at again, and put back in its place if it is best no more
    const o = open.pop(), [x, z] = o; o[2] = won(o); if (open.length && o[2] < open[open.length - 1][2]) { let k = open.length; while (k && open[k - 1][2] > o[2]) k--; open.splice(k, 0, o); continue; }
    if (got.some((p) => hypot(p.x - x, p.z - z) < 500) || !dry(x, z) || !flat(x, z) || onRoad(x, z, REACH + 20)) continue;
    got.push({ x, z }); for (const s of land) s[2] = min(s[2], hypot(s[0] - x, s[1] - z));
  }
  return got.map((p, i) => make(civ, i, p.x, p.z));
}
const dry = (x, z) => { for (let k = 0; k < 8; k++) if (rawH(x + 80 * Math.cos(k * Math.PI / 4), z + 80 * Math.sin(k * Math.PI / 4)) < 2.5) return false; return true; };
const flat = (x, z, tol = 3) => { let lo = 99, hi = -99; for (let a = -20; a <= 20; a += 5) for (let b = -20; b <= 20; b += 5) { const y = rawH(x + a, z + b); lo = min(lo, y); hi = max(hi, y); if (hi - lo > tol) return false; } return true; }; // no ledge through its walls
// Streams and rocks are slow to find, so they are only looked for once somebody comes near: then the outpost settles on the nearest ground that is clear of them, no further off than SHIFT
const SHIFT = 120, ASIDE = [[0, 0], ...[45, 80, 118].flatMap((d, n) => Array.from({ length: 8 }, (_, k) => [d * Math.cos((k + n / 3) * Math.PI / 4), d * Math.sin((k + n / 3) * Math.PI / 4)]))].map((p) => p.map(Math.round));
const ASIDE_MORE = [14, 24, 40, 64, 92, 118].flatMap((d, n) => Array.from({ length: 16 }, (_, k) => [Math.round(d * Math.cos((k + n / 4) * Math.PI / 8)), Math.round(d * Math.sin((k + n / 4) * Math.PI / 8))]));
function settle(x0, z0) {
  let next = null;
  for (const [a, b] of ASIDE) {
    const x = x0 + a, z = z0 + b; if ((a || b) && (rawH(x, z) < 3.5 || !flat(x, z) || !dry(x, z) || onRoad(x, z, REACH + 20))) continue;
    if ([[0, 0], [14, 14], [-14, 14], [14, -14], [-14, -14]].some(([u, v]) => isWet(x + u, z + v, 12))) continue;
    if (!outcropsNear(x, z, 16).length) return [x, z]; next ||= [x, z];
  }
  if (!next && SHORES >= 8) {
    for (const [a, b] of ASIDE_MORE) {
      const x = x0 + a, z = z0 + b; if (rawH(x, z) < 3.5 || !flat(x, z, 3.45) || !dry(x, z) || onRoad(x, z, REACH + 20)) continue;
      if (isWet(x, z, 9)) continue;
      if (!outcropsNear(x, z, 16).length) return [x, z]; next ||= [x, z];
    }
  }
  return next || [x0, z0];
}
function make(civ, i, x0, z0) {
  const kind = Object.keys(NAMES[civ])[i % 2], P = PLANS[kind], turn = floor(hash2u(i, 3, 99403) * 4), o = { id: `outpost:${civ}:${i}`, type: 'outpost', civ, kind, ring: 3, turn, name: NAMES[civ][kind][i >> 1], title: P.name, order: kind === 'rift' ? ORDERS[floor(hash2u(i, 5, 99405) * 6)] : null, mat: MAT[civ], gates: P.gates };
  const spin = (u, v) => outOf({ x: 0, z: 0, turn }, u, v); // the whole of it is turned one of four ways
  o.wards = [{ id: 'post', name: o.name, jobs: P.jobs, guard: P.guard.map((g) => { const [u, v] = spin(g.u, g.v); return { ...g, u, v }; }) }]; o.goods = GOODS[civ][floor(hash2u(i, 4, 99403) * GOODS[civ].length)];
  let parts = null, box = null, x = x0, z = z0, set = false; const y = rawH(x0, z0);
  o.settle = () => { if (!set) { set = true; [x, z] = settle(x0, z0); } return o; };
  // where each part stands is not asked for until you are near, for the streams have to be known for it
  const lay = (known = null) => {
    if (parts) return parts; o.settle(); const heights = {}, all = P.parts.map(([k, u, v, t, id = null, more]) => { const [a, b] = spin(u, v); return { kind: k, x: x + a, z: z + b, turn: (t + turn) & 3, id, up: 0, ...more, ...(k === 'mirror' && { first: (LIT[id] + 1 + floor(hash2u(i, id.charCodeAt(1), 99404) * 3) + 2 * turn) % 4 }) }; });
    const ground = (p) => { const [w, l] = OUT_KINDS[p.kind]?.wide || [0, 0]; let y = landH(p.x, p.z); if (w) for (const s of [-1, 1]) for (const q of [-1, 0, 1]) y = max(y, landH(...outOf(p, s * w, q * l))); return y; };
    if (known) { parts = all.filter((p) => p.kind !== 'box'); parts.forEach((p, i) => { p.y = known.ys[i]; }); box = known.box; return parts; }
    if (P.light) { const [a, b, c, d] = P.light; heights.light = -99; for (let u = a; u <= b; u += 3) for (let v = c; v <= d; v += 3) { const [q, w] = spin(u, v); heights.light = max(heights.light, landH(x + q, z + w)); } }
    for (const p of all) if (OUT_KINDS[p.kind]?.wide) { const k = p.level || p.kind; heights[k] = max(heights[k] ?? -99, ground(p)); }
    for (const p of all) { p.y = (heights[p.level || p.kind] ?? landH(p.x, p.z)) + p.up; if (p.kind === 'box') box = { x: p.x, y: p.y, z: p.z, yaw: p.turn * Math.PI / 2 }; }
    return (parts = all.filter((p) => p.kind !== 'box'));
  };
  Object.defineProperties(o, { x: { get: () => x, enumerable: true }, z: { get: () => z, enumerable: true }, y: { get: () => (set ? rawH(x, z) : y) }, ready: { get: () => !!parts }, parts: { get: lay }, box: { get: () => { lay(); return box; } } });
  // to be worked out elsewhere, and taken over from there: where it settled and how high each of its parts stands
  o.plan = () => { lay(); return { x, z, ys: parts.map((p) => p.y), box }; };
  o.adopt = (p) => { if (parts) return; set = true; x = p.x; z = p.z; lay(p); };
  o.ground = landH;
  o.depth = (px, py, pz, open = () => false) => {
    if (abs(px - x) > REACH + 6 || abs(pz - z) > REACH + 6) return -1e3; let best = -1e3;
    for (const p of lay()) {
      const K = OUT_KINDS[p.kind], dx = px - p.x, dz = pz - p.z; if (dx * dx + dz * dz > (K.r + 2) ** 2 || (p.kind === 'bars' && open(p.id))) continue;
      const c = COS[p.turn], s = SIN[p.turn], u = c * dx - s * dz, v = s * dx + c * dz, h = py - p.y;
      for (const b of p.kind === 'mast' && open(p.id) ? FALLEN : K.solid) { let d = min(u - b[0], b[1] - u, v - b[4], b[5] - v);
        if (b[6]) { const t = b[6] === 1 ? (v - b[4]) / (b[5] - b[4]) : b[6] === 2 ? (u - b[0]) / (b[1] - b[0]) : b[6] === 3 ? (b[5] - v) / (b[5] - b[4]) : (b[1] - u) / (b[1] - b[0]), top = b[2] + (b[3] - b[2]) * t; d = min(d, (top - h) * 0.9); if (!b[7]) d = min(d, (h - top + 0.6) * 0.9); } else d = min(d, h - b[2], b[3] - h);
        if (d > best) best = d;
      }
    }
    return best;
  };
  o.roof = (px, py, pz) => lay().some((p) => { if (p.kind !== 'hut') return false; const dx = px - p.x, dz = pz - p.z, h = py - p.y; return abs(COS[p.turn] * dx - SIN[p.turn] * dz) < 3.3 && abs(SIN[p.turn] * dx + COS[p.turn] * dz) < 2.6 && h > 0 && h < 3.4; });
  return o;
}
const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1], NONE = [], sought = new Map(); let left = new Set();
const sites = (civ) => { let l = sought.get(civ); if (!l) { sought.set(civ, NONE); sought.set(civ, l = NAMES[civ] ? seek(civ) : NONE); } return l; };
// those of them where the player lived before there were any are left out of that world
export const livedOn = (spots, civs = LANDS) => civs.flatMap(sites).filter((o) => spots.some((b) => hypot(b.x - o.x, b.z - o.z) < SHIFT + 80) && (o.settle(), spots.some((b) => max(abs(b.x - o.x), abs(b.z - o.z)) < REACH * 2))).map((o) => o.id);
export const leaveOut = (ids) => { left = new Set(ids); };
export const warmOutposts = (civ) => sites(civ);
export const allOutposts = () => LANDS.flatMap(sites).filter((o) => !left.has(o.id));
export const outpostById = (id) => allOutposts().find((o) => o.id === id) || null;
const near = (x, z) => { const r = x * x + z * z, civ = r > (RING_R[2] + 400) ** 2 && r < RING_R[3] ** 2 && landOf(x, z); return civ ? sites(civ) : NONE; };
const by = (o, x, z, r) => abs(o.x - x) < r + SHIFT && abs(o.z - z) < r + SHIFT && abs(o.settle().x - x) < r && abs(o.z - z) < r;
// the outpost whose ground, and pad about it, x, z is on
export function outpostAt(x, z, pad = 0) { for (const o of near(x, z)) if (by(o, x, z, REACH + pad) && !left.has(o.id)) return o; return null; }
// the same for those who make the land, whom nobody tells what is left out: nothing grows there either way. Asked for every tree
export function onOutpost(x, z, pad = 0) { for (const o of near(x, z)) if (by(o, x, z, 19 + pad)) return true; return false; }
export const outpostsNear = (x, z, r) => (hypot(x, z) + r < R0 ? NONE : allOutposts().filter((o) => hypot(o.x - x, o.z - z) < r));

// ---------------------------------------------------------------- kept in the save: lands: whose were there when it was made; none: those left out; seen: on your map; wars: how each stands, as for a city (conquest.js)
export const freshOutposts = () => ({ lands: [...LANDS], none: [], seen: [], wars: {} });
const texts = (l) => (Array.isArray(l) ? [...new Set(l.filter((v) => typeof v === 'string' && v.length < 40))] : []);
export function readOutposts(d) {
  const out = freshOutposts(); if (!d || typeof d !== 'object') return out; out.lands = Array.isArray(d.lands) ? LANDS.filter((c) => d.lands.includes(c)) : ['north']; out.none = texts(d.none); out.seen = texts(d.seen);
  for (const [k, w] of Object.entries(d.wars && typeof d.wars === 'object' ? d.wars : {})) if (/^outpost:\w+:\d+$/.test(k) && w && typeof w === 'object') out.wars[k] = { down: texts(w.down), won: texts(w.won), open: texts(w.open), done: texts(w.done), hurt: Object.fromEntries(Object.entries(w.hurt || {}).filter(([k, n]) => k.length < 12 && Number.isFinite(n))), turns: Object.fromEntries(Object.entries(w.turns || {}).filter(([k, n]) => k.length < 12 && [0, 1, 2, 3].includes(n))) };
  return out;
}
export const isTaken = (s, id) => !!s.wars[id]?.won.length;
export const takenOf = (s, civ) => Object.keys(s.wars).filter((id) => id.startsWith(`outpost:${civ}:`) && isTaken(s, id)).length;
// the nearest that is not yours and not on your map; or, once all are on it, none
export const nextOutpost = (s, x, z) => allOutposts().filter((o) => !isTaken(s, o.id) && !s.seen.includes(o.id)).sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z))[0] || null;
