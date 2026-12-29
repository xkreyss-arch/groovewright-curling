// Rendering: pebbled ice sheet from above, painted house, big glossy
// granite stones, the glowing gold groove ribbon, brush, aim line, the
// dashed straight-throw ghost, scoreboard, menu and banners.
import { W, H, SHEET, HOUSE, HACK, HOG_X, BACK_X, STONE_R, TEAMS, CARVE_CHARGES, GROOVE_RADIUS, makeRng, clamp } from './config.js';
import { stonesLeft, MODES, SKIPS } from './rules.js';

let iceCache = null;
function iceTexture() {
  if (iceCache) return iceCache;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rng = makeRng(20261229);
  const grad = g.createLinearGradient(0, SHEET.y, 0, SHEET.y + SHEET.h);
  grad.addColorStop(0, '#eef6fc'); grad.addColorStop(0.4, '#d7e9f6');
  grad.addColorStop(0.78, '#b9d4ea'); grad.addColorStop(1, '#9dbfdd');
  g.fillStyle = grad; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  // Arena light pools: the glossy sheet mirrors the lamps overhead —
  // a bright pool over the house end, a cooler one at the hack end.
  for (const [cx, cy, r, alpha] of [[HOUSE.x, HOUSE.y - 40, 430, 0.34],
                                    [330, 330, 360, 0.22], [700, 620, 380, 0.13]]) {
    const pool = g.createRadialGradient(cx, cy, 10, cx, cy, r);
    pool.addColorStop(0, `rgba(255,255,255,${alpha})`);
    pool.addColorStop(0.55, `rgba(255,255,255,${alpha * 0.35})`);
    pool.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = pool; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  }
  // Arena light sheen: two soft diagonal bands across the ice.
  for (const [off, alpha] of [[-260, 0.42], [340, 0.30]]) {
    const sheen = g.createLinearGradient(SHEET.x + off, SHEET.y, SHEET.x + off + 520, SHEET.y + SHEET.h);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sheen; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  }
  // Cool depth toward the far boards.
  const depth = g.createLinearGradient(SHEET.x, 0, SHEET.x + SHEET.w, 0);
  depth.addColorStop(0, 'rgba(70,120,165,.14)'); depth.addColorStop(0.35, 'rgba(70,120,165,0)');
  depth.addColorStop(1, 'rgba(70,120,165,.10)');
  g.fillStyle = depth; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  // Edge vignette: ice darkens toward the boards, so the sheet reads
  // as a lit surface inside a dark arena, not a flat diagram panel.
  const vig = g.createRadialGradient(640, 400, 320, 640, 426, 820);
  vig.addColorStop(0, 'rgba(18,52,86,0)'); vig.addColorStop(0.72, 'rgba(18,52,86,.05)');
  vig.addColorStop(1, 'rgba(12,38,66,.30)');
  g.fillStyle = vig; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  // Long lamp reflections streaking down the gloss.
  for (const [x, w, alpha] of [[300, 90, 0.16], [640, 130, 0.12], [1010, 100, 0.17]]) {
    const streak = g.createLinearGradient(x - w, 0, x + w, 0);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    streak.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = streak; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  }
  for (let i = 0; i < 9000; i++) {                       // pebble: frozen droplets
    const x = SHEET.x + rng() * SHEET.w, y = SHEET.y + rng() * SHEET.h;
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(150,185,215,.35)';
    g.beginPath(); g.arc(x, y, 0.8 + rng() * 1.7, 0, 7); g.fill();
  }
  for (let i = 0; i < 46; i++) {                         // skate scratches
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1;
    const x = SHEET.x + rng() * SHEET.w, y = SHEET.y + rng() * SHEET.h;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 + rng() * 130, y + (rng() - 0.5) * 22); g.stroke();
  }
  iceCache = c; return c;
}
function ring(g, r, fill) {
  g.fillStyle = fill; g.beginPath(); g.arc(HOUSE.x, HOUSE.y, r, 0, 7); g.fill();
}
export function drawSheet(g) {
  // Dark arena around the sheet: near-black blue surround, panelled
  // boards hugging the ice on both sides and below, warm lamps
  // glowing along the boards — the sheet is the lit stage.
  const arena = g.createRadialGradient(640, 380, 200, 640, 420, 900);
  arena.addColorStop(0, '#16324c'); arena.addColorStop(0.55, '#0d2236');
  arena.addColorStop(1, '#050f1a');
  g.fillStyle = arena; g.fillRect(0, 0, W, H);
  for (const bx of [14, W - 50]) {                    // side boards
    const board = g.createLinearGradient(bx, 0, bx + 36, 0);
    board.addColorStop(0, '#081826'); board.addColorStop(0.7, '#14304a');
    board.addColorStop(1, '#1d4566');
    g.fillStyle = board; g.fillRect(bx, SHEET.y - 6, 36, SHEET.h + 12);
    g.fillStyle = 'rgba(160,205,240,.5)';             // lit top edge
    g.fillRect(bx + (bx < 640 ? 34 : 0), SHEET.y - 6, 2, SHEET.h + 12);
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2;   // panel seams
    for (let y = SHEET.y + 64; y < SHEET.y + SHEET.h; y += 72) {
      g.beginPath(); g.moveTo(bx + 3, y); g.lineTo(bx + 33, y); g.stroke();
    }
    for (let y = SHEET.y + 44; y < SHEET.y + SHEET.h - 20; y += 108) {
      const lx = bx + 18;                              // arena lamps
      const halo = g.createRadialGradient(lx, y, 1, lx, y, 20);
      halo.addColorStop(0, 'rgba(255,226,160,.55)');
      halo.addColorStop(0.3, 'rgba(255,205,110,.20)');
      halo.addColorStop(1, 'rgba(255,205,110,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(lx, y, 20, 0, 7); g.fill();
      g.fillStyle = '#fff3d6'; g.beginPath(); g.arc(lx, y, 3.5, 0, 7); g.fill();
    }
  }
  const foot = g.createLinearGradient(0, SHEET.y + SHEET.h, 0, H);  // foot board
  foot.addColorStop(0, '#1d4566'); foot.addColorStop(0.25, '#102a42');
  foot.addColorStop(1, '#050f1a');
  g.fillStyle = foot; g.fillRect(14, SHEET.y + SHEET.h, W - 28, H - SHEET.y - SHEET.h);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 30; g.shadowOffsetY = 10;
  g.fillStyle = '#dcecf6'; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  g.restore();
  g.drawImage(iceTexture(), 0, 0);
  // House rings: 12ft blue, 8ft white, 4ft red, button.
  ring(g, HOUSE.r12, '#2b5fc7'); ring(g, HOUSE.r8, '#f4f9fc');
  ring(g, HOUSE.r4, '#d92b2b'); ring(g, HOUSE.button, '#f4f9fc');
  g.strokeStyle = 'rgba(20,50,80,.55)'; g.lineWidth = 2;
  for (const r of [HOUSE.r12, HOUSE.r8, HOUSE.r4]) { g.beginPath(); g.arc(HOUSE.x, HOUSE.y, r, 0, 7); g.stroke(); }
  // Painted rings under ice: gloss arc + soft inner shadow for depth.
  g.save(); g.beginPath(); g.arc(HOUSE.x, HOUSE.y, HOUSE.r12, 0, 7); g.clip();
  const gloss = g.createLinearGradient(HOUSE.x - HOUSE.r12, HOUSE.y - HOUSE.r12, HOUSE.x + HOUSE.r12, HOUSE.y + HOUSE.r12);
  gloss.addColorStop(0, 'rgba(255,255,255,.34)'); gloss.addColorStop(0.42, 'rgba(255,255,255,.04)');
  gloss.addColorStop(0.75, 'rgba(10,40,80,.10)'); gloss.addColorStop(1, 'rgba(10,40,80,.20)');
  g.fillStyle = gloss; g.fillRect(HOUSE.x - HOUSE.r12, HOUSE.y - HOUSE.r12, HOUSE.r12 * 2, HOUSE.r12 * 2);
  g.restore();
  // Painted-under-ice bevel: light catches each ring's upper-left rim,
  // shadow pools along the lower-right — rings sit IN the ice.
  for (const r of [HOUSE.r12, HOUSE.r8, HOUSE.r4, HOUSE.button]) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3;
    g.beginPath(); g.arc(HOUSE.x, HOUSE.y, r - 2, Math.PI * 0.95, Math.PI * 1.62); g.stroke();
    g.strokeStyle = 'rgba(8,30,58,.35)';
    g.beginPath(); g.arc(HOUSE.x, HOUSE.y, r - 2, Math.PI * 0.08, Math.PI * 0.62); g.stroke();
  }
  // Lines: centre, tee, hog, back, hack.
  g.strokeStyle = 'rgba(30,70,110,.5)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(SHEET.x, HOUSE.y); g.lineTo(SHEET.x + SHEET.w, HOUSE.y); g.stroke();
  g.beginPath(); g.moveTo(HOUSE.x, SHEET.y); g.lineTo(HOUSE.x, SHEET.y + SHEET.h); g.stroke();
  g.strokeStyle = '#c22'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(HOG_X, SHEET.y); g.lineTo(HOG_X, SHEET.y + SHEET.h); g.stroke();
  g.strokeStyle = 'rgba(30,70,110,.7)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(BACK_X, SHEET.y); g.lineTo(BACK_X, SHEET.y + SHEET.h); g.stroke();
  g.fillStyle = '#23405c';
  g.fillRect(HACK.x - 26, HACK.y - 34, 12, 68); g.fillRect(HACK.x - 26, HACK.y - 6, 34, 12);
  g.strokeStyle = '#7fa6c4'; g.lineWidth = 3; g.strokeRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  g.fillStyle = 'rgba(20,50,80,.65)'; g.font = '700 15px system-ui,sans-serif'; g.textAlign = 'center';
  g.fillText('HOG LINE', HOG_X, SHEET.y + SHEET.h - 10);
  g.fillText('HOUSE', HOUSE.x, SHEET.y + 24);
}

// The groove: a molten rail with chevrons pointing the way it will
// bend the next stone — yours included. Each team's groove wears its
// own colour (red carves gold, blue carves ice-blue) so both prices
// are readable on the same sheet. Its outer band is drawn exactly
// GROOVE_RADIUS*2 wide: the ribbon you see IS the area whose force
// acts, no invisible bending outside it.
const GROOVE_PAINT = {
  red:  { bands: [[GROOVE_RADIUS * 2, 'rgba(255,158,10,.34)'], [46, 'rgba(255,178,26,.62)'], [24, 'rgba(255,205,58,.97)'], [8, 'rgba(255,243,184,.99)']],
          chevron: 'rgba(146,86,0,.60)', glow: 'rgba(255,166,0,.9)', spark: 'rgba(255,250,220,.95)' },
  blue: { bands: [[GROOVE_RADIUS * 2, 'rgba(40,110,255,.32)'], [46, 'rgba(70,150,255,.60)'], [24, 'rgba(110,190,255,.97)'], [8, 'rgba(215,240,255,.99)']],
          chevron: 'rgba(10,52,140,.55)', glow: 'rgba(70,150,255,.9)', spark: 'rgba(235,248,255,.95)' },
};
export function drawGrooves(g, grooves, t) {
  if (grooves.length < 2) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const team of ['blue', 'red']) {          // red gold stays on top
    const segs = grooves.filter(p => p.team === team);
    if (segs.length < 2) continue;
    const paint = GROOVE_PAINT[team];
    const trace = () => {
      g.beginPath();
      let pen = false;
      for (let i = 0; i < segs.length; i++) {
        const p = segs[i], q = segs[i - 1];
        if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 46) { g.moveTo(p.x, p.y); pen = true; }
        else g.lineTo(p.x, p.y);
      }
      return pen;
    };
    // Molten glow: light spilling off the ribbon onto the gloss. The
    // ribbon itself stays exactly GROOVE_RADIUS*2 wide — the halo is
    // spill, the band edge is still where the force ends.
    g.save();
    g.shadowColor = paint.glow; g.shadowBlur = 22;
    g.strokeStyle = paint.bands[1][1]; g.lineWidth = 40;
    if (trace()) g.stroke();
    g.restore();
    for (const [w, style] of paint.bands) {
      g.strokeStyle = style; g.lineWidth = w;
      if (trace()) g.stroke();
    }
    // Molten sparkle along the centreline, seeded so it never flickers
    // between frames of the same state.
    const sparkRng = makeRng(team === 'red' ? 424242 : 131313);
    g.fillStyle = paint.spark;
    for (let i = 1; i < segs.length; i += 2) {
      const p = segs[i];
      if (sparkRng() < 0.45) continue;
      g.beginPath();
      g.arc(p.x + (sparkRng() - 0.5) * 14, p.y + (sparkRng() - 0.5) * 14,
            1 + sparkRng() * 2.2, 0, 7);
      g.fill();
    }
    g.fillStyle = paint.chevron;
    for (let i = 2; i < segs.length; i += 4) {
      const p = segs[i], a = Math.atan2(p.dy, p.dx);
      g.save(); g.translate(p.x, p.y); g.rotate(a);
      g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -7); g.lineTo(-6, 7); g.closePath(); g.fill();
      g.restore();
    }
  }
  g.restore();
}

// The ghost: the same throw simulated with no groove in the ice —
// dashed, ending where it really would have stopped. The solid gold
// trail is where the stone actually went. The gap IS the mechanic.
export function drawGhostAndTrail(g, stone, ghostTrail, label = 'without groove: misses', mark = 'x', labelPos = null) {
  if (!stone || !stone.release) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  if (ghostTrail && ghostTrail.length > 1) {
    for (const [w, style] of [[8, 'rgba(255,255,255,.8)'], [4, 'rgba(18,45,75,.9)']]) {
      g.strokeStyle = style; g.lineWidth = w; g.setLineDash([13, 10]);
      g.beginPath();
      ghostTrail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
      g.stroke(); g.setLineDash([]);
    }
    const e = ghostTrail[ghostTrail.length - 1];
    if (mark === 'ring') {          // the ghost would have scored: ring it
      g.strokeStyle = '#1d7a3a'; g.lineWidth = 5;
      g.beginPath(); g.arc(e.x, e.y, 17, 0, 7); g.stroke();
      g.fillStyle = '#1d7a3a'; g.beginPath(); g.arc(e.x, e.y, 5, 0, 7); g.fill();
    } else {
      g.strokeStyle = '#c22'; g.lineWidth = 5;
      g.beginPath();
      g.moveTo(e.x - 13, e.y - 13); g.lineTo(e.x + 13, e.y + 13);
      g.moveTo(e.x + 13, e.y - 13); g.lineTo(e.x - 13, e.y + 13);
      g.stroke();
    }
    g.font = '800 19px system-ui,sans-serif'; g.textAlign = 'center';
    // A caller may park the label on empty ice (labelPos) instead of
    // over the house; a dotted leader then ties it to the ghost's end.
    const lx = labelPos ? labelPos.x : clamp(e.x, 250, 1080);
    const ly = labelPos ? labelPos.y : clamp(e.y - 34, 185, 620);
    const lw = Math.max(224, g.measureText(label).width + 28);
    if (labelPos) {
      g.strokeStyle = 'rgba(18,45,75,.65)'; g.lineWidth = 2.5; g.setLineDash([2, 7]);
      g.beginPath(); g.moveTo(lx - lw / 4, ly + 12); g.lineTo(e.x + 6, e.y - 14); g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = 'rgba(240,248,255,.92)'; roundRect(g, lx - lw / 2, ly - 23, lw, 32, 9); g.fill();
    g.strokeStyle = 'rgba(18,45,75,.5)'; g.lineWidth = 1.5; roundRect(g, lx - lw / 2, ly - 23, lw, 32, 9); g.stroke();
    g.fillStyle = '#12304e'; g.fillText(label, lx, ly);
  }
  if (stone.trail && stone.trail.length > 1) {
    for (const [w, style] of [[11, 'rgba(255,255,255,.9)'], [6, 'rgba(217,43,43,.98)']]) {
      g.strokeStyle = style; g.lineWidth = w; g.beginPath();
      stone.trail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
      g.lineTo(stone.x, stone.y); g.stroke();
    }
  }
  g.restore();
}
// Label pinned exactly at the groove entry point — the first frame
// the groove's force acted on this stone. Cause and effect, one spot.
export function drawRideTag(g, stone, ghostTrail, text = 'RIDES THE GROOVE \u21b7') {
  if (!stone || !stone.trail || stone.trail.length < 3) return;
  let bend = stone.tagAt || stone.grooveEntry || stone.trail[Math.floor(stone.trail.length / 2)];
  if (!stone.grooveEntry && ghostTrail && ghostTrail.length) {
    let best = -1;
    const mid = stone.trail.slice(Math.floor(stone.trail.length * 0.15), Math.ceil(stone.trail.length * 0.82));
    for (const p of mid) {
      let d = 1e9;
      for (const q of ghostTrail) d = Math.min(d, Math.hypot(p.x - q.x, p.y - q.y));
      if (d > best) { best = d; bend = p; }
    }
  }
  g.save(); g.textAlign = 'center';
  g.fillStyle = '#ffd23e'; g.strokeStyle = '#8a5a00'; g.lineWidth = 2;
  g.beginPath(); g.arc(bend.x, bend.y, 8, 0, 7); g.fill(); g.stroke();
  const x = clamp(bend.x, 190, 1090), y = clamp(bend.y - 58, 196, 620);
  g.strokeStyle = '#8a5a00'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(bend.x, bend.y - 8); g.lineTo(x, y + 16); g.stroke();
  g.font = '900 20px system-ui,sans-serif';
  const tw = Math.max(224, g.measureText(text).width + 28);
  g.fillStyle = '#ffd23e'; roundRect(g, x - tw / 2, y - 24, tw, 36, 10); g.fill();
  g.strokeStyle = '#8a5a00'; roundRect(g, x - tw / 2, y - 24, tw, 36, 10); g.stroke();
  g.fillStyle = '#3a2700'; g.fillText(text, x, y);
  g.restore();
}
export function drawImpact(g, impact) {
  if (!impact) return;
  g.save(); g.translate(clamp(impact.x, 120, 1110), clamp(impact.y, 230, 600));
  g.strokeStyle = '#ffd23e'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + 0.4;
    g.beginPath(); g.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
    g.lineTo(Math.cos(a) * 52, Math.sin(a) * 52); g.stroke();
  }
  g.font = '900 30px system-ui,sans-serif'; g.textAlign = 'center';
  g.lineWidth = 6; g.strokeStyle = 'rgba(6,20,34,.9)';
  g.strokeText('TAKEOUT!', 0, -62); g.fillStyle = '#ffd23e'; g.fillText('TAKEOUT!', 0, -62);
  g.restore();
}

// The struck stone's real path since impact, recorded frame by frame
// in stepSliding: fading ghost discs + speed lines behind it, and an
// OUT tag pinned to it while it is still flying — so which stone was
// knocked out, and which way, reads at a glance.
export function drawStruckTrail(g, struck) {
  if (!struck || !struck.stone || struck.stone.dead) return;
  const s = struck.stone, trail = struck.trail || [];
  const sp = Math.hypot(s.vx, s.vy);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const n = trail.length;
  for (let i = 0; i < n; i++) {
    const p = trail[i], f = n > 1 ? i / (n - 1) : 1;
    g.fillStyle = s.team === 'blue'
      ? `rgba(36,86,214,${(0.10 + 0.42 * f).toFixed(3)})`
      : `rgba(217,43,43,${(0.10 + 0.42 * f).toFixed(3)})`;
    g.beginPath(); g.arc(p.x, p.y, 9 + 14 * f, 0, 7); g.fill();
    g.strokeStyle = s.team === 'blue' ? 'rgba(18,47,125,.55)' : 'rgba(143,20,20,.55)';
    g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 9 + 14 * f, 0, 7); g.stroke();
  }
  if (n > 1) {
    for (const [w, style] of [[13, 'rgba(255,255,255,.85)'],
                              [7, s.team === 'blue' ? 'rgba(18,47,125,.98)' : 'rgba(143,20,20,.98)']]) {
      g.strokeStyle = style; g.lineWidth = w; g.beginPath();
      trail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
      g.lineTo(s.x, s.y); g.stroke();
    }
  }
  if (sp > 60) {                       // speed lines trailing the stone
    const dx = s.vx / sp, dy = s.vy / sp, px = -dy, py = dx;
    for (const [w, style] of [[8, 'rgba(255,255,255,.9)'],
                              [4, s.team === 'blue' ? 'rgba(18,47,125,.95)' : 'rgba(143,20,20,.95)']]) {
      g.strokeStyle = style; g.lineWidth = w;
      for (const off of [-18, 0, 18]) {
        g.beginPath();
        g.moveTo(s.x - dx * 32 + px * off, s.y - dy * 32 + py * off);
        g.lineTo(s.x - dx * (82 - Math.abs(off)) + px * off,
                 s.y - dy * (82 - Math.abs(off)) + py * off);
        g.stroke();
      }
    }
    // OUT tag above-left of the flying stone, arrow along its velocity.
    const a = Math.atan2(s.vy, s.vx);
    const arrow = Math.abs(a) < 0.39 ? '\u2192' : a < -0.39 && a > -1.18 ? '\u2197'
      : a > 0.39 && a < 1.18 ? '\u2198' : a <= -1.18 && a > -1.96 ? '\u2191'
      : a >= 1.18 && a < 1.96 ? '\u2193' : '\u2190';
    const text = `${TEAMS[s.team].name} OUT ${arrow}`;
    g.font = '900 21px system-ui,sans-serif'; g.textAlign = 'center';
    const tw = g.measureText(text).width + 30;
    const tx = clamp(s.x - 58, 150, 1224 - tw / 2 - 8), ty = clamp(s.y - 80, 196, 620);
    g.strokeStyle = 'rgba(6,20,34,.75)'; g.lineWidth = 2.5; g.setLineDash([2, 7]);
    g.beginPath(); g.moveTo(tx + tw / 4, ty + 14); g.lineTo(s.x - 10, s.y - 18); g.stroke();
    g.setLineDash([]);
    g.fillStyle = TEAMS[s.team].main; roundRect(g, tx - tw / 2, ty - 25, tw, 38, 10); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; roundRect(g, tx - tw / 2, ty - 25, tw, 38, 10); g.stroke();
    g.fillStyle = '#fff'; g.fillText(text, tx, ty + 2);
  }
  g.restore();
}

export function drawStone(g, s, highlight) {
  if (s.dead) return;
  const team = TEAMS[s.team];
  g.save();
  // Cast shadow thrown down-right by the arena lamps, layered so it
  // darkens at the contact point and feathers out — the stone sits
  // ON the ice with real height, not printed on it.
  for (const [dx, dy, rx, ry, alpha] of [[10, STONE_R + 4, STONE_R * 1.02, 9, 0.14],
                                         [6, STONE_R + 1, STONE_R * 0.94, 7.5, 0.20],
                                         [3, STONE_R - 2, STONE_R * 0.82, 6, 0.26]]) {
    g.fillStyle = `rgba(10,32,56,${alpha})`;
    g.beginPath(); g.ellipse(s.x + dx, s.y + dy, rx, ry, 0, 0, 7); g.fill();
  }
  // Glossy-ice reflection: a faint team-tinted smear under the stone.
  const refl = g.createRadialGradient(s.x, s.y + STONE_R + 3, 2, s.x, s.y + STONE_R + 3, STONE_R);
  refl.addColorStop(0, s.team === 'red' ? 'rgba(217,43,43,.20)' : 'rgba(36,86,214,.20)');
  refl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = refl;
  g.beginPath(); g.ellipse(s.x, s.y + STONE_R + 3, STONE_R * 0.9, 10, 0, 0, 7); g.fill();
  g.shadowColor = 'rgba(8,28,50,.55)'; g.shadowBlur = 16;
  g.shadowOffsetX = 5; g.shadowOffsetY = 9;
  const body = g.createRadialGradient(s.x - 10, s.y - 13, 3, s.x + 3, s.y + 4, STONE_R + 5);
  body.addColorStop(0, '#93a7ba'); body.addColorStop(0.38, '#55697c');
  body.addColorStop(0.72, '#2c3c4c'); body.addColorStop(0.92, '#16222e');
  body.addColorStop(1, '#0a121b');
  g.fillStyle = body; g.beginPath(); g.arc(s.x, s.y, STONE_R, 0, 7); g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
  // Bevelled granite rim: lamp light on the upper-left edge, deep
  // shade rolling off the lower-right — a turned stone, not a disc.
  g.strokeStyle = 'rgba(230,242,252,.75)'; g.lineWidth = 3.5;
  g.beginPath(); g.arc(s.x, s.y, STONE_R - 2, Math.PI * 0.92, Math.PI * 1.66); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.65)';
  g.beginPath(); g.arc(s.x, s.y, STONE_R - 2, Math.PI * 0.02, Math.PI * 0.66); g.stroke();
  g.strokeStyle = 'rgba(190,215,238,.28)'; g.lineWidth = 2;
  g.beginPath(); g.arc(s.x, s.y, STONE_R - 5.5, Math.PI * 0.95, Math.PI * 1.6); g.stroke();
  // Granite speckle, fixed to the stone so it turns with the handle.
  g.save(); g.beginPath(); g.arc(s.x, s.y, STONE_R - 2, 0, 7); g.clip();
  g.translate(s.x, s.y); g.rotate(s.angle || 0);
  const rng = makeRng(987654);
  for (let i = 0; i < 90; i++) {
    const a = rng() * 6.283, r = Math.sqrt(rng()) * (STONE_R - 3);
    g.fillStyle = rng() < 0.55 ? 'rgba(255,255,255,.20)' : 'rgba(0,0,0,.28)';
    g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 0.7 + rng() * 1.5, 0, 7); g.fill();
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2;
  g.beginPath(); g.arc(s.x, s.y, STONE_R - 1, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 4;         // running band
  g.beginPath(); g.arc(s.x, s.y, STONE_R - 5, 0, 7); g.stroke();
  // Domed cap seated in a shadowed socket on top of the granite.
  g.fillStyle = 'rgba(0,0,0,.45)';
  g.beginPath(); g.ellipse(s.x + 1.5, s.y + 3, 16.5, 15, 0, 0, 7); g.fill();
  const cap = g.createRadialGradient(s.x - 7, s.y - 9, 2, s.x + 2, s.y + 3, 18);
  cap.addColorStop(0, team.light); cap.addColorStop(0.5, team.main); cap.addColorStop(1, team.dark);
  g.fillStyle = cap; g.beginPath(); g.arc(s.x, s.y, 15.5, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2;
  g.beginPath(); g.arc(s.x, s.y, 14.5, Math.PI * 0.95, Math.PI * 1.6); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(s.x, s.y, 15.5, 0, 7); g.stroke();
  g.save(); g.translate(s.x, s.y); g.rotate(s.angle);        // polished handle
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 5; g.shadowOffsetY = 3;
  const grip = g.createLinearGradient(-5, 0, 5, 0);
  grip.addColorStop(0, team.dark); grip.addColorStop(0.45, team.light); grip.addColorStop(1, team.dark);
  g.fillStyle = grip; roundRect(g, -4.5, -14, 9, 28, 4); g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(-2.2, -13, 2.4, 24);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.9)';                       // specular kiss
  g.beginPath(); g.ellipse(s.x - 11, s.y - 15, 9, 5, -0.7, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)';                      // lamp bounce, lower rim
  g.beginPath(); g.ellipse(s.x + 9, s.y + 16, 10, 4, -0.5, 0, 7); g.fill();
  if (highlight) {                                            // counting stone
    g.strokeStyle = '#ffd23e'; g.lineWidth = 5;
    g.beginPath(); g.arc(s.x, s.y, STONE_R + 7, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(138,90,0,.9)'; g.lineWidth = 2;
    g.beginPath(); g.arc(s.x, s.y, STONE_R + 11, 0, 7); g.stroke();
  }
  g.restore();
}

// Sweeper's brush, big and mid-stroke: bright brush strokes and ice
// shavings fly off the head while the gold groove forms behind it.
export function drawBrush(g, brush, carving, t) {
  if (!brush) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  if (brush.trail && brush.trail.length > 1) {
    // Scrubbed-ice strokes: layered bright bands behind the head.
    for (const [w, style, off] of [[18, 'rgba(255,255,255,.30)', 0], [11, 'rgba(255,255,255,.5)', 0],
                                   [4, 'rgba(255,255,255,.85)', -5], [4, 'rgba(255,255,255,.85)', 5]]) {
      g.strokeStyle = style; g.lineWidth = w; g.beginPath();
      brush.trail.forEach((p, i) => i ? g.lineTo(p.x, p.y + off) : g.moveTo(p.x, p.y + off));
      g.stroke();
    }
  }
  g.translate(brush.x, brush.y); g.rotate(brush.angle || -0.6);
  g.scale(0.55, 0.55);   // broom at half size: action visible, stone/button clear
  if (carving) {
    // Motion streaks + ice shavings spraying off the bristles.
    g.strokeStyle = 'rgba(255,205,60,.9)'; g.lineWidth = 4;
    for (let i = -3; i <= 3; i++) {
      g.beginPath(); g.moveTo(-34, i * 13);
      g.lineTo(-72 - Math.abs(i) * 5, i * 17); g.stroke();
    }
    const rng = makeRng(13579);
    for (let i = 0; i < 46; i++) {
      const x = -30 - rng() * 78, y = (rng() - 0.5) * 92;
      g.fillStyle = rng() < 0.6 ? 'rgba(255,255,255,.95)' : 'rgba(255,214,90,.95)';
      g.beginPath(); g.arc(x, y, 1.4 + rng() * 2.8, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const y = -42 + i * 14;
      g.beginPath(); g.moveTo(-30, y); g.lineTo(-58 - (i % 3) * 12, y + (i - 3) * 4); g.stroke();
    }
  }
  g.shadowColor = 'rgba(10,35,60,.45)'; g.shadowBlur = 12; g.shadowOffsetY = 7;
  const shaft = g.createLinearGradient(0, -7, 0, 7);
  shaft.addColorStop(0, '#c98d4b'); shaft.addColorStop(0.5, '#8a5a2b'); shaft.addColorStop(1, '#5e3c17');
  g.fillStyle = shaft; roundRect(g, 16, -6.5, 150, 13, 6); g.fill();       // handle
  const head = g.createLinearGradient(-32, -38, 22, 38);
  head.addColorStop(0, '#ffd23e'); head.addColorStop(0.55, '#f2b705'); head.addColorStop(1, '#c78f00');
  g.fillStyle = head; roundRect(g, -32, -38, 54, 76, 9); g.fill();          // head
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.strokeStyle = '#8a6400'; g.lineWidth = 3; roundRect(g, -32, -38, 54, 76, 9); g.stroke();
  g.strokeStyle = 'rgba(90,60,0,.7)'; g.lineWidth = 2.6;                    // bristles
  for (let y = -32; y <= 32; y += 8) {
    g.beginPath(); g.moveTo(-32, y); g.lineTo(22, y); g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-28, -34, 46, 9);       // head sheen
  g.restore();
}

export function drawAim(g, aim, power, spin, team) {
  const bend = spin * 96;
  g.save(); g.strokeStyle = 'rgba(255,210,62,.95)'; g.lineWidth = 3.5; g.setLineDash([10, 8]);
  g.beginPath(); g.moveTo(HACK.x + 24, HACK.y);
  g.quadraticCurveTo((HACK.x + aim.x) / 2, (HACK.y + aim.y) / 2 - bend * 0.4, aim.x, aim.y);
  g.stroke(); g.setLineDash([]);
  g.strokeStyle = TEAMS[team].main; g.lineWidth = 3.5;
  g.beginPath(); g.arc(aim.x, aim.y, 18, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(aim.x - 25, aim.y); g.lineTo(aim.x + 25, aim.y);
  g.moveTo(aim.x, aim.y - 25); g.lineTo(aim.x, aim.y + 25); g.stroke();
  // Power meter beside the hack.
  const bx = 92, by = 250, bh = 288;
  g.fillStyle = 'rgba(8,26,42,.82)'; roundRect(g, bx - 8, by - 34, 52, bh + 62, 10); g.fill();
  g.fillStyle = '#fff'; g.font = '800 13px system-ui,sans-serif'; g.textAlign = 'center';
  g.fillText('POWER', bx + 18, by - 14);
  g.fillStyle = '#24445f'; g.fillRect(bx, by, 36, bh);
  const fh = bh * clamp(power, 0, 100) / 100;
  const pg = g.createLinearGradient(0, by + bh, 0, by);
  pg.addColorStop(0, '#37c978'); pg.addColorStop(0.62, '#ffd23e'); pg.addColorStop(1, '#e23b3b');
  g.fillStyle = pg; g.fillRect(bx, by + bh - fh, 36, fh);
  g.fillStyle = '#fff'; g.font = '800 17px system-ui,sans-serif';
  g.fillText(String(Math.round(power)), bx + 18, by + bh + 22);
  g.restore();
}
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function pips(g, x, y, team, left, total, r = 8, gap = 21) {
  for (let i = 0; i < total; i++) {
    g.beginPath(); g.arc(x + i * gap, y, r, 0, 7);
    g.fillStyle = i < left ? TEAMS[team].main : 'rgba(255,255,255,.14)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.stroke();
  }
}
// Scoreboard: title + subtitle (left, never under the hammer line),
// end + hammer + turn (centre), score + mode/skip (right), and a third
// row with carving charges, the per-end score strip and stones left.
export function drawHud(g, m, turn) {
  g.save();
  const hudBg = g.createLinearGradient(0, 0, 0, 136);
  hudBg.addColorStop(0, '#122e47'); hudBg.addColorStop(1, '#081a2b');
  g.fillStyle = hudBg; g.fillRect(0, 0, W, 132);
  g.shadowColor = 'rgba(255,190,40,.8)'; g.shadowBlur = 9;
  g.fillStyle = '#ffd23e'; g.fillRect(0, 132, W, 4);
  g.shadowColor = 'transparent'; g.shadowBlur = 0;
  g.textAlign = 'left'; g.fillStyle = '#fff';
  g.font = '900 29px system-ui,sans-serif';
  g.fillText('GROOVEWRIGHT CURLING', 32, 42);
  g.font = '600 15px system-ui,sans-serif'; g.fillStyle = '#bcd6ea';
  g.fillText('Sweep carves gold — it bends the next stone', 33, 68);
  g.font = '800 12px system-ui,sans-serif'; g.fillStyle = '#ffd23e';
  g.fillText('8 ENDS · 3 CPU SKIPS · 3 MODES', 33, 86);
  // Carving charges: the price, always visible.
  g.font = '800 14px system-ui,sans-serif'; g.fillStyle = '#ffd23e';
  g.fillText('CARVE CHARGES', 33, 98);
  g.fillStyle = TEAMS.red.light; g.fillText('RED', 33, 122);
  pips(g, 82, 117, 'red', m.charges.red, CARVE_CHARGES, 7, 19);
  g.fillStyle = TEAMS.blue.light; g.fillText('BLUE', 155, 122);
  pips(g, 208, 117, 'blue', m.charges.blue, CARVE_CHARGES, 7, 19);
  g.font = '600 12px system-ui,sans-serif'; g.fillStyle = '#8fb3cc';
  g.fillText('/ end', 272, 122);
  // Centre: end + hammer + turn.
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 32px system-ui,sans-serif';
  g.fillText(`END ${m.end} / ${m.endsTotal}`, 612, 44);
  g.font = '800 18px system-ui,sans-serif'; g.fillStyle = TEAMS[m.hammer].light;
  g.fillText(`HAMMER: ${TEAMS[m.hammer].name} ${m.hammer === 'red' ? '(YOU)' : '(CPU)'} — throws last`, 612, 72);
  // Per-end score strip.
  g.font = '700 12px system-ui,sans-serif'; g.fillStyle = '#8fb3cc'; g.textAlign = 'left';
  g.fillText('SCORE BY END', 392, 98);
  for (let i = 0; i < m.endsTotal; i++) {
    const x = 392 + i * 52, done = m.endScores[i];
    g.fillStyle = i + 1 === m.end && !done ? 'rgba(255,210,62,.22)' : 'rgba(255,255,255,.07)';
    roundRect(g, x, 104, 46, 24, 6); g.fill();
    g.strokeStyle = i + 1 === m.end && !done ? '#ffd23e' : 'rgba(255,255,255,.25)';
    g.lineWidth = 1.5; roundRect(g, x, 104, 46, 24, 6); g.stroke();
    g.textAlign = 'center'; g.font = '800 14px system-ui,sans-serif';
    g.fillStyle = done ? '#fff' : '#7d9db8';
    g.fillText(done ? `${done.red}-${done.blue}` : `${i + 1}`, x + 23, 121);
  }
  g.textAlign = 'center'; g.font = '800 16px system-ui,sans-serif'; g.fillStyle = '#ffd23e';
  g.fillText(turn ? `${TEAMS[turn].name} TO THROW` : '', 612, 98);
  // Right: score, mode + CPU skip, stones left.
  g.textAlign = 'right'; g.font = '900 36px system-ui,sans-serif';
  g.fillStyle = TEAMS.blue.light; g.fillText(`${m.score.blue} BLUE`, 1246, 46);
  const bw = g.measureText(`${m.score.blue} BLUE`).width;
  g.fillStyle = '#fff'; g.fillText(' — ', 1246 - bw, 46);
  const dw = g.measureText(' — ').width;
  g.fillStyle = TEAMS.red.light; g.fillText(`RED ${m.score.red}`, 1246 - bw - dw, 46);
  g.font = '700 14px system-ui,sans-serif'; g.fillStyle = '#bcd6ea';
  g.fillText(`${m.mode.name} · CPU SKIP ${m.skip.name} (${m.skip.style})`, 1246, 72);
  g.font = '700 13px system-ui,sans-serif'; g.fillStyle = '#8fb3cc';
  g.fillText(`STONES LEFT  RED ${stonesLeft(m, 'red')} | BLUE ${stonesLeft(m, 'blue')}`, 1246, 98);
  pips(g, 938, 117, 'red', stonesLeft(m, 'red'), 8);
  pips(g, 1124, 117, 'blue', stonesLeft(m, 'blue'), 8);
  g.restore();
}
export function drawHint(g, text, y = 656) {
  g.save();
  g.font = '700 19px system-ui,sans-serif';
  const w = Math.min(W - 120, g.measureText(text).width + 44);
  g.fillStyle = 'rgba(10,32,52,.88)'; roundRect(g, 72, y, w, 42, 21); g.fill();
  g.strokeStyle = 'rgba(255,210,62,.8)'; g.lineWidth = 2; roundRect(g, 72, y, w, 42, 21); g.stroke();
  g.fillStyle = '#e8f2fa'; g.textAlign = 'left';
  g.fillText(text, 94, y + 28, w - 40);
  g.restore();
}
// End banner sits bottom-left: the house and its gold-ringed counting
// stones stay fully visible beside it. The match-end panel is the big
// one on the left: YOU WIN and the final score huge, the end-by-end
// line as eight boxes, mode and CPU skip under it — the house and
// every stone on the right stay uncovered.
export function drawBanner(g, title, lines, final = null) {
  g.save();
  if (final) {
    g.fillStyle = 'rgba(10,32,52,.95)'; roundRect(g, 56, 184, 500, 404, 18); g.fill();
    g.strokeStyle = '#ffd23e'; g.lineWidth = 3.5; roundRect(g, 56, 184, 500, 404, 18); g.stroke();
    g.textAlign = 'center';
    g.fillStyle = '#ffd23e'; g.font = '900 66px system-ui,sans-serif';
    g.fillText(title, 306, 262);
    g.font = '900 58px system-ui,sans-serif';
    const redTxt = `RED ${final.red}`, blueTxt = `${final.blue} BLUE`;
    const rw = g.measureText(redTxt).width, bw = g.measureText(blueTxt).width;
    const dashW = g.measureText(' — ').width, totalW = rw + dashW + bw;
    g.textAlign = 'left';
    g.fillStyle = TEAMS.red.light; g.fillText(redTxt, 306 - totalW / 2, 332);
    g.fillStyle = '#fff'; g.fillText(' — ', 306 - totalW / 2 + rw, 332);
    g.fillStyle = TEAMS.blue.light; g.fillText(blueTxt, 306 - totalW / 2 + rw + dashW, 332);
    g.textAlign = 'center'; g.fillStyle = '#8fb3cc';
    g.font = '800 14px system-ui,sans-serif';
    g.fillText('SCORE BY END', 306, 372);
    final.endScores.forEach((e, i) => {
      const x = 84 + i * 56;
      g.fillStyle = e.red > e.blue ? 'rgba(217,43,43,.35)'
        : e.blue > e.red ? 'rgba(36,86,214,.35)' : 'rgba(255,255,255,.08)';
      roundRect(g, x, 384, 50, 44, 8); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5;
      roundRect(g, x, 384, 50, 44, 8); g.stroke();
      g.fillStyle = '#fff'; g.font = '900 19px system-ui,sans-serif';
      g.fillText(`${e.red}-${e.blue}`, x + 25, 413);
      g.fillStyle = '#8fb3cc'; g.font = '700 12px system-ui,sans-serif';
      g.fillText(`${i + 1}`, x + 25, 446);
    });
    g.fillStyle = '#e8f2fa'; g.font = '800 19px system-ui,sans-serif';
    g.fillText(final.sub, 306, 484);
    g.fillStyle = '#bcd6ea'; g.font = '600 17px system-ui,sans-serif';
    g.fillText('Counting stones ringed gold in the house', 306, 514);
    g.fillText(final.next, 306, 546);
    g.restore();
    return;
  }
  g.fillStyle = 'rgba(10,32,52,.94)'; roundRect(g, 64, 408, 472, 224, 16); g.fill();
  g.strokeStyle = '#ffd23e'; g.lineWidth = 3; roundRect(g, 64, 408, 472, 224, 16); g.stroke();
  g.textAlign = 'left'; g.fillStyle = '#ffd23e'; g.font = '900 38px system-ui,sans-serif';
  g.fillText(title, 92, 466);
  g.fillStyle = '#fff'; g.font = '600 20px system-ui,sans-serif';
  lines.forEach((l, i) => g.fillText(l, 92, 508 + i * 34));
  g.restore();
}
export const MENU_START = { x: 92, y: 548, w: 300, h: 56 };
// Menu: pick a mode (1/2/3) and a CPU skip (Q/W/E), then START. The
// house stays visible on the right; the panel explains the price of a
// groove before the first stone is thrown.
export function drawMenu(g, selMode, selSkip) {
  g.save();
  g.fillStyle = 'rgba(8,26,42,.93)'; roundRect(g, 64, 164, 620, 452, 18); g.fill();
  g.strokeStyle = '#ffd23e'; g.lineWidth = 3; roundRect(g, 64, 164, 620, 452, 18); g.stroke();
  g.textAlign = 'left'; g.fillStyle = '#ffd23e'; g.font = '900 34px system-ui,sans-serif';
  g.fillText('CHOOSE YOUR GAME', 92, 212);
  g.fillStyle = '#bcd6ea'; g.font = '600 16px system-ui,sans-serif';
  g.fillText('Sweeping carves a gold groove that bends later stones —', 92, 240);
  g.fillText('yours included. Only 3 carving charges per team per end.', 92, 262);
  MODES.forEach((mode, i) => {
    const y = 282 + i * 52, sel = i === selMode;
    g.fillStyle = sel ? 'rgba(255,210,62,.20)' : 'rgba(255,255,255,.06)';
    roundRect(g, 92, y, 564, 44, 10); g.fill();
    if (sel) { g.strokeStyle = '#ffd23e'; g.lineWidth = 2; roundRect(g, 92, y, 564, 44, 10); g.stroke(); }
    g.fillStyle = sel ? '#ffd23e' : '#fff'; g.font = '900 19px system-ui,sans-serif';
    g.fillText(`${i + 1}  ${mode.name} — ${mode.ends} ENDS`, 110, y + 29);
    g.fillStyle = '#bcd6ea'; g.font = '600 15px system-ui,sans-serif'; g.textAlign = 'right';
    g.fillText(mode.blurb.split(': ')[1] || mode.blurb, 640, y + 29); g.textAlign = 'left';
  });
  g.fillStyle = '#fff'; g.font = '900 18px system-ui,sans-serif';
  g.fillText('CPU SKIP', 92, 462);
  SKIPS.forEach((skip, i) => {
    const x = 92 + i * 192, sel = i === selSkip;
    g.fillStyle = sel ? 'rgba(36,86,214,.45)' : 'rgba(255,255,255,.06)';
    roundRect(g, x, 474, 180, 56, 10); g.fill();
    if (sel) { g.strokeStyle = '#7ea2ff'; g.lineWidth = 2; roundRect(g, x, 474, 180, 56, 10); g.stroke(); }
    g.fillStyle = '#fff'; g.font = '900 16px system-ui,sans-serif';
    g.fillText(`${'QWE'[i]}  ${skip.name}`, x + 12, 498);
    g.fillStyle = '#bcd6ea'; g.font = '700 12px system-ui,sans-serif';
    g.fillText(skip.style, x + 12, 518);
  });
  g.fillStyle = '#d92b2b'; roundRect(g, MENU_START.x, MENU_START.y, MENU_START.w, MENU_START.h, 12); g.fill();
  g.fillStyle = '#fff'; g.font = '900 24px system-ui,sans-serif'; g.textAlign = 'center';
  g.fillText('▶ START MATCH', MENU_START.x + MENU_START.w / 2, MENU_START.y + 38);
  g.textAlign = 'left'; g.fillStyle = '#bcd6ea'; g.font = '600 15px system-ui,sans-serif';
  g.fillText('Mouse aims · hold charge · release', 408, 572);
  g.fillText('Sweep to carve · A/D turn', 408, 594);
  g.restore();
}
