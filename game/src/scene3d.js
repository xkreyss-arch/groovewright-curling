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

import * as THREE from '../vendor/three/three.module.js';
import { HOUSE, HACK, HOG_X, GROOVE_RADIUS } from './config.js';
import { buildSweeper, buildBroom, buildStone } from './sweeper3d.js';

export const SCALE = 1.83 / HOUSE.r12;
export const toWorld = (x, y) => new THREE.Vector3(
  (y - HOUSE.y) * SCALE, 0, (x - HOUSE.x) * SCALE);

const GOLD = { edge: 0xa87408, mid: 0xe8a812, core: 0xffd34d };
// Carved-channel cross-section: glowing rim crest, dark inner wall,
// bright gold bed. [offset as fraction of width, height, colour]
const CHANNEL_HOT = [
  [-0.60, 0.010, 0xb97e0a], [-0.52, 0.034, 0xffe98a], [-0.45, 0.012, 0x7a4d00],
  [-0.35, 0.004, 0x3a2400], [-0.20, 0.006, 0xa86a00], [0.00, 0.009, 0xd17d00],
  [0.20, 0.006, 0xa86a00], [0.35, 0.004, 0x3a2400], [0.45, 0.012, 0x7a4d00],
  [0.52, 0.034, 0xffe98a], [0.60, 0.010, 0xb97e0a],
];
const CHANNEL_COLD = [
  [-0.60, 0.008, 0x8a6d2e], [-0.52, 0.022, 0xd9bd7a], [-0.45, 0.009, 0x5e4a1e],
  [-0.35, 0.003, 0x3d2f12], [-0.20, 0.005, 0xa8843c], [0.00, 0.007, 0xc8a24a],
  [0.20, 0.005, 0xa8843c], [0.35, 0.003, 0x3d2f12], [0.45, 0.009, 0x5e4a1e],
  [0.52, 0.022, 0xd9bd7a], [0.60, 0.008, 0x8a6d2e],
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

// Flat ribbon following 2D game points, laid on the ice.
function ribbon(points, width, color, opacity, y) {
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
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color, transparent: opacity < 1, opacity, roughness: 0.55,
    metalness: 0.15, depthWrite: opacity >= 1,
    polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,
  }));
  m.receiveShadow = true;
  return m;
}

// Groove as a channel carved into the ice: a profiled ribbon whose
// rim crest catches light, inner walls fall into shadow and the bed
// glows bright gold — never a flat tan road.
function channelRibbon(points, width, profile) {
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
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.38, metalness: 0.25,
    emissive: 0x7a4d00, emissiveIntensity: 0.22,
    polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,
  }));
  m.receiveShadow = true;
  return m;
}

function buildArena(scene) {
  // Apron fills every edge of the frame — no sky, no dark border.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshStandardMaterial({ color: 0xaebfd2, roughness: 0.95 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.02, -4);
  apron.receiveShadow = true;
  scene.add(apron);
  for (const lx of [-6.4, 6.4]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 15.6),
      new THREE.MeshStandardMaterial({ color: 0xc2d2e2, roughness: 0.6 }));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(lx, -0.012, -4.1);
    strip.receiveShadow = true;
    scene.add(strip);
  }

  // Pebbled sheet.
  const iceTex = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#edf2f7'; ctx.fillRect(0, 0, 512, 512);
    let seed = 29;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 11000; i++) {
      const v = 222 + Math.floor(rnd() * 33);
      ctx.fillStyle = `rgb(${v - 14},${v - 6},${v + 2})`;
      ctx.beginPath(); ctx.arc(rnd() * 512, rnd() * 512, 0.7 + rnd() * 1.5, 0, 7); ctx.fill();
    }
    for (let i = 0; i < 46; i++) { // skate/sweep scuffs
      ctx.strokeStyle = 'rgba(170,190,208,0.20)';
      ctx.lineWidth = 1 + rnd() * 2;
      ctx.beginPath();
      const x = rnd() * 512, y = rnd() * 512;
      ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 26);
      ctx.stroke();
    }
  });
  iceTex.wrapS = iceTex.wrapT = THREE.RepeatWrapping;
  iceTex.repeat.set(2, 4);
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 15.6),
    new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.34 }));
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set(0, 0, -4.1);
  sheet.receiveShadow = true;
  scene.add(sheet);

  // House: filled rings at the game's own radii.
  const disc = (r, color, y) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 72),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
    scene.add(m);
  };
  disc(HOUSE.r12 * SCALE, 0x2456b8, 0.003);
  disc(HOUSE.r8 * SCALE, 0xf4f7fa, 0.005);
  disc(HOUSE.r4 * SCALE, 0xc22424, 0.007);
  disc(HOUSE.button * SCALE, 0xf4f7fa, 0.009);

  const line = (w, l, x, z, color, opacity = 0.55) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.004, z);
    scene.add(m);
  };
  line(0.035, 15.2, 0, -4.1, 0x2b5ea7, 0.30);                    // centre
  line(7.4, 0.06, 0, (HOG_X - HOUSE.x) * SCALE, 0xc22424, 0.65); // hog
  line(7.4, 0.045, 0, 0, 0x2b5ea7, 0.45);                        // tee
  line(7.4, 0.045, 0, (HACK.x - HOUSE.x) * SCALE, 0x2b5ea7, 0.4);
  line(0.05, 15.6, -3.55, -4.1, 0x2b5ea7, 0.35);
  line(0.05, 15.6, 3.55, -4.1, 0x2b5ea7, 0.35);

  // Boards with the wordmark, both sides and behind the house.
  const boardTex = canvasTexture(1024, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f2f5f9'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#14335e'; ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = '#d92b2b'; ctx.fillRect(0, h - 8, w, 8);
    ctx.font = '900 34px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#14335e';
      ctx.fillText('GROOVEWRIGHT', 24 + i * 345, h / 2 + 2);
      ctx.fillStyle = '#d92b2b';
      ctx.fillRect(300 + i * 345, 18, 26, 26);
    }
  });
  boardTex.wrapS = THREE.RepeatWrapping;
  const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 });
  const board = (w, x, z, ry) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, 0.09), boardMat);
    b.position.set(x, 0.25, z); b.rotation.y = ry;
    b.castShadow = true; b.receiveShadow = true;
    scene.add(b);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.13),
      new THREE.MeshStandardMaterial({ color: 0x14335e, roughness: 0.5 }));
    rail.position.set(x, 0.525, z); rail.rotation.y = ry;
    scene.add(rail);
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
  for (let row = 0; row < 2; row++) {
    for (let z = -11.4; z < 3.3; z += 0.60) {
      if (rnd() < 0.22) continue;
      crowdAt.push({ x: 4.90 + row * 0.62, y: 0.40 + row * 0.38, z: z + rnd() * 0.20, s: 0.9 + rnd() * 0.18 });
    }
    for (let x = -3.6; x < 3.7; x += 0.60) {
      if (rnd() < 0.22) continue;
      crowdAt.push({ x: x + rnd() * 0.20, y: 0.40 + row * 0.38, z: 4.50 + row * 0.62, s: 0.9 + rnd() * 0.18 });
    }
  }
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x54687e, roughness: 0.95 });
  for (let row = 0; row < 2; row++) {
    const tier = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.40 + row * 0.38, 15.4), tierMat);
    tier.position.set(4.90 + row * 0.62, (0.40 + row * 0.38) / 2, -4.1);
    scene.add(tier);
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.40 + row * 0.38, 0.62), tierMat);
    tier2.position.set(0, (0.40 + row * 0.38) / 2, 4.50 + row * 0.62);
    scene.add(tier2);
  }
  // Seated spectators: short wide torsos, a shoulder mass, small heads,
  // dark desaturated winter colours — a soft dark band, never pins.
  const bodyGeo = new THREE.CylinderGeometry(0.15, 0.19, 0.30, 9);
  const shoulderGeo = new THREE.SphereGeometry(0.155, 10, 8);
  const headGeo = new THREE.SphereGeometry(0.068, 10, 8);
  const crowdMat = () => new THREE.MeshStandardMaterial({ color: 0x8e99a6, roughness: 0.95 });
  const bodies = new THREE.InstancedMesh(bodyGeo, crowdMat(), crowdAt.length);
  const shoulders = new THREE.InstancedMesh(shoulderGeo, crowdMat(), crowdAt.length);
  const heads = new THREE.InstancedMesh(headGeo, crowdMat(), crowdAt.length);
  const palette = [0x2e3a4a, 0x4a3038, 0x33455c, 0x3d4436, 0x54483a, 0x2c2c34, 0x5c3f46, 0x2f4550, 0x40382e, 0x36424e];
  const skins = [0xb98a64, 0x9a6b4a, 0xc49a72, 0x7d5638];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  crowdAt.forEach((p, i) => {
    const body = palette[(i * 7) % palette.length];
    m4.compose(new THREE.Vector3(p.x, p.y + 0.17 * p.s, p.z), q,
      new THREE.Vector3(p.s, p.s, p.s));
    bodies.setMatrixAt(i, m4);
    bodies.setColorAt(i, col.setHex(body));
    m4.compose(new THREE.Vector3(p.x, p.y + 0.34 * p.s, p.z), q,
      new THREE.Vector3(p.s * 1.15, p.s * 0.62, p.s * 0.9));
    shoulders.setMatrixAt(i, m4);
    shoulders.setColorAt(i, col.setHex(body).multiplyScalar(1.12));
    m4.compose(new THREE.Vector3(p.x, p.y + 0.50 * p.s, p.z), q,
      new THREE.Vector3(p.s, p.s, p.s));
    heads.setMatrixAt(i, m4);
    heads.setColorAt(i, col.setHex(skins[i % skins.length]));
  });
  scene.add(bodies, shoulders, heads);

  // Arena walls: pale panels with a light strip, closing the frame.
  const wallTex = canvasTexture(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#a9bccd'); grad.addColorStop(1, '#8499ae');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, 26, w, 12);
    ctx.fillStyle = 'rgba(20,51,94,0.16)';
    for (let x = 0; x < w; x += 128) ctx.fillRect(x, 0, 3, h);
    ctx.font = '900 44px Arial, sans-serif';
    ctx.fillStyle = 'rgba(20,51,94,0.20)';
    ctx.fillText('GROOVEWRIGHT FINAL', 40, 120);
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
  const farWall = new THREE.Mesh(new THREE.PlaneGeometry(30, 7), wallMat);
  farWall.position.set(8.6, 3.5, -4.1); farWall.rotation.y = -Math.PI / 2;
  scene.add(farWall);
  const endWall = new THREE.Mesh(new THREE.PlaneGeometry(24, 7), wallMat);
  endWall.position.set(0, 3.5, 8.2); endWall.rotation.y = Math.PI;
  scene.add(endWall);
}

export function createScene3D(container, hud) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9c9da);
  scene.fog = new THREE.Fog(0xb9c9da, 26, 46);

  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 80);

  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x9db4c8, 1.5));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.6);
  key.position.set(-6, 11, -3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -9; key.shadow.camera.right = 9;
  key.shadow.camera.top = 10; key.shadow.camera.bottom = -10;
  key.shadow.camera.far = 32;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdcecfb, 0.9);
  fill.position.set(6, 5, 6);
  scene.add(fill);

  buildArena(scene);

  // Players: same skinned mesh, team kits. Sweeping pair + skip for the
  // team throwing, watching pair for the opponents.
  const makePlayer = (team) => {
    const p = buildSweeper(team);
    scene.add(p.mesh);
    return p;
  };
  const teams = {};
  for (const team of ['red', 'blue']) {
    const sweepers = [0, 1].map(() => {
      const p = makePlayer(team);
      const broom = buildBroom(team);
      scene.add(broom);
      return { p, broom };
    });
    const skip = makePlayer(team);
    const skipBroom = buildBroom(team);
    scene.add(skipBroom);
    const watchers = [0, 1].map(() => {
      const p = makePlayer(team);
      const broom = buildBroom(team);
      scene.add(broom);
      return { p, broom };
    });
    teams[team] = { sweepers, skip, skipBroom, watchers };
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

  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.32, 40),
    new THREE.MeshBasicMaterial({ color: 0xd92b2b, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  aimRing.rotation.x = -Math.PI / 2; aimRing.position.y = 0.02; aimRing.visible = false;
  scene.add(aimRing);
  let grooveGroup = null;
  let grooveKey = '';
  let trailGroup = null;
  let predictedLine = null;
  let hudKey = '';
  const camTarget = new THREE.Vector3(0.42, 0, -2.78);
  const camPos = new THREE.Vector3(-3.7, 4.75, -6.9);

  function rebuildGrooves(grooves, heroTeam) {
    const keyStr = grooves.length + ':' + (grooves[grooves.length - 1]?.x ?? 0).toFixed(0);
    if (keyStr === grooveKey) return;
    grooveKey = keyStr;
    if (grooveGroup) { scene.remove(grooveGroup); }
    grooveGroup = new THREE.Group();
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
      const melt = ribbon(sorted, w * 1.50, 0x5e4006, hot ? 0.38 : 0.20, 0.0025);
      if (melt) grooveGroup.add(melt);
      const channel = channelRibbon(sorted, w, hot ? CHANNEL_HOT : CHANNEL_COLD);
      if (channel) grooveGroup.add(channel);
      const spine = ribbon(sorted, w * 0.10, 0xffe98a, hot ? 0.20 : 0.12, 0.013);
      if (spine) grooveGroup.add(spine);
    }
    scene.add(grooveGroup);
  }

  function rebuildTrail(trail) {
    if (trailGroup) scene.remove(trailGroup);
    trailGroup = new THREE.Group();
    if (trail && trail.length > 1) {
      const pts = trail.filter((_, i) => i % 2 === 0 || i === trail.length - 1);
      const spray = ribbon(pts, 0.58, 0xffffff, 0.20, 0.012);
      const core = ribbon(pts, 0.30, 0xffe9a8, 0.30, 0.014);
      if (spray) trailGroup.add(spray);
      if (core) trailGroup.add(core);
    }
    scene.add(trailGroup);
  }

  function rebuildPredicted(predicted) {
    if (predictedLine) { scene.remove(predictedLine); predictedLine = null; }
    if (!predicted || predicted.length < 2) return;
    const pts = predicted.map((p) => {
      const v = toWorld(p.x, p.y); v.y = 0.03; return v;
    });
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    predictedLine = new THREE.Line(g, new THREE.LineDashedMaterial({
      color: 0x14335e, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.75,
    }));
    predictedLine.computeLineDistances();
    scene.add(predictedLine);
    const end = pts[pts.length - 1];
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.38, 40),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(end.x, 0.035, end.z);
    predictedLine.add(ring);
  }

  function placeUprightBroom(broom, x, z, ry) {
    broom.position.set(x, 0.02, z);
    broom.rotation.set(-0.62, ry, 0);
  }

  function render(state, t) {
    const { m, stones, grooves, hero } = state;
    const heroTeam = hero ? hero.team : (state.heroTeam || 'red');
    const otherTeam = heroTeam === 'red' ? 'blue' : 'red';

    if (state.aim) {
      const v = toWorld(state.aim.x, state.aim.y);
      aimRing.position.set(v.x, 0.02, v.z);
      aimRing.visible = true;
      const pulse = 1 + Math.sin(t * 6) * 0.12;
      aimRing.scale.setScalar(pulse);
    } else aimRing.visible = false;
    rebuildGrooves(grooves || [], heroTeam);
    rebuildTrail(state.trail);
    rebuildPredicted(state.predicted);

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
    });
    for (let i = stones.length; i < stonePool.length; i++) {
      stonePool[i].red.visible = stonePool[i].blue.visible = false;
    }

    // Sweepers flank the moving stone, brushes ahead of it, opposite
    // phase. Without a stone in flight they wait by the house.
    const heroPos = hero ? toWorld(hero.x, hero.y) : new THREE.Vector3(0.4, 0, -2.2);
    const active = teams[heroTeam];
    const idle = teams[otherTeam];
    active.sweepers.forEach(({ p, broom }, i) => {
      p.mesh.visible = true; broom.visible = true;
      const side = i === 0 ? -1 : 1;
      // One sweeper EACH side of the moving stone, a clear gap between
      // stone, bodies and brooms: centres 0.82m out (stone radius
      // 0.29m), level with the stone's front, turned in toward it.
      const x = heroPos.x + side * 0.88;
      const z = heroPos.z + (side > 0 ? 0.48 : 0.16);
      p.mesh.position.set(x, 0, z);
      p.mesh.rotation.y = side * -0.20;
      // Broom angled in so its pad lands on the ice just ahead of the
      // stone (pad centre ~0.38m to the side, ~0.55m ahead), shaft
      // running back to the sweeper's hands. No overlap with the stone.
      const bx = heroPos.x + side * (side > 0 ? 0.76 : 0.84);
      const bz = heroPos.z + (side > 0 ? -0.16 : -0.02);
      broom.position.set(bx, 0, bz);
      broom.rotation.y = side * -0.38;
      p.pose(t, broom, i * 1.0, state.sweeping === false ? 0.35 : 1);
      broom.position.x = bx + Math.sin(((t + i) / 2) * Math.PI * 2) * 0.045;
    });
    // Skip behind the house, pointing down the sheet, shouting.
    active.skip.mesh.visible = true;
    active.skip.mesh.position.set(1.80, 0, 1.00);
    active.skip.mesh.rotation.y = Math.PI - 0.25;
    active.skip.stand(t, 'skip');
    active.skipBroom.visible = true;
    placeUprightBroom(active.skipBroom, 1.22, 1.48, Math.PI);
    // Opponents at the far boards, watching the stone come in.
    idle.sweepers.forEach(({ p, broom }) => { p.mesh.visible = false; broom.visible = false; });
    idle.skip.mesh.visible = false;
    idle.skipBroom.visible = false;
    active.watchers.forEach(({ p, broom }) => { p.mesh.visible = false; broom.visible = false; });
    idle.watchers.forEach(({ p, broom }, i) => {
      p.mesh.visible = true; broom.visible = true;
      const z = -1.5 + i * 1.55;
      p.mesh.position.set(3.15, 0, z);
      p.mesh.rotation.y = -Math.PI / 2 + (i ? -0.25 : 0.2);
      p.stand(t + i * 2.3, i ? 'lean' : 'watch');
      placeUprightBroom(broom, 3.35, z + 0.45, -Math.PI / 2);
    });

    // Camera: high three-quarter, whole groove and house in frame,
    // easing with the stone in live play.
    const wantZ = hero ? Math.max(-3.5, Math.min(-2.4, heroPos.z * 0.40 - 0.50)) : -2.8;
    camTarget.z += (wantZ - camTarget.z) * 0.04;
    // ~1.3x closer than step2 (offset scaled by 0.77): house, stones,
    // groove and players fill the frame, groove + house stay whole.
    camPos.set(camTarget.x - 2.98, 4.70, camTarget.z - 5.18);
    camera.position.copy(camPos);
    camera.lookAt(camTarget.x, 0, camTarget.z);

    renderer.render(scene, camera);
    updateHud(state, t);
  }

  function updateHud(state, t) {
    if (!hud) return;
    const { m } = state;
    const branches = state.branches;
    const keyStr = [m.score.red, m.score.blue, m.end, m.hammer,
      m.thrown.red, m.thrown.blue, m.endScores?.length, branches?.leave, branches?.sweep,
      state.phaseLabel, state.hint, state.shout].join('|');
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
        `<div class="hud-sub">stones left EMBER ${8 - m.thrown.red} · FJORD ${8 - m.thrown.blue}</div>`;
      if (branches) {
        hud.decision.style.display = '';
        hud.decision.innerHTML =
          `<div class="dec leave"><span>LEAVE IT</span><em>${branches.leave}</em></div>` +
          `<div class="dec sweep"><span>SWEEP IT</span><em>${branches.sweep}</em></div>`;
      } else {
        hud.decision.style.display = 'none';
      }
      hud.hint.textContent = state.hint || '';
      hud.shout.textContent = state.shout || '';
      hud.shout.style.display = state.shout ? '' : 'none';
    }
    if (state.shout) {
      const v = new THREE.Vector3(1.80, 1.66, 1.00).project(camera);
      const w = container.clientWidth, h = container.clientHeight;
      hud.shout.style.left = `${(v.x * 0.5 + 0.5) * w}px`;
      hud.shout.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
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

  return { render, resize, renderer, camera, scene };
}
