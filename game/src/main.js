// GROOVEWRIGHT — main loop, input, and screenshot staging.
//
// Two ways this file runs:
//   Live: menu -> aim -> charge -> throw -> sweep/carve -> CPU reply,
//   end after end, in the floodlit arena render.js draws.
//   Shot (?shot=cover|price|takeout|end|menu): one recorded match is
//   simulated through the real physics (sim.js) and frozen at four
//   honest moments. Every HUD number, stone and groove in those frames
//   comes from that simulation; the cover's decision panel prices both
//   branches of the last stone by simulating each to rest.

import { W, H, HOUSE, HACK, TEAMS, makeRng, clamp, dist } from './config.js';
import {
  newStone, stepStone, collideStones, cullStones, anyMoving,
  carveGroove, grooveSteer, speed,
} from './physics.js';
import {
  newMatch, nextThrower, finishEnd, cpuCall, releaseVelocity,
  spendCharge, canCarve, MODES, SKIPS,
} from './rules.js';
import {
  drawArena, drawSheet, drawGrooves, drawStone, drawTrail, drawGhost,
  drawStruck, drawActors, drawHud, drawDecision, drawDeck, drawCaption,
  drawBanner, drawMenu, drawAim, drawBrush, drawHint, MENU_START,
} from './render.js';
import { recordedMatch, freshState, ghostOf } from './sim.js';

const canvas = document.getElementById('sheet');
const g = canvas.getContext('2d');

// ---------------------------------------------------------- shot staging
//
// The recorded match: seed and last-stone trim found by searching
// simulated matches for the cover's stakes — tight score into end 8,
// red holding hammer, blue lying shot, sweep wins and leave loses.
// Deterministic: the same match every load, in browser and in tests.

export const RECORDED = { seedFrom: 102, lastStoneTrim: 15 };

function branchLine(branch) {
  const end = branch.end.team
    ? `${TEAMS[branch.end.team].name} scores ${branch.end.points}`
    : 'Blank end';
  const verdict = branch.winner === 'red' ? 'RED WINS'
    : branch.winner === 'blue' ? 'BLUE WINS' : 'TIED';
  return `${end} — ${verdict} ${branch.total.red}–${branch.total.blue}`;
}

function drawShot(kind) {
  const t = 2.0;                       // frozen clock: same frame always
  if (kind === 'menu') {
    drawMenu(g, 0, 0, t);
    return;
  }
  const match = recordedMatch(RECORDED);
  const snap = match.shots[kind];
  const { m, stones, grooves, hero } = snap;

  drawArena(g, t);
  drawSheet(g);
  drawGrooves(g, grooves, t);
  if (kind === 'price') drawGhost(g, snap.ghostTrail);
  if (kind === 'cover' || kind === 'price') {
    drawTrail(g, snap.lastTrail, 'rgba(200,40,40,0.65)', 4);
  }
  if (kind === 'takeout') drawStruck(g, snap.struck);

  const counting = kind === 'end' && snap.result
    ? new Set(snap.result.counting.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`))
    : new Set();
  const sorted = [...stones].sort((a, b) => a.y - b.y);
  for (const s of sorted) {
    drawStone(g, s, {
      hero: hero && s.x === hero.x && s.y === hero.y && s.team === hero.team,
      counting: counting.has(`${s.x.toFixed(1)},${s.y.toFixed(1)}`),
    });
  }
  drawActors(g, { hero, m, team: kind === 'end' ? (m.winner || 'red') : undefined, cheer: kind === 'end' && m.winner === 'red' }, t);

  const lastStone = m.thrown.red + m.thrown.blue >= 15;
  drawHud(g, m, {
    pill: kind === 'cover' ? 'LAST STONE — WINNER TAKES IT'
      : kind === 'end' ? 'FINAL'
        : lastStone ? 'LAST STONE'
          : m.hammer === 'red' ? 'HAMMER: YOU THROW LAST' : 'HAMMER: CPU THROWS LAST',
    pillHot: kind === 'cover',
    final: kind === 'end',
  });

  if (kind === 'cover') {
    drawDecision(g, {
      title: 'LAST STONE. END 8.',
      sub: 'Blue lies shot. Yours rides the gold groove.',
      options: [
        { label: 'SWEEP IT HOME', result: branchLine(snap.sweepBranch), hot: true },
        { label: 'LEAVE IT', result: branchLine(snap.leaveBranch), hot: false },
      ],
    });
    drawCaption(g, `SWEEP IT HOME — OR ${branchLine(snap.leaveBranch).split('—')[1].trim()}`, true);
  } else if (kind === 'price') {
    drawDecision(g, {
      title: 'YOUR GROOVE BITES BACK',
      sub: 'Dashed ghost: the straight throw.',
      options: [{
        label: `CARVE CHARGES LEFT: ${m.charges.red} OF 3`,
        result: '…dragged your stone off the button.',
        hot: false,
      }],
      lines: ['It bends every later stone. Yours too.'],
    });
    drawCaption(g, 'YOU CARVED IT. NOW IT STEERS YOU.');
  } else if (kind === 'takeout') {
    drawCaption(g, 'TAKEOUT! BLUE’S SHOT STONE FLIES', true);
  } else if (kind === 'end') {
    const won = m.winner === 'red';
    drawBanner(g, won ? 'YOU WIN' : m.winner === 'blue' ? 'CPU WINS' : 'TIED', [
      `Final score  RED ${m.score.red} — ${m.score.blue} BLUE`,
      `Last stone rode the gold groove home.`,
      `Counting stones ringed in gold.`,
      `${m.mode.name} · vs ${m.skip.name}, ${m.skip.style.toLowerCase()}`,
    ], { color: won ? '#ffd34d' : '#8fb6ff' });
    drawCaption(g, won ? 'THE GOLD ROAD WINS THE FINAL' : 'THE FINAL IS DONE');
  }

  drawDeck(g, m, {
    sweepPower: hero ? clamp(speed(hero) / 220, 0, 1) : 0,
    sweepLabel: hero ? 'brushes working' : '',
  });
}

// ------------------------------------------------------------------ live

const live = {
  screen: 'menu',          // menu | play
  selMode: 0,
  selSkip: 0,
  state: null,             // freshState() from sim.js shape
  phase: 'aim',            // aim | charging | sliding | cpuWait | endBreak | matchEnd
  aim: { x: HOUSE.x, y: HOUSE.y },
  power: 40,
  powerDir: 1,
  spin: 1,
  hero: null,              // stone currently sliding
  heroCall: null,
  brush: null,
  sweeping: false,
  carving: false,
  chargedThisThrow: false,
  trail: [],
  ghost: [],
  struck: null,
  banner: null,
  cpuTimer: 0,
  rng: makeRng(987654),
  mouse: { x: HOUSE.x, y: HOUSE.y, down: false },
  keys: new Set(),
};

function startMatch() {
  live.state = freshState(MODES[live.selMode], SKIPS[live.selSkip]);
  live.screen = 'play';
  live.phase = 'aim';
  live.banner = null;
  live.hero = null;
  maybeCpu();
}

function thrower() {
  return nextThrower(live.state.m);
}

function maybeCpu() {
  if (live.screen !== 'play') return;
  const team = thrower();
  if (!team) return endOfEnd();
  if (team === 'blue') {
    live.phase = 'cpuWait';
    live.cpuTimer = 0.9;
  } else {
    live.phase = 'aim';
  }
}

function release(team, tx, ty, power, spin) {
  const { m, stones } = live.state;
  const stone = newStone(team, HACK.x, HACK.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  stone.vx = v.vx; stone.vy = v.vy; stone.spin = spin;
  stone.moving = true;
  stones.push(stone);
  m.thrown[team] += 1;
  live.state.throwId += 1;
  live.hero = stone;
  live.heroCall = { team, tx, ty, power, spin, sweep: false };
  live.trail = [{ x: stone.x, y: stone.y }];
  live.struck = null;
  live.chargedThisThrow = false;
  live.carving = false;
  live.phase = 'sliding';
}

function cpuThrow() {
  const { m, stones } = live.state;
  const call = cpuCall(m, stones, live.rng);
  live.cpuSweep = call.kind !== 'takeout';
  live.cpuCarve = call.kind === 'draw' && canCarve(m, 'blue') && live.rng() < 0.7;
  release('blue', call.tx, call.ty,
    live.cpuSweep ? clamp((0.72 * (90 + 2.8 * call.power) - 90) / 2.8, 5, 100) : call.power,
    call.ty >= HOUSE.y ? 1 : -1);
}

function endOfEnd() {
  const { m, stones } = live.state;
  const result = finishEnd(m, stones);
  live.lastResult = result;
  if (m.phase === 'matchEnd') {
    live.phase = 'matchEnd';
    const won = m.winner === 'red';
    live.banner = {
      title: won ? 'YOU WIN' : m.winner === 'blue' ? 'CPU WINS' : 'TIED',
      lines: [
        `Final score  RED ${m.score.red} — ${m.score.blue} BLUE`,
        m.mode.id === 'tournament'
          ? (won && m.stage < SKIPS.length - 1
            ? 'Next skip waits. Press SPACE.'
            : 'Tournament over. Press M for menu.')
          : 'Press M for menu · R to play again',
      ],
      color: won ? '#ffd34d' : '#8fb6ff',
    };
  } else {
    live.phase = 'endBreak';
    live.banner = {
      title: result.team ? `${TEAMS[result.team].name} +${result.points}` : 'BLANK END',
      lines: [
        `Score  RED ${m.score.red} — ${m.score.blue} BLUE`,
        `End ${m.end} next · hammer ${m.hammer === 'red' ? 'yours' : 'CPU'}`,
        'Grooves melt, charges refill. Press SPACE.',
      ],
    };
  }
}

function nextEnd() {
  const { m } = live.state;
  if (live.phase === 'matchEnd') {
    if (m.mode.id === 'tournament' && m.winner === 'red' && m.stage < SKIPS.length - 1) {
      live.selSkip = m.stage + 1;
      live.state = freshState(MODES[live.selMode], SKIPS[live.selSkip]);
      live.state.m.stage = live.selSkip;
    } else {
      live.screen = 'menu';
      return;
    }
  }
  live.state.stones = [];
  live.state.grooves = [];
  live.hero = null;
  live.banner = null;
  live.phase = 'aim';
  maybeCpu();
}

// ------------------------------------------------------------- live tick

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
  // Sweeping: the player holds mouse/SPACE and scrubs ahead of the
  // stone; the CPU brushes its draws on the same terms. Carving spends
  // one charge the first tick the brush bites, then cuts the groove
  // along the stone's path for as long as the brush stays down.
  const wantSweep = hero.team === 'red'
    ? (live.mouse.down || live.keys.has(' '))
    : live.cpuSweep;
  live.brush = hero.team === 'red'
    ? { x: clamp(live.mouse.x, hero.x - 30, hero.x + 130), y: live.mouse.y }
    : { x: hero.x + 56, y: hero.y };
  const brushAhead = Math.abs(live.brush.y - hero.y) < 95;
  live.sweeping = !!(wantSweep && brushAhead && speed(hero) > 12);
  const wantCarve = hero.team === 'red' ? live.sweeping : (live.sweeping && live.cpuCarve);
  if (wantCarve && !live.chargedThisThrow && canCarve(m, hero.team)
      && hero.x > HACK.x + 60) {
    spendCharge(m, hero.team);
    live.chargedThisThrow = true;
  }
  live.carving = !!(wantCarve && live.chargedThisThrow);

  const steps = Math.max(1, Math.round(dt / (1 / 120)));
  const h = dt / steps;
  for (let i = 0; i < steps; i += 1) {
    for (const s of stones) {
      if (s.dead || speed(s) <= 0) continue;
      grooveSteer(grooves, s, h, s === hero ? live.state.throwId : -1);
      stepStone(s, h, s === hero && live.sweeping);
    }
    const before = stones.map((s) => speed(s));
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

  if (!anyMoving(stones)) {
    cullStones(stones, hero);
    live.ghost = ghostOf(
      { stones: stones.filter((s) => s !== hero), grooves },
      { ...live.heroCall, sweep: live.sweeping },
    );
    live.hero = null;
    live.sweeping = false;
    live.carving = false;
    maybeCpu();
  }
}

function drawLive(t) {
  if (live.screen === 'menu') {
    drawMenu(g, live.selMode, live.selSkip, t);
    return;
  }
  const { m, stones, grooves } = live.state;
  drawArena(g, t);
  drawSheet(g);
  drawGrooves(g, grooves, t);
  if (!live.hero && live.ghost.length) drawGhost(g, live.ghost);
  drawTrail(g, live.trail, 'rgba(200,40,40,0.55)', 4);
  if (live.struck) drawStruck(g, live.struck);
  const counting = (live.phase === 'endBreak' || live.phase === 'matchEnd') && live.lastResult
    ? new Set(live.lastResult.counting.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`))
    : new Set();
  for (const s of [...stones].sort((a, b) => a.y - b.y)) {
    drawStone(g, s, {
      hero: s === live.hero,
      counting: counting.has(`${s.x.toFixed(1)},${s.y.toFixed(1)}`),
    });
  }
  drawActors(g, { hero: live.hero, m: { ...m, turn: thrower() || m.hammer } }, t);
  if (live.phase === 'aim' || live.phase === 'charging') {
    drawAim(g, live.aim, live.power, live.spin, 'red');
  }
  if (live.hero && live.hero.team === 'red' && live.sweeping) {
    drawBrush(g, live.brush, live.carving, t);
  }
  const thrown = m.thrown.red + m.thrown.blue;
  drawHud(g, m, {
    pill: live.phase === 'matchEnd' ? 'FINAL'
      : thrown === 15 ? 'LAST STONE'
        : thrower() === 'red' ? 'YOUR THROW' : 'CPU THROWING',
    pillHot: thrown === 15 && live.phase !== 'matchEnd',
    final: live.phase === 'matchEnd',
  });
  if (live.banner) drawBanner(g, live.banner.title, live.banner.lines, live.banner);
  else if (live.phase === 'aim') drawHint(g, 'Aim with the mouse · hold SPACE to charge · A/D sets the turn');
  else if (live.phase === 'sliding' && live.hero && live.hero.team === 'red') {
    drawCaption(g, live.carving ? 'CARVING GOLD…' : 'SWEEP! HOLD + SCRUB AHEAD OF THE STONE');
  }
  drawDeck(g, m, {
    sweepPower: live.sweeping ? clamp(speed(live.hero) / 220, 0, 1) : 0,
    sweepLabel: live.carving ? 'carving' : live.sweeping ? 'sweeping' : '',
  });
}

// ----------------------------------------------------------------- input

function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (W / rect.width),
    y: (ev.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener('mousemove', (ev) => {
  live.mouse = { ...canvasPos(ev), down: live.mouse.down };
  if (live.phase === 'aim' || live.phase === 'charging') {
    live.aim = { x: clamp(live.mouse.x, 240, 1210), y: clamp(live.mouse.y, 190, 650) };
  }
});
canvas.addEventListener('mousedown', (ev) => {
  const p = canvasPos(ev);
  live.mouse.down = true;
  if (live.screen === 'menu') {
    if (p.x >= MENU_START.x && p.x <= MENU_START.x + MENU_START.w
        && p.y >= MENU_START.y && p.y <= MENU_START.y + MENU_START.h) startMatch();
    return;
  }
  if (live.phase === 'aim') { live.phase = 'charging'; live.power = 12; live.powerDir = 1; }
});
window.addEventListener('mouseup', () => {
  live.mouse.down = false;
  if (live.screen === 'play' && live.phase === 'charging') {
    release('red', live.aim.x, live.aim.y, live.power, live.spin);
  }
});
window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  live.keys.add(k === ' ' ? ' ' : k);
  if (live.screen === 'menu') {
    if (k >= '1' && k <= '3') live.selMode = Number(k) - 1;
    if (k === 'q') live.selSkip = 0;
    if (k === 'w') live.selSkip = 1;
    if (k === 'e') live.selSkip = 2;
    if (k === ' ' || k === 'enter') startMatch();
    return;
  }
  if (k === 'a') live.spin = -1;
  if (k === 'd') live.spin = 1;
  if (k === 's') live.spin = 0;
  if (k.startsWith('arrow')) {
    ev.preventDefault();
    if (k === 'arrowleft') live.aim.x -= 4;
    if (k === 'arrowright') live.aim.x += 4;
    if (k === 'arrowup') live.aim.y -= 4;
    if (k === 'arrowdown') live.aim.y += 4;
  }
  if (k === ' ' && live.phase === 'aim') {
    live.phase = 'charging'; live.power = 12; live.powerDir = 1;
  }
  if (k === ' ' && (live.phase === 'endBreak' || live.phase === 'matchEnd')) nextEnd();
  if (k === 'm') live.screen = 'menu';
  if (k === 'r') startMatch();
});
window.addEventListener('keyup', (ev) => {
  const k = ev.key.toLowerCase();
  live.keys.delete(k === ' ' ? ' ' : k);
  if (k === ' ' && live.screen === 'play' && live.phase === 'charging') {
    release('red', live.aim.x, live.aim.y, live.power, live.spin);
  }
});

// ------------------------------------------------------------------ boot

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  drawShot(shot);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt);
    drawLive(now / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
