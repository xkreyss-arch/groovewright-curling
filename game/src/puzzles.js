// GROOVEWRIGHT — 24 last-stone puzzles.
//
// Every puzzle is one real throw: end 8, red holds hammer and throws
// the last stone of the end, blue lies shot, and the printed goal is
// the only way red scores. Setups are plain stone/groove state fed to
// the same physics as live play — no puzzle-only rules. Each puzzle
// carries one proven solution throw (found by searching the real
// physics at authoring time); puzzles.test.js replays every solution
// through stepStone/collideStones/grooveSteer and asserts the goal,
// so "24 PUZZLES" is only claimed while all 24 provably solve.

import { HOUSE, HACK, dist } from './config.js';
import { newStone, stepStone, collideStones, cullStones, anyMoving, grooveSteer, speed } from './physics.js';
import { scoreEnd, releaseVelocity } from './rules.js';

const S = (team, x, y) => ({ team, x, y });

// Groove arc: a carved channel from the hack side bending around a
// centre guard into the button — the same groove points a swept
// carving throw would have left, direction included.
function grooveArc(side) {
  const p0 = { x: 300, y: HOUSE.y + side * 150 };
  const p1 = { x: 720, y: HOUSE.y + side * 168 };
  const p2 = { x: HOUSE.x - 10, y: HOUSE.y + side * 18 };
  const pts = [];
  for (let i = 0; i <= 44; i++) {
    const t = i / 44, u = 1 - t;
    const x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x;
    const y = u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y;
    const dx = 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
    const dy = 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
    const d = Math.hypot(dx, dy) || 1;
    pts.push({ x, y, dx: dx / d, dy: dy / d, team: 'red', src: 900 });
  }
  return pts;
}

// 8 takeouts: blue lies shot, knock it out and stay counting.
// 8 draws: blue lies shot behind a guard, draw closer than blue.
// 8 groove rides: a centre guard walls the button, but a carved
// neon groove bends around it — ride the groove home.
const TAKEOUTS = [
  [988, 418, null], [962, 392, [1040, 470]], [1014, 444, [930, 500]],
  [970, 452, null], [1006, 386, [920, 340]], [988, 368, [1060, 430]],
  [950, 418, [1030, 360]], [1026, 418, null],
];
const DRAWS = [
  [1010, 400, 830, 400], [966, 448, 820, 440], [1024, 452, 845, 430],
  [952, 388, 815, 395], [1002, 372, 838, 385], [974, 466, 828, 452],
  [1036, 418, 852, 418], [960, 418, 822, 405],
];
const GROOVES = [1, -1, 1, -1, 1, -1, 1, -1];

const SOLUTIONS = {
  1: { tx: 964, ty: 382, power: 84, spin: -1, sweep: false },
  2: { tx: 938, ty: 356, power: 84, spin: -1, sweep: false },
  3: { tx: 990, ty: 408, power: 84, spin: -1, sweep: false },
  4: { tx: 946, ty: 416, power: 84, spin: -1, sweep: false },
  5: { tx: 982, ty: 350, power: 84, spin: -1, sweep: false },
  6: { tx: 964, ty: 332, power: 84, spin: -1, sweep: false },
  7: { tx: 926, ty: 382, power: 84, spin: -1, sweep: false },
  8: { tx: 1002, ty: 382, power: 84, spin: -1, sweep: false },
  9: { tx: 930, ty: 420, power: 60, spin: -1, sweep: true },
  10: { tx: 930, ty: 420, power: 60, spin: 1, sweep: true },
  11: { tx: 930, ty: 360, power: 60, spin: 1, sweep: true },
  12: { tx: 975, ty: 420, power: 60, spin: -1, sweep: true },
  13: { tx: 990, ty: 345, power: 60, spin: 1, sweep: true },
  14: { tx: 930, ty: 360, power: 60, spin: 1, sweep: true },
  15: { tx: 930, ty: 390, power: 60, spin: 1, sweep: true },
  16: { tx: 930, ty: 435, power: 60, spin: -1, sweep: true },
  17: { tx: 900, ty: 478, power: 56, spin: 1, sweep: true },
  18: { tx: 860, ty: 358, power: 56, spin: -1, sweep: true },
  19: { tx: 760, ty: 478, power: 56, spin: -1, sweep: true },
  20: { tx: 900, ty: 358, power: 56, spin: -1, sweep: true },
  21: { tx: 860, ty: 478, power: 56, spin: 1, sweep: true },
  22: { tx: 760, ty: 358, power: 56, spin: 1, sweep: true },
  23: { tx: 900, ty: 478, power: 56, spin: 1, sweep: true },
  24: { tx: 860, ty: 358, power: 56, spin: -1, sweep: true }
};

export const PUZZLES = [
  ...TAKEOUTS.map(([bx, by, red], i) => ({
    id: i + 1, kind: 'takeout', name: `TAKEOUT ${i + 1}`,
    goal: 'Knock the blue shot stone out and count',
    stones: [S('blue', bx, by), ...(red ? [S('red', red[0], red[1])] : []),
             S('blue', 880, by > 418 ? 300 : 536)],
    grooves: [], solution: SOLUTIONS[i + 1],
  })),
  ...DRAWS.map(([bx, by, gx, gy], i) => ({
    id: i + 9, kind: 'draw', name: `DRAW ${i + 1}`,
    goal: 'Draw closer to the button than blue',
    stones: [S('blue', bx, by), S('blue', gx, gy),
             S('red', 1062, by > 418 ? 352 : 484)],
    grooves: [], solution: SOLUTIONS[i + 9],
  })),
  ...GROOVES.map((side, i) => ({
    id: i + 17, kind: 'groove', name: `GROOVE RIDE ${i + 1}`,
    goal: 'Ride the neon groove around the guard and count',
    stones: [S('blue', HOUSE.x + (i % 3 - 1) * 26, HOUSE.y - side * 34),
             S('blue', 846, HOUSE.y)],
    grooves: grooveArc(side), solution: SOLUTIONS[i + 17],
  })),
];

// The goal, judged on the resting stones with the real scoring rule.
export function puzzleSolved(puzzle, stones) {
  const r = scoreEnd(stones);
  if (puzzle.kind === 'takeout') {
    const blueShot = stones[0];
    return r.team === 'red' && r.points >= 1
      && (blueShot.dead || dist(blueShot, HOUSE) > HOUSE.r12);
  }
  return r.team === 'red' && r.points >= 1;
}

// Play one throw (the player's or the proven solution) through the
// real physics from the puzzle setup. Returns resting stones.
export function playPuzzleThrow(puzzle, call) {
  const stones = puzzle.stones.map((s) => newStone(s.team, s.x, s.y));
  const grooves = puzzle.grooves.map((g) => ({ ...g }));
  const stone = newStone('red', HACK.x, HACK.y);
  const v = releaseVelocity(HACK, call.tx, call.ty, call.power, call.spin || 0);
  stone.vx = v.vx; stone.vy = v.vy; stone.spin = call.spin || 0;
  stone.moving = true;
  stones.push(stone);
  let ticks = 0;
  while (anyMoving(stones) && ticks < 60 * 40) {
    ticks += 1;
    for (const s of stones) {
      if (s.dead || speed(s) <= 0) continue;
      const near = grooves.filter((g) => Math.abs(g.x - s.x) < 44 && Math.abs(g.y - s.y) < 44);
      if (near.length) grooveSteer(near, s, 1 / 60, s === stone ? 901 : -1);
      stepStone(s, 1 / 60, s === stone && !!call.sweep);
    }
    collideStones(stones);
  }
  cullStones(stones, stone);
  return stones;
}
