// Light-and-impact trial guards: comet lens count, impact burst
// diameter/seed determinism, and the navy/neon wording contract.
// Run: node --test game/src/light-impact.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { impactBurstSpec, COMET_LENS_CIRCLES, SCALE } from './scene3d.js';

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

test('comet lens circles stay within the brief (3 or 4 at most)', () => {
  assert.ok(COMET_LENS_CIRCLES >= 3 && COMET_LENS_CIRCLES <= 4);
});

test('navy channel + NEON GROOVE wording, no GOLD GROOVE left', () => {
  const scene = readFileSync(new URL('./scene3d.js', import.meta.url), 'utf8');
  const main = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(scene.includes('0x071633'), 'dark navy channel colour');
  assert.ok(scene.includes('toneMapped: false'), 'light materials unmapped');
  assert.ok(main.includes('SWEEP A NEON GROOVE.'), 'headline wording');
  assert.ok(index.includes('Neon Grooves'), 'title wording');
  for (const src of [scene, main, index])
    assert.ok(!/gold groove/i.test(src), 'no GOLD GROOVE wording');
});
