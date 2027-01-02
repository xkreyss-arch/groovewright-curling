// Shot 4 face + back-arm glove guards (gold pose/camera frozen).
// run: node --test game/src/shot4-face.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const sweeper = readFileSync(join(here, 'sweeper3d.js'), 'utf8');

test('delivery face: smaller eyes, eyelids, target pupils, calm mouth', () => {
  assert.ok(sweeper.includes('eyeWhites[i].scale.set(0.80, 0.66, 0.52)'),
    'eyes smaller than gold 1.08/1.05');
  assert.ok(sweeper.includes('eyelids[i].visible = true'), 'eyelids shown');
  assert.ok(sweeper.includes('pupils[i].position.set(sx * 0.037 + 0.006, 0.009'),
    'pupils dropped toward the target');
  assert.ok(sweeper.includes('mouth.scale.set(0.88, 0.16, 0.42)'),
    'closed calm mouth line');
});

test('no seam lines in delivery face; gold face restored elsewhere', () => {
  assert.ok(sweeper.includes('cheeks[i].visible = false'), 'cheek discs hidden');
  assert.ok(sweeper.includes('beardMesh.visible = false'), 'beard seam hidden');
  assert.ok(sweeper.includes('eyeWhites[i].scale.set(1.08, 1.05, 0.52)'),
    'gold eyes restored for shots 1-3');
  assert.ok(sweeper.includes('eyelids[i].visible = false'), 'lids off elsewhere');
});

test('back-arm glove: connected fist+cuff, delivery only', () => {
  assert.ok(sweeper.includes('bones.wristL.add(gloveGroup)'),
    'glove on the back (left/broom) wrist');
  assert.ok(sweeper.includes('gloveCuff'), 'cuff closes the wrist gap');
  assert.ok(sweeper.includes('gloveGroup.visible = true; // gloved hand'),
    'shown in deliver()');
  assert.equal(sweeper.split('gloveGroup.visible = false').length - 1, 3,
    'hidden at build, in pose() and in stand()');
});

test('gold delivery pose and grips untouched', () => {
  assert.ok(sweeper.includes('const gripL = [-0.42, 0.60 - 0.02 * push + 0.32 * rise, 0.24];'),
    'back-arm grip gold-exact');
  assert.ok(sweeper.includes("solveArm('R', [-0.03, handY, handZ], [0.80, -0.05, -0.30]);"),
    'stone-arm solve gold-exact');
  assert.ok(sweeper.includes('bones.head.rotation.set(-0.06 - 0.20 * push + 0.14 * rise, -0.24 * push, 0);'),
    'head pose gold-exact');
});
