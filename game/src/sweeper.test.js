// GROOVEWRIGHT sweeper mesh test — run: node --test game/src/sweeper.test.js
// The lofted player mesh must be right-side out: signed volume
// (sum of tetrahedra v0 . (v1 x v2) / 6 over all triangles) positive.
// A negative volume means inverted winding — hollow shoulders, discs
// at the waist and inside-out shading in every screenshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSweeper } from './sweeper3d.js';

function signedVolume(geometry) {
  const pos = geometry.attributes.position.array;
  const idx = geometry.index.array;
  let volume = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
    const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
    const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
    volume += (ax * (by * cz - bz * cy)
      - ay * (bx * cz - bz * cx)
      + az * (bx * cy - by * cx)) / 6;
  }
  return volume;
}

test('player mesh signed volume is positive (right-side out)', () => {
  for (const team of ['red', 'blue']) {
    const volume = signedVolume(buildSweeper(team, 0).mesh.geometry);
    assert.ok(volume > 0.05,
      `${team} signed volume ${volume.toFixed(4)} must be positive`);
  }
});
