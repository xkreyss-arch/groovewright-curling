// GROOVEWRIGHT — live TV broadcast presentation.
//
// One simulation state, two cameras:
//   * Broadcast: a side-on TV camera. The sheet runs left (hack) to
//     right (house), the near side of the ice sits lower and larger,
//     and the gold groove reads as one long carved channel across
//     the frame — the first thing the eye finds, with the stone
//     riding it toward the house in the right foreground.
//   * Top-down: the full sheet from above (the required view).
// Both cameras draw from the identical scene object — stones,
// grooves, trail and predicted path are projected, never repainted
// — so the "FROM ABOVE" inset matches the main view stone for
// stone, because it is the same state through another lens.
//
// Design tokens (frontend-design pass): spend the boldness in one
// place. The hero is the gold groove channel; everything else stays
// quiet — plain boards, no banner strip, navy glass broadcast
// panels, a red LIVE tag, bright reflective ice. Team names are
// original: EMBER (red, you) and FJORD (blue, CPU). No real
// broadcaster, brand or team appears anywhere.
//
// Stones are drawn at a realistic proportion to the house and the
// players (about 38px across in the house at 1280, 23px at 768) —
// readable at thumbnail size, not boulders. The groove paint is
// wider than its physics radius on the broadcast camera so the
// channel survives 768px; the inset shows the true-width road.
// Physics, rules and config are untouched by anything in this file.

import {
  W, H, HOUSE, HACK, HOG_X, BACK_X, SHEET, TEAMS, clamp, makeRng,
} from './config.js';

export const NAMES = { red: 'EMBER', blue: 'FJORD' };
export const SKIN = ['#f0c8a0', '#e8b48c', '#c98a5e', '#8a5a3b', '#6e452a'];
export const HAIR = ['#2b1c10', '#5a3a1a', '#c9a24d', '#151515', '#7a4a28', '#d8d8d8'];

const FONT = '"Arial Narrow", "Avenir Next Condensed", "Segoe UI", system-ui, sans-serif';
const NAVY = 'rgba(7,18,38,0.92)';
const NAVY2 = 'rgba(13,32,64,0.92)';
const GOLD = '#ffb400';
const GOLD_HI = '#ffe08a';
const GOLD_DEEP = '#9a6200';

// ------------------------------------------------------- primitives

export function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function text(g, str, x, y, size, color, weight = 800, align = 'left') {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(str, x, y);
}

function poly(g, pts, fill) {
  if (pts.length < 2) return;
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function line(g, pts, color, width, dash = null) {
  if (pts.length < 2) return;
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (dash) g.setLineDash(dash);
  g.stroke();
  if (dash) g.setLineDash([]);
}

// ---------------------------------------------------------- the camera
//
// World: x runs hack (158) -> house (988) -> back line (1186), y is
// across the sheet (144..708, centre 418). The side-broadcast
// camera maps world x almost straight to screen x, compresses world
// y, and scales figures by how near their side of the sheet is.
// `z` lifts a point off the ice (heads, broom handles) in world
// units. Every actor, stone and groove point goes through proj(),
// so moving the camera moves the whole cast together.

export function proj(x, y, z = 0) {
  const depth = clamp((y - SHEET.y) / SHEET.h, -0.15, 1.15);
  const s = 0.70 + depth * 0.66;
  return {
    x: 64 + (x - SHEET.x) * 0.945 + (y - HOUSE.y) * 0.055,
    y: 458 + (y - HOUSE.y) * 0.50 - z * s,
    s,
    d: 760 / s,
  };
}

const P = (x, y, z = 0) => proj(x, y, z);

// A world circle (house ring, stone footprint) as projected points.
function ringPts(cx, cy, r, z = 0, n = 56) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(P(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
  }
  return pts;
}

// ------------------------------------------------------------- arena
//
// Stands wrap the far side. The crowd is seeded, so the same varied
// faces sit in the same seats every frame; a slow bob and a few
// raised arms keep it alive without stealing the groove's job. No
// banner strip: scoreboard and crowd carry the occasion, and every
// quiet surface makes the gold channel louder.

const CROWD = (() => {
  const rng = makeRng(20270101);
  const coats = ['#33507e', '#7e3333', '#3d6b4f', '#8a6d2f', '#5b4a7e',
    '#274b5c', '#94502e', '#4a4a55', '#7e2f4f', '#2f6b6b', '#b0b6c4',
    '#20304d'];
  const people = [];
  for (let row = 0; row < 7; row++) {
    const y = 66 + row * 27;
    const n = 64 - row * 2;
    for (let i = 0; i < n; i++) {
      people.push({
        x: 26 + (i / n) * (W - 52) + (rng() - 0.5) * 12,
        y: y + (rng() - 0.5) * 6,
        r: 7.5 + row * 0.9 + rng() * 2,
        coat: coats[(rng() * coats.length) | 0],
        skin: SKIN[(rng() * SKIN.length) | 0],
        hair: HAIR[(rng() * HAIR.length) | 0],
        phase: rng() * Math.PI * 2,
        arms: rng() < 0.16,
        scarf: rng() < 0.3 ? (rng() < 0.5 ? '#d92b2b' : '#2456d6') : null,
      });
    }
  }
  return people;
})();

function drawStands(g, t) {
  const grad = g.createLinearGradient(0, 0, 0, 300);
  grad.addColorStop(0, '#0a1830');
  grad.addColorStop(0.55, '#16305a');
  grad.addColorStop(1, '#1d4070');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, 308);

  // Roof light rig: floodlights washing the ice.
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * 137;
    const glow = g.createRadialGradient(x, 26, 2, x, 26, 90);
    glow.addColorStop(0, 'rgba(255,250,220,0.85)');
    glow.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = glow;
    g.fillRect(x - 90, 0, 180, 120);
    g.fillStyle = '#fff6d8';
    g.beginPath();
    g.arc(x, 26, 7, 0, Math.PI * 2);
    g.fill();
  }

  // Tier lines behind the crowd.
  g.strokeStyle = 'rgba(255,255,255,0.10)';
  g.lineWidth = 2;
  for (let row = 0; row < 7; row++) {
    g.beginPath();
    g.moveTo(0, 84 + row * 27);
    g.lineTo(W, 84 + row * 27);
    g.stroke();
  }

  for (const p of CROWD) {
    const bob = Math.sin(t * 2.1 + p.phase) * 1.6;
    // Shoulders / coat.
    g.fillStyle = p.coat;
    g.beginPath();
    g.ellipse(p.x, p.y + p.r * 1.15 + bob, p.r * 1.25, p.r * 0.95,
      0, 0, Math.PI * 2);
    g.fill();
    if (p.arms) {
      g.strokeStyle = p.coat;
      g.lineWidth = p.r * 0.55;
      g.lineCap = 'round';
      const wave = Math.sin(t * 3.4 + p.phase) * 3;
      g.beginPath();
      g.moveTo(p.x - p.r, p.y + p.r + bob);
      g.lineTo(p.x - p.r * 1.7, p.y - p.r * 1.2 + wave);
      g.moveTo(p.x + p.r, p.y + p.r + bob);
      g.lineTo(p.x + p.r * 1.7, p.y - p.r * 1.2 - wave);
      g.stroke();
    }
    // Head, hair cap, optional team scarf.
    g.fillStyle = p.skin;
    g.beginPath();
    g.arc(p.x, p.y + bob, p.r * 0.78, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.hair;
    g.beginPath();
    g.arc(p.x, p.y - p.r * 0.18 + bob, p.r * 0.8,
      Math.PI * 1.02, Math.PI * 1.98);
    g.fill();
    if (p.scarf) {
      g.fillStyle = p.scarf;
      g.fillRect(p.x - p.r * 0.85, p.y + p.r * 0.62 + bob,
        p.r * 1.7, p.r * 0.42);
    }
  }
  // Dim the stands a touch: atmosphere, not competition.
  g.fillStyle = 'rgba(7,18,38,0.28)';
  g.fillRect(0, 0, W, 308);
}

// Plain boards with a gold top rail. Advertising text only fought
// the groove for the eye, so the boards stay quiet.
function drawBoards(g) {
  const sides = [SHEET.y - 26, SHEET.y + SHEET.h + 26];
  for (const y of sides) {
    const near = P(1224, y);
    const far = P(56, y);
    const nearTop = P(1224, y, 34);
    const farTop = P(56, y, 34);
    poly(g, [far, near, nearTop, farTop], '#0d2c52');
    line(g, [farTop, nearTop], GOLD, 4);
    line(g, [far, near], 'rgba(255,255,255,0.35)', 2);
  }
}

// ---------------------------------------------------------------- ice
//
// Bright reflective ice: a pale sheet in perspective, floodlight
// streaks, faint skate scratches, and the house rings projected as
// true ellipses of the world circles in the right foreground.

function drawIce(g, t) {
  void t;
  const apron = g.createLinearGradient(0, 280, 0, H);
  apron.addColorStop(0, '#9fc6e8');
  apron.addColorStop(1, '#d9efff');
  g.fillStyle = apron;
  g.fillRect(0, 288, W, H - 288);

  const corners = [
    P(70, SHEET.y), P(70, SHEET.y + SHEET.h),
    P(1270, SHEET.y + SHEET.h), P(1270, SHEET.y),
  ];
  const ice = g.createLinearGradient(0, 300, 0, H);
  ice.addColorStop(0, '#cfe9fb');
  ice.addColorStop(0.45, '#eef8ff');
  ice.addColorStop(1, '#ffffff');
  poly(g, corners, ice);

  // Floodlight reflections: bright lanes along the sheet.
  for (const laneY of [210, 330, 418, 505, 625]) {
    const pts = [];
    for (let x = 120; x <= 1260; x += 90) {
      pts.push(P(x, laneY + Math.sin(x * 0.01 + laneY) * 6));
    }
    line(g, pts, 'rgba(255,255,255,0.55)', 26);
    line(g, pts, 'rgba(190,225,255,0.35)', 44);
  }

  // Skate scratches, seeded so they never crawl.
  const rng = makeRng(777);
  g.strokeStyle = 'rgba(140,180,215,0.35)';
  for (let i = 0; i < 46; i++) {
    const x = 160 + rng() * 1040;
    const y = SHEET.y + 30 + rng() * (SHEET.h - 60);
    const a = P(x, y);
    const b = P(x + 40 + rng() * 90, y + (rng() - 0.5) * 26);
    g.lineWidth = Math.max(1, 1.6 * a.s);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  }

  // Sheet edges and the centre line the whole way home.
  line(g, [P(70, SHEET.y), P(1270, SHEET.y)], '#2c6fb8', 5);
  line(g, [P(70, SHEET.y + SHEET.h), P(1270, SHEET.y + SHEET.h)],
    '#2c6fb8', 5);
  const centre = [];
  for (let x = 90; x <= 1250; x += 60) centre.push(P(x, HOUSE.y));
  line(g, centre, 'rgba(44,111,184,0.5)', 4);

  // Hog line, back line, tee line through the house.
  const hogA = P(HOG_X, SHEET.y + 8);
  const hogB = P(HOG_X, SHEET.y + SHEET.h - 8);
  line(g, [hogA, hogB], '#d92b2b', Math.max(3, 7 * hogA.s));
  const backA = P(BACK_X, SHEET.y + 8);
  const backB = P(BACK_X, SHEET.y + SHEET.h - 8);
  line(g, [backA, backB], '#2456d6', Math.max(4, 8 * backA.s));
  const teeA = P(HOUSE.x, SHEET.y + 8);
  const teeB = P(HOUSE.x, SHEET.y + SHEET.h - 8);
  line(g, [teeA, teeB], 'rgba(36,86,214,0.65)', Math.max(3, 6 * teeA.s));

  // The house: 12 / 8 / 4 foot rings + button, projected.
  const rings = [
    [HOUSE.r12, '#2456d6'],
    [HOUSE.r8, '#ffffff'],
    [HOUSE.r4, '#d92b2b'],
    [HOUSE.button, '#ffffff'],
  ];
  for (const [r, color] of rings) {
    poly(g, ringPts(HOUSE.x, HOUSE.y, r), color);
    const edge = ringPts(HOUSE.x, HOUSE.y, r);
    edge.push(edge[0]);
    line(g, edge, 'rgba(10,30,60,0.35)', 2);
  }

  // Hack at the far end, small but real.
  const hack = P(HACK.x, HACK.y);
  g.fillStyle = '#22303f';
  rr(g, hack.x - 16 * hack.s, hack.y - 6 * hack.s,
    32 * hack.s, 9 * hack.s, 3);
  g.fill();
}

// ------------------------------------------------------------- groove
//
// THE hero. The throwing team's grooves merge into one thick gold
// channel: glow apron, dark trench walls, saturated gold bed,
// bright polished spine, big sparse chevrons pointing the way it
// bends a stone. Opponent grooves stay as faint worn tracks —
// present and honest, never competing. A telestration tag names
// the channel. Paint only: the force field is unchanged, and the
// inset shows the road at true width.

function grooveGroups(grooves) {
  const groups = new Map();
  for (const pt of grooves) {
    const key = `${pt.team}:${pt.src}`;
    if (!groups.has(key)) groups.set(key, { team: pt.team, pts: [] });
    groups.get(key).pts.push(pt);
  }
  return [...groups.values()].filter((gr) => gr.pts.length > 1);
}

function ribbonPts(pts, halfWidth, z = 0) {
  const left = [];
  const right = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    left.push(P(pts[i].x - dy * halfWidth, pts[i].y + dx * halfWidth, z));
    right.push(P(pts[i].x + dy * halfWidth, pts[i].y - dx * halfWidth, z));
  }
  return [...left, ...right.reverse()];
}

function drawGrooveRibbon(g, group, t, hero = true) {
  const isRed = group.team === 'red';
  if (!hero) {
    poly(g, ribbonPts(group.pts, 30), 'rgba(150,118,52,0.20)');
    poly(g, ribbonPts(group.pts, 21), 'rgba(184,148,74,0.38)');
    poly(g, ribbonPts(group.pts, 9), 'rgba(232,217,168,0.45)');
    return;
  }
  const bed = isRed ? GOLD : '#c8a24a';
  const wall = isRed ? GOLD_DEEP : '#6e5a26';
  poly(g, ribbonPts(group.pts, 118), 'rgba(255,180,0,0.30)');
  poly(g, ribbonPts(group.pts, 92), 'rgba(255,170,0,0.42)');
  poly(g, ribbonPts(group.pts, 74), 'rgba(90,55,0,0.55)');
  poly(g, ribbonPts(group.pts, 66), wall);
  poly(g, ribbonPts(group.pts, 58), bed);
  poly(g, ribbonPts(group.pts, 38), isRed ? '#ffc933' : '#d9b45e');
  poly(g, ribbonPts(group.pts, 18), '#ffd95e');

  // Polished centreline with a travelling sheen.
  const centre = group.pts.map((p) => P(p.x, p.y, 1));
  line(g, centre, GOLD_HI, Math.max(3, 7 * centre[centre.length - 1].s));
  const sheenAt = ((t * 0.35) % 1) * (centre.length - 1);
  const si = Math.floor(sheenAt);
  if (centre[si]) {
    const sp = centre[si];
    const glow = g.createRadialGradient(sp.x, sp.y, 1,
      sp.x, sp.y, 46 * sp.s + 10);
    glow.addColorStop(0, 'rgba(255,240,190,0.75)');
    glow.addColorStop(1, 'rgba(255,240,190,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(sp.x, sp.y, 46 * sp.s + 10, 0, Math.PI * 2);
    g.fill();
  }

  // Chevrons: big, sparse, the direction this road bends you.
  g.strokeStyle = 'rgba(90,55,0,0.85)';
  g.lineCap = 'round';
  for (let i = 5; i < group.pts.length - 2; i += 9) {
    const p = group.pts[i];
    const tip = P(p.x + p.dx * 34, p.y + p.dy * 34, 2);
    const l = P(p.x - p.dy * 27 - p.dx * 10,
      p.y + p.dx * 27 - p.dy * 10, 2);
    const r = P(p.x + p.dy * 27 - p.dx * 10,
      p.y - p.dx * 27 - p.dy * 10, 2);
    g.lineWidth = Math.max(3.5, 9 * tip.s);
    g.beginPath();
    g.moveTo(l.x, l.y);
    g.lineTo(tip.x, tip.y);
    g.lineTo(r.x, r.y);
    g.stroke();
  }
}

function drawGroovesBroadcast(g, grooves, t, heroTeam = 'red') {
  // Opponent roads first and faint, hero team's grooves last as one
  // thick gold channel: five grooves share this lane and the road
  // the stone rides must be the first thing the eye finds.
  const groups = grooveGroups(grooves)
    .sort((a, b) => (a.team === heroTeam) - (b.team === heroTeam)
      || a.pts[a.pts.length - 1].x - b.pts[b.pts.length - 1].x);
  for (const group of groups) {
    drawGrooveRibbon(g, group, t, group.team === heroTeam);
  }

  // Broadcast telestration tag naming the hero, anchored to the
  // left stretch of the longest hero groove, clear of the actors.
  const heroGroups = groups.filter((gr) => gr.team === heroTeam);
  if (!heroGroups.length) return;
  const longest = heroGroups.reduce(
    (a, b) => (b.pts.length > a.pts.length ? b : a));
  const anchorPt = longest.pts[Math.floor(longest.pts.length * 0.16)];
  const a = P(anchorPt.x, anchorPt.y, 4);
  const tx = Math.max(24, a.x - 196);
  const ty = Math.max(300, a.y - 118);
  g.strokeStyle = GOLD;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(tx + 18, ty + 40);
  g.stroke();
  g.fillStyle = GOLD;
  g.beginPath();
  g.arc(a.x, a.y, 8, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(26,18,0,0.92)';
  rr(g, tx, ty, 252, 44, 9);
  g.fill();
  g.strokeStyle = GOLD;
  g.lineWidth = 3;
  rr(g, tx, ty, 252, 44, 9);
  g.stroke();
  text(g, '⬢ THE GOLD GROOVE', tx + 126, ty + 23, 24, GOLD_HI,
    900, 'center');
}

// ------------------------------------------------------------- stones
//
// Granite with a team handle, drawn as a squat cylinder: shadow,
// reflection smear on the ice, dark body, lit top, handle arch.
// Sized to the house and the players, not to the thumbnail: the
// hero stone gets a white broadcast ring so it stays findable.

function drawStoneBroadcast(g, s, opts = {}) {
  const base = P(s.x, s.y);
  const r = Math.max(9, 19 * base.s);
  const team = TEAMS[s.team];

  // Reflection + shadow on the ice.
  g.fillStyle = 'rgba(30,70,120,0.28)';
  g.beginPath();
  g.ellipse(base.x + r * 0.22, base.y + r * 0.30,
    r * 1.12, r * 0.34, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = team.main;
  g.globalAlpha = 0.20;
  g.beginPath();
  g.ellipse(base.x, base.y + r * 0.62, r * 0.8, r * 0.30,
    0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;

  // Body.
  const body = g.createLinearGradient(
    base.x - r, base.y - r, base.x + r, base.y + r * 0.4);
  body.addColorStop(0, '#5a6672');
  body.addColorStop(0.5, '#39434e');
  body.addColorStop(1, '#1d242c');
  g.fillStyle = body;
  g.beginPath();
  g.ellipse(base.x, base.y - r * 0.30, r, r * 0.72, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(base.x - r, base.y - r * 0.30, r * 2, r * 0.42);
  g.beginPath();
  g.ellipse(base.x, base.y + r * 0.12, r, r * 0.34, 0, 0, Math.PI);
  g.fill();

  // Lit top face.
  const top = g.createRadialGradient(
    base.x - r * 0.3, base.y - r * 0.52, r * 0.1,
    base.x, base.y - r * 0.34, r * 1.05);
  top.addColorStop(0, '#aeb9c4');
  top.addColorStop(1, '#626e7a');
  g.fillStyle = top;
  g.beginPath();
  g.ellipse(base.x, base.y - r * 0.34, r * 0.96, r * 0.40,
    0, 0, Math.PI * 2);
  g.fill();

  // Team band + handle.
  g.strokeStyle = team.main;
  g.lineWidth = Math.max(3, r * 0.20);
  g.beginPath();
  g.ellipse(base.x, base.y - r * 0.10, r * 0.99, r * 0.40,
    0, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  g.strokeStyle = team.dark;
  g.lineWidth = Math.max(3.5, r * 0.24);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(base.x - r * 0.42, base.y - r * 0.42);
  g.quadraticCurveTo(base.x, base.y - r * 1.06,
    base.x + r * 0.42, base.y - r * 0.42);
  g.stroke();
  g.strokeStyle = team.light;
  g.lineWidth = Math.max(2, r * 0.10);
  g.beginPath();
  g.moveTo(base.x - r * 0.42, base.y - r * 0.48);
  g.quadraticCurveTo(base.x, base.y - r * 1.10,
    base.x + r * 0.42, base.y - r * 0.48);
  g.stroke();

  if (opts.hero) {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(base.x, base.y + r * 0.16, r * 1.38, r * 0.48,
      0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = GOLD;
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(base.x, base.y + r * 0.16, r * 1.58, r * 0.56,
      0, 0, Math.PI * 2);
    g.stroke();
  }
  if (opts.counting) {
    text(g, '★', base.x, base.y - r * 1.45,
      Math.max(16, r * 0.8), GOLD, 900, 'center');
  }
  return base;
}

// Trail of the stone in flight + predicted path, both projected
// from simulated points. The prediction is dashed white with a
// target ring where the simulation says the stone comes to rest,
// so the bend the groove puts on the path is visible in both
// cameras from the same numbers.
function drawPathBroadcast(g, pts, color, width, dash = null) {
  if (!pts || pts.length < 2) return;
  line(g, pts.map((p) => P(p.x, p.y, 2)), color, width, dash);
}

function drawPredicted(g, predicted) {
  if (!predicted || predicted.length < 2) return;
  drawPathBroadcast(g, predicted, 'rgba(255,255,255,0.95)', 5, [14, 10]);
  drawPathBroadcast(g, predicted, 'rgba(13,44,82,0.55)', 2, [14, 10]);
  const end = predicted[predicted.length - 1];
  const c = P(end.x, end.y, 2);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(c.x, c.y, Math.max(16, 40 * c.s), Math.max(7, 17 * c.s),
    0, 0, Math.PI * 2);
  g.stroke();
}

// ------------------------------------------------------------ players
//
// Figures with real proportions — head, torso, arms, legs, faces,
// numbered uniforms — standing on world coordinates so they scale
// with the camera like everything else. Poses: two sweepers bent
// over their brooms either side of the moving stone (broom
// swinging, ice spray flying), the skip crouched in the foreground
// shouting and pointing, opponents waiting at the far side.

function limb(g, x1, y1, x2, y2, w, color) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function drawHead(g, cx, cy, r, skin, hair, opts = {}) {
  // Neck + face.
  g.fillStyle = skin;
  g.fillRect(cx - r * 0.28, cy + r * 0.55, r * 0.56, r * 0.7);
  g.beginPath();
  g.ellipse(cx, cy, r * 0.82, r, 0, 0, Math.PI * 2);
  g.fill();
  // Ears.
  g.beginPath();
  g.arc(cx - r * 0.82, cy + r * 0.08, r * 0.20, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + r * 0.82, cy + r * 0.08, r * 0.20, 0, Math.PI * 2);
  g.fill();
  // Hair under the cap, or a ponytail for the skip.
  g.fillStyle = hair;
  g.beginPath();
  g.ellipse(cx, cy - r * 0.52, r * 0.86, r * 0.58, 0, Math.PI, Math.PI * 2);
  g.fill();
  if (opts.ponytail) {
    limb(g, cx + r * 0.7, cy - r * 0.4,
      cx + r * 1.25, cy + r * 1.5, r * 0.5, hair);
  }
  // Eyes looking toward the stone (opts.look = -1..1).
  const look = (opts.look ?? 0) * r * 0.16;
  g.fillStyle = '#1a1208';
  g.beginPath();
  g.arc(cx - r * 0.32 + look, cy - r * 0.05, r * 0.10, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + r * 0.32 + look, cy - r * 0.05, r * 0.10, 0, Math.PI * 2);
  g.fill();
  // Brows: effort / shouting.
  g.strokeStyle = hair;
  g.lineWidth = Math.max(1.6, r * 0.11);
  g.lineCap = 'round';
  const browY = cy - r * 0.30 + (opts.shout ? r * 0.08 : 0);
  g.beginPath();
  g.moveTo(cx - r * 0.5, browY);
  g.lineTo(cx - r * 0.14, browY + (opts.shout ? r * 0.14 : 0));
  g.moveTo(cx + r * 0.5, browY);
  g.lineTo(cx + r * 0.14, browY + (opts.shout ? r * 0.14 : 0));
  g.stroke();
  // Nose + mouth: open oval when shouting, set line when sweeping.
  limb(g, cx, cy + r * 0.12, cx - r * 0.08, cy + r * 0.34,
    Math.max(1.4, r * 0.09), 'rgba(0,0,0,0.25)');
  if (opts.shout) {
    g.fillStyle = '#5c1414';
    g.beginPath();
    g.ellipse(cx, cy + r * 0.62, r * 0.30, r * 0.38, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(cx - r * 0.24, cy + r * 0.30, r * 0.48, r * 0.14);
  } else {
    g.strokeStyle = '#7a3b2a';
    g.lineWidth = Math.max(1.8, r * 0.12);
    g.beginPath();
    g.arc(cx, cy + r * 0.48, r * 0.30, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
  }
  // Team cap with brim toward the camera.
  if (opts.cap) {
    g.fillStyle = opts.cap;
    g.beginPath();
    g.ellipse(cx, cy - r * 0.62, r * 0.92, r * 0.52, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(cx + (opts.look ?? 0) * r * 0.3, cy - r * 0.60,
      r * 1.05, r * 0.24, 0, 0, Math.PI);
    g.fill();
  }
}

function drawBroom(g, handX, handY, brushX, brushY, u, team, angle = 0) {
  limb(g, handX, handY, brushX, brushY, Math.max(3, 5.5 * u), '#8a5a2e');
  limb(g, handX, handY, brushX, brushY, Math.max(1.6, 2.4 * u), '#c98f4e');
  // Brush head flat on the ice, team-coloured pad.
  g.save();
  g.translate(brushX, brushY);
  g.rotate(angle);
  g.fillStyle = '#22303f';
  rr(g, -26 * u, -6 * u, 52 * u, 12 * u, 5 * u);
  g.fill();
  g.fillStyle = TEAMS[team].main;
  rr(g, -26 * u, 2 * u, 52 * u, 7 * u, 3 * u);
  g.fill();
  g.restore();
}

function iceSpray(g, x, y, u, t, seed) {
  const rng = makeRng(seed + Math.floor(t * 14) * 131);
  g.fillStyle = 'rgba(255,255,255,0.95)';
  for (let i = 0; i < 26; i++) {
    const a = -0.4 - rng() * 1.9;
    const d = (14 + rng() * 62) * u;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.55 - rng() * 16 * u;
    g.beginPath();
    g.arc(px, py, (1.4 + rng() * 3.2) * u, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(190,225,255,0.8)';
  for (let i = 0; i < 14; i++) {
    const px = x + (rng() - 0.5) * 120 * u;
    const py = y + rng() * 14 * u;
    g.beginPath();
    g.arc(px, py, (1 + rng() * 2.4) * u, 0, Math.PI * 2);
    g.fill();
  }
}

// One figure. (x, y) is the world spot their feet stand on; pose
// decides the skeleton. flip mirrors the body left/right.
export function drawPersonBroadcast(g, o) {
  const feet = P(o.x, o.y);
  const u = Math.min(1.55, feet.s * 1.08) * (o.size ?? 1);
  const team = TEAMS[o.team];
  const flip = o.flip ?? 1;
  const t = o.t ?? 0;
  const run = o.pose === 'sweep' ? Math.sin(t * 9 + (o.phase ?? 0)) : 0;
  const bounce = o.pose === 'sweep'
    ? Math.abs(Math.sin(t * 9 + (o.phase ?? 0))) * 4 * u
    : Math.sin(t * 1.8 + (o.phase ?? 0)) * 1.6 * u;

  // Contact shadow + reflection.
  g.fillStyle = 'rgba(30,70,120,0.30)';
  g.beginPath();
  g.ellipse(feet.x, feet.y + 4 * u, 44 * u, 11 * u, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = team.main;
  g.globalAlpha = 0.16;
  g.beginPath();
  g.ellipse(feet.x, feet.y + 20 * u, 30 * u, 16 * u, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;

  // Skeleton per pose (screen offsets in world-ish units x u).
  let hip;
  let shoulder;
  let head;
  let kneeL;
  let kneeR;
  let footL;
  let footR;
  if (o.pose === 'sweep') {
    // Bent double over the broom, shuffling beside the stone.
    hip = { x: feet.x - 6 * u * flip, y: feet.y - 88 * u - bounce };
    shoulder = { x: feet.x + 34 * u * flip, y: feet.y - 118 * u - bounce };
    head = { x: shoulder.x + 20 * u * flip, y: shoulder.y - 16 * u };
    kneeL = { x: feet.x - 26 * u + run * 12 * u, y: feet.y - 46 * u };
    kneeR = { x: feet.x + 24 * u - run * 12 * u, y: feet.y - 48 * u };
    footL = {
      x: feet.x - 34 * u + run * 18 * u,
      y: feet.y - Math.max(0, run) * 7 * u,
    };
    footR = {
      x: feet.x + 36 * u - run * 18 * u,
      y: feet.y - Math.max(0, -run) * 7 * u,
    };
  } else if (o.pose === 'skip') {
    // Crouched in the house, broom planted, shouting up the sheet.
    hip = { x: feet.x, y: feet.y - 62 * u };
    shoulder = { x: feet.x - 8 * u * flip, y: feet.y - 118 * u - bounce };
    head = { x: shoulder.x - 4 * u * flip, y: shoulder.y - 30 * u };
    kneeL = { x: feet.x - 42 * u, y: feet.y - 44 * u };
    kneeR = { x: feet.x + 44 * u, y: feet.y - 40 * u };
    footL = { x: feet.x - 40 * u, y: feet.y };
    footR = { x: feet.x + 48 * u, y: feet.y - 2 * u };
  } else if (o.pose === 'throw') {
    hip = { x: feet.x, y: feet.y - 92 * u };
    shoulder = { x: feet.x + 16 * u * flip, y: feet.y - 142 * u };
    head = { x: shoulder.x + 8 * u * flip, y: shoulder.y - 28 * u };
    kneeL = { x: feet.x - 20 * u, y: feet.y - 50 * u };
    kneeR = { x: feet.x + 38 * u, y: feet.y - 30 * u };
    footL = { x: feet.x - 30 * u, y: feet.y };
    footR = { x: feet.x + 62 * u, y: feet.y - 4 * u };
  } else {
    // Waiting at the side, weight shifted, broom resting.
    hip = { x: feet.x, y: feet.y - 96 * u };
    shoulder = { x: feet.x + 4 * u * flip, y: feet.y - 150 * u - bounce };
    head = { x: shoulder.x + 2 * u * flip, y: shoulder.y - 30 * u };
    kneeL = { x: feet.x - 16 * u, y: feet.y - 52 * u };
    kneeR = { x: feet.x + 20 * u, y: feet.y - 52 * u };
    footL = { x: feet.x - 22 * u, y: feet.y };
    footR = { x: feet.x + 28 * u, y: feet.y };
  }

  // Legs (thigh + shin) and shoes.
  const pants = '#1c2733';
  limb(g, hip.x - 10 * u, hip.y, kneeL.x, kneeL.y, 17 * u, pants);
  limb(g, kneeL.x, kneeL.y, footL.x, footL.y - 6 * u, 13 * u, pants);
  limb(g, hip.x + 10 * u, hip.y, kneeR.x, kneeR.y, 17 * u, '#263444');
  limb(g, kneeR.x, kneeR.y, footR.x, footR.y - 6 * u, 13 * u, '#263444');
  for (const f of [footL, footR]) {
    g.fillStyle = '#10161e';
    rr(g, f.x - 15 * u, f.y - 9 * u, 32 * u, 10 * u, 4 * u);
    g.fill();
    g.fillStyle = '#e8f2fa';
    g.fillRect(f.x - 15 * u, f.y - 3 * u, 32 * u, 3 * u);
  }

  // Torso: tapered jacket, white band, chest number in team dark
  // so the number reads on the band at 768px.
  const torso = [
    { x: hip.x - 24 * u, y: hip.y + 8 * u },
    { x: hip.x + 24 * u, y: hip.y + 8 * u },
    { x: shoulder.x + 27 * u, y: shoulder.y - 6 * u },
    { x: shoulder.x - 27 * u, y: shoulder.y - 6 * u },
  ];
  const jacket = g.createLinearGradient(
    shoulder.x - 30 * u, 0, shoulder.x + 30 * u, 0);
  jacket.addColorStop(0, team.dark);
  jacket.addColorStop(0.45, team.main);
  jacket.addColorStop(1, team.dark);
  poly(g, torso, jacket);
  poly(g, [
    { x: hip.x - 24 * u, y: hip.y - 16 * u },
    { x: hip.x + 24 * u, y: hip.y - 16 * u },
    { x: shoulder.x + 25 * u, y: shoulder.y + 26 * u },
    { x: shoulder.x - 25 * u, y: shoulder.y + 26 * u },
  ], 'rgba(255,255,255,0.92)');
  if (u > 0.42 && o.number) {
    text(g, String(o.number),
      (hip.x + shoulder.x) / 2, (hip.y + shoulder.y) / 2 - 2 * u,
      34 * u, team.dark, 900, 'center');
  }

  // Arms + broom per pose.
  const skin = o.skin ?? SKIN[0];
  const sleeve = team.main;
  if (o.pose === 'sweep') {
    const swing = Math.sin(t * 11 + (o.phase ?? 0)) * 30 * u;
    const brush = { x: feet.x + (58 * u + swing) * flip, y: feet.y + 16 * u };
    const handTop = {
      x: shoulder.x + 26 * u * flip,
      y: shoulder.y + 34 * u,
    };
    const handLow = {
      x: (handTop.x + brush.x) / 2 + 8 * u * flip,
      y: (handTop.y + brush.y) / 2,
    };
    drawBroom(g, handTop.x, handTop.y, brush.x, brush.y,
      u, o.team, swing * 0.004);
    limb(g, shoulder.x + 18 * u * flip, shoulder.y + 4 * u,
      handTop.x, handTop.y, 14 * u, sleeve);
    limb(g, shoulder.x - 14 * u * flip, shoulder.y + 8 * u,
      handLow.x, handLow.y, 14 * u, team.dark);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(handTop.x, handTop.y, 8 * u, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(handLow.x, handLow.y, 8 * u, 0, Math.PI * 2);
    g.fill();
    if (o.spray) iceSpray(g, brush.x, brush.y, u, t, o.seed ?? 5);
  } else if (o.pose === 'skip') {
    // One arm points up the sheet at the stone; the other plants
    // the broom.
    const point = {
      x: shoulder.x - 74 * u * flip,
      y: shoulder.y - 26 * u,
    };
    limb(g, shoulder.x - 20 * u * flip, shoulder.y + 2 * u,
      point.x, point.y, 15 * u, sleeve);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(point.x, point.y, 9 * u, 0, Math.PI * 2);
    g.fill();
    limb(g, point.x, point.y, point.x - 16 * u * flip,
      point.y - 6 * u, 6 * u, skin);
    const brush = { x: feet.x + 58 * u * flip, y: feet.y + 8 * u };
    const hand = { x: shoulder.x + 34 * u * flip, y: shoulder.y + 30 * u };
    drawBroom(g, hand.x, hand.y, brush.x, brush.y, u, o.team, 0.2 * flip);
    limb(g, shoulder.x + 20 * u * flip, shoulder.y + 4 * u,
      hand.x, hand.y, 15 * u, team.dark);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(hand.x, hand.y, 9 * u, 0, Math.PI * 2);
    g.fill();
  } else {
    const brush = { x: feet.x + 52 * u * flip, y: feet.y + 6 * u };
    const hand = { x: shoulder.x + 30 * u * flip, y: shoulder.y + 44 * u };
    drawBroom(g, hand.x, hand.y, brush.x, brush.y, u, o.team, 0.15 * flip);
    limb(g, shoulder.x + 20 * u * flip, shoulder.y + 4 * u,
      hand.x, hand.y, 14 * u, sleeve);
    const hipHand = { x: hip.x - 30 * u * flip, y: hip.y - 6 * u };
    limb(g, shoulder.x - 20 * u * flip, shoulder.y + 4 * u,
      hipHand.x, hipHand.y, 14 * u, team.dark);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(hand.x, hand.y, 8 * u, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(hipHand.x, hipHand.y, 8 * u, 0, Math.PI * 2);
    g.fill();
  }

  drawHead(g, head.x, head.y, 19 * u, skin, o.hair ?? HAIR[0], {
    shout: o.pose === 'skip',
    look: o.look ?? -flip * 0.6,
    cap: team.dark,
    ponytail: o.ponytail,
  });
  return { head, feet, u };
}

// ------------------------------------------------------ broadcast HUD
//
// Top: end-by-end scoreboard with hammer and stones left. LIVE
// tag. Lower-third: "LAST STONE · END 8". Two outcome labels
// computed by simulating both branches of the stone in flight. A
// large "FROM ABOVE" inset re-draws the same state top-down.

function stonesLeftPips(g, x, y, team, left) {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i < left ? TEAMS[team].light : 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.arc(x + i * 15, y, 5.5, 0, Math.PI * 2);
    g.fill();
  }
}

export function drawScoreboard(g, m, opts = {}) {
  const x = 16;
  const y = 12;
  const w = 652;
  const h = 136;
  g.fillStyle = NAVY;
  rr(g, x, y, w, h, 12);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 2;
  rr(g, x, y, w, h, 12);
  g.stroke();
  text(g, 'GROOVEWRIGHT', x + 16, y + 20, 21, GOLD_HI, 900);
  text(g, `END ${Math.min(m.end, m.endsTotal)}/${m.endsTotal}`,
    x + w - 16, y + 20, 18, '#ffffff', 900, 'right');
  const gridX = x + 206;
  const colW = 38;
  for (let e = 0; e < m.endsTotal; e++) {
    text(g, String(e + 1), gridX + e * colW + colW / 2, y + 20, 16,
      e + 1 === m.end ? GOLD : 'rgba(255,255,255,0.55)', 900, 'center');
  }
  text(g, 'TOT', gridX + m.endsTotal * colW + 30, y + 20, 16,
    '#ffffff', 900, 'center');
  const rows = [
    { team: 'red', yy: y + 56 },
    { team: 'blue', yy: y + 92 },
  ];
  for (const row of rows) {
    const team = TEAMS[row.team];
    g.fillStyle = team.main;
    rr(g, x + 14, row.yy - 15, 10, 30, 3);
    g.fill();
    text(g, NAMES[row.team], x + 32, row.yy, 26, '#ffffff', 900);
    if (m.hammer === row.team) {
      g.fillStyle = GOLD;
      rr(g, x + 124, row.yy - 13, 62, 26, 7);
      g.fill();
      text(g, 'HAMMER', x + 155, row.yy + 1, 14, '#1a1200', 900, 'center');
    }
    for (let e = 0; e < m.endsTotal; e++) {
      const scored = m.endScores[e];
      const val = scored ? String(scored[row.team])
        : (e + 1 === m.end ? '·' : '–');
      text(g, val, gridX + e * colW + colW / 2, row.yy, 24,
        e + 1 === m.end ? GOLD_HI : '#dbeafe', 900, 'center');
    }
    text(g, String(m.score[row.team]),
      gridX + m.endsTotal * colW + 30, row.yy, 34, '#ffffff', 900, 'center');
  }
  text(g, 'STONES LEFT', x + 16, y + h - 14, 15,
    'rgba(255,255,255,0.75)', 800);
  stonesLeftPips(g, x + 122, y + h - 14, 'red', 8 - m.thrown.red);
  text(g, NAMES.red, x + 122 + 8 * 15 + 8, y + h - 14, 15, '#ff9d8f', 900);
  stonesLeftPips(g, x + 336, y + h - 14, 'blue', 8 - m.thrown.blue);
  text(g, NAMES.blue, x + 336 + 8 * 15 + 8, y + h - 14, 15, '#9db9ff', 900);
  if (opts.hammerNote) {
    text(g, opts.hammerNote, x + w - 16, y + h - 14, 15,
      GOLD_HI, 800, 'right');
  }
}

export function drawLiveTag(g, t) {
  const x = W - 178;
  const y = 14;
  g.fillStyle = '#d92b2b';
  rr(g, x, y, 160, 52, 10);
  g.fill();
  const pulse = 0.55 + 0.45 * Math.sin(t * 4);
  g.fillStyle = `rgba(255,255,255,${pulse})`;
  g.beginPath();
  g.arc(x + 30, y + 26, 10, 0, Math.PI * 2);
  g.fill();
  text(g, 'LIVE', x + 52, y + 27, 34, '#ffffff', 900);
}

// Mini top-down of the exact same state. The world window covers
// hack to back line and the full sheet width, so house, every
// stone, both grooves and the predicted path all appear, matching
// the main view.
export function drawInset(g, scene, rect) {
  const { x, y, w, h } = rect;
  g.fillStyle = NAVY;
  rr(g, x - 6, y - 34, w + 12, h + 42, 12);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 2;
  rr(g, x - 6, y - 34, w + 12, h + 42, 12);
  g.stroke();
  text(g, 'FROM ABOVE', x + 6, y - 17, 20, GOLD_HI, 900);
  text(g, 'same state', x + w - 6, y - 17, 15,
    'rgba(255,255,255,0.8)', 700, 'right');
  drawTopDownSheet(g, scene, rect, { mini: true });
}

const WORLD_WIN = { x0: 90, x1: 1260, y0: 110, y1: 726 };

function topMap(rect) {
  const sx = rect.w / (WORLD_WIN.x1 - WORLD_WIN.x0);
  const sy = rect.h / (WORLD_WIN.y1 - WORLD_WIN.y0);
  const s = Math.min(sx, sy);
  const ox = rect.x + (rect.w - (WORLD_WIN.x1 - WORLD_WIN.x0) * s) / 2;
  const oy = rect.y + (rect.h - (WORLD_WIN.y1 - WORLD_WIN.y0) * s) / 2;
  return {
    s,
    pt: (wx, wy) => ({
      x: ox + (wx - WORLD_WIN.x0) * s,
      y: oy + (wy - WORLD_WIN.y0) * s,
    }),
  };
}

function drawTopDownSheet(g, scene, rect, opts = {}) {
  const map = topMap(rect);
  const a = map.pt(SHEET.x, SHEET.y);
  const b = map.pt(SHEET.x + SHEET.w, SHEET.y + SHEET.h);
  const ice = g.createLinearGradient(a.x, a.y, b.x, b.y);
  ice.addColorStop(0, '#dff2ff');
  ice.addColorStop(1, '#ffffff');
  g.fillStyle = ice;
  rr(g, a.x, a.y, b.x - a.x, b.y - a.y, 10 * map.s + 4);
  g.fill();
  g.strokeStyle = '#2c6fb8';
  g.lineWidth = Math.max(2, 5 * map.s);
  rr(g, a.x, a.y, b.x - a.x, b.y - a.y, 10 * map.s + 4);
  g.stroke();

  // Centre + hog + back lines.
  line(g, [map.pt(90, HOUSE.y), map.pt(1250, HOUSE.y)],
    'rgba(44,111,184,0.45)', Math.max(1.5, 4 * map.s));
  line(g, [map.pt(HOG_X, SHEET.y), map.pt(HOG_X, SHEET.y + SHEET.h)],
    '#d92b2b', Math.max(2, 6 * map.s));
  line(g, [map.pt(BACK_X, SHEET.y), map.pt(BACK_X, SHEET.y + SHEET.h)],
    '#2456d6', Math.max(2, 6 * map.s));

  // House rings.
  const hc = map.pt(HOUSE.x, HOUSE.y);
  for (const [r, color] of [[HOUSE.r12, '#2456d6'], [HOUSE.r8, '#ffffff'],
    [HOUSE.r4, '#d92b2b'], [HOUSE.button, '#ffffff']]) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(hc.x, hc.y, r * map.s, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(10,30,60,0.3)';
    g.lineWidth = 1.5;
    g.stroke();
  }

  // Grooves: thick gold, the road itself, at true width.
  for (const group of grooveGroups(scene.grooves)) {
    const pts = group.pts.map((p) => map.pt(p.x, p.y));
    line(g, pts, group.team === 'red' ? GOLD_DEEP : '#6e5a26',
      Math.max(5, 68 * map.s));
    line(g, pts, group.team === 'red' ? GOLD : '#c8a24a',
      Math.max(4, 56 * map.s));
    line(g, pts, GOLD_HI, Math.max(1.5, 10 * map.s));
  }

  // Brush trail of the stone in flight + no-groove ghost.
  if (scene.trail && scene.trail.length > 1) {
    line(g, scene.trail.map((p) => map.pt(p.x, p.y)),
      'rgba(217,43,43,0.75)', Math.max(2, 7 * map.s));
  }
  if (scene.ghost && scene.ghost.length > 1) {
    line(g, scene.ghost.map((p) => map.pt(p.x, p.y)),
      'rgba(90,110,140,0.8)', Math.max(1.5, 4 * map.s), [8, 7]);
  }

  // Predicted path from the branch simulation.
  if (scene.predicted && scene.predicted.length > 1) {
    line(g, scene.predicted.map((p) => map.pt(p.x, p.y)),
      '#0d2c52', Math.max(2, 6 * map.s), [12, 8]);
    const end = scene.predicted[scene.predicted.length - 1];
    const ec = map.pt(end.x, end.y);
    g.strokeStyle = '#0d2c52';
    g.lineWidth = Math.max(2, 4 * map.s);
    g.beginPath();
    g.arc(ec.x, ec.y, Math.max(8, 34 * map.s), 0, Math.PI * 2);
    g.stroke();
  }

  // Stones, same realistic proportion as the broadcast camera.
  const sorted = [...scene.stones].filter((s) => !s.dead)
    .sort((p, q) => p.x - q.x);
  for (const s of sorted) {
    const c = map.pt(s.x, s.y);
    const r = Math.max(opts.mini ? 5 : 11, 21 * map.s);
    g.fillStyle = 'rgba(30,70,120,0.3)';
    g.beginPath();
    g.ellipse(c.x + r * 0.2, c.y + r * 0.35, r, r * 0.45,
      0, 0, Math.PI * 2);
    g.fill();
    const grad = g.createRadialGradient(
      c.x - r * 0.35, c.y - r * 0.4, r * 0.15, c.x, c.y, r);
    grad.addColorStop(0, '#c3cedb');
    grad.addColorStop(1, '#4a5560');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(c.x, c.y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = TEAMS[s.team].main;
    g.lineWidth = Math.max(2.5, r * 0.34);
    g.beginPath();
    g.arc(c.x, c.y, r * 0.72, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = TEAMS[s.team].dark;
    g.lineWidth = Math.max(2, r * 0.22);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(c.x - r * 0.45, c.y);
    g.quadraticCurveTo(c.x, c.y - r * 0.75, c.x + r * 0.45, c.y);
    g.stroke();
    if (scene.hero && s === scene.hero) {
      g.strokeStyle = GOLD;
      g.lineWidth = Math.max(2.5, 5 * map.s);
      g.beginPath();
      g.arc(c.x, c.y, r * 1.45, 0, Math.PI * 2);
      g.stroke();
    }
  }
  return map;
}

// Lower-third + the two computed outcome labels.
export function drawLowerThird(g, scene) {
  const m = scene.m;
  const thrown = m.thrown.red + m.thrown.blue;
  const label = scene.lowerThird
    ?? (thrown >= 15 ? `LAST STONE · END ${m.end}`
      : `END ${m.end} · STONE ${thrown + 1} OF 16`);
  const x = 18;
  const y = H - 168;
  g.fillStyle = '#d92b2b';
  rr(g, x, y, 14, 62, 4);
  g.fill();
  g.fillStyle = NAVY;
  rr(g, x + 14, y, 470, 62, 8);
  g.fill();
  text(g, label, x + 34, y + 24, 31, '#ffffff', 900);
  text(g, scene.sub
    ?? `${NAMES.red} ${m.score.red}–${m.score.blue} ${NAMES.blue} · hammer ${NAMES[m.hammer]}`,
  x + 34, y + 48, 18, GOLD_HI, 800);
  if (!scene.branches) return;
  const bx = 18;
  const by = H - 96;
  const boxes = [
    { head: 'LEAVE IT', body: scene.branches.leave, color: '#2456d6', x: bx },
    {
      head: 'SWEEP IT',
      body: scene.branches.sweep,
      color: '#d92b2b',
      x: bx + 392,
    },
  ];
  for (const box of boxes) {
    g.fillStyle = NAVY2;
    rr(g, box.x, by, 380, 78, 12);
    g.fill();
    g.strokeStyle = box.color;
    g.lineWidth = 4;
    rr(g, box.x, by, 380, 78, 12);
    g.stroke();
    text(g, box.head, box.x + 20, by + 24, 25,
      box.color === '#d92b2b' ? '#ff9d8f' : '#9db9ff', 900);
    text(g, box.body, box.x + 20, by + 56, 25, '#ffffff', 900);
  }
}

export function drawCaptionBar(g, str, hot = false) {
  if (!str) return;
  g.font = `900 30px ${FONT}`;
  const w = Math.min(900, g.measureText(str).width + 56);
  const x = (W - w) / 2;
  const y = 158;
  g.fillStyle = hot ? 'rgba(160,18,18,0.94)' : NAVY;
  rr(g, x, y, w, 52, 12);
  g.fill();
  g.strokeStyle = GOLD;
  g.lineWidth = 3;
  rr(g, x, y, w, 52, 12);
  g.stroke();
  text(g, str, W / 2, y + 27, 30, '#ffffff', 900, 'center');
}

// --------------------------------------------------------- the scene
//
// drawBroadcast(scene) is the cover camera. Painter's order
// follows depth: stands, ice, boards, groove, then stones and
// players sorted by world y (far side first), then broadcast
// graphics on top. The sweepers stand either side of the hero
// stone wherever the simulation has it; the skip crouches in the
// foreground right of the house; opponents wait at the far side.
// Nothing is placed by hand for a screenshot — move the stone and
// the whole cast follows it.

function castFor(scene) {
  const hero = scene.hero;
  const heroTeam = hero ? hero.team : scene.m.hammer;
  const otherTeam = heroTeam === 'red' ? 'blue' : 'red';
  const cast = [];
  if (hero) {
    cast.push({
      x: hero.x - 34, y: hero.y - 122, team: heroTeam, pose: 'sweep',
      flip: 1, phase: 0, seed: 11, spray: scene.sweeping !== false,
      skin: SKIN[1], hair: HAIR[0], number: 2, look: 0.7, size: 1.06,
    });
    cast.push({
      x: hero.x + 30, y: hero.y + 126, team: heroTeam, pose: 'sweep',
      flip: 1, phase: 2.4, seed: 23, spray: scene.sweeping !== false,
      skin: SKIN[3], hair: HAIR[4], number: 3, look: 0.7, size: 1.06,
    });
  }
  // Skip of the throwing team, crouched foreground right of the
  // house, shouting back up the groove at the sweepers.
  cast.push({
    x: 1072, y: 652, team: heroTeam, pose: 'skip', flip: 1, phase: 1,
    skin: SKIN[0], hair: HAIR[2], number: 4,
    ponytail: heroTeam === 'red', look: -0.9, size: 1.05,
  });
  // Opponents waiting at the far side, brooms resting, watching.
  cast.push({
    x: 648, y: 196, team: otherTeam, pose: 'wait', flip: 1, phase: 3,
    size: 0.96, skin: SKIN[2], hair: HAIR[1], number: 2, look: 0.8,
  });
  cast.push({
    x: 736, y: 184, team: otherTeam, pose: 'wait', flip: 1, phase: 4.2,
    size: 0.96, skin: SKIN[4], hair: HAIR[3], number: 4, look: 0.8,
  });
  cast.push({
    x: 562, y: 214, team: otherTeam, pose: 'wait', flip: 1, phase: 5.1,
    size: 0.96, skin: SKIN[1], hair: HAIR[5], number: 3, look: 0.8,
  });
  return cast;
}

export function drawBroadcast(g, scene) {
  const t = scene.t ?? 0;
  const heroTeam = scene.hero ? scene.hero.team : scene.m.hammer;
  drawStands(g, t);
  drawIce(g, t);
  drawBoards(g);
  drawGroovesBroadcast(g, scene.grooves, t, heroTeam);
  if (scene.ghost && scene.ghost.length > 1) {
    drawPathBroadcast(g, scene.ghost, 'rgba(90,110,140,0.75)', 4, [10, 9]);
  }
  if (scene.trail && scene.trail.length > 1) {
    drawPathBroadcast(g, scene.trail, 'rgba(217,43,43,0.55)', 6);
  }
  drawPredicted(g, scene.predicted);
  if (scene.struck && scene.struck.trail
    && scene.struck.trail.length > 1) {
    drawPathBroadcast(g, scene.struck.trail, 'rgba(36,86,214,0.8)', 6);
  }

  // Depth-sorted actors + stones: far side first, foreground last.
  // No centreline is repainted over the stones: the channel itself
  // is thick enough to read at 768px.
  const drawables = [];
  for (const person of castFor(scene)) {
    drawables.push({
      y: person.y,
      draw: () => drawPersonBroadcast(g, { ...person, t }),
    });
  }
  const counting = scene.counting ?? new Set();
  for (const s of scene.stones) {
    if (s.dead) continue;
    drawables.push({
      y: s.y,
      draw: () => drawStoneBroadcast(g, s, {
        hero: scene.hero === s,
        counting: counting.has(`${s.x.toFixed(1)},${s.y.toFixed(1)}`),
      }),
    });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawPredicted(g, scene.predicted);

  // Skip's shout, anchored to the foreground skip.
  if (scene.hero) {
    const skip = P(1072, 652);
    const bx = skip.x - 392;
    const by = skip.y - 292;
    g.fillStyle = '#ffffff';
    rr(g, bx, by, 236, 56, 14);
    g.fill();
    g.beginPath();
    g.moveTo(bx + 196, by + 52);
    g.lineTo(bx + 228, by + 52);
    g.lineTo(bx + 214, by + 82);
    g.closePath();
    g.fill();
    text(g, scene.shout ?? 'HURRY HARD!', bx + 118, by + 29, 32,
      '#a01212', 900, 'center');
  }

  drawScoreboard(g, scene.m);
  drawLiveTag(g, t);
  drawInset(g, scene, { x: W - 334, y: 124, w: 316, h: 184 });
  drawLowerThird(g, scene);
  if (scene.caption) drawCaptionBar(g, scene.caption, scene.captionHot);
  drawViewSwitch(g, 'broadcast');
}

export function drawViewSwitch(g, view) {
  const x = W - 356;
  const y = H - 58;
  g.fillStyle = NAVY;
  rr(g, x, y, 338, 44, 10);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 2;
  rr(g, x, y, 338, 44, 10);
  g.stroke();
  const half = 169;
  g.fillStyle = view === 'broadcast' ? '#d92b2b' : 'rgba(255,255,255,0.12)';
  rr(g, x + 4, y + 4, half - 8, 36, 8);
  g.fill();
  g.fillStyle = view === 'top' ? '#d92b2b' : 'rgba(255,255,255,0.12)';
  rr(g, x + half + 4, y + 4, half - 8, 36, 8);
  g.fill();
  text(g, '📺 BROADCAST', x + half / 2, y + 23, 19, '#ffffff', 900, 'center');
  text(g, 'FROM ABOVE (V)', x + half + half / 2, y + 23, 19,
    '#ffffff', 900, 'center');
}

// Full top-down: the required sheet view, same state, labelled
// cast markers and the same broadcast graphics, so it reads as
// one show with the broadcast camera.
export function drawTopDown(g, scene) {
  const t = scene.t ?? 0;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1830');
  bg.addColorStop(1, '#16305a');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // Crowd strip along the top.
  for (const p of CROWD) {
    if (p.y > 150) continue;
    g.fillStyle = p.coat;
    g.beginPath();
    g.arc(p.x, p.y * 0.55 + 6, p.r * 0.8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.skin;
    g.beginPath();
    g.arc(p.x, p.y * 0.55 - 2, p.r * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  const rect = { x: 24, y: 148, w: W - 48, h: 452 };
  const map = drawTopDownSheet(g, scene, rect, {});

  // Both teams on the sheet: sweepers by the hero, skip at the
  // house, opponents along the side — labelled for 768px.
  const hero = scene.hero;
  const heroTeam = hero ? hero.team : scene.m.hammer;
  const otherTeam = heroTeam === 'red' ? 'blue' : 'red';
  const markers = [];
  if (hero) {
    markers.push({
      x: hero.x + 30, y: hero.y - 80, team: heroTeam, label: 'SWEEP',
    });
    markers.push({
      x: hero.x + 30, y: hero.y + 84, team: heroTeam, label: 'SWEEP',
    });
  }
  markers.push({
    x: 1046, y: 618, team: heroTeam, label: `${NAMES[heroTeam]} SKIP`,
  });
  markers.push({ x: 742, y: 192, team: otherTeam, label: NAMES[otherTeam] });
  markers.push({ x: 820, y: 180, team: otherTeam, label: NAMES[otherTeam] });
  for (const mk of markers) {
    const c = map.pt(mk.x, mk.y);
    g.fillStyle = TEAMS[mk.team].main;
    g.beginPath();
    g.arc(c.x, c.y, 15, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = SKIN[1];
    g.beginPath();
    g.arc(c.x, c.y - 4, 7, 0, Math.PI * 2);
    g.fill();
    limb(g, c.x + 8, c.y + 6, c.x + 30, c.y + 20, 4, '#8a5a2e');
    text(g, mk.label, c.x, c.y + 30, 15, '#0d2c52', 900, 'center');
  }

  drawScoreboard(g, scene.m);
  drawLiveTag(g, t);
  drawLowerThird(g, scene);
  if (scene.caption) drawCaptionBar(g, scene.caption, scene.captionHot);
  drawViewSwitch(g, 'top');
}

// ------------------------------------------------- menu / live extras

export function drawMenuBroadcast(g, modes, skips, selMode, selSkip, t) {
  drawStands(g, t);
  drawIce(g, t);
  drawBoards(g);
  // A hero groove sweeping across the ice behind the menu card.
  const demo = [];
  for (let i = 0; i <= 40; i++) {
    const x = 220 + i * 24;
    demo.push({
      x,
      y: 470 - Math.sin(i / 40 * Math.PI) * 90,
      dx: 1,
      dy: 0,
      team: 'red',
      src: 99,
    });
  }
  drawGrooveRibbon(g, { team: 'red', pts: demo }, t);
  drawStoneBroadcast(g, { team: 'red', x: 760, y: 392 }, { hero: true });
  drawPersonBroadcast(g, {
    x: 800, y: 320, team: 'red', pose: 'sweep', flip: 1, t,
    spray: true, skin: SKIN[1], hair: HAIR[0], number: 2, seed: 7,
  });
  drawPersonBroadcast(g, {
    x: 1046, y: 618, team: 'red', pose: 'skip', flip: 1, t,
    skin: SKIN[0], hair: HAIR[2], number: 4, ponytail: true,
  });

  g.fillStyle = 'rgba(7,18,38,0.88)';
  rr(g, 56, 120, 560, 500, 18);
  g.fill();
  g.strokeStyle = GOLD;
  g.lineWidth = 3;
  rr(g, 56, 120, 560, 500, 18);
  g.stroke();
  text(g, 'GROOVEWRIGHT', 88, 168, 54, '#ffffff', 900);
  text(g, 'Sweep a gold groove into the ice.', 88, 208, 24, GOLD_HI, 800);
  text(g, 'Later stones ride it — yours and theirs.', 88, 238, 24,
    '#dbeafe', 700);
  modes.forEach((mode, i) => {
    const y = 282 + i * 58;
    g.fillStyle = i === selMode ? '#d92b2b' : 'rgba(255,255,255,0.10)';
    rr(g, 88, y, 496, 48, 10);
    g.fill();
    text(g, `${i + 1}  ${mode.name}`, 108, y + 25, 26, '#ffffff', 900);
    text(g, mode.blurb, 108 + 190, y + 25, 18,
      'rgba(255,255,255,0.85)', 700);
  });
  text(g, 'CPU SKIP', 88, 478, 18, GOLD_HI, 900);
  skips.forEach((skip, i) => {
    const x = 88 + i * 168;
    g.fillStyle = i === selSkip ? '#2456d6' : 'rgba(255,255,255,0.10)';
    rr(g, x, 496, 156, 62, 10);
    g.fill();
    text(g, skip.name, x + 78, 518, 19, '#ffffff', 900, 'center');
    text(g, skip.style, x + 78, 542, 14,
      'rgba(255,255,255,0.85)', 700, 'center');
  });
  text(g, 'ENTER throw · P 24 puzzles · hold SPACE sweep/carve · V camera',
    88, 592, 19, '#ffffff', 800);
  drawLiveTag(g, t);
}

export function drawBannerBroadcast(g, title, lines, team = 'red') {
  g.fillStyle = 'rgba(7,18,38,0.82)';
  rr(g, 90, 190, 560, 250, 18);
  g.fill();
  g.strokeStyle = TEAMS[team].main;
  g.lineWidth = 5;
  rr(g, 90, 190, 560, 250, 18);
  g.stroke();
  text(g, title, 370, 258, 64, '#ffffff', 900, 'center');
  lines.forEach((ln, i) => {
    text(g, ln, 370, 322 + i * 40, 27, GOLD_HI, 800, 'center');
  });
}

export function drawAimBroadcast(g, aim, power, spin, team, view) {
  void team;
  if (view === 'top') {
    const map = topMap({ x: 24, y: 148, w: W - 48, h: 452 });
    const from = map.pt(HACK.x, HACK.y);
    const to = map.pt(aim.x, aim.y);
    line(g, [from, to], 'rgba(255,255,255,0.9)', 4, [12, 9]);
    g.strokeStyle = GOLD;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(to.x, to.y, 22, 0, Math.PI * 2);
    g.stroke();
  } else {
    const from = P(HACK.x, HACK.y, 10);
    const to = P(aim.x, aim.y, 4);
    line(g, [from, to], 'rgba(255,255,255,0.9)', 4, [12, 9]);
    g.strokeStyle = GOLD;
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(to.x, to.y, Math.max(18, 44 * to.s),
      Math.max(8, 19 * to.s), 0, 0, Math.PI * 2);
    g.stroke();
  }
  // Power meter, broadcast style.
  const x = 18;
  const y = H - 250;
  g.fillStyle = NAVY;
  rr(g, x, y, 300, 64, 12);
  g.fill();
  text(g, `WEIGHT ${Math.round(power)}`, x + 18, y + 20, 20, '#ffffff', 900);
  text(g, spin > 0 ? 'HANDLE ↷' : spin < 0 ? 'HANDLE ↶' : 'HANDLE —',
    x + 282, y + 20, 18, GOLD_HI, 900, 'right');
  g.fillStyle = 'rgba(255,255,255,0.18)';
  rr(g, x + 18, y + 38, 264, 14, 7);
  g.fill();
  g.fillStyle = power > 82 ? '#d92b2b' : GOLD;
  rr(g, x + 18, y + 38, 264 * clamp(power, 0, 100) / 100, 14, 7);
  g.fill();
}

export function drawHintBroadcast(g, str) {
  if (!str) return;
  g.font = `800 20px ${FONT}`;
  const w = g.measureText(str).width + 44;
  g.fillStyle = NAVY;
  rr(g, (W - w) / 2, H - 52, w, 40, 10);
  g.fill();
  text(g, str, W / 2, H - 31, 20, '#ffffff', 800, 'center');
}

export function drawCharges(g, m) {
  const x = W - 356;
  const y = H - 118;
  g.fillStyle = NAVY;
  rr(g, x, y, 338, 48, 10);
  g.fill();
  text(g, 'CARVE CHARGES', x + 16, y + 25, 17,
    'rgba(255,255,255,0.85)', 900);
  for (const [team, dx] of [['red', 170], ['blue', 248]]) {
    text(g, NAMES[team], x + dx, y + 25, 17, TEAMS[team].light, 900);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i < m.charges[team] ? GOLD : 'rgba(255,255,255,0.18)';
      g.beginPath();
      g.arc(x + dx + 62 + i * 18, y + 24, 7, 0, Math.PI * 2);
      g.fill();
    }
  }
}
