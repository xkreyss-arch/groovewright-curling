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
  trousers: new THREE.Color(0x272c36),
  trousersHi: new THREE.Color(0x3d4452),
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
  elbowL:    [-0.24, 0.98, 0.44],
  wristL:    [-0.04, 0.74, 0.56],
  shoulderR: [ 0.205, 1.27, 0.30],
  elbowR:    [ 0.30, 0.98, 0.38],
  wristR:    [ 0.01, 1.02, 0.45],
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
        this.index.push(q0, q1, q2, q1, q3, q2);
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
        if (isEnd) this.index.push(ring + s, ring + s2, idx);
        else this.index.push(ring + s, idx, ring + s2);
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

// Cloth, not paint: loose team kit reads through fold shading —
// soft vertical creases darken the jacket and trousers where the
// fabric hangs, a wide zip and side panels break the torso up, and
// no surface is one flat doll colour. Fold phase is fixed in bind
// space, so the creases travel with the cloth when bones bend.
const foldShade = (theta, waves, depth) =>
  1 - depth * Math.max(0, Math.sin(theta * waves + 0.7)) ** 3;
const shaded = (base, k) => base.clone().multiplyScalar(k);
function jacketColor(theta, t, ft, v) {
  const f = frontness(theta);
  // Fabric detail (step 4): a dark zip with pale teeth down the
  // chest front, a white chest band, stitched side seams and
  // deeper hanging folds with horizontal wrinkle shading, so the
  // kit reads as cloth at 768 px, not flat doll paint.
  if (t > 0.962) return shaded(C.jacketDark, 0.58); // raised jacket collar
  if (f > 0.990) return shaded(C.jacketDark, 0.50); // zip tape
  if (f > 0.982) return shaded(C.stripeWhite, 0.72); // zip teeth
  if (t > 0.642 && t < 0.658 && f > 0.35) return shaded(C.stripeWhite, 0.85 * foldShade(theta, 9, 0.18)); // thin team chest stripe
  if (t > 0.30 && t < 0.325) return shaded(C.jacketDark, 0.80); // waist seam
  if (sideness(theta) > 0.93) return shaded(C.jacketDark, foldShade(theta, 9, 0.24));
  if (sideness(theta) > 0.885 && sideness(theta) < 0.905)
    return shaded(C.jacketDark, 0.82); // side seam, tonal not white
  const base = f < -0.55 ? C.jacketDark : C.jacket;
  const wrinkle = 1 - 0.11 * Math.max(0, Math.sin(t * 46 + theta * 2)) ** 2;
  return shaded(base, foldShade(theta, 9, 0.36) * wrinkle);
}
// Sleeves: loose jacket cloth with the same folds, a white cuff
// band and a darker elbow crease where the arm bends.
const sleeveColor = (theta, t, ft, v) => {
  // Task 2 clothing: shoulder seam, team stripe, deep elbow folds and a
  // dark cuff — matte jacket cloth with joints, not a smooth tube.
  if (t > 0.10 && t < 0.13) return shaded(C.jacketDark, 0.62); // shoulder seam
  if (t > 0.196 && t < 0.208) return shaded(C.stripeWhite, 0.88); // team stripe
  if (t > 0.84 && t < 0.90) return shaded(C.jacketDark, 0.72); // cuff
  if ((t > 0.50 && t < 0.545) || (t > 0.575 && t < 0.61))
    return shaded(C.jacketDark, foldShade(theta, 7, 0.34) * 0.78); // elbow folds
  const base = frontness(theta) < -0.55 ? C.jacketDark : C.jacket;
  return shaded(base, foldShade(theta, 7, 0.34));
};
const trouserColor = (theta, t) => {
  if (sideness(theta) > 0.995) return shaded(C.stripeWhite, 0.38); // trouser side stripe
  // Knee creases + cuff shading so the bend reads as a joint in cloth.
  if (t > 0.46 && t < 0.50) return shaded(C.trousers, 0.62);
  if (t > 0.53 && t < 0.565) return shaded(C.trousers, 0.74);
  if (t > 0.90) return shaded(C.trousers, 0.78);
  const crease = frontness(theta) > 0.965 ? 1.35 : 1; // pressed front crease
  const base = frontness(theta) > 0.6 ? C.trousersHi : C.trousers;
  return shaded(base, foldShade(theta, 8, 0.34) * crease);
};
const skinColor = (theta) => (frontness(theta) < -0.4 ? C.skinShadow : C.skin);
// Gloved hands gripping the broom/handle: charcoal glove with pale
// finger grooves across the fist where the fingers wrap the grip.
const handColor = (theta, t) => {
  const groove = [0.885, 0.925, 0.965].some((g) => Math.abs(t - g) < 0.012);
  if (groove) return shaded(C.glove, 0.45); // finger grooves, dark on dark
  if (t > 0.80 && t < 0.845) return shaded(C.glove, 1.35); // glove wrist strap
  return shaded(C.glove, 0.92 + 0.22 * Math.max(0, frontness(theta)));
};

// ---------------------------------------------------------------- the body
function buildBodyGeometry() {
  const L = new LoftBuilder();
  const J = JOINTS;

  // Torso: pelvis -> waist -> chest -> shoulder line -> collar, one
  // loft. A LOOSE team jacket: the hem flares over the hips, the
  // waist hangs straight instead of cinching to the body, and the
  // chest is padded out — cloth with air in it, not a painted torso.
  // The hem squash ripples the bottom edge so it hangs unevenly.
  // The hem is part of the jacket: same cloth, same colour, flaring
  // over the hips and covering the tops of the trouser legs. No dark
  // band, no ripple — a separate ring at the waist reads as a belt
  // the player is not wearing.
  const hemColor = (theta) => shaded(C.jacketDark, foldShade(theta, 9, 0.10));
  // Below the hips the loft tapers INSIDE the thighs (rx ~0.12,
  // shallow rz, trouser colour = the pelvis of the trousers) with
  // NO start cap: no plate/disc around the waist from any angle,
  // and no open ring to see inside.
  L.addLoft([
    { p: [0, 0.845, -0.13], rx: 0.142, rz: 0.094, bone: 'hips', color: () => C.trousers },
    { p: [0, 0.905, -0.115], rx: 0.158, rz: 0.106, bone: 'hips', color: () => C.trousers },
    { p: J.hips, rx: 0.172, rz: 0.124, bone: 'hips', color: hemColor },
    { p: [0, 1.01, -0.03], rx: 0.172, rz: 0.122, bone: 'spine', color: hemColor },
    { p: [0, 1.02, -0.02], rx: 0.178, rz: 0.126, bone: 'spine', color: hemColor },
    { p: J.spine, rx: 0.188, rz: 0.134, bone: 'spine', color: hemColor },
    { p: [0, 1.16, 0.16], rx: 0.202, rz: 0.140, bone: 'chest', color: jacketColor },
    { p: J.chest, rx: 0.212, rz: 0.140, bone: 'chest', color: jacketColor },
    { p: [0, 1.30, 0.335], rx: 0.188, rz: 0.120, bone: 'chest', color: jacketColor },
    { p: [0, 1.345, 0.385], rx: 0.078, rz: 0.072, bone: 'neck', color: jacketColor },
  ], { radial: 32, samplesPerSpan: 7, capStart: false });

  // Neck + head: one loft. Hair over top/back of the same surface, nose as
  // a radius bump, eye-socket shading painted into vertices.
  // Hair is a cap over the top and back of the skull, never a band
  // across the face: the front of every ring below the crown is skin,
  // so eyes and mouth (separate dark insets on the head bone) read.
  const headColor = (ring) => (theta) => {
    const f = frontness(theta);
    // Hair lives on the back and crown only. The whole face front —
    // brow, eyes, cheeks, mouth — is skin at every ring, so no dark
    // band can cross the eyes (the old blindfold read).
    // Hair is a separate crown cap (below), never vertex colour on
    // the loft: the loft frame twists along the neck chain and
    // painted hair wrapped onto cheeks/jaw as a black mask.
    return C.skin;
  };
  const nose = (theta) => 1 + 0.09 * Math.max(0, frontness(theta)) ** 8;
  // Adult head: narrower jaw/chin, flatter cheeks, smaller skull than
  // gold — head-to-body ratio of an athlete, not a doll.
  L.addLoft([
    { p: [0, 1.325, 0.375], rx: 0.046, rz: 0.050, bone: 'neck', color: skinColor },
    { p: [0, 1.385, 0.43], rx: 0.052, rz: 0.056, bone: 'neck', color: skinColor },
    { p: [0, 1.415, 0.468], rx: 0.066, rz: 0.080, bone: 'head', color: headColor(2), squash: nose },
    { p: J.head, rx: 0.080, rz: 0.094, bone: 'head', color: headColor(3), squash: nose },
    { p: [0, 1.512, 0.50], rx: 0.078, rz: 0.092, bone: 'head', color: headColor(4) },
    { p: [0, 1.555, 0.495], rx: 0.058, rz: 0.068, bone: 'head', color: headColor(5) },
    { p: [0, 1.588, 0.488], rx: 0.026, rz: 0.032, bone: 'head', color: headColor(6) },
  ], { radial: 24, samplesPerSpan: 6 });

  // Arms: start buried inside chest, sleeve -> elbow -> glove fist on shaft.
  const arm = (side) => {
    const sh = J[`shoulder${side}`], el = J[`elbow${side}`], wr = J[`wrist${side}`];
    const inward = side === 'L' ? 1 : -1;
    // Loose sleeve: padded shoulder, cloth hanging off the upper
    // arm, narrowing only at the cuff; then a skin hand whose fist
    // wraps the shaft, knuckle-wide with finger grooves (handColor).
    L.addLoft([
      { p: [sh[0] + inward * 0.10, sh[1] - 0.01, sh[2] - 0.02], rx: 0.078, rz: 0.078, bone: 'chest', color: sleeveColor },
      { p: sh, rx: 0.076, rz: 0.076, bone: `shoulder${side}`, color: sleeveColor },
      { p: [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 + 0.01, (sh[2] + el[2]) / 2], rx: 0.064, rz: 0.066, bone: `shoulder${side}`, color: sleeveColor },
      { p: el, rx: 0.052, rz: 0.054, bone: `elbow${side}`, color: sleeveColor },
      { p: [(el[0] + wr[0]) / 2, (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2], rx: 0.050, rz: 0.052, bone: `elbow${side}`, color: sleeveColor },
      { p: [wr[0] + (el[0] - wr[0]) * 0.18, wr[1] + (el[1] - wr[1]) * 0.18, wr[2] + (el[2] - wr[2]) * 0.18], rx: 0.041, rz: 0.043, bone: `wrist${side}`, color: sleeveColor },
      { p: wr, rx: 0.042, rz: 0.046, bone: `wrist${side}`, color: handColor },
      { p: [wr[0] * 0.4, wr[1] - 0.058, wr[2] + 0.030], rx: 0.040, rz: 0.044, bone: `wrist${side}`, color: handColor },
      { p: [wr[0] * 0.25, wr[1] - 0.085, wr[2] + 0.012], rx: 0.024, rz: 0.028, bone: `wrist${side}`, color: handColor },
    ], { radial: 20, samplesPerSpan: 6 });
  };
  arm('L'); arm('R');

  // Legs: thigh buried in pelvis -> knee -> calf -> ankle.
  const leg = (side) => {
    const th = J[`thigh${side}`], kn = J[`shin${side}`], an = J[`foot${side}`];
    // Loose trousers: cloth off the thigh, a baggy knee, and a cuff
    // that flares over the shoe instead of ending in a stick ankle.
    // The knee squash bulges the front where the leg bends.
    const kneeBulge = (theta) => 1 + 0.10 * Math.max(0, frontness(theta)) ** 4;
    L.addLoft([
      // Trouser colour from the very top: jacket-coloured thigh tops
      // merged into a plate/disc around the waist.
      { p: [th[0] * 0.35, th[1] + 0.055, th[2] - 0.015], rx: 0.088, rz: 0.090, bone: 'hips', color: trouserColor },
      { p: th, rx: 0.094, rz: 0.096, bone: `thigh${side}`, color: trouserColor },
      { p: [(th[0] + kn[0]) / 2, (th[1] + kn[1]) / 2, (th[2] + kn[2]) / 2 + 0.015], rx: 0.090, rz: 0.094, bone: `thigh${side}`, color: trouserColor },
      { p: kn, rx: 0.073, rz: 0.077, bone: `shin${side}`, color: trouserColor, squash: kneeBulge },
      { p: [(kn[0] + an[0]) / 2, (kn[1] + an[1]) / 2 + 0.02, (kn[2] + an[2]) / 2 - 0.02], rx: 0.066, rz: 0.070, bone: `shin${side}`, color: trouserColor },
      { p: [an[0], an[1] + 0.07, an[2]], rx: 0.052, rz: 0.056, bone: `foot${side}`, color: trouserColor },
      { p: [an[0], an[1] + 0.015, an[2]], rx: 0.056, rz: 0.060, bone: `foot${side}`, color: trouserColor },
    ], { radial: 22, samplesPerSpan: 6, capStart: false });
  };
  leg('L'); leg('R');

  // Curling shoes: flattened heel->toe loft in the same mesh.
  const shoe = (side, heel, toe, liftToe) => {
    // A real curling shoe: wide toe box, thick dark sole band, team
    // swoosh on the side, laces darkening the tongue — sized like a
    // shoe a person stands in, not a ballet slipper on a stick leg.
    const shoeColor = (theta, t, ft, v) => {
      if (v.y < 0.046) return C.sole; // thick visible sole
      if (v.y < 0.058) return shaded(C.stripeWhite, 0.72); // midsole stripe
      if (t > 0.30 && t < 0.62 && frontness(theta) > 0.75) return C.sole; // laces
      if (t > 0.52 && t < 0.82 && sideness(theta) > 0.72) return C.shoeAccent;
      if (t > 0.86) return C.shoeAccent; // toe cap
      return C.shoe;
    };
    const mid = [(heel[0] + toe[0]) / 2, 0.056, (heel[2] + toe[2]) / 2];
    L.addLoft([
      { p: [heel[0], Math.max(heel[1], 0.062), heel[2]], rx: 0.060, rz: 0.064, bone: `foot${side}`, color: shoeColor },
      { p: mid, rx: 0.064, rz: 0.056, bone: `foot${side}`, color: shoeColor },
      { p: [toe[0], liftToe + 0.008, toe[2]], rx: 0.060, rz: 0.047, bone: `foot${side}`, color: shoeColor },
      { p: [toe[0], liftToe - 0.002, toe[2] + (toe[2] > heel[2] ? 0.078 : -0.078)], rx: 0.043, rz: 0.034, bone: `foot${side}`, color: shoeColor },
    ], { radial: 18, samplesPerSpan: 5 });
  };
  shoe('L', [-0.215, 0.07, 0.075], [-0.215, 0.04, 0.30], 0.038);
  shoe('R', [0.19, 0.13, -0.70], [0.19, 0.035, -0.52], 0.032);

  return L.build();
}

export const TEAM_KIT = {
  red:  { jacket: 0xb01e24, jacketDark: 0x7d1218, accent: 0xd92b2b },
  blue: { jacket: 0x1d4fa1, jacketDark: 0x143a7a, accent: 0x2456d6 },
};
const SKINS = [0xf7cf9f, 0xc98d5f, 0xf2bd8d, 0xa9744c, 0xfbe0ba, 0xd9a878];
const HAIRS = [0x2b1c12, 0x111111, 0x8a5a2b, 0xd9b36a, 0x5a5a5a, 0x3d2415];
export function buildSweeper(team = 'red', variant = 0) {
  const kit = TEAM_KIT[team] || TEAM_KIT.red;
  C.jacket.setHex(kit.jacket); C.jacketDark.setHex(kit.jacketDark);
  C.skin.setHex(SKINS[variant % SKINS.length]);
  C.skinShadow.setHex(SKINS[variant % SKINS.length]).multiplyScalar(0.94);
  C.hair.setHex(HAIRS[variant % HAIRS.length]);
  const { bones, skeleton, root } = buildSkeleton();
  const geometry = buildBodyGeometry();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.94, metalness: 0.0, // matte fabric/skin
  });
  // Rim light (step 4): a warm fresnel edge in the shader lifts
  // every player off the pale ice, strongest at silhouette edges,
  // zero face-on so faces and kit colours stay true.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float gwFres = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
       totalEmissiveRadiance += vec3(1.0, 0.82, 0.58) * gwFres * 0.16;`);
  };
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = false; // no black broom shadow across faces at 768px
  mesh.add(root);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;

  // Face insets on the head bone: two dark eyes with a white glint and
  // an open shouting mouth, sitting proud of the skin loft on the
  // face's front (+Z in bind pose) so they survive thumbnail size.
  // Basic materials: eyes/mouth must read at thumbnail size in any
  // arena shadow — they are the expression, not lit geometry.
  const faceDark = new THREE.MeshBasicMaterial({ color: 0x140d08 });
  const faceWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0x7e2f2a });
  const brows = [];
  const skinMat = new THREE.MeshStandardMaterial({
    color: SKINS[variant % SKINS.length], roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIRS[variant % HAIRS.length], roughness: 0.92 });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xd9906c });
  for (const sx of [-1, 1]) {
    // Human-scale eyes: whites just proud of the skin, dark pupils
    // with the brow above — big enough to read the expression at
    // 768px, small enough not to read as a doll's painted eyes.
    // Smaller almond eyes under a brow ridge — adult athlete, not toy.
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 14, 12), faceWhite);
    white.scale.set(1.28, 0.82, 0.45);
    white.position.set(sx * 0.033, 0.018, 0.092);
    bones.head.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 12, 10), faceDark);
    pupil.scale.set(1, 1.1, 0.6);
    pupil.position.set(sx * 0.033, 0.017, 0.101);
    bones.head.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.009, 0.012), hairMat);
    brow.position.set(sx * 0.034, 0.044, 0.098);
    brow.rotation.z = sx * -0.14;
    bones.head.add(brow);
    brows.push(brow);
    // Ear + sideburn hair under the beanie edge.
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), skinMat);
    ear.scale.set(0.42, 1, 0.68);
    ear.position.set(sx * 0.079, -0.004, 0.002);
    bones.head.add(ear);
    // Hair under the beanie is the nape/falls below; a sideburn slab
    // read as a black rectangle on the cheek at 3x zoom, so none.
  }
  // Different faces per player (step 4): beards, long side hair or
  // a clean jaw by variant, so teammates are not clones.
  if (variant % 3 === 1) { // hair falls beside the cheeks, under beanie
    for (const sx of [-1, 1]) {
      const fall = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), hairMat);
      fall.scale.set(0.48, 2.0, 0.72);
      fall.position.set(sx * 0.078, -0.052, -0.012);
      bones.head.add(fall);
    }
  }
  // Hair at the nape under the beanie, every variant.
  const nape = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.062, 0.024), hairMat);
  nape.position.set(0, 0.014, -0.086);
  bones.head.add(nape);
  // Nose: defined bridge + tip, lit like skin; shadow under the tip.
  const noseMesh = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10),
    new THREE.MeshStandardMaterial({ color: SKINS[variant % SKINS.length], roughness: 0.82 }));
  noseMesh.scale.set(0.78, 1.55, 1.05);
  noseMesh.position.set(0, -0.016, 0.096);
  bones.head.add(noseMesh);
  const noseShadow = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.008),
    new THREE.MeshBasicMaterial({ color: 0x8a5a3a }));
  noseShadow.position.set(0, -0.040, 0.094);
  bones.head.add(noseShadow);
  // Smaller adult mouth (jaw comes from the narrowed head loft).
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10), mouthMat);
  mouth.scale.set(1.35, 0.62, 0.45);
  mouth.position.set(0, -0.060, 0.086);
  bones.head.add(mouth);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.007, 0.006), faceWhite);
  teeth.position.set(0, -0.054, 0.094);
  bones.head.add(teeth);
  // Expressions from the moment, set per role by the scene:
  // strain (sweeping), shout (skip), laugh (winners), down (losers).
  function setExpression(kind) {
    if (kind === 'focus') {
      // Delivery concentration: brows lowered toward the target,
      // mouth small and set — focused, not shouting or grinning.
      mouth.scale.set(0.95, 0.42, 0.5); mouth.position.y = -0.060;
      teeth.visible = false;
      brows[0].rotation.z = 0.24; brows[1].rotation.z = -0.24;
      brows[0].position.y = 0.052; brows[1].position.y = 0.052;
    } else if (kind === 'strain') {
      mouth.scale.set(1.22, 0.52, 0.5); mouth.position.y = -0.058;
      teeth.visible = true; teeth.scale.set(1.05, 1.0, 1); teeth.position.y = -0.056;
      brows[0].rotation.z = 0.42; brows[1].rotation.z = -0.42;
    } else if (kind === 'laugh') {
      // Open joyful grin: wide mouth, teeth showing, brows up.
      mouth.scale.set(1.34, 0.78, 0.5); mouth.position.y = -0.060;
      teeth.visible = true; teeth.scale.set(1.25, 1.7, 1); teeth.position.y = -0.048;
      brows[0].rotation.z = -0.22; brows[1].rotation.z = 0.22;
      brows[0].position.y = 0.066; brows[1].position.y = 0.066;
    } else if (kind === 'down') {
      // Small flat mouth, brows slanted up in the middle: the
      // disappointed face, readable beside the winners' grins.
      mouth.scale.set(0.82, 0.26, 0.5); mouth.position.y = -0.066;
      teeth.visible = false;
      brows[0].rotation.z = -0.52; brows[1].rotation.z = 0.52;
      brows[0].position.y = 0.052; brows[1].position.y = 0.052;
    } else { // shout
      mouth.scale.set(1.15, 1.25, 0.5); mouth.position.y = -0.058;
      teeth.visible = true; teeth.scale.set(1, 1, 1); teeth.position.y = -0.044;
      brows[0].rotation.z = 0.30; brows[1].rotation.z = -0.30;
    }
  }
  setExpression('shout');

  // Every player wears a team beanie covering the top of the head.
  // The old dark hair cap/bun/ponytail read as a black hole or mask
  // at 768px; a jacket-colour dome with a folded accent band and a
  // small pompom reads as kit, never as a hole, and leaves brow,
  // eyes and mouth on clear skin below the band.
  // Knitted beanie: ribbed canvas texture (own art) tinted by kit.
  if (!buildSweeper.knitTex && typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(0, 0, 128, 64);
    for (let x = 0; x < 128; x += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x, 0, 3, 64);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + 4, 0, 2, 64);
    }
    for (let y = 0; y < 64; y += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(0, y, 128, 2);
    }
    buildSweeper.knitTex = new THREE.CanvasTexture(cv);
    buildSweeper.knitTex.wrapS = buildSweeper.knitTex.wrapT = THREE.RepeatWrapping;
    buildSweeper.knitTex.repeat.set(3, 1);
    buildSweeper.knitTex.colorSpace = THREE.SRGBColorSpace;
  }
  const beanieMat = new THREE.MeshStandardMaterial({
    color: kit.jacket, map: buildSweeper.knitTex || null, roughness: 0.92 });
  const bandMat = new THREE.MeshStandardMaterial({
    color: kit.accent, map: buildSweeper.knitTex || null, roughness: 0.92 });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.117, 20, 14, 0, Math.PI * 2, 0, 1.78), beanieMat);
  dome.position.set(0, 0.058, 0.006);
  dome.scale.set(1, 0.92, 1.10);
  dome.rotation.x = -0.22; // front edge lifted clear of the brows, back edge down over the crown
  bones.head.add(dome);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.112, 0.116, 0.050, 22, 1, true), bandMat);
  band.position.set(0, 0.072, 0.006);
  band.scale.set(1, 1, 1.10);
  band.rotation.x = -0.20;
  band.material.side = THREE.DoubleSide;
  bones.head.add(band);
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf2f5f9, roughness: 0.95 }));
  pompom.position.set(0, 0.162, -0.016);
  bones.head.add(pompom);
  // Glove fingers wrapped around the stone handle bar, shown only
  // in delivery: a torus in player-local space centred on the grip
  // point, axis along the handle (X), so the hand visibly closes
  // around the bar instead of ending in a flat fist cap above it.
  const fingerWrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.019, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0x1d2129, roughness: 0.92 }));
  fingerWrap.rotation.y = Math.PI / 2;
  fingerWrap.visible = false;
  mesh.add(fingerWrap);
  const stats = {
    arms: 2, legs: 2,
    bones: BONE_NAMES.length,
    vertices: geometry.attributes.position.count,
    triangles: geometry.index.count / 3,
    meshes: 1,
  };

  // ---- broom grip: two-bone IK arms + broom parented to a hand bone ----
  // Every pose names two grip points (player-local metres) on one shaft.
  // The arms are solved to those grips, then the broom — a child of the
  // right wrist bone — is fitted so its shaft passes through BOTH glove
  // centres. Hands cannot detach from the broom in any pose or shot,
  // because the broom transform is derived from the hands themselves.
  // Grip spec: padGrip = hand nearer the brush pad, fPad = that grip's
  // fraction along the shaft from the pad end (shaft length 1.198m).
  const GRIPS = {
    sweep:     { L: [-0.02, 0.71, 0.59], R: [0.02, 1.00, 0.47], padGrip: 'L', fPad: 0.60 },
    watch:     { L: [0.28, 1.14, 0.225], R: [0.27, 0.90, 0.24], padGrip: 'R', fPad: 0.72 },
    lean:      { L: [0.29, 1.06, 0.30],  R: [0.30, 0.82, 0.34], padGrip: 'R', fPad: 0.66 },
    skip:      { L: [-0.27, 0.90, 0.24], R: [-0.28, 1.14, 0.225], padGrip: 'L', fPad: 0.72 },
    celebrate: { L: [-0.007, 1.735, 0.26], R: [0.265, 1.944, 0.24], padGrip: 'R', fPad: 0.28 },
  };
  const segLen = (a, b) => Math.hypot(
    JOINTS[a][0] - JOINTS[b][0], JOINTS[a][1] - JOINTS[b][1], JOINTS[a][2] - JOINTS[b][2]);
  const ARM = {
    L: { upper: segLen('shoulderL', 'elbowL'), fore: segLen('elbowL', 'wristL') },
    R: { upper: segLen('shoulderR', 'elbowR'), fore: segLen('elbowR', 'wristR') },
  };
  const _v = () => new THREE.Vector3();
  const worldPos = (bone) => bone.getWorldPosition(_v());

  // Glove centre: the fist loft extends ~5cm past the wrist bone along
  // the forearm, so the grip point sits there, not on the wrist joint.
  function gripPoint(side) {
    const wrist = worldPos(bones[`wrist${side}`]);
    const elbow = worldPos(bones[`elbow${side}`]);
    return wrist.add(wrist.clone().sub(elbow).normalize().multiplyScalar(0.05));
  }

  function aimBone(bone, fromDir, toDir) {
    const q = new THREE.Quaternion().setFromUnitVectors(
      fromDir.clone().normalize(), toDir.clone().normalize());
    const desiredWorld = q.multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    const parentWorld = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(parentWorld.invert().multiply(desiredWorld));
    mesh.updateMatrixWorld(true);
  }

  // Solve shoulder+elbow so the glove centre lands on gripLocal.
  // Iterates: solve, measure the glove error, shift the wrist target
  // by it and solve again, until the glove sits on the grip point.
  function solveArm(side, gripLocal, poleOverride = null) {
    const gripWorld = mesh.localToWorld(new THREE.Vector3(...gripLocal));
    const correction = new THREE.Vector3();
    for (let iter = 0; iter < 3; iter++) {
      bones[`shoulder${side}`].rotation.set(0, 0, 0);
      bones[`elbow${side}`].rotation.set(0, 0, 0);
      bones[`wrist${side}`].rotation.set(0, 0, 0);
      mesh.updateMatrixWorld(true);
      const shoulder = worldPos(bones[`shoulder${side}`]);
      const elbowBind = worldPos(bones[`elbow${side}`]);
      const { upper, fore } = ARM[side];
      const wristTarget = gripWorld.clone()
        .addScaledVector(gripWorld.clone().sub(shoulder).normalize(), -0.05)
        .add(correction);
      const toTarget = wristTarget.clone().sub(shoulder);
      const dist = Math.min(toTarget.length(), upper + fore - 0.005);
      const axis = toTarget.clone().normalize();
      const clamped = shoulder.clone().addScaledVector(axis, dist);
      // Elbow pole: out to the side, back and down — never through ribs.
      const poleLocal = (poleOverride
        ? new THREE.Vector3(...poleOverride)
        : new THREE.Vector3(side === 'L' ? -0.7 : 0.7, -0.25, -0.55))
        .add(new THREE.Vector3(...JOINTS[`shoulder${side}`]));
      const pole = mesh.localToWorld(poleLocal);
      const poleVec = pole.sub(shoulder);
      const bend = poleVec.clone().addScaledVector(axis, -poleVec.dot(axis));
      if (bend.lengthSq() < 1e-8) bend.set(0, -1, 0);
      bend.normalize();
      const cosA = (upper * upper + dist * dist - fore * fore) / (2 * upper * dist);
      const elbowTarget = shoulder.clone()
        .addScaledVector(axis, upper * cosA)
        .addScaledVector(bend, upper * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
      aimBone(bones[`shoulder${side}`],
        elbowBind.clone().sub(shoulder), elbowTarget.clone().sub(shoulder));
      const elbowNow = worldPos(bones[`elbow${side}`]);
      const wristNow = worldPos(bones[`wrist${side}`]);
      aimBone(bones[`elbow${side}`],
        wristNow.clone().sub(elbowNow), clamped.clone().sub(elbowNow));
      const error = gripWorld.clone().sub(gripPoint(side));
      correction.add(error);
      if (error.length() < 0.002) break;
    }
  }

  // Two-bone leg IK for the delivery lunge: foot targets are named
  // in player-local metres, knee pole decides bend direction. Gold
  // Euler leg rotations put both feet under the ice (footR y=-0.58)
  // hidden behind the stone — a broken joint. IK plants the shoes.
  const LEG = {
    L: { upper: segLen('thighL', 'shinL'), fore: segLen('shinL', 'footL') },
    R: { upper: segLen('thighR', 'shinR'), fore: segLen('shinR', 'footR') },
  };
  function solveLeg(side, footLocal, poleLocal) {
    const footWorld = mesh.localToWorld(new THREE.Vector3(...footLocal));
    bones[`thigh${side}`].rotation.set(0, 0, 0);
    bones[`shin${side}`].rotation.set(0, 0, 0);
    bones[`foot${side}`].rotation.set(0, 0, 0);
    mesh.updateMatrixWorld(true);
    const hip = worldPos(bones[`thigh${side}`]);
    const kneeBind = worldPos(bones[`shin${side}`]);
    const { upper, fore } = LEG[side];
    const toTarget = footWorld.clone().sub(hip);
    const dist = Math.min(toTarget.length(), upper + fore - 0.01);
    const axis = toTarget.clone().normalize();
    const clamped = hip.clone().addScaledVector(axis, dist);
    const pole = mesh.localToWorld(new THREE.Vector3(...poleLocal));
    const poleVec = pole.sub(hip);
    const bend = poleVec.clone().addScaledVector(axis, -poleVec.dot(axis));
    if (bend.lengthSq() < 1e-8) bend.set(0, 1, 0);
    bend.normalize();
    const cosA = (upper * upper + dist * dist - fore * fore) / (2 * upper * dist);
    const kneeTarget = hip.clone()
      .addScaledVector(axis, upper * cosA)
      .addScaledVector(bend, upper * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
    aimBone(bones[`thigh${side}`],
      kneeBind.clone().sub(hip), kneeTarget.clone().sub(hip));
    const kneeNow = worldPos(bones[`shin${side}`]);
    const footNow = worldPos(bones[`foot${side}`]);
    aimBone(bones[`shin${side}`],
      footNow.clone().sub(kneeNow), clamped.clone().sub(kneeNow));
  }

  // Fit the broom (child of the right wrist bone) onto both gloves:
  // shaft axis = pad-side grip -> other grip, pad end placed fPad of a
  // shaft length behind the pad-side grip, pad face kept level with
  // the ice unless the broom is hoisted (celebrate: pad to camera).
  function fitBroom(broom, spec, padUpLocal = [0, 1, 0]) {
    if (broom.parent !== bones.wristR) bones.wristR.add(broom);
    mesh.updateMatrixWorld(true);
    const grips = { L: gripPoint('L'), R: gripPoint('R') };
    const padGrip = grips[spec.padGrip];
    const otherGrip = grips[spec.padGrip === 'L' ? 'R' : 'L'];
    const axis = otherGrip.clone().sub(padGrip).normalize();
    const shaftLen = broom.userData.shaftLen;
    const padEnd = padGrip.clone().addScaledVector(axis, -spec.fPad * shaftLen);
    return fitBroomAxis(broom, padEnd, axis, padUpLocal, grips);
  }

  // Fit the broom onto a pad point and shaft axis (world space).
  // Two-hand poses derive both from the gloves above; the delivery
  // derives them from the one broom hand and the pad resting on
  // the ice, so the shaft never crosses the stone hand.
  function fitBroomAxis(broom, padEnd, axis, padUpLocal = [0, 1, 0], grips = null) {
    if (broom.parent !== bones.wristR) bones.wristR.add(broom);
    mesh.updateMatrixWorld(true);
    const shaftLen = broom.userData.shaftLen;
    const topEnd = padEnd.clone().addScaledVector(axis, shaftLen);
    // Orthonormal frames: local shaft frame vs wanted world frame.
    const aL = broom.userData.shaftA, bL = broom.userData.shaftB;
    const dL = bL.clone().sub(aL).normalize();
    const uL = new THREE.Vector3(0, 1, 0).cross(dL).normalize();
    const vL = dL.clone().cross(uL).normalize();
    const padUp = new THREE.Vector3(...padUpLocal)
      .applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
    let uW = padUp.clone().cross(axis);
    if (uW.lengthSq() < 1e-8) uW.set(1, 0, 0);
    uW.normalize();
    const vW = axis.clone().cross(uW).normalize();
    const frameL = new THREE.Matrix4().makeBasis(uL, vL, dL);
    const frameW = new THREE.Matrix4().makeBasis(uW, vW, axis);
    const rot = frameW.multiply(frameL.transpose());
    const pos = padEnd.clone().sub(aL.clone().applyMatrix4(rot));
    const desired = new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromRotationMatrix(rot)).setPosition(pos);
    const local = new THREE.Matrix4()
      .copy(bones.wristR.matrixWorld).invert().multiply(desired);
    local.decompose(broom.position, broom.quaternion, broom.scale);
    broom.scale.set(1, 1, 1);
    mesh.updateMatrixWorld(true);
    broom.userData.fit = { grips, padEnd, topEnd, axis };
    return broom.userData.fit;
  }

  function gripBoth(spec, broom, padUpLocal) {
    solveArm('L', spec.L);
    solveArm('R', spec.R);
    if (broom) fitBroom(broom, spec, padUpLocal);
  }

  // 2-second sweeping loop: grips (and with them the pad) sweep side
  // to side over the ice, torso rocks, feet stay planted.
  const base = {};
  for (const n of BONE_NAMES) base[n] = bones[n].rotation.clone();
  function pose(t, broom, phase = 0, effort = 1, headLift = 0) {
    fingerWrap.visible = false;
    const s = Math.sin(((t + phase) / 2) * Math.PI * 2) * effort;
    const sway = s * 0.055;
    // Weight in the sweep: hips sink and shift side to side with
    // the brush stroke, knees stay bent under the load — never a
    // straight-legged doll gliding beside the stone.
    bones.hips.position.set(JOINTS.hips[0] + s * 0.035,
      JOINTS.hips[1] - 0.035 - Math.abs(s) * 0.018, JOINTS.hips[2]);
    bones.hips.rotation.set(0.05, 0, s * 0.06);
    bones.thighL.rotation.set(0.10, 0, 0.04);
    bones.shinL.rotation.set(-0.16, 0, -0.02);
    bones.thighR.rotation.set(-0.08, 0, -0.04);
    bones.shinR.rotation.set(0.14, 0, 0.02);
    bones.spine.rotation.z = base.spine.z + s * 0.045;
    bones.chest.rotation.z = base.chest.z + s * 0.05;
    bones.chest.rotation.x = base.chest.x + Math.abs(s) * 0.02;
    bones.head.rotation.z = base.head.z - s * 0.03;
    // Eyes on the stone by default. headLift (cover shot) pitches
    // neck and head up toward the high camera and turns the face
    // a little more frontal, so eyes and mouth read instead of a
    // bowed beanie crown.
    bones.head.rotation.x = base.head.x + 0.16 - headLift;
    bones.head.rotation.y = base.head.y - 0.42 + headLift * 0.45;
    bones.neck.rotation.x = base.neck.x + 0.18 - headLift * 0.55;
    const spec = {
      ...GRIPS.sweep,
      L: [GRIPS.sweep.L[0] + sway, GRIPS.sweep.L[1], GRIPS.sweep.L[2] + Math.abs(s) * 0.02],
      R: [GRIPS.sweep.R[0] + sway, GRIPS.sweep.R[1], GRIPS.sweep.R[2] + Math.abs(s) * 0.02],
    };
    gripBoth(spec, broom);
    return { sway };
  }

  // Standing poses from the same skinned mesh: straighten the spine and
  // legs, raise the root so both shoes plant. Both hands stay on the
  // shaft in every kind — watch/lean rest the pad on the ice, the skip
  // shouts over a planted broom, winners hoist it overhead two-handed.
  function stand(t, kind = 'watch', broom = null) {
    fingerWrap.visible = false;
    const breathe = Math.sin(t * 1.6) * 0.012;
    // Athletic stance in every standing pose: hips dropped, weight
    // shifted onto one leg, both knees bent, feet planted wide —
    // a player ready to move, not a doll on a stand.
    bones.hips.position.set(0.045, 0.955, -0.04);
    // Straightening is shared hips+spine: spine alone folds the
    // torso loft into a flat disc at the waist.
    bones.hips.rotation.set(-0.20, 0, 0.055);
    bones.spine.rotation.set(-0.28 + breathe, 0, -0.03);
    bones.chest.rotation.set(-0.30, kind === 'skip' ? -0.18 : 0.08, 0);
    bones.neck.rotation.set(-0.24, 0, 0);
    bones.head.rotation.set(kind === 'skip' ? -0.18 : -0.04, kind === 'skip' ? 0.10 : -0.38, 0);
    bones.thighL.rotation.set(0.84, 0, 0.11);
    bones.shinL.rotation.set(-0.42, 0, -0.05);
    bones.footL.rotation.set(-0.16, 0, 0);
    bones.thighR.rotation.set(-0.04, 0, -0.13);
    bones.shinR.rotation.set(0.48, 0, 0.06);
    bones.footR.rotation.set(0.10, 0, 0);
    if (kind === 'celebrate') {
      // Winners bounce on bent knees, weight through both feet.
      const bounce = Math.abs(Math.sin(t * 4.4)) * 0.05;
      bones.hips.position.set(0, 0.965 + bounce, -0.04);
      bones.hips.rotation.set(-0.20, 0, 0);
      bones.thighL.rotation.set(0.86, 0, 0.16);
      bones.shinL.rotation.set(-0.52, 0, -0.08);
      bones.thighR.rotation.set(-0.10, 0, -0.18);
      bones.shinR.rotation.set(0.58, 0, 0.09);
      bones.spine.rotation.x = -0.36 + breathe;
      bones.chest.rotation.x = -0.38;
      bones.neck.rotation.x = -0.34;
      bones.head.rotation.set(0.82, -0.16, 0); // head tilted forward toward camera: eyes + grin visible, clear of the broom
      const spec = {
        ...GRIPS.celebrate,
        L: [GRIPS.celebrate.L[0], GRIPS.celebrate.L[1] + bounce, GRIPS.celebrate.L[2]],
        R: [GRIPS.celebrate.R[0], GRIPS.celebrate.R[1] + bounce, GRIPS.celebrate.R[2]],
      };
      gripBoth(spec, broom, [0, 0.35, 1]);
    } else if (kind === 'down') {
      // Disappointment with weight in it: hips sink, knees soften,
      // shoulders drop, head bows, broom rests low and heavy.
      bones.hips.position.set(-0.03, 0.915, -0.03);
      bones.hips.rotation.set(0.10, 0, -0.04);
      bones.spine.rotation.x = -0.14 + breathe;
      bones.chest.rotation.x = -0.08;
      bones.neck.rotation.x = 0.38;
      bones.head.rotation.set(0.48, -0.20, 0.06);
      gripBoth(GRIPS.watch, broom);
    } else if (kind === 'topstand') {
      // Seen from directly above: spine fully upright so the body
      // projects as head-and-shoulders over planted feet, never as
      // a figure lying along the ice. Knees keep a soft bend.
      bones.hips.position.set(0.02, 0.985, -0.05);
      bones.hips.rotation.set(-0.24, 0, 0.03);
      bones.spine.rotation.set(-0.42 + breathe, 0, 0);
      bones.chest.rotation.set(-0.44, 0.05, 0);
      bones.neck.rotation.set(-0.30, 0, 0);
      bones.head.rotation.set(-0.10, -0.30, 0);
      bones.thighL.rotation.set(0.68, 0, 0.09);
      bones.shinL.rotation.set(-0.30, 0, -0.04);
      bones.thighR.rotation.set(0.04, 0, -0.11);
      bones.shinR.rotation.set(0.34, 0, 0.05);
      gripBoth(GRIPS.watch, broom);
    } else if (kind === 'skip') {
      gripBoth(GRIPS.skip, broom);
    } else if (kind === 'lean') {
      bones.head.rotation.y = -0.55;
      gripBoth(GRIPS.lean, broom);
    } else {
      gripBoth(GRIPS.watch, broom);
    }
  }

  // Delivery: crouch in the hack, push off, slide in a deep lunge
  // with the stone (right glove on the handle, left glove on the
  // broom whose pad rests on the ice beside the stone), release
  // and rise. k: 0 crouch -> 0.45 full slide -> 0.85 release -> 1 up.
  // The slide is the real curling delivery: hips dropped low, front
  // knee bent under the chest with the slider foot flat ahead, back
  // leg stretched straight behind with the toe trailing, torso low
  // and pitched over the stone, head up with eyes down the sheet.
  // Same skinned mesh and grip IK as sweeping, so neither glove can
  // detach from the handle or the shaft, and the pad stays planted.
  function deliver(k, broom = null) {
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const seg = (a, b) => { const u = clamp01((k - a) / (b - a)); return u * u * (3 - 2 * u); };
    const push = seg(0.18, 0.45);          // crouch -> slide
    const rise = seg(0.85, 1);             // release -> stand
    // Task 2 shot 4: low flat lunge — hips dropped, torso pitched
    // flat over the stone, hips opened slightly so front knee and
    // extended back leg both read from the front-side camera.
    const hipsY = 0.54 - 0.20 * push + 0.62 * rise;
    bones.hips.position.set(0, hipsY, -0.16 + 0.04 * push);
    bones.hips.rotation.set(0.18 * push - 0.10 * rise, 0.30 * push, 0.03 * push);
    bones.spine.rotation.set(0.02 + 0.20 * push - 0.48 * rise, -0.06 * push, 0);
    bones.chest.rotation.set(0.00 + 0.16 * push - 0.42 * rise, -0.10 * push, 0);
    // Head up against the pitched torso: eyes and mouth face down
    // the sheet toward the house, never bowed at the stone.
    bones.neck.rotation.set(-0.16 - 0.24 * push + 0.14 * rise, 0, 0);
    bones.head.rotation.set(-0.08 - 0.26 * push + 0.16 * rise, -0.20 * push, 0);
    // Legs by IK foot targets (see solveLeg): front slider foot
    // flat ahead-left of the stone, front knee bent; back leg
    // stretched behind-right, toe trailing. No gaps, no feet
    // under the ice, shoes visible either side of the stone.
    const mix3 = (a, b, c) => a.map((v, i) =>
      v + (b[i] - v) * push + (c[i] - b[i]) * rise);
    solveLeg('L',
      mix3([-0.28, 0.07, 0.16], [-0.36, 0.06, 0.40], [-0.22, 0.07, 0.04]),
      [-0.75, 0.55, 0.25]);
    solveLeg('R',
      mix3([0.26, 0.09, -0.52], [0.36, 0.10, -0.92], [0.22, 0.07, -0.06]),
      [0.65, 0.30, -0.45]);
    // Right glove firmly ON the stone handle: delivery stone is
    // scaled 1.95x in scene, so its handle bar sits at y=0.382;
    // fist centre at 0.40 wraps the bar. Lifts away on release.
    const handY = 0.40 + 0.42 * rise;
    const handZ = 0.58 - 0.16 * rise;
    // Elbow poles out to each side: the broom arm reaches down-out
    // to the shaft and the stone arm bends naturally over the
    // handle — neither elbow hikes up behind the head.
    solveArm('R', [-0.01, handY, handZ], [0.80, -0.05, -0.30]);
    fingerWrap.visible = rise < 0.5;
    fingerWrap.position.set(-0.01, handY - 0.012, handZ);
    const gripL = [-0.46, 0.54 - 0.02 * push + 0.38 * rise, 0.28];
    solveArm('L', gripL, [-1.00, -0.70, -0.15]);
    if (broom) {
      // One-hand broom fit: pad planted on the ice ahead-left of
      // the stone, shaft running pad -> left glove -> short tail
      // past the glove. The stone hand never touches the shaft.
      const padLocal = [-0.54 - 0.10 * push, 0.045, 0.66 + 0.16 * push];
      const padEnd = mesh.localToWorld(new THREE.Vector3(...padLocal));
      const gripWorld = gripPoint('L');
      const axis = gripWorld.clone().sub(padEnd).normalize();
      fitBroomAxis(broom, padEnd, axis, [0, 1, 0],
        { L: gripWorld, R: gripPoint('R') });
    }
    return { hipsY, push, rise };
  }
  return { mesh, bones, skeleton, pose, stand, deliver, gripPoint, fitBroom, stats, team, setExpression };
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
  // Shaft endpoints in broom-local space: the grip fit and the broom
  // test both read these, so geometry and measurement cannot drift.
  group.userData.shaftA = padTop.clone();
  group.userData.shaftB = shaftTop.clone();
  group.userData.shaftLen = len;
  group.userData.pad = pad;
  return group;
}

// Distance from each glove centre to the shaft segment, plus the pad
// end height — the numbers the broom test asserts on (metres).
export function measureGrip(player, broom) {
  player.mesh.updateMatrixWorld(true);
  const a = broom.localToWorld(broom.userData.shaftA.clone());
  const b = broom.localToWorld(broom.userData.shaftB.clone());
  const axis = b.clone().sub(a);
  const len = axis.length();
  const distToShaft = (point) => {
    const f = Math.max(0, Math.min(1,
      point.clone().sub(a).dot(axis) / (len * len)));
    return { dist: point.distanceTo(a.clone().addScaledVector(axis, f)), frac: f };
  };
  const left = distToShaft(player.gripPoint('L'));
  const right = distToShaft(player.gripPoint('R'));
  return {
    leftDist: left.dist, rightDist: right.dist,
    leftFrac: left.frac, rightFrac: right.frac,
    padY: a.y, padPos: a, topPos: b,
    parentIsHandBone: broom.parent === player.bones.wristR,
  };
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
    new THREE.LatheGeometry(pts, 36),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.05 }));
  body.castShadow = true; body.receiveShadow = true;
  group.add(body);
  const capColor = team === 'blue' ? 0x2456d6 : 0xd92b2b;
  const red = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.38 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.108, 0.026, 28), red);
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
