// GROOVEWRIGHT rules tests — run: node --test game/src/groove.test.js
// Proves the price of the mechanic: carving charges run out, and a
// groove bends the carving team's own later stones, not just the CPU's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUSE, HACK, CARVE_CHARGES, makeRng } from './config.js';
import { newStone, stepStone, collideStones, cullStones, anyMoving, carveGroove, grooveSteer, speed } from './physics.js';
import { newMatch, nextThrower, finishEnd, scoreEnd, cpuCall, releaseVelocity, spendCharge, canCarve, stonesLeft, MODES, SKIPS } from './rules.js';

let seq = 0;
// Throw one stone through the same physics the game loop uses.
function sim(stones, grooves, team, tx, ty, power, spin, sweepFn = null) {
  const id = ++seq, s = newStone(team, HACK.x + 24, HACK.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  s.vx = v.vx; s.vy = v.vy; s.spin = spin; s.moving = true; s.touched = false;
  stones.push(s);
  for (let i = 0; i < 1200; i++) {
    const dt = 1 / 60, sweep = sweepFn ? sweepFn(s) : false;
    for (const st of stones) {
      if (st.dead) continue;
      grooveSteer(grooves, st, dt, st === s ? id : -1);
      stepStone(st, dt, sweep && st === s);
      if (sweep && st === s && speed(st) > 40) carveGroove(grooves, st, id);
    }
    if (collideStones(stones) > 0) for (const st of stones) if (speed(st) > 4) st.touched = true;
    if (!anyMoving(stones)) break;
  }
  cullStones(stones, s);
  return s;
}
const carveArc = (stones, grooves) => sim(stones, grooves, 'red', 960, 294, 58, 1, s => s.x > 430);

test('carving charges are limited per end and refill', () => {
  const m = newMatch();
  assert.equal(m.charges.red, CARVE_CHARGES);
  for (let i = 0; i < CARVE_CHARGES; i++) assert.equal(spendCharge(m, 'red'), true);
  assert.equal(canCarve(m, 'red'), false);
  assert.equal(spendCharge(m, 'red'), false);       // 4th carve refused
  assert.equal(m.charges.red, 0);
  assert.equal(canCarve(m, 'blue'), true);          // other team unaffected
  finishEnd(m, []);                                  // next end refills
  assert.equal(m.charges.red, CARVE_CHARGES);
});

test('a groove bends the carving team\'s own next stone', () => {
  const stA = [], grA = []; carveArc(stA, grA);
  const withGroove = sim(stA, grA, 'red', 950, 324, 72, 1);
  const stB = [], grB = []; carveArc(stB, grB);
  const noGroove = sim(stB, [], 'red', 950, 324, 72, 1);   // control: same throw, no groove
  const bend = Math.hypot(withGroove.x - noGroove.x, withGroove.y - noGroove.y);
  assert.ok(bend > 25, `own stone bent ${bend.toFixed(0)}px by its own groove`);
});

test('a groove also bends the opponent\'s stone', () => {
  const stA = [], grA = []; carveArc(stA, grA);
  const withGroove = sim(stA, grA, 'blue', 950, 324, 72, 1);
  const stB = [], grB = []; carveArc(stB, grB);
  const noGroove = sim(stB, [], 'blue', 950, 324, 72, 1);
  assert.ok(Math.hypot(withGroove.x - noGroove.x, withGroove.y - noGroove.y) > 25);
});

test('take-out weight drives shot stone out of the house', () => {
  const st = [], gr = [];
  const blue = sim(st, gr, 'blue', 988, HOUSE.y, 72, 1);
  const before = Math.hypot(blue.x - HOUSE.x, blue.y - HOUSE.y);
  sim(st, gr, 'red', 988, HOUSE.y, 88, 1);
  const after = Math.hypot(blue.x - HOUSE.x, blue.y - HOUSE.y);
  assert.ok(after > before + 80, `blue moved ${before.toFixed(0)} -> ${after.toFixed(0)}px from button`);
});

test('three modes and three distinct CPU skips', () => {
  assert.deepEqual(MODES.map(m => m.ends), [8, 3, 4]);
  assert.equal(new Set(SKIPS.map(s => s.name)).size, 3);
  // Vera calls far more take-outs than Milo against a red shot stone.
  const calls = skip => {
    const m = newMatch(MODES[0], skip); m.thrown.blue = 3;
    const red = newStone('red', HOUSE.x, HOUSE.y);
    const rng = makeRng(42); let takeouts = 0;
    for (let i = 0; i < 200; i++) if (cpuCall(m, [red], rng).kind === 'takeout') takeouts++;
    return takeouts;
  };
  assert.ok(calls(SKIPS[0]) > calls(SKIPS[1]) + 40);
});

test('hammer, throw order, stones left and scoring stay consistent', () => {
  const m = newMatch();                              // red hammer, blue first
  assert.equal(nextThrower(m), 'blue');
  m.thrown = { red: 8, blue: 8 };
  assert.equal(nextThrower(m), null);
  assert.equal(stonesLeft(m, 'red'), 0);
  const r1 = newStone('red', HOUSE.x + 10, HOUSE.y);
  const r2 = newStone('red', HOUSE.x - 40, HOUSE.y);
  const b1 = newStone('blue', HOUSE.x + 90, HOUSE.y);
  const r = scoreEnd([r1, r2, b1]);
  assert.equal(r.team, 'red'); assert.equal(r.points, 2); assert.equal(r.counting.length, 2);
  const m2 = newMatch(); m2.thrown = { red: 8, blue: 8 };
  finishEnd(m2, [r1, r2, b1]);
  assert.equal(m2.score.red, 2);
  assert.equal(m2.hammer, 'blue');                   // scored team loses hammer
  assert.deepEqual(m2.endScores, [{ red: 2, blue: 0 }]);
});

test('cover throw: groove bends it onto the button, straight misses by a house radius', () => {
  // Exact cover scenario from main.js setupShot('cover'), run to rest.
  const st = [], gr = [];
  sim(st, gr, 'red', 988, 442, 58, 1, s => s.x > 300);        // carve the arc
  sim(st, gr, 'blue', 820, 560, 60, -1);                      // guard low
  const hero = sim(st, gr, 'red', 988, 244, 60, 1, s => s.x > 760);
  const ghost = sim([], [], 'red', 988, 244, 60, 1, s => s.x > 760);  // no groove
  const dHero = Math.hypot(hero.x - HOUSE.x, hero.y - HOUSE.y);
  const dGhost = Math.hypot(ghost.x - HOUSE.x, ghost.y - HOUSE.y);
  const gap = Math.hypot(hero.x - ghost.x, hero.y - ghost.y);
  console.log(`cover bend: hero (${hero.x.toFixed(0)},${hero.y.toFixed(0)}) dButton=${dHero.toFixed(1)} ` +
    `ghost (${ghost.x.toFixed(0)},${ghost.y.toFixed(0)}) dButton=${dGhost.toFixed(1)} gap=${gap.toFixed(1)} houseR=${HOUSE.r12}`);
  assert.ok(dHero <= HOUSE.button, `hero ends on the button (${dHero.toFixed(0)}px)`);
  assert.ok(dGhost > HOUSE.r12, `straight throw ends outside the house (${dGhost.toFixed(0)}px)`);
  assert.ok(gap >= HOUSE.r12, `endpoint gap ${gap.toFixed(0)}px >= house radius ${HOUSE.r12}px`);
});
