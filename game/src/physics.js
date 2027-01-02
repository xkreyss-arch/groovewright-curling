// Stone physics: ice friction, handle curl, stone-on-stone take-outs,
// and the GROOVEWRIGHT rule — a neon groove carved by sweeping bends
// every later stone that crosses it toward the groove's own direction.
import { SHEET, STONE_R, FRICTION, SWEEP_FRICTION, CURL, GROOVE_STEER, GROOVE_RADIUS, GROOVE_CENTER, HOG_X, BACK_X, clamp } from './config.js';

export function newStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 1, moving: false, dead: false, swept: false, angle: 0 };
}
export const speed = s => Math.hypot(s.vx, s.vy);

// Carve one groove segment under the brush. Segments remember the
// direction the swept stone was travelling: that is the bend they teach.
export function carveGroove(grooves, stone, throwId = 0) {
  const sp = speed(stone);
  if (sp < 30) return;
  const last = grooves[grooves.length - 1];
  if (last && Math.hypot(last.x - stone.x, last.y - stone.y) < 15) return;
  grooves.push({ x: stone.x, y: stone.y, dx: stone.vx / sp, dy: stone.vy / sp, team: stone.team, src: throwId });
  if (grooves.length > 420) grooves.shift();
}

// A stone riding a groove is steered: its heading rotates toward the
// groove direction and the polished track keeps its speed up.
// Any stone can ride any groove — including one its own team carved on
// an earlier throw, which is the price: your groove bends your stones
// too. Only the fresh track under the carving stone itself is skipped
// (src === skipSrc), or the cutter would steer itself in a runaway loop.
export function grooveSteer(grooves, stone, dt, skipSrc = -1) {
  if (speed(stone) < 24) return 0;
  let best = null, bestD = GROOVE_RADIUS;
  for (const g of grooves) {
    if (g.src === skipSrc) continue;
    const d = Math.hypot(g.x - stone.x, g.y - stone.y);
    if (d < bestD) { bestD = d; best = g; }
  }
  if (!best) return 0;
  const sp = speed(stone);
  // The groove is a channel, not a magnet at a distance: inside its
  // drawn width it both turns the stone along the groove direction
  // AND pulls it back onto the centreline, so a stone that enters
  // visibly rides the neon rail instead of floating beside it.
  const ox = best.x - stone.x, oy = best.y - stone.y;
  const along = ox * best.dx + oy * best.dy;
  const latX = ox - best.dx * along, latY = oy - best.dy * along;
  const depth = 1 - bestD / GROOVE_RADIUS;
  const pull = GROOVE_STEER * dt * (0.35 + 0.65 * depth);
  const wantVx = best.dx * sp + latX * GROOVE_CENTER;
  const wantVy = best.dy * sp + latY * GROOVE_CENTER;
  stone.vx += (wantVx - stone.vx) * pull;
  stone.vy += (wantVy - stone.vy) * pull;
  stone.vx += best.dx * 6 * dt;           // polished ice: a little extra run
  stone.vy += best.dy * 6 * dt;
  return depth;                           // 0..1, how deep in the groove
}

export function stepStone(stone, dt, sweeping) {
  const sp = speed(stone);
  if (sp <= 0) { stone.moving = false; return; }
  // Curl: the turn on the handle bends the stone sideways. Lateral
  // acceleration scales with speed, so the heading turns at a steady
  // rate all the way down the sheet — a long banana arc, no end hook.
  const bend = CURL * stone.spin * clamp(sp / 260, 0.3, 1.15);
  stone.vx += (-stone.vy / sp) * bend * dt;
  stone.vy += (stone.vx / sp) * bend * dt;
  const drag = FRICTION * (sweeping ? SWEEP_FRICTION : 1) * dt;
  const ns = Math.max(0, sp - drag);
  if (ns < 4) { stone.vx = 0; stone.vy = 0; stone.moving = false; return; }
  stone.vx *= ns / sp; stone.vy *= ns / sp;
  stone.x += stone.vx * dt; stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 0.9;
  stone.moving = true;
}

// Equal-mass elastic collisions: a take-out sends the struck stone away
// along the line of centres and leaves the shooter nearly stopped.
export function collideStones(stones) {
  let hits = 0;
  for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
    const a = stones[i], b = stones[j];
    if (a.dead || b.dead) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = STONE_R * 2;
    if (d === 0 || d >= min) continue;
    const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
    a.x -= nx * overlap; a.y -= ny * overlap;
    b.x += nx * overlap; b.y += ny * overlap;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) continue;
    const rest = 0.92;
    a.vx -= rel * rest * nx; a.vy -= rel * rest * ny;
    b.vx += rel * rest * nx; b.vy += rel * rest * ny;
    a.moving = speed(a) > 4; b.moving = speed(b) > 4;
    hits++;
  }
  return hits;
}

// Stones that leave the sheet, pass the back line, or stop short of the
// hog line without touching another stone are removed from play.
export function cullStones(stones, thrown) {
  for (const s of stones) {
    if (s.dead || s.moving) continue;
    const out = s.y < SHEET.y + STONE_R || s.y > SHEET.y + SHEET.h - STONE_R || s.x > BACK_X;
    const hogged = s === thrown && s.x < HOG_X && !s.touched;
    if (out || hogged) s.dead = true;
  }
}
export const anyMoving = stones => stones.some(s => !s.dead && speed(s) > 4);
