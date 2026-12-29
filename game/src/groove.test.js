// GROOVEWRIGHT rules tests — run: node --test game/src/groove.test.js
// Proves the price of the mechanic: carving charges run out, and a
// groove bends the carving team's own later stones, not just the CPU's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUSE, HACK, CARVE_CHARGES, GROOVE_RADIUS, makeRng } from './config.js';
import { newStone, stepStone, collideStones, cullStones, anyMoving, carveGroove, grooveSteer, speed } from './physics.js';
import { newMatch, nextThrower, finishEnd, scoreEnd, cpuCall, releaseVelocity, spendCharge, canCarve, stonesLeft, stoneAccounting, MODES, SKIPS } from './rules.js';

let seq = 0;
// Throw one stone through the same physics the game loop uses.
function sim(stones, grooves, team, tx, ty, power, spin, sweepFn = null, probe = null) {
  const id = ++seq, s = newStone(team, HACK.x + 24, HACK.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  s.vx = v.vx; s.vy = v.vy; s.spin = spin; s.moving = true; s.touched = false;
  stones.push(s);
  const preGroove = grooves.slice();
  for (let i = 0; i < 1200; i++) {
    const dt = 1 / 60, sweep = sweepFn ? sweepFn(s) : false;
    for (const st of stones) {
      if (st.dead) continue;
      const ride = grooveSteer(grooves, st, dt, st === s ? id : -1);
      if (probe && st === s) {
        let dPre = 1e9;
        for (const g of preGroove) dPre = Math.min(dPre, Math.hypot(g.x - s.x, g.y - s.y));
        probe.push({ i, x: s.x, y: s.y, ride, dPre });
      }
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

test('cover throw: stone enters the groove early, rides the rail onto the button', () => {
  // Exact cover scenario from main.js setupShot('cover'), run to rest.
  const st = [], gr = [];
  sim(st, gr, 'red', 988, 400, 58, 1, s => s.x > 340);        // carve the arc
  sim(st, gr, 'blue', 820, 575, 58, -1);                      // blue guard low
  sim(st, gr, 'red', 905, 545, 62, -1);                       // red guard low
  sim(st, gr, 'blue', 988, 260, 70, 1);                       // blue rides groove in
  const probe = [];
  const hero = sim(st, gr, 'red', 988, 290, 56, 1, s => s.x > 700, probe);
  const ghost = sim([], [], 'red', 988, 290, 56, 1, s => s.x > 700);  // without groove
  const dHero = Math.hypot(hero.x - HOUSE.x, hero.y - HOUSE.y);
  const dGhost = Math.hypot(ghost.x - HOUSE.x, ghost.y - HOUSE.y);
  const gap = Math.hypot(hero.x - ghost.x, hero.y - ghost.y);
  // Cause and effect, measured: the stone must ENTER the drawn groove
  // (centre within GROOVE_RADIUS of the centreline) early, then stay
  // on the rail — centre within 20px — for almost the whole ride.
  const entry = probe.find(p => p.dPre <= GROOVE_RADIUS);
  const after = entry ? probe.slice(entry.i) : [];
  const rideFrac = after.length ? after.filter(p => p.dPre <= 20).length / after.length : 0;
  const maxAfter = after.length ? Math.max(...after.map(p => p.dPre)) : 999;
  const live = st.filter(s => !s.dead);
  console.log(`cover ride: hero (${hero.x.toFixed(0)},${hero.y.toFixed(0)}) dButton=${dHero.toFixed(1)} ` +
    `ghost (${ghost.x.toFixed(0)},${ghost.y.toFixed(0)}) dButton=${dGhost.toFixed(1)} gap=${gap.toFixed(1)} ` +
    `entry=(${entry?.x.toFixed(0)},${entry?.y.toFixed(0)}) rideFrac=${rideFrac.toFixed(2)} maxAfter=${maxAfter.toFixed(0)} ` +
    `live red=${live.filter(s => s.team === 'red').length} blue=${live.filter(s => s.team === 'blue').length}`);
  assert.ok(dHero <= HOUSE.button, `hero ends on the button (${dHero.toFixed(0)}px)`);
  assert.ok(dGhost > HOUSE.r12, `without groove it ends outside the house (${dGhost.toFixed(0)}px)`);
  assert.ok(gap >= HOUSE.r12, `endpoint gap ${gap.toFixed(0)}px >= house radius ${HOUSE.r12}px`);
  assert.ok(entry && entry.x < 450, `stone enters the groove early (x=${entry?.x.toFixed(0)})`);
  assert.ok(rideFrac > 0.9, `stone rides the rail centreline (${(rideFrac * 100).toFixed(0)}% of frames within 20px)`);
  assert.ok(maxAfter <= GROOVE_RADIUS, `stone never leaves the drawn groove after entry (max ${maxAfter.toFixed(0)}px)`);
  assert.equal(live.filter(s => s.team === 'red').length, 3);
  assert.equal(live.filter(s => s.team === 'blue').length, 2);
});

test('stone accounting: cover position and a removed stone both balance', () => {
  // Exact cover scenario (same five throws as the cover test above):
  // red has thrown 3, blue 2, nothing removed — so the HUD must read
  // stones left red 5, blue 6, with 3 red and 2 blue on the sheet.
  const st = [], gr = [];
  sim(st, gr, 'red', 988, 400, 58, 1, s => s.x > 340);        // carve the arc
  sim(st, gr, 'blue', 820, 575, 58, -1);                      // blue guard low
  sim(st, gr, 'red', 905, 545, 62, -1);                       // red guard low
  sim(st, gr, 'blue', 988, 260, 70, 1);                       // blue rides groove in
  sim(st, gr, 'red', 988, 290, 56, 1, s => s.x > 700);        // hero onto the button
  const m = newMatch(); m.thrown = { red: 3, blue: 2 };
  assert.deepEqual(stoneAccounting(m, st, 'red'),
    { thrown: 3, onSheet: 3, removed: 0, left: 5, total: 8 });
  assert.deepEqual(stoneAccounting(m, st, 'blue'),
    { thrown: 2, onSheet: 2, removed: 0, left: 6, total: 8 });
  for (const team of ['red', 'blue']) {
    const a = stoneAccounting(m, st, team);
    assert.equal(a.thrown, a.onSheet + a.removed, `${team}: thrown = onSheet + removed`);
    assert.equal(a.thrown + a.left, a.total, `${team}: thrown + left = 8`);
  }
  // Removed case: a third blue stone hogged/knocked out (dead) counts
  // as removed, not on-sheet, and blue's left drops to 5 — still klop.
  const dead = newStone('blue', 300, 600); dead.dead = true; st.push(dead);
  m.thrown.blue = 3;
  assert.deepEqual(stoneAccounting(m, st, 'blue'),
    { thrown: 3, onSheet: 2, removed: 1, left: 5, total: 8 });
  const b = stoneAccounting(m, st, 'blue');
  assert.equal(b.thrown, b.onSheet + b.removed);
  assert.equal(b.thrown + b.left, b.total);
});
