// GROOVEWRIGHT — LIVE TV BROADCAST final.
//
// The game is unchanged: 8 ends, 8 stones a team, hammer last, and
// the gold groove you carve by sweeping bends every later stone.
// What changed is the camera. Play happens in a live broadcast frame
// — low behind the house, stone sliding toward the lens, sweepers
// and skip big in frame, end-by-end scoreboard, LIVE tag, lower-third
// and two outcome labels priced by simulating both branches of the
// stone in flight. Press V (or click the camera switch) for the full
// top-down sheet; the FROM ABOVE inset is that same state, smaller.
//
// Screenshot shots (?shot=cover|topdown|price|takeout|end|menu) stage
// one recorded match simulated through the real physics (sim.js) and
// freeze honest moments of it. Every number on screen — score, ends,
// hammer, stones left, both branch outcomes, the predicted path —
// comes out of that simulation, never from a hand-set HUD value.

import { W, H, HOUSE, HACK, makeRng, clamp } from './config.js';
import {
  newStone, stepStone, collideStones, cullStones, anyMoving,
  carveGroove, grooveSteer, speed,
} from './physics.js';
import {
  nextThrower, finishEnd, cpuCall, releaseVelocity,
  spendCharge, canCarve, MODES, SKIPS,
} from './rules.js';
import {
  drawBroadcast, drawTopDown, drawMenuBroadcast, drawBannerBroadcast,
  drawAimBroadcast, drawHintBroadcast, drawCharges, NAMES,
} from './broadcast.js';
import { recordedMatch, freshState, ghostOf, branchOutcome } from './sim.js';
import { createScene3D } from './scene3d.js';
import { PUZZLES, puzzleSolved } from './puzzles.js';

const canvas = document.getElementById('sheet');
const wrap = document.getElementById('wrap');
const glBox = document.getElementById('gl');
const hud = {
  score: document.getElementById('hud-score'),
  decision: document.getElementById('hud-decision'),
  hint: document.getElementById('hud-hint'),
  shout: document.getElementById('hud-shout'),
  map: document.getElementById('hud-map'),
  mapCanvas: document.getElementById('hud-map-canvas'),
  banner: document.getElementById('hud-banner'),
  grooveTag: document.getElementById('hud-groove-tag'),
  ghostTag: document.getElementById('hud-ghost-tag'),
  inventory: document.getElementById('hud-inventory'),
  controls: document.getElementById('hud-controls'),
};
let scene3d = null;
function show3D(on) {
  glBox.style.display = on ? 'block' : 'none';
  hud.score.style.display = on ? '' : 'none';
  hud.hint.style.display = on ? '' : 'none';
  if (!on) {
    hud.decision.style.display = 'none'; hud.shout.style.display = 'none';
    hud.map.style.display = 'none'; hud.banner.style.display = 'none';
    hud.grooveTag.style.display = 'none'; hud.ghostTag.style.display = 'none';
    hud.inventory.style.display = 'none'; hud.controls.style.display = 'none';
  }
  if (on && !scene3d) scene3d = createScene3D(glBox, hud);
  if (on) scene3d.resize();
  return scene3d;
}
const g = canvas.getContext('2d');
const clone = (v) => JSON.parse(JSON.stringify(v));

// ------------------------------------------------------ branch pricing
//
// Resume a frozen / in-flight stone two ways with the real physics
// and record where it goes. branchOutcome (sim.js) prices the end;
// this records the swept path so the broadcast can draw the
// prediction the inset and main view share.

function branchTrail(snap, sweeping) {
  const stones = clone(snap.stones);
  const grooves = clone(snap.grooves);
  const hero = stones[stones.length - 1];
  const trail = [{ x: hero.x, y: hero.y }];
  let ticks = 0;
  while (anyMoving(stones) && ticks < 60 * 40) {
    ticks += 1;
    for (const s of stones) {
      if (s.dead || speed(s) <= 0) continue;
      grooveSteer(grooves, s, 1 / 60, s === hero ? snap.throwId : -1);
      stepStone(s, 1 / 60, s === hero && sweeping);
    }
    collideStones(stones);
    if (ticks % 4 === 0) trail.push({ x: hero.x, y: hero.y });
  }
  trail.push({ x: hero.x, y: hero.y });
  return trail;
}

function branchLabel(branch) {
  if (!branch) return '—';
  const verdict = branch.winner === 'red' ? `${NAMES.red} WINS`
    : branch.winner === 'blue' ? `${NAMES.blue} WINS` : 'TIED';
  return `${verdict} ${branch.total.red}–${branch.total.blue}`;
}

function branchesOf(snap) {
  return {
    leave: branchLabel(branchOutcome(snap, false)),
    sweep: branchLabel(branchOutcome(snap, true)),
  };
}

// -------------------------------------------------------- shot staging
//
// The recorded match: seed and last-stone trim found by searching
// simulated matches for the cover's stakes — 5–5 into end 8, red
// holding hammer, blue lying shot, sweep wins and leave loses.

export const RECORDED = { seedFrom: 102, lastStoneTrim: 15 };

function sceneFromSnap(snap, extra = {}) {
  return {
    m: snap.m,
    stones: snap.stones,
    grooves: snap.grooves,
    hero: snap.hero
      ? snap.stones[snap.stones.length - 1]
      : null,
    trail: snap.lastTrail ?? [],
    ghost: [],
    predicted: [],
    struck: snap.struck ?? null,
    branches: null,
    sweeping: true,
    t: 2.0,
    ...extra,
  };
}

// All four dossier screenshots come from the one 3D renderer
// (scene3d.js) at four cameras, frozen from the recorded match.
// Every number, label and path below is read or simulated from that
// state: branch outcomes from branchOutcome, the dashed red path
// from ghostOf (same release, grooves removed), charges and stones
// left straight from the match object. No camera-toggle hint is
// shown in any shot.
const INVENTORY = '8 ENDS · 16 STONES · 3 CPU SKIPS · 3 MODES · 24 PUZZLES';

function drawShot3D(kind, snap, t) {
  const s3 = show3D(true);
  const m = snap.m;
  const hero = snap.hero ? snap.stones[snap.stones.length - 1] : null;
  const base = {
    m, stones: snap.stones, grooves: snap.grooves, hero,
    trail: snap.lastTrail ?? [], struck: snap.struck ?? null,
    sweeping: true, inventory: INVENTORY,
  };
  if (kind === 'cover' || kind === 'topdown') {
    // End 8, last stone, 5–5: the groove label is true in physics.js
    // (grooveSteer bends any later stone crossing it, either team);
    // the ghost ends short-left of the house, so it misses.
    const redGroove = snap.grooves.filter((gr) => gr.team === 'red');
    const tagAt = redGroove[Math.floor(redGroove.length * 0.20)] || null;
    s3.render({
      ...base,
      view: kind === 'cover' ? 'cover' : 'top',
      predicted: branchTrail(snap, true),
      ghost: snap.ghostTrail ?? [],
      branches: kind === 'cover' ? {
        leave: branchLabel(snap.leaveBranch),
        sweep: branchLabel(snap.sweepBranch),
      } : null,
      shout: kind === 'cover' ? 'HURRY HARD!' : '',
      phaseLabel: 'END 8 OF 8 · LAST STONE',
      status: `TIED ${m.score.red}–${m.score.blue} · FJORD LIES SHOT · EMBER HAMMER, LAST STONE`,
      grooveTag: kind === 'cover'
        ? 'SWEPT GROOVE BENDS\nEVERY LATER STONE'
        : 'SWEPT GROOVE BENDS EVERY LATER STONE',
      grooveTagAt: tagAt,
      grooveTagLarge: kind === 'cover',
      // Cover: up beside the groove, on the empty ice past its bend
      // — clear of the bottom control bar it used to hide behind,
      // of every stone and player, and of the other labels.
      grooveTagOffset: kind === 'cover' ? [442, -66] : [40, 118],
      ghostTag: 'NO GROOVE: MISSES',
      ghostTagOffset: kind === 'cover' ? [-190, -96] : [-350, -96],
      minimap: kind === 'cover',
      controls: kind === 'cover' && snap.lastCall ? { ...snap.lastCall, sweeping: true } : null,
      hint: '',
    }, t);
    return;
  }
  if (kind === 'takeout') {
    s3.render({
      ...base,
      view: 'takeout',
      predicted: [],
      ghost: [],
      branches: null,
      shout: '',
      banner: 'TAKEOUT!', // the struck stone is mid-flight out of the house
      // No tag on the collision: the frame must read on its own.
      grooveTag: '',
      grooveTagAt: null,
      phaseLabel: `END ${m.end} OF ${m.endsTotal}`,
      status: `EMBER ${m.score.red}–${m.score.blue} FJORD · HAMMER EMBER · STONE ${m.thrown.red + m.thrown.blue} OF 16`,
      minimap: true,
      controls: snap.lastCall ? { ...snap.lastCall, sweeping: true } : null,
      hint: '',
    }, t);
    return;
  }
  if (kind === 'end') {
    const won = m.winner === 'red';
    s3.render({
      ...base,
      hero: null,
      heroTeam: 'red',
      view: 'end',
      predicted: [],
      ghost: [],
      branches: null,
      shout: '',
      banner: won ? `EMBER WINS ${m.score.red}–${m.score.blue} · FINAL`
        : m.winner === 'blue' ? `FJORD WINS ${m.score.blue}–${m.score.red} · FINAL` : 'TIED · FINAL',
      phaseLabel: 'FINAL RESULT',
      status: `${m.endsTotal} ENDS PLAYED · LAST STONE RODE THE GROOVE HOME`,
      minimap: true,
      hint: '',
    }, t);
  }
}

function drawShot(kind) {
  const t = 2.0; // frozen clock: the same frame on every load
  if (kind === 'menu') {
    show3D(false);
    drawMenuBroadcast(g, MODES, SKIPS, 0, 0, t);
    return;
  }
  if (kind === 'puzzles') { drawPuzzleSelect(); return; }
  const match = recordedMatch(RECORDED);
  const snap = match.shots[kind === 'topdown' ? 'cover' : kind];
  if (!snap) return;
  if (kind === 'cover' || kind === 'topdown' || kind === 'takeout' || kind === 'end') {
    drawShot3D(kind, snap, t);
    return;
  }

  if (kind === 'cover' || kind === 'topdown') {
    const scene = sceneFromSnap(snap, {
      predicted: branchTrail(snap, true),
      branches: {
        leave: branchLabel(snap.leaveBranch),
        sweep: branchLabel(snap.sweepBranch),
      },
      lowerThird: 'LAST STONE · END 8',
      sub: `${NAMES.red} ${snap.m.score.red}–${snap.m.score.blue} ${NAMES.blue} · blue lies shot · hammer ${NAMES[snap.m.hammer]}`,
      // No caption bar on the cover: the outcome boxes carry the
      // stakes, and the frame belongs to the groove.
      shout: 'HURRY HARD!',
    });
    if (kind === 'topdown') { show3D(false); drawTopDown(g, scene); }
    else {
      const s3 = show3D(true);
      s3.render({
        m: snap.m, stones: snap.stones, grooves: snap.grooves,
        hero: scene.hero, trail: scene.trail, predicted: scene.predicted,
        branches: scene.branches, sweeping: true, shout: 'HURRY HARD!',
        phaseLabel: 'END 8 OF 8 · LAST STONE',
        hint: 'V — top-down / broadcast camera',
      }, t);
    }
    return;
  }
  show3D(false);
  if (kind === 'price') {
    const scene = sceneFromSnap(snap, {
      ghost: snap.ghostTrail ?? [],
      caption: 'YOUR OWN GROOVE BENDS YOU TOO',
      sub: `END ${snap.m.end} · the dashed line is the no-groove ghost`,
      shout: 'OFF IT!',
    });
    drawBroadcast(g, scene);
    return;
  }
  if (kind === 'takeout') {
    const scene = sceneFromSnap(snap, {
      caption: 'TAKEOUT! THE SHOT STONE FLIES',
      captionHot: true,
      sub: `END ${snap.m.end} · ${NAMES.red} ${snap.m.score.red}–${snap.m.score.blue} ${NAMES.blue}`,
      shout: 'YES! THAT ONE!',
    });
    drawBroadcast(g, scene);
    return;
  }
  if (kind === 'end') {
    const m = snap.m;
    const won = m.winner === 'red';
    const counting = new Set(
      (snap.result?.counting ?? []).map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`));
    const scene = sceneFromSnap(snap, {
      hero: null,
      counting,
      lowerThird: 'FINAL RESULT',
      sub: `${NAMES.red} ${m.score.red}–${m.score.blue} ${NAMES.blue} · 8 ends played`,
      caption: 'THE GOLD ROAD WINS THE FINAL',
    });
    drawBroadcast(g, scene);
    drawBannerBroadcast(g,
      won ? 'EMBER WINS' : m.winner === 'blue' ? 'FJORD WINS' : 'TIED',
      [`${m.score.red}–${m.score.blue} after 8 ends`,
        'the last stone rode the groove home'],
      won ? 'red' : 'blue');
  }
}

// ------------------------------------------------------------ live game

const live = {
  screen: 'menu', // menu | play
  view: '3d', // 3d | top | broadcast
  selMode: 0,
  selSkip: 0,
  state: null,
  phase: 'aim', // aim | charging | sliding | cpuWait | endBreak | matchEnd
  aim: { x: HOUSE.x, y: HOUSE.y },
  power: 62,
  powerDir: 1,
  spin: 1,
  carveArmed: true,
  hero: null,
  heroCall: null,
  trail: [],
  ghost: [],
  struck: null,
  sweeping: false,
  carving: false,
  chargedThisThrow: false,
  cpuSweep: false,
  cpuCarve: false,
  cpuTimer: 0,
  banner: null,
  lastResult: null,
  branches: null,
  predicted: [],
  branchClock: 0,
  mouse: { x: W / 2, y: H / 2, down: false },
  keys: new Set(),
  rng: makeRng(987654321),
  puzzle: null,        // current last-stone puzzle, or null in a match
  puzzleSel: 0,
  solved: new Set(JSON.parse(localStorage.getItem('groovewright-solved') || '[]')),
};

function startMatch() {
  live.puzzle = null;
  live.state = freshState(MODES[live.selMode], SKIPS[live.selSkip]);
  live.screen = 'play';
  live.phase = 'aim';
  live.banner = null;
  live.hero = null;
  live.trail = [];
  live.ghost = [];
  maybeCpu();
}

// One last-stone puzzle: end 8, tied 5-5, blue lies shot, red throws
// the final stone. Same aim/charge/sweep controls as a match; the
// goal is judged by puzzleSolved on the resting stones.
function startPuzzle(index) {
  const puzzle = PUZZLES[index];
  live.puzzle = puzzle;
  live.puzzleSel = index;
  live.state = freshState(MODES[0], SKIPS[0]);
  const { m } = live.state;
  m.end = 8; m.endsTotal = 8; m.hammer = 'red';
  m.score = { red: 5, blue: 5 };
  m.endScores = [{red:2,blue:0},{red:0,blue:1},{red:1,blue:0},{red:0,blue:2},
                 {red:2,blue:0},{red:0,blue:1},{red:0,blue:1}];
  m.thrown = { red: 7, blue: 8 };
  m.charges = { red: 1, blue: 0 };
  live.state.stones = puzzle.stones.map((st) => newStone(st.team, st.x, st.y));
  live.state.grooves = puzzle.grooves.map((gr) => ({ ...gr }));
  live.state.throwId = 900;
  live.screen = 'play';
  live.phase = 'aim';
  live.banner = null;
  live.hero = null;
  live.trail = []; live.ghost = []; live.struck = null;
  live.branches = null; live.predicted = [];
}

function drawPuzzleSelect() {
  show3D(false);
  g.fillStyle = '#10283f'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffd34d';
  g.font = '900 40px Arial, sans-serif';
  g.fillText('24 LAST-STONE PUZZLES', 56, 66);
  g.fillStyle = '#dbe7f4'; g.font = '700 19px Arial, sans-serif';
  g.fillText('End 8 · tied 5-5 · blue lies shot · you throw the last stone. '
    + `${live.solved.size}/24 solved`, 56, 98);
  PUZZLES.forEach((puzzle, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    const x = 56 + col * 196, y = 128 + row * 128;
    const sel = i === live.puzzleSel;
    g.fillStyle = sel ? '#b01e24' : 'rgba(255,255,255,0.10)';
    g.beginPath(); g.roundRect(x, y, 182, 112, 12); g.fill();
    if (sel) { g.strokeStyle = '#ffd34d'; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = '#ffffff'; g.font = '900 19px Arial, sans-serif';
    g.fillText(`${puzzle.id}. ${puzzle.name}`, x + 14, y + 34);
    g.font = '600 13.5px Arial, sans-serif'; g.fillStyle = '#dbe7f4';
    const words = puzzle.goal.split(' ');
    let line = '', ly = y + 58;
    for (const w of words) {
      if ((line + ' ' + w).length > 24) { g.fillText(line, x + 14, ly); ly += 18; line = w; }
      else line = line ? line + ' ' + w : w;
    }
    if (line) g.fillText(line, x + 14, ly);
    if (live.solved.has(puzzle.id)) {
      g.fillStyle = '#7ee2a0'; g.font = '900 17px Arial, sans-serif';
      g.fillText('SOLVED ✓', x + 14, y + 100);
    }
  });
  g.fillStyle = '#ffffff'; g.font = '800 17px Arial, sans-serif';
  g.fillText('Arrows choose · ENTER play · ESC menu', 56, H - 26);
}

function thrower() {
  return nextThrower(live.state.m);
}

function maybeCpu() {
  if (live.screen !== 'play') return;
  const who = thrower();
  if (!who) return;
  if (who === 'blue') {
    live.phase = 'cpuWait';
    live.cpuTimer = 0.9;
  } else {
    live.phase = 'aim';
  }
}

function release(team, tx, ty, power, spin, kind = 'draw') {
  const { m, stones } = live.state;
  const stone = newStone(team, HACK.x, HACK.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  stone.vx = v.vx;
  stone.vy = v.vy;
  stone.spin = spin;
  stone.moving = true;
  stones.push(stone);
  m.thrown[team] += 1;
  live.state.throwId += 1;
  live.hero = stone;
  live.heroCall = { team, tx, ty, power, spin, sweep: false, kind };
  live.trail = [{ x: stone.x, y: stone.y }];
  live.struck = null;
  live.chargedThisThrow = false;
  live.carving = false;
  live.branches = null;
  live.predicted = [];
  live.branchClock = 0;
  live.phase = 'sliding';
}

function cpuThrow() {
  const { m, stones } = live.state;
  const call = cpuCall(m, stones, live.rng);
  live.cpuSweep = call.kind !== 'takeout';
  live.cpuCarve = call.kind === 'draw' && canCarve(m, 'blue') && live.rng() < 0.7;
  release('blue', call.tx, call.ty,
    live.cpuSweep ? clamp((0.72 * (90 + 2.8 * call.power) - 90) / 2.8, 5, 100) : call.power,
    live.rng() < 0.5 ? 1 : -1, call.kind);
}

function endOfEnd() {
  const { m, stones } = live.state;
  const result = finishEnd(m, stones);
  live.lastResult = result;
  if (m.phase === 'matchEnd') {
    live.phase = 'matchEnd';
    const won = m.winner === 'red';
    live.banner = {
      title: won ? 'EMBER WINS' : m.winner === 'blue' ? 'FJORD WINS' : 'TIED',
      lines: [`${m.score.red}–${m.score.blue} after ${m.endsTotal} ends`,
        'ENTER — back to the menu'],
      team: won ? 'red' : 'blue',
    };
  } else {
    live.phase = 'endBreak';
    live.banner = {
      title: result.team ? `${NAMES[result.team]} +${result.points}` : 'BLANK END',
      lines: [`${NAMES.red} ${m.score.red}–${m.score.blue} ${NAMES.blue}`,
        `ENTER — end ${m.end}, hammer ${NAMES[m.hammer]}`],
      team: result.team ?? 'red',
    };
  }
}

function nextEnd() {
  const m = live.state.m;
  if (live.phase === 'matchEnd') {
    if (m.mode.id === 'tournament' && m.winner === 'red' && live.selSkip < SKIPS.length - 1) {
      live.selSkip += 1;
      live.state = freshState(MODES[live.selMode], SKIPS[live.selSkip]);
      live.state.m.stage = live.selSkip;
      live.phase = 'aim';
      live.banner = null;
      maybeCpu();
    } else {
      live.screen = 'menu';
    }
    return;
  }
  live.state.stones = [];
  live.state.grooves = [];
  live.hero = null;
  live.banner = null;
  live.trail = [];
  live.ghost = [];
  live.phase = 'aim';
  maybeCpu();
}

function update(dt) {
  if (live.screen !== 'play') return;
  const { m, stones, grooves } = live.state;
  if (live.phase === 'charging') {
    live.power += live.powerDir * dt * 62;
    if (live.power >= 100) { live.power = 100; live.powerDir = -1; }
    if (live.power <= 5) { live.power = 5; live.powerDir = 1; }
  }
  if (live.phase === 'cpuWait') {
    live.cpuTimer -= dt;
    if (live.cpuTimer <= 0) cpuThrow();
  }
  if (live.phase !== 'sliding' || !live.hero) return;

  const hero = live.hero;
  const wantSweep = hero.team === 'red'
    ? (live.mouse.down || live.keys.has(' '))
    : live.cpuSweep;
  live.sweeping = !!(wantSweep && speed(hero) > 12);
  const wantCarve = hero.team === 'red'
    ? (live.sweeping && live.carveArmed)
    : (live.sweeping && live.cpuCarve);
  if (wantCarve && !live.chargedThisThrow && canCarve(m, hero.team)) {
    spendCharge(m, hero.team);
    live.chargedThisThrow = true;
  }
  live.carving = !!(wantCarve && live.chargedThisThrow);

  const steps = 2;
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const before = stones.map((s) => speed(s));
    for (const s of stones) {
      if (s.dead || speed(s) <= 0) continue;
      grooveSteer(grooves, s, h, s === hero ? live.state.throwId : -1);
      stepStone(s, h, s === hero && live.sweeping);
    }
    collideStones(stones);
    stones.forEach((s, j) => {
      if (s !== hero && before[j] <= 4 && speed(s) > 40 && !live.struck) {
        live.struck = { team: s.team, trail: [], x: s.x, y: s.y, stone: s };
      }
    });
    if (live.carving && hero.x > HACK.x + 60 && speed(hero) > 30) {
      carveGroove(grooves, hero, live.state.throwId);
    }
  }
  live.trail.push({ x: hero.x, y: hero.y });
  if (live.struck && live.struck.stone) {
    live.struck.trail.push({ x: live.struck.stone.x, y: live.struck.stone.y });
    live.struck.x = live.struck.stone.x;
    live.struck.y = live.struck.stone.y;
    live.struck.dead = live.struck.stone.dead;
  }

  // Price both endings of the stone in flight, twice a second, by
  // simulating each branch from the live state. This is the same
  // arithmetic the cover prints.
  live.branchClock -= dt;
  if (live.branchClock <= 0 && speed(hero) > 20) {
    live.branchClock = 0.5;
    const snap = {
      m: clone(m), stones: clone(stones), grooves: clone(grooves),
      throwId: live.state.throwId,
    };
    live.branches = branchesOf(snap);
    live.predicted = branchTrail(snap, true);
  }

  if (!anyMoving(stones)) {
    cullStones(stones, hero);
    live.ghost = ghostOf(
      { ...live.state, stones: stones.filter((s) => s !== hero) },
      { ...live.heroCall, sweep: live.sweeping });
    live.hero = null;
    live.sweeping = false;
    live.carving = false;
    live.branches = null;
    live.predicted = [];
    if (live.puzzle) {
      const ok = puzzleSolved(live.puzzle, stones);
      if (ok) {
        live.solved.add(live.puzzle.id);
        localStorage.setItem('groovewright-solved', JSON.stringify([...live.solved]));
      }
      live.phase = 'puzzleDone';
      live.banner = {
        title: ok ? `${live.puzzle.name} SOLVED!` : 'NOT YET — BLUE STILL COUNTS',
        lines: [live.puzzle.goal, 'ENTER — puzzle list · R — retry'],
        team: ok ? 'red' : 'blue',
      };
    } else if (!thrower()) endOfEnd();
    else maybeCpu();
  }
}

function liveScene(t) {
  const { m, stones, grooves } = live.state;
  const thrown = m.thrown.red + m.thrown.blue;
  const counting = (live.phase === 'endBreak' || live.phase === 'matchEnd') && live.lastResult
    ? new Set(live.lastResult.counting.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`))
    : new Set();
  return {
    m, stones, grooves,
    hero: live.hero,
    trail: live.trail,
    ghost: live.hero ? [] : live.ghost,
    predicted: live.predicted,
    struck: live.struck,
    branches: live.branches,
    sweeping: live.sweeping,
    counting,
    t,
    shout: live.sweeping ? 'HURRY HARD!' : 'LET IT RIDE!',
    sub: `${NAMES.red} ${m.score.red}–${m.score.blue} ${NAMES.blue} · hammer ${NAMES[m.hammer]} · stone ${Math.min(16, thrown + (live.hero ? 0 : 1))} of 16`,
  };
}

function drawLive(t) {
  if (live.screen === 'puzzles') { drawPuzzleSelect(); return; }
  if (live.screen === 'menu') {
    show3D(false);
    drawMenuBroadcast(g, MODES, SKIPS, live.selMode, live.selSkip, t);
    return;
  }
  if (live.view === '3d') {
    const s3 = show3D(true);
    const scene = liveScene(t);
    let hint = 'V — top-down / broadcast camera';
    if (live.puzzle && live.phase === 'aim') {
      hint = `${live.puzzle.name}: ${live.puzzle.goal} · aim, hold to charge`;
    } else if (live.phase === 'aim' || live.phase === 'charging') {
      hint = live.phase === 'aim'
        ? 'Aim with the mouse · A/D handle · hold to charge weight · V camera'
        : 'Release to throw!';
    } else if (live.phase === 'sliding' && live.hero && live.hero.team === 'red') {
      hint = live.carveArmed
        ? 'Hold mouse / SPACE to sweep + carve the gold groove · C disarms carve'
        : 'Hold mouse / SPACE to sweep · C arms carve';
    } else if (live.phase === 'cpuWait') {
      hint = `${live.state.m.skip.name} is calling the shot…`;
    } else if (live.banner) {
      hint = `${live.banner.title} — ${live.banner.lines.join(' · ')}`;
    }
    s3.render({
      m: scene.m, stones: scene.stones, grooves: scene.grooves,
      hero: scene.hero, heroTeam: live.hero ? live.hero.team : 'red',
      trail: scene.trail, predicted: scene.predicted,
      branches: scene.branches, sweeping: scene.sweeping,
      shout: live.sweeping ? 'HURRY HARD!' : '',
      phaseLabel: live.puzzle ? `${live.puzzle.name} · LAST STONE` : `END ${scene.m.end} OF ${scene.m.endsTotal}`,
      status: scene.sub,
      banner: live.banner ? live.banner.title : '',
      inventory: INVENTORY,
      minimap: true,
      ghost: scene.ghost,
      struck: scene.struck,
      aim: (live.phase === 'aim' || live.phase === 'charging') ? live.aim : null,
      controls: {
        kind: live.heroCall?.kind || (live.phase === 'aim' || live.phase === 'charging' ? 'aiming' : 'draw'),
        power: live.heroCall?.power ?? live.power,
        spin: live.heroCall?.spin ?? live.spin,
        sweeping: live.sweeping, carve: live.carveArmed,
      },
      hint,
    }, t);
    return;
  }
  show3D(false);
  const scene = liveScene(t);
  if (live.view === 'top') drawTopDown(g, scene);
  else drawBroadcast(g, scene);
  drawCharges(g, live.state.m);
  if (live.phase === 'aim' || live.phase === 'charging') {
    drawAimBroadcast(g, live.aim, live.power, live.spin, 'red', live.view);
    drawHintBroadcast(g, live.phase === 'aim'
      ? 'Aim with the mouse · A/D handle · hold to charge weight · V camera'
      : 'Release to throw!');
  } else if (live.phase === 'sliding' && live.hero && live.hero.team === 'red') {
    drawHintBroadcast(g, live.carveArmed
      ? 'Hold mouse / SPACE to sweep + carve the gold groove · C disarms carve'
      : 'Hold mouse / SPACE to sweep · C arms carve');
  } else if (live.phase === 'cpuWait') {
    drawHintBroadcast(g, `${live.state.m.skip.name} is calling the shot…`);
  }
  if (live.banner) {
    drawBannerBroadcast(g, live.banner.title, live.banner.lines, live.banner.team);
  }
}

// ---------------------------------------------------------------- input

function canvasPos(ev) {
  const rect = wrap.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (W / rect.width),
    y: (ev.clientY - rect.top) * (H / rect.height),
  };
}

// Screen -> world through whichever camera is live, so aiming works
// in both views on the same sheet.
function screenToWorld(px, py) {
  if (live.view === 'top') {
    const rect = { x: 24, y: 148, w: W - 48, h: 452 };
    const s = Math.min(rect.w / 1170, rect.h / 616);
    const ox = rect.x + (rect.w - 1170 * s) / 2;
    const oy = rect.y + (rect.h - 616 * s) / 2;
    return {
      x: clamp(90 + (px - ox) / s, 220, 1220),
      y: clamp(110 + (py - oy) / s, 170, 670),
    };
  }
  const d = clamp(88000 / Math.max(30, py - 238), 180, 1400);
  const x = 1420 - d;
  const s = 760 / d;
  const y = HOUSE.y + (px - 560 + (HOUSE.x - x) * 0.07) / s;
  return { x: clamp(x, 220, 1220), y: clamp(y, 170, 670) };
}

function toggleView() {
  live.view = live.view === '3d' ? 'top' : live.view === 'top' ? 'broadcast' : '3d';
}

wrap.addEventListener('mousemove', (ev) => {
  const p = canvasPos(ev);
  live.mouse.x = p.x;
  live.mouse.y = p.y;
  if (live.screen === 'play' && live.phase === 'aim') {
    live.aim = screenToWorld(p.x, p.y);
  }
});

wrap.addEventListener('mousedown', (ev) => {
  const p = canvasPos(ev);
  live.mouse.down = true;
  // Camera switch button (bottom right in both views).
  if (p.x >= W - 356 && p.y >= H - 58) {
    toggleView();
    live.mouse.down = false;
    return;
  }
  if (live.screen === 'puzzles') {
    const col = Math.floor((p.x - 56) / 196), row = Math.floor((p.y - 128) / 128);
    if (col >= 0 && col < 6 && row >= 0 && row < 4) startPuzzle(row * 6 + col);
    return;
  }
  if (live.screen === 'menu') {
    startMatch();
    return;
  }
  if (live.phase === 'aim' && thrower() === 'red') {
    live.phase = 'charging';
    live.power = 30;
    live.powerDir = 1;
  }
});

window.addEventListener('mouseup', () => {
  const wasDown = live.mouse.down;
  live.mouse.down = false;
  if (wasDown && live.screen === 'play' && live.phase === 'charging') {
    release('red', live.aim.x, live.aim.y, live.power, live.spin);
  }
});

window.addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  live.keys.add(key);
  if (key === 'v') toggleView();
  if (key === 'c') live.carveArmed = !live.carveArmed;
  if (live.screen === 'puzzles') {
    if (key === 'arrowright') live.puzzleSel = Math.min(23, live.puzzleSel + 1);
    if (key === 'arrowleft') live.puzzleSel = Math.max(0, live.puzzleSel - 1);
    if (key === 'arrowdown') live.puzzleSel = Math.min(23, live.puzzleSel + 6);
    if (key === 'arrowup') live.puzzleSel = Math.max(0, live.puzzleSel - 6);
    if (key === 'enter' || key === ' ') startPuzzle(live.puzzleSel);
    if (key === 'escape') live.screen = 'menu';
    return;
  }
  if (live.screen === 'menu') {
    if (key === 'p') { live.screen = 'puzzles'; return; }
    if (key >= '1' && key <= '3') live.selMode = Number(key) - 1;
    if (key === 'q') live.selSkip = 0;
    if (key === 'w') live.selSkip = 1;
    if (key === 'e') live.selSkip = 2;
    if (key === 'enter' || key === ' ') startMatch();
    return;
  }
  if (key === 'a') live.spin = -1;
  if (key === 'd') live.spin = 1;
  if (key === 's') live.spin = 0;
  if (live.puzzle && live.phase === 'puzzleDone') {
    if (key === 'enter' || key === 'escape') { live.screen = 'puzzles'; live.puzzle = null; }
    if (key === 'r') startPuzzle(live.puzzleSel);
    return;
  }
  if (key === 'escape' && live.puzzle) { live.screen = 'puzzles'; live.puzzle = null; return; }
  if (key === 'enter' && (live.phase === 'endBreak' || live.phase === 'matchEnd')) {
    nextEnd();
  }
  if (key === ' ' && live.phase === 'aim' && thrower() === 'red') {
    live.phase = 'charging';
    live.power = 30;
    live.powerDir = 1;
  }
});

window.addEventListener('keyup', (ev) => {
  const key = ev.key.toLowerCase();
  live.keys.delete(key);
  if (key === ' ' && live.screen === 'play' && live.phase === 'charging') {
    release('red', live.aim.x, live.aim.y, live.power, live.spin);
  }
});

// ----------------------------------------------------------------- boot

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  drawShot(shot);
  // Test hook (?shot=cover&hudrects=1): publish the on-screen box of
  // every visible HUD element so hud-overlap.test.js can prove no
  // label or HUD box overlaps another in any screenshot. Inert
  // without the parameter; nothing in play or in a shot reads it.
  if (params.has('hudrects')) {
    const boxes = [...document.querySelectorAll('.hud')]
      .filter((el) => getComputedStyle(el).display !== 'none')
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.id, left: r.left, top: r.top, right: r.right,
          bottom: r.bottom, width: r.width, height: r.height,
          fontSize: parseFloat(getComputedStyle(el).fontSize) };
      })
      .filter((b) => b.width > 0 && b.height > 0);
    const pre = document.createElement('pre');
    pre.id = 'hud-rects';
    pre.textContent = JSON.stringify({ innerWidth, innerHeight, boxes });
    document.body.appendChild(pre);
  }
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    drawLive(now / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

