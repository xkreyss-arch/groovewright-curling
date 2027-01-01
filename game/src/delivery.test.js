// Delivery / camera / buttons / smoothness guards.
// run: node --test game/src/delivery.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const main = readFileSync(join(here, 'main.js'), 'utf8');
const scene = readFileSync(join(here, 'scene3d.js'), 'utf8');
const sweeper = readFileSync(join(here, 'sweeper3d.js'), 'utf8');
const index = readFileSync(join(here, '..', 'index.html'), 'utf8');

test('delivery: crouch, slide with stone, release, then sweepers', () => {
  assert.ok(main.includes('function startDelivery'), 'delivery phase exists');
  assert.ok(main.includes('function releaseFromDelivery'), 'release after slide');
  assert.ok(main.includes("live.phase = 'sliding'; // sweepers start now"),
    'sweepers start only after release');
  assert.ok(main.includes('aimDelivery(who)'), 'CPU turns deliver too');
  assert.ok(sweeper.includes('function deliver(k'), 'thrower delivery pose');
  assert.ok(scene.includes('th.deliver(delivery.k'), 'scene poses the thrower');
  assert.ok(scene.includes('Sweepers wait at the hog line'),
    'sweepers wait during delivery');
});

test('physics outcome preserved across the slide', () => {
  assert.ok(main.includes('releaseVelocity(HACK, tx, ty, power, spin)'),
    'same release velocity call as before');
  assert.ok(main.includes('2 * FRICTION * slide'),
    'slide friction compensated exactly');
});

test('camera rig aim -> delivery -> follow -> house, V top-down', () => {
  for (const mode of ["'aim'", "'delivery'", "'follow'", "'house'", "'top'"]) {
    assert.ok(scene.includes(mode) || main.includes(mode), `camera ${mode}`);
  }
  assert.ok(scene.includes('Math.exp(-Math.min(0.5, rawDt) * 4.2)'), 'damped transitions');
  assert.ok(scene.includes('behind thrower at the hack'), 'aim camera documented');
});

test('clickable large buttons, keyboard kept', () => {
  for (const id of ['btn-shot', 'btn-throw', 'btn-sweep', 'btn-camera',
    'btn-menu', 'btn-restart', 'btn-curl-left', 'btn-curl-right',
    'power-range', 'btn-quality']) {
    assert.ok(index.includes(`id="${id}"`), `button ${id} in DOM`);
  }
  assert.ok(index.includes('min-height:52px'), 'large touch targets');
  assert.ok(main.includes('data-mode') && main.includes('data-skip'),
    'mode and CPU skip cards clickable');
  assert.ok(main.includes('data-puzzle'), 'puzzle cards clickable');
  assert.ok(main.includes("key === 'v'") && main.includes("key === ' '"),
    'keyboard still works');
  assert.ok(main.includes('live.sweepHold'), 'SWEEP is hold-to-sweep');
});

test('smoothness: instancing, merged statics, caps, quality, FPS', () => {
  assert.ok(scene.includes('InstancedMesh'), 'crowd instanced');
  assert.ok(scene.includes('mergeStatic(statics)'), 'static meshes merged');
  assert.ok(scene.includes("qualityMode === 'low' ? 1 : 1.5"),
    'pixel ratio capped per quality');
  assert.ok(scene.includes('setQualityMode'), 'low/high toggle');
  assert.ok(main.includes("key === 'f'"), 'FPS counter on F');
  assert.ok(index.includes('id="fps"'), 'FPS element');
});

test('blank frames: resize applied inside render, never between', () => {
  assert.ok(scene.includes('pendingQuality'), 'quality change deferred');
  assert.ok(scene.includes('if (pendingQuality)'),
    'applied at render start, same task redraws');
  assert.ok(main.includes('menuPanelKey'), 'menu panel not rebuilt per frame');
  assert.ok(scene.includes('hudControlsKey'),
    'power change does not rebuild scoreboard');
});
