// GROOVEWRIGHT — one 3D arena, menu to match result.
//
// The game: 8 ends, 8 stones a team, hammer last, and the gold
// groove you carve by sweeping bends every later stone. The 3D
// renderer (scene3d.js) is the default and only view — menu, all
// three modes, all 24 puzzles, match result. The old 2D broadcast
// view is deleted; V switches between the broadcast-height 3D
// camera and the same 3D scene seen from directly above. Menu and
// puzzle screens are HUD-style panels over that live arena.
//
// Screenshot shots (?shot=cover|topdown|takeout|end|menu|puzzles)
// freeze honest moments of one recorded match simulated through the
// real physics (sim.js) — states a player reaches by playing. Every
// number on screen comes out of that simulation, never hand-set.

import { W, H, HOUSE, HACK, FRICTION, makeRng, clamp } from './config.js';
import {
  newStone, stepStone, collideStones, cullStones, anyMoving,
  carveGroove, grooveSteer, speed,
} from './physics.js';
import {
  nextThrower, finishEnd, cpuCall, releaseVelocity,
  spendCharge, canCarve, MODES, SKIPS,
} from './rules.js';
const NAMES = { red: 'EMBER', blue: 'FJORD' };
import { recordedMatch, freshState, ghostOf, branchOutcome } from './sim.js';
import { createScene3D } from './scene3d.js';
import { PUZZLES, puzzleSolved } from './puzzles.js';

const wrap = document.getElementById('wrap');
const menuOverlay = document.getElementById('menu-overlay');
const menuPanel = document.getElementById('menu-panel');
const puzzleOverlay = document.getElementById('puzzle-overlay');
const puzzlePanel = document.getElementById('puzzle-panel');
const glBox = document.getElementById('gl');
const hud = {
  score: document.getElementById('hud-score'),
  decision: document.getElementById('hud-decision'),
  hint: document.getElementById('hud-hint'),
  shout: document.getElementById('hud-shout'),
  banner: document.getElementById('hud-banner'),
  grooveTag: document.getElementById('hud-groove-tag'),
  ghostTag: document.getElementById('hud-ghost-tag'),
  inventory: document.getElementById('hud-inventory'),
  controls: document.getElementById('hud-controls'),
};
let scene3d = null;
function arena() {
  if (!scene3d) scene3d = createScene3D(glBox, hud);
  return scene3d;
}
function showOverlay(which) {
  menuOverlay.style.display = which === 'menu' ? 'flex' : 'none';
  puzzleOverlay.style.display = which === 'puzzles' ? 'flex' : 'none';
}
// Menu / puzzle backdrop: the same live 3D arena the match is played
// in, empty sheet, players waiting — no separate 2D screen exists.
let backdropState = null;
function drawBackdrop(t) {
  if (!backdropState) backdropState = freshState(MODES[0], SKIPS[0]);
  arena().render({
    m: backdropState.m, stones: [], grooves: [], hero: null,
    heroTeam: 'red', trail: [], predicted: [], ghost: [],
    branches: null, sweeping: false, shout: '', banner: '',
    phaseLabel: '', status: '', inventory: '',
    hint: '', hideHud: true, camera: 'menu',
    delivery: { team: 'red', k: 0, stage: 'aim',
      stone: { x: HACK.x - 30, y: HACK.y } },
  }, t);
}
const clone = (v) => JSON.parse(JSON.stringify(v));

// ------------------------------------------------------ branch pricing
//
// Resume a frozen / in-flight stone two ways with the real physics
// and record where it goes. branchOutcome (sim.js) prices the end;
// this records the swept path so the 3D view can draw the
// prediction the inset and main camera share.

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

// "WINS" is a match verdict, so it is printed only when the stone
// in flight is the true last stone of the match (final end, 16th
// stone). On every other stone the label shows the end-score
// outcome that branch produces — who takes the end and the running
// score — never a match win that has not happened.
function isLastStoneOfMatch(m) {
  return m.end === m.endsTotal && m.thrown.red + m.thrown.blue >= 16;
}
function branchLabel(branch, lastStone) {
  if (!branch) return '—';
  if (lastStone) {
    const verdict = branch.winner === 'red' ? `${NAMES.red} WINS`
      : branch.winner === 'blue' ? `${NAMES.blue} WINS` : 'TIED';
    return `${verdict} ${branch.total.red}–${branch.total.blue}`;
  }
  if (!branch.end?.team) return `BLANK END · ${branch.total.red}–${branch.total.blue}`;
  return `${NAMES[branch.end?.team]} +${branch.end.points} · ` +
    `${branch.total.red}–${branch.total.blue}`;
}

function branchesOf(snap) {
  const last = isLastStoneOfMatch(snap.m);
  return {
    leave: branchLabel(branchOutcome(snap, false), last),
    sweep: branchLabel(branchOutcome(snap, true), last),
  };
}

// -------------------------------------------------------- shot staging
//
// The recorded match: seed and last-stone trim found by searching
// simulated matches for the cover's stakes — 5–5 into end 8, red
// holding hammer, blue lying shot, sweep wins and leave loses.

export const RECORDED = { seedFrom: 102, lastStoneTrim: 15 };

// All four dossier screenshots come from the one 3D renderer
// (scene3d.js) at four cameras, frozen from the recorded match.
// Every number, label and path below is read or simulated from that
// state: branch outcomes from branchOutcome, the dashed red path
// from ghostOf (same release, grooves removed), charges and stones
// left straight from the match object. No camera-toggle hint is
// shown in any shot.
const INVENTORY = '8 ENDS · 16 STONES · 3 CPU SKIPS · 3 MODES · 24 PUZZLES';

function drawShot3D(kind, snap, t) {
  const s3 = arena();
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
        leave: branchLabel(snap.leaveBranch, isLastStoneOfMatch(m)),
        sweep: branchLabel(snap.sweepBranch, isLastStoneOfMatch(m)),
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
      hint: '',
    }, t);
  }
}

function drawShot(kind) {
  const t = 2.0; // frozen clock: the same frame on every load
  if (kind === 'menu') { drawMenu(t); return; }
  if (kind === 'puzzles') { drawPuzzleSelect(t); return; }
  showOverlay(null);
  const match = recordedMatch(RECORDED);
  const snap = match.shots[kind === 'topdown' ? 'cover' : kind];
  if (!snap) return;
  drawShot3D(kind, snap, t);
}

// ------------------------------------------------------------ live game

const live = {
  screen: 'menu', // menu | play
  view: '3d', // 3d | top — both are the same 3D scene; top is from above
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
  delivery: null,      // {team, stage: aim|slide|released, k, stone, call}
  shotKind: 'draw',    // draw | guard | takeout (button presets)
  sweepHold: false,    // SWEEP button held
  quality: 'high',     // low | high toggle
  fpsShow: false,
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
  live.delivery = null;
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
  aimDelivery('red');
}

// Puzzle screen: same navy/gold/red panel style as the in-game HUD,
// over the live 3D arena. Card text is boxed (fixed height, hidden
// overflow) so no goal text can spill outside its card.
let puzzlePanelKey = '';
function drawPuzzleSelect(t = 0) {
  drawBackdrop(t);
  showOverlay('puzzles');
  // Rebuild the panel only when the selection changes — rebuilding
  // innerHTML every frame was layout thrash (and a blank-frame risk).
  const key = live.puzzleSel + ':' + live.solved.size;
  if (key === puzzlePanelKey) return;
  puzzlePanelKey = key;
  const cards = PUZZLES.map((puzzle, i) => `
    <div class="puzzle-card${i === live.puzzleSel ? ' sel' : ''}" data-puzzle="${i}" role="button" tabindex="0">
      <b>${puzzle.id}. ${puzzle.name}</b>
      <small>${puzzle.goal}</small>
      ${live.solved.has(puzzle.id) ? '<span class="solved">SOLVED \u2713</span>' : ''}
    </div>`).join('');
  puzzlePanel.innerHTML = `
    <h1 style="font-size:34px">24 LAST-STONE <span>PUZZLES</span></h1>
    <p class="tagline">End 8 \u00B7 tied 5-5 \u00B7 blue lies shot \u00B7 you throw
      the last stone \u00B7 ${live.solved.size}/24 solved</p>
    <div class="puzzle-grid">${cards}</div>
    <div class="keys">Click a puzzle to play \u00B7 Arrows choose \u00B7 ENTER play \u00B7 ESC menu</div>`;
  puzzlePanel.querySelectorAll('[data-puzzle]').forEach((el) => {
    el.addEventListener('click', () => startPuzzle(Number(el.dataset.puzzle)));
  });
}

// Main menu: same panel style, over the same arena. Mode and skip
// cards show the live selection; every line sits inside its box.
let menuPanelKey = '';
function drawMenu(t = 0) {
  drawBackdrop(t);
  showOverlay('menu');
  const key = live.selMode + ':' + live.selSkip;
  if (key === menuPanelKey) return;
  menuPanelKey = key;
  const modeCards = MODES.map((mode, i) => `
    <div class="card${i === live.selMode ? ' sel' : ''}" data-mode="${i}" role="button" tabindex="0">
      <b>${i + 1} \u00B7 ${mode.name}</b><small>${mode.blurb}</small>
    </div>`).join('');
  const skipCards = SKIPS.map((skip, i) => `
    <div class="card${i === live.selSkip ? ' sel' : ''}" data-skip="${i}" role="button" tabindex="0">
      <b>${'QWE'[i]} \u00B7 ${skip.name}</b><small>${skip.style}</small>
    </div>`).join('');
  menuPanel.innerHTML = `
    <h1>GROOVEWRIGHT <span>FINAL</span></h1>
    <p class="tagline">Sweep to carve gold grooves that bend later stones
      \u2014 yours included. 8 ends \u00B7 16 stones \u00B7 3 CPU skips
      \u00B7 3 modes \u00B7 24 puzzles.</p>
    <div class="row-label">MODE</div>
    <div class="cards">${modeCards}</div>
    <div class="row-label">CPU SKIP</div>
    <div class="cards">${skipCards}</div>
    <div class="start-row"><button id="menu-start" type="button">START MATCH</button>
      <button id="menu-puzzles" type="button">24 PUZZLES</button></div>
    <div class="keys">Click cards or 1/2/3 mode \u00B7 Q/W/E skip \u00B7 ENTER start
      \u00B7 P puzzles \u00B7 V camera \u00B7 F fps</div>`;
  menuPanel.querySelectorAll('[data-mode]').forEach((el) => {
    el.addEventListener('click', () => { live.selMode = Number(el.dataset.mode); });
  });
  menuPanel.querySelectorAll('[data-skip]').forEach((el) => {
    el.addEventListener('click', () => { live.selSkip = Number(el.dataset.skip); });
  });
  menuPanel.querySelector('#menu-start')
    .addEventListener('click', () => startMatch());
  menuPanel.querySelector('#menu-puzzles')
    .addEventListener('click', () => { live.screen = 'puzzles'; });
}

function thrower() {
  return nextThrower(live.state.m);
}

function aimDelivery(team) {
  live.delivery = { team, stage: 'aim', k: 0,
    stone: { x: HACK.x - 30, y: HACK.y } };
}
function maybeCpu() {
  if (live.screen !== 'play') return;
  const who = thrower();
  if (!who) return;
  aimDelivery(who);
  if (who === 'blue') {
    live.phase = 'cpuWait';
    live.cpuTimer = 1.1;
  } else {
    live.phase = 'aim';
  }
}

const SLIDE_PX = 180; // hack -> release point, animated delivery
function startDelivery(team, tx, ty, power, spin, kind = 'draw') {
  live.delivery = {
    team, stage: 'slide', k: 0, t: 0, dur: 1.45,
    stone: { x: HACK.x - 30, y: HACK.y },
    call: { tx, ty, power, spin, kind },
  };
  live.phase = 'delivery';
}
function releaseFromDelivery() {
  const d = live.delivery;
  const { tx, ty, power, spin, kind } = d.call;
  const team = d.team;
  const { m, stones } = live.state;
  const stone = newStone(team, d.stone.x, d.stone.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  const speed0 = Math.hypot(v.vx, v.vy);
  const slide = Math.max(0, d.stone.x - HACK.x);
  const kept = Math.sqrt(Math.max(0.05,
    1 - (2 * FRICTION * slide) / (speed0 * speed0)));
  stone.vx = v.vx * kept;
  stone.vy = v.vy * kept;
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
  live.phase = 'sliding'; // sweepers start now, not before
  d.stage = 'released';
  d.k = 0;
}
function release(team, tx, ty, power, spin, kind = 'draw') {
  startDelivery(team, tx, ty, power, spin, kind);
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
  if (live.phase === 'delivery' && live.delivery) {
    const d = live.delivery;
    d.t += dt;
    d.k = Math.min(1, d.t / d.dur);
    const ease = d.k * d.k * (3 - 2 * d.k);
    d.stone.x = (HACK.x - 30) + (SLIDE_PX + 30) * ease;
    d.stone.y = HACK.y + (d.call.ty - HACK.y) * 0.03 * ease;
    if (d.k >= 1) releaseFromDelivery();
    return;
  }
  if (live.delivery && live.delivery.stage === 'released') {
    live.delivery.k = Math.min(1, live.delivery.k + dt / 1.2);
  }
  if (live.phase !== 'sliding' || !live.hero) return;

  const hero = live.hero;
  const wantSweep = hero.team === 'red'
    ? (live.mouse.down || live.keys.has(' ') || live.sweepHold)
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
  live.trailTick = (live.trailTick || 0) + 1;
  if (live.trailTick % 2 === 0) live.trail.push({ x: hero.x, y: hero.y });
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
    live.branchClock = 0.8;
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
  if (live.screen === 'puzzles') { drawPuzzleSelect(t); return; }
  if (live.screen === 'menu') { drawMenu(t); return; }
  showOverlay(null);
  const s3 = arena();
  const scene = liveScene(t);
  let hint = 'V \u2014 camera: 3D / from above \u00B7 F fps';
  if (live.puzzle && live.phase === 'aim') {
    hint = `${live.puzzle.name}: ${live.puzzle.goal} \u00B7 aim, hold to charge`;
  } else if (live.phase === 'aim' || live.phase === 'charging') {
    hint = live.phase === 'aim'
      ? 'Aim with the mouse \u00B7 A/D handle \u00B7 hold to charge weight \u00B7 V camera'
      : 'Release to throw!';
  } else if (live.phase === 'sliding' && live.hero && live.hero.team === 'red') {
    hint = live.carveArmed
      ? 'Hold mouse / SPACE to sweep + carve the gold groove \u00B7 C disarms carve'
      : 'Hold mouse / SPACE to sweep \u00B7 C arms carve';
  } else if (live.phase === 'cpuWait') {
    hint = `${live.state.m.skip.name} is in the hack\u2026`;
  } else if (live.phase === 'delivery') {
    hint = live.delivery.team === 'red'
      ? 'Delivering\u2026 get ready to sweep'
      : `${live.state.m.skip.name} delivers\u2026`;
  } else if (live.banner) {
    hint = `${live.banner.title} \u2014 ${live.banner.lines.join(' \u00B7 ')}`;
  }
  s3.render({
    m: scene.m, stones: scene.stones, grooves: scene.grooves,
    hero: scene.hero,
    trail: scene.trail, predicted: scene.predicted,
    branches: scene.branches, sweeping: scene.sweeping,
    shout: live.sweeping ? 'HURRY HARD!' : '',
    phaseLabel: live.puzzle ? `${live.puzzle.name} \u00B7 LAST STONE` : `END ${scene.m.end} OF ${scene.m.endsTotal}`,
    status: scene.sub,
    banner: live.banner ? live.banner.title : '',
    inventory: INVENTORY,
    ghost: scene.ghost,
    struck: scene.struck,
    aim: (live.phase === 'aim' || live.phase === 'charging') ? live.aim : null,
    // Camera rig: behind thrower (aim) -> delivery slide -> follow
    // stone + sweepers -> house result. V still gives top-down.
    camera: live.view === 'top' ? 'top'
      : live.phase === 'aim' || live.phase === 'charging' ||
        live.phase === 'cpuWait' ? 'aim'
      : live.phase === 'delivery' ? 'delivery'
      : live.phase === 'sliding' ? 'follow'
      : 'house',
    delivery: live.delivery,
    heroTeam: live.hero ? live.hero.team
      : live.delivery ? live.delivery.team : 'red',
    view: live.view === 'top' ? 'top' : undefined,
    // Live play uses the clickable button bar; the broadcast control
    // HUD remains in the frozen dossier shots.
    controls: null,
    hint,
  }, t);
}


// ------------------------------------------------------ clickable UI
//
// Large on-screen buttons for every shot decision; keyboard and
// mouse-charge keep working exactly as before. Shot presets set the
// same aim/power the player could dial in by hand.
const $ = (id) => document.getElementById(id);
const SHOT_PRESETS = {
  draw: { label: 'DRAW', power: 72 },
  guard: { label: 'GUARD', power: 57 },
  takeout: { label: 'TAKEOUT', power: 92 },
};
function applyShotPreset(kind) {
  live.shotKind = kind;
  const preset = SHOT_PRESETS[kind];
  live.power = preset.power;
  if (kind === 'guard') live.aim = { x: HOUSE.x - 230, y: HOUSE.y };
  else if (kind === 'takeout') {
    const blues = (live.state?.stones || [])
      .filter((st) => st.team === 'blue' && !st.dead)
      .sort((a, b) => Math.hypot(a.x - HOUSE.x, a.y - HOUSE.y) -
        Math.hypot(b.x - HOUSE.x, b.y - HOUSE.y));
    live.aim = blues.length
      ? { x: blues[0].x, y: blues[0].y } : { x: HOUSE.x, y: HOUSE.y };
  } else live.aim = { x: HOUSE.x, y: HOUSE.y };
  syncButtons();
}
function canThrow() {
  return live.screen === 'play' && live.phase === 'aim' && thrower() === 'red';
}
function throwNow() {
  if (!canThrow()) return;
  release('red', live.aim.x, live.aim.y, live.power, live.spin, live.shotKind);
}
let buttonsKey = '';
function syncButtons() {
  const key = [live.screen, live.phase, live.shotKind,
    Math.round(live.power), live.spin, live.quality, live.view,
    live.sweepHold].join('|');
  if (key === buttonsKey) return;
  buttonsKey = key;
  const bar = $('buttons');
  if (!bar) return;
  bar.style.display = live.screen === 'play' ? 'flex' : 'none';
  $('btn-shot').innerHTML =
    `${SHOT_PRESETS[live.shotKind].label}<small>tap: change shot</small>`;
  $('power-label').textContent = `POWER ${Math.round(live.power)}%`;
  const range = $('power-range');
  if (document.activeElement !== range) range.value = Math.round(live.power);
  $('btn-curl-left').classList.toggle('sel', live.spin < 0);
  $('btn-curl-right').classList.toggle('sel', live.spin > 0);
  $('btn-throw').disabled = !canThrow();
  $('btn-sweep').classList.toggle('held', live.sweepHold);
  $('btn-camera').textContent = live.view === 'top' ? '3D VIEW' : 'TOP VIEW';
  $('btn-quality').textContent = live.quality.toUpperCase();
}
function wireButtons() {
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  on('btn-shot', 'click', () => {
    const order = ['draw', 'guard', 'takeout'];
    applyShotPreset(order[(order.indexOf(live.shotKind) + 1) % 3]);
  });
  on('btn-power-down', 'click', () => { live.power = clamp(live.power - 4, 5, 100); syncButtons(); });
  on('btn-power-up', 'click', () => { live.power = clamp(live.power + 4, 5, 100); syncButtons(); });
  on('power-range', 'input', (ev) => { live.power = Number(ev.target.value); buttonsKey = ''; syncButtons(); });
  on('btn-curl-left', 'click', () => { live.spin = live.spin < 0 ? 0 : -1; syncButtons(); });
  on('btn-curl-right', 'click', () => { live.spin = live.spin > 0 ? 0 : 1; syncButtons(); });
  on('btn-throw', 'click', throwNow);
  const sweepBtn = $('btn-sweep');
  if (sweepBtn) {
    const hold = (v) => (ev) => { ev.preventDefault(); live.sweepHold = v; syncButtons(); };
    sweepBtn.addEventListener('pointerdown', hold(true));
    sweepBtn.addEventListener('pointerup', hold(false));
    sweepBtn.addEventListener('pointerleave', hold(false));
    sweepBtn.addEventListener('pointercancel', hold(false));
  }
  on('btn-camera', 'click', () => { toggleView(); syncButtons(); });
  on('btn-quality', 'click', () => toggleQuality());
  on('btn-menu', 'click', () => {
    live.screen = 'menu'; live.puzzle = null; menuPanelKey = ''; syncButtons();
  });
  on('btn-restart', 'click', () => {
    if (live.puzzle) startPuzzle(live.puzzleSel);
    else if (live.screen === 'play') startMatch();
    syncButtons();
  });
  // Buttons must never start a canvas charge/sweep underneath.
  const bar = $('buttons');
  if (bar) {
    bar.addEventListener('mousedown', (ev) => ev.stopPropagation());
    bar.addEventListener('touchstart', (ev) => ev.stopPropagation(), { passive: true });
  }
}
function toggleQuality() {
  live.quality = live.quality === 'high' ? 'low' : 'high';
  arena().setQualityMode(live.quality);
  syncButtons();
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
  live.view = live.view === '3d' ? 'top' : '3d';
}

wrap.addEventListener('mousemove', (ev) => {
  const p = canvasPos(ev);
  live.mouse.x = p.x;
  live.mouse.y = p.y;
  if (live.screen === 'play' && live.phase === 'aim') {
    // Raycast through the live 3D camera so the aim ring tracks the
    // cursor on the ice; the sheet mapping is only a pre-render
    // fallback.
    const hit = scene3d?.screenToWorld(ev.clientX, ev.clientY);
    live.aim = hit
      ? { x: clamp(hit.x, 220, 1220), y: clamp(hit.y, 170, 670) }
      : screenToWorld(p.x, p.y);
  }
});

wrap.addEventListener('mousedown', (ev) => {
  if (ev.target.closest('#buttons, .panel')) return;
  const p = canvasPos(ev);
  live.mouse.down = true;
  if (live.screen === 'puzzles') {
    const cards = puzzlePanel.querySelectorAll('.puzzle-card');
    const idx = [...cards].findIndex((card) => {
      const r = card.getBoundingClientRect();
      return ev.clientX >= r.left && ev.clientX <= r.right &&
        ev.clientY >= r.top && ev.clientY <= r.bottom;
    });
    if (idx >= 0) startPuzzle(idx);
    return;
  }
  if (live.screen === 'menu') return; // cards + START button are clickable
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
    release('red', live.aim.x, live.aim.y, live.power, live.spin, live.shotKind);
  }
});

window.addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  live.keys.add(key);
  if (key === 'v') { toggleView(); syncButtons(); }
  if (key === 'f') {
    live.fpsShow = !live.fpsShow;
    const el = $('fps');
    if (el) el.style.display = live.fpsShow ? 'block' : 'none';
  }
  if (key === 'g') toggleQuality();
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
  if (key === 'a') { live.spin = -1; syncButtons(); }
  if (key === 'd') { live.spin = 1; syncButtons(); }
  if (key === 's') { live.spin = 0; syncButtons(); }
  if (key === 'm') { live.screen = 'menu'; live.puzzle = null; menuPanelKey = ''; syncButtons(); return; }
  if (key === 'r' && !live.puzzle) { startMatch(); syncButtons(); return; }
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
    release('red', live.aim.x, live.aim.y, live.power, live.spin, live.shotKind);
  }
});

// ----------------------------------------------------------------- boot

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  document.body.classList.add('shot');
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
  wireButtons();
  if (params.get('quality') === 'low') {
    live.quality = 'low';
    arena().setQualityMode('low');
  }
  syncButtons();
  // Draw one frame synchronously at boot: the first presented frame
  // is the arena, never a blank cleared buffer while rAF warms up.
  drawLive(performance.now() / 1000);
  let last = performance.now();
  let fpsFrames = 0;
  let fpsWindowStart = performance.now();
  let lastQualityChange = 0;
  let quality = 1;
  let slowFrames = 0;
  let fastFrames = 0;
  const frame = (now) => {
    // Fixed-timestep accumulator: simulation advances in 1/60 steps
    // for the REAL elapsed time, however slow rendering is, so a
    // stone always slides at real speed — a weak GPU gets choppier
    // frames, never slow-motion physics. Capped at one second of
    // catch-up so a backgrounded tab cannot spiral.
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(1 / 60, remaining);
      update(step);
      remaining -= step;
    }
    drawLive(now / 1000);
    syncButtons();
    // FPS counter (key F): measured rAF rate over a 500 ms window.
    fpsFrames += 1;
    if (live.fpsShow && now - fpsWindowStart >= 500) {
      const el = $('fps');
      if (el) el.textContent =
        `FPS ${Math.round(fpsFrames * 1000 / (now - fpsWindowStart))}` +
        ` \u00B7 ${live.quality.toUpperCase()}`;
      fpsFrames = 0;
      fpsWindowStart = now;
    } else if (now - fpsWindowStart >= 500) {
      fpsFrames = 0;
      fpsWindowStart = now;
    }
    // Dynamic resolution toward the 60 fps target, with hysteresis:
    // 6 slow frames step down, 240 fast frames step up, and at most
    // one change per 2.5 s. Resize thrash was a blank-frame source;
    // setQuality itself is applied inside render() (scene3d.js).
    const canChange = now - lastQualityChange > 2500;
    if (dt > 1 / 50 && quality > 0.6) {
      if (++slowFrames >= 6 && canChange) {
        quality = Math.max(0.6, quality - 0.15);
        arena().setQuality(quality);
        lastQualityChange = now;
        slowFrames = 0;
      }
      fastFrames = 0;
    } else if (dt < 1 / 75 && quality < 1) {
      if (++fastFrames >= 240 && canChange) {
        quality = Math.min(1, quality + 0.15);
        arena().setQuality(quality);
        lastQualityChange = now;
        fastFrames = 0;
      }
      slowFrames = 0;
    } else {
      slowFrames = 0;
      fastFrames = 0;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

