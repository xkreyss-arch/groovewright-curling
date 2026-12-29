// Match rules: ends, hammer, shot order, house scoring, and the CPU skip
// who calls draws, guards and take-outs against the stones in the house.
import { HOUSE, STONE_R, ENDS, STONES_PER_TEAM, other, dist, clamp } from './config.js';

export function newMatch() {
  return {
    end: 1, hammer: 'red', score: { red: 0, blue: 0 },
    endScores: [], thrown: { red: 0, blue: 0 }, turn: 'blue',
    phase: 'aim', message: '', winner: null,
  };
}
// The team without hammer throws first each end; teams alternate stones.
export function nextThrower(m) {
  const first = other(m.hammer);
  const total = m.thrown.red + m.thrown.blue;
  if (total >= STONES_PER_TEAM * 2) return null;
  return total % 2 === 0 ? first : m.hammer;
}
export const stonesLeft = (m, t) => STONES_PER_TEAM - m.thrown[t];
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
  if (m.end >= ENDS) {
    m.phase = 'matchEnd';
    m.winner = m.score.red === m.score.blue ? 'draw' : (m.score.red > m.score.blue ? 'red' : 'blue');
  } else {
    m.end++; m.thrown = { red: 0, blue: 0 }; m.phase = 'endBreak';
  }
  return r;
}

// ---- CPU skip ----------------------------------------------------------
// Reads the house, then calls the shot a real skip would: take out the
// shot stone when behind, draw to the button when the house is open,
// guard a counting stone when ahead late in the end.
export function cpuCall(m, stones, rng) {
  const mine = stones.filter(s => inHouse(s) && s.team === 'blue');
  const theirs = stones.filter(s => inHouse(s) && s.team === 'red')
    .sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE));
  const left = stonesLeft(m, 'blue');
  const err = () => (rng() - 0.5) * 26;
  if (theirs.length && (!mine.length || dist(theirs[0], HOUSE) < dist(mine.sort((a,b)=>dist(a,HOUSE)-dist(b,HOUSE))[0], HOUSE))) {
    if (left <= 2 || rng() < 0.72)   // take-out weight at the shot stone
      return { kind: 'takeout', tx: theirs[0].x + err() * 0.4, ty: theirs[0].y + err() * 0.4, power: 88 + rng() * 10 };
  }
  if (mine.length && left > 1 && rng() < 0.45)  // guard in front of the house
    return { kind: 'guard', tx: HOUSE.x - 215 + err(), ty: HOUSE.y + (rng() - 0.5) * 120, power: 57 + rng() * 6 };
  return { kind: 'draw', tx: HOUSE.x + err(), ty: HOUSE.y + err(), power: 71 + rng() * 7 };
}
// Convert a called target + power into a release velocity from the hack,
// allowing for the curl the handle turn will add on the way down.
export function releaseVelocity(hack, tx, ty, power, spin) {
  const dx = tx - hack.x, dy = ty - hack.y, d = Math.hypot(dx, dy);
  const speed = 90 + power * 2.8;                  // power 72 ~ draw weight to the button
  const aimY = dy - spin * d * 0.045;              // aim off for the bend
  const a = Math.atan2(aimY, dx);
  return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
}
export const powerForDistance = d => clamp((Math.sqrt(2 * 52 * d) - 90) / 2.8, 5, 100);
