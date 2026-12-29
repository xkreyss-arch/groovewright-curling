// Rendering: pebbled ice sheet from above, painted house, glossy granite
// stones, the glowing gold groove ribbon, brush, aim line and scoreboard.
import { W, H, SHEET, HOUSE, HACK, HOG_X, BACK_X, STONE_R, TEAMS, ENDS, makeRng, clamp } from './config.js';
import { stonesLeft } from './rules.js';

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
  g.save(); g.translate(400, HOUSE.y); g.rotate(0);
  g.fillStyle = 'rgba(35,80,120,.13)'; g.font = '900 54px system-ui,sans-serif';
  g.fillText('GROOVEWRIGHT', 0, 18); g.restore();
}

// The groove: a molten-gold ribbon with chevrons pointing the way it
// will bend the next stone. Brighter where stones have ridden it.
export function drawGrooves(g, grooves, t) {
  if (grooves.length < 2) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [w, style] of [[17, 'rgba(255,170,20,.20)'], [10, 'rgba(255,190,40,.45)'], [4.5, 'rgba(255,225,120,.95)']]) {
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
    g.beginPath(); g.moveTo(8, 0); g.lineTo(-5, -6); g.lineTo(-5, 6); g.closePath(); g.fill();
    g.restore();
  }
  g.restore();
}

export function drawStone(g, s, highlight) {
  if (s.dead) return;
  const team = TEAMS[s.team];
  g.save();
  g.fillStyle = 'rgba(15,40,65,.35)';
  g.beginPath(); g.ellipse(s.x + 4, s.y + 6, STONE_R, STONE_R * 0.82, 0, 0, 7); g.fill();
  const body = g.createRadialGradient(s.x - 6, s.y - 7, 3, s.x, s.y, STONE_R + 2);
  body.addColorStop(0, '#5a6a78'); body.addColorStop(0.55, '#33414f'); body.addColorStop(1, '#141e28');
  g.fillStyle = body; g.beginPath(); g.arc(s.x, s.y, STONE_R, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3;         // running band
  g.beginPath(); g.arc(s.x, s.y, STONE_R - 4, 0, 7); g.stroke();
  const cap = g.createRadialGradient(s.x - 4, s.y - 5, 2, s.x, s.y, 11);
  cap.addColorStop(0, team.light); cap.addColorStop(0.6, team.main); cap.addColorStop(1, team.dark);
  g.fillStyle = cap; g.beginPath(); g.arc(s.x, s.y, 10.5, 0, 7); g.fill();
  g.save(); g.translate(s.x, s.y); g.rotate(s.angle);        // handle
  g.fillStyle = team.dark; g.fillRect(-2.5, -9, 5, 18);
  g.fillStyle = team.light; g.fillRect(-2.5, -9, 5, 4);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.beginPath(); g.ellipse(s.x - 7, s.y - 9, 5, 3, -0.7, 0, 7); g.fill();
  if (highlight) {
    g.strokeStyle = '#ffd23e'; g.lineWidth = 3.5;
    g.beginPath(); g.arc(s.x, s.y, STONE_R + 5, 0, 7); g.stroke();
  }
  g.restore();
}

// Sweeper's brush: head, bristles and handle, with motion streaks while
// it is carving. The pale trail behind it is the brush trail on the ice.
export function drawBrush(g, brush, carving, t) {
  if (!brush) return;
  g.save();
  if (brush.trail && brush.trail.length > 1) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 13; g.lineCap = 'round';
    g.beginPath(); brush.trail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke();
  }
  g.translate(brush.x, brush.y); g.rotate(brush.angle || -0.6);
  if (carving) {
    g.strokeStyle = 'rgba(255,205,60,.8)'; g.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-16, i * 7); g.lineTo(-34 - Math.abs(i) * 3, i * 9); g.stroke(); }
  }
  g.fillStyle = 'rgba(15,40,65,.3)'; g.fillRect(-13, -13, 30, 30);
  g.fillStyle = '#8a5a2b'; g.fillRect(8, -3, 74, 6);                       // handle
  g.fillStyle = '#f2b705'; g.fillRect(-15, -17, 26, 34);                   // head
  g.strokeStyle = '#a87c00'; g.lineWidth = 2; g.strokeRect(-15, -17, 26, 34);
  g.strokeStyle = 'rgba(90,60,0,.65)'; g.lineWidth = 1.6;
  for (let y = -14; y <= 14; y += 4) { g.beginPath(); g.moveTo(-15, y); g.lineTo(11, y); g.stroke(); }
  g.restore();
}

export function drawAim(g, aim, power, spin, team) {
  const bend = spin * 46;
  g.save(); g.strokeStyle = 'rgba(255,210,62,.95)'; g.lineWidth = 3; g.setLineDash([9, 8]);
  g.beginPath(); g.moveTo(HACK.x + 24, HACK.y);
  g.quadraticCurveTo((HACK.x + aim.x) / 2, (HACK.y + aim.y) / 2 - bend * 0.4, aim.x, aim.y);
  g.stroke(); g.setLineDash([]);
  g.strokeStyle = TEAMS[team].main; g.lineWidth = 3;
  g.beginPath(); g.arc(aim.x, aim.y, 15, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(aim.x - 21, aim.y); g.lineTo(aim.x + 21, aim.y);
  g.moveTo(aim.x, aim.y - 21); g.lineTo(aim.x, aim.y + 21); g.stroke();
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

function stonePips(g, x, y, team, left, thrown) {
  for (let i = 0; i < 8; i++) {
    g.beginPath(); g.arc(x + i * 21, y, 8, 0, 7);
    g.fillStyle = i < left ? TEAMS[team].main : 'rgba(255,255,255,.16)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.stroke();
  }
}
// Scoreboard: title, end, hammer, score, stones left, groove count.
export function drawHud(g, m, grooves, turn) {
  g.save();
  g.fillStyle = '#0d2438'; g.fillRect(0, 0, W, 132);
  g.fillStyle = '#ffd23e'; g.fillRect(0, 132, W, 4);
  g.textAlign = 'left'; g.fillStyle = '#fff';
  g.font = '900 34px system-ui,sans-serif';
  g.fillText('GROOVEWRIGHT CURLING', 34, 46);
  g.font = '600 16px system-ui,sans-serif'; g.fillStyle = '#bcd6ea';
  g.fillText('Sweep to carve a gold groove — it bends the next stone', 36, 74);
  g.font = '800 16px system-ui,sans-serif'; g.fillStyle = '#ffd23e';
  g.fillText(`GROOVE TRACK: ${grooves.length} SEGMENTS · MELTS PER END`, 36, 106);
  // Centre: end + hammer.
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 34px system-ui,sans-serif';
  g.fillText(`END ${m.end} / ${ENDS}`, 640, 48);
  g.font = '800 19px system-ui,sans-serif'; g.fillStyle = TEAMS[m.hammer].light;
  g.fillText(`HAMMER: ${TEAMS[m.hammer].name} ${m.hammer === 'red' ? '(YOU)' : '(CPU)'} — throws last`, 640, 80);
  g.font = '700 16px system-ui,sans-serif'; g.fillStyle = '#bcd6ea';
  g.fillText(turn ? `${TEAMS[turn].name} TO THROW` : '', 640, 108);
  // Right: score + stones left.
  g.textAlign = 'right'; g.font = '900 38px system-ui,sans-serif';
  g.fillStyle = TEAMS.blue.light; g.fillText(`${m.score.blue} BLUE`, 1246, 52);
  const bw = g.measureText(`${m.score.blue} BLUE`).width;
  g.fillStyle = '#fff'; g.fillText(' — ', 1246 - bw, 52);
  const dw = g.measureText(' — ').width;
  g.fillStyle = TEAMS.red.light; g.fillText(`RED ${m.score.red}`, 1246 - bw - dw, 52);
  g.font = '700 14px system-ui,sans-serif'; g.fillStyle = '#bcd6ea';
  g.fillText('STONES LEFT  RED | BLUE', 1246, 78);
  stonePips(g, 938, 102, 'red', stonesLeft(m, 'red'));
  stonePips(g, 1124, 102, 'blue', stonesLeft(m, 'blue'));
  g.restore();
}
export function drawHint(g, text) {
  g.save(); g.fillStyle = '#0d2438'; g.fillRect(0, 656, W, 64);
  g.fillStyle = '#e8f2fa'; g.font = '600 19px system-ui,sans-serif'; g.textAlign = 'center';
  g.fillText(text, W / 2, 696); g.restore();
}
export function drawBanner(g, title, lines) {
  g.save(); g.fillStyle = 'rgba(6,20,34,.78)'; g.fillRect(0, 136, W, 520);
  g.fillStyle = '#102f49'; roundRect(g, 340, 216, 600, 300, 18); g.fill();
  g.strokeStyle = '#ffd23e'; g.lineWidth = 3; roundRect(g, 340, 216, 600, 300, 18); g.stroke();
  g.textAlign = 'center'; g.fillStyle = '#ffd23e'; g.font = '900 44px system-ui,sans-serif';
  g.fillText(title, W / 2, 292);
  g.fillStyle = '#fff'; g.font = '600 23px system-ui,sans-serif';
  lines.forEach((l, i) => g.fillText(l, W / 2, 348 + i * 38));
  g.restore();
}
