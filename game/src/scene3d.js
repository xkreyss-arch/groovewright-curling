// GROOVEWRIGHT Step 2 — the 3D broadcast scene.
//
// One high three-quarter camera over a bright arena: the carved gold
// groove bends across the sheet into the house, two sweepers work the
// moving stone between them, the skip points and shouts from behind
// the house, and the opponents watch from the boards. Every position
// on screen comes from the live game state (sim.js / physics.js):
// stones, groove points, trail, predicted path, score and both
// LEAVE IT / SWEEP IT outcomes are simulated, never hand-placed.
//
// World mapping: game x (hack -> house) becomes +Z, game y becomes X,
// house centre at the origin. Scale keeps the game's own proportions
// (house radius 152px = 1.83m), so stones stay big and readable.

import * as THREE from '../vendor/three/three.module.min.js';
import { HOUSE, HACK, HOG_X, GROOVE_RADIUS } from './config.js';
import { buildSweeper, buildBroom, buildStone } from './sweeper3d.js';

export const SCALE = 1.83 / HOUSE.r12;
export const toWorld = (x, y) => new THREE.Vector3(
  (y - HOUSE.y) * SCALE, 0, (x - HOUSE.x) * SCALE);

// Screenshot direction (2 Jan, final picks): one camera per dossier
// shot, judged at 768x432. Live play never sets shotCam, so the
// live rig and V top-down are untouched. One message per shot:
// subject fills the frame, HUD at the edges, whole bodies/stones.
//   cover: camera C kept — groove diagonal into the house, both
//     sweepers large; sweepers yaw toward camera (turn, radians
//     added to their sweeping yaw) and lift their heads (pose
//     headLift) so eyes and mouth read, not bowed beanies.
//   top: the wider 44c68f2 framing restored — straight down from
//     9.6 m, whole house, both teams and every stone in frame.
//   groove: high three-quarter from the groove's own side, pulled
//     back so both paths share one visible start at the hack, the
//     blue real path curves away from the dashed intended path by
//     over a quarter of the frame width, and the whole house and
//     every stone stay inside the frame.
//   end: the closer 44c68f2 framing restored — winners large,
//     losers slumped beside them, little empty wall or ice.
export const SHOT_CAMS = {
  cover: {
    C: { pos: [-3.55, 4.80, -8.55], tgt: [-0.40, 0, -3.50], fov: 37, turn: -1.55 },
  },
  top: {
    C: { pos: [0.00, 9.60, -3.55], tgt: [0.00, 0, -3.55], fov: 48 },
  },
  groove: {
    // HIT AND STAY (2 Jan): high three-quarter, ~40 degrees, house
    // fills about 70% of the frame; red at the centre, blue flying
    // out, groove leading in, no stone cut by the frame.
    C: { pos: [-0.78, 2.95, -3.05], tgt: [0.25, 0, 0.15], fov: 44 },
  },
  end: {
    C: { pos: [-1.60, 1.50, -3.78], tgt: [0.84, 0.52, 0.12], fov: 48 },
  },
  // Delivery (shot 04 candidate): A side profile, B above, C the
  // picked front camera — very low at ice level, slightly in front
  // of the thrower and stepped to his broom/sliding-leg side, so the stone
  // is large in the foreground, the whole lunge fits behind it and
  // the neon groove runs under the stone toward the viewer. The
  // crowd and original banners fill both sides behind him.
  delivery: {
    A: { pos: [4.50, 4.00, 1.50], tgt: [1.00, 0, -2.25], fov: 48 },
    B: { pos: [5.00, 5.50, 1.00], tgt: [1.00, 0, -2.75], fov: 44 },
    C: { pos: [-1.18, 0.48, -6.75], tgt: [0.02, 0.36, -8.90], fov: 40 },
  },
};
export const SHOT_PICK = { cover: 'C', top: 'C', groove: 'C', end: 'C', delivery: 'C' };
function shotCamFor(state) {
  if (!state.shotCam) return null;
  const table = SHOT_CAMS[state.view];
  if (!table) return null;
  return table[state.camVariant] || table[SHOT_PICK[state.view]];
}

const NEON = {
  navy: 0x071633, navyWall: 0x0a1e42, edge: 0x4b0a80,
  core: 0x9b1dff, bright: 0xc77dff, highlight: 0xf0dcff, gold: 0xffd34d,
};
// Light-and-impact trial (2 Jan): the groove is a narrow dark navy
// channel cut into white ice, so the violet light inside it can
// actually glow. Same offsets/heights as the purple trial (shape,
// cameras, players, crowd, ice, rules and physics frozen); only
// the cross-section colours change — navy walls, a violet bed that
// narrows to the centre, and the white-violet spine ribbon laid on
// top in rebuildGrooves. A navy under-ribbon peeks out both sides
// with crisp edges. No wide pale halo, no haze, no banding.
const CHANNEL_HOT = [
  [-0.62, 0.008, 0x071633], [-0.55, 0.034, 0x12265e], [-0.47, 0.016, 0x0a1e42],
  [-0.38, 0.005, 0x141b4d], [-0.26, 0.007, 0x6a0fb8], [-0.12, 0.010, 0x9b1dff],
  [0.00, 0.011, 0xb44dff],
  [0.12, 0.010, 0x9b1dff], [0.26, 0.007, 0x6a0fb8], [0.38, 0.005, 0x141b4d],
  [0.47, 0.016, 0x0a1e42], [0.55, 0.034, 0x12265e], [0.62, 0.008, 0x071633],
];
const CHANNEL_COLD = [
  [-0.62, 0.008, 0x060f28], [-0.55, 0.028, 0x0e1e4a], [-0.47, 0.013, 0x081736],
  [-0.38, 0.004, 0x10163e], [-0.26, 0.006, 0x4b0a80], [-0.12, 0.008, 0x7113c4],
  [0.00, 0.009, 0x8a1ae0],
  [0.12, 0.008, 0x7113c4], [0.26, 0.006, 0x4b0a80], [0.38, 0.004, 0x10163e],
  [0.47, 0.013, 0x081736], [0.55, 0.028, 0x0e1e4a], [0.62, 0.008, 0x060f28],
];

// Shot 03 only: same navy channel, violet bed a touch hotter so it
// keeps its saturation at the high side angle.
const CHANNEL_CRISP = [
  [-0.62, 0.008, 0x071633], [-0.55, 0.034, 0x162c6e], [-0.47, 0.016, 0x0a1e42],
  [-0.38, 0.005, 0x171d55], [-0.26, 0.007, 0x7e14d6], [-0.12, 0.010, 0xa63dff],
  [0.00, 0.011, 0xc77dff],
  [0.12, 0.010, 0xa63dff], [0.26, 0.007, 0x7e14d6], [0.38, 0.005, 0x171d55],
  [0.47, 0.016, 0x0a1e42], [0.55, 0.034, 0x162c6e], [0.62, 0.008, 0x071633],
];

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Short smooth alpha fade at both ends of a groove ribbon: the
// safe-candidate groove geometry/material below is restored exactly
// (full width, blunt ends — no pointed taper, no frayed strands);
// the ONLY addition is this fade, carried in uv.x (0 at either end,
// 1 once a short stretch in) times a black-to-white alphaMap.
let endFadeTex = null;
function getFadeTex() {
  if (!endFadeTex) {
    endFadeTex = canvasTexture(256, 1, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#000000');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return endFadeTex;
}
function endFadeUvs(pts, vertsPerPt, fadeCap = 0.55) {
  getFadeTex();
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const total = cum[cum.length - 1] || 1;
  const fadeLen = Math.min(fadeCap, total * 0.18);
  const uv = [];
  for (const d of cum) {
    const k = Math.max(0, Math.min(1, Math.min(d, total - d) / fadeLen));
    const u = k * k * (3 - 2 * k);
    for (let v = 0; v < vertsPerPt; v++) uv.push(u, 0.5);
  }
  return uv;
}

// Flat ribbon following 2D game points, laid on the ice.
// (safe-candidate geometry/material; fadeEnds adds only the alpha
// fade above, never a width change.)
function ribbon(points, width, color, opacity, y, fadeEnds = false, unmapped = false) {
  if (!points || points.length < 2) return null;
  const pts = points.map((p) => toWorld(p.x, p.y));
  const pos = [];
  const idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    pos.push(pts[i].x + nx * width / 2, y, pts[i].z + nz * width / 2);
    pos.push(pts[i].x - nx * width / 2, y, pts[i].z - nz * width / 2);
    if (i > 0) {
      const q = (i - 1) * 2;
      idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (fadeEnds)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(endFadeUvs(pts, 2, typeof fadeEnds === 'number' ? fadeEnds : 0.55), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Unmapped ribbons are light (navy channel, white-hot spine):
  // unlit basic material so the hex reads true at every camera
  // angle instead of going grey under the arena lights.
  const m = new THREE.Mesh(g, unmapped
    ? new THREE.MeshBasicMaterial({
        color, transparent: opacity < 1 || fadeEnds, opacity,
        depthWrite: opacity >= 1 && !fadeEnds,
        alphaMap: fadeEnds ? endFadeTex : null, toneMapped: false,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshStandardMaterial({
        color, transparent: opacity < 1 || fadeEnds, opacity, roughness: 0.55,
        metalness: 0.15, depthWrite: opacity >= 1 && !fadeEnds,
        alphaMap: fadeEnds ? endFadeTex : null, toneMapped: true,
        polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,
      }));
  m.receiveShadow = true;
  return m;
}

// Thick dashed ribbon on the ice: the no-groove ghost path, drawn
// segment by segment so the dashes stay fat at thumbnail size (a
// 1px LineDashedMaterial vanishes when the sheet is shrunk).
function dashedRibbon(points, width, color, y, markEnd = true) {
  if (!points || points.length < 2) return null;
  const group = new THREE.Group();
  let run = [points[0]];
  let acc = 0;
  let drawing = true;
  const flush = () => {
    if (drawing && run.length > 1) {
      const seg = ribbon(run, width, color, 0.95, y);
      if (seg) group.add(seg);
    }
  };
  for (let i = 1; i < points.length; i++) {
    acc += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    run.push(points[i]);
    if (acc >= (drawing ? 34 : 24)) {
      flush();
      run = [points[i]];
      acc = 0;
      drawing = !drawing;
    }
  }
  flush();
  if (!markEnd) return group;
  // Red X where the ghost stone stops: the miss, marked on the ice.
  const end = points[points.length - 1];
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const dx = Math.cos(a) * 30, dy = Math.sin(a) * 30;
    const bar = ribbon(
      [{ x: end.x - dx, y: end.y - dy }, { x: end.x + dx, y: end.y + dy }],
      0.055, color, 0.95, y + 0.002);
    if (bar) group.add(bar);
  }
  return group;
}

// Deterministic ice spray: white chips kicked up behind a sliding
// stone and under the brush pads. Seeded, so two renders match.
let shardTex = null;
function getShardTex() {
  // Irregular shard sprite (own art): a jagged ice splinter, never a
  // square point — big white squares read as a rendering glitch.
  if (!shardTex) {
    shardTex = canvasTexture(64, 64, (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.moveTo(32, 4); ctx.lineTo(42, 26); ctx.lineTo(60, 34);
      ctx.lineTo(40, 40); ctx.lineTo(36, 60); ctx.lineTo(26, 42);
      ctx.lineTo(6, 38); ctx.lineTo(24, 28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(190,220,245,0.8)';
      ctx.beginPath(); ctx.moveTo(32, 14); ctx.lineTo(38, 30);
      ctx.lineTo(30, 44); ctx.lineTo(24, 28); ctx.closePath(); ctx.fill();
    });
  }
  return shardTex;
}
function sprayAt(x, y, count, spread, seed, size = 0.0135) {
  getShardTex();
  const pos = [];
  let s = seed >>> 0 || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < count; i++) {
    const p = toWorld(x + (rnd() - 0.5) * spread, y + (rnd() - 0.5) * spread);
    pos.push(p.x, 0.015 + rnd() * 0.10, p.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({
    color: 0xffffff, size, map: shardTex, alphaTest: 0.08,
    transparent: true, opacity: 0.9, depthWrite: false,
  }));
}

// ---- Light kit (comet groove + impact burst), all generated in
// code, all flat on the ice BEHIND/BETWEEN the stones: depth test
// stays on, so a stone body always occludes the centre of its own
// flare and no handle, colour or face is ever washed out. Every
// material is toneMapped:false so the violet/gold hex reads true
// on white ice. Seeded, so two renders are byte-identical.
export const COMET_LENS_CIRCLES = 3; // brief: 3 or 4 at most
const STONE_W = 48 * SCALE;          // one stone width, metres

function seededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Impact burst geometry, pure and testable: ray lengths in metres,
// longest ray = burst radius. Diameter lands at 2-2.5 stone widths
// by construction (max ray 1.02-1.18 stone widths, doubled).
export function impactBurstSpec(seed) {
  const rnd = seededRng(seed);
  const rays = [];
  for (let i = 0; i < 14; i++) {
    rays.push({
      angle: (i / 14) * Math.PI * 2 + (rnd() - 0.5) * 0.30,
      len: STONE_W * (0.65 + rnd() * 0.50),       // varied lengths
      gold: i % 3 === 1,
    });
  }
  rays[0].len = STONE_W * 1.18;                   // pin the diameter
  const shards = [];
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, r = 0.16 + rnd() * 0.46;
    shards.push({ dx: Math.cos(a) * r, dy: Math.sin(a) * r,
      h: 0.02 + rnd() * 0.13 });
  }
  return { rays, shards, diameter: 2 * Math.max(...rays.map((r) => r.len)) };
}

// Tapered light ribbon along game points (head first): width and
// brightness fall to a point at the tip. Vertex colours carry the
// white-hot -> violet falloff; uv.x carries the alpha fade.
function taperedRibbon(points, headWidth, headHex, tipHex, opacity, y) {
  if (!points || points.length < 2) return null;
  const pts = points.map((p) => toWorld(p.x, p.y));
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const total = cum[cum.length - 1] || 1;
  const pos = [], col = [], uv = [], idx = [];
  const cHead = new THREE.Color(headHex), cTip = new THREE.Color(tipHex), c = new THREE.Color();
  for (let i = 0; i < pts.length; i++) {
    const k = cum[i] / total;                       // 0 head, 1 tip
    const wdt = headWidth * Math.pow(1 - k, 0.72);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    pos.push(pts[i].x + nx * wdt / 2, y, pts[i].z + nz * wdt / 2);
    pos.push(pts[i].x - nx * wdt / 2, y, pts[i].z - nz * wdt / 2);
    c.copy(cHead).lerp(cTip, Math.pow(k, 0.6));
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    uv.push(1 - k, 0.5, 1 - k, 0.5);
    if (i > 0) {
      const q = (i - 1) * 2;
      idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity, toneMapped: false,
    alphaMap: getFadeTex(), depthWrite: false, side: THREE.DoubleSide,
  }));
  m.renderOrder = 5;
  return m;
}

let radialTex = null, ringTex = null;
function getRadialTex() {
  if (!radialTex) radialTex = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
  return radialTex;
}
function getRingTex() {
  if (!ringTex) ringTex = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.72, 'rgba(255,255,255,0)');
    g.addColorStop(0.86, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
  return ringTex;
}
// Soft flat disc/ring on the ice (flare, halo, flash, shockwave).
function flatGlow(x, y, diameter, hex, opacity, yWorld, ring = false) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(diameter, diameter),
    new THREE.MeshBasicMaterial({
      map: ring ? getRingTex() : getRadialTex(), color: hex,
      transparent: true, opacity, toneMapped: false, depthWrite: false,
    }));
  const v = toWorld(x, y);
  m.rotation.x = -Math.PI / 2;
  m.position.set(v.x, yWorld, v.z);
  m.renderOrder = 5;
  return m;
}
// Thin tapered star rays flat on the ice around a game point.
// rays: [{angle (game space), len (m), hex}] — short and thin,
// never spikes, never a square glitch.
function starRays(cx, cy, rays, baseWidth, opacity, yWorld) {
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  rays.forEach((r, i) => {
    const ux = Math.cos(r.angle), uy = Math.sin(r.angle);
    const px = -uy, py = ux, r0 = 0.10 / SCALE, r1 = r.len / SCALE;
    const bw = (baseWidth / SCALE) / 2;
    const tri = [
      [cx + ux * r0 + px * bw, cy + uy * r0 + py * bw],
      [cx + ux * r0 - px * bw, cy + uy * r0 - py * bw],
      [cx + ux * r1, cy + uy * r1],
    ];
    for (const [gx, gy] of tri) {
      const v = toWorld(gx, gy);
      pos.push(v.x, yWorld, v.z);
    }
    c.setHex(r.hex);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    idx.push(i * 3, i * 3 + 1, i * 3 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity, toneMapped: false,
    depthWrite: false, side: THREE.DoubleSide,
  }));
  m.renderOrder = 5;
  return m;
}

// Groove as a channel carved into the ice: a profiled ribbon whose
// rim crest catches light, inner walls fall into shadow and the bed
// glows neon violet (toneMapped off, so the hex reads true).
function channelRibbon(points, width, profile, fadeEnds = false) {
  if (!points || points.length < 2) return null;
  const pts = points.map((p) => toWorld(p.x, p.y));
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    for (const [frac, y, hex] of profile) {
      pos.push(pts[i].x + nx * frac * width, y, pts[i].z + nz * frac * width);
      c.setHex(hex); col.push(c.r, c.g, c.b);
    }
    if (i > 0) {
      const q = (i - 1) * profile.length;
      for (let k = 0; k < profile.length - 1; k++) {
        idx.push(q + k, q + k + 1, q + k + profile.length,
                 q + k + 1, q + k + profile.length + 1, q + k + profile.length);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (fadeEnds)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(
      endFadeUvs(pts, profile.length, typeof fadeEnds === 'number' ? fadeEnds : 0.55), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Unlit: the navy walls and violet bed are emitted light, not a
  // lit surface — vertex colours read true from every camera.
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    vertexColors: true, toneMapped: false,
    transparent: fadeEnds, depthWrite: !fadeEnds,
    alphaMap: fadeEnds ? endFadeTex : null,
    side: THREE.DoubleSide,
  }));
  m.receiveShadow = true;
  return m;
}


// Merge static arena geometry (apron, strips, house discs, lines,
// tiers, rails) into ONE vertex-coloured mesh: ~30 draw calls become 1.
function mergeStatic(parts) {
  const pos = [], nor = [], col = [];
  const c = new THREE.Color();
  for (const { geo, matrix, color } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(matrix);
    const pa = g.attributes.position, na = g.attributes.normal;
    c.setHex(color);
    for (let i = 0; i < pa.count; i++) {
      pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
      nor.push(na.getX(i), na.getY(i), na.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.85 }));
  mesh.receiveShadow = true;
  return mesh;
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(),
  _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
function flatPart(geo, x, y, z, color, ry = 0) {
  _e.set(-Math.PI / 2, 0, ry); _q.setFromEuler(_e); _v.set(x, y, z);
  return { geo, matrix: new THREE.Matrix4().compose(_v.clone(), _q.clone(), _one), color };
}
function boxPart(w, h, d, x, y, z, color, ry = 0) {
  _e.set(0, ry, 0); _q.setFromEuler(_e); _v.set(x, y, z);
  return { geo: new THREE.BoxGeometry(w, h, d),
    matrix: new THREE.Matrix4().compose(_v.clone(), _q.clone(), _one), color };
}
function disposeGroup(group) {
  if (!group) return;
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material])
      .forEach((m) => { if (m.map && m.map !== shardTex && m.map !== radialTex &&
        m.map !== ringTex && m.alphaMap !== endFadeTex) m.map.dispose(); m.dispose(); });
  });
}

function buildArena(scene) {
  // Apron, strips, house discs and sheet lines: merged static mesh.
  const statics = [];
  statics.push(flatPart(new THREE.PlaneGeometry(46, 46), 0, -0.02, -4, 0x7e97b2));
  for (const lx of [-6.4, 6.4]) {
    statics.push(flatPart(new THREE.PlaneGeometry(2.6, 15.6), lx, -0.012, -4.1, 0x93adc4));
  }
  // Pebbled sheet: own procedural ice, never plain white. One
  // non-repeating 1024 canvas over the whole sheet so a cool-to-warm
  // gradient and arena light pools sit in world space: cool blue at
  // the hack end, warm pools over the house, darker cool edges.
  // Pebble = thousands of seeded droplets, each a soft shadow crescent
  // plus a bright specular dot, so the surface sparkles like real
  // pebbled curling ice instead of reading as flat paper. Rings and
  // stones are drawn above it and keep full contrast.
  const iceTex = canvasTexture(768, 1536, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#c7dcee'); grad.addColorStop(0.38, '#ddeaf5');
    grad.addColorStop(0.72, '#eee9d6'); grad.addColorStop(1, '#f4e3ba');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    // Broad tonal patches (flooded layers / worn lanes).
    let seed = 29;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = rnd() * h, r = 60 + rnd() * 220;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const warm = rnd() > 0.55;
      g.addColorStop(0, warm ? 'rgba(255,226,178,0.06)' : 'rgba(150,190,225,0.07)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    // Arena light pools: warm ellipses down the sheet.
    for (const [fx, fy, fr] of [[0.5,0.16,0.42],[0.42,0.44,0.48],[0.58,0.68,0.5],[0.5,0.9,0.46]]) {
      const x = fx * w, y = fy * h, r = fr * w;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,240,205,0.15)');
      g.addColorStop(0.55, 'rgba(255,232,190,0.06)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 1.7);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.restore();
    }
    // Pebble droplets with highlight + shadow crescent.
    for (let i = 0; i < 6500; i++) {
      const x = rnd() * w, y = rnd() * h, r = 0.8 + rnd() * 1.7;
      ctx.fillStyle = 'rgba(110,150,190,0.07)';
      ctx.beginPath(); ctx.arc(x, y + r * 0.45, r, 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.08 + rnd() * 0.14})`;
      ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.72, 0, 7); ctx.fill();
    }
    // Skate / brush scratches and stone-running lanes.
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = rnd() > 0.5 ? 'rgba(140,175,210,0.10)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 0.8 + rnd() * 1.6;
      ctx.beginPath();
      const x = rnd() * w, y = rnd() * h;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rnd() - 0.5) * 40, y + 60 + rnd() * 160,
        x + (rnd() - 0.5) * 70, y + 140 + rnd() * 260);
      ctx.stroke();
    }
    // Cool darker edges so the sheet centre pops.
    const edge = ctx.createLinearGradient(0, 0, w, 0);
    edge.addColorStop(0, 'rgba(70,110,160,0.16)');
    edge.addColorStop(0.16, 'rgba(70,110,160,0)');
    edge.addColorStop(0.84, 'rgba(70,110,160,0)');
    edge.addColorStop(1, 'rgba(70,110,160,0.16)');
    ctx.fillStyle = edge; ctx.fillRect(0, 0, w, h);
  });
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 15.6),
    new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.24, metalness: 0.06 }));
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set(0, 0, -4.1);
  sheet.receiveShadow = true;
  scene.add(sheet);
  // House rings at the game's own radii + sheet lines, into the merge.
  statics.push(flatPart(new THREE.CircleGeometry(HOUSE.r12 * SCALE, 56), 0, 0.003, 0, 0x2456b8));
  statics.push(flatPart(new THREE.CircleGeometry(HOUSE.r8 * SCALE, 48), 0, 0.005, 0, 0xf4f7fa));
  statics.push(flatPart(new THREE.CircleGeometry(HOUSE.r4 * SCALE, 40), 0, 0.007, 0, 0xc22424));
  statics.push(flatPart(new THREE.CircleGeometry(HOUSE.button * SCALE, 28), 0, 0.009, 0, 0xf4f7fa));
  statics.push(flatPart(new THREE.PlaneGeometry(0.035, 15.2), 0, 0.004, -4.1, 0x7d9cc4));
  statics.push(flatPart(new THREE.PlaneGeometry(7.4, 0.06), 0, 0.004, (HOG_X - HOUSE.x) * SCALE, 0xd96a6a));
  statics.push(flatPart(new THREE.PlaneGeometry(7.4, 0.045), 0, 0.004, 0, 0x7d9cc4));
  statics.push(flatPart(new THREE.PlaneGeometry(7.4, 0.045), 0, 0.004, (HACK.x - HOUSE.x) * SCALE, 0x7d9cc4));
  statics.push(flatPart(new THREE.PlaneGeometry(0.05, 15.6), -3.55, 0.004, -4.1, 0x7d9cc4));
  statics.push(flatPart(new THREE.PlaneGeometry(0.05, 15.6), 3.55, 0.004, -4.1, 0x7d9cc4));
  // Hack footholds behind the delivery stone.
  statics.push(boxPart(0.34, 0.05, 0.10, -0.14, 0.025, (HACK.x - HOUSE.x) * SCALE - 0.30, 0x33475e));
  statics.push(boxPart(0.34, 0.05, 0.10, 0.20, 0.025, (HACK.x - HOUSE.x) * SCALE - 0.30, 0x33475e));

  // Boards with the wordmark, both sides and behind the house.
  const boardTex = canvasTexture(1024, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f2f5f9'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#14335e'; ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = '#d92b2b'; ctx.fillRect(0, h - 8, w, 8);
    // No wordmark on the boards: repeated text always cropped at a
    // frame edge or hid behind a player. A plain stripe-and-diamond
    // motif reads clean at any crop; the HUD carries the name.
    for (let i = 0; i < 12; i++) {
      const cx = 44 + i * 86;
      ctx.fillStyle = i % 2 ? '#d92b2b' : '#e8a812';
      ctx.beginPath();
      ctx.moveTo(cx, 20); ctx.lineTo(cx + 16, h / 2);
      ctx.lineTo(cx, h - 20); ctx.lineTo(cx - 16, h / 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#14335e';
      ctx.fillRect(cx + 28, h / 2 - 3, 30, 6);
    }
  });
  boardTex.wrapS = THREE.RepeatWrapping;
  const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 });
  const board = (w, x, z, ry) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, 0.09), boardMat);
    b.position.set(x, 0.25, z); b.rotation.y = ry;
    b.castShadow = true; b.receiveShadow = true;
    scene.add(b);
    statics.push(boxPart(w, 0.05, 0.13, x, 0.525, z, 0x14335e, ry));
  };
  board(15.6, -3.95, -4.1, -Math.PI / 2);
  board(15.6, 3.95, -4.1, Math.PI / 2);
  board(8.0, 0, 3.55, 0);
  board(8.0, 0, -11.85, 0);

  // Seated crowd: two stepped rows beyond the far board and behind
  // the house. Instanced torsos + shoulders + heads, dark and soft.
  const crowdAt = [];
  let seed = 41;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let row = 0; row < 3; row++) {
    for (let z = -11.4; z < 3.3; z += 0.52) {
      if (rnd() < 0.10) continue;
      crowdAt.push({ x: 4.85 + row * 0.60, y: 0.36 + row * 0.50, z: z + rnd() * 0.18, s: 0.88 + rnd() * 0.30, arm: rnd(), yaw: -Math.PI / 2, lean: (rnd() - 0.5) * 0.14 });
      if (rnd() < 0.10) continue;
      crowdAt.push({ x: -4.85 - row * 0.60, y: 0.36 + row * 0.50, z: z + rnd() * 0.18, s: 0.88 + rnd() * 0.30, arm: rnd(), yaw: Math.PI / 2, lean: (rnd() - 0.5) * 0.14 });
    }
    for (let x = -3.7; x < 3.8; x += 0.52) {
      if (rnd() < 0.10) continue;
      crowdAt.push({ x: x + rnd() * 0.18, y: 0.36 + row * 0.50, z: 4.45 + row * 0.60, s: 0.88 + rnd() * 0.30, arm: rnd(), yaw: Math.PI, lean: (rnd() - 0.5) * 0.14 });
    }
  }
  for (let row = 0; row < 3; row++) {
    const th = 0.36 + row * 0.50;
    statics.push(boxPart(0.60, th, 15.4, 4.85 + row * 0.60, th / 2, -4.1, 0x3a4e66));
    statics.push(boxPart(0.60, th, 15.4, -4.85 - row * 0.60, th / 2, -4.1, 0x3a4e66));
    statics.push(boxPart(7.8, th, 0.60, 0, th / 2, 4.45 + row * 0.60, 0x3a4e66));
  }
  scene.add(mergeStatic(statics));
  // Seated spectators: short wide torsos, a shoulder mass, small heads,
  // dark desaturated winter colours — a soft dark band, never pins.
  // People, not pawns (step 3): painted-in-code face + jacket
  // textures on instanced geometry. Instance colour tints the white
  // texture (skin / coat), the dark painted eyes, mouth, zip and
  // stripes stay dark. Hair caps / beanies and scarves are separate
  // instanced meshes; everyone faces the sheet with a slight lean.
  const faceTex = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    const cx = w * 0.25; // sphere UV: +Z face centre sits at u=0.25
    ctx.fillStyle = '#3a2a1c'; ctx.fillRect(0, 0, w, 26); // hairline
    ctx.fillStyle = '#14100c';
    for (const dx of [-17, 17]) {
      ctx.beginPath(); ctx.arc(cx + dx, 58, 5.5, 0, 7); ctx.fill();
      ctx.fillRect(cx + dx - 10, 44, 20, 4); // brow
    }
    ctx.fillStyle = 'rgba(160,90,60,0.55)';
    ctx.beginPath(); ctx.arc(cx, 72, 4, 0, 7); ctx.fill(); // nose shade
    ctx.strokeStyle = '#7a3324'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, 82, 11, 0.25, Math.PI - 0.25); ctx.stroke(); // smile
    ctx.fillStyle = 'rgba(220,120,90,0.35)';
    for (const dx of [-30, 30]) { ctx.beginPath(); ctx.arc(cx + dx, 76, 8, 0, 7); ctx.fill(); }
  });
  const coatTex = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(0, 88, w, 14); // hem band
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(0, 30, w, 9); // chest stripe
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-3, 0, 6, h); ctx.fillRect(w - 3, 0, 6, h); // zip at u=0 seam (front)
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(28, 96, 34, 20); ctx.fillRect(w - 62, 96, 34, 20); // pockets
    for (let x = 0; x < w; x += 16) { // fabric folds
      ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(x, 0, 5, h);
    }
  });
  coatTex.wrapS = THREE.RepeatWrapping;
  const bodyGeo = new THREE.CylinderGeometry(0.145, 0.185, 0.32, 9);
  const shoulderGeo = new THREE.SphereGeometry(0.155, 8, 5);
  const headGeo = new THREE.SphereGeometry(0.076, 10, 7);
  const hairGeo = new THREE.SphereGeometry(0.081, 9, 5, 0, Math.PI * 2, 0, 1.95);
  const scarfGeo = new THREE.TorusGeometry(0.088, 0.030, 5, 10);
  scarfGeo.rotateX(Math.PI / 2);
  const crowdMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const bodies = new THREE.InstancedMesh(bodyGeo,
    new THREE.MeshStandardMaterial({ map: coatTex, roughness: 0.92 }), crowdAt.length);
  const shoulders = new THREE.InstancedMesh(shoulderGeo, crowdMat(), crowdAt.length);
  const heads = new THREE.InstancedMesh(headGeo,
    new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.8 }), crowdAt.length);
  const hairs = new THREE.InstancedMesh(hairGeo, crowdMat(), crowdAt.length);
  const scarves = new THREE.InstancedMesh(scarfGeo, crowdMat(), crowdAt.length);
  const palette = [0xb3232a, 0x2456b8, 0xd98a06, 0x178a63, 0x7440a0, 0xd8d2c4, 0x12879c, 0xc94f82, 0x335f96, 0x9e2b23, 0xe0aa2e, 0x256b4e, 0x3a3f4a, 0x7a4a2b];
  const skins = [0xf2c491, 0xb98a64, 0x8a5a3b, 0xe8b088, 0x6e4530, 0xf7d7b0];
  const hairCols = [0x2b1c12, 0x111111, 0x8a5a2b, 0xd9b36a, 0x9a9a9a, 0x5a2e1a, 0xb01e24, 0x1d4fa1];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  const eul0 = new THREE.Euler();
  crowdAt.forEach((p, i) => {
    const body = palette[(i * 5 + ((i / 9) | 0)) % palette.length];
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); // facing dir
    eul0.set(p.lean, p.yaw, p.lean * 0.6); q.setFromEuler(eul0);
    m4.compose(new THREE.Vector3(p.x, p.y + 0.17 * p.s, p.z), q,
      new THREE.Vector3(p.s, p.s, p.s * 0.86));
    bodies.setMatrixAt(i, m4);
    bodies.setColorAt(i, col.setHex(body));
    m4.compose(new THREE.Vector3(p.x, p.y + 0.35 * p.s, p.z), q,
      new THREE.Vector3(p.s * 1.18, p.s * 0.62, p.s * 0.88));
    shoulders.setMatrixAt(i, m4);
    shoulders.setColorAt(i, col.setHex(body).multiplyScalar(1.10));
    m4.compose(new THREE.Vector3(p.x + fx * 0.012, p.y + 0.52 * p.s, p.z + fz * 0.012), q,
      new THREE.Vector3(p.s * 0.94, p.s * 1.08, p.s));
    heads.setMatrixAt(i, m4);
    heads.setColorAt(i, col.setHex(skins[i % skins.length]));
    m4.compose(new THREE.Vector3(p.x - fx * 0.014, p.y + 0.545 * p.s, p.z - fz * 0.014), q,
      new THREE.Vector3(p.s * 0.98, p.s * 0.92, p.s * 1.02));
    hairs.setMatrixAt(i, m4);
    hairs.setColorAt(i, col.setHex(hairCols[(i * 3) % hairCols.length]));
    m4.compose(new THREE.Vector3(p.x, p.y + 0.425 * p.s, p.z), q,
      new THREE.Vector3(p.s, p.s, p.s));
    scarves.setMatrixAt(i, m4);
    scarves.setColorAt(i, col.setHex(palette[(i * 5 + 3) % palette.length]));
  });
  q.identity();
  scene.add(bodies, shoulders, heads, hairs, scarves);
  // Natural crowd arms, two segments with an elbow bend — raised in
  // a V, clapping overhead, one hand up holding a flag, or resting
  // down along the body. Never a straight horizontal T-pose.
  const armGeo = new THREE.CylinderGeometry(0.032, 0.042, 0.24, 6);
  armGeo.translate(0, 0.12, 0);
  const foreGeo = new THREE.CylinderGeometry(0.026, 0.034, 0.22, 6);
  foreGeo.translate(0, 0.11, 0);
  const handGeo = new THREE.SphereGeometry(0.038, 6, 5);
  const arms = new THREE.InstancedMesh(armGeo, crowdMat(), crowdAt.length * 2);
  const fores = new THREE.InstancedMesh(foreGeo, crowdMat(), crowdAt.length * 2);
  const hands = new THREE.InstancedMesh(handGeo, crowdMat(), crowdAt.length * 2);
  const eul = new THREE.Euler();
  crowdAt.forEach((p, i) => {
    const body = palette[(i * 5 + ((i / 9) | 0)) % palette.length];
    const kind = p.arm > 0.86 ? 'flag' : p.arm > 0.62 ? 'raised'
      : p.arm > 0.40 ? 'clap' : 'rest';
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1; // -1 left, +1 right
      // tilt: rotation about Z; 0 = straight up, PI = straight down.
      let upper, fore;
      if (kind === 'raised') { upper = side * 0.42; fore = side * 0.18; }
      else if (kind === 'clap') { upper = side * 0.55; fore = -side * 0.38; }
      else if (kind === 'flag' && k === 1) { upper = 0.30; fore = 0.05; }
      else if (kind === 'flag') { upper = side * 2.72; fore = side * 2.45; }
      else { upper = side * 2.80; fore = side * 2.55; }
      // Right vector in world space, so side-stand arms spread
      // along the stand, not toward/away from the sheet.
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      const sh = new THREE.Vector3(p.x + rx * side * 0.16 * p.s,
        p.y + 0.37 * p.s, p.z + rz * side * 0.16 * p.s);
      const dirOf = (tilt) => new THREE.Vector3(
        rx * -Math.sin(tilt), Math.cos(tilt), rz * -Math.sin(tilt)).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      m4.compose(sh, q.setFromUnitVectors(up, dirOf(upper)),
        new THREE.Vector3(p.s, p.s, p.s));
      arms.setMatrixAt(i * 2 + k, m4);
      arms.setColorAt(i * 2 + k, col.setHex(body).multiplyScalar(0.92));
      const el = sh.clone().addScaledVector(dirOf(upper), 0.24 * p.s);
      m4.compose(el, q.setFromUnitVectors(up, dirOf(fore)),
        new THREE.Vector3(p.s, p.s, p.s));
      fores.setMatrixAt(i * 2 + k, m4);
      fores.setColorAt(i * 2 + k, col.setHex(body).multiplyScalar(0.98));
      const ha = el.clone().addScaledVector(dirOf(fore), 0.22 * p.s);
      m4.compose(ha, q.identity(), new THREE.Vector3(p.s, p.s, p.s));
      hands.setMatrixAt(i * 2 + k, m4);
      hands.setColorAt(i * 2 + k, col.setHex(skins[i % skins.length]));
    }
  });
  q.identity();
  scene.add(arms, fores, hands);
  // Hand flags in the stands: instanced poles + flags (2 draw calls).
  const flagCols = [0xd92b2b, 0x2456d6, 0xffd34d, 0xffffff];
  const flagAt = crowdAt.filter((p) => p.arm > 0.86);
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a93a0, roughness: 0.6 }),
    Math.max(1, flagAt.length));
  const flags = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.42, 0.26),
    new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }),
    Math.max(1, flagAt.length));
  flagAt.forEach((p, i) => {
    _e.set(0, 0, -0.18); _q.setFromEuler(_e); _v.set(p.x + 0.22, p.y + 0.85, p.z);
    poles.setMatrixAt(i, _m4.compose(_v, _q, _one));
    _e.set(0, (i % 5) * 0.35 - 0.7, 0); _q.setFromEuler(_e); _v.set(p.x + 0.42, p.y + 1.12, p.z);
    flags.setMatrixAt(i, _m4.compose(_v, _q, _one));
    flags.setColorAt(i, col.setHex(flagCols[i % 4]));
  });
  poles.count = flags.count = flagAt.length;
  scene.add(poles, flags);
  // Hand signs in the stands: painted-in-code placards.
  const signTex = canvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f7f3e8'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#14335e'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#b01e24'; ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('SWEEP!', w / 2, 72);
    ctx.fillStyle = '#e8a812';
    ctx.beginPath(); ctx.moveTo(w/2, 92); ctx.lineTo(w/2 + 30, 118);
    ctx.lineTo(w/2, 144); ctx.lineTo(w/2 - 30, 118); ctx.closePath(); ctx.fill();
  });
  const signAt = crowdAt.filter((p) => p.arm > 0.16 && p.arm <= 0.30);
  const signs = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.58, 0.36),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.9, side: THREE.DoubleSide }),
    Math.max(1, signAt.length));
  signAt.forEach((p, i) => {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    _e.set(-0.12, p.yaw, (i % 3 - 1) * 0.10); _q.setFromEuler(_e);
    _v.set(p.x + fx * 0.10, p.y + 1.02 * p.s, p.z + fz * 0.10);
    signs.setMatrixAt(i, _m4.compose(_v, _q, _one));
  });
  signs.count = signAt.length;
  scene.add(signs);

  // Arena walls: pale panels with a light strip, closing the frame.
  const wallTex = canvasTexture(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#546b84'); grad.addColorStop(1, '#2e4156');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, 26, w, 12);
    ctx.fillStyle = 'rgba(20,51,94,0.16)';
    for (let x = 0; x < w; x += 128) ctx.fillRect(x, 0, 3, h);
    // Plain colour panels + bunting only — no banner text on the
    // wall. In the end shot the scoreboard and winner label cover
    // the top of the wall, so any words there read as cut-off
    // fragments; colour blocks survive any crop.
    const panels = ['#b01e24', '#14335e', '#1d4fa1', '#a87408'];
    panels.forEach((bg, i) => {
      const bx = 24 + i * 252;
      ctx.fillStyle = bg; ctx.fillRect(bx, 58, 228, 74);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.strokeRect(bx + 4, 62, 220, 66);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(bx + 114, 74); ctx.lineTo(bx + 140, 95);
      ctx.lineTo(bx + 114, 116); ctx.lineTo(bx + 88, 95);
      ctx.closePath(); ctx.fill();
    });
    const bunt = ['#d92b2b', '#ffd34d', '#2456d6', '#ffffff', '#1d9e75'];
    for (let x = 0; x < w; x += 42) {
      ctx.fillStyle = bunt[(x / 42) % 5];
      ctx.beginPath();
      ctx.moveTo(x, 168); ctx.lineTo(x + 42, 168); ctx.lineTo(x + 21, 206);
      ctx.closePath(); ctx.fill();
    }
    // (slogan removed with the banner text — same crop problem)
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
  const farWall = new THREE.Mesh(new THREE.PlaneGeometry(30, 7), wallMat);
  farWall.position.set(8.6, 3.5, -4.1); farWall.rotation.y = -Math.PI / 2;
  scene.add(farWall);
  const endWall = new THREE.Mesh(new THREE.PlaneGeometry(24, 7), wallMat);
  endWall.position.set(0, 3.5, 8.2); endWall.rotation.y = Math.PI;
  scene.add(endWall);
  // ---- Arena depth (step 2): rafters, hanging lights, a large
  // scoreboard, tiered-stand back walls and original banners, all
  // softly darker than the sheet so the play area pops. Everything
  // sits over the STANDS or behind the house, never over the sheet:
  // the top-down camera at 9.6 m must keep a clear view of the ice.
  const steel = [];
  for (const sx of [-6.7, 6.7]) { // longitudinal rafters over stands
    steel.push(boxPart(0.22, 0.34, 17.5, sx, 6.05, -4.0, 0x22344a));
    steel.push(boxPart(0.16, 0.22, 17.5, sx, 5.55, -4.0, 0x2c425c));
    for (let z = -11.5; z <= 3.6; z += 1.9) // truss diagonals (posts)
      steel.push(boxPart(0.10, 0.55, 0.10, sx, 5.80, z, 0x2c425c));
  }
  steel.push(boxPart(14.2, 0.34, 0.22, 0, 6.05, 6.9, 0x22344a)); // end rafter
  steel.push(boxPart(14.2, 0.22, 0.16, 0, 5.55, 6.9, 0x2c425c));
  for (let x = -6.4; x <= 6.5; x += 1.85)
    steel.push(boxPart(0.10, 0.55, 0.10, x, 5.80, 6.9, 0x2c425c));
  // Stand back walls + fascia, darker than the crowd in front.
  steel.push(boxPart(0.18, 2.5, 15.6, 6.62, 1.25, -4.1, 0x2e4156));
  steel.push(boxPart(0.18, 2.5, 15.6, -6.62, 1.25, -4.1, 0x2e4156));
  steel.push(boxPart(8.4, 2.5, 0.18, 0, 1.25, 6.25, 0x2e4156));
  steel.push(boxPart(0.24, 0.30, 15.6, 6.58, 2.62, -4.1, 0xa87408));
  steel.push(boxPart(0.24, 0.30, 15.6, -6.58, 2.62, -4.1, 0xa87408));
  steel.push(boxPart(8.4, 0.30, 0.24, 0, 2.62, 6.21, 0xa87408));
  // Hanging light fixtures over the stands: cable + shade (merged),
  // warm emissive discs (basic material, merged separately below).
  const lampDiscs = [];
  const lampAt = [];
  for (const sx of [-5.9, 5.9]) for (const z of [-9.5, -5.5, -1.5, 2.5]) lampAt.push([sx, z]);
  for (const x of [-4.2, 0, 4.2]) lampAt.push([x, 6.1]);
  for (const [lx, lz] of lampAt) {
    steel.push(boxPart(0.035, 1.15, 0.035, lx, 5.45, lz, 0x1a2839));
    steel.push({ geo: new THREE.CylinderGeometry(0.10, 0.34, 0.30, 12, 1, true),
      matrix: new THREE.Matrix4().makeTranslation(lx, 4.78, lz), color: 0x22344a });
    lampDiscs.push(flatPart(new THREE.CircleGeometry(0.27, 18), lx, 4.66, lz, 0xffe2a8));
  }
  scene.add(mergeStatic(steel));
  const lampMesh = mergeStatic(lampDiscs);
  lampMesh.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  scene.add(lampMesh);
  // Large scoreboard: original arena board, no live score (the HUD
  // owns the numbers; a painted score would contradict other shots).
  const boardFace = canvasTexture(1024, 320, (ctx, w, h) => {
    ctx.fillStyle = '#0d1b2c'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8a812'; ctx.lineWidth = 10; ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d'; ctx.font = '900 92px system-ui, sans-serif';
    ctx.fillText('GROOVEWRIGHT', w / 2, 118);
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillStyle = '#ff6b5e'; ctx.fillText('EMBER', w / 2 - 250, 225);
    ctx.fillStyle = '#ffffff'; ctx.fillText('vs', w / 2, 225);
    ctx.fillStyle = '#6ea8ff'; ctx.fillText('FJORD', w / 2 + 250, 225);
    ctx.fillStyle = '#9db8d4'; ctx.font = '700 38px system-ui, sans-serif';
    ctx.fillText('CARVE THE GROOVE · RIDE IT HOME', w / 2, 288);
  });
  const scoreMat = new THREE.MeshBasicMaterial({ map: boardFace });
  const scoreEnd = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.69), scoreMat);
  scoreEnd.position.set(0.4, 2.98, 8.05); scoreEnd.rotation.y = Math.PI;
  scene.add(scoreEnd);
  const scoreSide = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.0), scoreMat);
  scoreSide.position.set(8.45, 3.65, -3.4); scoreSide.rotation.y = -Math.PI / 2;
  scene.add(scoreSide);
  // Original hanging banners: team colours, gold diamond, monogram.
  const bannerTex = (bg, fg, word) => canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 8; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.moveTo(w/2, 70); ctx.lineTo(w/2 + 52, 150);
    ctx.lineTo(w/2, 230); ctx.lineTo(w/2 - 52, 150); ctx.closePath(); ctx.fill();
    ctx.fillStyle = bg; ctx.font = '900 64px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('GW', w / 2, 172);
    ctx.fillStyle = fg; ctx.font = '900 58px system-ui, sans-serif';
    word.split('').forEach((ch, i) => ctx.fillText(ch, w / 2, 310 + i * 62));
  });
  const banners = [
    [bannerTex('#8f161c', '#ffffff', 'EMBER'), -6.35, -6.5, Math.PI / 2],
    [bannerTex('#143a7a', '#ffffff', 'FJORD'), 6.35, -6.5, -Math.PI / 2],
    [bannerTex('#143a7a', '#ffffff', 'FJORD'), -6.35, 0.5, Math.PI / 2],
    [bannerTex('#8f161c', '#ffffff', 'EMBER'), 6.35, 0.5, -Math.PI / 2],
  ];
  for (const [tex, bx, bz, ry] of banners) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.3),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
    b.position.set(bx, 3.45, bz); b.rotation.y = ry;
    scene.add(b);
  }
  for (const [tex, bx] of [[bannerTex('#8f161c', '#ffffff', 'EMBER'), -4.6],
                           [bannerTex('#143a7a', '#ffffff', 'FJORD'), 4.6]]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.3),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
    b.position.set(bx, 3.15, 7.9); b.rotation.y = Math.PI;
    scene.add(b);
  }
  // Low quality hides crowd detail (arms/flags) and thins the crowd.
  return { crowdDetail: [arms, fores, hands, poles, flags, signs],
    crowdCore: [bodies, shoulders, heads, hairs, scarves], crowdCount: crowdAt.length };
}

export function createScene3D(container, hud) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true, powerPreference: 'high-performance' });
  // Blank-frame fix: the clear colour is the arena background, and
  // quality/resize changes are only APPLIED at the start of render()
  // (pendingQuality below), never between frames. renderer.setSize()
  // clears the WebGL drawing buffer; applying it outside the frame
  // let the compositor/screencast present one cleared (blank) frame —
  // the blank frames in the gameplay video. Applied inside render(),
  // the same task redraws before anything is presented.
  // Perf budget for a normal laptop at 60 fps: cap the pixel ratio,
  // and let main.js scale it down dynamically if frame times slip
  // (setQuality below). The crowd is instanced (6 draw calls for
  // ~500 people); the shadow map is 1024 and only re-rendered when
  // the frame counter says so — static shadows, refreshed at 6 Hz
  // while stones move, which the eye cannot catch on ice.
  let qualityScale = 1;
  let qualityMode = 'high'; // high: PR cap 1.5 + shadows; low: PR cap 1, no shadows, thin crowd
  let pendingQuality = null;
  const prCap = () => qualityMode === 'low' ? 1 : 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x5f7c9c);
  scene.fog = new THREE.Fog(0x5f7c9c, 26, 48);

  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 80);

  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x9db4c8, 1.5));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.6);
  key.position.set(-6, 11, -3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -9; key.shadow.camera.right = 9;
  key.shadow.camera.top = 10; key.shadow.camera.bottom = -10;
  key.shadow.camera.far = 32;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdcecfb, 1.35);
  fill.position.set(6, 5, 6);
  scene.add(fill);
  // Soft face fill from the broadcast camera side: skin reads bright,
  // no black shadow band across the eyes.
  const faceFill = new THREE.DirectionalLight(0xfff6e8, 0.85);
  faceFill.position.set(-5, 3.2, -6);
  scene.add(faceFill);
  // Warm rim/back light from behind the house: player shoulders
  // and beanies edge-light against the ice in cover/end shots.
  const rim = new THREE.DirectionalLight(0xffd9a8, 1.15);
  rim.position.set(2.5, 4.5, 9);
  scene.add(rim);
  scene.add(new THREE.AmbientLight(0xeaf2fb, 0.38));

  const arenaRefs = buildArena(scene);

  // Players: same skinned mesh, team kits. Sweeping pair + skip for the
  // team throwing, watching pair for the opponents.
  let variantSeq = 0;
  const makePlayer = (team) => {
    const p = buildSweeper(team, variantSeq++);
    scene.add(p.mesh);
    return p;
  };
  const teams = {};
  for (const team of ['red', 'blue']) {
    const sweepers = [0, 1].map(() => {
      const p = makePlayer(team);
      const broom = buildBroom(team); // parented to the wrist bone on pose
      return { p, broom };
    });
    const skip = makePlayer(team);
    const skipBroom = buildBroom(team);
    const watchers = [0, 1].map(() => {
      const p = makePlayer(team);
      const broom = buildBroom(team); // parented to the wrist bone on pose
      return { p, broom };
    });
    const thrower = makePlayer(team);
    const throwerBroom = buildBroom(team);
    teams[team] = { sweepers, skip, skipBroom, watchers, thrower, throwerBroom };
  }

  // Stone pool, granite with team cap, at game proportion.
  const stonePool = [];
  for (let i = 0; i < 16; i++) {
    const red = buildStone('red'); const blue = buildStone('blue');
    red.scale.setScalar(1.95); blue.scale.setScalar(1.95);
    red.visible = blue.visible = false;
    scene.add(red, blue);
    stonePool.push({ red, blue });
  }

  // Delivery stone shown in the thrower's hand before release.
  const deliveryStones = {};
  for (const team of ['red', 'blue']) {
    const ds = buildStone(team);
    ds.scale.setScalar(1.95);
    ds.visible = false;
    scene.add(ds);
    deliveryStones[team] = ds;
  }
  // Soft reflections + contact shadows on the ice (step 1): one
  // radial-gradient sprite texture, flattened ellipses pooled under
  // every stone and player, tinted by team kit for players and by
  // granite/cap for stones. Deterministic, no extra lights, cheap:
  // 28 transparent quads that follow the real positions each frame.
  const blobTex = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
  const blobGeo = new THREE.PlaneGeometry(1, 1);
  const makeBlob = (hex, opacity) => {
    const m = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({
      map: blobTex, color: hex, transparent: true, opacity,
      depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.visible = false;
    scene.add(m); return m;
  };
  const stoneBlobs = stonePool.map(() => ({
    shadow: makeBlob(0x1c2f47, 0.34), refl: makeBlob(0xffffff, 0.22) }));
  const playerBlobs = [];
  for (let i = 0; i < 12; i++) {
    playerBlobs.push({ shadow: makeBlob(0x1c2f47, 0.32), refl: makeBlob(0xffffff, 0.18) });
  }
  function updateBlobs(state) {
    state.stones.forEach((st, i) => {
      const b = stoneBlobs[i]; if (!b) return;
      const v = toWorld(st.x, st.y);
      const on = !st.dead;
      b.shadow.visible = b.refl.visible = on;
      if (!on) return;
      b.shadow.position.set(v.x + 0.07, 0.011, v.z + 0.10);
      b.shadow.scale.set(0.86, 0.72, 1);
      b.refl.position.set(v.x - 0.05, 0.012, v.z - 0.30);
      b.refl.scale.set(0.78, 1.28, 1);
      b.refl.material.color.setHex(st.team === 'red' ? 0xe8a0a0 : 0x9db9e8);
    });
    for (let i = state.stones.length; i < stoneBlobs.length; i++) {
      stoneBlobs[i].shadow.visible = stoneBlobs[i].refl.visible = false;
    }
    let k = 0;
    for (const team of ['red', 'blue']) {
      const t = teams[team];
      const people = [...t.sweepers.map((x) => x.p), t.skip,
        ...t.watchers.map((x) => x.p), t.thrower];
      for (const person of people) {
        const b = playerBlobs[k++]; if (!b) continue;
        const on = person.mesh.visible;
        b.shadow.visible = b.refl.visible = on;
        if (!on) continue;
        const pos = person.mesh.position;
        b.shadow.position.set(pos.x + 0.10, 0.011, pos.z + 0.14);
        b.shadow.scale.set(0.95, 0.80, 1);
        b.refl.position.set(pos.x - 0.06, 0.012, pos.z - 0.42);
        b.refl.scale.set(0.95, 1.90, 1);
        b.refl.material.color.setHex(team === 'red' ? 0xd98a8a : 0x8aa8d8);
      }
    }
  }
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 48),
    new THREE.MeshBasicMaterial({ color: 0xd92b2b, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  aimRing.rotation.x = -Math.PI / 2; aimRing.position.y = 0.02; aimRing.visible = false;
  scene.add(aimRing);
  const aimLockDot = new THREE.Mesh(new THREE.RingGeometry(0.10, 0.19, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
  aimLockDot.rotation.x = -Math.PI / 2; aimLockDot.position.y = 0.025;
  aimLockDot.visible = false;
  scene.add(aimLockDot);
  let grooveGroup = null;
  let grooveKey = '';
  let trailGroup = null;
  let predictedLine = null;
  let ghostGroup = null;
  let fxGroup = null;
  let hudKey = '';
  let hudControlsKey = '';
  let frameCount = 0;
  let lastView = null;
  const camTarget = new THREE.Vector3(0.42, 0, -2.78);
  const camPos = new THREE.Vector3(-3.7, 4.75, -6.9);

  function rebuildGrooves(grooves, heroTeam, crisp = false) {
    const keyStr = (crisp ? 'crisp:' : '') + grooves.length + ':' + (grooves[grooves.length - 1]?.x ?? 0).toFixed(0);
    if (keyStr === grooveKey) return;
    grooveKey = keyStr;
    if (grooveGroup) { scene.remove(grooveGroup); disposeGroup(grooveGroup); }
    grooveGroup = new THREE.Group();
    // Groove geometry/material restored exactly from tag
    // safe-candidate (per-carve ribbons: melt halo, channel, spine
    // at the safe widths/opacities/colours). The only addition is
    // the short smooth alpha fade at both ends (fadeEnds=true) —
    // no width taper, so no frayed pointed strands.
    const bySrc = new Map();
    for (const g of grooves) {
      if (!bySrc.has(g.src)) bySrc.set(g.src, { team: g.team, pts: [] });
      bySrc.get(g.src).pts.push(g);
    }
    for (const { team, pts } of bySrc.values()) {
      const sorted = [...pts].sort((a, b) => a.x - b.x)
        .filter((_, i) => i % 2 === 0 || i === pts.length - 1);
      const hot = team === heroTeam;
      const w = GROOVE_RADIUS * 2 * SCALE;
      // Light trial: a narrow dark navy channel UNDER the groove,
      // peeking out both sides with crisp edges so the violet
      // light glows against white ice instead of washing into it.
      // toneMapped off, near-opaque, no wide halo. Shot 03 keeps
      // the short end fade so no washed patch sits near the stones.
      const navy = ribbon(sorted, w * 1.62, NEON.navy,
        0.97, 0.0018, crisp ? 0.18 : true, true);
      if (navy) { navy.renderOrder = 1; grooveGroup.add(navy); }
      const channel = channelRibbon(sorted, w * 1.18,
        crisp ? CHANNEL_CRISP : hot ? CHANNEL_HOT : CHANNEL_COLD, crisp ? 0.18 : true);
      if (channel) { channel.renderOrder = 2; grooveGroup.add(channel); }
      // One thin white-hot spine down the violet bed, toneMapped
      // off — the comet tail (rebuildFx) rides this line.
      const spine = ribbon(sorted, w * 0.07, 0xffffff,
        crisp ? 0.95 : hot ? 0.95 : 0.60, 0.015, crisp ? 0.18 : true, true);
      if (spine) { spine.renderOrder = 3; grooveGroup.add(spine); }
    }
    scene.add(grooveGroup);
  }

  let trailKey = '';
  function rebuildTrail(trail, highlight = false, colorHex = 0xd92b2b, lineOnly = false, noFrost = false, comet = false) {
    const key = trail && trail.length
      ? `${highlight}:${colorHex}:${lineOnly}:${noFrost}:${comet}:${trail.length >> 1}:${trail[trail.length - 1].x.toFixed(0)}` : '0';
    if (key === trailKey) return;
    trailKey = key;
    if (trailGroup) { scene.remove(trailGroup); disposeGroup(trailGroup); }
    trailGroup = new THREE.Group();
    if (trail && trail.length > 1) {
      const pts = trail.filter((_, i) => i % 2 === 0 || i === trail.length - 1);
      // With the comet lit, its tapered tail replaces the old
      // white spray/core wake — light, not a white smear.
      const spray = lineOnly || comet ? null : ribbon(pts, highlight ? 0.72 : 0.62,
        highlight ? 0xffffff : 0xffffff, highlight ? 0.85 : 0.34, 0.012);
      const core = lineOnly || comet ? null : ribbon(pts, highlight ? 0.46 : 0.34,
        highlight ? colorHex : 0xffffff, highlight ? 0.95 : 0.55, 0.016);
      if (spray) trailGroup.add(spray);
      if (core) trailGroup.add(core);
      // Thin frost trail: a narrow bright wake on the ice directly
      // behind the moving stone, over the last stretch of its path.
      // Removed from the cover (R3): the wide near-opaque cover
      // version read as a white smear over the neon groove, so the
      // cover keeps only the brush trail above.
      if (!noFrost && !comet) {
        const wake = pts.slice(Math.max(0, pts.length - 26));
        const frost = wake.length > 1
          ? ribbon(wake, 0.22, 0xffffff, 0.60, 0.019, true) : null;
        if (frost) trailGroup.add(frost);
      }
      if (highlight && pts.length > 2) {
        // The path taken, unmissable: a red tube over the ribbon.
        const wp = pts.map((pt) => { const v = toWorld(pt.x, pt.y); v.y = 0.05; return v; });
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wp),
            Math.min(140, wp.length * 2), lineOnly ? 0.078 : 0.060, 6),
          new THREE.MeshBasicMaterial({ color: colorHex }));
        trailGroup.add(tube);
      }
    }
    trailGroup.traverse((o) => { o.renderOrder = 4; });
    scene.add(trailGroup);
  }

  let predictedKey = '';
  function rebuildPredicted(predicted, fatTube = false, dashed = false, crisp = false) {
    const key = predicted && predicted.length
      ? `${dashed}:${crisp}:${predicted.length}:` + predicted
          .filter((_, i) => i % 6 === 0)
          .map((pt) => `${pt.x.toFixed(0)},${pt.y.toFixed(0)}`).join(';')
      : '0';
    if (key === predictedKey) return;
    predictedKey = key;
    if (predictedLine) { scene.remove(predictedLine); disposeGroup(predictedLine); predictedLine = null; }
    if (!predicted || predicted.length < 2) return;
    if (dashed) {
      // Intended path, fat red dashes (same language as the cover's
      // no-groove ghost), ending in a ring where it was headed.
      predictedLine = dashedRibbon(predicted, crisp ? 0.115 : 0.09, crisp ? 0xb01010 : 0xd92b2b, 0.030, false);
      const e = toWorld(predicted[predicted.length - 1].x,
        predicted[predicted.length - 1].y);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.40, 40),
        new THREE.MeshBasicMaterial({ color: 0xd92b2b, transparent: true,
          opacity: 0.95, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(e.x, 0.035, e.z);
      predictedLine.add(ring);
      predictedLine.traverse((o) => { o.renderOrder = 4; });
    scene.add(predictedLine);
      return;
    }
    const pts = predicted.map((p) => {
      const v = toWorld(p.x, p.y); v.y = 0.03; return v;
    });
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    predictedLine = new THREE.Group();
    const dash = new THREE.Line(g, new THREE.LineDashedMaterial({
      color: 0xffffff, dashSize: 0.16, gapSize: 0.10,
      transparent: true, opacity: 0.95,
    }));
    dash.computeLineDistances();
    predictedLine.add(dash);
    if (fatTube && pts.length > 4) {
      // Skip the first stretch: a tube at the thrower's feet fills
      // the low aim camera. The readable path starts down-sheet.
      const curve = new THREE.CatmullRomCurve3(pts.slice(6));
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, Math.min(120, pts.length * 2), 0.030, 6),
        new THREE.MeshBasicMaterial({
          color: 0x00a8e8, transparent: true, opacity: 0.95 }));
      predictedLine.add(tube);
    }
    predictedLine.traverse((o) => { o.renderOrder = 4; });
    scene.add(predictedLine);
    const end = pts[pts.length - 1];
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.38, 40),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(end.x, 0.035, end.z);
    predictedLine.add(ring);
  }

  // The no-groove ghost: the same release re-simulated with the
  // grooves taken away (sim.js ghostOf). Drawn from the hero stone
  // onward as a fat dashed red path ending in an X where it stops.
  let ghostKey = '';
  function rebuildGhost(ghost, hero) {
    const key = ghost && ghost.length
      ? `${ghost.length}:${hero ? Math.round(hero.x / 24) : 0}` : '0';
    if (key === ghostKey) return;
    ghostKey = key;
    if (ghostGroup) { scene.remove(ghostGroup); disposeGroup(ghostGroup); ghostGroup = null; }
    if (!ghost || ghost.length < 2) return;
    const from = hero ? ghost.filter((p) => p.x >= hero.x - 30) : ghost;
    ghostGroup = dashedRibbon(from.length > 1 ? from : ghost, 0.075, 0xd92b2b, 0.028);
    if (ghostGroup) { ghostGroup.traverse((o) => { o.renderOrder = 4; }); scene.add(ghostGroup); }
  }

  // Comet groove: the moving stone is the head of a violet comet.
  // White-violet flare + thin star rays + ONE soft halo ring + 3
  // faint lens circles along a long tapered tail back along the
  // groove (thin white-hot core, violet falloff, brightest at the
  // stone, fading to a point). All flat on the ice behind the
  // stone, so the stone, handle and sweepers stay fully visible.
  function cometHead(state) {
    if (state.hero) {
      const sp = Math.hypot(state.hero.vx || 0, state.hero.vy || 0);
      return { x: state.hero.x, y: state.hero.y,
        dx: sp > 5 ? state.hero.vx / sp : 1, dy: sp > 5 ? state.hero.vy / sp : 0,
        intensity: Math.max(0.28, Math.min(1, sp / 150)) };
    }
    if (state.delivery && state.delivery.stage === 'slide') {
      return { x: state.delivery.stone.x, y: state.delivery.stone.y,
        dx: 1, dy: 0, intensity: 0.85 };
    }
    return null;
  }
  function cometPath(state, head, maxLen) {
    const walk = (raw) => {
      const pts = [raw[0]]; let acc = 0;
      for (let i = 1; i < raw.length && acc < maxLen; i++) {
        const d = Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
        if (d < 3) continue;
        if (acc + d > maxLen) {
          const k = (maxLen - acc) / d;
          pts.push({ x: raw[i - 1].x + (raw[i].x - raw[i - 1].x) * k,
            y: raw[i - 1].y + (raw[i].y - raw[i - 1].y) * k });
          acc = maxLen; break;
        }
        pts.push({ x: raw[i].x, y: raw[i].y }); acc += d;
      }
      return { pts, len: acc };
    };
    if (state.trail && state.trail.length > 2) {
      const r = walk([{ x: head.x, y: head.y }, ...[...state.trail].reverse()]);
      if (r.len > 110) return r.pts;
    }
    // No usable trail (shot 03, delivery): tail back along the
    // groove itself — nearest carve source, points behind the head.
    const bySrc = new Map();
    for (const g of state.grooves || []) {
      if (!bySrc.has(g.src)) bySrc.set(g.src, []);
      bySrc.get(g.src).push(g);
    }
    let best = null;
    for (const pts of bySrc.values()) {
      const sorted = [...pts].sort((a, b) => a.x - b.x);
      let bi = 0, bd = 1e9;
      sorted.forEach((p, i) => {
        const d = Math.hypot(p.x - head.x, p.y - head.y);
        if (d < bd) { bd = d; bi = i; }
      });
      if (!best || bd < best.bd) best = { sorted, bi, bd };
    }
    if (best && best.bd < 90) {
      const r = walk([{ x: head.x, y: head.y },
        ...best.sorted.slice(0, best.bi + 1).reverse()]);
      if (r.len > 60) return r.pts;
    }
    return [{ x: head.x, y: head.y },
      { x: head.x - head.dx * maxLen, y: head.y - head.dy * maxLen }];
  }
  function buildComet(state, group) {
    const head = cometHead(state);
    if (!head) return false;
    const k = head.intensity;
    const path = cometPath(state, head, 240 + 130 * k);
    // Tail: violet falloff under a thin white-hot core.
    const tail = taperedRibbon(path, 0.42, NEON.bright, NEON.edge, 0.62 * k, 0.028);
    if (tail) group.add(tail);
    const core = taperedRibbon(path, 0.13, 0xffffff, NEON.highlight, 0.96 * k, 0.034);
    if (core) group.add(core);
    // Lens circles: 3 faint thin rings down the tail, flat on ice.
    const cum = [0];
    for (let i = 1; i < path.length; i++)
      cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
    const total = cum[cum.length - 1] || 1;
    const atFrac = (f) => {
      const want = total * f;
      let i = cum.findIndex((d) => d >= want);
      if (i < 1) i = 1;
      const seg = (cum[i] - cum[i - 1]) || 1, t = (want - cum[i - 1]) / seg;
      return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * t,
        y: path[i - 1].y + (path[i].y - path[i - 1].y) * t };
    };
    [[0.20, 0.34, 0.34], [0.42, 0.46, 0.25], [0.64, 0.58, 0.17]]
      .slice(0, COMET_LENS_CIRCLES)
      .forEach(([f, diam, op]) => {
        const p = atFrac(f);
        group.add(flatGlow(p.x, p.y, diam, NEON.highlight, op * k, 0.030, true));
      });
    // One soft halo ring around the head, then the flare itself:
    // violet disc + smaller white-violet centre, offset a touch
    // behind the stone so its top and handle never wash out.
    group.add(flatGlow(head.x, head.y, 1.12, NEON.core, 0.42 * k, 0.026, true));
    const bx = head.x - head.dx * 9, by = head.y - head.dy * 9;
    group.add(flatGlow(bx, by, 0.94, NEON.core, 0.58 * k, 0.032));
    group.add(flatGlow(bx, by, 0.50, 0xffffff, 0.82 * k, 0.038));
    // Thin star rays, varied lengths, seeded and stable.
    const rnd = seededRng(777);
    const base = Math.atan2(head.dy, head.dx);
    const rays = [];
    for (let i = 0; i < 6; i++) {
      rays.push({ angle: base + (i / 6) * Math.PI * 2 + (rnd() - 0.5) * 0.35,
        len: 0.55 + rnd() * 0.30,
        hex: i % 2 ? NEON.bright : NEON.highlight });
    }
    group.add(starRays(head.x, head.y, rays, 0.040, 0.88 * k, 0.036));
    return true;
  }

  // Impact burst at the contact point (shot 03 + every hard hit in
  // gameplay): white-hot flash, violet-and-gold star burst with
  // rays of different lengths, ONE thin shockwave ring on the ice,
  // small ice shards flying out. Drawn behind/between the stones
  // (flat, depth-tested), diameter 2-2.5 stone widths, seeded.
  // k fades/expands it over ~0.85 s of live play; shot 03 is k=1.
  function buildImpact(state, group) {
    const c = state.impactBurst;
    if (!c) return;
    const k = c.k ?? 1;
    if (k <= 0.02) return;
    const center = c.contact || c;
    const seed = c.seed ?? Math.round(center.x * 7 + center.y * 13);
    const spec = impactBurstSpec(seed);
    const grow = 1.16 - 0.16 * k;
    group.add(flatGlow(center.x, center.y, 0.95 * grow, NEON.core, 0.22 * k, 0.034));
    group.add(flatGlow(center.x, center.y, 2.30 * STONE_W * grow,
      NEON.highlight, 0.85 * k, 0.032, true));       // shockwave ring
    group.add(starRays(center.x, center.y,
      spec.rays.map((r, i) => ({ angle: r.angle, len: r.len * grow,
        hex: r.gold ? NEON.gold : (i % 2 ? NEON.core : NEON.bright) })),
      0.062, 0.95 * k, 0.040));
    group.add(flatGlow(center.x, center.y, 0.40, 0xffffff, 0.92 * k, 0.044));
    // Ice shards flying out, seeded positions/heights.
    const pos = [];
    for (const s of spec.shards) {
      const v = toWorld(center.x + s.dx / SCALE, center.y + s.dy / SCALE);
      pos.push(v.x, s.h, v.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const shards = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.038, map: getShardTex(), alphaTest: 0.08,
      transparent: true, opacity: 0.95 * k, depthWrite: false,
      toneMapped: false,
    }));
    shards.renderOrder = 6;
    group.add(shards);
  }

  // Motion trail spray + comet + impact + struck-stone escape
  // streak, rebuilt from state (cheap: a few hundred points).
  let fxKey = '';
  function rebuildFx(state) {
    const head = cometHead(state);
    const headBucket = head
      ? Math.round(head.x / 8) + ':' + Math.round(head.y / 8) : '-';
    const struckBucket = state.struck && state.struck.trail
      ? state.struck.trail.length >> 1 : 0;
    const impactBucket = state.impactBurst
      ? Math.round(state.impactBurst.x) + ':' + Math.round(state.impactBurst.y) +
        ':' + Math.round((state.impactBurst.k ?? 1) * 12) : '-';
    const key = headBucket + '|' + struckBucket + '|' + impactBucket + '|' +
      (state.sweeping ? 1 : 0) + '|' + (state.view || '');
    if (key === fxKey) return;
    fxKey = key;
    if (fxGroup) { scene.remove(fxGroup); disposeGroup(fxGroup); }
    fxGroup = new THREE.Group();
    const { hero, struck } = state;
    if (hero && Math.hypot(hero.vx || 0, hero.vy || 0) > 20) {
      // Ice spray off the stone and off both broom pads flanking it.
      fxGroup.add(sprayAt(hero.x - 26, hero.y, 72, 46, 12345));
      fxGroup.add(sprayAt(hero.x + 55, hero.y - 48, 90, 42, 6789));
      fxGroup.add(sprayAt(hero.x + 55, hero.y + 48, 90, 42, 24680));
    }
    buildComet(state, fxGroup);
    buildImpact(state, fxGroup);
    if (struck && struck.trail && struck.trail.length > 1) {
      if (state.impactBurst) {
        // Short light streak showing the struck stone's escape
        // direction: violet falloff + pale-blue core, brightest
        // at the flying stone, tapering back to the impact point.
        const path = [{ x: struck.x, y: struck.y }, ...[...struck.trail].reverse()];
        const outer = taperedRibbon(path, 0.32, NEON.bright, NEON.edge, 0.55, 0.030);
        if (outer) fxGroup.add(outer);
        const core = taperedRibbon(path, 0.15, 0xbfe0ff, 0x6ea8ff, 0.95, 0.036);
        if (core) fxGroup.add(core);
      } else {
        // No hard hit: the plain recorded escape trail, as before.
        const teamCore = struck.team === 'red' ? 0xe03434 : 0x2f6df0;
        const streak = ribbon(struck.trail, 0.34, teamCore, 0.95, 0.018);
        if (streak) fxGroup.add(streak);
      }
    }
    scene.add(fxGroup);
  }

  // Top-down information layer: the leave-it predicted path (slate
  // dashes, distinct from the white sweep prediction and the red
  // no-groove ghost) and gold rings on the stones that count now.
  let leaveGroup = null;
  let leaveKey = '';
  function rebuildLeavePath(path) {
    const key = path && path.length
      ? `${path.length}:${path[path.length - 1].x.toFixed(0)}` : '0';
    if (key === leaveKey) return;
    leaveKey = key;
    if (leaveGroup) { scene.remove(leaveGroup); disposeGroup(leaveGroup); leaveGroup = null; }
    if (!path || path.length < 2) return;
    leaveGroup = dashedRibbon(path, 0.085, 0x33506e, 0.030);
    if (leaveGroup) { leaveGroup.traverse((o) => { o.renderOrder = 4; }); scene.add(leaveGroup); }
  }
  let countingGroup = null;
  let countingKey = '';
  function rebuildCounting(counting) {
    const list = Array.isArray(counting) ? counting : null;
    const key = list && list.length
      ? list.map((s) => `${s.x.toFixed(0)},${s.y.toFixed(0)}`).join(';') : '0';
    if (key === countingKey) return;
    countingKey = key;
    if (countingGroup) {
      scene.remove(countingGroup); disposeGroup(countingGroup); countingGroup = null;
    }
    if (!list || !list.length) return;
    countingGroup = new THREE.Group();
    for (const s of list) {
      const v = toWorld(s.x, s.y);
      for (const [rIn, rOut, hex, op] of [
        [0.40, 0.50, 0xffd34d, 0.95], [0.52, 0.56, 0x14335e, 0.9]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 48),
          new THREE.MeshBasicMaterial({ color: hex, transparent: true,
            opacity: op, side: THREE.DoubleSide, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(v.x, 0.032, v.z);
        countingGroup.add(ring);
      }
    }
    countingGroup.traverse((o) => { o.renderOrder = 4; });
    scene.add(countingGroup);
  }

  let lastT = null;
  function render(state, t) {
    if (pendingQuality) { const q = pendingQuality; pendingQuality = null; q(); }
    const rawDt = lastT === null ? 0.016 : Math.max(0, t - lastT);
    const dt = Math.min(0.05, rawDt);
    lastT = t;
    const { m, stones, grooves, hero } = state;
    const view = state.view || 'cover';
    const heroTeam = hero ? hero.team : (state.heroTeam || 'red');
    const otherTeam = heroTeam === 'red' ? 'blue' : 'red';

    if (state.aim) {
      const v = toWorld(state.aim.x, state.aim.y);
      aimRing.position.set(v.x, 0.02, v.z);
      aimRing.visible = true;
      if (state.aimLocked) {
        // Locked target: steady gold ring + white centre dot, so a
        // locked call reads at a glance and never pulses away.
        aimRing.material.color.setHex(0xffd34d);
        aimRing.scale.setScalar(1.18);
        aimLockDot.position.set(v.x, 0.025, v.z);
        aimLockDot.visible = true;
      } else {
        aimRing.material.color.setHex(0xd92b2b);
        aimRing.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
        aimLockDot.visible = false;
      }
    } else { aimRing.visible = false; aimLockDot.visible = false; }
    rebuildGrooves(grooves || [], heroTeam, view === 'groove');
    rebuildTrail(state.trail, !!state.feedback || view === 'groove', state.trailColor, view === 'groove', view === 'cover', !!cometHead(state));
    rebuildPredicted(state.predicted, !!state.aim || view === 'top', !!state.predictedDashed, view === 'groove');
    rebuildGhost(state.ghost, hero);
    rebuildLeavePath(state.leavePath);
    rebuildCounting(state.counting);
    rebuildFx(state);

    stones.forEach((s, i) => {
      const slot = stonePool[i];
      if (!slot) return;
      const obj = slot[s.team];
      const off = slot[s.team === 'red' ? 'blue' : 'red'];
      off.visible = false;
      obj.visible = !s.dead;
      const v = toWorld(s.x, s.y);
      obj.position.set(v.x, 0, v.z);
      obj.rotation.y = -(s.angle || 0);
      // Shot 03 only: the knocked-out stone rides slightly tilted
      // as it flies out; every other stone sits flat.
      const tilt = state.tiltStruck && state.struck &&
        s.team === state.struck.team &&
        Math.abs(s.x - state.struck.x) < 1 && Math.abs(s.y - state.struck.y) < 1;
      obj.rotation.z = tilt ? 0.16 : 0;
      obj.rotation.x = tilt ? -0.07 : 0;
    });
    for (let i = stones.length; i < stonePool.length; i++) {
      stonePool[i].red.visible = stonePool[i].blue.visible = false;
    }

    // Sweepers flank the moving stone, brushes ahead of it, opposite
    // phase. The far-side sweeper works farther ahead and reads
    // smaller; the near-side sweeper is bigger in frame. Whole
    // bodies and brooms stay inside every camera below.
    const heroPos = hero ? toWorld(hero.x, hero.y) : new THREE.Vector3(0.4, 0, -2.2);
    const active = teams[heroTeam];
    const idle = teams[otherTeam];
    const matchOver = view === 'end';
    active.sweepers.forEach(({ p, broom }, i) => {
      p.mesh.visible = true; broom.visible = true;
      const side = i === 0 ? -1 : 1;
      if (view === 'top' || state.camera === 'top') {
        // From directly above a sweeping lunge reads as a body lying
        // on the ice. Top-down sweepers stand upright beside the
        // stone, brooms planted — head, shoulders and kit, like the
        // broadcast overhead camera shows them between strokes.
        p.mesh.position.set(heroPos.x + side * 1.15, 0,
          heroPos.z + 0.30);
        p.mesh.rotation.y = side * -0.20;
        p.setExpression('strain');
        p.stand(t + i * 1.7, 'topstand', broom);
        return;
      }
      if (view === 'groove') {
        // Shot 03 is the stone, the bend and the house: at the low
        // groove camera any standing player is cut by the frame, so
        // FJORD stay out of this dossier shot entirely.
        p.mesh.visible = false; broom.visible = false;
        return;
      }
      if (view === 'takeout') {
        // No sweeper in front of the collision and none looming in
        // the foreground: both pull up level with the hit, wide on
        // either flank, watching the struck stone fly.
        const x = side < 0 ? 1.70 : 2.55;
        const z = side < 0 ? -2.20 : -0.75;
        p.mesh.position.set(x, 0, z);
        p.mesh.rotation.y = side * -0.30;
        p.setExpression('strain');
        p.stand(t + i * 1.7, i ? 'lean' : 'watch', broom);
        return;
      }
      if (matchOver) {
        // Final whistle: the winners celebrate either side of the
        // house, arms and brooms raised to the crowd/camera.
        const x = side * 1.52;
        const z = 0.38 + (side > 0 ? 0.48 : 0);
        p.mesh.position.set(x, 0, z);
        p.mesh.rotation.y = Math.PI + side * 0.30;
        p.setExpression('laugh');
        p.stand(t + i * 1.7, 'celebrate', broom);
        return;
      }
      if (state.reaction) {
        const mine = state.reaction.team === heroTeam;
        const happy = mine === state.reaction.good;
        p.mesh.position.set(side * 1.85, 0, 0.55 + (side > 0 ? 0.5 : 0));
        p.mesh.rotation.y = Math.PI + side * 0.30;
        p.setExpression(happy ? 'laugh' : 'down');
        p.stand(t + i * 1.7, happy ? 'celebrate' : 'down', broom);
        return;
      }
      if (!hero && (state.camera === 'aim' || state.camera === 'delivery' ||
          state.camera === 'menu')) {
        // Sweepers wait at the hog line while the thrower delivers;
        // they only start once the stone is released.
        const wx = side * 2.35, wz = -5.4 + (side > 0 ? 0.7 : 0);
        const damp = state.camera === 'menu' ? 1 : Math.min(1, dt * 3 + 0.02);
        p.mesh.position.x += (wx - p.mesh.position.x) * damp;
        p.mesh.position.z += (wz - p.mesh.position.z) * damp;
        p.mesh.position.y = 0;
        p.mesh.rotation.y = Math.PI + side * 0.35;
        p.setExpression('strain');
        p.stand(t + i * 1.7, i ? 'lean' : 'watch', broom);
        return;
      }
      // Beside the stone, never over the groove: both bodies stand
      // well clear of the gold bed (groove half-width ~0.48m), the
      // front sweeper level with the stone instead of ahead of it.
      // Cover shot: sweepers turned toward the camera so their
      // faces show (shotCam turn); live sweeping keeps the old yaw.
      const ry = side * -0.16 +
        (state.view === 'cover' ? (shotCamFor(state)?.turn || 0) : 0);
      // Beside and slightly AHEAD of the stone: the follow camera is
      // behind the stone, so a sweeper ahead of it can never stand
      // between the camera and the stone.
      p.mesh.position.set(heroPos.x + side * 1.08, 0, heroPos.z + 0.42);
      p.mesh.rotation.y = ry;
      p.setExpression('strain');
      // Cover shot only: heads lift toward the camera so eyes and
      // mouth read at 768 wide; live sweeping keeps eyes on stone.
      const headLift = state.shotCam && state.view === 'cover' ? 0.85 : 0;
      p.pose(t, broom, i * 1.0, state.sweeping === false ? 0.35 : 1, headLift);
    });
    // Skip behind the house, pointing down the sheet, shouting —
    // or, at the final whistle, celebrating with the winners.
    const hideSkipTop = state.shotCam && view === 'groove';
    active.skip.mesh.visible = !hideSkipTop;
    active.skipBroom.visible = !hideSkipTop;
    if (matchOver) {
      active.skip.mesh.position.set(0.05, 0, 1.32);
      active.skip.mesh.rotation.y = Math.PI - 0.15;
      active.skip.setExpression('laugh');
      active.skip.stand(t + 0.8, 'celebrate', active.skipBroom);
    } else if (state.reaction) {
      const happy = (state.reaction.team === heroTeam) === state.reaction.good;
      active.skip.mesh.position.set(0.15, 0, 1.55);
      active.skip.mesh.rotation.y = Math.PI - 0.15;
      active.skip.setExpression(happy ? 'laugh' : 'down');
      active.skip.stand(t + 0.8, happy ? 'celebrate' : 'down', active.skipBroom);
    } else if (view === 'groove') {
      active.skip.mesh.position.set(-1.85, 0, 2.45);
      active.skip.mesh.rotation.y = Math.PI - 0.45;
      active.skip.setExpression('shout');
      active.skip.stand(t, 'skip', active.skipBroom);
    } else if (view === 'takeout') {
      // Clear of the struck stone's exit sightline: near-side corner.
      active.skip.mesh.position.set(1.15, 0, 2.45);
      active.skip.mesh.rotation.y = Math.PI - 0.45;
      active.skip.setExpression('shout');
      active.skip.stand(t, 'skip', active.skipBroom);
    } else {
      // Cover camera is closer: skip steps in toward the house so
      // his head and the HURRY HARD shout stay inside the frame.
      const coverCam = state.view === 'cover' || state.view === 'groove';
      active.skip.mesh.position.set(coverCam ? 1.45 : 1.80, 0, coverCam ? 0.72 : 1.00);
      active.skip.mesh.rotation.y = Math.PI - 0.25;
      active.skip.setExpression('shout');
      active.skip.stand(t, 'skip', active.skipBroom);
    }
    // Opponents at the far boards, watching the stone come in.
    idle.sweepers.forEach(({ p, broom }) => { p.mesh.visible = false; broom.visible = false; });
    idle.skip.mesh.visible = false;
    idle.skipBroom.visible = false;
    active.watchers.forEach(({ p, broom }) => { p.mesh.visible = false; broom.visible = false; });
    idle.watchers.forEach(({ p, broom }, i) => {
      // Groove shot only: opponents stay out (stone, bend and house
      // carry it). Top-down keeps both teams at the boards, as the
      // wider framing shows them whole.
      const hideTop = state.shotCam && view === 'groove';
      p.mesh.visible = !hideTop; broom.visible = !hideTop;
      if (hideTop) return;
      const z = matchOver ? -0.85 + i * 1.35 : -1.5 + i * 1.55;
      p.mesh.position.set(matchOver ? 2.42 : 3.15, 0, z);
      p.mesh.rotation.y = -Math.PI / 2 + (i ? -0.25 : 0.2);
      p.setExpression(state.reaction
        ? (((state.reaction.team !== heroTeam) === state.reaction.good)
          ? 'laugh' : 'down')
        : matchOver ? 'down' : 'strain');
      // Losers slump in the body, not just the face.
      p.stand(t + i * 2.3, matchOver ? 'down' : i ? 'lean' : 'watch', broom);
    });
    if (matchOver) {
      // The losing skip stands with his team, head bowed over his
      // planted broom — three disappointed blues against the reds.
      idle.skip.mesh.visible = true;
      idle.skipBroom.visible = true;
      idle.skip.mesh.position.set(2.28, 0, 1.62);
      idle.skip.mesh.rotation.y = -Math.PI / 2 - 0.35;
      idle.skip.setExpression('down');
      idle.skip.stand(t + 1.1, 'down', idle.skipBroom);
    }


    // Thrower at the hack: crouches, pushes off, slides with the
    // stone and releases it — player and CPU alike. After release
    // they rise and step to the boards while the sweepers work.
    const delivery = state.delivery || null;
    for (const team of ['red', 'blue']) {
      const th = teams[team].thrower, thBroom = teams[team].throwerBroom;
      const isThrowing = delivery && delivery.team === team;
      th.mesh.visible = !!isThrowing;
      thBroom.visible = !!isThrowing;
      deliveryStones[team].visible = !!(isThrowing && delivery.stage !== 'released');
      if (!isThrowing) continue;
      const stoneW = toWorld(delivery.stone.x, delivery.stone.y);
      deliveryStones[team].position.set(stoneW.x, 0, stoneW.z);
      if (delivery.stage === 'released') {
        // Rise at the release point, then drift to the near boards.
        const sideX = team === 'red' ? -3.05 : 3.05;
        const damp = Math.min(1, dt * 1.6 + 0.01);
        th.mesh.position.x += (sideX - th.mesh.position.x) * damp;
        th.mesh.position.z += (stoneW.z - 0.4 - th.mesh.position.z) * damp;
        th.mesh.rotation.y += ((team === 'red' ? Math.PI / 2 : -Math.PI / 2) -
          th.mesh.rotation.y) * damp;
        th.setExpression('strain');
        th.deliver(Math.min(1, 0.85 + delivery.k * 0.15), thBroom);
      } else {
        th.mesh.position.set(stoneW.x - 0.02, 0, stoneW.z - 0.58);
        th.mesh.rotation.y = 0; // facing the house, down the sheet
        th.setExpression('focus');
        th.deliver(delivery.k || 0, thBroom);
      }
    }

    // One 3D renderer, four cameras. Cover: high three-quarter with
    // the whole groove, house, both sweepers and brooms in frame.
    // Top: straight down the sheet, house to the right. Takeout:
    // tighter on the house and the struck stone flying out. End:
    // wider, players around the house, banner clear of the stones.
    camera.up.set(0, 1, 0);
    const camMode = state.camera || view;
    const snap = view === 'top' || view === 'takeout' || view === 'groove' || view === 'end' ||
      state.view === 'cover';
    const shotCam = shotCamFor(state);
    const wantFov = shotCam ? shotCam.fov : 48;
    if (camera.fov !== wantFov) {
      camera.fov = wantFov;
      camera.updateProjectionMatrix();
    }
    if (shotCam && view !== 'takeout') {
      // Dossier shot camera (variants above): exact pos/target/fov.
      if (view === 'top') camera.up.set(1, 0, 0);
      camera.position.set(...shotCam.pos);
      camera.lookAt(...shotCam.tgt);
      camPos.copy(camera.position); camTarget.set(...shotCam.tgt);
    } else if (view === 'top' || camMode === 'top') {
      camera.up.set(1, 0, 0);
      camera.position.set(0, 9.6, -3.55);
      camera.lookAt(0, 0, -3.55);
      camPos.copy(camera.position); camTarget.set(0, 0, -3.55);
    } else if (view === 'takeout') {
      // Low, down the struck stone's escape line: the knocked-out
      // stone flies TOWARD the viewer, huge in the foreground, its
      // streak running back to the impact point where the red stone
      // sits in the house. Camera is derived from the real struck
      // trail (impact -> current position), never hand-aimed, so the
      // composition follows whatever takeout the state holds.
      const struck = state.struck;
    if (struck && struck.trail && struck.trail.length > 1) {
        const impact = toWorld(struck.trail[0].x, struck.trail[0].y);
        const flown = toWorld(struck.x, struck.y);
        const dir = flown.clone().sub(impact); dir.y = 0;
        dir.normalize();
        // Beyond the flying stone, low, stepped sideways so the
        // stone fills a foreground corner instead of hiding the
        // streak and the impact behind it.
        const side = new THREE.Vector3(-dir.z, 0, dir.x);
        camera.position.copy(flown)
          .addScaledVector(dir, 1.95)
          .addScaledVector(side, -1.22);
        camera.position.y = 1.02;
        const aim = impact.clone().lerp(flown, 0.28);
        camera.lookAt(aim.x, 0.10, aim.z);
        camPos.copy(camera.position);
        camTarget.set(aim.x, 0.10, aim.z);
      } else {
        camera.position.set(-3.15, 1.25, -3.05);
        camera.lookAt(-0.85, 0.05, 0.20);
        camPos.copy(camera.position); camTarget.set(-0.85, 0.05, 0.20);
      }
    } else if (view === 'end') {
      // Closer on the winners: faces and raised brooms carry the
      // frame, the house and counting stones at their feet, the
      // losers slumped at the right boards in the same shot.
      camera.position.set(-2.02, 1.42, -3.78);
      camera.lookAt(0.42, 0.62, 0.12);
      camPos.copy(camera.position); camTarget.set(0.42, 0.62, 0.12);
    } else if (state.view === 'groove') {
      // Higher three-quarter: the whole divergence fits — dashed
      // intended line to the button, solid real path bent away
      // along the neon groove, every stone inside the frame.
      camera.position.set(-1.85, 2.80, -5.70);
      camera.lookAt(0.25, 0, -2.60);
      camPos.copy(camera.position); camTarget.set(0.25, 0, -2.60);
    } else if (state.view === 'cover') {
      // Judge framing: ~1.3x closer than the old wide shot, so the
      // sweepers and the hero stone carry the frame; the groove
      // still runs corner to house and both labels stay on ice.
      camera.position.set(-2.62, 4.05, -7.95);
      camera.lookAt(-0.05, 0, -3.58);
      camPos.copy(camera.position); camTarget.set(-0.05, 0, -3.58);
    } else {
      // Live camera rig, smoothly damped between shots:
      // aim (behind thrower at the hack, down the sheet) ->
      // delivery (tracking the slide) -> follow (stone + sweepers)
      // -> house (result). V still gives top-down, above.
      const wantPos = new THREE.Vector3();
      const wantTgt = new THREE.Vector3();
      const hackW = toWorld(HACK.x, HACK.y);
      if (camMode === 'aim' || camMode === 'menu') {
        const aimW = state.aim ? toWorld(state.aim.x, state.aim.y)
          : new THREE.Vector3(0, 0, 0);
        if (camMode === 'menu') {
          wantPos.set(-3.7, 4.75, -6.9); wantTgt.set(0.42, 0, -2.78);
        } else {
          // Low behind the hack: the WHOLE thrower (head to hack
          // foot) is in frame while aiming, sheet opening beyond.
          wantPos.set(aimW.x * 0.10 - 1.70, 2.25, hackW.z - 5.55);
          wantTgt.set(aimW.x * 0.45, 0.10, hackW.z + 3.0);
        }
      } else if (camMode === 'delivery' && delivery) {
        const stoneW = toWorld(delivery.stone.x, delivery.stone.y);
        wantPos.set(stoneW.x - 1.15, 1.35, stoneW.z - 3.35);
        wantTgt.set(stoneW.x * 0.8, 0.45, stoneW.z + 2.6);
      } else if (camMode === 'feedback') {
        // Whole sheet diagonal: path taken, target and house all
        // in one frame for the miss-feedback panel.
        wantPos.set(-5.6, 8.6, -10.8); wantTgt.set(0.1, 0, -3.3);
      } else if (camMode === 'house') {
        wantPos.set(-3.15, 3.35, -4.9); wantTgt.set(0.1, 0, 0.25);
      } else { // follow: the moving stone is the centre of the frame
        wantPos.set(heroPos.x - 2.55, 2.15, heroPos.z - 3.55);
        wantTgt.set(heroPos.x, 0.10, heroPos.z + 0.25);
      }
      // Wall-clock damping (rawDt): transitions take ~1 s of real
      // time even when frames are slow, never 20 s of clamped steps.
      const k = snap ? 1 : 1 - Math.exp(-Math.min(0.5, rawDt) * 4.2);
      camPos.lerp(wantPos, k);
      camTarget.lerp(wantTgt, k);
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
    }

    frameCount += 1;
    if ((hero && frameCount % 12 === 0) || state.view !== lastView ||
        state.camera !== lastView) {
      renderer.shadowMap.needsUpdate = true;
      lastView = state.view;
    }
    updateBlobs(state);
    renderer.render(scene, camera);
    // Honest perf probe for tooling: real draw calls / triangles of
    // the frame just drawn, read from the renderer itself.
    window.__groovePerf = {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      pixelRatio: renderer.getPixelRatio(),
      quality: qualityMode,
      shadows: renderer.shadowMap.enabled,
      camera: state.camera || view,
    };
    updateHud(state, t);
  }

  function placeTag(el, world, dx = 0, dy = 0) {
    if (!el) return;
    const v = world.clone().project(camera);
    const w = container.clientWidth, h = container.clientHeight;
    const hw = (el.offsetWidth || 120) / 2, hh = (el.offsetHeight || 32) / 2;
    const x = Math.max(hw + 8, Math.min(w - hw - 8, (v.x * 0.5 + 0.5) * w + dx));
    const y = Math.max(hh + 8, Math.min(h - hh - 8, (-v.y * 0.5 + 0.5) * h + dy));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  // Top-down minimap of the SAME state: every live stone and the
  // carved groove(s) at game coordinates, house rings at the game's
  // own radii. Drawn only when the HUD key changes (frozen shots).
  function drawMinimap(state) {
    const el = hud.minimap;
    if (!el) return;
    const on = !!state.minimap;
    el.style.display = on ? '' : 'none';
    if (!on) return;
    const cv = el.querySelector('canvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W2 = cv.width, H2 = cv.height;
    const X0 = 100, X1 = 1420, Y0 = 110, Y1 = 730;
    const mx = (x) => (x - X0) / (X1 - X0) * W2;
    const my = (y) => (y - Y0) / (Y1 - Y0) * H2;
    const ms = W2 / (X1 - X0);
    ctx.fillStyle = '#dcebf7'; ctx.fillRect(0, 0, W2, H2);
    ctx.strokeStyle = '#7d9cc4'; ctx.lineWidth = 2;
    ctx.strokeRect(mx(56), my(144), (1224 - 56) * ms, (708 - 144) * (H2 / (Y1 - Y0)));
    ctx.strokeStyle = '#d96a6a';
    ctx.beginPath(); ctx.moveTo(mx(HOG_X), my(144)); ctx.lineTo(mx(HOG_X), my(708)); ctx.stroke();
    for (const [r, fill] of [[HOUSE.r12, '#2456b8'], [HOUSE.r8, '#f4f7fa'],
                             [HOUSE.r4, '#c22424'], [HOUSE.button, '#f4f7fa']]) {
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.arc(mx(HOUSE.x), my(HOUSE.y), r * ms, 0, 7); ctx.fill();
    }
    // Groove first (under stones): navy channel, violet core and a
    // white-hot spine per carve source — same language as the 3D.
    const bySrc = new Map();
    for (const g of state.grooves || []) {
      if (!bySrc.has(g.src)) bySrc.set(g.src, []);
      bySrc.get(g.src).push(g);
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const pts of bySrc.values()) {
      const sorted = [...pts].sort((a, b) => a.x - b.x);
      ctx.strokeStyle = '#071633'; ctx.lineWidth = 13;
      ctx.beginPath();
      sorted.forEach((pt, i) => i ? ctx.lineTo(mx(pt.x), my(pt.y))
                                  : ctx.moveTo(mx(pt.x), my(pt.y)));
      ctx.stroke();
      ctx.strokeStyle = '#9B1DFF'; ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.strokeStyle = '#F0DCFF'; ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    for (const st of state.stones || []) {
      if (st.dead) continue;
      ctx.fillStyle = st.team === 'red' ? '#d92b2b' : '#2456d6';
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mx(st.x), my(st.y), Math.max(8.5, 24 * ms), 0, 7);
      ctx.fill(); ctx.stroke();
      if (state.hero && st === state.hero) {
        ctx.strokeStyle = '#e8a812'; ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(mx(st.x), my(st.y), Math.max(11, 32 * ms), 0, 7);
        ctx.stroke();
      }
    }
  }

  function updateHud(state, t) {
    if (!hud) return;
    if (state.hideHud) {
      for (const el of Object.values(hud)) {
        if (el && el.style) el.style.display = 'none';
      }
      hudKey = ''; hudControlsKey = '';
      return;
    }
    const { m } = state;
    if (hud.score) hud.score.style.display = '';
    const branches = state.branches;
    const keyStr = [m.score.red, m.score.blue, m.end, m.hammer,
      m.thrown.red, m.thrown.blue, m.charges?.red, m.charges?.blue,
      m.endScores?.length, branches?.leave, branches?.sweep,
      state.phaseLabel, state.hint, state.shout, state.status,
      state.banner, state.view, state.inventory, state.inventoryStrip, state.stones?.length, state.grooveTag,
      state.minimap ? 1 : 0, state.readout || '',
      (state.plan || []).map((r) => r.name + r.result).join('~'),
      state.hero ? Math.round(state.hero.x) + ',' + Math.round(state.hero.y) : '',
      (state.annotations || []).map((a) => a.text).join('~')].join('|');
    // Controls bar has its own key: power changes every frame while
    // charging and must not rebuild the whole scoreboard with it.
    if (keyStr !== hudKey) {
      hudKey = keyStr;
      const cell = (team, e) => {
        const played = m.endScores && m.endScores[e];
        const cur = e === m.end - 1 && !played ? ' cur' : '';
        return `<td class="sb-cell${cur}">${played ? played[team] : '·'}</td>`;
      };
      const row = (team, name) =>
        `<tr><td class="sb-team ${team === 'red' ? 'red' : 'blue'}">${name}` +
        `${m.hammer === team ? '<span class="sb-hammer">HAMMER</span>' : ''}</td>` +
        Array.from({ length: m.endsTotal }, (_, e) => cell(team, e)).join('') +
        `<td class="sb-tot">${m.score[team]}</td></tr>`;
      hud.score.innerHTML =
        `<div class="hud-top"><span class="hud-title">GROOVEWRIGHT <span>FINAL</span></span>` +
        `<span class="hud-end">${state.phaseLabel || `END ${m.end} OF ${m.endsTotal}`}</span></div>` +
        `<table class="sb"><tr><td></td>` +
        Array.from({ length: m.endsTotal }, (_, e) =>
          `<td class="sb-head${e === m.end - 1 ? ' cur' : ''}">${e + 1}</td>`).join('') +
        `<td class="sb-head tot">TOT</td></tr>` +
        row('red', 'EMBER') + row('blue', 'FJORD') + `</table>` +
        `<div class="hud-sub">stones left EMBER ${8 - m.thrown.red} · FJORD ${8 - m.thrown.blue}</div>` +
        // The cost of the mechanic, one exact line from live state.
        `<div class="hud-charges">CARVE CHARGES LEFT: EMBER ${m.charges.red}/3 · FJORD ${m.charges.blue}/3</div>` +
        (state.status ? `<div class="hud-status">${state.status}</div>` : '');
      if (branches && state.plan) {
        // OPTIONS BEFORE THE THROW: three calls, each simulated from release
        // through the real physics (main.js), with the LEAVE IT /
        // SWEEP IT decision merged into the same panel — the old
        // separate decision panels are gone, nothing duplicated.
        hud.decision.style.display = '';
        hud.decision.classList.add('plan-panel');
        hud.decision.innerHTML =
          `<div class="plan-title">OPTIONS BEFORE THE THROW <span>simulated</span></div>` +
          state.plan.map((r) =>
            `<div class="plan-row"><b>${r.name}</b><span>${r.note}</span>` +
            `<em>${r.result}</em></div>`).join('') +
          `<div class="plan-dec">` +
          `<span class="leave">LEAVE IT <em>${branches.leave}</em></span>` +
          `<span class="sweep">SWEEP IT <em>${branches.sweep}</em></span></div>`;
      } else if (branches) {
        hud.decision.style.display = '';
        hud.decision.classList.remove('plan-panel');
        hud.decision.innerHTML =
          `<div class="dec leave"><span>LEAVE IT</span><em>${branches.leave}</em></div>` +
          `<div class="dec sweep"><span>SWEEP IT</span><em>${branches.sweep}</em></div>`;
      } else {
        hud.decision.style.display = 'none';
      }
      drawMinimap(state);
      if (hud.readout) {
        hud.readout.textContent = state.readout || '';
        hud.readout.style.display = state.readout ? '' : 'none';
      }
      hud.hint.textContent = state.hint || '';
      hud.hint.style.display = state.hint ? '' : 'none';
      hud.hint.classList.toggle('groove-hint',
        /neon groove/i.test(state.hint || ''));
      hud.shout.textContent = state.shout || '';
      hud.shout.style.display = state.shout ? '' : 'none';
      if (hud.banner) {
        hud.banner.textContent = state.banner || '';
        hud.banner.style.display = state.banner ? '' : 'none';
      }
      if (hud.inventory) {
        hud.inventory.textContent = state.inventory || '';
        hud.inventory.style.display = state.inventory ? '' : 'none';
        hud.inventory.classList.toggle('inventory-strip',
          !!state.inventoryStrip);
      }
      if (hud.grooveTag) {
        hud.grooveTag.textContent = state.grooveTag || '';
        hud.grooveTag.style.display = state.grooveTag ? '' : 'none';
        hud.grooveTag.classList.toggle('groove-tag-large', !!state.grooveTagLarge);
        hud.grooveTag.classList.toggle('groove-tag-medium', !!state.grooveTagMedium);
      }
      if (hud.ghostTag) {
        hud.ghostTag.textContent = state.ghostTag || '';
        hud.ghostTag.style.display = state.ghostTag ? '' : 'none';
      }
      if (hud.notes) {
        hud.notes.forEach((el, i) => {
          const note = state.annotations && state.annotations[i];
          if (!el) return;
          el.textContent = note ? note.text : '';
          el.style.display = note ? '' : 'none';
        });
      }
    }
    const controlsKey = state.controls
      ? [state.controls.kind, Math.round(state.controls.power ?? -1),
         state.controls.spin, state.controls.sweeping,
         m.thrown.red, m.thrown.blue, m.charges.red].join('|') : '';
    if (controlsKey !== hudControlsKey) {
      hudControlsKey = controlsKey;
      if (hud.controls) {
        const c = state.controls;
        hud.controls.style.display = c ? 'flex' : 'none';
        if (c) {
          // Every value is live sim state: the called shot (kind,
          // power, handle spin), whether the brooms are down, the
          // carve charges that limit sweeping, stones left per team.
          const power = Math.max(0, Math.min(100, c.power ?? 0));
          const curl = c.spin > 0 ? 'CURL \u25B6' : c.spin < 0 ? '\u25C0 CURL' : 'HANDLE STRAIGHT';
          const icons = (team) => Array.from({ length: 8 }, (_, i) =>
            `<i class="${team}${i < 8 - m.thrown[team] ? '' : ' spent'}"></i>`).join('');
          if (c.compact) {
            hud.controls.innerHTML =
              `<div class="ctl"><label>SHOT</label><b>${String(c.kind || 'draw').toUpperCase()}</b></div>` +
              `<div class="ctl"><label>POWER ${Math.round(power)}%</label>` +
              `<span class="bar"><i style="width:${power}%"></i></span></div>` +
              `<div class="ctl"><label>CURL</label><b>${c.spin > 0 ? 'RIGHT \u25B6' : c.spin < 0 ? '\u25C0 LEFT' : 'STRAIGHT'}</b></div>` +
              `<div class="ctl"><label>STONES LEFT EMBER ${8 - m.thrown.red} \u00B7 FJORD ${8 - m.thrown.blue}</label>` +
              `<span class="stones-icons">${icons('red')}${icons('blue')}</span></div>`;
          } else hud.controls.innerHTML =
            `<div class="ctl"><label>SHOT</label><b>${String(c.kind || 'draw').toUpperCase()}</b></div>` +
            `<div class="ctl"><label>POWER ${Math.round(power)}%</label>` +
            `<span class="bar"><i style="width:${power}%"></i></span></div>` +
            `<div class="ctl"><label>HANDLE</label><b>${curl}</b></div>` +
            `<div class="ctl"><label>SWEEP ${c.sweeping ? 'ON' : 'OFF'} \u00B7 CARVE STAMINA ${m.charges.red}/3</label>` +
            `<span class="bar sweep"><i style="width:${m.charges.red / 3 * 100}%"></i></span></div>` +
            `<div class="ctl"><label>STONES LEFT EMBER ${8 - m.thrown.red}</label>` +
            `<span class="stones-icons">${icons('red')}</span></div>` +
            `<div class="ctl"><label>FJORD ${8 - m.thrown.blue}</label>` +
            `<span class="stones-icons">${icons('blue')}</span></div>`;
        }
      }
    }
    if (state.shout) placeTag(hud.shout, new THREE.Vector3(state.view === 'cover' ? 1.45 : 1.80, 1.66, state.view === 'cover' ? 0.72 : 1.00), 0, -18);
    // Tags pinned near the ice but offset onto empty sheet: a label
    // never covers a stone, the house, or a player.
    if (state.grooveTag && state.grooveTagAt) {
      const p = toWorld(state.grooveTagAt.x, state.grooveTagAt.y);
      const [dx, dy] = state.grooveTagOffset || [0, 64];
      placeTag(hud.grooveTag, new THREE.Vector3(p.x, 0.05, p.z), dx, dy);
    }
    if (state.ghostTag && state.ghost && state.ghost.length) {
      const end = state.ghost[state.ghost.length - 1];
      const p = toWorld(end.x, end.y);
      const [dx, dy] = state.ghostTagOffset || [-110, -58];
      placeTag(hud.ghostTag, new THREE.Vector3(p.x, 0.05, p.z), dx, dy);
    }
    if (hud.notes && state.annotations) {
      state.annotations.forEach((note, i) => {
        const el = hud.notes[i];
        if (!el || !note.at) return;
        const p = toWorld(note.at.x, note.at.y);
        placeTag(el, new THREE.Vector3(p.x, 0.05, p.z), note.dx || 0, note.dy || 0);
      });
    }
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // Dynamic resolution: main.js lowers the scale when frames run
  // long and raises it back when there is headroom, holding the
  // 60 fps target on weaker GPUs without touching the simulation.
  function applyQuality() {
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, prCap()) * qualityScale);
    renderer.shadowMap.enabled = qualityMode === 'high';
    renderer.shadowMap.needsUpdate = true;
    const low = qualityMode === 'low';
    for (const mesh of arenaRefs.crowdDetail) mesh.visible = !low;
    for (const mesh of arenaRefs.crowdCore) {
      mesh.count = low ? Math.floor(arenaRefs.crowdCount * 0.55)
        : arenaRefs.crowdCount;
    }
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    resize();
  }
  function setQuality(scale) {
    qualityScale = Math.max(0.45, Math.min(1, scale));
    pendingQuality = applyQuality; // applied inside next render()
  }
  function setQualityMode(mode) {
    qualityMode = mode === 'low' ? 'low' : 'high';
    if (qualityMode === 'low') qualityScale = Math.min(qualityScale, 0.85);
    pendingQuality = applyQuality;
    return qualityMode;
  }
  // Aim by raycasting the mouse through the live 3D camera onto the
  // ice plane, then inverting toWorld — the aim ring sits exactly
  // under the cursor in both the 3D and from-above cameras.
  const raycaster = new THREE.Raycaster();
  const icePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function screenToWorld(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(icePlane, hit)) return null;
    return {
      x: HOUSE.x + hit.z / SCALE,
      y: HOUSE.y + hit.x / SCALE,
    };
  }
  // Screen-space boxes of every visible stone and player body in
  // the frame just rendered (broom shafts excluded: a diagonal
  // shaft's axis box covers ice no pixel touches). The HUD overlap
  // test uses these to prove no HUD box covers a stone or a player
  // in any dossier shot. Boxes are raw projected bounds, unclamped,
  // so a body cut by the frame edge still reports its full extent.
  function screenBoxes() {
    scene.updateMatrixWorld(true);
    const w = container.clientWidth, h = container.clientHeight;
    // Project a world point plus a body radius (metres) around it:
    // the radius is measured along the camera's right vector at the
    // point's own depth, so near bodies expand more than far ones.
    const camRight = new THREE.Vector3()
      .setFromMatrixColumn(camera.matrixWorld, 0);
    const projectPoint = (p, radius, acc) => {
      const v = p.clone().project(camera);
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      const e = p.clone().addScaledVector(camRight, radius).project(camera);
      const rPx = Math.abs((e.x * 0.5 + 0.5) * w - sx);
      acc.left = Math.min(acc.left, sx - rPx);
      acc.right = Math.max(acc.right, sx + rPx);
      acc.top = Math.min(acc.top, sy - rPx);
      acc.bottom = Math.max(acc.bottom, sy + rPx);
    };
    const finish = (acc) => (acc.left === Infinity ? null : {
      ...acc, width: acc.right - acc.left, height: acc.bottom - acc.top,
    });
    const newAcc = () => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    // Stone: centre column from ice to handle top, radius of the
    // granite body (0.148 m at build scale 1.95).
    const projectStone = (obj) => {
      const acc = newAcc();
      const base = new THREE.Vector3();
      obj.getWorldPosition(base);
      projectPoint(base, 0.29, acc);
      projectPoint(base.clone().setY(0.20), 0.29, acc);
      projectPoint(base.clone().setY(0.38), 0.16, acc);
      return finish(acc);
    };
    // Player: capsule around the posed skeleton. Each joint expands
    // by the flesh radius of the segment it carries (torso widest,
    // wrists narrowest, head includes the beanie), so the box hugs
    // the silhouette instead of the diagonal 3D axis box, whose
    // projected corners cover ice no pixel touches.
    const JOINT_RADIUS = {
      hips: 0.25, spine: 0.26, chest: 0.27, neck: 0.13, head: 0.21,
      shoulderL: 0.16, shoulderR: 0.16, elbowL: 0.11, elbowR: 0.11,
      wristL: 0.09, wristR: 0.09, thighL: 0.17, thighR: 0.17,
      shinL: 0.13, shinR: 0.13, footL: 0.12, footR: 0.12,
    };
    const projectPlayer = (p) => {
      const acc = newAcc();
      const v = new THREE.Vector3();
      const joints = {};
      for (const [name, radius] of Object.entries(JOINT_RADIUS)) {
        const bone = p.bones[name];
        if (!bone) continue;
        bone.getWorldPosition(v);
        const pv = v.clone().project(camera);
        joints[name] = [Math.round((pv.x * 0.5 + 0.5) * w),
          Math.round((-pv.y * 0.5 + 0.5) * h),
          +v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
        projectPoint(v, radius, acc);
      }
      return { ...finish(acc), joints };
    };
    // Entities behind the camera project mirrored across the
    // frame; they are not in the shot and must not report boxes
    // (the delivery camera looks back up the sheet, so the house
    // stones and waiting players are behind it).
    const camForward = new THREE.Vector3();
    camera.getWorldDirection(camForward);
    const inFront = (obj) => {
      const p = new THREE.Vector3();
      obj.getWorldPosition(p);
      return p.sub(camera.position).dot(camForward) > 0.1;
    };
    const entities = [];
    stonePool.forEach((slot, i) => {
      for (const team of ['red', 'blue']) {
        if (!slot[team].visible || !inFront(slot[team])) continue;
        const b = projectStone(slot[team]);
        if (b) entities.push({ id: `stone-${i}-${team}`, kind: 'stone', ...b });
      }
    });
    for (const team of ['red', 'blue']) {
      const ds = deliveryStones[team];
      if (!ds.visible || !inFront(ds)) continue;
      const b = projectStone(ds);
      if (b) entities.push({ id: `delivery-stone-${team}`, kind: 'stone', ...b });
    }
    for (const team of ['red', 'blue']) {
      const t = teams[team];
      const named = [
        ...t.sweepers.map((s, i) => [`${team}-sweeper-${i}`, s.p]),
        [`${team}-skip`, t.skip],
        ...t.watchers.map((s, i) => [`${team}-watcher-${i}`, s.p]),
        [`${team}-thrower`, t.thrower],
      ];
      for (const [id, p] of named) {
        if (!p.mesh.visible || !inFront(p.mesh)) continue;
        const b = projectPlayer(p);
        if (b) entities.push({ id, kind: 'player', ...b });
      }
    }
    return entities;
  }
  return { render, resize, renderer, camera, scene, setQuality, setQualityMode, screenToWorld, screenBoxes };
}
