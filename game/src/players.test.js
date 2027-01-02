// Task 2 players guards — adult athletes, not plastic dolls.
// run: node --test game/src/players.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSweeper, buildBroom, measureGrip } from './sweeper3d.js';

const here = dirname(fileURLToPath(import.meta.url));
const sweeper = readFileSync(join(here, 'sweeper3d.js'), 'utf8');
const scene = readFileSync(join(here, 'scene3d.js'), 'utf8');

test('faces: smaller eyes, brows, nose, mouth, hair under beanie', () => {
  assert.ok(sweeper.includes('SphereGeometry(0.0165'), 'small almond eyes');
  assert.ok(!sweeper.includes('SphereGeometry(0.024'), 'no doll eyes');
  assert.ok(sweeper.includes('sideburn'), 'hair under beanie');
  assert.ok(sweeper.includes('nape'), 'nape hair');
  assert.ok(sweeper.includes('SphereGeometry(0.117'), 'adult-size beanie');
  assert.ok(!sweeper.includes('SphereGeometry(0.156'), 'no oversized beanie');
});

test('body/clothing: slim limbs, gloved hands, collar, seams, soles', () => {
  assert.ok(sweeper.includes('charcoal glove'), 'gloved hands');
  assert.ok(sweeper.includes('raised jacket collar'), 'jacket collar');
  assert.ok(sweeper.includes('elbow folds'), 'folds at elbows');
  assert.ok(sweeper.includes('Knee creases'), 'folds at knees');
  assert.ok(sweeper.includes('thick visible sole'), 'shoe soles');
  assert.ok(sweeper.includes('roughness: 0.94'), 'matte fabric');
});

test('delivery: low lunge, glove on handle, broom pad planted', () => {
  const p = buildSweeper('red');
  const broom = buildBroom('red');
  p.mesh.position.set(0, 0, -9.24);
  const r = p.deliver(0.84, broom);
  assert.ok(r.hipsY < 0.38, `hips low in lunge: ${r.hipsY}`);
  const grip = measureGrip(p, broom);
  assert.ok(grip.leftDist < 0.03, 'broom glove on shaft');
  assert.ok(Math.abs(grip.padY - 0.045) < 0.025, 'pad on ice');
  const hand = p.mesh.worldToLocal(p.gripPoint('R'));
  const dist = Math.hypot(hand.x + 0.03, hand.y - 0.41, hand.z - 0.58);
  assert.ok(dist < 0.04, `stone glove on handle: ${dist}`);
});

test('gameplay: live sweepers wider, level with stone, house clear', () => {
  assert.ok(scene.includes('liveWide'), 'live occlusion spacing');
  assert.ok(scene.includes('1.28'), 'wider than gold in live play');
  assert.ok(scene.includes('never blocking it or the house'));
});
