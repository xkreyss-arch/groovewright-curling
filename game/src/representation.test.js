// GROOVEWRIGHT representation test —
// run: node --test game/src/representation.test.js
//
// The screenshots must represent what players actually play. These
// guards pin that contract in source: the 2D broadcast view file is
// gone, no 2D sheet canvas exists, the menu and puzzle screens are
// panels over the 3D arena, V only toggles between the 3D camera and
// the same scene from above, and "WINS" branch labels are gated on
// the true last stone of the match.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const main = readFileSync(join(here, 'main.js'), 'utf8');
const scene = readFileSync(join(here, 'scene3d.js'), 'utf8');
const index = readFileSync(join(here, '..', 'index.html'), 'utf8');

test('the old 2D broadcast view is deleted, not hidden', () => {
  assert.equal(existsSync(join(here, 'broadcast.js')), false,
    'broadcast.js must not exist');
  assert.ok(!main.includes("from './broadcast.js'"), 'no broadcast import');
  assert.ok(!/drawBroadcast|drawTopDown|drawMenuBroadcast/.test(main),
    'no 2D draw calls in main.js');
  assert.ok(!index.includes('id="sheet"'), 'no 2D sheet canvas');
  // Final-round brief (2 Jan) explicitly orders a top-down minimap
  // inset of the same state on cover + groove shots. It is a HUD
  // inset drawn from game coordinates, not a 2D view of the game:
  // the arena itself stays the one 3D scene.
  assert.ok(index.includes('id="hud-minimap"'), 'minimap inset in DOM');
  assert.ok(scene.includes('drawMinimap'), 'minimap painter in scene3d');
  assert.ok(scene.includes('state.grooves') && scene.includes('state.stones'),
    'minimap draws the real stones and groove');
});

test('3D arena is the view from menu to result', () => {
  assert.ok(main.includes("live.screen === 'menu'"), 'menu screen exists');
  assert.ok(main.includes('drawBackdrop'), 'menu/puzzles render the 3D arena');
  assert.ok(main.includes("showOverlay('menu')"), 'menu panel over arena');
  assert.ok(main.includes("showOverlay('puzzles')"), 'puzzle panel over arena');
  assert.ok(index.includes('id="menu-overlay"'), 'menu overlay in DOM');
  assert.ok(index.includes('id="puzzle-overlay"'), 'puzzle overlay in DOM');
  // Menu/puzzle text is boxed: fixed-height cards, hidden overflow.
  assert.ok(index.includes('.puzzle-card') && index.includes('overflow: hidden'),
    'puzzle card text cannot spill outside its box');
});

test('V toggles 3D camera / same scene from above, nothing else', () => {
  assert.ok(main.includes("live.view = live.view === '3d' ? 'top' : '3d'"),
    'two-state camera toggle');
  assert.ok(main.includes("view: live.view === 'top' ? 'top' : undefined"),
    'top passes the 3D top camera to the same renderer');
  assert.ok(scene.includes("camMode === 'top'"),
    'scene3d owns the from-above camera in the live rig');
  assert.ok(main.includes("live.phase === 'delivery' ? 'delivery'"),
    'camera follows the delivery slide');
  assert.ok(main.includes(": 'house'"),
    'camera ends on the house result view');
  assert.ok(!main.includes("'broadcast'"), 'no broadcast view state');
});

test('WINS labels only on the true last stone of the match', () => {
  assert.ok(main.includes('function isLastStoneOfMatch'),
    'last-stone gate exists');
  assert.ok(main.includes('m.end === m.endsTotal'),
    'gate requires the final end');
  assert.ok(main.includes('m.thrown.red + m.thrown.blue >= 16'),
    'gate requires the 16th stone');
  // Every branchLabel call site passes the gate result.
  const calls = main.match(/^.*branchLabel\(.*$/gm) || [];
  const callSites = calls.filter((c) => !c.includes('function branchLabel'));
  assert.ok(callSites.length >= 4, `branchLabel call sites: ${callSites}`);
  for (const call of callSites) {
    assert.ok(/isLastStoneOfMatch|,\s*last\)/.test(call),
      `ungated branchLabel call: ${call}`);
  }
  // Non-last-stone branches show the end-score outcome instead.
  assert.ok(main.includes('BLANK END'), 'blank-end outcome label');
  assert.ok(main.includes('branch.end?.team'), 'end winner outcome label');
});

test('help text sits clear of buttons and labels', () => {
  const hint = index.match(/#hud-hint \{([^}]*)\}/)[1];
  assert.ok(hint.includes('bottom: 122px'),
    'hint floats above the inventory strip and control bar');
  assert.ok(index.includes('.hud { position: absolute; pointer-events: none;'),
    'HUD never intercepts clicks meant for buttons');
  assert.ok(!main.includes('Camera switch button'),
    'no button hiding under the help text corner');
});

test('perf: instanced crowd, capped pixels, static shadows', () => {
  assert.ok(scene.includes('InstancedMesh'), 'crowd is instanced');
  assert.ok(scene.includes('Math.min(window.devicePixelRatio || 1, 1.5)'),
    'pixel ratio capped for the 60 fps target');
  assert.ok(scene.includes('renderer.shadowMap.autoUpdate = false'),
    'shadow map is not re-rendered every frame');
  assert.ok(scene.includes('key.shadow.mapSize.set(1024, 1024)'),
    '1024 shadow map');
  assert.ok(main.includes('setQuality'), 'dynamic resolution in live loop');
});
