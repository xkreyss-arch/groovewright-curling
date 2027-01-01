// Proves the inventory claim: all 24 last-stone puzzles are playable
// setups (blue lies shot, red throws last) and every embedded
// solution throw, replayed through the real physics, achieves the
// printed goal. If any puzzle fails, "24 PUZZLES" must leave the
// cover and title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES, playPuzzleThrow, puzzleSolved } from './puzzles.js';
import { HOUSE, dist } from './config.js';
import { scoreEnd } from './rules.js';

test('24 puzzles: 8 takeout, 8 draw, 8 groove ride, blue lies shot', () => {
  assert.equal(PUZZLES.length, 24);
  for (const kind of ['takeout', 'draw', 'groove'])
    assert.equal(PUZZLES.filter((p) => p.kind === kind).length, 8, kind);
  for (const p of PUZZLES) {
    const stones = p.stones.map((s) => ({ ...s, dead: false }));
    const r = scoreEnd(stones);
    assert.equal(r.team, 'blue', `${p.name}: blue lies shot before the throw`);
    assert.ok(p.solution, `${p.name}: has a proven solution`);
    if (p.kind === 'groove') assert.ok(p.grooves.length >= 40, `${p.name}: groove carved`);
  }
});

test('all 24 solution throws solve their puzzle in real physics', () => {
  let solved = 0;
  for (const p of PUZZLES) {
    const stones = playPuzzleThrow(p, p.solution);
    const ok = puzzleSolved(p, stones);
    const r = scoreEnd(stones);
    console.log(`puzzle ${p.id} ${p.kind}: solved=${ok} score=${r.team}+${r.points} ` +
      `blueShotDist=${Math.round(dist(stones[0], HOUSE))}`);
    assert.ok(ok, `${p.name} solution must achieve: ${p.goal}`);
    solved += 1;
  }
  assert.equal(solved, 24);
});
