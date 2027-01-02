// Final-change impact flare tests — run:
// node --test game/src/final-impact.test.js
// Shot 03: big magenta/violet lens burst at the contact point;
// groove recoloured neon to match it (same shape/width).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IMPACT_FLARE, NEON_GROOVE, impactFlareSpec } from './scene3d.js';
import { grooveShot } from './sim.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, rel), 'utf8');

test('flare diameter is about 3 stone widths, 10-14 uneven spikes', () => {
  const spec = impactFlareSpec(20270102);
  assert.ok(spec.spikes.length >= 10 && spec.spikes.length <= 14,
    `${spec.spikes.length} spikes`);
  assert.ok(spec.diameterStoneWidths >= 2.7 &&
    spec.diameterStoneWidths <= 3.3,
    `diameter ${spec.diameterStoneWidths.toFixed(2)} stone widths`);
  const lens = spec.spikes.map((p) => p.len);
  assert.ok(Math.max(...lens) - Math.min(...lens) >= 18,
    'long and short rays differ');
});

test('8-12 sharp ice shards of different sizes fly outward', () => {
  const spec = impactFlareSpec(20270102);
  assert.ok(spec.shards.length >= 8 && spec.shards.length <= 12,
    `${spec.shards.length} shards`);
  const sizes = spec.shards.map((s) => s.size);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) >= 6,
    'shard sizes vary');
  assert.ok(spec.shards.every((s) => s.dist >= 48),
    'shards sit outside the core, flying outward');
});

test('flare spec is seeded and deterministic', () => {
  assert.deepEqual(impactFlareSpec(20270102), impactFlareSpec(20270102));
  assert.notDeepEqual(impactFlareSpec(1), impactFlareSpec(2));
});

test('flare colours: white-hot core, vivid magenta, deep violet edge', () => {
  assert.equal(IMPACT_FLARE.core, 0xffffff);
  assert.equal(IMPACT_FLARE.magenta, 0xff2bd6);
  assert.equal(IMPACT_FLARE.ray, 0x5e0d9e);
  assert.equal(IMPACT_FLARE.edge, 0x3b0764);
  const scene = read('scene3d.js');
  assert.ok(!/AdditiveBlending/.test(scene),
    'normal alpha blending only, no additive washout');
  assert.ok(/toneMapped: false/.test(scene), 'colours read on white ice');
});

test('contact point sits between the red and blue stones', () => {
  const snap = grooveShot();
  const blue = snap.stones[0];
  const red = snap.stones[snap.stones.length - 1];
  const esc = snap.struck.trail;
  const dx = esc[esc.length - 1].x - esc[0].x;
  const dy = esc[esc.length - 1].y - esc[0].y;
  const len = Math.hypot(dx, dy) || 1;
  const contact = { x: snap.impact.x - (dx / len) * 24,
    y: snap.impact.y - (dy / len) * 24 };
  const dRed = Math.hypot(contact.x - red.x, contact.y - red.y);
  const dBlue = Math.hypot(contact.x - blue.x, contact.y - blue.y);
  const dStones = Math.hypot(red.x - blue.x, red.y - blue.y);
  assert.ok(dRed < dStones && dBlue < dStones,
    `contact between stones (red ${dRed.toFixed(0)} blue ` +
    `${dBlue.toFixed(0)} apart ${dStones.toFixed(0)})`);
});

test('neon groove wording, gold groove gone, gold UI stays', () => {
  const all = read('main.js') + read('scene3d.js') +
    read('../index.html') + read('../../README.md');
  assert.ok(/SWEEP A NEON GROOVE/.test(all), 'NEON GROOVE headline');
  assert.ok(/Carve Neon Grooves/.test(all), 'neon title');
  assert.ok(!/GOLD GROOVE|Gold Grooves|gold groove/.test(all),
    'no gold groove wording left');
  const html = read('../index.html');
  assert.ok(/#ffd34d/.test(html), 'yellow HUD / gold UI borders stay');
});

test('neon groove colours match flare, normal blending', () => {
  assert.equal(NEON_GROOVE.core, 0xffffff);
  assert.equal(NEON_GROOVE.magenta, IMPACT_FLARE.magenta);
  assert.equal(NEON_GROOVE.edge, IMPACT_FLARE.edge);
  assert.equal(NEON_GROOVE.violet, IMPACT_FLARE.ray);
  const scene = read('scene3d.js');
  assert.ok(!/AdditiveBlending/.test(scene), 'no additive washout');
  assert.ok(scene.includes("ctx.strokeStyle = '#ff2bd6'"),
    'minimap groove magenta');
  assert.ok(scene.includes("ctx.strokeStyle = '#3b0764'"),
    'minimap groove violet edge');
});

test('shot 03 keeps scoreboard, minimap and inventory strip', () => {
  const main = read('main.js');
  const html = read('../index.html');
  assert.ok(/kind === 'cover' \|\| kind === 'groove'/.test(main),
    'inventory strip on shot 03');
  assert.ok(/minimap: true,\s*\n\s*impactBurst/.test(main),
    'minimap on shot 03');
  assert.ok(!/data-shot="groove"\] #hud-score/.test(html),
    'scoreboard not hidden on shot 03');
});
