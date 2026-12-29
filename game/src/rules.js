// Match rules: ends, hammer, shot order, house scoring, carving charges,
// three game modes, and three CPU skips with different calling styles.
import { HOUSE, STONE_R, STONES_PER_TEAM, CARVE_CHARGES, other, dist, clamp } from './config.js';

// Three modes, all playable from the menu (keys 1/2/3):
// MATCH 8 ends, QUICK 3 ends, TOURNAMENT: 4-end matches up a ladder of
// the three CPU skips — beat one to face the next, lose and you are out.
export const MODES = [
  { id: 'match', name: 'MATCH', ends: 8, blurb: 'Full game: 8 ends vs one CPU skip' },
  { id: 'quick', name: 'QUICK', ends: 3, blurb: 'Short game: 3 ends, every stone counts' },
  { id: 'tournament', name: 'TOURNAMENT', ends: 4, blurb: 'Ladder: beat all 3 CPU skips, 4 ends each' },
];
// Three CPU skips (keys Q/W/E in the menu). aggression = how often they
// call the take-out, guard = how often they wall the house, error = aim
// scatter in px. They really call different games.
export const SKIPS = [
  { name: 'VERA VANE', style: 'TAKEOUT ARTIST', aggression: 0.95, guard: 0.15, error: 11 },
  { name: 'MILO MOSS', style: 'DRAW MASTER', aggression: 0.35, guard: 0.30, error: 15 },
  { name: 'ADA FROST', style: 'GUARD WALL', aggression: 0.55, guard: 0.85, error: 19 },
];

export function newMatch(mode = MODES[0], skip = SKIPS[0], stage = 0) {
  return {
    mode, skip, stage, endsTotal: mode.ends,
    end: 1, hammer: 'red', score: { red: 0, blue: 0 },
    endScores: [], thrown: { red: 0, blue: 0 }, turn: 'blue',
    charges: { red: CARVE_CHARGES, blue: CARVE_CHARGES },
    phase: 'aim', message: '', winner: null,
  };
}
// The price of the groove: each team may carve on only CARVE_CHARGES
// throws per end. Sweeping after that still saves speed, but cuts no
// groove. Charges refill every end; grooves melt between ends.
export function spendCharge(m, team) {
  if (m.charges[team] <= 0) return false;
  m.charges[team]--; return true;
}
export const canCarve = (m, team) => m.charges[team] > 0;

// The team without hammer throws first each end; teams alternate stones.
export function nextThrower(m) {
  const first = other(m.hammer);
  const total = m.thrown.red + m.thrown.blue;
  if (total >= STONES_PER_TEAM * 2) return null;
  return total % 2 === 0 ? first : m.hammer;
}
export const stonesLeft = (m, t) => STONES_PER_TEAM - m.thrown[t];
// Full stone accounting for one team, read straight from match state:
// every thrown stone is either still on the sheet or removed (hogged /
// knocked out), and thrown + left always totals STONES_PER_TEAM. The
// HUD prints `left` numerically so the count is never pip-counting.
export function stoneAccounting(m, stones, team) {
  return {
    thrown: m.thrown[team],
    onSheet: stones.filter(s => s.team === team && !s.dead).length,
    removed: stones.filter(s => s.team === team && s.dead).length,
    left: stonesLeft(m, team),
    total: STONES_PER_TEAM,
  };
}
export const inHouse = s => !s.dead && dist(s, HOUSE) <= HOUSE.r12 + STONE_R;

// Only one team scores an end: one point per stone closer to the button
// than the other team's best stone. A blank end keeps the hammer.
export function scoreEnd(stones) {
  const live = stones.filter(inHouse).sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE));
  if (!live.length) return { team: null, points: 0, counting: [] };
  const team = live[0].team, counting = [];
  for (const s of live) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, counting };
}
export function finishEnd(m, stones) {
  const r = scoreEnd(stones);
  if (r.team) { m.score[r.team] += r.points; m.hammer = other(r.team); }
  m.endScores.push(r.team ? { red: r.team === 'red' ? r.points : 0, blue: r.team === 'blue' ? r.points : 0 }
                           : { red: 0, blue: 0 });
  if (m.end >= m.endsTotal) {
    m.phase = 'matchEnd';
    m.winner = m.score.red === m.score.blue ? 'draw' : (m.score.red > m.score.blue ? 'red' : 'blue');
  } else {
    m.end++; m.thrown = { red: 0, blue: 0 }; m.phase = 'endBreak';
    m.charges = { red: CARVE_CHARGES, blue: CARVE_CHARGES };
  }
  return r;
}

// ---- CPU skip ----------------------------------------------------------
// Reads the house, then calls the shot its personality prefers: Vera
// smashes the shot stone, Milo draws around guards, Ada walls the house.
export function cpuCall(m, stones, rng) {
  const skip = m.skip || SKIPS[0];
  const mine = stones.filter(s => inHouse(s) && s.team === 'blue')
    .sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE));
  const theirs = stones.filter(s => inHouse(s) && s.team === 'red')
    .sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE));
  const left = stonesLeft(m, 'blue');
  const err = () => (rng() - 0.5) * 2 * skip.error;
  if (theirs.length && (!mine.length || dist(theirs[0], HOUSE) < dist(mine[0], HOUSE))) {
    if (left <= 2 || rng() < skip.aggression)   // take-out weight at shot stone
      return { kind: 'takeout', tx: theirs[0].x + err() * 0.4, ty: theirs[0].y + err() * 0.4, power: 88 + rng() * 10 };
  }
  if (mine.length && left > 1 && rng() < skip.guard)  // guard in front of the house
    return { kind: 'guard', tx: HOUSE.x - 230 + err(), ty: HOUSE.y + (rng() - 0.5) * 130, power: 57 + rng() * 6 };
  return { kind: 'draw', tx: HOUSE.x + err(), ty: HOUSE.y + err(), power: 71 + rng() * 7 };
}
// Convert a called target + power into a release velocity from the hack,
// allowing for the curl the handle turn will add on the way down.
export function releaseVelocity(hack, tx, ty, power, spin) {
  const dx = tx - hack.x, dy = ty - hack.y, d = Math.hypot(dx, dy);
  const speed = 90 + power * 2.8;                  // power 72 ~ draw weight to the button
  const aimY = dy - spin * d * 0.18;              // aim off for the bend
  const a = Math.atan2(aimY, dx);
  return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
}
export const powerForDistance = d => clamp((Math.sqrt(2 * 52 * d) - 90) / 2.8, 5, 100);
