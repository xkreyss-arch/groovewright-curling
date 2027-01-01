// GROOVEWRIGHT Step 1 — one continuous skinned human mesh, built procedurally.
//
// Method (replaces the rejected capsule/ball mannequin):
//   * The athlete is ONE THREE.SkinnedMesh with ONE BufferGeometry.
//   * The geometry is lofted from elliptical cross-sections swept along the
//     body's own chains (torso, arms, legs, neck/head, hands, shoes). Limb
//     lofts start INSIDE the torso/pelvis volume, so every junction is a
//     continuous surface intersection — no gaps, no ball joints, nothing
//     floating. No capsule/sphere/box body primitives anywhere.
//   * Clothing is vertex colour inside the same mesh: team jacket with zip
//     and side stripes, black trousers, curling shoes, hair, skin, gloves.
//   * A jointed Skeleton (hips/spine/chest/neck/head, shoulders/elbows/
//     wrists, thighs/shins/feet) carries smooth skin weights blended across
//     each joint, so the 2-second sweeping loop bends flesh, not parts.
//   * Broom, granite stone and ice sheet are separate props (not body).
//
// Design (frontend-design): broadcast curling palette — pale pebbled ice,
// deep-navy team jacket with a crimson zip stripe, black trousers, red
// stone handle. One memorable thing: the athlete thrown over the brush.
// Everything else stays quiet.

import * as THREE from '../vendor/three/three.module.min.js';

// ---------------------------------------------------------------- palette
const C = {
  jacket: new THREE.Color(0xb01e24),
  jacketDark: new THREE.Color(0x7d1218),
  stripe: new THREE.Color(0xf2f5f9),
  stripeWhite: new THREE.Color(0xf2f5f9),
  trousers: new THREE.Color(0x1a1d23),
  trousersHi: new THREE.Color(0x2c3038),
  skin: new THREE.Color(0xf2c491),
  skinShadow: new THREE.Color(0xe0aa72),
  hair: new THREE.Color(0x2b1c12),
  glove: new THREE.Color(0x1d2129),
  shoe: new THREE.Color(0xe8ecf1),
  shoeAccent: new THREE.Color(0xd92b2b),
  sole: new THREE.Color(0x3a3f47),
};

// ---------------------------------------------------------------- skeleton
// Joint positions in the posed bind stance (metres). Forward = +Z (stone
// travels +Z, brush pad ahead of it), ice at y=0. Deep lunge, torso bent
// ~55 degrees over the broom, head down watching the stone, both arms
// reaching straight down to the shaft.
export const JOINTS = {
  hips:      [ 0.00, 0.94, -0.10],
  spine:     [ 0.00, 1.08,  0.06],
  chest:     [ 0.00, 1.22,  0.24],
  neck:      [ 0.00, 1.33,  0.38],
  head:      [ 0.00, 1.44,  0.47],
  shoulderL: [-0.205, 1.27, 0.30],
  elbowL:    [-0.20, 0.97, 0.44],
  wristL:    [-0.045, 0.70, 0.565],
  shoulderR: [ 0.205, 1.27, 0.30],
  elbowR:    [ 0.21, 1.09, 0.39],
  wristR:    [ 0.035, 0.98, 0.455],
  thighL:    [-0.105, 0.92, -0.08],
  shinL:     [-0.21, 0.50, 0.22],
  footL:     [-0.215, 0.10, 0.14],
  thighR:    [ 0.105, 0.92, -0.12],
  shinR:     [ 0.17, 0.54, -0.34],
  footR:     [ 0.19, 0.13, -0.66],
};
const PARENT = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL',
  shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL',
  thighR: 'hips', shinR: 'thighR', footR: 'shinR',
};
export const BONE_NAMES = Object.keys(JOINTS);

function buildSkeleton() {
  const bones = {};
  for (const name of BONE_NAMES) {
    const bone = new THREE.Bone();
    bone.name = name;
    const p = JOINTS[name];
    const parent = PARENT[name];
    if (parent) {
      const pp = JOINTS[parent];
      bone.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
      bones[parent].add(bone);
    } else {
      bone.position.set(p[0], p[1], p[2]);
    }
    bones[name] = bone;
  }
  const skeleton = new THREE.Skeleton(BONE_NAMES.map((n) => bones[n]));
  return { bones, skeleton, root: bones.hips };
}
const boneIndex = (name) => BONE_NAMES.indexOf(name);

// ---------------------------------------------------------------- lofting
// One loft = elliptical rings swept along a Catmull-Rom chain. Each control
// point carries radii (rx across, rz depth), the bone that owns it, and a
// colour rule. Rings between controls blend radius, bone weight and colour,
// which is what makes joints bend like flesh instead of hinging like toys.
class LoftBuilder {
  constructor() {
    this.pos = []; this.col = []; this.skinIndex = []; this.skinWeight = [];
    this.index = []; this.vertCount = 0;
  }

  addLoft(points, { radial = 24, samplesPerSpan = 7, capStart = true, capEnd = true } = {}) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((q) => new THREE.Vector3(...q.p)), false, 'catmullrom', 0.5);
    const spans = points.length - 1;
    const rings = spans * samplesPerSpan + 1;
    const ringStart = [];
    let prevNormal = null;

    for (let r = 0; r < rings; r++) {
      const t = r / (rings - 1);
      const f = t * spans;
      const i0 = Math.min(Math.floor(f), spans - 1);
      const ft = f - i0;
      const a = points[i0], b = points[i0 + 1];
      const center = curve.getPoint(t);
      const tangent = curve.getTangent(t).normalize();
      let normal = prevNormal
        ? prevNormal.clone().addScaledVector(tangent, -prevNormal.dot(tangent))
        : new THREE.Vector3(1, 0, 0).addScaledVector(tangent, -tangent.x);
      if (normal.lengthSq() < 1e-6) normal = new THREE.Vector3(0, 0, 1);
      normal.normalize();
      const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();
      prevNormal = normal.clone();

      const rx = THREE.MathUtils.lerp(a.rx, b.rx, ft);
      const rz = THREE.MathUtils.lerp(a.rz, b.rz, ft);
      const blend = THREE.MathUtils.smoothstep(ft, 0.25, 0.75);
      const sameBone = a.bone === b.bone;

      ringStart.push(this.vertCount);
      for (let s = 0; s < radial; s++) {
        const theta = (s / radial) * Math.PI * 2;
        const cx = Math.cos(theta), sz = Math.sin(theta);
        let scale = 1;
        if (a.squash || b.squash) {
          const sa = a.squash ? a.squash(theta) : 1;
          const sb = b.squash ? b.squash(theta) : 1;
          scale = THREE.MathUtils.lerp(sa, sb, ft);
        }
        const v = center.clone()
          .addScaledVector(normal, cx * rx * scale)
          .addScaledVector(binormal, sz * rz * scale);
        this.pos.push(v.x, v.y, v.z);
        const colorFn = ft < 0.5 ? a.color : b.color;
        const col = colorFn(theta, t, ft, v);
        this.col.push(col.r, col.g, col.b);
        if (sameBone) {
          this.skinIndex.push(boneIndex(a.bone), 0, 0, 0);
          this.skinWeight.push(1, 0, 0, 0);
        } else {
          this.skinIndex.push(boneIndex(a.bone), boneIndex(b.bone), 0, 0);
          this.skinWeight.push(1 - blend, blend, 0, 0);
        }
        this.vertCount++;
      }
    }
    for (let r = 0; r < rings - 1; r++) {
      for (let s = 0; s < radial; s++) {
        const s2 = (s + 1) % radial;
        const q0 = ringStart[r] + s, q1 = ringStart[r] + s2;
        const q2 = ringStart[r + 1] + s, q3 = ringStart[r + 1] + s2;
        this.index.push(q0, q2, q1, q1, q2, q3);
      }
    }
    const cap = (ring, point, isEnd) => {
      const c = new THREE.Vector3(...point.p);
      const idx = this.vertCount++;
      this.pos.push(c.x, c.y + (isEnd ? 0.012 : -0.012), c.z);
      const col = point.color(0, 0, 0, c);
      this.col.push(col.r, col.g, col.b);
      this.skinIndex.push(boneIndex(point.bone), 0, 0, 0);
      this.skinWeight.push(1, 0, 0, 0);
      for (let s = 0; s < radial; s++) {
        const s2 = (s + 1) % radial;
        if (isEnd) this.index.push(ring + s, idx, ring + s2);
        else this.index.push(ring + s, ring + s2, idx);
      }
    };
    if (capStart) cap(ringStart[0], points[0], false);
    if (capEnd) cap(ringStart[ringStart.length - 1], points[points.length - 1], true);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeight, 4));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

// theta: 0 -> +normal (body left), PI/2 -> +binormal. For the bent torso
// chain the binormal points back/up, so chest front is near sin(theta) = -1.
const frontness = (theta) => -Math.sin(theta);
const sideness = (theta) => Math.abs(Math.cos(theta));

function jacketColor(theta) {
  const f = frontness(theta);
  if (f > 0.997) return C.stripe;
  return f < -0.55 ? C.jacketDark : C.jacket;
}
// Sleeves: plain jacket, one thin cuff band near the wrist (t along arm).
const sleeveColor = (theta, t) => (t > 0.86 && t < 0.92 ? C.stripeWhite : jacketColor(theta));
const trouserColor = (theta) => (frontness(theta) > 0.6 ? C.trousersHi : C.trousers);
const skinColor = (theta) => (frontness(theta) < -0.4 ? C.skinShadow : C.skin);
const gloveColor = () => C.glove;

// ---------------------------------------------------------------- the body
function buildBodyGeometry() {
  const L = new LoftBuilder();
  const J = JOINTS;

  // Torso: pelvis -> waist -> chest -> shoulder line -> collar, one loft.
  L.addLoft([
    { p: [0, 0.84, -0.15], rx: 0.138, rz: 0.102, bone: 'hips', color: trouserColor },
    { p: [0, 0.90, -0.125], rx: 0.152, rz: 0.110, bone: 'hips', color: trouserColor },
    { p: J.hips, rx: 0.158, rz: 0.112, bone: 'hips', color: jacketColor },
    { p: [0, 1.01, -0.03], rx: 0.150, rz: 0.108, bone: 'spine', color: jacketColor },
    { p: [0, 1.02, -0.02], rx: 0.155, rz: 0.112, bone: 'spine', color: jacketColor },
    { p: J.spine, rx: 0.165, rz: 0.120, bone: 'spine', color: jacketColor },
    { p: [0, 1.16, 0.16], rx: 0.190, rz: 0.130, bone: 'chest', color: jacketColor },
    { p: J.chest, rx: 0.205, rz: 0.132, bone: 'chest', color: jacketColor },
    { p: [0, 1.30, 0.335], rx: 0.185, rz: 0.115, bone: 'chest', color: jacketColor },
    { p: [0, 1.345, 0.385], rx: 0.085, rz: 0.075, bone: 'neck', color: jacketColor },
  ], { radial: 36, samplesPerSpan: 8 });

  // Neck + head: one loft. Hair over top/back of the same surface, nose as
  // a radius bump, eye-socket shading painted into vertices.
  // Hair is a cap over the top and back of the skull, never a band
  // across the face: the front of every ring below the crown is skin,
  // so eyes and mouth (separate dark insets on the head bone) read.
  const headColor = (ring) => (theta) => {
    const f = frontness(theta);
    if (ring >= 3 && f < 0.25) return C.hair;
    if (ring >= 4 && f < 0.62) return C.hair;
    if (ring >= 5) return C.hair;
    return C.skin;
  };
  const nose = (theta) => 1 + 0.06 * Math.max(0, frontness(theta)) ** 8;
  L.addLoft([
    { p: [0, 1.325, 0.375], rx: 0.052, rz: 0.055, bone: 'neck', color: skinColor },
    { p: [0, 1.385, 0.43], rx: 0.058, rz: 0.062, bone: 'neck', color: skinColor },
    { p: [0, 1.425, 0.475], rx: 0.072, rz: 0.082, bone: 'head', color: headColor(2), squash: nose },
    { p: J.head, rx: 0.082, rz: 0.094, bone: 'head', color: headColor(3), squash: nose },
    { p: [0, 1.505, 0.50], rx: 0.078, rz: 0.090, bone: 'head', color: headColor(4) },
    { p: [0, 1.545, 0.495], rx: 0.058, rz: 0.068, bone: 'head', color: headColor(5) },
    { p: [0, 1.575, 0.488], rx: 0.026, rz: 0.032, bone: 'head', color: headColor(6) },
  ], { radial: 32, samplesPerSpan: 7 });

  // Arms: start buried inside chest, sleeve -> elbow -> glove fist on shaft.
  const arm = (side) => {
    const sh = J[`shoulder${side}`], el = J[`elbow${side}`], wr = J[`wrist${side}`];
    const inward = side === 'L' ? 1 : -1;
    L.addLoft([
      { p: [sh[0] + inward * 0.10, sh[1] - 0.01, sh[2] - 0.02], rx: 0.082, rz: 0.082, bone: 'chest', color: sleeveColor },
      { p: sh, rx: 0.078, rz: 0.080, bone: `shoulder${side}`, color: sleeveColor },
      { p: [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 + 0.01, (sh[2] + el[2]) / 2], rx: 0.064, rz: 0.066, bone: `shoulder${side}`, color: sleeveColor },
      { p: el, rx: 0.054, rz: 0.056, bone: `elbow${side}`, color: sleeveColor },
      { p: [(el[0] + wr[0]) / 2, (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2], rx: 0.049, rz: 0.051, bone: `elbow${side}`, color: sleeveColor },
      { p: [wr[0] + (el[0] - wr[0]) * 0.16, wr[1] + (el[1] - wr[1]) * 0.16, wr[2] + (el[2] - wr[2]) * 0.16], rx: 0.041, rz: 0.043, bone: `wrist${side}`, color: sleeveColor },
      { p: wr, rx: 0.043, rz: 0.047, bone: `wrist${side}`, color: gloveColor },
      { p: [wr[0] * 0.4, wr[1] - 0.055, wr[2] + 0.028], rx: 0.036, rz: 0.040, bone: `wrist${side}`, color: gloveColor },
    ], { radial: 24, samplesPerSpan: 7 });
  };
  arm('L'); arm('R');

  // Legs: thigh buried in pelvis -> knee -> calf -> ankle.
  const leg = (side) => {
    const th = J[`thigh${side}`], kn = J[`shin${side}`], an = J[`foot${side}`];
    L.addLoft([
      { p: [th[0] * 0.45, th[1] + 0.06, th[2] - 0.02], rx: 0.096, rz: 0.098, bone: 'hips', color: trouserColor },
      { p: th, rx: 0.104, rz: 0.106, bone: `thigh${side}`, color: trouserColor },
      { p: [(th[0] + kn[0]) / 2, (th[1] + kn[1]) / 2, (th[2] + kn[2]) / 2 + 0.015], rx: 0.090, rz: 0.094, bone: `thigh${side}`, color: trouserColor },
      { p: kn, rx: 0.070, rz: 0.074, bone: `shin${side}`, color: trouserColor },
      { p: [(kn[0] + an[0]) / 2, (kn[1] + an[1]) / 2 + 0.02, (kn[2] + an[2]) / 2 - 0.02], rx: 0.066, rz: 0.070, bone: `shin${side}`, color: trouserColor },
      { p: [an[0], an[1] + 0.05, an[2]], rx: 0.046, rz: 0.049, bone: `foot${side}`, color: trouserColor },
      { p: an, rx: 0.040, rz: 0.043, bone: `foot${side}`, color: trouserColor },
    ], { radial: 26, samplesPerSpan: 7 });
  };
  leg('L'); leg('R');

  // Curling shoes: flattened heel->toe loft in the same mesh.
  const shoe = (side, heel, toe, liftToe) => {
    const shoeColor = (theta, t, ft, v) => {
      if (v.y < 0.028) return C.sole;
      if (t > 0.55 && t < 0.8 && sideness(theta) > 0.8) return C.shoeAccent;
      return C.shoe;
    };
    const mid = [(heel[0] + toe[0]) / 2, 0.045, (heel[2] + toe[2]) / 2];
    L.addLoft([
      { p: [heel[0], Math.max(heel[1], 0.05), heel[2]], rx: 0.046, rz: 0.052, bone: `foot${side}`, color: shoeColor },
      { p: mid, rx: 0.050, rz: 0.045, bone: `foot${side}`, color: shoeColor },
      { p: [toe[0], liftToe, toe[2]], rx: 0.044, rz: 0.036, bone: `foot${side}`, color: shoeColor },
      { p: [toe[0], liftToe - 0.008, toe[2] + (toe[2] > heel[2] ? 0.045 : -0.045)], rx: 0.030, rz: 0.024, bone: `foot${side}`, color: shoeColor },
    ], { radial: 22, samplesPerSpan: 6 });
  };
  shoe('L', [-0.215, 0.07, 0.075], [-0.215, 0.04, 0.30], 0.038);
  shoe('R', [0.19, 0.13, -0.70], [0.19, 0.035, -0.52], 0.032);

  return L.build();
}

export const TEAM_KIT = {
  red:  { jacket: 0xb01e24, jacketDark: 0x7d1218, accent: 0xd92b2b },
  blue: { jacket: 0x1d4fa1, jacketDark: 0x143a7a, accent: 0x2456d6 },
};
export function buildSweeper(team = 'red') {
  const kit = TEAM_KIT[team] || TEAM_KIT.red;
  C.jacket.setHex(kit.jacket); C.jacketDark.setHex(kit.jacketDark);
  const { bones, skeleton, root } = buildSkeleton();
  const geometry = buildBodyGeometry();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.72, metalness: 0.0,
  });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(root);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;

  // Face insets on the head bone: two dark eyes with a white glint and
  // an open shouting mouth, sitting proud of the skin loft on the
  // face's front (+Z in bind pose) so they survive thumbnail size.
  const faceDark = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.55 });
  const faceWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x7d1a1a, roughness: 0.6 });
  for (const sx of [-1, 1]) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 12, 10), faceWhite);
    white.scale.set(1, 1.25, 0.55);
    white.position.set(sx * 0.033, 0.018, 0.080);
    bones.head.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), faceDark);
    pupil.scale.set(1, 1.3, 0.6);
    pupil.position.set(sx * 0.033, 0.016, 0.089);
    bones.head.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.007, 0.008), faceDark);
    brow.position.set(sx * 0.033, 0.047, 0.082);
    brow.rotation.z = sx * -0.18;
    bones.head.add(brow);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 10), mouthMat);
  mouth.scale.set(1.15, 0.85, 0.5);
  mouth.position.set(0, -0.048, 0.082);
  bones.head.add(mouth);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.007, 0.006), faceWhite);
  teeth.position.set(0, -0.040, 0.089);
  bones.head.add(teeth);

  const stats = {
    arms: 2, legs: 2,
    bones: BONE_NAMES.length,
    vertices: geometry.attributes.position.count,
    triangles: geometry.index.count / 3,
    meshes: 1,
  };

  // 2-second sweeping loop: brush + hands sweep side to side, torso rocks,
  // feet stay planted (leg bones never rotate).
  const base = {};
  for (const n of BONE_NAMES) base[n] = bones[n].rotation.clone();
  function pose(t, broom, phase = 0, effort = 1) {
    const s = Math.sin(((t + phase) / 2) * Math.PI * 2) * effort;
    const sway = s * 0.055;
    bones.spine.rotation.z = base.spine.z + s * 0.045;
    bones.chest.rotation.z = base.chest.z + s * 0.05;
    bones.chest.rotation.x = base.chest.x + Math.abs(s) * 0.02;
    bones.head.rotation.z = base.head.z - s * 0.03;
    bones.head.rotation.x = base.head.x + 0.38; // eyes down on the stone
    bones.neck.rotation.x = base.neck.x + 0.18;
    for (const side of ['L', 'R']) {
      bones[`shoulder${side}`].rotation.z = base[`shoulder${side}`].z + s * 0.10;
      bones[`elbow${side}`].rotation.z = base[`elbow${side}`].z + s * 0.06;
      bones[`wrist${side}`].rotation.z = base[`wrist${side}`].z + s * 0.04;
    }
    if (broom) {
      broom.position.x = sway;
      broom.rotation.z = -s * 0.07;
    }
    return { sway };
  }

  // Standing poses from the same skinned mesh: straighten the spine and
  // legs, raise the root so both shoes plant, then gesture. The skip
  // points down the sheet and shouts; opponents watch, broom upright.
  function stand(t, kind = 'watch') {
    const breathe = Math.sin(t * 1.6) * 0.012;
    bones.hips.position.set(0, 1.00, -0.04);
    bones.hips.rotation.set(0.04, 0, 0);
    bones.spine.rotation.set(-0.42 + breathe, 0, 0);
    bones.chest.rotation.set(-0.30, kind === 'skip' ? -0.18 : 0.08, 0);
    bones.neck.rotation.set(-0.24, 0, 0);
    bones.head.rotation.set(kind === 'skip' ? -0.18 : -0.04, kind === 'skip' ? 0.25 : -0.15, 0);
    // legs: rotate each chain back under the hips so shoes plant flat
    bones.thighL.rotation.set(0.48, 0, 0.05);
    bones.shinL.rotation.set(-0.22, 0, -0.02);
    bones.footL.rotation.set(-0.10, 0, 0);
    bones.thighR.rotation.set(-0.38, 0, -0.05);
    bones.shinR.rotation.set(0.30, 0, 0.02);
    bones.footR.rotation.set(0.12, 0, 0);
    if (kind === 'celebrate') {
      // Winners: both arms thrown skyward, head up, chest open.
      const bounce = Math.abs(Math.sin(t * 4.4)) * 0.05;
      bones.hips.position.y = 1.00 + bounce;
      bones.spine.rotation.x = -0.50 + breathe;
      bones.chest.rotation.x = -0.38;
      bones.neck.rotation.x = -0.34;
      bones.head.rotation.set(-0.30, 0, 0);
      bones.shoulderR.rotation.set(-2.92, 0, -0.38);
      bones.elbowR.rotation.set(0.18, 0, 0);
      bones.wristR.rotation.set(0, 0, 0);
      bones.shoulderL.rotation.set(-2.78, 0, 0.42);
      bones.elbowL.rotation.set(0.30, 0, 0);
      bones.wristL.rotation.set(0, 0, 0);
    } else if (kind === 'skip') {
      const jab = Math.sin(t * 5.2) * 0.05;
      bones.shoulderR.rotation.set(-1.38 + jab, 0, -0.30); // point at the house
      bones.elbowR.rotation.set(0.12, 0, 0);
      bones.wristR.rotation.set(0, 0, 0);
      bones.shoulderL.rotation.set(0.55, 0, 0.35);          // broom hand low
      bones.elbowL.rotation.set(0.35, 0, 0);
    } else if (kind === 'lean') {
      bones.shoulderR.rotation.set(0.30, 0, -0.30);
      bones.elbowR.rotation.set(0.55, 0, 0);
      bones.shoulderL.rotation.set(0.30, 0, 0.30);
      bones.elbowL.rotation.set(0.55, 0, 0);
      bones.head.rotation.y = -0.35;
    } else {
      bones.shoulderR.rotation.set(0.18, 0, -0.22);
      bones.elbowR.rotation.set(0.30, 0, 0);
      bones.shoulderL.rotation.set(0.18, 0, 0.22);
      bones.elbowL.rotation.set(0.30, 0, 0);
    }
  }
  return { mesh, bones, skeleton, pose, stand, stats, team };
}

// ---------------------------------------------------------------- props
export function buildBroom(team = 'red') {
  const accent = (TEAM_KIT[team] || TEAM_KIT.red).accent;
  const group = new THREE.Group();
  const padTop = new THREE.Vector3(0.0, 0.045, 0.86);
  const shaftTop = new THREE.Vector3(0.01, 1.14, 0.375);
  const dir = shaftTop.clone().sub(padTop);
  const len = dir.length();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.021, len, 14),
    new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.45, metalness: 0.35 }));
  shaft.position.copy(padTop).addScaledVector(dir, 0.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  shaft.castShadow = true;
  group.add(shaft);
  for (const f of [0.60, 0.87]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0185, 0.0185, 0.11, 14),
      new THREE.MeshStandardMaterial({ color: accent, roughness: 0.8 }));
    band.position.copy(padTop).addScaledVector(dir, f);
    band.quaternion.copy(shaft.quaternion);
    group.add(band);
  }
  // Flat rectangular brush pad on the ice, ahead of the stone —
  // oversized and team-bright so the broom head reads at thumbnail.
  const w = 0.36, d = 0.13, r = 0.04;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -d / 2);
  shape.lineTo(w / 2 - r, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  shape.lineTo(w / 2, d / 2 - r); shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  shape.lineTo(-w / 2 + r, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  shape.lineTo(-w / 2, -d / 2 + r); shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const pad = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.85 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.043, 0.86);
  pad.castShadow = true; pad.receiveShadow = true;
  group.add(pad);
  const face = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0xb9c6d4, roughness: 1 }));
  face.rotation.x = -Math.PI / 2;
  face.position.set(0, 0.007, 0.86);
  group.add(face);
  return group;
}

export function buildStone(team = 'red') {
  const group = new THREE.Group();
  const pts = [];
  const profile = [
    [0.001, 0.0], [0.105, 0.0], [0.128, 0.012], [0.145, 0.045],
    [0.148, 0.075], [0.140, 0.105], [0.118, 0.128], [0.080, 0.140], [0.001, 0.144],
  ];
  for (const [x, y] of profile) pts.push(new THREE.Vector2(x, y));
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#6d7278'; ctx.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 5200; i++) {
    const g = 70 + Math.floor(rnd() * 130);
    ctx.fillStyle = `rgb(${g},${g + 3},${g + 8})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 1.6, 1.6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 48),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.05 }));
  body.castShadow = true; body.receiveShadow = true;
  group.add(body);
  const capColor = team === 'blue' ? 0x2456d6 : 0xd92b2b;
  const red = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.38 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.108, 0.026, 40), red);
  cap.position.set(0, 0.142, 0); cap.castShadow = true;
  group.add(cap);
  for (const sx of [-0.055, 0.055]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.055, 12), red);
    post.position.set(sx, 0.165, 0); post.castShadow = true;
    group.add(post);
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.15, 14), red);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, 0.196, 0); grip.castShadow = true;
  group.add(grip);
  return group;
}

export function buildIce() {
  const group = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#e9eff5'; ctx.fillRect(0, 0, 512, 512);
  let seed = 13;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 9000; i++) {
    const v = 215 + Math.floor(rnd() * 40);
    ctx.fillStyle = `rgb(${v - 12},${v - 4},${v + 4})`;
    ctx.beginPath(); ctx.arc(rnd() * 512, rnd() * 512, 0.8 + rnd() * 1.4, 0, 7); ctx.fill();
  }
  const grad = ctx.createLinearGradient(200, 0, 312, 0);
  grad.addColorStop(0, 'rgba(160,180,200,0)');
  grad.addColorStop(0.5, 'rgba(160,180,200,0.28)');
  grad.addColorStop(1, 'rgba(160,180,200,0)');
  ctx.fillStyle = grad; ctx.fillRect(200, 0, 112, 512);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(7.5, 11),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.0 }));
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set(0, 0, 0.4);
  sheet.receiveShadow = true;
  group.add(sheet);
  const ring = (radius, color, opacity) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.035, radius, 72),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.002, 3.1);
    group.add(m);
  };
  ring(1.83, 0x2b5ea7, 0.5); ring(1.22, 0xf4f7fa, 0.65);
  ring(0.61, 0xc22424, 0.55); ring(0.15, 0xf4f7fa, 0.7);
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(0.025, 7),
    new THREE.MeshBasicMaterial({ color: 0x2b5ea7, transparent: true, opacity: 0.35 }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.0015, 0.4);
  group.add(line);
  return group;
}
