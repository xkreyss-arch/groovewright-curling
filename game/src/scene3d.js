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

function buildArena(scene) {
  // Apron fills every edge of the frame — no sky, no dark border.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshStandardMaterial({ color: 0xc4d3e2, roughness: 0.95 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.02, -4);
  apron.receiveShadow = true;
  scene.add(apron);
  for (const lx of [-6.4, 6.4]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 15.6),
      new THREE.MeshStandardMaterial({ color: 0xd7e3ee, roughness: 0.6 }));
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

  // Thin crowd strip: three stepped rows beyond the far board and
  // behind the house. Instanced bodies + heads, muted winter colours.
  const crowdAt = [];
  let seed = 41;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let row = 0; row < 2; row++) {
    for (let z = -11.4; z < 3.3; z += 0.52) {
      if (rnd() < 0.16) continue;
      crowdAt.push({ x: 4.85 + row * 0.6, y: 0.5 + row * 0.4, z: z + rnd() * 0.16 });
    }
    for (let x = -3.6; x < 3.7; x += 0.52) {
      if (rnd() < 0.16) continue;
      crowdAt.push({ x: x + rnd() * 0.16, y: 0.5 + row * 0.4, z: 4.45 + row * 0.6 });
    }
  }
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c8, roughness: 0.9 });
  for (let row = 0; row < 2; row++) {
    const tier = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42 + row * 0.42, 15.4), tierMat);
    tier.position.set(4.85 + row * 0.6, (0.42 + row * 0.42) / 2, -4.1);
    scene.add(tier);
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.42 + row * 0.42, 0.6), tierMat);
    tier2.position.set(0, (0.42 + row * 0.42) / 2, 4.45 + row * 0.6);
    scene.add(tier2);
  }
  const bodyGeo = new THREE.CylinderGeometry(0.105, 0.14, 0.44, 8);
  const headGeo = new THREE.SphereGeometry(0.085, 10, 8);
  const bodies = new THREE.InstancedMesh(bodyGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.9 }), crowdAt.length);
  const heads = new THREE.InstancedMesh(headGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), crowdAt.length);
  const palette = [0x71808f, 0x8a5a5a, 0x55708f, 0x7d8a6b, 0x9a8a6e, 0x5d5d68, 0xa87a84, 0x46657a];
  const skins = [0xe8b88a, 0xc98e5f, 0xf2c491, 0x9a6b42];
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  crowdAt.forEach((p, i) => {
    m4.makeTranslation(p.x, p.y + 0.22, p.z);
    bodies.setMatrixAt(i, m4);
    bodies.setColorAt(i, col.setHex(palette[i % palette.length]));
    m4.makeTranslation(p.x, p.y + 0.55, p.z);
    heads.setMatrixAt(i, m4);
    heads.setColorAt(i, col.setHex(skins[i % skins.length]));
  });
  scene.add(bodies, heads);

  // Arena walls: pale panels with a light strip, closing the frame.
  const wallTex = canvasTexture(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#d9e5f0'); grad.addColorStop(1, '#b7c9da');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, 26, w, 12);
    ctx.fillStyle = 'rgba(20,51,94,0.16)';
    for (let x = 0; x < w; x += 128) ctx.fillRect(x, 0, 3, h);
    ctx.font = '900 44px Arial, sans-serif';
    ctx.fillStyle = 'rgba(20,51,94,0.30)';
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
  scene.background = new THREE.Color(0xd4e2ee);
  scene.fog = new THREE.Fog(0xd4e2ee, 26, 46);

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
  const camTarget = new THREE.Vector3(0.5, 0, -2.75);
  const camPos = new THREE.Vector3(-5.7, 6.6, -8.4);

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
      const layers = [
        [w, GOLD.edge, hot ? 0.62 : 0.4, 0.004],
        [w * 0.72, GOLD.mid, hot ? 0.88 : 0.6, 0.007],
        [w * 0.40, GOLD.core, hot ? 0.96 : 0.72, 0.010],
      ];
      for (const [width, color, opacity, y] of layers) {
        const r = ribbon(sorted, width, color, opacity, y);
        if (r) grooveGroup.add(r);
      }
    }
    scene.add(grooveGroup);
  }

  function rebuildTrail(trail) {
    if (trailGroup) scene.remove(trailGroup);
    trailGroup = new THREE.Group();
    if (trail && trail.length > 1) {
      const pts = trail.filter((_, i) => i % 2 === 0 || i === trail.length - 1);
      const spray = ribbon(pts, 0.85, 0xffffff, 0.38, 0.012);
      const core = ribbon(pts, 0.42, 0xffe9a8, 0.60, 0.014);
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
      const ahead = i === 0 ? 0.52 : 0.80;
      const x = heroPos.x + side * 0.62;
      const z = heroPos.z + ahead;
      p.mesh.position.set(x, 0, z);
      p.mesh.rotation.y = side * -0.10;
      broom.position.set(x, 0, z);
      broom.rotation.y = side * 0.30; // pads angled in toward the stone
      p.pose(t, broom, i * 1.0, state.sweeping === false ? 0.35 : 1);
      broom.position.x = x + Math.sin(((t + i) / 2) * Math.PI * 2) * 0.055;
    });
    // Skip behind the house, pointing down the sheet, shouting.
    active.skip.mesh.visible = true;
    active.skip.mesh.position.set(1.95, 0, 1.55);
    active.skip.mesh.rotation.y = Math.PI - 0.25;
    active.skip.stand(t, 'skip');
    active.skipBroom.visible = true;
    placeUprightBroom(active.skipBroom, 1.35, 1.95, Math.PI);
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
    const wantZ = hero ? Math.max(-3.6, Math.min(-2.2, heroPos.z * 0.45 - 0.6)) : -2.9;
    camTarget.z += (wantZ - camTarget.z) * 0.04;
    camPos.set(-4.9, 6.1, camTarget.z - 5.6);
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
      m.thrown.red, m.thrown.blue, branches?.leave, branches?.sweep,
      state.phaseLabel, state.hint, state.shout].join('|');
    if (keyStr !== hudKey) {
      hudKey = keyStr;
      hud.score.innerHTML =
        `<div class="hud-title">GROOVEWRIGHT <span>FINAL</span></div>` +
        `<div class="hud-end">${state.phaseLabel || `END ${m.end} OF ${m.endsTotal}`}</div>` +
        `<div class="hud-line"><b class="red">EMBER</b> ${m.score.red} — ${m.score.blue} <b class="blue">FJORD</b></div>` +
        `<div class="hud-sub">hammer ${m.hammer === 'red' ? 'EMBER' : 'FJORD'} · stones left ` +
        `${8 - m.thrown.red}–${8 - m.thrown.blue}</div>`;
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
      const v = new THREE.Vector3(1.95, 1.95, 1.55).project(camera);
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
