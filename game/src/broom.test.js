// GROOVEWRIGHT broom grip test — run: node --test game/src/broom.test.js
// Proves the broom is held, not floating: in every pose and shot the
// broom is parented to the right wrist bone, both glove centres sit
// within 3cm of the shaft segment, and while sweeping (or resting)
// the brush pad is on the ice. Numbers are printed for the report.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSweeper, buildBroom, measureGrip } from './sweeper3d.js';

const rows = [];
function check(label, player, broom, { padOnIce = false } = {}) {
  const r = measureGrip(player, broom);
  rows.push(
    `${label}: left ${(r.leftDist * 100).toFixed(2)}cm (f=${r.leftFrac.toFixed(2)}) `
    + `right ${(r.rightDist * 100).toFixed(2)}cm (f=${r.rightFrac.toFixed(2)}) `
    + `padY ${r.padY.toFixed(3)}m parentHandBone=${r.parentIsHandBone}`);
  assert.equal(r.parentIsHandBone, true, `${label}: broom parented to wrist bone`);
  assert.ok(r.leftDist < 0.03, `${label}: left hand ${(r.leftDist * 100).toFixed(2)}cm from shaft`);
  assert.ok(r.rightDist < 0.03, `${label}: right hand ${(r.rightDist * 100).toFixed(2)}cm from shaft`);
  assert.ok(r.leftFrac > 0.05 && r.leftFrac < 0.98, `${label}: left grip on shaft length`);
  assert.ok(r.rightFrac > 0.05 && r.rightFrac < 0.98, `${label}: right grip on shaft length`);
  if (padOnIce) {
    assert.ok(Math.abs(r.padY - 0.045) < 0.025,
      `${label}: pad end ${r.padY.toFixed(3)}m, brush head on the ice`);
  }
  return r;
}

test('sweeping: both hands grip, pad on ice, whole 2s loop', () => {
  for (const team of ['red', 'blue']) {
    for (const ry of [-0.16, 0.16]) {
      for (let t = 0; t < 2; t += 0.25) {
        const p = buildSweeper(team);
        const broom = buildBroom(team);
        p.mesh.position.set(ry < 0 ? -0.72 : 0.72, 0, -2.2);
        p.mesh.rotation.y = ry;
        p.pose(t, broom, ry < 0 ? 0 : 1, 1);
        check(`sweep ${team} ry=${ry} t=${t}`, p, broom, { padOnIce: true });
      }
    }
  }
});

test('standing poses: watch, lean, skip all grip with pad planted', () => {
  for (const kind of ['watch', 'lean', 'skip']) {
    for (const ry of [0, Math.PI - 0.25, -Math.PI / 2, 0.7]) {
      const p = buildSweeper('red');
      const broom = buildBroom('red');
      p.mesh.position.set(1.8, 0, 1.0);
      p.mesh.rotation.y = ry;
      p.stand(2.0, kind, broom);
      check(`${kind} ry=${ry.toFixed(2)}`, p, broom, { padOnIce: true });
    }
  }
});

test('celebration: both hands grip the hoisted broom', () => {
  for (const ry of [Math.PI + 0.3, Math.PI - 0.3, Math.PI - 0.15]) {
    for (const t of [0, 0.4, 2.0]) {
      const p = buildSweeper('red');
      const broom = buildBroom('red');
      p.mesh.position.set(-1.95, 0, 0.45);
      p.mesh.rotation.y = ry;
      p.stand(t, 'celebrate', broom);
      const r = check(`celebrate ry=${ry.toFixed(2)} t=${t}`, p, broom);
      assert.ok(r.padY > 1.9, `celebrate: pad hoisted at ${r.padY.toFixed(2)}m`);
    }
  }
});

test('delivery: left hand on shaft, pad on ice, right hand on handle', () => {
  // One-hand broom: the pad rests on the ice beside the stone and
  // the shaft runs through the left glove only — the right glove
  // wraps the stone handle and must stay clear of the shaft.
  for (const k of [0, 0.5, 0.84]) {
    const p = buildSweeper('red');
    const broom = buildBroom('red');
    p.mesh.position.set(0, 0, -9.24);
    p.deliver(k, broom);
    const r = measureGrip(p, broom);
    rows.push(
      `deliver k=${k}: left ${(r.leftDist * 100).toFixed(2)}cm `
      + `right-to-shaft ${(r.rightDist * 100).toFixed(1)}cm padY ${r.padY.toFixed(3)}m`);
    assert.ok(r.leftDist < 0.03,
      `deliver k=${k}: left hand ${(r.leftDist * 100).toFixed(2)}cm from shaft`);
    assert.ok(Math.abs(r.padY - 0.045) < 0.025,
      `deliver k=${k}: pad end ${r.padY.toFixed(3)}m, brush head on the ice`);
    assert.ok(r.rightDist > 0.10,
      `deliver k=${k}: stone hand clear of shaft (${(r.rightDist * 100).toFixed(1)}cm)`);
    // Right glove centre on the handle bar (player-local metres:
    // stone centre z=0.58 ahead of the mesh origin, bar at y=0.41).
    const hand = p.mesh.worldToLocal(p.gripPoint('R'));
    const handleDist = Math.hypot(hand.x + 0.03, hand.y - 0.41, hand.z - 0.58);
    assert.ok(handleDist < 0.04,
      `deliver k=${k}: right hand ${(handleDist * 100).toFixed(2)}cm from handle`);
  }
});

test('report', () => {
  console.log(rows.join('\n'));
});
