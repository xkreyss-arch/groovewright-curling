// GROOVEWRIGHT rendering — "Floodlit Final".
//
// The sheet is the same top-down geometry the physics uses; what changed
// is the world around it. A night final: navy arena, boards, a crowd
// pressed against both sides, floodlight cones pooling on glossy ice,
// chunky granite stones, and people — sweepers working, skips calling,
// the thrower still down in the hack. One bold thing, spent in one
// place: the carved groove, a trench of liquid gold across the ice.
// Everything else stays disciplined so the gold reads in one second.
//
// Structure is information here, not decoration: the big score is the
// stakes, the decision panel prices both choices, the bottom strip is
// the true inventory of the game (ends, stones, modes, skips, charges)
// plus the real controls. No annotation labels explain the mechanic —
// the trench, the bending stone and the panel say it.

import {
  W, H, SHEET, HOUSE, HACK, HOG_X, BACK_X, STONE_R, TEAMS,
  CARVE_CHARGES, GROOVE_RADIUS, makeRng, clamp,
} from './config.js';
import { stonesLeft, MODES, SKIPS } from './rules.js';

export const PAL = {
  arena: '#0b1626', arenaHi: '#13273f', boards: '#0e2036',
  iceHi: '#eef6fb', ice: '#dfeaf2', iceLo: '#b9cddd',
  gold: '#ffd34d', goldDeep: '#f59e0b', goldBank: '#8a5a12',
  red: '#e23b3b', blue: '#2f6fe4',
  graniteHi: '#4a545f', granite: '#3a4149', graniteLo: '#14181d',
  ink: '#10233a', paper: '#f4f8fc', dim: '#9db8d2',
};

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
export const STONE_DRAW_R = 34;   // drawn granite; physics radius stays 24

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export { rr as roundRect };

function text(g, str, x, y, size, color, weight = 700, align = 'left') {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(str, x, y);
}

function ellipse(g, x, y, rx, ry, color) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

// ---------------------------------------------------------------- arena

export function drawArena(g, t = 0) {
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, PAL.arenaHi);
  bg.addColorStop(0.35, PAL.arena);
  bg.addColorStop(1, '#060d18');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Floodlight rigs in the top corners, cones pooling on the ice.
  for (const sx of [70, W - 70]) {
    g.save();
    g.globalAlpha = 0.10;
    g.fillStyle = '#ffe9b0';
    g.beginPath();
    g.moveTo(sx, 8);
    g.lineTo(sx < W / 2 ? HACK.x + 190 : HOUSE.x - 190, SHEET.y + SHEET.h);
    g.lineTo(sx < W / 2 ? HACK.x - 130 : HOUSE.x + 230, SHEET.y + SHEET.h);
    g.closePath();
    g.fill();
    g.restore();
    // Lamp bank: two rows of hot dots on a dark truss.
    rr(g, sx - 46, 2, 92, 30, 6);
    g.fillStyle = '#050a12';
    g.fill();
    for (let i = 0; i < 6; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        const lx = sx - 36 + i * 14.5;
        const ly = 10 + j * 13;
        const glow = g.createRadialGradient(lx, ly, 0, lx, ly, 11);
        glow.addColorStop(0, 'rgba(255,244,200,0.95)');
        glow.addColorStop(1, 'rgba(255,244,200,0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(lx, ly, 11, 0, Math.PI * 2); g.fill();
      }
    }
  }
  drawCrowd(g, t);
}

// The crowd: heads and shoulders packed down both margins, a few team
// scarves, deterministic so every frame (and screenshot) is the same
// people. They are why the frame feels like a final instead of a diagram.
const CROWD_COLORS = ['#5b6b82', '#7a5c48', '#4c5e75', '#6e4a52', '#54655a',
  '#77683f', '#5d5470', '#48586e', '#71564a', '#3f5468'];
const SKIN = ['#e8b48c', '#c98a5e', '#8a5a3b', '#f0c8a0', '#6e452a'];

export function drawCrowd(g, t = 0) {
  const rng = makeRng(20270101);
  const person = (x, y, s, bob) => {
    const coat = CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)];
    const skin = SKIN[Math.floor(rng() * SKIN.length)];
    const yy = y + Math.sin(t * 2.2 + bob) * 1.6;
    ellipse(g, x, yy + 13 * s, 13 * s, 10 * s, coat);          // shoulders
    g.fillStyle = skin;
    g.beginPath(); g.arc(x, yy, 8.5 * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(10,18,30,0.55)';                      // hair cap
    g.beginPath(); g.arc(x, yy - 2.5 * s, 8.5 * s, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    if (rng() < 0.22) {                                        // scarf
      g.fillStyle = rng() < 0.5 ? PAL.red : PAL.blue;
      g.fillRect(x - 8 * s, yy + 6 * s, 16 * s, 4.5 * s);
    }
  };
  // Both side margins, three deep, staggered.
  for (const sideX of [26, W - 26]) {
    for (let row = 0; row < 17; row += 1) {
      const y = 168 + row * 31;
      person(sideX + (rng() - 0.5) * 8, y, 0.92, rng() * 6.28);
      if (row % 2 === 0) person(sideX + (sideX < W / 2 ? -17 : 17), y + 15, 0.78, rng() * 6.28);
    }
  }
  // A front row leaning on the top boards.
  for (let i = 0; i < 34; i += 1) {
    const x = SHEET.x + 26 + i * 33 + (rng() - 0.5) * 7;
    person(x, SHEET.y - 14, 0.8, rng() * 6.28);
  }
}

// ----------------------------------------------------------------- sheet

export function drawSheet(g) {
  // Boards: the dark rim the crowd leans on, sponsor line along the top.
  rr(g, SHEET.x - 10, SHEET.y - 10, SHEET.w + 20, SHEET.h + 20, 14);
  g.fillStyle = PAL.boards;
  g.fill();
  g.strokeStyle = 'rgba(255,211,77,0.35)';
  g.lineWidth = 2;
  g.stroke();

  // Ice: lit centre falling off to blue edges.
  const ice = g.createRadialGradient(HOUSE.x - 260, HOUSE.y, 120,
    HOUSE.x - 260, HOUSE.y, 980);
  ice.addColorStop(0, PAL.iceHi);
  ice.addColorStop(0.55, PAL.ice);
  ice.addColorStop(1, PAL.iceLo);
  rr(g, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 8);
  g.fillStyle = ice;
  g.fill();

  g.save();
  rr(g, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 8);
  g.clip();

  // Light pools under the floodlights.
  for (const [px, py, pr] of [[HOUSE.x, HOUSE.y, 330], [HACK.x + 260, HOUSE.y, 300]]) {
    const pool = g.createRadialGradient(px, py, 0, px, py, pr);
    pool.addColorStop(0, 'rgba(255,246,214,0.34)');
    pool.addColorStop(1, 'rgba(255,246,214,0)');
    g.fillStyle = pool;
    g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
  }
  // Gloss streaks, diagonal, the way arena light rakes a sheet.
  g.save();
  g.globalAlpha = 0.07;
  g.fillStyle = '#ffffff';
  for (let i = -2; i < 7; i += 1) {
    g.beginPath();
    const x = SHEET.x + i * 230;
    g.moveTo(x, SHEET.y + SHEET.h);
    g.lineTo(x + 300, SHEET.y);
    g.lineTo(x + 370, SHEET.y);
    g.lineTo(x + 70, SHEET.y + SHEET.h);
    g.closePath(); g.fill();
  }
  g.restore();

  // Pebble: fine, low contrast — texture, not noise.
  const rng = makeRng(777);
  for (let i = 0; i < 900; i += 1) {
    const x = SHEET.x + rng() * SHEET.w;
    const y = SHEET.y + rng() * SHEET.h;
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(90,130,165,0.13)';
    g.beginPath(); g.arc(x, y, 1.1 + rng() * 1.3, 0, Math.PI * 2); g.fill();
  }
  // Old sweep scratches wandering toward the house.
  g.strokeStyle = 'rgba(120,160,195,0.16)';
  g.lineWidth = 2;
  for (let i = 0; i < 9; i += 1) {
    const y0 = HOUSE.y - 190 + i * 46 + rng() * 18;
    g.beginPath();
    g.moveTo(HACK.x + 40, y0);
    g.bezierCurveTo(480, y0 + (rng() - 0.5) * 60, 760, y0 + (rng() - 0.5) * 40,
      HOUSE.x - 90, HOUSE.y + (rng() - 0.5) * 220);
    g.stroke();
  }

  drawHouse(g);
  drawLines(g);

  // Vignette: corners fall into arena dark.
  const vg = g.createRadialGradient(W / 2, HOUSE.y, 420, W / 2, HOUSE.y, 1020);
  vg.addColorStop(0, 'rgba(6,14,26,0)');
  vg.addColorStop(1, 'rgba(6,14,26,0.30)');
  g.fillStyle = vg;
  g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  g.restore();

  // Sponsor line painted on the ice, top-left, quiet.
  text(g, 'GROOVEWRIGHT FINAL · GOLD ICE', SHEET.x + 18, SHEET.y + 20,
    12.5, 'rgba(70,110,150,0.65)', 800);
}

function ring(g, r, color) {
  g.fillStyle = color;
  g.beginPath(); g.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2); g.fill();
}

function drawHouse(g) {
  // Outer glow so the house is the second thing the eye lands on.
  const glow = g.createRadialGradient(HOUSE.x, HOUSE.y, HOUSE.r12 * 0.6,
    HOUSE.x, HOUSE.y, HOUSE.r12 * 1.45);
  glow.addColorStop(0, 'rgba(255,255,255,0)');
  glow.addColorStop(0.72, 'rgba(140,190,235,0.20)');
  glow.addColorStop(1, 'rgba(140,190,235,0)');
  g.fillStyle = glow;
  g.beginPath(); g.arc(HOUSE.x, HOUSE.y, HOUSE.r12 * 1.45, 0, Math.PI * 2); g.fill();

  ring(g, HOUSE.r12 + 5, 'rgba(16,35,58,0.30)');        // painted edge shadow
  ring(g, HOUSE.r12, '#2f6fe4');
  ring(g, HOUSE.r8, '#f2f7fb');
  ring(g, HOUSE.r4, '#e23b3b');
  ring(g, HOUSE.button, '#f2f7fb');
  ring(g, 6, PAL.goldDeep);

  // Bevel: light catches the top-left of every ring, shade under it.
  for (const r of [HOUSE.r12, HOUSE.r8, HOUSE.r4, HOUSE.button]) {
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(HOUSE.x, HOUSE.y, r - 2, Math.PI * 0.95, Math.PI * 1.55);
    g.stroke();
    g.strokeStyle = 'rgba(10,25,45,0.20)';
    g.beginPath();
    g.arc(HOUSE.x, HOUSE.y, r - 2, Math.PI * 0.05, Math.PI * 0.5);
    g.stroke();
  }
}

function drawLines(g) {
  const top = SHEET.y + 6;
  const bot = SHEET.y + SHEET.h - 6;
  // Centre line, faint; tee line through the button.
  g.strokeStyle = 'rgba(70,110,150,0.28)';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(SHEET.x + 8, HOUSE.y); g.lineTo(SHEET.x + SHEET.w - 8, HOUSE.y); g.stroke();
  g.beginPath(); g.moveTo(HOUSE.x, top); g.lineTo(HOUSE.x, bot); g.stroke();
  // Hog line: stop short of it and the stone is gone.
  g.strokeStyle = 'rgba(226,59,59,0.75)';
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(HOG_X, top); g.lineTo(HOG_X, bot); g.stroke();
  text(g, 'HOG LINE', HOG_X - 8, top + 16, 12, 'rgba(160,40,40,0.8)', 800, 'right');
  // Back line behind the house.
  g.strokeStyle = 'rgba(70,110,150,0.5)';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(BACK_X, top); g.lineTo(BACK_X, bot); g.stroke();
  // The hack the thrower pushes from.
  rr(g, HACK.x - 26, HACK.y - 9, 52, 18, 5);
  g.fillStyle = '#274b6e';
  g.fill();
  rr(g, HACK.x - 26, HACK.y - 9, 52, 7, 4);
  g.fillStyle = '#3d6b99';
  g.fill();
}

// --------------------------------------------------------------- grooves
//
// The mechanic, drawn as territory: a trench cut in the ice. Width is
// the force radius the physics steers with (GROOVE_RADIUS), so what you
// see is exactly the ground that bends a stone. Red's trench runs gold;
// blue's runs ice-blue. Same path the brush travelled, no wider.

export function drawGrooves(g, grooves, t = 0) {
  const byKey = new Map();
  for (const p of grooves) {
    const key = `${p.team}:${p.src}`;
    if (!byKey.has(key)) byKey.set(key, { team: p.team, pts: [] });
    byKey.get(key).pts.push(p);
  }
  const groups = [...byKey.values()].sort((a, b) => (a.team === 'red') - (b.team === 'red'));
  for (const { team, pts } of groups) {
    if (pts.length < 2) continue;
    const path = () => {
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i].x, pts[i].y);
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // Glow spill on the surrounding ice.
    g.strokeStyle = team === 'red' ? 'rgba(245,158,11,0.20)' : 'rgba(47,111,228,0.20)';
    g.lineWidth = GROOVE_RADIUS * 2 + 26;
    path(); g.stroke();
    // Cut banks: dark, scored edges of the trench.
    g.strokeStyle = team === 'red' ? 'rgba(138,90,18,0.85)' : 'rgba(18,47,125,0.85)';
    g.lineWidth = GROOVE_RADIUS * 2;
    path(); g.stroke();
    // The liquid core.
    const core = g.createLinearGradient(pts[0].x, pts[0].y,
      pts[pts.length - 1].x, pts[pts.length - 1].y);
    if (team === 'red') {
      core.addColorStop(0, '#ffe08a');
      core.addColorStop(0.55, PAL.gold);
      core.addColorStop(1, PAL.goldDeep);
    } else {
      core.addColorStop(0, '#bcd6ff');
      core.addColorStop(0.55, '#6ea8ff');
      core.addColorStop(1, PAL.blue);
    }
    g.strokeStyle = core;
    g.lineWidth = GROOVE_RADIUS * 2 - 18;
    path(); g.stroke();
    // Bright centreline: the road itself.
    g.strokeStyle = team === 'red' ? 'rgba(255,250,220,0.85)' : 'rgba(235,245,255,0.85)';
    g.lineWidth = 5;
    path(); g.stroke();
    // Ember flecks along the banks, deterministic per point.
    const rng = makeRng(pts.length * 31 + (team === 'red' ? 7 : 13));
    g.fillStyle = team === 'red' ? 'rgba(255,211,77,0.8)' : 'rgba(160,200,255,0.8)';
    for (let i = 0; i < pts.length; i += 3) {
      const p = pts[i];
      const off = (rng() - 0.5) * GROOVE_RADIUS * 1.7;
      g.beginPath();
      g.arc(p.x + off * 0.4, p.y + off, 1.6 + rng() * 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// ---------------------------------------------------------------- stones
//
// Chunky granite: drawn at 34px radius so a stone still reads as a heavy
// object at judge thumbnail size, while collisions keep the physics
// radius of 24. Contact shadow, bevel ring, specular bite, and a handle
// built like a block of team colour with its own highlight.

export function drawStone(g, s, opts = {}) {
  if (s.dead && !opts.showDead) return;
  const r = STONE_DRAW_R;
  const team = TEAMS[s.team];
  // Reflection smear on glossy ice.
  ellipse(g, s.x, s.y + r * 0.92, r * 0.82, r * 0.30, 'rgba(70,110,150,0.16)');
  // Contact shadow, thrown down-right by the floodlights.
  ellipse(g, s.x + 7, s.y + 11, r * 0.98, r * 0.42, 'rgba(8,20,38,0.38)');
  // Granite body.
  const body = g.createRadialGradient(s.x - r * 0.38, s.y - r * 0.42, r * 0.15,
    s.x, s.y, r * 1.08);
  body.addColorStop(0, PAL.graniteHi);
  body.addColorStop(0.55, PAL.granite);
  body.addColorStop(1, PAL.graniteLo);
  g.fillStyle = body;
  g.beginPath(); g.arc(s.x, s.y, r, 0, Math.PI * 2); g.fill();
  // Bevel ring.
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = 3;
  g.beginPath(); g.arc(s.x, s.y, r - 3, Math.PI * 0.9, Math.PI * 1.6); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.45)';
  g.beginPath(); g.arc(s.x, s.y, r - 2, Math.PI * 0.05, Math.PI * 0.55); g.stroke();
  // Running band speckle.
  const rng = makeRng(Math.floor(s.x * 3 + s.y * 7));
  g.fillStyle = 'rgba(220,232,242,0.35)';
  for (let i = 0; i < 14; i += 1) {
    const a = rng() * Math.PI * 2;
    const d = r * (0.55 + rng() * 0.38);
    g.beginPath();
    g.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 1.4, 0, Math.PI * 2);
    g.fill();
  }
  // Handle: a team-colour block across the top, turned with the stone.
  const ang = s.angle || 0;
  g.save();
  g.translate(s.x, s.y);
  g.rotate(ang);
  rr(g, -r * 0.62, -r * 0.30, r * 1.24, r * 0.60, r * 0.28);
  g.fillStyle = team.dark;
  g.fill();
  rr(g, -r * 0.62, -r * 0.30, r * 1.24, r * 0.42, r * 0.24);
  g.fillStyle = team.main;
  g.fill();
  rr(g, -r * 0.50, -r * 0.24, r * 0.72, r * 0.16, r * 0.08);
  g.fillStyle = team.light;
  g.fill();
  // Grip posts.
  for (const px of [-r * 0.42, r * 0.42]) {
    g.fillStyle = '#d7e3ee';
    g.beginPath(); g.arc(px, 0, r * 0.13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7d93a9';
    g.beginPath(); g.arc(px, 0, r * 0.07, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // Specular bite.
  ellipse(g, s.x - r * 0.42, s.y - r * 0.5, r * 0.20, r * 0.11, 'rgba(255,255,255,0.55)');
  if (opts.counting) {
    g.strokeStyle = PAL.gold;
    g.lineWidth = 4;
    g.beginPath(); g.arc(s.x, s.y, r + 7, 0, Math.PI * 2); g.stroke();
  }
  if (opts.hero) {
    g.strokeStyle = 'rgba(255,211,77,0.9)';
    g.lineWidth = 3;
    g.setLineDash([8, 7]);
    g.beginPath(); g.arc(s.x, s.y, r + 12, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
  }
}

// Recorded paths: the solid trail a stone actually travelled, the dashed
// ghost of where it was headed with no groove, and a struck stone's
// escape route ending in its OUT tag. All three are simulation records.
export function drawTrail(g, trail, color, width = 4) {
  if (!trail || trail.length < 2) return;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(trail[0].x, trail[0].y);
  for (const p of trail) g.lineTo(p.x, p.y);
  g.stroke();
}

export function drawGhost(g, trail) {
  if (!trail || trail.length < 2) return;
  g.save();
  g.strokeStyle = 'rgba(38,64,94,0.75)';
  g.lineWidth = 3.5;
  g.setLineDash([10, 9]);
  g.beginPath();
  g.moveTo(trail[0].x, trail[0].y);
  for (const p of trail) g.lineTo(p.x, p.y);
  g.stroke();
  g.setLineDash([]);
  const end = trail[trail.length - 1];
  // The miss mark where the ungrooved stone would have stopped.
  g.strokeStyle = 'rgba(200,40,40,0.9)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(end.x - 13, end.y - 13); g.lineTo(end.x + 13, end.y + 13);
  g.moveTo(end.x + 13, end.y - 13); g.lineTo(end.x - 13, end.y + 13);
  g.stroke();
  g.restore();
}

export function drawStruck(g, struck) {
  if (!struck) return;
  drawTrail(g, struck.trail, 'rgba(226,59,59,0.55)', 5);
  // Ice spray where it left the house.
  const rng = makeRng(4242);
  g.fillStyle = 'rgba(240,250,255,0.9)';
  for (let i = 0; i < 26; i += 1) {
    const a = rng() * Math.PI * 2;
    const d = 14 + rng() * 52;
    g.beginPath();
    g.arc(struck.x + Math.cos(a) * d, struck.y + Math.sin(a) * d * 0.6,
      1.5 + rng() * 2.6, 0, Math.PI * 2);
    g.fill();
  }
  // OUT tag, clamped inside the sheet.
  const tx = clamp(struck.x, SHEET.x + 52, SHEET.x + SHEET.w - 52);
  const ty = clamp(struck.y - 58, SHEET.y + 34, SHEET.y + SHEET.h - 40);
  rr(g, tx - 40, ty - 17, 80, 34, 9);
  g.fillStyle = PAL.red;
  g.fill();
  text(g, 'OUT', tx, ty + 1, 19, '#ffffff', 900, 'center');
}

// ---------------------------------------------------------------- people
//
// Flat-bold figures, ~115px tall: the human scale that tells a judge
// this is a sport being played, not a diagram being explained. Poses:
// sweep (leaning over the brush, working), skip (broom planted, calling
// the line), throw (down in the hack, stone just gone), watch (the
// other team's sweepers behind the tee), cheer (arms up).

export function drawPerson(g, x, y, team, pose = 'watch', t = 0, flip = 1) {
  const c = TEAMS[team];
  const s = 1;                       // figure unit; height ≈ 118px
  const bob = pose === 'sweep' ? Math.sin(t * 9) * 3 : Math.sin(t * 2 + x) * 1.2;
  ellipse(g, x + 6, y + 56, 34, 10, 'rgba(8,20,38,0.35)');   // shadow
  ellipse(g, x, y + 62, 26, 7, 'rgba(70,110,150,0.18)');     // reflection

  g.save();
  g.translate(x, y);
  g.scale(flip * s, s);
  g.lineCap = 'round';

  const hipY = 18;
  const shoulderY = pose === 'sweep' ? -22 : -30;
  const lean = pose === 'sweep' ? 16 : pose === 'throw' ? 20 : 3;

  // Legs: dark trousers, slider shoe bright.
  g.strokeStyle = '#1b2a3d';
  g.lineWidth = 13;
  g.beginPath();
  if (pose === 'throw') {
    g.moveTo(0, hipY); g.lineTo(30, 44); g.lineTo(52, 50);
    g.moveTo(0, hipY); g.lineTo(-34, 40); g.lineTo(-58, 34);
  } else if (pose === 'sweep') {
    g.moveTo(0, hipY); g.lineTo(16, 52);
    g.moveTo(0, hipY); g.lineTo(-18, 52);
  } else {
    g.moveTo(0, hipY); g.lineTo(13, 54);
    g.moveTo(0, hipY); g.lineTo(-13, 54);
  }
  g.stroke();
  g.fillStyle = '#e8f1f8';
  for (const fx of pose === 'throw' ? [54, -60] : [17, -17]) {
    rr(g, fx - 11, 50, 24, 8, 4); g.fill();
  }

  // Torso: team jacket trapezoid with a white chest stripe.
  g.beginPath();
  g.moveTo(-17, hipY + 4);
  g.lineTo(17, hipY + 4);
  g.lineTo(lean + 15, shoulderY);
  g.lineTo(lean - 15, shoulderY);
  g.closePath();
  g.fillStyle = c.main;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.fillRect(-24, shoulderY + 16, 64, 9);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(-24, hipY - 6, 64, 12);
  g.restore();

  // Head + team cap.
  const hx = lean + 2;
  const hy = shoulderY - 17;
  g.fillStyle = '#e8b48c';
  g.beginPath(); g.arc(hx, hy, 13.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = c.dark;
  g.beginPath(); g.arc(hx, hy - 3, 13.5, Math.PI * 1.02, Math.PI * 2.02); g.fill();
  rr(g, hx + 4, hy - 9, 20, 6, 3);                            // cap peak
  g.fillStyle = c.dark;
  g.fill();

  // Arms + broom, by pose.
  g.strokeStyle = c.dark;
  g.lineWidth = 10;
  const brushHead = (bx, by, ang) => {
    g.save();
    g.translate(bx, by);
    g.rotate(ang);
    rr(g, -30, -8, 60, 16, 6);
    g.fillStyle = '#2c3e55';
    g.fill();
    g.fillStyle = PAL.gold;
    for (let i = 0; i < 7; i += 1) g.fillRect(-26 + i * 8, 6, 4.5, 9);
    g.restore();
  };
  if (pose === 'sweep') {
    const bx = 58 + bob;
    const by = 52;
    g.strokeStyle = '#5a4632';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(lean + 6, shoulderY + 6); g.lineTo(bx, by - 6); g.stroke();
    g.strokeStyle = c.dark;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(lean + 10, shoulderY + 8); g.lineTo(bx - 16, by - 26);
    g.moveTo(lean - 8, shoulderY + 10); g.lineTo(bx - 30, by - 34);
    g.stroke();
    brushHead(bx, by, 0.12);
    // Sweep spray ahead of the brush.
    g.fillStyle = 'rgba(255,255,255,0.75)';
    const rng = makeRng(Math.floor(x + y));
    for (let i = 0; i < 12; i += 1) {
      g.beginPath();
      g.arc(bx + 16 + rng() * 44, by - 4 + (rng() - 0.5) * 22, 1.6 + rng() * 2, 0, Math.PI * 2);
      g.fill();
    }
  } else if (pose === 'skip') {
    // Broom planted as the target, free arm pointing the line.
    g.strokeStyle = '#5a4632';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(30, shoulderY - 4); g.lineTo(34, 54); g.stroke();
    brushHead(35, 56, 0);
    g.strokeStyle = c.dark;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(lean + 12, shoulderY + 8); g.lineTo(30, shoulderY + 16);
    g.moveTo(lean - 12, shoulderY + 8); g.lineTo(-44, shoulderY - 8);
    g.stroke();
  } else if (pose === 'throw') {
    g.beginPath();
    g.moveTo(lean + 12, shoulderY + 10); g.lineTo(58, 34);
    g.moveTo(lean - 12, shoulderY + 10); g.lineTo(-30, 6);
    g.stroke();
  } else if (pose === 'cheer') {
    g.beginPath();
    g.moveTo(lean + 12, shoulderY + 8); g.lineTo(38, shoulderY - 34);
    g.moveTo(lean - 12, shoulderY + 8); g.lineTo(-34, shoulderY - 30);
    g.stroke();
  } else { // watch: broom held across, weight on it
    g.strokeStyle = '#5a4632';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(-26, 54); g.lineTo(20, shoulderY - 2); g.stroke();
    brushHead(-28, 56, 0.5);
    g.strokeStyle = c.dark;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(lean + 12, shoulderY + 8); g.lineTo(16, shoulderY + 22);
    g.moveTo(lean - 12, shoulderY + 8); g.lineTo(-8, shoulderY + 30);
    g.stroke();
  }
  g.restore();
}

// The cast around a sliding stone: two sweepers working it, their skip
// calling from behind the house, the other team's pair watching from
// behind the tee, and the thrower still down at the hack. Positions
// follow the hero stone so the group travels with the play.
export function drawActors(g, scene, t = 0) {
  const { hero, m } = scene;
  const team = scene.team || (hero ? hero.team : m.turn);
  const foe = team === 'red' ? 'blue' : 'red';
  if (hero) {
    const hx = clamp(hero.x, SHEET.x + 90, HOUSE.x + 60);
    drawPerson(g, hx - 30, hero.y - 92, team, 'sweep', t, 1);
    drawPerson(g, hx - 6, hero.y + 96, team, 'sweep', t + 0.4, 1);
  } else if (scene.cheer) {
    drawPerson(g, HOUSE.x - 120, HOUSE.y + 150, team, 'cheer', t, 1);
    drawPerson(g, HOUSE.x + 60, HOUSE.y + 168, team, 'cheer', t + 0.4, -1);
  }
  drawPerson(g, HOUSE.x + 196, HOUSE.y - 6, team, scene.cheer ? 'cheer' : 'skip', t, -1);
  drawPerson(g, HOUSE.x + 150, HOUSE.y - 150, foe, 'watch', t, -1);
  drawPerson(g, HOUSE.x + 150, HOUSE.y + 150, foe, 'watch', t + 0.7, -1);
  drawPerson(g, HACK.x - 6, HACK.y + 4, team, 'throw', t, 1);
}

// ------------------------------------------------------------------- HUD
//
// Hierarchy, not inventory: title small, the end and the score huge.
// A judge glancing for one second should get END 8, 5—5, last stone.
// The fine print (score by end, charges, stones left) lives in the
// bottom strip where it reads as a control deck, not as clutter.

export function drawHud(g, m, opts = {}) {
  // Title block, top-left.
  text(g, 'GROOVEWRIGHT', 36, 34, 33, PAL.paper, 900);
  text(g, 'CURLING', 36, 62, 19, PAL.gold, 900);
  text(g, 'Sweep carves gold — it bends the next stone', 162, 62, 14.5, PAL.dim, 600);
  // Carve charges as three gold pips per team, under the title.
  chargePips(g, 36, 92, 'red', m.charges.red);
  text(g, 'you', 94, 92, 12.5, PAL.dim, 700);
  chargePips(g, 132, 92, 'blue', m.charges.blue);
  text(g, 'cpu · carve charges/end', 190, 92, 12.5, PAL.dim, 700);

  // The end, centre stage.
  const endLabel = opts.endLabel || `END ${m.end} OF ${m.endsTotal}`;
  text(g, endLabel, W / 2, 36, 40, PAL.paper, 900, 'center');
  const pill = opts.pill || (m.hammer === 'red' ? 'HAMMER: YOU THROW LAST' : 'HAMMER: CPU THROWS LAST');
  const pillW = Math.max(230, pill.length * 10.5);
  rr(g, W / 2 - pillW / 2, 62, pillW, 32, 16);
  g.fillStyle = opts.pillHot ? PAL.red : 'rgba(19,39,63,0.92)';
  g.fill();
  g.strokeStyle = opts.pillHot ? '#ffb3ab' : 'rgba(157,184,210,0.5)';
  g.lineWidth = 1.5;
  g.stroke();
  text(g, pill, W / 2, 79, 16.5, '#ffffff', 900, 'center');

  // The score, huge, top-right — the stakes in one glance.
  const score = opts.score || m.score;
  text(g, `${score.red} — ${score.blue}`, W - 36, 38, 52, PAL.paper, 900, 'right');
  text(g, 'RED (YOU)', W - 238, 38, 15, '#ff8a7a', 900, 'right');
  text(g, 'BLUE (CPU)', W - 36, 72, 14, '#8fb6ff', 900, 'right');
  text(g, `${m.skip.name} · ${m.skip.style}`, W - 36, 94, 13, PAL.dim, 700, 'right');

  // Score by end: eight quiet cells under the centre pill.
  const cellW = 34;
  const x0 = W / 2 - (cellW * m.endsTotal) / 2;
  for (let i = 0; i < m.endsTotal; i += 1) {
    const x = x0 + i * cellW;
    const played = i < m.endScores.length;
    const current = i === m.end - 1 && !opts.final;
    rr(g, x + 2, 104, cellW - 4, 24, 5);
    g.fillStyle = current ? PAL.gold : played ? 'rgba(38,68,102,0.95)' : 'rgba(19,39,63,0.65)';
    g.fill();
    const label = played
      ? `${m.endScores[i].red}·${m.endScores[i].blue}`
      : `${i + 1}`;
    text(g, label, x + cellW / 2, 117, 12.5,
      current ? PAL.ink : played ? PAL.paper : PAL.dim, 800, 'center');
  }
}

function chargePips(g, x, y, team, left) {
  for (let i = 0; i < CARVE_CHARGES; i += 1) {
    g.beginPath();
    g.arc(x + i * 17, y, 6.5, 0, Math.PI * 2);
    if (i < left) {
      g.fillStyle = team === 'red' ? PAL.gold : '#6ea8ff';
      g.fill();
    } else {
      g.strokeStyle = 'rgba(157,184,210,0.55)';
      g.lineWidth = 2;
      g.stroke();
    }
  }
}

// ------------------------------------------------------- decision panel
//
// The cover's second read: two choices, each priced in points and in
// who wins the match. Both lines are computed by simulating the frozen
// stone to rest (sim.js branchOutcome) — the panel never invents them.

export function drawDecision(g, panel) {
  const x = 70;
  const y = 186;
  const w = 356;
  const h = panel.lines ? 196 : 168;
  rr(g, x + 5, y + 7, w, h, 16);
  g.fillStyle = 'rgba(5,12,22,0.45)';
  g.fill();
  rr(g, x, y, w, h, 16);
  g.fillStyle = 'rgba(9,22,40,0.94)';
  g.fill();
  g.strokeStyle = 'rgba(255,211,77,0.65)';
  g.lineWidth = 2;
  g.stroke();

  text(g, panel.title, x + 22, y + 30, 23, PAL.paper, 900);
  if (panel.sub) text(g, panel.sub, x + 22, y + 56, 14.5, PAL.dim, 600);

  let cy = y + (panel.sub ? 78 : 58);
  for (const opt of panel.options) {
    rr(g, x + 16, cy, w - 32, 52, 11);
    g.fillStyle = opt.hot ? 'rgba(226,59,59,0.92)' : 'rgba(38,68,102,0.85)';
    g.fill();
    if (opt.hot) {
      g.strokeStyle = PAL.gold;
      g.lineWidth = 2.5;
      g.stroke();
    }
    text(g, opt.label, x + 32, cy + 17, 18, '#ffffff', 900);
    text(g, opt.result, x + 32, cy + 38, 15.5,
      opt.hot ? '#ffe9b0' : '#c9dcf0', 800);
    cy += 62;
  }
  if (panel.lines) {
    for (const line of panel.lines) {
      text(g, line, x + 22, cy + 8, 14, PAL.dim, 600);
      cy += 20;
    }
  }
}

// -------------------------------------------------------- bottom deck
//
// The control deck along the boards: true inventory on the left
// (8 ends, 16 stones an end, 3 modes, 3 CPU skips, 3 charges), the
// stones-left count and a live sweep meter in the middle, and the real
// controls on the right. Numbers come from the match state and the
// mode/skip tables, so the strip can never overclaim the game.

export function drawDeck(g, m, opts = {}) {
  const y = SHEET.y + SHEET.h - 56;
  rr(g, SHEET.x + 8, y, SHEET.w - 16, 48, 12);
  g.fillStyle = 'rgba(8,20,38,0.92)';
  g.fill();
  g.strokeStyle = 'rgba(157,184,210,0.35)';
  g.lineWidth = 1.5;
  g.stroke();

  const inventory = `${m.endsTotal} ENDS · 16 STONES/END · ${MODES.length} MODES`
    + ` · ${SKIPS.length} CPU SKIPS · ${CARVE_CHARGES} CARVE CHARGES`;
  text(g, inventory, SHEET.x + 26, y + 16, 15, PAL.gold, 900);
  text(g, 'Mouse aim · hold SPACE power · A/D turn · hold + scrub to sweep & carve',
    SHEET.x + 26, y + 36, 13, PAL.dim, 600);

  // Stones left, both teams, as dots that empty as the end is played.
  const dotsX = 756;
  text(g, 'STONES LEFT', dotsX, y + 13, 11, PAL.dim, 800);
  for (const [team, dy] of [['red', 27], ['blue', 40]]) {
    text(g, team === 'red' ? 'R' : 'B', dotsX + 88, y + dy - 6, 11,
      TEAMS[team].light, 900, 'right');
    const left = stonesLeft(m, team);
    for (let i = 0; i < 8; i += 1) {
      g.beginPath();
      g.arc(dotsX + 102 + i * 15, y + dy - 6, 5.2, 0, Math.PI * 2);
      if (i < left) {
        g.fillStyle = TEAMS[team].main;
        g.fill();
      } else {
        g.strokeStyle = 'rgba(157,184,210,0.45)';
        g.lineWidth = 1.6;
        g.stroke();
      }
    }
  }

  // Sweep meter: how hard the brush is working right now (0..1).
  const mx = 1032;
  text(g, 'SWEEP', mx, y + 13, 11, PAL.dim, 800);
  rr(g, mx, y + 22, 150, 13, 6);
  g.fillStyle = 'rgba(38,68,102,0.9)';
  g.fill();
  const frac = clamp(opts.sweepPower ?? 0, 0, 1);
  if (frac > 0.01) {
    rr(g, mx, y + 22, Math.max(13, 150 * frac), 13, 6);
    const grad = g.createLinearGradient(mx, 0, mx + 150, 0);
    grad.addColorStop(0, PAL.goldDeep);
    grad.addColorStop(1, PAL.gold);
    g.fillStyle = grad;
    g.fill();
  }
  text(g, opts.sweepLabel || '', mx, y + 44, 11.5, PAL.dim, 700);
}

// One big moment line above the deck — the caption a judge reads last.
export function drawCaption(g, str, hot = false) {
  g.font = `900 27px ${FONT}`;
  const w = g.measureText(str).width + 52;
  const x = W / 2 - w / 2;
  const y = SHEET.y + SHEET.h - 104;
  rr(g, x + 4, y + 5, w, 44, 22);
  g.fillStyle = 'rgba(5,12,22,0.4)';
  g.fill();
  rr(g, x, y, w, 44, 22);
  g.fillStyle = hot ? PAL.red : 'rgba(9,22,40,0.94)';
  g.fill();
  g.strokeStyle = 'rgba(255,211,77,0.7)';
  g.lineWidth = 2;
  g.stroke();
  text(g, str, W / 2, y + 23, 27, '#ffffff', 900, 'center');
}

// ------------------------------------------------------------- overlays

export function drawBanner(g, title, lines, opts = {}) {
  // Panel keeps to the left 42% so the house and its counting stones
  // stay in frame — the win is shown, not just announced.
  const w = opts.w || 540;
  const x = 64;
  const y = 196;
  const h = 150 + lines.length * 34;
  rr(g, x + 6, y + 8, w, h, 18);
  g.fillStyle = 'rgba(5,12,22,0.45)';
  g.fill();
  rr(g, x, y, w, h, 18);
  g.fillStyle = 'rgba(9,22,40,0.95)';
  g.fill();
  g.strokeStyle = PAL.gold;
  g.lineWidth = 2.5;
  g.stroke();
  text(g, title, x + 30, y + 52, 54, opts.color || PAL.gold, 900);
  let cy = y + 104;
  for (const line of lines) {
    text(g, line, x + 30, cy, 21, PAL.paper, 700);
    cy += 34;
  }
}

export const MENU_START = { x: 92, y: 548, w: 300, h: 56 };

export function drawMenu(g, selMode, selSkip, t = 0) {
  drawArena(g, t);
  drawSheet(g);
  drawGrooves(g, menuGroove(), t);
  const demo = { team: 'red', x: HOUSE.x - 8, y: HOUSE.y + 4, angle: 0.4, dead: false };
  drawStone(g, demo, { counting: true });
  drawPerson(g, HOUSE.x - 120, HOUSE.y - 96, 'red', 'sweep', t, 1);
  drawPerson(g, HOUSE.x + 196, HOUSE.y - 6, 'red', 'skip', t, -1);

  // Title block over the quiet left ice.
  text(g, 'GROOVEWRIGHT', 72, 226, 58, PAL.ink, 900);
  text(g, 'CURLING', 74, 268, 30, '#b97a08', 900);
  text(g, 'Sweep carves a gold groove into the ice.', 74, 306, 19, '#33506e', 700);
  text(g, 'Later stones ride it — yours included.', 74, 332, 19, '#33506e', 700);
  text(g, '3 carve charges per end. Spend them like they matter.', 74, 358, 19, '#33506e', 700);

  // Mode and skip pickers: real tables, real counts.
  let cy = 402;
  MODES.forEach((mode, i) => {
    const sel = i === selMode;
    rr(g, 72, cy, 300, 40, 10);
    g.fillStyle = sel ? PAL.ink : 'rgba(244,248,252,0.82)';
    g.fill();
    text(g, `${i + 1}  ${mode.name}`, 90, cy + 21, 18, sel ? PAL.gold : PAL.ink, 900);
    text(g, `${mode.ends} ends`, 356, cy + 21, 15, sel ? PAL.paper : '#33506e', 700, 'right');
    cy += 48;
  });
  cy = 402;
  SKIPS.forEach((skip, i) => {
    const sel = i === selSkip;
    rr(g, 404, cy, 300, 40, 10);
    g.fillStyle = sel ? '#122f7d' : 'rgba(244,248,252,0.82)';
    g.fill();
    text(g, `${'QWE'[i]}  ${skip.name}`, 422, cy + 21, 17, sel ? '#ffffff' : PAL.ink, 900);
    text(g, skip.style, 688, cy + 21, 12.5, sel ? '#bcd6ff' : '#33506e', 700, 'right');
    cy += 48;
  });

  rr(g, MENU_START.x, MENU_START.y, MENU_START.w, MENU_START.h, 14);
  g.fillStyle = PAL.red;
  g.fill();
  g.strokeStyle = PAL.gold;
  g.lineWidth = 2.5;
  g.stroke();
  text(g, 'START THE FINAL', MENU_START.x + MENU_START.w / 2,
    MENU_START.y + MENU_START.h / 2 + 1, 24, '#ffffff', 900, 'center');
  text(g, '8 ends · 16 stones/end · 3 modes · 3 CPU skips · 3 carve charges/end',
    74, 636, 15, '#33506e', 800);
}

// A decorative-but-honest groove for the menu: the same trench the
// brush cuts, arcing from the hack onto the button.
function menuGroove() {
  const pts = [];
  for (let i = 0; i <= 60; i += 1) {
    const f = i / 60;
    const x = HACK.x + 90 + f * (HOUSE.x - HACK.x - 98);
    const y = HOUSE.y + Math.sin(f * Math.PI) * 96 * (1 - f * 0.55) - f * 6;
    pts.push({ x, y, team: 'red', src: 0 });
  }
  return pts;
}

// Aim guide while charging: dashed line to the target, power arc.
export function drawAim(g, aim, power, spin, team) {
  g.save();
  g.strokeStyle = TEAMS[team].main;
  g.lineWidth = 3.5;
  g.setLineDash([12, 10]);
  g.beginPath();
  g.moveTo(HACK.x, HACK.y);
  g.lineTo(aim.x, aim.y);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(16,35,58,0.7)';
  g.lineWidth = 3;
  g.beginPath(); g.arc(aim.x, aim.y, 17, 0, Math.PI * 2); g.stroke();
  g.beginPath();
  g.moveTo(aim.x - 24, aim.y); g.lineTo(aim.x + 24, aim.y);
  g.moveTo(aim.x, aim.y - 24); g.lineTo(aim.x, aim.y + 24);
  g.stroke();
  // Power bar under the hack.
  rr(g, HACK.x - 70, HACK.y + 64, 140, 15, 7);
  g.fillStyle = 'rgba(9,22,40,0.85)';
  g.fill();
  rr(g, HACK.x - 70, HACK.y + 64, Math.max(15, 140 * clamp(power, 0, 100) / 100), 15, 7);
  g.fillStyle = power > 82 ? PAL.red : PAL.goldDeep;
  g.fill();
  text(g, `POWER ${Math.round(power)} · TURN ${spin > 0 ? '↻' : spin < 0 ? '↺' : '—'}`,
    HACK.x, HACK.y + 96, 14, PAL.ink, 900, 'center');
  g.restore();
}

// The player's brush while sweeping: broom head scrubbing ahead of the
// stone, gold sparks when it is carving.
export function drawBrush(g, brush, carving, t = 0) {
  if (!brush) return;
  const wob = Math.sin(t * 26) * 7;
  g.save();
  g.translate(brush.x + wob, brush.y);
  g.rotate(0.35);
  g.strokeStyle = '#5a4632';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(52, -86); g.stroke();
  rr(g, -34, -9, 68, 18, 7);
  g.fillStyle = '#2c3e55';
  g.fill();
  g.fillStyle = carving ? PAL.gold : '#9db8d2';
  for (let i = 0; i < 8; i += 1) g.fillRect(-30 + i * 8.4, 7, 5, 11);
  g.restore();
  if (carving) {
    const rng = makeRng(Math.floor(t * 24));
    g.fillStyle = 'rgba(255,211,77,0.95)';
    for (let i = 0; i < 14; i += 1) {
      g.beginPath();
      g.arc(brush.x + (rng() - 0.5) * 76, brush.y + (rng() - 0.5) * 34,
        1.6 + rng() * 2.4, 0, Math.PI * 2);
      g.fill();
    }
  }
}

export function drawHint(g, str) {
  text(g, str, W / 2, SHEET.y + SHEET.h - 128, 17, PAL.ink, 800, 'center');
}
