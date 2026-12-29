// GROOVEWRIGHT CURLING — game loop, input, sweeping and shot direction.
// Aim with the mouse, hold to charge power, release to throw. While your
// stone slides, sweep ahead of it (hold mouse / SPACE, scrub the brush):
// sweeping keeps its speed AND carves a gold groove into the ice. Every
// later stone crossing that groove bends along it — your own stones
// included. Carving is rationed: 3 charges per team per end, shown in
// the HUD; sweep with no charges left and you save speed but cut no
// groove. Modes: MATCH 8 ends, QUICK 3, TOURNAMENT ladder vs 3 CPU
// skips (Vera the takeout artist, Milo the draw master, Ada the guard
// wall). A/D sets the handle turn, M returns to the menu.
import { W, H, HOUSE, HACK, TEAMS, makeRng, clamp } from './config.js';
import { newStone, stepStone, collideStones, cullStones, anyMoving, carveGroove, grooveSteer, speed } from './physics.js';
import { newMatch, nextThrower, finishEnd, cpuCall, releaseVelocity, spendCharge, canCarve, MODES, SKIPS } from './rules.js';
import { drawSheet, drawGrooves, drawStone, drawBrush, drawAim, drawHud, drawHint, drawBanner, drawMenu, drawGhostAndTrail, drawRideTag, drawImpact, drawStruckTrail, MENU_START } from './render.js';

const canvas = document.getElementById('sheet');
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed')) || 7);

const S = {
  m: newMatch(), stones: [], grooves: [], thrownStone: null, throwSeq: 0,
  aim: { x: HOUSE.x, y: HOUSE.y }, power: 72, charging: false, chargeDir: 1,
  spin: 1, mouse: { x: 700, y: 300, down: false }, keys: {},
  brush: { x: 700, y: 300, angle: -0.6, trail: [] },
  sweeping: false, aiTimer: 0, banner: null, hint: '', time: 0, lastResult: null,
  impact: null, ride: 0, selMode: 0, selSkip: 0, ghostTrail: null,
  ghostLabel: null, ghostMark: 'x', rideLabel: null, struck: null,
  ghostLabelPos: null, hintY: 656,
};
S.m.phase = 'menu';
S.hint = 'Pick a mode (1/2/3) and a CPU skip (Q/W/E) — 3 carve charges per end, grooves bend your stones too';

function startMatch(modeIdx, skipIdx, stage = 0) {
  S.selMode = modeIdx; S.selSkip = skipIdx;
  S.m = newMatch(MODES[modeIdx], SKIPS[skipIdx], stage);
  S.stones = []; S.grooves = []; S.banner = null; S.impact = null; S.lastResult = null; S.ghostTrail = null;
  S.ghostLabel = null; S.ghostMark = 'x'; S.rideLabel = null; S.struck = null;
  S.ghostLabelPos = null; S.hintY = 656;
  S.m.turn = nextThrower(S.m);
  S.hint = S.m.turn === 'red'
    ? 'Your stone: mouse aims, hold to charge power, release to throw — A/D handle turn'
    : `${S.m.skip.name} throws first — watch the house, plan your groove`;
  if (S.m.turn === 'blue') S.aiTimer = 1.1;
}
function throwStone(team, tx, ty, power, spin) {
  const s = newStone(team, HACK.x + 24, HACK.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  s.vx = v.vx; s.vy = v.vy; s.spin = spin; s.moving = true; s.touched = false;
  s.throwId = ++S.throwSeq; s.carveActive = false; s.impacted = false; s.grooveEntry = null;
  S.struck = null;
  s.release = { x: s.x, y: s.y, vx: v.vx, vy: v.vy }; s.trail = [{ x: s.x, y: s.y }];
  S.stones.push(s); S.thrownStone = s; S.ride = 0;
  S.m.thrown[team]++; S.m.phase = 'sliding';
  S.hint = team === 'red'
    ? (canCarve(S.m, 'red')
        ? 'SWEEP! Hold mouse / SPACE ahead of the stone — carve a gold groove (uses 1 charge)'
        : 'No carve charges left this end — sweeping saves speed but cuts no groove')
    : `${S.m.skip.name} stone sliding — it rides any groove it crosses, yours too`;
}
// One physics step of a sliding throw, shared by live play and the
// scripted screenshot states so both obey exactly the same rules.
function stepSliding(dt, sweeping) {
  const t = S.thrownStone;
  S.sweeping = !!sweeping;
  for (const s of S.stones) {
    if (s.dead) continue;
    // Every stone rides every older groove, own team included. Only the
    // fresh track under the carving stone itself is skipped.
    const ride = grooveSteer(S.grooves, s, dt, s === t ? t.throwId : -1);
    if (s === t) {
      S.ride = ride;
      // First frame the groove's force acts = the entry point, pinned
      // by the ride label so cause and effect share one spot.
      if (ride > 0 && !s.grooveEntry) s.grooveEntry = { x: s.x, y: s.y };
    }
    stepStone(s, dt, sweeping && s === t);
    if (sweeping && s === t && speed(s) > 40) {
      if (!s.carveActive && spendCharge(S.m, s.team)) s.carveActive = true;
      if (s.carveActive) carveGroove(S.grooves, s, s.throwId);
    }
  }
  if (t && (!t.trail.length || Math.hypot(t.x - t.trail[t.trail.length - 1].x, t.y - t.trail[t.trail.length - 1].y) > 9))
    t.trail.push({ x: t.x, y: t.y });
  if (collideStones(S.stones) > 0) {
    for (const s of S.stones) if (speed(s) > 4) s.touched = true;
    const struck = S.stones.find(s => s !== t && !s.dead && speed(s) > 85);
    if (t && struck && !t.impacted) {
      t.impacted = true;
      S.impact = { x: (t.x + struck.x) / 2, y: (t.y + struck.y) / 2, until: S.time + 1.6, struck };
      // Record the struck stone's real path from the impact frame on,
      // so its motion trail is measured, never drawn by hand.
      S.struck = { stone: struck, trail: [{ x: struck.x, y: struck.y }] };
    }
  }
  if (S.struck && !S.struck.stone.dead) {
    const st = S.struck.stone, tr = S.struck.trail;
    if (Math.hypot(st.x - tr[tr.length - 1].x, st.y - tr[tr.length - 1].y) > 7)
      tr.push({ x: st.x, y: st.y });
  }
}
function settleTurn() {
  cullStones(S.stones, S.thrownStone);
  S.thrownStone = null; S.sweeping = false; S.ride = 0;
  const next = nextThrower(S.m);
  if (next) {
    S.m.turn = next; S.m.phase = 'aim'; S.power = 72;
    S.hint = next === 'red'
      ? 'Your stone: mouse aims, hold to charge power, release to throw — A/D handle turn'
      : `${S.m.skip.name} is calling the shot…`;
    if (next === 'blue') S.aiTimer = 1.1;
  } else {
    const r = finishEnd(S.m, S.stones);
    S.lastResult = r;
    if (S.m.phase === 'matchEnd') {
      const tourney = S.m.mode.id === 'tournament';
      const advance = tourney && S.m.winner === 'red' && S.m.stage < SKIPS.length - 1;
      S.banner = { title: S.m.winner === 'draw' ? 'MATCH DRAWN'
          : S.m.winner === 'red' ? 'YOU WIN' : `${S.m.skip.name} WINS`,
        lines: [`Final score  RED ${S.m.score.red} — ${S.m.score.blue} BLUE`,
                `Ends: ${S.m.endScores.map(e => `${e.red}-${e.blue}`).join('  ')}`,
                'Counting stones ringed gold',
                advance ? `Click: face ${SKIPS[S.m.stage + 1].name} next` : 'Click: back to menu'],
        final: { red: S.m.score.red, blue: S.m.score.blue, endScores: S.m.endScores,
                 sub: `${S.m.mode.name} · CPU SKIP ${S.m.skip.name} (${S.m.skip.style})`,
                 next: advance ? `Click: face ${SKIPS[S.m.stage + 1].name} next` : 'Click: back to menu' } };
    } else {
      S.banner = { title: r.team ? `${TEAMS[r.team].name} SCORES ${r.points}` : 'BLANK END',
        lines: [`Score  RED ${S.m.score.red} — ${S.m.score.blue} BLUE`,
                `Hammer next end: ${TEAMS[S.m.hammer].name} · charges refilled`,
                'Counting stones ringed gold',
                'Click / SPACE: next end — grooves melt'] };
    }
    S.hint = 'End complete: closest stones to the button score';
  }
}
function startNextEnd() {
  S.stones = []; S.grooves = []; S.banner = null; S.impact = null; S.m.phase = 'aim';
  S.m.turn = nextThrower(S.m);
  S.hint = S.m.turn === 'red' ? 'Your stone: mouse aims, hold to charge, release to throw'
    : `${S.m.skip.name} throws first this end…`;
  if (S.m.turn === 'blue') S.aiTimer = 1.0;
}
function afterMatch() {
  const advance = S.m.mode.id === 'tournament' && S.m.winner === 'red' && S.m.stage < SKIPS.length - 1;
  if (advance) startMatch(2, S.m.stage + 1, S.m.stage + 1);
  else { S.m.phase = 'menu'; S.banner = null; S.hint = 'Pick a mode (1/2/3) and a CPU skip (Q/W/E) — 3 carve charges per end'; }
}
// Broom placement while sweeping: squarely AHEAD of the sliding stone,
// in its direction of travel (64px ahead, 34px to one side) — never
// behind or below it. Both sides are tried; the winner is the one
// whose nearest obstacle (the button or any other live stone) is
// farthest away, so the brush head never covers a stone or the button.
function placeBrushAhead(t) {
  const sp = speed(t) || 1, dx = t.vx / sp, dy = t.vy / sp, px = -dy, py = dx;
  let best = null;
  for (const side of [1, -1]) {
    const x = t.x + dx * 64 + px * side * 34, y = t.y + dy * 64 + py * side * 34;
    let d = Math.hypot(x - HOUSE.x, y - HOUSE.y);
    for (const s of S.stones)
      if (s !== t && !s.dead) d = Math.min(d, Math.hypot(x - s.x, y - s.y));
    if (!best || d > best.d) best = { x, y, d, dx, dy, px, py, side };
  }
  return best;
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
  S.brush.x += (S.mouse.x - S.brush.x) * Math.min(1, dt * 14);
  S.brush.y += (S.mouse.y - S.brush.y) * Math.min(1, dt * 14);
  if (m.phase === 'sliding') {
    const t = S.thrownStone;
    const nearBrush = t && Math.hypot(S.brush.x - t.x, S.brush.y - t.y) < 130;
    const playerSweeps = t && t.team === 'red' && (S.mouse.down || S.keys[' ']) && nearBrush;
    const cpuSweeps = t && t.team === 'blue' && speed(t) > 60 && t.x < HOUSE.x - 60;
    if (cpuSweeps) {   // CPU broom rides ahead of its stone, same rule
      const b = placeBrushAhead(t);
      S.brush.x = b.x; S.brush.y = b.y;
      S.brush.angle = -0.58 + Math.sin(S.time * 16) * 0.3;
    }
    if (playerSweeps) S.brush.angle = -0.6 + Math.sin(S.time * 18) * 0.4;
    stepSliding(dt, !!(playerSweeps || cpuSweeps));
    if (!anyMoving(S.stones)) settleTurn();
  }
  S.brush.trail.push({ x: S.brush.x, y: S.brush.y });
  if (S.brush.trail.length > 14) S.brush.trail.shift();
}
function draw() {
  drawSheet(g);
  drawGrooves(g, S.grooves, S.time);
  if (S.m.phase === 'sliding') drawGhostAndTrail(g, S.thrownStone, S.ghostTrail,
    S.ghostLabel || undefined, S.ghostMark, S.ghostLabelPos);
  if (S.m.phase === 'sliding') drawStruckTrail(g, S.struck);
  const counting = (S.m.phase === 'endBreak' || S.m.phase === 'matchEnd') && S.lastResult
    ? S.lastResult.counting : [];
  for (const s of S.stones) drawStone(g, s, counting.includes(s));
  if (S.m.phase === 'aim' && S.m.turn === 'red') drawAim(g, S.aim, S.power, S.spin, 'red');
  if (S.m.phase === 'sliding') drawBrush(g, S.brush, S.sweeping, S.time);
  if (S.m.phase === 'sliding' && S.ride > 0.25) drawRideTag(g, S.thrownStone, S.ghostTrail,
    S.rideLabel || undefined);
  if (S.impact && S.time < S.impact.until) drawImpact(g, S.impact);
  drawHud(g, S.m, S.m.phase === 'aim' || S.m.phase === 'sliding' ? S.m.turn : null);
  drawHint(g, S.hint || 'Mouse aims · hold to charge · release to throw · sweep to carve · A/D turn', S.hintY);
  if (S.banner) drawBanner(g, S.banner.title, S.banner.lines, S.banner.final || null);
  if (S.m.phase === 'menu') drawMenu(g, S.selMode, S.selSkip);
}

// ---- input -------------------------------------------------------------
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', e => {
  const p = toCanvas(e); S.mouse.x = p.x; S.mouse.y = p.y;
  if (S.m.phase === 'aim' && S.m.turn === 'red')
    S.aim = { x: clamp(p.x, 300, 1180), y: clamp(p.y, 170, 680) };
});
canvas.addEventListener('mousedown', e => {
  const p = toCanvas(e); S.mouse.x = p.x; S.mouse.y = p.y; S.mouse.down = true;
  if (S.m.phase === 'menu') {
    if (p.x >= MENU_START.x && p.x <= MENU_START.x + MENU_START.w &&
        p.y >= MENU_START.y && p.y <= MENU_START.y + MENU_START.h)
      startMatch(S.selMode, S.selSkip);
    return;
  }
  if (S.m.phase === 'endBreak') { startNextEnd(); return; }
  if (S.m.phase === 'matchEnd') { afterMatch(); return; }
  if (S.m.phase === 'aim' && S.m.turn === 'red') { S.charging = true; S.power = 8; S.chargeDir = 1; }
});
addEventListener('mouseup', () => {
  S.mouse.down = false;
  if (S.charging && S.m.phase === 'aim' && S.m.turn === 'red')
    throwStone('red', S.aim.x, S.aim.y, S.power, S.spin);
  S.charging = false;
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  S.keys[k] = true;
  if (S.m.phase === 'menu') {
    if (k >= '1' && k <= '3') S.selMode = Number(k) - 1;
    if (k === 'q') S.selSkip = 0;
    if (k === 'w') S.selSkip = 1;
    if (k === 'e') S.selSkip = 2;
    if (k === 'enter' || k === ' ') { e.preventDefault(); startMatch(S.selMode, S.selSkip); }
    return;
  }
  if (k === 'a') S.spin = -1;
  if (k === 'd') S.spin = 1;
  if (k === 'm') { S.m.phase = 'menu'; S.banner = null; }
  if (k === 'r') startMatch(S.selMode, S.selSkip, S.m.stage);
  if (k === ' ') {
    e.preventDefault();
    if (S.m.phase === 'endBreak') startNextEnd();
    else if (S.m.phase === 'matchEnd') afterMatch();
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

// ---- scripted screenshot states (?shot=cover|price|menu|takeout|end) --
// Honest construction: the scoreline of finished ends is set as match
// state (a reachable score, hammer consistent with who scored last),
// then every stone on the sheet is thrown through the real throwStone +
// stepSliding physics with scripted aim/power/sweep inputs. HUD numbers
// are read from that state, never typed onto the picture.
function setHistory(endScores, hammer) {
  S.m.endScores = endScores;
  S.m.score = { red: endScores.reduce((a, e) => a + e.red, 0),
                blue: endScores.reduce((a, e) => a + e.blue, 0) };
  S.m.end = endScores.length + 1;
  S.m.hammer = hammer;
  S.m.thrown = { red: 0, blue: 0 };
  S.m.charges = { red: 3, blue: 3 };
  S.m.turn = nextThrower(S.m); S.m.phase = 'aim';
}
function simThrow(team, tx, ty, power, spin, sweepFn = null, stopFn = null) {
  throwStone(team, tx, ty, power, spin);
  const t = S.thrownStone;
  for (let i = 0; i < 1200; i++) {
    S.time += 1 / 60;
    const sweep = sweepFn ? sweepFn(t) : false;
    if (sweep) {
      // Broom sweeps AHEAD of the stone in its direction of travel,
      // on whichever side keeps it clearest of the button and every
      // other live stone (placeBrushAhead). The scrub trail runs from
      // the brush head back toward the stone with a lateral scrub
      // offset toward the chosen side, so trail + shavings read as
      // action without covering the stone or the button.
      const b = placeBrushAhead(t);
      const scrub = [0, 6, 10, 6];
      S.brush = { x: b.x, y: b.y, angle: -0.58,
        trail: scrub.map((off, i) => ({
          x: b.x - b.dx * i * 24 + b.px * b.side * off,
          y: b.y - b.dy * i * 24 + b.py * b.side * off,
        })) };
    }
    stepSliding(1 / 60, sweep);
    if (stopFn && stopFn(t, i)) return t;      // freeze mid-slide for the shot
    if (!anyMoving(S.stones)) break;
  }
  settleTurn();
  return t;
}
// Counterfactual: the identical throw (same release, same sweeping)
// simulated with no groove in the ice. Its dashed trail ends where the
// stone really would have stopped — never drawn by hand.
function ghostSim(team, tx, ty, power, spin, sweepFn = null) {
  const s = newStone(team, HACK.x + 24, HACK.y);
  const v = releaseVelocity(HACK, tx, ty, power, spin);
  s.vx = v.vx; s.vy = v.vy; s.spin = spin; s.moving = true;
  const trail = [{ x: s.x, y: s.y }];
  for (let i = 0; i < 1200; i++) {
    stepStone(s, 1 / 60, sweepFn ? sweepFn(s) : false);
    if (Math.hypot(s.x - trail[trail.length - 1].x, s.y - trail[trail.length - 1].y) > 9)
      trail.push({ x: s.x, y: s.y });
    if (speed(s) <= 4) break;
  }
  trail.push({ x: s.x, y: s.y });
  return trail;
}
function setupShot(name) {
  if (name === 'menu') {
    S.selMode = 2; S.selSkip = 2;              // TOURNAMENT vs ADA FROST
    S.m = newMatch(MODES[2], SKIPS[2]); S.m.phase = 'menu';
    S.hint = 'Pick a mode (1/2/3) and a CPU skip (Q/W/E) — 3 carve charges per end, grooves bend your stones too';
  } else if (name === 'cover') {
    startMatch(0, 0);
    setHistory([{ red: 2, blue: 0 }, { red: 0, blue: 2 }, { red: 1, blue: 0 }], 'blue');
    // A real mid-end position: red carves the gold arc (1 charge) and
    // stops in the house; blue guards low; red guards low; blue's draw
    // rides red's groove into the house (the price); then the hero
    // throw enters the groove early, rides the rail onto the button
    // while the broom sweeps ahead of it (1 more charge). Without the
    // groove the identical throw curls away and misses (dashed ghost,
    // simulated). Stones on the sheet: red 3, blue 2 — stones-left
    // HUD reads red 5, blue 6, exactly as thrown.
    simThrow('red', 988, 400, 58, 1, s => s.x > 340);         // carve the arc
    simThrow('blue', 820, 575, 58, -1);                       // blue guard low
    simThrow('red', 905, 545, 62, -1);                        // red guard low
    simThrow('blue', 988, 260, 70, 1);                        // blue rides the groove in
    S.ghostTrail = ghostSim('red', 988, 290, 56, 1, s => s.x > 700);
    simThrow('red', 988, 290, 56, 1, s => s.x > 700,
      s => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y) < 17);   // freeze on the button
    S.hint = 'SWEEP! It rides the gold groove onto the button';
  } else if (name === 'price') {
    // The price of carving, mid-end vs Milo Moss (the draw master):
    // blue carves its ice-blue groove across the top and counts three
    // in the house; red carves the gold diagonal (and a low guard
    // groove: 2 of 3 charges spent, blue 1 of 3). Red's draw at the
    // button then enters its OWN gold groove early and rides it wide
    // and low, away from the house — the dashed ghost is the identical
    // throw with no groove in the ice, ending on the button. Frozen
    // mid-slide with the broom ahead of the stone. Stones: thrown
    // red 4 / blue 4, all 8 on the sheet, stones-left 4 / 4.
    startMatch(0, 1);
    setHistory([{ red: 2, blue: 0 }, { red: 0, blue: 1 }, { red: 1, blue: 0 },
                { red: 0, blue: 2 }], 'red');
    simThrow('blue', 988, 300, 56, 1, s => s.x > 560 && s.x < 920);   // carve blue groove
    simThrow('red', 988, 560, 54, 1, s => s.x > 340 && s.x < 760);    // carve gold diagonal
    simThrow('blue', 950, 500, 70, -1);                               // blue counts low
    simThrow('red', 950, 380, 58, 1);                                 // red guard top
    simThrow('blue', 840, 270, 58, 1);                                // blue guard top
    simThrow('red', 900, 600, 56, -1, s => s.x > 620 && s.x < 860);   // carve low guard (charge 2)
    simThrow('blue', 988, 340, 66, -1);                               // blue counts again
    S.ghostTrail = ghostSim('red', 988, 418, 72, 1);
    S.ghostLabel = 'without groove: button'; S.ghostMark = 'ring';
    // Labels parked on empty ice: ghost label above the house (leader
    // to the button ring), caption lifted clear of the HOG LINE text.
    S.ghostLabelPos = { x: 1080, y: 218 }; S.hintY = 634;
    S.rideLabel = 'OWN GROOVE BITES \u2198';
    const hero = simThrow('red', 988, 418, 72, 1, null,
      s => s.x > 765);                                               // freeze bent wide
    // Label pin: first trail point where the real path has visibly
    // left the ghost line (>55px) — the bend itself, measured.
    hero.tagAt = hero.trail.find(p =>
      Math.min(...S.ghostTrail.map(q => Math.hypot(p.x - q.x, p.y - q.y))) > 55) || hero.grooveEntry;
    const b = placeBrushAhead(hero);                                  // broom ahead, not sweeping
    S.brush = { x: b.x, y: b.y, angle: -0.58,
      trail: [0, 6, 10, 6].map((off, i) => ({
        x: b.x - b.dx * i * 24 + b.px * b.side * off,
        y: b.y - b.dy * i * 24 + b.py * b.side * off,
      })) };
    S.sweeping = false;
    S.hint = 'Your own gold groove drags the draw wide — carving has a price';
  } else if (name === 'takeout') {
    // Hammer takeout, end 6 vs Vera Vane: blue counts on the button,
    // red carves top and low grooves (2 charges), guards wall both
    // sides, blue backs the house. Red's hammer stone sweeps and
    // carves its last charge on the way in, strikes the blue shot
    // stone off-centre and freezes the frame with blue flying out of
    // the house on its recorded trail, red stopped in the red ring
    // where blue sat. Thrown 4/4, all 8 on the sheet, left 4/4.
    startMatch(0, 0);
    setHistory([{ red: 2, blue: 0 }, { red: 0, blue: 1 }, { red: 1, blue: 0 },
                { red: 0, blue: 2 }, { red: 0, blue: 1 }], 'red');
    const blueShot = simThrow('blue', 988, 418, 72, 1);      // blue on the button
    simThrow('red', 880, 300, 56, 1, s => s.x > 430 && s.x < 820);   // carve top groove
    simThrow('blue', 820, 540, 58, -1);                      // blue guard low
    simThrow('red', 800, 610, 56, -1, s => s.x > 450 && s.x < 720);  // carve low groove
    simThrow('blue', 1050, 540, 73, 1);                      // blue backs the house
    simThrow('red', 850, 330, 59, 1);                        // red guard top
    simThrow('blue', 790, 275, 57, 1);                       // blue guard top
    S.impact = null; S.struck = null;
    simThrow('red', 988, 485, 90, 1, s => s.x < 760,
      () => S.impact && S.impact.struck === blueShot &&
            Math.hypot(blueShot.x - HOUSE.x, blueShot.y - HOUSE.y) > 190);
    // Broom parked clear of the house, below the hero's line, so the
    // burst, the flying blue stone and the red stone stay unobscured.
    S.brush = { x: 835, y: 488, angle: -1.12,
      trail: [0, 6, 10, 6].map((off, i) => ({ x: 835 - i * 26, y: 488 - i * 7 + off })) };
    S.sweeping = false;
    S.hint = 'HAMMER TAKEOUT — blue knocked out, red takes its place';
  } else if (name === 'end') {
    // A full 8-end match played through from 0-0, no seeded scores:
    // Vera Vane calls every blue shot herself (cpuCall, seeded rng so
    // the render is reproducible), red answers as the player — soft
    // draws around the button, take-out weight late in an end when
    // blue sits shot. Every end is thrown stone by stone through
    // simThrow, scored by finishEnd, hammer passing by the rules.
    // Red trails 1-5 after five ends, then steals the match 6-5 in
    // the eighth. In the final end exactly two grooves are carved —
    // blue's first throw and a red take-out sweep — so the price of
    // carving is still on the ice beside the gold-ringed counters.
    startMatch(0, 0);
    const matchRng = makeRng(11);
    const draws = [[988, 440, 71, 1], [970, 390, 70, -1],
                   [1000, 460, 70, 1], [988, 418, 71, -1]];
    const distButton = s => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
    for (let end = 1; end <= 8; end++) {
      let blueThrows = 0;
      // settleTurn scores the end and resets thrown counts, so the
      // phase — not nextThrower — is what stops this end's throws.
      while (nextThrower(S.m) && S.m.phase !== 'endBreak' && S.m.phase !== 'matchEnd') {
        const team = nextThrower(S.m);
        if (team === 'blue') {
          const call = cpuCall(S.m, S.stones, matchRng);
          const spin = matchRng() < 0.5 ? -1 : 1;
          const firstBlue = blueThrows++ === 0;
          simThrow('blue', call.tx, call.ty, call.power, spin,
            end < 8 ? (s => s.x < HOUSE.x - 60)
                    : firstBlue ? (s => s.x > 430 && s.x < 860) : null);
        } else {
          const blueIn = S.stones.filter(s => !s.dead && s.team === 'blue' &&
            distButton(s) <= HOUSE.r12 + 24).sort((a, b) => distButton(a) - distButton(b));
          const redIn = S.stones.filter(s => !s.dead && s.team === 'red' &&
            distButton(s) <= HOUSE.r12 + 24).sort((a, b) => distButton(a) - distButton(b));
          const left = 8 - S.m.thrown.red;
          if (blueIn.length && (!redIn.length || distButton(blueIn[0]) < distButton(redIn[0])) && left <= 3) {
            simThrow('red', blueIn[0].x, blueIn[0].y + 10, 88,
              blueIn[0].y > HOUSE.y ? -1 : 1, s => s.x < 700);
          } else {
            const [tx, ty, p, spin] = draws[S.m.thrown.red % draws.length];
            simThrow('red', tx, ty, p, spin);
          }
        }
      }
      if (end < 8) startNextEnd();
    }
    S.hint = `Final: RED wins ${S.m.score.red}-${S.m.score.blue} — counting stones ringed gold`;
    S.hintY = 640;
  }
}
const shot = params.get('shot');
if (shot) setupShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (!shot) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__groovewright = S;   // state handle for tests
