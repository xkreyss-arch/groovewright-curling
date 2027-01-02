// Geometry fixes: hair fills the beanie shell, elbow joints closed.
// run: node --test game/src/geometry-fixes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const sweeper = readFileSync(join(here, 'sweeper3d.js'), 'utf8');

test('beanie: hair crown inside dome, side+back falls to the jaw', () => {
  assert.ok(sweeper.includes('new THREE.SphereGeometry(0.149, 20, 14, 0, Math.PI * 2, 0, 1.82)'),
    'hair crown just inside the 0.156 dome, rim past the dome edge');
  assert.ok(sweeper.includes('hairCrown.position.copy(dome.position)'),
    'crown centred on the dome, pose unchanged');
  assert.ok(sweeper.includes('sideHair.position.set(sx * 0.112, -0.010, -0.005)'),
    'side hair both sides under the rim');
  assert.ok(sweeper.includes('backHair.position.set(0, -0.005, -0.105)'),
    'back hair closes the rear gap');
});

test('elbows: jacket-cloth joint sphere on both elbow bones', () => {
  assert.ok(sweeper.includes('new THREE.SphereGeometry(0.074, 24, 18)'),
    'rounded joint wider than the 0.068/0.070 loft rings at the elbow');
  assert.ok(sweeper.includes("bones[`elbow${side}`].add(elbowJoint)"),
    'both elbows, same mesh bug');
  assert.ok(sweeper.includes('new THREE.Mesh(elbowGeo, material)'), 'body material: sleeve shading, not a flat cap');
});

test('elbows: red sleeve material only, no pale/skin tint shoulder-to-wrist', () => {
  const elbowBlock = sweeper.slice(sweeper.indexOf('Closed elbow joints'),
    sweeper.indexOf('Delivery glove on the back'));
  assert.ok(elbowBlock.includes('new THREE.Color(kit.jacket)'), 'same jacket red as the sleeve');
  assert.ok(elbowBlock.includes('new THREE.Color(kit.jacketDark)'), 'sleeve back shading');
  assert.ok(elbowBlock.includes('foldShade(theta, 7, 0.20)'), 'same fold shading as sleeveColor');
  assert.ok(!/0xe9b08e|\.lerp\(|C\.skin|stripeWhite/i.test(elbowBlock),
    'no skin/pale/white colour mixed into the elbow joint or end cap');
});

test('pose, camera inputs and delivery face untouched', () => {
  assert.ok(sweeper.includes('const gripL = [-0.42, 0.60 - 0.02 * push + 0.32 * rise, 0.24];'));
  assert.ok(sweeper.includes('bones.head.rotation.set(-0.06 - 0.20 * push + 0.14 * rise, -0.24 * push, 0);'));
  assert.ok(sweeper.includes('mouth.scale.set(0.88, 0.16, 0.42)'));
});
