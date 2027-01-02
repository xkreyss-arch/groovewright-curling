// Remove-channel guards: comet sparkles, impact burst diameter/
// seed determinism, NO dark channel / pale ring / additive, and
// the NEON GROOVE wording contract.
// Run: node --test game/src/light-impact.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { impactBurstSpec, COMET_SPARKLES, SCALE } from './scene3d.js';

const STONE_W = 48 * SCALE; // one stone width, metres

test('impact burst diameter is 2-2.5 stone widths for any seed', () => {
  for (const seed of [1, 42, 20270102, 987654, 555555]) {
    const spec = impactBurstSpec(seed);
    const ratio = spec.diameter / STONE_W;
    assert.ok(ratio >= 2 && ratio <= 2.5,
      `seed ${seed}: diameter ${ratio.toFixed(2)} stone widths`);
    assert.equal(spec.rays.length, 14, 'star burst ray count');
    assert.ok(spec.rays.some((r) => r.gold), 'gold rays present');
    assert.ok(spec.rays.some((r) => !r.gold), 'violet rays present');
    const lens = spec.rays.map((r) => r.len);
    assert.ok(Math.max(...lens) > Math.min(...lens) * 1.4,
      'rays have different lengths');
    assert.equal(spec.shards.length, 34, 'ice shards present');
  }
});

test('impact burst is seeded and deterministic', () => {
  assert.deepEqual(impactBurstSpec(20270102), impactBurstSpec(20270102));
  assert.notDeepEqual(impactBurstSpec(1).rays, impactBurstSpec(2).rays);
});

test('comet sparkles: a few small ones along the tail', () => {
  assert.ok(COMET_SPARKLES >= 3 && COMET_SPARKLES <= 6);
});

test('no dark channel, no pale ring, normal blending, NEON wording', () => {
  const scene = readFileSync(new URL('./scene3d.js', import.meta.url), 'utf8');
  const main = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!scene.includes('0x071633'), 'no navy channel colour');
  assert.ok(!scene.includes('channelRibbon'), 'no channel ribbon');
  assert.ok(!/shockwave/i.test(scene), 'no shockwave ring');
  assert.ok(!scene.includes('AdditiveBlending'), 'normal blending only');
  assert.ok(scene.includes('NormalBlending'), 'normal blending explicit');
  assert.ok(scene.includes('COMET_PROFILE'), 'soft-edge comet profile');
  assert.ok(scene.includes('toneMapped: false'), 'light materials unmapped');
  assert.ok(main.includes('SWEEP A NEON GROOVE.'), 'headline wording');
  assert.ok(index.includes('Neon Grooves'), 'title wording');
  for (const src of [scene, main, index])
    assert.ok(!/gold groove/i.test(src), 'no GOLD GROOVE wording');
});
