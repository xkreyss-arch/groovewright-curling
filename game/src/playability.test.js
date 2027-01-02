// Playability pass guards (items 1-9). Run:
// node --test game/src/playability.test.js
// The file:// load itself is proven by the CDP harness in the
// playability output folder; here we pin the contract that makes
// it possible: one classic script, no ES module entry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const index = readFileSync(join(here, '..', 'index.html'), 'utf8');
const main = readFileSync(join(here, 'main.js'), 'utf8');
const scene = readFileSync(join(here, 'scene3d.js'), 'utf8');
const sound = readFileSync(join(here, 'sound.js'), 'utf8');

test('1 double-click: classic bundle script, no module entry', () => {
  assert.ok(!index.includes('type="module"'), 'no ES module script');
  assert.ok(index.includes('<script src="./groovewright.min.js"></script>'),
    'one classic script');
  assert.ok(existsSync(join(here, '..', 'groovewright.min.js')),
    'bundle committed beside index.html');
  const bundle = readFileSync(join(here, '..', 'groovewright.min.js'), 'utf8');
  assert.ok(!/^\s*import\s/m.test(bundle), 'bundle has no imports');
  assert.ok(bundle.includes('GROOVEWRIGHT'), 'bundle is the game');
});

test('2 delivery: about 2.5s crouch push slide release, both teams', () => {
  assert.ok(main.includes('dur: 2.5'), '2.5 second delivery');
  assert.ok(main.includes('crouch in the hack, push off'),
    'crouch/push/slide staging');
  assert.ok(scene.includes('Low behind the hack'),
    'aim camera low behind hack, whole thrower');
});

test('3 stone centred, sweepers beside never in the way', () => {
  assert.ok(scene.includes('the moving stone is the centre of the frame'));
  // Task 2 item 5: live sweepers wider and level with the stone so
  // they never block the house or moving stone; cover keeps gold.
  assert.ok(scene.includes('heroPos.x + side * liveWide'),
    'sweepers beside the stone');
  assert.ok(scene.includes('heroPos.z + liveAhead'),
    'sweepers level with the stone in live play');
  assert.ok(scene.includes('never blocking it or the house'));
});

test('4 miss feedback: path, target, computed reason, RETRY', () => {
  for (const reason of ['Too heavy', 'Too light', 'Wrong curl',
    'Missed the stone']) {
    assert.ok(main.includes(reason), reason);
  }
  assert.ok(index.includes('id="btn-retry"'), 'large RETRY button');
  assert.ok(main.includes('function retryThrow'), 'retry restores state');
  assert.ok(main.includes('live.feedback.trail'), 'path taken is drawn');
});

test('5 every puzzle/turn starts with its own shot settings', () => {
  assert.ok(main.includes('function defaultShotForTurn'));
  assert.ok(main.includes('live.power = sol.power'),
    'puzzle starts from its own solution call');
  assert.ok(main.includes("if (who === 'red' && !live.puzzle) defaultShotForTurn()"),
    'match turn resets the call');
});

test('6 aiming: predicted path, target marker, large power meter', () => {
  assert.ok(main.includes('function predictedAimTrail'),
    'predicted path from real physics');
  assert.ok(scene.includes('TubeGeometry'), 'predicted path is a fat tube');
  assert.ok(index.includes('id="hud-power"'), 'large power meter');
  assert.ok(scene.includes('RingGeometry(0.34, 0.46'),
    'large target ring');
});

test('7 clean screen while the stone moves', () => {
  assert.ok(index.includes('body[data-phase="sliding"] #hud-hint'));
  assert.ok(index.includes('body[data-phase="sliding"] #btn-sweep'));
  assert.ok(index.includes('id="hud-stone"'), 'stone info stays');
});

test('8 reactions follow the real result', () => {
  assert.ok(main.includes('live.reaction = { team: call.team, good }'));
  assert.ok(scene.includes("happy ? 'celebrate' : 'down'"),
    'celebrate or disappointment pose');
});

test('9 generated sound, no files, mute button', () => {
  assert.ok(sound.includes('AudioContext'), 'Web Audio');
  assert.ok(sound.includes('soundCollision') && sound.includes('soundCrowd'));
  assert.ok(!sound.includes('.mp3') && !sound.includes('.wav'),
    'no external audio files');
  assert.ok(index.includes('id="btn-mute"'), 'mute button');
});
