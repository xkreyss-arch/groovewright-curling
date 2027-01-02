// GROOVEWRIGHT CURLING — sheet geometry, teams and match constants.
// 8 ends, 8 stones per team per end (16 stones an end), hammer throws last.
export const W = 1280, H = 720;
export const SHEET = { x: 56, y: 144, w: 1168, h: 564 };
export const HOUSE = { x: 988, y: 418, r12: 152, r8: 104, r4: 56, button: 20 };
export const HACK = { x: 158, y: 418 };
export const HOG_X = 742;              // stone stopping short of here is removed
export const BACK_X = HOUSE.x + HOUSE.r12 + 46;
export const STONE_R = 24;              // big granite: readable at thumbnail size
export const ENDS = 8;
export const STONES_PER_TEAM = 8;
export const FRICTION = 52;            // px/s^2 of ice drag on a sliding stone
export const SWEEP_FRICTION = 0.52;    // sweeping cuts drag to about half
export const CURL = 24;               // sideways bend from the turn on the handle
export const CARVE_CHARGES = 3;        // carving throws per team per end: the price of a groove
export const GROOVE_STEER = 7;       // how hard a carved groove bends a stone
export const GROOVE_RADIUS = 34;     // px from groove centreline where its force acts;
                                     // the neon ribbon is drawn exactly this wide, so
                                     // what you see is the area that bends you
export const GROOVE_CENTER = 2.4;    // channel pull back onto the centreline (1/s)
export const TEAMS = {
  red:  { name: 'RED',  main: '#d92b2b', dark: '#8f1414', light: '#ff7a6b', label: 'YOU' },
  blue: { name: 'BLUE', main: '#2456d6', dark: '#122f7d', light: '#7ea2ff', label: 'CPU' },
};
export const other = t => (t === 'red' ? 'blue' : 'red');
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
