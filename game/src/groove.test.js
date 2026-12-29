// GROOVEWRIGHT rules tests — run: node --test game/src/groove.test.js
// Proves the price of the mechanic: carving charges run out, and a
// groove bends the carving team's own later stones, not just the CPU's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUSE, HACK, SHEET, STONE_R, CARVE_CHARGES, GROOVE_RADIUS, makeRng } from './config.js';
import { newStone, stepStone, collideStones, cullStones, anyMoving, carveGroove, grooveSteer, speed } from './physics.js';
import { newMatch, nextThrower, finishEnd, scoreEnd, cpuCall, releaseVelocity, spendCharge, canCarve, stonesLeft, stoneAccounting, MODES, SKIPS } from './rules.js';

let seq = 0;
// Throw one stone through the same physics the game loop uses.
function sim(stones, grooves, team, tx, ty, power, spin, sweepFn = null, probe = null, stopFn = null, match = null) {
  const id = ++seq, s = newStone(team, HACK.x + 24, HACK.y);
  s.carveActive = false;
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
        let dPre = 1e9, team = null;
        for (const g of preGroove) {
          const d = Math.hypot(g.x - s.x, g.y - s.y);
          if (d < dPre) { dPre = d; team = g.team; }
        }
        probe.push({ i, x: s.x, y: s.y, ride, dPre, team });
      }
      stepStone(st, dt, sweep && st === s);
      if (sweep && st === s && speed(st) > 40) {
        // With a match attached, carving spends a charge exactly as
        // stepSliding does; without one, the old scenarios carve free.
        if (!match || s.carveActive || (s.carveActive = spendCharge(match, team)))
          carveGroove(grooves, st, id);
      }
    }
    if (collideStones(stones) > 0) for (const st of stones) if (speed(st) > 4) st.touched = true;
    if (stopFn && stopFn(s, i)) return s;      // freeze mid-slide, as the shot does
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

test('shot 02 price: own groove bends the draw wide, counts and charges klop', () => {
  // Exact ?shot=price sequence from main.js (end 5 vs Milo Moss,
  // hammer red, blue throws first), hero frozen mid-slide at x>765.
  const throws = [
    ['blue', 988, 300, 56, 1, s => s.x > 560 && s.x < 920],   // carve blue groove
    ['red', 988, 560, 54, 1, s => s.x > 340 && s.x < 760],    // carve gold diagonal
    ['blue', 950, 500, 70, -1, null],
    ['red', 950, 380, 58, 1, null],
    ['blue', 840, 270, 58, 1, null],
    ['red', 900, 600, 56, -1, s => s.x > 620 && s.x < 860],   // carve low guard
    ['blue', 988, 340, 66, -1, null],
  ];
  const st = [], gr = [];
  for (const a of throws) sim(st, gr, ...a);
  const probe = [];
  const hero = sim(st, gr, 'red', 988, 418, 72, 1, null, probe, s => s.x > 765);
  const ghost = sim([], [], 'red', 988, 418, 72, 1);          // identical throw, no groove
  // Charges actually spent by the carving throws above: red 2, blue 1.
  const m = newMatch(MODES[0], SKIPS[1]);
  spendCharge(m, 'blue'); spendCharge(m, 'red'); spendCharge(m, 'red');
  m.thrown = { red: 4, blue: 4 };
  const entry = probe.find(p => p.dPre <= GROOVE_RADIUS);
  const rideTeams = {};
  for (const p of probe) if (p.ride > 0) rideTeams[p.team] = (rideTeams[p.team] || 0) + 1;
  const dHero = Math.hypot(hero.x - HOUSE.x, hero.y - HOUSE.y);
  const dGhost = Math.hypot(ghost.x - HOUSE.x, ghost.y - HOUSE.y);
  console.log(`shot02: hero (${hero.x.toFixed(0)},${hero.y.toFixed(0)}) dButton=${dHero.toFixed(0)} ` +
    `ghost (${ghost.x.toFixed(0)},${ghost.y.toFixed(0)}) dButton=${dGhost.toFixed(0)} ` +
    `entry=(${entry?.x.toFixed(0)},${entry?.y.toFixed(0)}) team=${entry?.team} ride=${JSON.stringify(rideTeams)} ` +
    `grooves red=${gr.filter(g => g.team === 'red').length} blue=${gr.filter(g => g.team === 'blue').length} ` +
    `charges red=${m.charges.red} blue=${m.charges.blue}`);
  // Both teams' grooves are in the ice, in quantity.
  assert.ok(gr.filter(g => g.team === 'red').length >= 20, 'red groove segments on the sheet');
  assert.ok(gr.filter(g => g.team === 'blue').length >= 15, 'blue groove segments on the sheet');
  // The hero entered its OWN team's groove and rode only that groove,
  // ending frozen wide of the house while the ghost sits on the button.
  assert.equal(entry?.team, 'red', 'hero enters the red groove');
  assert.deepEqual(Object.keys(rideTeams), ['red'], 'hero rides only its own groove');
  assert.ok(dGhost <= HOUSE.button, `without groove the draw ends on the button (${dGhost.toFixed(0)}px)`);
  assert.ok(dHero > HOUSE.r12 + 60, `own groove drags it wide (${dHero.toFixed(0)}px from button)`);
  assert.ok(hero.y > HOUSE.y + 60, 'bent low, away from the target');
  // Stone accounting klop at the frozen frame, charges as spent.
  assert.deepEqual(stoneAccounting(m, st, 'red'),
    { thrown: 4, onSheet: 4, removed: 0, left: 4, total: 8 });
  assert.deepEqual(stoneAccounting(m, st, 'blue'),
    { thrown: 4, onSheet: 4, removed: 0, left: 4, total: 8 });
  for (const team of ['red', 'blue']) {
    const a = stoneAccounting(m, st, team);
    assert.equal(a.thrown, a.onSheet + a.removed, `${team}: thrown = onSheet + removed`);
    assert.equal(a.thrown + a.left, a.total, `${team}: thrown + left = 8`);
    assert.ok(a.onSheet >= 3, `${team}: at least 3 stones on the sheet`);
  }
  assert.equal(m.charges.red, 1, 'red carve charges left 1/3');
  assert.equal(m.charges.blue, 2, 'blue carve charges left 2/3');
  assert.equal(m.skip.name, 'MILO MOSS', 'CPU skip differs from the cover (Vera Vane)');
});

test('shot 03 takeout: blue knocked out of the house, red takes its place, counts klop', () => {
  // Exact ?shot=takeout sequence from main.js (end 6 vs Vera Vane,
  // hammer red, blue throws first), hero frozen mid-slide once the
  // struck blue shot stone is 190px from the button.
  const st = [], gr = [];
  const blueShot = sim(st, gr, 'blue', 988, 418, 72, 1);            // blue on the button
  const dBefore = Math.hypot(blueShot.x - HOUSE.x, blueShot.y - HOUSE.y);
  sim(st, gr, 'red', 880, 300, 56, 1, s => s.x > 430 && s.x < 820); // carve top groove
  sim(st, gr, 'blue', 820, 540, 58, -1);                            // blue guard low
  sim(st, gr, 'red', 800, 610, 56, -1, s => s.x > 450 && s.x < 720);// carve low groove
  sim(st, gr, 'blue', 1050, 540, 73, 1);                            // blue backs the house
  sim(st, gr, 'red', 850, 330, 59, 1);                              // red guard top
  sim(st, gr, 'blue', 790, 275, 57, 1);                             // blue guard top
  const hero = sim(st, gr, 'red', 988, 485, 90, 1, s => s.x < 760, null,
    () => Math.hypot(blueShot.x - HOUSE.x, blueShot.y - HOUSE.y) > 190);
  const dBlue = Math.hypot(blueShot.x - HOUSE.x, blueShot.y - HOUSE.y);
  const dHero = Math.hypot(hero.x - HOUSE.x, hero.y - HOUSE.y);
  const outward = (blueShot.vx * (blueShot.x - HOUSE.x) +
                   blueShot.vy * (blueShot.y - HOUSE.y)) / dBlue;
  // Charges actually spent by the carving throws above: red 3, blue 0.
  const m = newMatch(MODES[0], SKIPS[0]);
  spendCharge(m, 'red'); spendCharge(m, 'red'); spendCharge(m, 'red');
  m.thrown = { red: 4, blue: 4 };
  console.log(`shot03: blue (${blueShot.x.toFixed(0)},${blueShot.y.toFixed(0)}) dButton=${dBefore.toFixed(0)}->${dBlue.toFixed(0)} ` +
    `sp=${speed(blueShot).toFixed(0)} outward=${outward.toFixed(0)} hero (${hero.x.toFixed(0)},${hero.y.toFixed(0)}) ` +
    `dButton=${dHero.toFixed(0)} sp=${speed(hero).toFixed(0)} grooves red=${gr.filter(g => g.team === 'red').length} ` +
    `charges red=${m.charges.red} blue=${m.charges.blue}`);
  // The hit is real: blue sat on the button, now flies fully clear of
  // the house (centre beyond ring + stone radius), still fast, moving
  // away from the button, and still wholly on the sheet.
  assert.ok(dBefore <= HOUSE.button, `blue shot stone starts on the button (${dBefore.toFixed(0)}px)`);
  assert.ok(dBlue > HOUSE.r12 + STONE_R, `blue knocked fully out of the house (${dBlue.toFixed(0)}px)`);
  assert.ok(speed(blueShot) > 100, `blue still flying (${speed(blueShot).toFixed(0)}px/s)`);
  assert.ok(outward > 80, `blue moving away from the button (${outward.toFixed(0)}px/s)`);
  assert.ok(blueShot.x + STONE_R < SHEET.x + SHEET.w && blueShot.y - STONE_R > SHEET.y,
    'blue wholly on the sheet, not clipped by the boards');
  assert.equal(blueShot.dead, false, 'blue not removed at the frozen frame');
  // Red takes its place: stopped/slow inside the red ring, and no
  // other stone is moving or dead — one clean hit, no chain chaos.
  assert.ok(dHero <= HOUSE.r4, `red stops in the red ring where blue sat (${dHero.toFixed(0)}px)`);
  assert.ok(speed(hero) < 40, `red shooter settled (${speed(hero).toFixed(0)}px/s)`);
  for (const s of st) {
    assert.equal(s.dead, false, `${s.team} stone on sheet`);
    if (s !== blueShot && s !== hero)
      assert.ok(speed(s) <= 4, `bystander ${s.team} stone at rest (${speed(s).toFixed(0)}px/s)`);
  }
  assert.ok(gr.filter(g => g.team === 'red').length >= 40, 'red grooves in the ice');
  // Stone accounting klop at the frozen frame, charges as spent.
  assert.deepEqual(stoneAccounting(m, st, 'red'),
    { thrown: 4, onSheet: 4, removed: 0, left: 4, total: 8 });
  assert.deepEqual(stoneAccounting(m, st, 'blue'),
    { thrown: 4, onSheet: 4, removed: 0, left: 4, total: 8 });
  for (const team of ['red', 'blue']) {
    const a = stoneAccounting(m, st, team);
    assert.equal(a.thrown, a.onSheet + a.removed, `${team}: thrown = onSheet + removed`);
    assert.equal(a.thrown + a.left, a.total, `${team}: thrown + left = 8`);
  }
  assert.equal(m.charges.red, 0, 'red carve charges spent 3/3');
  assert.equal(m.charges.blue, 3, 'blue carve charges untouched 3/3');
  assert.equal(m.skip.name, 'VERA VANE', 'CPU skip is the takeout artist');
});

test('shot 04: full 8-end match played through, RED wins 6-5, counts klop', () => {
  // Exact ?shot=end match from main.js: Vera Vane calls blue herself
  // (cpuCall, rng seed 11), red draws soft and takes out late when
  // blue sits shot. No seeded scores — every end below is the result
  // of 16 thrown stones scored by finishEnd, hammer by the rules.
  const m = newMatch(MODES[0], SKIPS[0]);
  const rng = makeRng(11);
  const draws = [[988, 440, 71, 1], [970, 390, 70, -1],
                 [1000, 460, 70, 1], [988, 418, 71, -1]];
  const distButton = s => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
  let stones = [], grooves = [], last = null;
  for (let end = 1; end <= 8; end++) {
    stones = []; grooves = [];
    let blueThrows = 0;
    while (nextThrower(m)) {
      const team = nextThrower(m);
      if (team === 'blue') {
        const call = cpuCall(m, stones, rng);
        const spin = rng() < 0.5 ? -1 : 1;
        const firstBlue = blueThrows++ === 0;
        m.thrown.blue++;
        sim(stones, grooves, 'blue', call.tx, call.ty, call.power, spin,
          end < 8 ? (s => s.x < HOUSE.x - 60)
                  : firstBlue ? (s => s.x > 430 && s.x < 860) : null,
          null, null, m);
      } else {
        const blueIn = stones.filter(s => !s.dead && s.team === 'blue' &&
          distButton(s) <= HOUSE.r12 + STONE_R).sort((a, b) => distButton(a) - distButton(b));
        const redIn = stones.filter(s => !s.dead && s.team === 'red' &&
          distButton(s) <= HOUSE.r12 + STONE_R).sort((a, b) => distButton(a) - distButton(b));
        const left = 8 - m.thrown.red;
        m.thrown.red++;
        if (blueIn.length && (!redIn.length || distButton(blueIn[0]) < distButton(redIn[0])) && left <= 3) {
          sim(stones, grooves, 'red', blueIn[0].x, blueIn[0].y + 10, 88,
            blueIn[0].y > HOUSE.y ? -1 : 1, s => s.x < 700, null, null, m);
        } else {
          const [tx, ty, p, spin] = draws[(m.thrown.red - 1) % draws.length];
          sim(stones, grooves, 'red', tx, ty, p, spin, null, null, null, m);
        }
      }
    }
    last = finishEnd(m, stones);
    if (end < 8) m.thrown = { red: 0, blue: 0 };
  }
  const live = stones.filter(s => !s.dead);
  const grooveSrcs = [...new Set(grooves.map(g => `${g.src}:${g.team}`))];
  console.log(`shot04: final RED ${m.score.red}-${m.score.blue} BLUE ends=` +
    `${m.endScores.map(e => `${e.red}-${e.blue}`).join(' ')} live red=` +
    `${live.filter(s => s.team === 'red').length} blue=${live.filter(s => s.team === 'blue').length} ` +
    `counting=${last.team}:${last.counting.length} groove segments=${grooves.length} ` +
    `grooves=${grooveSrcs.join(',')} charges red=${m.charges.red} blue=${m.charges.blue}`);
  assert.equal(m.phase, 'matchEnd');
  assert.equal(m.winner, 'red', 'player (RED) won the match');
  assert.deepEqual(m.score, { red: 6, blue: 5 });
  assert.deepEqual(m.endScores, [
    { red: 0, blue: 1 }, { red: 0, blue: 1 }, { red: 0, blue: 2 }, { red: 1, blue: 0 },
    { red: 0, blue: 1 }, { red: 1, blue: 0 }, { red: 2, blue: 0 }, { red: 2, blue: 0 },
  ]);
  // End scores add up to the final score, both ways.
  assert.equal(m.endScores.reduce((a, e) => a + e.red, 0), m.score.red);
  assert.equal(m.endScores.reduce((a, e) => a + e.blue, 0), m.score.blue);
  // Final end: red counts two (gold-ringed), at least 2 stones per
  // team still on the sheet, none under the left result panel
  // (x 56-556, y 184-588), exactly two grooves carved in the ice.
  assert.equal(last.team, 'red');
  assert.equal(last.counting.length, 2);
  assert.ok(last.counting.every(s => s.team === 'red' && !s.dead));
  assert.ok(live.filter(s => s.team === 'red').length >= 2, 'at least 2 red on sheet');
  assert.ok(live.filter(s => s.team === 'blue').length >= 2, 'at least 2 blue on sheet');
  for (const s of live)
    assert.ok(!(s.x - STONE_R < 556 && s.x + STONE_R > 56 &&
                s.y - STONE_R < 588 && s.y + STONE_R > 184),
      `${s.team} stone at (${s.x.toFixed(0)},${s.y.toFixed(0)}) clear of the result panel`);
  assert.equal(grooveSrcs.length, 2, `exactly two grooves visible (${grooveSrcs.join(', ')})`);
  assert.ok(grooves.length >= 30, 'grooves are substantial ribbons, not specks');
  // Stone accounting klop in the final end: 8 thrown each, every
  // stone either on the sheet or removed, none left to throw.
  for (const team of ['red', 'blue']) {
    const a = stoneAccounting(m, stones, team);
    assert.equal(a.thrown, 8, `${team} threw all 8`);
    assert.equal(a.thrown, a.onSheet + a.removed, `${team}: thrown = onSheet + removed`);
    assert.equal(a.left, 0, `${team}: stones left 0`);
    assert.equal(a.thrown + a.left, a.total, `${team}: thrown + left = 8`);
  }
  assert.equal(m.skip.name, 'VERA VANE', 'CPU skip shown is the one who played');
});
