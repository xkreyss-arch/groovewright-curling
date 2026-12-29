// Rendering: pebbled ice sheet from above, painted house, big glossy
// granite stones, the glowing gold groove ribbon, brush, aim line, the
// dashed straight-throw ghost, scoreboard, menu and banners.
import { W, H, SHEET, HOUSE, HACK, HOG_X, BACK_X, STONE_R, TEAMS, CARVE_CHARGES, makeRng, clamp } from './config.js';
import { stonesLeft, MODES, SKIPS } from './rules.js';

let iceCache = null;
function iceTexture() {
  if (iceCache) return iceCache;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rng = makeRng(20261229);
  const grad = g.createLinearGradient(0, SHEET.y, 0, SHEET.y + SHEET.h);
  grad.addColorStop(0, '#eef6fb'); grad.addColorStop(0.5, '#dcecf6'); grad.addColorStop(1, '#cfe3f1');
  g.fillStyle = grad; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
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
  g.fillStyle = '#0b1c2c'; g.fillRect(0, 0, W, H);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
  g.fillStyle = '#dcecf6'; g.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  g.restore();
  g.drawImage(iceTexture(), 0, 0);
  // House rings: 12ft blue, 8ft white, 4ft red, button.
  ring(g, HOUSE.r12, '#2b5fc7'); ring(g, HOUSE.r8, '#f4f9fc');
  ring(g, HOUSE.r4, '#d92b2b'); ring(g, HOUSE.button, '#f4f9fc');
  g.strokeStyle = 'rgba(20,50,80,.55)'; g.lineWidth = 2;
  for (const r of [HOUSE.r12, HOUSE.r8, HOUSE.r4]) { g.beginPath(); g.arc(HOUSE.x, HOUSE.y, r, 0, 7); g.stroke(); }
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

// The groove: a molten-gold ribbon with chevrons pointing the way it
// will bend the next stone — yours included.
export function drawGrooves(g, grooves, t) {
  if (grooves.length < 2) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [w, style] of [[19, 'rgba(255,170,20,.20)'], [11, 'rgba(255,190,40,.45)'], [5, 'rgba(255,225,120,.95)']]) {
    g.strokeStyle = style; g.lineWidth = w; g.beginPath();
    let pen = false;
    for (let i = 0; i < grooves.length; i++) {
      const p = grooves[i], q = grooves[i - 1];
      if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 46) { g.moveTo(p.x, p.y); pen = true; }
      else g.lineTo(p.x, p.y);
    }
    if (pen) g.stroke();
  }
  g.fillStyle = 'rgba(255,240,170,.95)';
  for (let i = 2; i < grooves.length; i += 4) {
    const p = grooves[i], a = Math.atan2(p.dy, p.dx);
    g.save(); g.translate(p.x, p.y); g.rotate(a);
    g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -7); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.restore();
  }
  g.restore();
}

// The ghost: where this stone would have gone with no groove — a dashed
// straight line from the release point. The solid trail is where it
// actually went. The gap between them IS the mechanic.
export function drawGhostAndTrail(g, stone) {
  if (!stone || !stone.release) return;
  const r = stone.release, d = Math.hypot(r.vx, r.vy) || 1;
  const ex = r.x + (r.vx / d) * 1020, ey = r.y + (r.vy / d) * 1020;
  g.save();
  g.strokeStyle = 'rgba(18,45,75,.75)'; g.lineWidth = 3.5; g.setLineDash([12, 10]);
  g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
  g.font = '800 15px system-ui,sans-serif'; g.textAlign = 'center';
  const lx = clamp(r.x + (r.vx / d) * 470, 240, 1130), ly = clamp(r.y + (r.vy / d) * 470 - 18, 180, 620);
  g.fillStyle = 'rgba(240,248,255,.88)'; roundRect(g, lx - 74, ly - 19, 148, 26, 8); g.fill();
  g.fillStyle = '#12304e'; g.fillText('straight throw', lx, ly);
  if (stone.trail && stone.trail.length > 1) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, style] of [[9, 'rgba(255,255,255,.75)'], [4, 'rgba(255,190,40,.95)']]) {
      g.strokeStyle = style; g.lineWidth = w; g.beginPath();
      stone.trail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
      g.lineTo(stone.x, stone.y); g.stroke();
    }
  }
  g.restore();
}
export function drawRideTag(g, stone) {
  if (!stone) return;
  g.save(); g.textAlign = 'center'; g.font = '900 17px system-ui,sans-serif';
  const x = clamp(stone.x, 170, 1110), y = clamp(stone.y - 52, 185, 600);
  g.fillStyle = '#ffd23e'; roundRect(g, x - 96, y - 22, 192, 30, 9); g.fill();
  g.strokeStyle = '#8a5a00'; g.lineWidth = 2; roundRect(g, x - 96, y - 22, 192, 30, 9); g.stroke();
  g.fillStyle = '#3a2700'; g.fillText('GROOVE BENDS IT ↷', x, y);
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

export function drawStone(g, s, highlight) {
  if (s.dead) return;
  const team = TEAMS[s.team];
  g.save();
  g.fillStyle = 'rgba(15,40,65,.35)';
  g.beginPath(); g.ellipse(s.x + 5, s.y + 7, STONE_R, STONE_R * 0.82, 0, 0, 7); g.fill();
  const body = g.createRadialGradient(s.x - 8, s.y - 9, 4, s.x, s.y, STONE_R + 2);
  body.addColorStop(0, '#5a6a78'); body.addColorStop(0.55, '#33414f'); body.addColorStop(1, '#141e28');
  g.fillStyle = body; g.beginPath(); g.arc(s.x, s.y, STONE_R, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 4;         // running band
  g.beginPath(); g.arc(s.x, s.y, STONE_R - 5, 0, 7); g.stroke();
  const cap = g.createRadialGradient(s.x - 5, s.y - 6, 2, s.x, s.y, 16);
  cap.addColorStop(0, team.light); cap.addColorStop(0.6, team.main); cap.addColorStop(1, team.dark);
  g.fillStyle = cap; g.beginPath(); g.arc(s.x, s.y, 15, 0, 7); g.fill();
  g.save(); g.translate(s.x, s.y); g.rotate(s.angle);        // handle
  g.fillStyle = team.dark; g.fillRect(-3.5, -13, 7, 26);
  g.fillStyle = team.light; g.fillRect(-3.5, -13, 7, 6);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.beginPath(); g.ellipse(s.x - 10, s.y - 13, 7, 4, -0.7, 0, 7); g.fill();
  if (highlight) {                                            // counting stone
    g.strokeStyle = '#ffd23e'; g.lineWidth = 5;
    g.beginPath(); g.arc(s.x, s.y, STONE_R + 7, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(138,90,0,.9)'; g.lineWidth = 2;
    g.beginPath(); g.arc(s.x, s.y, STONE_R + 11, 0, 7); g.stroke();
  }
  g.restore();
}

// Sweeper's brush: head, bristles and handle, with motion streaks while
// it is carving. The pale trail behind it is the brush trail on the ice.
export function drawBrush(g, brush, carving, t) {
  if (!brush) return;
  g.save();
  if (brush.trail && brush.trail.length > 1) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 15; g.lineCap = 'round';
    g.beginPath(); brush.trail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke();
  }
  g.translate(brush.x, brush.y); g.rotate(brush.angle || -0.6);
  if (carving) {
    g.strokeStyle = 'rgba(255,205,60,.85)'; g.lineWidth = 3.5;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-18, i * 8); g.lineTo(-40 - Math.abs(i) * 3, i * 10); g.stroke(); }
  }
  g.fillStyle = 'rgba(15,40,65,.3)'; g.fillRect(-15, -15, 34, 34);
  g.fillStyle = '#8a5a2b'; g.fillRect(9, -3.5, 84, 7);                     // handle
  g.fillStyle = '#f2b705'; g.fillRect(-17, -20, 30, 40);                   // head
  g.strokeStyle = '#a87c00'; g.lineWidth = 2; g.strokeRect(-17, -20, 30, 40);
  g.strokeStyle = 'rgba(90,60,0,.65)'; g.lineWidth = 1.8;
  for (let y = -16; y <= 16; y += 5) { g.beginPath(); g.moveTo(-17, y); g.lineTo(13, y); g.stroke(); }
  g.restore();
}

export function drawAim(g, aim, power, spin, team) {
  const bend = spin * 46;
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
  g.fillStyle = '#0d2438'; g.fillRect(0, 0, W, 132);
  g.fillStyle = '#ffd23e'; g.fillRect(0, 132, W, 4);
  g.textAlign = 'left'; g.fillStyle = '#fff';
  g.font = '900 29px system-ui,sans-serif';
  g.fillText('GROOVEWRIGHT CURLING', 32, 42);
  g.font = '600 15px system-ui,sans-serif'; g.fillStyle = '#bcd6ea';
  g.fillText('Sweep carves gold — it bends the next stone', 33, 68);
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
  g.fillText('STONES LEFT  RED | BLUE', 1246, 98);
  pips(g, 938, 117, 'red', stonesLeft(m, 'red'), 8);
  pips(g, 1124, 117, 'blue', stonesLeft(m, 'blue'), 8);
  g.restore();
}
export function drawHint(g, text) {
  g.save(); g.fillStyle = '#0d2438'; g.fillRect(0, 656, W, 64);
  g.fillStyle = '#e8f2fa'; g.font = '600 19px system-ui,sans-serif'; g.textAlign = 'center';
  g.fillText(text, W / 2, 696); g.restore();
}
// End banner sits bottom-left: the house and its gold-ringed counting
// stones stay fully visible beside it.
export function drawBanner(g, title, lines) {
  g.save();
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
