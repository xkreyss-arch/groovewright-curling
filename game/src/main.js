// GROOVEWRIGHT CURLING — game loop, input, sweeping and shot direction.
// Aim with the mouse, hold to charge power, release to throw. While your
// stone slides, sweep beside it (hold mouse / SPACE, scrub the brush):
// sweeping keeps its speed AND carves a gold groove into the ice. Every
// later stone crossing that groove bends along it — plan the groove now,
// ride it with the hammer stone later. A/D sets the handle turn.
import { W, H, HOUSE, HACK, TEAMS, other, makeRng, clamp } from './config.js';
import { newStone, stepStone, collideStones, cullStones, anyMoving, carveGroove, grooveSteer, speed } from './physics.js';
import { newMatch, nextThrower, finishEnd, scoreEnd, cpuCall, releaseVelocity } from './rules.js';
import { drawSheet, drawGrooves, drawStone, drawBrush, drawAim, drawHud, drawHint, drawBanner } from './render.js';

const canvas = document.getElementById('sheet');
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed')) || 7);

const S = {
  m: newMatch(), stones: [], grooves: [], thrownStone: null,
  aim: { x: HOUSE.x, y: HOUSE.y }, power: 72, charging: false, chargeDir: 1,
  spin: 1, mouse: { x: 700, y: 300, down: false }, keys: {},
  brush: { x: 700, y: 300, angle: -0.6, trail: [] },
  sweeping: false, aiTimer: 0, banner: null, hint: '', time: 0, lastResult: null,
};
S.m.turn = nextThrower(S.m);

function throwStone(team, tx, ty, power, spin) {
  const s = newStone(team, HACK.x + 24, HACK.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  s.vx = v.vx; s.vy = v.vy; s.spin = spin; s.moving = true; s.touched = false;
  S.stones.push(s); S.thrownStone = s;
  S.m.thrown[team]++; S.m.phase = 'sliding';
  S.hint = team === 'red'
    ? 'SWEEP! Hold mouse / SPACE and scrub beside the stone — carve a gold groove for the next one'
    : 'CPU stone sliding — watch where it stops, then plan your groove';
}
function settleTurn() {
  cullStones(S.stones, S.thrownStone);
  S.thrownStone = null; S.sweeping = false;
  const next = nextThrower(S.m);
  if (next) {
    S.m.turn = next; S.m.phase = 'aim'; S.power = 72;
    S.hint = next === 'red'
      ? 'Your stone: mouse aims, hold to charge power, release to throw — A/D handle turn'
      : 'CPU skip is calling the shot…';
    if (next === 'blue') S.aiTimer = 1.1;
  } else {
    const r = finishEnd(S.m, S.stones);
    S.lastResult = r;
    if (S.m.phase === 'matchEnd') {
      S.banner = { title: S.m.winner === 'draw' ? 'MATCH DRAWN' : `${TEAMS[S.m.winner].name} WINS THE MATCH`,
        lines: [`Final score  RED ${S.m.score.red} — ${S.m.score.blue} BLUE`,
                `Ends: ${S.m.endScores.map(e => `${e.red}-${e.blue}`).join('  ')}`,
                'Press R for a rematch'] };
    } else {
      S.banner = { title: r.team ? `${TEAMS[r.team].name} SCORES ${r.points}` : 'BLANK END',
        lines: [`Score  RED ${S.m.score.red} — ${S.m.score.blue} BLUE`,
                `Hammer next end: ${TEAMS[S.m.hammer].name}`,
                'Click or press SPACE for the next end — grooves melt between ends'] };
    }
    S.hint = '';
  }
}
function startNextEnd() {
  S.stones = []; S.grooves = []; S.banner = null; S.m.phase = 'aim';
  S.m.turn = nextThrower(S.m);
  S.hint = S.m.turn === 'red' ? 'Your stone: mouse aims, hold to charge, release to throw' : 'CPU throws first this end…';
  if (S.m.turn === 'blue') S.aiTimer = 1.0;
}
function update(dt) {
  S.time += dt;
  const m = S.m;
  if (m.phase === 'aim' && m.turn === 'blue') {
    S.aiTimer -= dt;
    if (S.aiTimer <= 0) {
      const call = cpuCall(m, S.stones, rng);
      S.aim = { x: call.tx, y: call.ty }; S.power = call.power;
      throwStone('blue', call.tx, call.ty, call.power, rng() < 0.5 ? -1 : 1);
    }
  }
  if (m.phase === 'aim' && m.turn === 'red' && S.charging) {
    S.power += S.chargeDir * dt * 62;
    if (S.power >= 100) { S.power = 100; S.chargeDir = -1; }
    if (S.power <= 8) { S.power = 8; S.chargeDir = 1; }
  }
  // Brush follows the mouse; its trail is the pale swept path on the ice.
  S.brush.x += (S.mouse.x - S.brush.x) * Math.min(1, dt * 14);
  S.brush.y += (S.mouse.y - S.brush.y) * Math.min(1, dt * 14);
  S.brush.trail.push({ x: S.brush.x, y: S.brush.y });
  if (S.brush.trail.length > 14) S.brush.trail.shift();

  if (m.phase === 'sliding') {
    const t = S.thrownStone;
    const nearBrush = t && Math.hypot(S.brush.x - t.x, S.brush.y - t.y) < 120;
    const playerSweeps = t && t.team === 'red' && (S.mouse.down || S.keys[' ']) && nearBrush;
    const cpuSweeps = t && t.team === 'blue' && speed(t) > 60 && t.x < HOUSE.x - 60;
    S.sweeping = !!(playerSweeps || cpuSweeps);
    if (cpuSweeps) { S.brush.x = t.x + 34; S.brush.y = t.y - 40; S.brush.angle = -0.5 + Math.sin(S.time * 16) * 0.35; }
    if (playerSweeps) S.brush.angle = -0.6 + Math.sin(S.time * 18) * 0.4;
    for (const s of S.stones) {
      if (s.dead) continue;
      const carving = S.sweeping && s === t;
      if (!carving) grooveSteer(S.grooves, s, dt);
      stepStone(s, dt, carving);
      if (carving && speed(s) > 40) carveGroove(S.grooves, s);
    }
    if (collideStones(S.stones) > 0) for (const s of S.stones) if (speed(s) > 4) s.touched = true;
    if (!anyMoving(S.stones)) settleTurn();
  }
}
function draw() {
  drawSheet(g);
  drawGrooves(g, S.grooves, S.time);
  // Stones still to throw wait in racks behind the hack.
  for (const [team, y] of [['red', 588], ['blue', 202]]) {
    const left = 8 - S.m.thrown[team];
    for (let i = 0; i < left; i++)
      drawStone(g, { team, x: 120 + i * 40, y, angle: i * 0.7, dead: false }, false);
  }
  const counting = (S.m.phase === 'endBreak' || S.m.phase === 'matchEnd') && S.lastResult
    ? S.lastResult.counting : [];
  for (const s of S.stones) drawStone(g, s, counting.includes(s));
  if (S.m.phase === 'aim' && S.m.turn === 'red') drawAim(g, S.aim, S.power, S.spin, 'red');
  if (S.m.phase === 'sliding') drawBrush(g, S.brush, S.sweeping, S.time);
  drawHud(g, S.m, S.grooves, S.m.phase === 'aim' || S.m.phase === 'sliding' ? S.m.turn : null);
  drawHint(g, S.hint || 'Mouse aims · hold to charge · release to throw · sweep to carve a groove · A/D turn');
  if (S.banner) drawBanner(g, S.banner.title, S.banner.lines);
}

// ---- input -------------------------------------------------------------
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', e => {
  const p = toCanvas(e); S.mouse.x = p.x; S.mouse.y = p.y;
  if (S.m.phase === 'aim' && S.m.turn === 'red')
    S.aim = { x: clamp(p.x, 300, 1180), y: clamp(p.y, 170, 620) };
});
canvas.addEventListener('mousedown', e => {
  const p = toCanvas(e); S.mouse.x = p.x; S.mouse.y = p.y; S.mouse.down = true;
  if (S.m.phase === 'endBreak') { startNextEnd(); return; }
  if (S.m.phase === 'aim' && S.m.turn === 'red') { S.charging = true; S.power = 8; S.chargeDir = 1; }
});
addEventListener('mouseup', () => {
  S.mouse.down = false;
  if (S.charging && S.m.phase === 'aim' && S.m.turn === 'red')
    throwStone('red', S.aim.x, S.aim.y, S.power, S.spin);
  S.charging = false;
});
addEventListener('keydown', e => {
  S.keys[e.key.toLowerCase()] = true;
  if (e.key === 'a' || e.key === 'A') S.spin = -1;
  if (e.key === 'd' || e.key === 'D') S.spin = 1;
  if (e.key === 'r' || e.key === 'R') location.reload();
  if (e.key === ' ') {
    e.preventDefault();
    if (S.m.phase === 'endBreak') startNextEnd();
    else if (S.m.phase === 'aim' && S.m.turn === 'red' && !S.charging) { S.charging = true; S.power = 8; S.chargeDir = 1; }
  }
  const step = 14;
  if (e.key === 'ArrowLeft') S.aim.x -= step;
  if (e.key === 'ArrowRight') S.aim.x += step;
  if (e.key === 'ArrowUp') S.aim.y -= step;
  if (e.key === 'ArrowDown') S.aim.y += step;
});
addEventListener('keyup', e => {
  S.keys[e.key.toLowerCase()] = false;
  if (e.key === ' ' && S.charging && S.m.phase === 'aim' && S.m.turn === 'red') {
    throwStone('red', S.aim.x, S.aim.y, S.power, S.spin); S.charging = false;
  }
});

// ---- deterministic demo states for screenshots (?shot=cover|aim|takeout|end)
// Each is a real mid-match state rendered by the same draw path; HUD
// numbers come from the match state, never typed onto the picture.
function place(team, x, y, vx = 0, vy = 0) {
  const s = newStone(team, x, y); s.vx = vx; s.vy = vy; s.moving = vx !== 0 || vy !== 0;
  s.angle = (x * 7 + y) % 3; S.stones.push(s); return s;
}
function grooveArc(x0, y0, cx, cy, x1, y1, team) {
  for (let i = 0; i <= 44; i++) {
    const t = i / 44, u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * u * (cy - y0) + 2 * t * (y1 - cy);
    const d = Math.hypot(dx, dy);
    S.grooves.push({ x, y, dx: dx / d, dy: dy / d, team });
  }
}
function setupShot(name) {
  const m = S.m;
  if (name === 'cover') {
    m.end = 4; m.score = { red: 5, blue: 3 }; m.hammer = 'red';
    m.thrown = { red: 6, blue: 7 }; m.turn = 'red'; m.phase = 'sliding';
    grooveArc(430, 545, 760, 560, 975, 408, 'red');       // the carved bend
    grooveArc(470, 250, 720, 235, 905, 300, 'blue');
    place('blue', 958, 352); place('red', 1018, 430); place('blue', 1062, 330);
    place('red', 930, 452); place('blue', 790, 300); place('red', 700, 470);
    const hero = place('red', 838, 505, 150, -62);        // riding the groove in
    hero.spin = 1; S.thrownStone = hero; S.sweeping = true;
    S.brush = { x: 892, y: 438, angle: -0.9, trail: [{ x: 812, y: 486 }, { x: 852, y: 462 }, { x: 892, y: 438 }] };
    S.hint = 'SWEEPING — the gold groove bends this stone around the guard, into the house';
  } else if (name === 'aim') {
    m.end = 2; m.score = { red: 2, blue: 2 }; m.hammer = 'blue';
    m.thrown = { red: 3, blue: 3 }; m.turn = 'red'; m.phase = 'aim';
    grooveArc(500, 300, 760, 270, 940, 345, 'red');
    place('blue', 985, 388); place('red', 1040, 440); place('blue', 770, 330); place('red', 735, 455);
    S.aim = { x: 972, y: 402 }; S.power = 72; S.spin = 1;
    S.hint = 'Aim the draw to ride your groove past the guard — hold to charge, release to throw';
  } else if (name === 'takeout') {
    m.end = 6; m.score = { red: 6, blue: 6 }; m.hammer = 'red';
    m.thrown = { red: 7, blue: 8 }; m.turn = 'red'; m.phase = 'sliding';
    grooveArc(420, 255, 700, 240, 952, 360, 'red');
    place('blue', 966, 378); place('blue', 1035, 452); place('red', 1085, 340);
    place('red', 900, 300); place('blue', 760, 470);
    const hero = place('red', 918, 362, 235, 26);         // hammer take-out
    S.thrownStone = hero; S.sweeping = true;
    S.brush = { x: 880, y: 310, angle: -0.4, trail: [{ x: 820, y: 330 }, { x: 852, y: 318 }, { x: 880, y: 310 }] };
    S.hint = 'HAMMER STONE — take-out weight, riding the groove straight at shot stone';
  } else if (name === 'end') {
    m.end = 4; m.score = { red: 5, blue: 3 }; m.hammer = 'red';
    m.thrown = { red: 8, blue: 8 }; m.turn = null; m.phase = 'sliding';
    grooveArc(430, 545, 760, 560, 975, 408, 'red');
    place('red', 978, 398); place('red', 1012, 432); place('blue', 940, 340);
    place('blue', 1060, 455); place('red', 880, 470); place('blue', 770, 300);
    const r = finishEnd(m, S.stones); S.lastResult = r;
    S.banner = { title: r.team ? `${TEAMS[r.team].name} SCORES ${r.points}` : 'BLANK END',
      lines: [`Score  RED ${m.score.red} — ${m.score.blue} BLUE`,
              `Hammer next end: ${TEAMS[m.hammer].name}`,
              'Counting stones ringed gold — click: next end'] };
    S.hint = 'End complete: closest stones to the button score';
  }
}
const shot = params.get('shot');
if (shot) setupShot(shot);
else S.hint = 'Your stone: mouse aims, hold to charge power, release to throw — A/D handle turn';

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (!shot) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__groovewright = S;   // state handle for tests
