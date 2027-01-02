// Step 3 camera guards (3 Jan, no submit): shot 1 reframed only.
// Shot 4's behind-the-shoulder candidate exposed geometry defects
// at 3x (pointed trailing toe, stone hand not visibly gripping),
// so the delivery camera stays at the e247bc9 fallback exactly,
// as do shots 2 and 3. Models, effects and HUD values untouched.
// run: node --test game/src/step3-camera.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOT_CAMS, SHOT_PICK } from './scene3d.js';

test('shot 1: aim lifted to the house, heads clear the top', () => {
  assert.deepEqual(SHOT_CAMS.cover.C, {
    pos: [-3.65, 4.96, -9.05], tgt: [-0.23, 0.40, -3.11],
    fov: 36, turn: -1.55,
  });
  assert.equal(SHOT_PICK.cover, 'C');
});

test('shots 2 and 3 cameras unchanged from e247bc9', () => {
  assert.deepEqual(SHOT_CAMS.top.C,
    { pos: [0.00, 9.60, -3.55], tgt: [0.00, 0, -3.55], fov: 48 });
  assert.deepEqual(SHOT_CAMS.groove.C,
    { pos: [-0.78, 2.95, -3.05], tgt: [0.25, 0, 0.15], fov: 44 });
});

test('shot 4 camera reverted to the e247bc9 fallback', () => {
  assert.deepEqual(SHOT_CAMS.delivery.C,
    { pos: [-1.18, 0.48, -6.75], tgt: [0.02, 0.36, -8.90], fov: 40 });
  assert.equal(SHOT_PICK.delivery, 'C');
});
