// GROOVEWRIGHT match simulation.
//
// One deterministic engine drives three things:
//   1. the scripted screenshot states (a full 8-end match played through
//      the real physics, frozen at four honest moments),
//   2. the cover's decision panel (both branches of the last stone are
//      simulated to rest, so the printed consequences are computed,
//      never typed in by hand),
//   3. nothing in live play — the player throws their own stones there.
//
// Every stone below travels through physics.js exactly as a thrown stone
// does in the game: same friction, same curl, same groove steering,
// same collisions, same hog/back-line culling. The only scripting is
// which calls the two skips make, the way a recorded match would read.

import { HOUSE, HACK, STONE_R, makeRng, clamp, dist, other } from './config.js';
import {
  newStone, stepStone, collideStones, cullStones, anyMoving,
  carveGroove, grooveSteer, speed,
} from './physics.js';
import {
  newMatch, nextThrower, finishEnd, scoreEnd, cpuCall,
  releaseVelocity, powerForDistance, spendCharge, canCarve, MODES, SKIPS,
} from './rules.js';

export const STEP = 1 / 60;          // physics tick for scripted throws
export const clone = (v) => JSON.parse(JSON.stringify(v));

// Sweeping halves the drag, so a brushed stone needs far less release
// weight to travel the same ice: release speed scales by ~0.72, and
// releaseVelocity maps power to speed as v = 90 + 2.8 * power.
export const sweptPower = (power) => clamp((0.72 * (90 + 2.8 * power) - 90) / 2.8, 5, 100);

// ---------------------------------------------------------------- state

export function freshState(mode = MODES[0], skip = SKIPS[0]) {
  return {
    m: newMatch(mode, skip),
    stones: [],          // every stone thrown this end, dead ones included
    grooves: [],         // carved groove points this end, both teams
    throwId: 0,          // increments per throw; a groove knows its source
    lastTrail: [],       // recorded path of the most recent throw
    ghostTrail: [],      // where that throw goes with no groove at all
    struck: null,        // {team, trail, x, y} of a stone knocked flying
    hero: null,          // the stone a screenshot is about, while it slides
  };
}

// Groove force acts only inside GROOVE_RADIUS of a groove point, so
// steering with just the nearby points is exact — and keeps a full
// match simulation fast enough to search seeds in the browser.
function steerNear(grooves, stone, dt, skipSrc = -1) {
  let near = null;
  for (const pt of grooves) {
    if (Math.abs(pt.x - stone.x) < 44 && Math.abs(pt.y - stone.y) < 44) {
      (near ||= []).push(pt);
    }
  }
  if (near) grooveSteer(near, stone, dt, skipSrc);
}

export function snapshot(state, meta = {}) {
  return { ...clone({
    m: state.m, stones: state.stones, grooves: state.grooves,
    throwId: state.throwId, lastTrail: state.lastTrail, lastCall: state.lastCall ?? null,
    ghostTrail: state.ghostTrail, struck: state.struck,
    impact: state.impact ?? null,
  }), hero: state.hero ? clone(state.hero) : null, ...meta };
}

// ------------------------------------------------------------- one throw
//
// call: { team, tx, ty, power, spin, sweep, carve }
//   sweep  brush ahead of the stone while it slides (cuts the drag)
//   carve  spend one charge and cut a groove along the swept path
// opts.freezeAt: stop the clock the first tick the thrown stone crosses
//   this x while still moving — the screenshot moment. The stone keeps
//   its velocity in the snapshot; the decision branches resume from it.
// opts.record: keep the trail (and the no-groove ghost) for drawing.

export function throwStone(state, call, opts = {}) {
  const { m, stones, grooves } = state;
  const stone = newStone(call.team, HACK.x, HACK.y);
  const v = releaseVelocity(HACK, call.tx, call.ty, call.power, call.spin || 0);
  stone.vx = v.vx; stone.vy = v.vy; stone.spin = call.spin || 0;
  stone.moving = true;
  stones.push(stone);
  m.thrown[call.team] += 1;
  state.throwId += 1;
  const id = state.throwId;

  state.lastCall = { team: call.team, kind: call.kind || (call.carve ? 'carve draw' : 'draw'),
    power: call.power, spin: call.spin || 0, sweep: !!call.sweep, carve: !!call.carve };
  const carving = !!(call.carve && canCarve(m, call.team));
  if (carving) spendCharge(m, call.team);

  const trail = [{ x: stone.x, y: stone.y }];
  const struckTrail = [];
  let struckStone = null;
  let impactTick = -1;
  state.impact = null;
  let frozen = false;
  let ticks = 0;

  while (anyMoving(stones) && ticks < 60 * 40) {
    ticks += 1;
    for (const s of stones) {
      if (s.dead || speed(s) <= 0) continue;
      steerNear(grooves, s, STEP, s === stone ? id : -1);
      stepStone(s, STEP, s === stone && !!call.sweep);
    }
    const before = stones.map((s) => speed(s));
    const beforePos = stones.map((s) => ({ x: s.x, y: s.y }));
    collideStones(stones);
    // A stone that was resting IN THE HOUSE and is suddenly flying was
    // struck out of it: record its escape path so the takeout shot can
    // draw it honestly. A guard clipped on the way in does not count —
    // the frame must show a house stone leaving the house.
    stones.forEach((s, i) => {
      if (s !== stone && s.team !== stone.team && before[i] <= 4 && speed(s) > 25 && !struckStone
          && dist(beforePos[i], HOUSE) <= HOUSE.r12) {
        struckStone = s;
        impactTick = ticks;
        state.impact = { ...beforePos[i] };
        struckTrail.push({ ...beforePos[i] });
      }
    });
    if (struckStone && speed(struckStone) > 4) {
      struckTrail.push({ x: struckStone.x, y: struckStone.y });
    }
    if (carving && call.sweep && stone.x > HACK.x + 60 && speed(stone) > 30) {
      carveGroove(grooves, stone, id);
    }
    if (ticks % 3 === 0) trail.push({ x: stone.x, y: stone.y });
    // Freeze on the way out: the struck stone has already crossed the
    // house ring and is leaving, its long recorded trail pointing back
    // to the impact point inside the house, shooter behind the hit.
    // The frame reads as a takeout with no banner at all.
    if (opts.freezeOnStrike && struckStone && struckTrail.length >= 20
        && dist(struckStone, HOUSE) > HOUSE.r12 + 18
        && speed(struckStone) > 9) {
      frozen = true;
      break;
    }
    // Freeze a fixed number of ticks after the impact: the frame
    // just after the hit, shooter settling, struck stone leaving.
    if (opts.freezeAfterImpact && impactTick > 0
        && ticks - impactTick >= opts.freezeAfterImpact) {
      frozen = true;
      break;
    }
    if (opts.freezeAt && stone.x >= opts.freezeAt && speed(stone) > (opts.freezeSpeed ?? 40)) {
      frozen = true;
      break;
    }
  }
  trail.push({ x: stone.x, y: stone.y });
  if (!frozen) cullStones(stones, stone);

  state.lastTrail = trail;
  state.struck = struckStone
    ? { team: struckStone.team, trail: struckTrail, x: struckStone.x, y: struckStone.y, dead: struckStone.dead }
    : null;
  state.hero = frozen ? stone : null;
  if (opts.record !== false) {
    state.ghostTrail = ghostOf(state, call);
  }
  return { stone, frozen, carving, struck: state.struck };
}

// The same release with the grooves taken away: where the stone was
// headed before the ice bent it. Pure re-simulation on clones; the
// resting stones are copied too, so a ghost can still collide.
export function ghostOf(state, call) {
  const stones = state.stones
    .filter((s) => !(s.x === HACK.x && s.y === HACK.y && s.team === call.team))
    .map((s) => ({ ...clone(s), vx: 0, vy: 0 }));
  const stone = newStone(call.team, HACK.x, HACK.y);
  const v = releaseVelocity(HACK, call.tx, call.ty, call.power, call.spin || 0);
  stone.vx = v.vx; stone.vy = v.vy; stone.spin = call.spin || 0;
  stones.push(stone);
  const trail = [{ x: stone.x, y: stone.y }];
  let ticks = 0;
  while (anyMoving(stones) && ticks < 60 * 40) {
    ticks += 1;
    for (const s of stones) if (!s.dead && speed(s) > 0) stepStone(s, STEP, s === stone && !!call.sweep);
    collideStones(stones);
    if (ticks % 4 === 0) trail.push({ x: stone.x, y: stone.y });
  }
  trail.push({ x: stone.x, y: stone.y });
  return trail;
}

// Shot 03 HIT AND STAY: EMBER's red stone rides the neon groove,
// hits FJORD's blue stone on the button, stays in the centre, and
// the blue stone is knocked out of the house. A real simulated
// sequence in one end (blue throws first, hammer red), found by
// searching throw parameters through this same physics:
//   1. FJORD draws to the button (aim 1015,418, spin 0, swept):
//      rests at (1013,403), 29px from the button centre, covering it.
//   2. EMBER carves the neon groove through the house (aim
//      1240,500, spin -1, swept, carve): the stone runs out the
//      back and is removed, the groove bed leads into the centre.
//   3. FJORD's guard is hogged short and removed.
//   4. EMBER throws the hit (aim 988,331, spin 1, takeout weight
//      powerForDistance+28, unswept), frozen 18 ticks after impact:
//      red 17px from the centre, blue 81px out and moving outward,
//      edge gap 50px (about one stone width). Played to rest, red
//      settles 18px from the centre and blue leaves the sheet.
// Every position is sim state; nothing is hand-placed.
export function grooveShot() {
  const state = freshState(MODES[0], SKIPS[0]);
  const draw = (team, tx, ty, spin, carve = false) => throwStone(state, {
    team, tx, ty, spin, sweep: true, carve,
    power: sweptPower(powerForDistance(dist(HACK, { x: tx, y: ty }))),
  }, { record: false });
  draw('blue', 1015, 418, 0);          // FJORD on the button
  draw('red', 1240, 500, -1, true);    // EMBER carves the groove through
  throwStone(state, {                  // FJORD guard hogged, removed
    team: 'blue', tx: 700, ty: 300, spin: -1, sweep: false, carve: false,
    power: powerForDistance(dist(HACK, { x: 700, y: 300 })) - 14,
  }, { record: false });
  const call = {
    team: 'red', kind: 'takeout', tx: HOUSE.x, ty: 331, spin: 1,
    sweep: false, carve: false,
    power: powerForDistance(dist(HACK, { x: HOUSE.x, y: 331 })) + 28,
  };
  throwStone(state, call, { record: false, freezeAfterImpact: 18 });
  return snapshot(state, { caption: 'groove' });
}

// ------------------------------------------------------- decision branch
//
// Resume a frozen last stone two ways — brushed home, or left alone —
// and report what each choice does to the end and to the match. This is
// the arithmetic printed on the cover's decision panel.

export function branchOutcome(snap, sweeping) {
  const stones = clone(snap.stones);
  const grooves = clone(snap.grooves);
  const hero = stones[stones.length - 1];
  let ticks = 0;
  while (anyMoving(stones) && ticks < 60 * 40) {
    ticks += 1;
    for (const s of stones) {
      if (s.dead || speed(s) <= 0) continue;
      steerNear(grooves, s, STEP, s === hero ? snap.throwId : -1);
      stepStone(s, STEP, s === hero && sweeping);
    }
    collideStones(stones);
  }
  cullStones(stones, hero);
  const end = scoreEnd(stones);
  const total = { ...snap.m.score };
  if (end.team) total[end.team] += end.points;
  const winner = total.red === total.blue ? null
    : (total.red > total.blue ? 'red' : 'blue');
  return { stones, end, total, winner, heroRest: { x: hero.x, y: hero.y, dead: hero.dead } };
}

// ---------------------------------------------------------------- calls

const inHouse = (s) => !s.dead && dist(s, HOUSE) <= HOUSE.r12 + STONE_R;
const shotStone = (stones) => stones.filter(inHouse)
  .sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE))[0] || null;

// The red skip's recorded calls. Deliberately ordinary curling: guards
// early, draws to the button, takeouts when blue lies shot late in an
// end — with a seeded wobble so the match reads played, not placed.
export function teamCall(state, team, rng, plan = {}) {
  const { m, stones } = state;
  const thrown = m.thrown[team];
  const shot = shotStone(stones);
  const wob = () => (rng() - 0.5) * 2 * (plan.error ?? 7);

  if (plan.force) return { team, ...plan.force };
  if (shot && shot.team !== team && thrown >= 3 && rng() < 0.92) {
    // Takeout weight at the blue shot stone.
    return {
      team, tx: shot.x + wob() * 0.4, ty: shot.y + wob() * 0.4,
      power: clamp(powerForDistance(dist(HACK, shot)) + 26, 5, 100),
      spin: shot.y >= HOUSE.y ? -1 : 1, sweep: false, carve: false,
    };
  }
  if (thrown <= 1 && rng() < 0.55) {
    // A guard out front, swept so it carves the gold road in.
    const gx = HOUSE.x - HOUSE.r12 - 92 + wob();
    const gy = HOUSE.y + (rng() < 0.5 ? -64 : 64) + wob();
    return {
      team, tx: gx, ty: gy,
      power: sweptPower(powerForDistance(dist(HACK, { x: gx, y: gy }))),
      spin: gy >= HOUSE.y ? 1 : -1, sweep: true, carve: true,
    };
  }
  // Draw to the button, brushed — and carved while charges last, which
  // is exactly how a groove ends up waiting for the hammer stone.
  const tx = HOUSE.x + wob();
  const ty = HOUSE.y + wob();
  return {
    team, tx, ty,
    power: sweptPower(powerForDistance(dist(HACK, { x: tx, y: ty })) + (rng() - 0.5) * 3),
    spin: ty >= HOUSE.y ? 1 : -1, sweep: true,
    carve: canCarve(m, team) && thrown <= 5,
  };
}

export const redCall = (state, rng, plan) => teamCall(state, 'red', rng, plan);

export function blueCall(state, rng) {
  const call = cpuCall(state.m, state.stones, rng);
  const sweep = call.kind !== 'takeout';
  return {
    team: 'blue', tx: call.tx, ty: call.ty,
    power: sweep ? sweptPower(call.power) : call.power,
    spin: call.ty >= HOUSE.y ? 1 : -1,
    sweep,
    carve: call.kind === 'draw' && canCarve(state.m, 'blue') && rng() < 0.7,
    kind: call.kind,
  };
}

// ------------------------------------------------------------ the match
//
// Plays a whole match and keeps the four screenshot moments:
//   price    end 5 — a red stone bent wide by red's own groove
//   cover    end 8 — the last stone, frozen on the neon groove, with
//            both decision branches already simulated
//   end      after the sweep branch is played out: the final score
// Returns null when this seed does not produce the cover's stakes
// (tight score into end 8, red holding hammer, blue lying shot), so the
// caller can walk seeds until the recorded match is the right story.

export function playMatch(seed, plan = {}) {
  const rng = makeRng(seed);
  const state = freshState(MODES[0], SKIPS[plan.skip ?? 0]);
  const shots = {};
  const log = [];

  for (let endNo = 1; endNo <= state.m.endsTotal; endNo += 1) {
    state.stones = [];
    state.grooves = [];
    state.struck = null;
    const scoreIntoEnd = { ...state.m.score };
    const hammer = state.m.hammer;

    while (nextThrower(state.m)) {
      const team = nextThrower(state.m);
      const isLastStone = state.m.thrown.red + state.m.thrown.blue === 15;
      let call = teamCall(state, team, rng, plan);

      // End 8 is played to a plan both skips would recognise: red lays
      // the gold road early, then peels blue stones out of the lane so
      // the hammer stone has a road home.
      if (endNo === 8 && team === 'red' && !isLastStone) {
        const laneBlue = state.stones.filter((st) => st.team === 'blue' && !st.dead
          && st.x > 660 && Math.abs(st.y - HOUSE.y) < 120)
          .sort((a, b) => Math.abs(a.y - HOUSE.y) - Math.abs(b.y - HOUSE.y))[0];
        if (state.m.thrown.red === 0) {
          call = {
            team: 'red', tx: HOUSE.x - 16, ty: HOUSE.y + 44,
            power: sweptPower(powerForDistance(dist(HACK, { x: HOUSE.x - 16, y: HOUSE.y + 44 }))),
            spin: 1, sweep: true, carve: true,
          };
        } else if (laneBlue && state.m.thrown.red >= 2) {
          call = {
            team: 'red', tx: laneBlue.x, ty: laneBlue.y,
            power: clamp(powerForDistance(dist(HACK, laneBlue)) + 32, 5, 100),
            spin: 0, sweep: false, carve: false,
          };
        }
      }

      if (endNo === 8 && team === 'blue' && state.m.thrown.blue === 7) {
        call = {
          team: 'blue', tx: HOUSE.x - 6, ty: HOUSE.y - 30,
          power: sweptPower(powerForDistance(dist(HACK, { x: HOUSE.x - 6, y: HOUSE.y - 30 }))),
          spin: -1, sweep: true, carve: false,
        };
      }

      // End 5, red's third stone: the price of carving. Aim it straight
      // at the button and let red's own groove drag it off line; freeze
      // it mid-bend with the no-groove ghost beside it.
      if (endNo === 5 && team === 'red' && state.m.thrown.red === 2
          && state.grooves.some((g) => g.team === 'red')) {
        call = {
          team: 'red', tx: HOUSE.x, ty: HOUSE.y,
          power: powerForDistance(dist(HACK, HOUSE)),
          spin: 0, sweep: false, carve: false,
        };
        const r = throwStone(state, call, { freezeAt: HOUSE.x - 268, freezeSpeed: 25 });
        if (r.frozen) {
          shots.price = snapshot(state, { caption: 'price', scoreIntoEnd });
          // Play the frozen stone out unswept so the match stays honest.
          resumeFrozen(state, false);
        }
        log.push(`e${endNo} red price-throw`);
        continue;
      }

      // End 7: when blue lies shot and red still has stones, red calls
      // the takeout and the match throw plays out as called.
      const shot = shotStone(state.stones);
      if (endNo === 7 && team === 'red' && shot && shot.team === 'blue'
          && state.m.thrown.red >= 2) {
        call = {
          team: 'red', tx: shot.x, ty: shot.y,
          power: clamp(powerForDistance(dist(HACK, shot)) + 30, 5, 100),
          spin: 0, sweep: false, carve: false,
        };
        const r = throwStone(state, call, { record: false });
        log.push(`e${endNo} red takeout`);
        continue;
      }

      // End 8, last stone of the match: red, hammer in hand, riding
      // the neon groove carved earlier this end. Freeze it on the
      // groove in front of the house — the decision moment.
      if (endNo === 8 && isLastStone && team === 'red') {
        const target = shotStone(state.stones);
        const tx = target && target.team === 'blue' ? target.x : HOUSE.x;
        const ty = target && target.team === 'blue' ? target.y : HOUSE.y;
        call = {
          team, kind: 'draw', tx, ty,
          power: powerForDistance(dist(HACK, { x: tx, y: ty })) - (plan.lastStoneTrim ?? 18),
          spin: 0, sweep: false, carve: false,
        };
        const r = throwStone(state, call, { freezeAt: HOUSE.x - 488 });
        if (!r.frozen) return null;
        shots.cover = snapshot(state, { caption: 'cover', scoreIntoEnd });
        shots.cover.sweepBranch = branchOutcome(shots.cover, true);
        shots.cover.leaveBranch = branchOutcome(shots.cover, false);
        // The recorded match takes the sweep branch home.
        resumeFrozen(state, true);
        log.push('e8 red last stone (swept)');
        continue;
      }

      const r = throwStone(state, call, { record: false });
      log.push(`e${endNo} ${team} ${call.kind || (call.carve ? 'carve' : 'throw')}`
        + ` -> (${r.stone.x.toFixed(0)},${r.stone.y.toFixed(0)})${r.stone.dead ? ' dead' : ''}`);
    }

    const result = finishEnd(state.m, state.stones);
    log.push(`end ${endNo}: ${result.team || 'blank'} ${result.points}`
      + ` | score ${state.m.score.red}-${state.m.score.blue}`
      + ` (into end ${scoreIntoEnd.red}-${scoreIntoEnd.blue}, hammer ${hammer})`);
    if (endNo === 7 && !plan.keepGoing) {
      const tight = Math.abs(state.m.score.red - state.m.score.blue) <= 1;
      if (!tight || state.m.hammer !== 'red' || !shots.price) return null;
    }
    if (endNo === 8) {
      shots.end = snapshot(state, { caption: 'end', scoreIntoEnd, result: clone(result) });
    }
  }

  const cover = shots.cover;
  const ok = cover
    && Math.abs(cover.scoreIntoEnd.red - cover.scoreIntoEnd.blue) <= 1
    && cover.m.hammer === 'red'
    && shots.price && shots.end
    && cover.sweepBranch.winner === 'red'
    && cover.leaveBranch.winner !== 'red';
  if (ok || plan.keepGoing) return { seed, shots, log, final: clone(state.m), ok };
  return null;
}

// Continue a stone that throwStone froze mid-slide, to rest, in place.
export function resumeFrozen(state, sweeping) {
  const hero = state.hero;
  if (!hero) return;
  let ticks = 0;
  while (anyMoving(state.stones) && ticks < 60 * 40) {
    ticks += 1;
    for (const s of state.stones) {
      if (s.dead || speed(s) <= 0) continue;
      steerNear(state.grooves, s, STEP, s === hero ? state.throwId : -1);
      stepStone(s, STEP, s === hero && sweeping);
    }
    collideStones(state.stones);
  }
  cullStones(state.stones, hero);
  state.hero = null;
}

// Walk seeds until a recorded match carries the cover's stakes. The
// search is deterministic: same code, same match, every load.
export function recordedMatch(plan = {}) {
  for (let seed = plan.seedFrom ?? 1; seed < (plan.seedFrom ?? 1) + 4000; seed += 1) {
    const match = playMatch(seed, plan);
    if (match) return match;
  }
  return null;
}

export { other, scoreEnd, shotStone, inHouse };
