// Aim-lock + live carve charges (2 Jan fix). Run:
// node --test game/src/aim-lock.test.js
// The pointer journey itself (set aim, move to THROW, click, aim
// unchanged; puzzle 1 solved with the mouse alone; all 24 puzzle
// defaults cursor-independent) is proven live in headless Chromium
// by the CDP harness in the fix output folder; here we pin the
// contract that makes it possible, plus the puzzle-1 physics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUZZLES, puzzleSolved, playPuzzleThrow } from './puzzles.js';

const here = dirname(fileURLToPath(import.meta.url));
const index = readFileSync(join(here, '..', 'index.html'), 'utf8');
const main = readFileSync(join(here, 'main.js'), 'utf8');
const scene = readFileSync(join(here, 'scene3d.js'), 'utf8');

test('aim updates only over the game canvas, never over the buttons', () => {
  assert.ok(!main.includes("wrap.addEventListener('mousemove'"),
    'no mousemove on #wrap (the bug: THROW dragged the aim)');
  assert.ok(main.includes("glBox.addEventListener('mousemove'"),
    'mousemove is on the canvas box only');
  assert.ok(main.includes("live.phase === 'aim' && !live.aimLocked"),
    'locked aim ignores pointer movement');
});

test('click on the ice locks the target; a click never throws', () => {
  assert.ok(main.includes('live.aimLocked = !live.aimLocked'),
    'canvas click toggles the lock');
  assert.ok(main.includes('glBox.contains(ev.target)'),
    'only a click on the canvas toggles it');
  const clickBlock = main.slice(main.indexOf('live.aimLocked = !live.aimLocked'));
  assert.ok(!clickBlock.slice(0, 200).includes("phase = 'charging'"),
    'locking does not start a charge');
});

test('locked target has a visible marker and a plain-words label', () => {
  assert.ok(scene.includes('aimLockDot'), 'white centre dot when locked');
  assert.ok(scene.includes('0xffd34d'), 'steady gold ring when locked');
  assert.ok(main.includes('TARGET LOCKED'), 'power meter says locked');
  assert.ok(main.includes('click ice to lock target'),
    'power meter says how to lock');
});

test('every default call starts locked, cursor-independent', () => {
  assert.ok(main.includes('live.aim = { x: sol.tx, y: sol.ty }'),
    'puzzle default aim is its own solution call');
  const locks = main.match(/live\.aimLocked = true/g) || [];
  assert.ok(locks.length >= 3,
    'puzzle, turn default and shot preset all start locked');
  for (const puzzle of PUZZLES) {
    const sol = puzzle.solution;
    assert.ok(Number.isFinite(sol.tx) && Number.isFinite(sol.ty),
      `puzzle ${puzzle.id} default aim is a fixed point`);
    assert.ok(sol.tx >= 220 && sol.tx <= 1220 &&
      sol.ty >= 170 && sol.ty <= 670,
      `puzzle ${puzzle.id} default aim is on the sheet`);
  }
});

test('puzzle 1 is solvable with the mouse alone (THROW, no sweep)', () => {
  const puzzle = PUZZLES[0];
  assert.equal(puzzle.solution.sweep, false,
    'solution needs no sweeping, so one THROW click delivers it');
  const stones = playPuzzleThrow(puzzle, puzzle.solution);
  assert.ok(puzzleSolved(puzzle, stones),
    'default locked aim + default power solves puzzle 1');
});

test('carve charges for both teams show compact in live play', () => {
  assert.ok(scene.includes(
    'CARVE CHARGES LEFT: EMBER ${m.charges.red}/3'),
    'red charges from live state');
  assert.ok(scene.includes('FJORD ${m.charges.blue}/3'),
    'blue charges from live state');
  assert.ok(!index.includes(
    'body:not(.shot) .hud-sub, body:not(.shot) .hud-charges'),
    'live play no longer hides the charges line');
  assert.ok(index.includes(
    'body:not(.shot) .hud-charges { font-size: 12.5px'),
    'compact in live play');
});
