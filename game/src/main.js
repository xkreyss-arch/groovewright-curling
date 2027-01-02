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
// Screenshot shots (?shot=cover|topdown|groove|delivery|end|menu|puzzles)
// freeze honest moments of one recorded match simulated through the
// real physics (sim.js) — states a player reaches by playing. Every
// number on screen comes out of that simulation, never hand-set.

import { W, H, HOUSE, HACK, FRICTION, makeRng, clamp, dist } from './config.js';
import {
  newStone, stepStone, collideStones, cullStones, anyMoving,
  carveGroove, grooveSteer, speed,
} from './physics.js';
import {
  nextThrower, finishEnd, cpuCall, releaseVelocity,
  spendCharge, canCarve, MODES, SKIPS, powerForDistance,
} from './rules.js';
const NAMES = { red: 'EMBER', blue: 'FJORD' };
import { recordedMatch, freshState, ghostOf, branchOutcome, grooveShot, throwStone, sweptPower } from './sim.js';
import { createScene3D } from './scene3d.js';
import { PUZZLES, puzzleSolved } from './puzzles.js';
import {
  soundUnlock, soundMuted, soundToggleMute, soundSlide,
  soundCollision, soundCrowd, soundRelease,
} from './sound.js';
import { scoreEnd } from './rules.js';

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
  notes: [0, 1, 2, 3].map((i) => document.getElementById(`hud-note-${i}`)),
  inventory: document.getElementById('hud-inventory'),
  controls: document.getElementById('hud-controls'),
  minimap: document.getElementById('hud-minimap'),
  readout: document.getElementById('hud-readout'),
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

// OPTIONS BEFORE THE THROW: the three calls the skip weighed for the final
// stone, each re-simulated from release through the real physics
// (throwStone on clones of the resting stones + grooves as they lie).
// Draw = swept to the button; tap = soft hit on the shot stone
// (distance power + 6); takeout = full weight (+ 26, the same
// formula teamCall uses). Results are the simulated match verdicts.
function lastStonePlan(snap) {
  const rest = snap.stones.slice(0, -1);
  const shot = rest.filter((st) => !st.dead && dist(st, HOUSE) <= HOUSE.r12 + 24)
    .sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE))[0];
  const calls = [
    { name: 'DRAW', note: 'swept to button', call: {
      team: 'red', kind: 'draw', tx: HOUSE.x, ty: HOUSE.y, spin: 0,
      sweep: true, carve: false,
      power: sweptPower(powerForDistance(dist(HACK, HOUSE))) } },
    { name: 'TAP', note: 'soft hit', call: {
      team: 'red', kind: 'tap', tx: shot.x, ty: shot.y,
      spin: shot.y >= HOUSE.y ? 1 : -1, sweep: false, carve: false,
      power: powerForDistance(dist(HACK, shot)) + 6 } },
    { name: 'TAKEOUT', note: 'full weight', call: {
      team: 'red', kind: 'takeout', tx: shot.x, ty: shot.y,
      spin: shot.y >= HOUSE.y ? 1 : -1, sweep: false, carve: false,
      power: powerForDistance(dist(HACK, shot)) + 26 } },
  ];
  return calls.map(({ name, note, call }) => {
    const state = {
      m: clone(snap.m), stones: clone(rest), grooves: clone(snap.grooves),
      throwId: snap.throwId, lastTrail: [], ghostTrail: [],
      struck: null, hero: null,
    };
    state.m.thrown.red -= 1; // the last stone, not yet thrown
    throwStone(state, call, { record: false });
    const end = scoreEnd(state.stones);
    const total = { ...snap.m.score };
    if (end.team) total[end.team] += end.points;
    const winner = total.red === total.blue ? null
      : (total.red > total.blue ? 'red' : 'blue');
    return { name, note,
             result: branchLabel({ end, total, winner }, isLastStoneOfMatch(snap.m)) };
  });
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
  document.body.dataset.shot = kind; // per-shot HUD placement (CSS)
  const s3 = arena();
  const m = snap.m;
  const hero = snap.hero ? snap.stones[snap.stones.length - 1] : null;
  // Screenshot-direction variants: ?shot=cover&cam=A|B|C picks a
  // camera from scene3d SHOT_CAMS; no &cam = the picked default.
  const camVariant = new URLSearchParams(location.search).get('cam');
  const base = {
    shotCam: true, camVariant,
    m, stones: snap.stones, grooves: snap.grooves, hero,
    trail: snap.lastTrail ?? [], struck: snap.struck ?? null,
    sweeping: true,
    // Cover: one bold inventory strip across the bottom. The
    // other three shots keep the small inventory pill.
    inventory: kind === 'cover' || kind === 'groove'
      ? '24 PUZZLES \u00B7 3 CPU SKIPS \u00B7 3 MODES \u00B7 8 ENDS \u00B7 16 STONES'
      : INVENTORY,
    inventoryStrip: kind === 'cover' || kind === 'groove',
  };
  if (kind === 'cover' || kind === 'topdown') {
    // End 8, last stone, 5–5: the groove label is true in physics.js
    // (grooveSteer bends any later stone crossing it, either team);
    // the ghost ends short-left of the house, so it misses.
    const redGroove = snap.grooves.filter((gr) => gr.team === 'red');
    const tagAt = redGroove[Math.floor(redGroove.length * 0.20)] || null;
    // Top-down is the information shot: which stones count right
    // now, how far the shot stone and the last stone sit from the
    // button, and where each choice sends the stone — every number
    // computed from this state (scoreEnd + branch simulations),
    // distances in metres at the sheet's own scale (house radius
    // 152px = 1.83m).
    const metres = (px) => (px * 1.83 / HOUSE.r12).toFixed(2);
    const distButton = (s) => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
    const countingNow = scoreEnd(snap.stones);
    const shotStone = countingNow.counting[0] || null;
    const sweepTrail = branchTrail(snap, true);
    const leaveTrail = branchTrail(snap, false);
    const annotations = kind === 'topdown' && shotStone ? [
      { text: `${NAMES[countingNow.team]} COUNTS ${countingNow.points} · ` +
          `${metres(distButton(shotStone))} m TO BUTTON`,
        at: shotStone, dx: 30, dy: -86 },
      { text: `LAST STONE · ${metres(distButton(hero))} m TO BUTTON`,
        at: hero, dx: -200, dy: -104 },
      { text: `SWEEP IT: ${branchLabel(snap.sweepBranch, isLastStoneOfMatch(m))}`,
        at: sweepTrail[sweepTrail.length - 1], dx: -30, dy: 112 },
      { text: `LEAVE IT: ${branchLabel(snap.leaveBranch, isLastStoneOfMatch(m))}`,
        at: leaveTrail[leaveTrail.length - 1], dx: -60, dy: -84 },
    ] : null;
    s3.render({
      ...base,
      view: kind === 'cover' ? 'cover' : 'top',
      predicted: sweepTrail,
      leavePath: kind === 'topdown' ? leaveTrail : null,
      counting: kind === 'topdown' ? countingNow.counting : null,
      annotations,
      ghost: snap.ghostTrail ?? [],
      branches: kind === 'cover' ? {
        leave: branchLabel(snap.leaveBranch, isLastStoneOfMatch(m)),
        sweep: branchLabel(snap.sweepBranch, isLastStoneOfMatch(m)),
      } : null,
      plan: kind === 'cover' ? lastStonePlan(snap) : null,
      minimap: kind === 'cover',
      readout: '',
      shout: '', // SWEEP IT already says it; no pill over the skip's head
      phaseLabel: 'END 8 OF 8 · LAST STONE',
      status: `TIED ${m.score.red}–${m.score.blue} · FJORD LIES SHOT · EMBER HAMMER, LAST STONE`,
      // Top-down carries exactly four labels (the annotations
      // above); the groove sentence lives on the cover only, so it
      // is never a smaller duplicate here.
      grooveTag: kind === 'cover'
        ? 'SWEEP A NEON GROOVE.\nLATER STONES RIDE IT.' : '',
      grooveTagAt: tagAt,
      grooveTagLarge: kind === 'cover',
      // Cover headline: the biggest text in the frame, on the empty
      // ice right of the groove's bend, above the LEAVE IT / SWEEP
      // IT panels in the bottom-right corner — clear of stones,
      // players, the groove and the bottom bar. True in physics.js:
      // carveGroove lays the track, grooveSteer bends every later
      // stone that crosses it (either team).
      grooveTagOffset: kind === 'cover' ? [445, -262] : [40, 118],
      ghostTag: kind === 'cover' ? 'NO GROOVE: MISSES' : '',
      ghostTagOffset: kind === 'cover' ? [-190, -96] : [-350, -96],
      // Compact shot bar above the inventory strip: the real call
      // (kind/power/spin from the recorded last throw) + stones left.
      controls: kind === 'cover' && snap.lastCall ? {
        kind: snap.lastCall.kind, power: snap.lastCall.power,
        spin: snap.lastCall.spin, sweeping: true, compact: true,
      } : null,
      hint: '',
    }, t);
    return;
  }
  if (kind === 'groove') {
    // Shot 03 HIT AND STAY: frozen 18 ticks after impact from the
    // real simulated throw in sim.js grooveShot — EMBER red at the
    // centre (17px from the button), FJORD blue knocked outward
    // (83px from the button, edge gap 51px, about one stone width),
    // the impact burst at the contact point between the stones,
    // one light streak back along blue's escape, the navy/neon
    // groove leading into the red stone. Exactly two labels, both
    // clear of the stones and the groove, plus the same scoreboard
    // (top-left), minimap (top-right) and inventory strip (bottom)
    // the other shots carry — none of them covers a stone, the
    // groove, a label or the button.
    const blue = snap.stones[0];
    // Contact point: one stone radius back from blue's pre-impact
    // centre along its escape direction — between the two stones.
    const esc = snap.struck.trail;
    const escDx = esc[esc.length - 1].x - esc[0].x;
    const escDy = esc[esc.length - 1].y - esc[0].y;
    const escLen = Math.hypot(escDx, escDy) || 1;
    const contact = { x: snap.impact.x - (escDx / escLen) * 24,
      y: snap.impact.y - (escDy / escLen) * 24 };
    s3.render({
      ...base,
      view: 'groove',
      sweeping: false,
      trail: [],
      predicted: [],
      predictedDashed: false,
      ghost: [],
      branches: null,
      plan: null,
      minimap: true,
      impactBurst: { ...snap.impact, contact, seed: 20270102, k: 1 },
      tiltStruck: true,
      annotations: [
        { text: 'KNOCKED OUT', at: blue, dx: 170, dy: -110 },
        { text: 'OUR STONE HOLDS THE CENTER', at: hero, dx: 230, dy: 190 },
      ],
      readout: '',
      shout: '',
      banner: '',
      grooveTag: '',
      ghostTag: '',
      phaseLabel: `END ${m.end} OF ${m.endsTotal} \u00B7 HIT AND STAY`,
      status: '',
      controls: null,
      hint: '',
    }, t);
    return;
  }
  if (kind === 'delivery') {
    // Shot 04: the hammer delivery itself, frozen mid-slide from
    // the same recorded state the cover sweeps home — end 8, tied
    // 5-5, FJORD lying shot, EMBER throwing the last stone. The
    // resting stones and grooves are exactly as they lie before
    // the throw; the delivery stone sits where the live slide
    // animation puts it at k=0.84 (stone x = 128 + 210 * ease,
    // ease = 0.16 + 0.84 * ((0.84 - 0.48) / 0.52)^1.35 = 0.671,
    // so x = 269), on the neon groove the earlier carves laid
    // down the sheet. Same deliver() pose a player sees in play.
    const mBefore = clone(m);
    mBefore.thrown.red -= 1; // the last stone, not yet released
    s3.render({
      ...base,
      m: mBefore,
      stones: snap.stones.slice(0, -1),
      hero: null,
      heroTeam: 'red',
      view: 'delivery',
      camera: 'delivery',
      delivery: { team: 'red', stage: 'slide', k: 0.84,
        stone: { x: 269, y: HACK.y } },
      trail: [],
      predicted: [],
      ghost: [],
      branches: null,
      plan: null,
      minimap: false,
      readout: '',
      shout: '',
      banner: '',
      grooveTag: '',
      ghostTag: '',
      controls: null,
      phaseLabel: 'END 8 OF 8 · LAST STONE',
      status: `TIED ${m.score.red}–${m.score.blue} · FJORD LIES SHOT · EMBER HAMMER, LAST STONE`,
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
  if (kind === 'groove') { drawShot3D(kind, grooveShot(), t); return; }
  const match = recordedMatch(RECORDED);
  const snap = match.shots[kind === 'topdown' || kind === 'delivery' ? 'cover' : kind];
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
  aimLocked: true, // default call starts locked; click ice to move it
  power: 62,
  powerDir: 1,
  spin: 1,
  carveArmed: true,
  hero: null,
  heroCall: null,
  trail: [],
  ghost: [],
  struck: null,
  impactBurst: null,   // {x, y, contact, seed, k} hard-hit burst
  impactAge: 0,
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
  feedback: null,      // {reason, target, trail} after a failed shot
  reaction: null,      // {team, good} while players react to a result
  reactionTimer: 0,
  pendingAfterReaction: null,
  preThrow: null,      // snapshot before the player's throw (RETRY)
  aimTrail: [],        // predicted path while aiming (real sim)
  aimTrailKey: '',
  solved: new Set((() => {
    try { return JSON.parse(localStorage.getItem('groovewright-solved') || '[]'); }
    catch { return []; }
  })()),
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
  live.feedback = null; live.reaction = null; live.preThrow = null;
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
  live.trail = []; live.ghost = []; live.struck = null; live.impactBurst = null;
  live.branches = null; live.predicted = [];
  live.feedback = null; live.reaction = null; live.preThrow = null;
  // Every puzzle starts with its own sensible call (the proven
  // solution's shot type, weight and handle) — nothing carries
  // over from the previous puzzle or match.
  const sol = puzzle.solution;
  live.shotKind = puzzle.kind === 'takeout' ? 'takeout' : 'draw';
  live.power = sol.power;
  live.spin = sol.spin;
  live.aim = { x: sol.tx, y: sol.ty };
  live.aimLocked = true; // puzzle default never depends on the cursor
  live.carveArmed = true;
  live.sweepHold = false;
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
      <small${puzzle.kind === 'groove' ? ' class="groove-goal"' : ''}>${puzzle.goal}</small>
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
    <p class="tagline">Sweep to carve <span class="groove-word">neon grooves</span> that bend later stones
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
  if (who === 'red' && !live.puzzle) defaultShotForTurn();
  if (who === 'blue') {
    live.phase = 'cpuWait';
    live.cpuTimer = 1.1;
  } else {
    live.phase = 'aim';
  }
}

// Every turn starts with its own sensible call, computed from the
// stones on the sheet — never whatever the last puzzle/turn left in
// the controls. Blue lying shot in the house: takeout weight at it.
// Red lying shot: a guard in front. Otherwise a draw to the button.
function defaultShotForTurn() {
  const stones = (live.state?.stones || []).filter((st) => !st.dead);
  const inHouseStones = stones
    .filter((st) => Math.hypot(st.x - HOUSE.x, st.y - HOUSE.y) <= HOUSE.r12)
    .sort((a, b) => Math.hypot(a.x - HOUSE.x, a.y - HOUSE.y) -
      Math.hypot(b.x - HOUSE.x, b.y - HOUSE.y));
  const shot = inHouseStones[0];
  if (shot && shot.team === 'blue') {
    live.shotKind = 'takeout';
    live.power = 92;
    live.spin = shot.y >= HOUSE.y ? -1 : 1;
    live.aim = { x: shot.x, y: shot.y };
  } else if (shot && shot.team === 'red') {
    live.shotKind = 'guard';
    live.power = 57;
    live.spin = 1;
    live.aim = { x: HOUSE.x - 230, y: HOUSE.y };
  } else {
    live.shotKind = 'draw';
    live.power = 72;
    live.spin = 1;
    live.aim = { x: HOUSE.x, y: HOUSE.y };
  }
  live.aimLocked = true; // turn default starts locked on its call
  live.carveArmed = true;
  live.sweepHold = false;
  live.aimTrailKey = '';
}

// Predicted path while aiming: the real physics, cloned — same
// release velocity, groove steering and collisions the throw will
// get, without sweeping. Recomputed only when the call changes.
function predictedAimTrail() {
  if (!live.state) return [];
  const key = [live.aim.x.toFixed(0), live.aim.y.toFixed(0),
    Math.round(live.power), live.spin, live.state.stones.length,
    live.state.grooves.length, live.state.throwId].join('|');
  if (key === live.aimTrailKey) return live.aimTrail;
  live.aimTrailKey = key;
  const stones = clone(live.state.stones);
  const grooves = clone(live.state.grooves);
  const hero = newStone('red', HACK.x, HACK.y);
  const v = releaseVelocity(HACK, live.aim.x, live.aim.y, live.power, live.spin);
  hero.vx = v.vx; hero.vy = v.vy; hero.spin = live.spin; hero.moving = true;
  stones.push(hero);
  const trail = [{ x: hero.x, y: hero.y }];
  let ticks = 0;
  while (anyMoving(stones) && ticks < 60 * 40) {
    ticks += 1;
    for (const st of stones) {
      if (st.dead || speed(st) <= 0) continue;
      grooveSteer(grooves, st, 1 / 60, st === hero ? 424242 : -1);
      stepStone(st, 1 / 60, false);
    }
    collideStones(stones);
    if (ticks % 3 === 0) trail.push({ x: hero.x, y: hero.y });
    if (hero.dead) break;
  }
  trail.push({ x: hero.x, y: hero.y });
  live.aimTrail = trail;
  return trail;
}

// One plain reason for a failed shot, computed from the simulation:
// where the stone actually stopped against where it was called.
function missReason(call, hero, stones, contacted) {
  const target = { x: call.tx, y: call.ty };
  if (hero.dead || hero.x < 742) return 'Too light — short of the hog line';
  if (call.kind === 'takeout' && !contacted) return 'Missed the stone';
  const along = hero.x - target.x;
  const across = hero.y - target.y;
  if (along > 95) return 'Too heavy — ran through the house';
  if (along < -95) return 'Too light — stopped short';
  if (Math.abs(across) > 72) {
    return call.spin === 0
      ? 'Wrong curl — drifted off line'
      : 'Wrong curl — bent past the target';
  }
  if (call.kind === 'takeout') return 'Hit it, but blue still counts';
  return 'Not close enough to count';
}

const SLIDE_PX = 180; // hack -> release point, animated delivery
function startDelivery(team, tx, ty, power, spin, kind = 'draw') {
  if (team === 'red') {
    // Snapshot for the RETRY button after a failed shot.
    live.preThrow = {
      m: clone(live.state.m), stones: clone(live.state.stones),
      grooves: clone(live.state.grooves), throwId: live.state.throwId,
    };
    live.feedback = null;
  }
  live.delivery = {
    team, stage: 'slide', k: 0, t: 0, dur: 2.5,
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
  live.struck = null; live.impactBurst = null;
  live.contacted = false;
  live.chargedThisThrow = false;
  live.carving = false;
  live.branches = null;
  live.predicted = [];
  live.branchClock = 0;
  live.phase = 'sliding'; // sweepers start now, not before
  soundRelease();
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

function continueAfterThrow() {
  const { stones } = live.state;
  if (live.puzzle) {
    const ok = puzzleSolved(live.puzzle, stones);
    if (ok) {
      live.solved.add(live.puzzle.id);
      try {
        localStorage.setItem('groovewright-solved', JSON.stringify([...live.solved]));
      } catch { /* storage unavailable on some file:// setups */ }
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

function retryThrow() {
  if (live.puzzle) { startPuzzle(live.puzzleSel); return; }
  if (!live.preThrow) return;
  live.state.m = clone(live.preThrow.m);
  live.state.stones = clone(live.preThrow.stones);
  live.state.grooves = clone(live.preThrow.grooves);
  live.state.throwId = live.preThrow.throwId;
  live.feedback = null;
  live.hero = null;
  live.trail = []; live.ghost = []; live.struck = null; live.impactBurst = null;
  live.banner = null;
  aimDelivery('red');
  defaultShotForTurn();
  live.phase = 'aim';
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
    // About 2.5 s: crouch in the hack, push off, then the long
    // low slide to the release point — both teams, same delivery.
    const slideK = d.k < 0.30 ? 0
      : d.k < 0.48 ? ((d.k - 0.30) / 0.18) * 0.16
      : 0.16 + 0.84 * Math.pow((d.k - 0.48) / 0.52, 1.35);
    const ease = slideK;
    d.stone.x = (HACK.x - 30) + (SLIDE_PX + 30) * ease;
    d.stone.y = HACK.y + (d.call.ty - HACK.y) * 0.03 * ease;
    if (d.k >= 1) releaseFromDelivery();
    return;
  }
  if (live.delivery && live.delivery.stage === 'released') {
    live.delivery.k = Math.min(1, live.delivery.k + dt / 1.2);
  }
  if (live.phase === 'reaction') {
    live.reactionTimer -= dt;
    if (live.reactionTimer <= 0 && live.pendingAfterReaction) {
      const next = live.pendingAfterReaction;
      live.pendingAfterReaction = null;
      next();
    }
    return;
  }
  if (live.phase === 'feedback') return;
  if (live.phase !== 'sliding' || !live.hero) return;

  const hero = live.hero;
  const wantSweep = hero.team === 'red'
    ? (live.mouse.down || live.keys.has(' ') || live.sweepHold)
    : live.cpuSweep;
  live.sweeping = !!(wantSweep && speed(hero) > 12);
  soundSlide(speed(hero), live.sweeping);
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
      if (s !== hero && before[j] <= 4 && speed(s) > 40) {
        live.contacted = true;
        soundCollision(Math.min(1, speed(s) / 420));
        // Every hard hit in gameplay gets the impact burst at the
        // contact point between the two stones, seeded from that
        // point so the same hit always bursts the same way.
        const contact = { x: (hero.x + s.x) / 2, y: (hero.y + s.y) / 2 };
        live.impactBurst = { x: s.x, y: s.y, contact,
          seed: Math.round(contact.x * 7 + contact.y * 13), k: 1 };
        live.impactAge = 0;
        if (!live.struck) {
          live.struck = { team: s.team, trail: [], x: s.x, y: s.y, stone: s };
        }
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
  if (live.impactBurst) {
    // Burst lives ~0.85 s (k: 1 -> 0, ring expands as it fades);
    // the object stays so the escape streak keeps its light form.
    live.impactAge += dt;
    live.impactBurst.k = Math.max(0, 1 - live.impactAge / 0.85);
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
    const call = live.heroCall;
    const finalPos = { x: hero.x, y: hero.y, dead: hero.dead };
    cullStones(stones, hero);
    live.ghost = ghostOf(
      { ...live.state, stones: stones.filter((s) => s !== hero) },
      { ...call, sweep: live.sweeping });
    // The real result, judged on the resting stones: the throwing
    // team counts, or (puzzle) the goal is met.
    const scored = scoreEnd(stones);
    const good = live.puzzle && call.team === 'red'
      ? puzzleSolved(live.puzzle, stones)
      : scored.team === call.team && scored.points > 0;
    live.hero = null;
    live.sweeping = false;
    live.carving = false;
    live.branches = null;
    live.predicted = [];
    soundSlide(0, false);
    soundCrowd(good);
    // Players react to the real result before the game moves on.
    live.reaction = { team: call.team, good };
    live.reactionTimer = 1.6;
    live.phase = 'reaction';
    live.pendingAfterReaction = () => {
      live.reaction = null;
      if (call.team === 'red' && !good) {
        // Miss feedback: path taken, target, one computed reason,
        // and a large RETRY that restores the pre-throw state.
        live.feedback = {
          reason: missReason(call, finalPos, stones, live.contacted),
          target: { x: call.tx, y: call.ty },
          trail: [...live.trail],
          kind: call.kind,
        };
        live.phase = 'feedback';
        return;
      }
      continueAfterThrow();
    };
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
    predicted: (live.phase === 'aim' || live.phase === 'charging')
      ? predictedAimTrail() : live.predicted,
    struck: live.struck,
    impactBurst: live.impactBurst,
    branches: live.branches,
    sweeping: live.sweeping,
    counting,
    t,
    shout: live.sweeping ? 'HURRY HARD!' : 'LET IT RIDE!',
    sub: `${NAMES.red} ${m.score.red}–${m.score.blue} ${NAMES.blue} · hammer ${NAMES[m.hammer]} · stone ${Math.min(16, thrown + (live.hero ? 0 : 1))} of 16`,
  };
}

function drawLive(t) {
  document.body.dataset.phase = live.screen === 'play' ? live.phase : live.screen;
  // Large power meter + stone info, straight from live state.
  const pm = document.getElementById('hud-power');
  if (pm) {
    const show = live.screen === 'play' &&
      (live.phase === 'aim' || live.phase === 'charging');
    pm.style.display = show ? 'block' : 'none';
    if (show) {
      const pct = Math.round(live.power);
      const label = `POWER ${pct}% · ${live.shotKind.toUpperCase()}` +
        ` · ${live.spin > 0 ? 'CURL ▶' : live.spin < 0 ? '◀ CURL' : 'STRAIGHT'}`;
      const lockLabel = live.aimLocked
        ? '\u25CE TARGET LOCKED \u2014 click ice to move it'
        : '\u25CB AIMING \u2014 click ice to lock target';
      if (pm.dataset.label !== label + lockLabel) {
        pm.dataset.label = label + lockLabel;
        pm.innerHTML = `<div class="pm-label">${label}</div>` +
          `<div class="pm-bar"><i style="width:${pct}%"></i></div>` +
          `<div class="pm-lock${live.aimLocked ? ' locked' : ''}">${lockLabel}</div>`;
      }
    }
  }
  const si = document.getElementById('hud-stone');
  if (si) {
    const show = live.screen === 'play' && live.phase === 'sliding' && live.hero;
    si.style.display = show ? 'block' : 'none';
    if (show) si.textContent =
      `${NAMES[live.hero.team]} STONE · ${Math.round(speed(live.hero))}` +
      `${live.sweeping ? ' · SWEEPING' : ''}`;
  }
  if (live.screen === 'puzzles') { drawPuzzleSelect(t); return; }
  if (live.screen === 'menu') { drawMenu(t); return; }
  showOverlay(null);
  const s3 = arena();
  const scene = liveScene(t);
  let hint = 'V \u2014 camera: 3D / from above \u00B7 F fps';
  if (live.puzzle && live.phase === 'aim') {
    hint = `${live.puzzle.name}: ${live.puzzle.goal} \u00B7 ` +
      (live.aimLocked ? 'target locked, THROW to deliver'
        : 'click ice to lock target');
  } else if (live.phase === 'aim' || live.phase === 'charging') {
    hint = live.phase === 'aim'
      ? (live.aimLocked
        ? 'Target locked \u00B7 click ice to re-aim \u00B7 THROW to deliver'
        : 'Aim on the ice \u00B7 click to lock target \u00B7 A/D handle')
      : 'Release to throw!';
  } else if (live.phase === 'sliding' && live.hero && live.hero.team === 'red') {
    hint = live.carveArmed
      ? 'Hold mouse / SPACE to sweep + carve the neon groove \u00B7 C disarms carve'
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
    trail: live.feedback ? live.feedback.trail : scene.trail, predicted: scene.predicted,
    branches: null, sweeping: scene.sweeping, // clean screen while moving
    shout: '',
    phaseLabel: live.puzzle ? `${live.puzzle.name} \u00B7 LAST STONE` : `END ${scene.m.end} OF ${scene.m.endsTotal}`,
    status: scene.sub,
    banner: live.banner ? live.banner.title : '',
    inventory: '',
    ghost: live.feedback ? [] : scene.ghost,
    struck: scene.struck,
    impactBurst: scene.impactBurst,
    aim: (live.phase === 'aim' || live.phase === 'charging')
      ? live.aim
      : live.feedback ? live.feedback.target : null,
    aimLocked: live.aimLocked || !!live.feedback,
    reaction: live.reaction,
    feedback: live.feedback,
    powerMeter: (live.phase === 'aim' || live.phase === 'charging')
      ? { power: live.power, kind: live.shotKind, spin: live.spin } : null,
    stoneInfo: live.hero
      ? `${NAMES[live.hero.team]} stone · ${Math.round(speed(live.hero))} px/s` +
        `${live.sweeping ? ' · SWEEPING' : ''}`
      : '',
    // Camera rig: behind thrower (aim) -> delivery slide -> follow
    // stone + sweepers -> house result. V still gives top-down.
    camera: live.view === 'top' ? 'top'
      : live.phase === 'aim' || live.phase === 'charging' ||
        live.phase === 'cpuWait' ? 'aim'
      : live.phase === 'delivery' ? 'delivery'
      : live.phase === 'sliding' ? 'follow'
      : live.phase === 'feedback' ? 'feedback'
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
  live.aimLocked = true; // a shot preset is a locked call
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
  const key = [live.screen, live.phase, live.shotKind, live.aimLocked,
    Math.round(live.power), live.spin, live.quality, live.view,
    live.sweepHold, soundMuted(), live.feedback?.reason].join('|');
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
  $('btn-throw').innerHTML = live.aimLocked
    ? 'THROW<small>target locked</small>'
    : 'THROW<small>deliver the stone</small>';
  $('btn-sweep').classList.toggle('held', live.sweepHold);
  $('btn-camera').textContent = live.view === 'top' ? '3D VIEW' : 'TOP VIEW';
  $('btn-quality').textContent = live.quality.toUpperCase();
  const muteBtn = $('btn-mute');
  if (muteBtn) muteBtn.innerHTML = soundMuted()
    ? 'SOUND OFF<small>tap: unmute</small>' : 'SOUND ON<small>tap: mute</small>';
  const fb = $('feedback');
  if (fb) {
    fb.style.display = live.feedback ? 'flex' : 'none';
    if (live.feedback) {
      $('feedback-reason').textContent = live.feedback.reason;
      $('feedback-sub').textContent =
        'Red line: the path your stone took · ring: your target';
    }
  }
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
  on('btn-mute', 'click', () => { soundUnlock(); soundToggleMute(); buttonsKey = ''; syncButtons(); });
  on('btn-retry', 'click', () => { retryThrow(); syncButtons(); });
  on('btn-continue', 'click', () => {
    live.feedback = null; continueAfterThrow(); syncButtons();
  });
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

// Pointer -> aim point on the ice, raycast through the live 3D
// camera so the aim ring tracks the cursor; the sheet mapping is
// only a pre-render fallback.
function aimFromPointer(ev) {
  const hit = scene3d?.screenToWorld(ev.clientX, ev.clientY);
  if (hit) return { x: clamp(hit.x, 220, 1220), y: clamp(hit.y, 170, 670) };
  const p = canvasPos(ev);
  return screenToWorld(p.x, p.y);
}

// Aim follows the pointer ONLY over the game canvas (#gl) and only
// while unlocked. The button bar, panels and HUD are outside #gl,
// so moving to THROW can never drag the aim with it.
glBox.addEventListener('mousemove', (ev) => {
  const p = canvasPos(ev);
  live.mouse.x = p.x;
  live.mouse.y = p.y;
  if (live.screen === 'play' && live.phase === 'aim' && !live.aimLocked) {
    live.aim = aimFromPointer(ev);
  }
});

wrap.addEventListener('mousedown', (ev) => {
  soundUnlock();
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
  if (live.phase === 'aim' && thrower() === 'red' &&
      glBox.contains(ev.target)) {
    // Click the ice to lock the target where it sits; click again
    // to re-open aiming at that spot. A click never throws: THROW
    // (or holding SPACE) delivers, so the mouse alone can set the
    // aim, lock it, travel to THROW and deliver the same shot.
    live.aim = aimFromPointer(ev);
    live.aimLocked = !live.aimLocked;
    live.mouse.down = false;
    syncButtons();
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
  soundUnlock();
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

// Debug/test hook: real live state for automated playability checks.
window.__grooveState = () => ({
  phase: live.phase, screen: live.screen,
  feedback: live.feedback, trail: live.trail,
  power: live.power, shotKind: live.shotKind, spin: live.spin,
  aim: { ...live.aim }, aimLocked: live.aimLocked,
  puzzle: live.puzzle ? live.puzzle.id : null,
  solved: [...live.solved],
  charges: live.state ? { ...live.state.m.charges } : null,
  banner: live.banner ? live.banner.title : null,
});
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
          fontSize: parseFloat(getComputedStyle(el).fontSize),
          text: el.textContent };
      })
      .filter((b) => b.width > 0 && b.height > 0);
    const pre = document.createElement('pre');
    pre.id = 'hud-rects';
    // Stone/player screen boxes from the renderer itself, so the
    // test can prove no HUD box covers a stone or a player either.
    const entities = arena().screenBoxes();
    pre.textContent = JSON.stringify({ innerWidth, innerHeight, boxes, entities });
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

