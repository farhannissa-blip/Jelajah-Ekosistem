import * as THREE from 'three';

/**
 * Composite multi-part procedural 3D desert wildlife models (+X forward, Y-up, grounded at Y = 0)
 * for Ekosistem Gurun:
 *  1) Tikus Kanguru (Kangaroo Rat)       — bipedal desert hopper with long tufted tail
 *  2) Serangga Gurun (Desert Beetle)     — glossy bronze-obsidian harvester beetle with 6 articulated legs
 *  3) Kelinci Gurun (Desert Jackrabbit)  — tall black-tipped heat-radiating ears & bounding haunches
 *  4) Kadal Gurun (Horned Desert Lizard) — spiny desert reptile with undulating tail & sprawling gait
 *  5) Rubah Fennec (Fennec Fox)          — oversized heat-dissipating triangular ears & creamy coat
 *  6) Ular Derik (Diamondback Rattler)   — triangular viper head, diamondback segments & buzzing tail rattle
 *  7) Koyote (Desert Coyote)             — athletic brindled desert canid with bushy black-tipped tail
 */

const extraGeoCache = new Map<string, THREE.BufferGeometry>();
const extraMatCache = new Map<string, THREE.Material>();

function g<T extends THREE.BufferGeometry>(key: string, fn: () => T): T {
  const cached = extraGeoCache.get(key);
  if (cached) return cached as T;
  const built = fn();
  built.userData.shared = true;
  extraGeoCache.set(key, built);
  return built;
}

function m<T extends THREE.Material>(key: string, fn: () => T): T {
  const cached = extraMatCache.get(key);
  if (cached) return cached as T;
  const built = fn();
  built.userData.shared = true;
  extraMatCache.set(key, built);
  return built;
}

function makeEye(radius: number, irisHex = 0x161210): THREE.Mesh {
  const mat = m(`desert_extra_eye_${irisHex}`, () =>
    new THREE.MeshStandardMaterial({
      color: irisHex,
      roughness: 0.14,
      metalness: 0.22,
    }),
  );
  return new THREE.Mesh(
    g(`desert_extra_eye_geo_${radius.toFixed(3)}`, () => new THREE.SphereGeometry(radius, 8, 6)),
    mat,
  );
}

// ============================================================================
// 1. TIKUS KANGURU (Kangaroo Rat) — Konsumen I
// ============================================================================
export interface KangarooRatRig {
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  hindLegs: THREE.Group[];
  frontPaws: THREE.Object3D[];
}

export function createKangarooRatModel(group: THREE.Group): KangarooRatRig {
  const furMat = m('krat_fur', () =>
    new THREE.MeshStandardMaterial({ color: 0xd4b082, roughness: 0.84, metalness: 0.02 }),
  );
  const bellyMat = m('krat_belly', () =>
    new THREE.MeshStandardMaterial({ color: 0xf6eee0, roughness: 0.88, metalness: 0.01 }),
  );
  const earPinkMat = m('krat_pink', () =>
    new THREE.MeshStandardMaterial({ color: 0xdfa295, roughness: 0.52, metalness: 0.02 }),
  );
  const tuftMat = m('krat_tuft', () =>
    new THREE.MeshStandardMaterial({ color: 0x3b2d23, roughness: 0.86, metalness: 0.02 }),
  );

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.28;
  group.add(bodyGroup);

  // Compact pear-shaped nocturnal hopper torso
  const torso = new THREE.Mesh(
    g('krat_torso', () => new THREE.SphereGeometry(0.19, 10, 8)),
    furMat,
  );
  torso.scale.set(1.25, 0.96, 0.92);
  torso.rotation.z = 0.24;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const belly = new THREE.Mesh(
    g('krat_belly_geo', () => new THREE.SphereGeometry(0.15, 8, 6)),
    bellyMat,
  );
  belly.scale.set(1.05, 0.82, 0.84);
  belly.position.set(0.05, -0.05, 0);
  bodyGroup.add(belly);

  // Expressive head with large dark nocturnal eyes & rounded ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0.21, 0.12, 0);
  bodyGroup.add(headPivot);

  const skull = new THREE.Mesh(
    g('krat_skull', () => new THREE.SphereGeometry(0.125, 9, 7)),
    furMat,
  );
  skull.scale.set(1.18, 0.96, 0.98);
  skull.castShadow = true;
  headPivot.add(skull);

  const snout = new THREE.Mesh(
    g('krat_snout', () => new THREE.ConeGeometry(0.075, 0.14, 7)),
    bellyMat,
  );
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(0.14, -0.015, 0);
  headPivot.add(snout);

  const nose = new THREE.Mesh(
    g('krat_nose', () => new THREE.SphereGeometry(0.022, 6, 5)),
    earPinkMat,
  );
  nose.position.set(0.21, -0.01, 0);
  headPivot.add(nose);

  const earGeo = g('krat_ear', () => new THREE.CylinderGeometry(0.068, 0.062, 0.024, 8));
  for (const s of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, earPinkMat);
    ear.rotation.z = Math.PI / 2 - 0.28;
    ear.rotation.y = s * 0.26;
    ear.position.set(-0.02, 0.11, s * 0.088);
    headPivot.add(ear);

    const eye = makeEye(0.032, 0x110e0d);
    eye.position.set(0.085, 0.035, s * 0.09);
    headPivot.add(eye);
  }

  // Tiny tucked forepaws used for holding desert seeds
  const frontPaws: THREE.Object3D[] = [];
  const pawGeo = g('krat_forepaw', () => new THREE.CapsuleGeometry(0.024, 0.065, 3, 5));
  for (const s of [-1, 1] as const) {
    const paw = new THREE.Mesh(pawGeo, earPinkMat);
    paw.position.set(0.17, -0.07, s * 0.075);
    paw.rotation.z = 0.72;
    bodyGroup.add(paw);
    frontPaws.push(paw);
  }

  // Powerful oversized kangaroo-style hind legs (thigh + long angled foot)
  const hindLegs: THREE.Group[] = [];
  const thighGeo = g('krat_thigh', () => new THREE.SphereGeometry(0.11, 8, 6));
  const shinGeo = g('krat_shin', () => new THREE.CapsuleGeometry(0.028, 0.16, 3, 5));
  const footGeo = g('krat_foot', () => new THREE.CapsuleGeometry(0.022, 0.17, 3, 5));
  for (const s of [-1, 1] as const) {
    const legPivot = new THREE.Group();
    legPivot.position.set(-0.06, -0.05, s * 0.13);
    bodyGroup.add(legPivot);

    const thigh = new THREE.Mesh(thighGeo, furMat);
    thigh.scale.set(1.15, 0.92, 0.72);
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(shinGeo, furMat);
    shin.position.set(-0.05, -0.11, 0);
    shin.rotation.z = -0.58;
    legPivot.add(shin);

    const foot = new THREE.Mesh(footGeo, earPinkMat);
    foot.rotation.z = Math.PI / 2;
    foot.position.set(0.04, -0.21, 0);
    legPivot.add(foot);

    hindLegs.push(legPivot);
  }

  // Iconic extra-long balancing tail with dark-and-white tip tuft
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.22, -0.06, 0);
  bodyGroup.add(tailPivot);

  const tailGeo = g('krat_tail', () => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.32, -0.08, 0),
      new THREE.Vector3(-0.68, -0.06, 0),
      new THREE.Vector3(-0.96, 0.04, 0),
    ]);
    return new THREE.TubeGeometry(c, 12, 0.021, 6, false);
  });
  const tailMesh = new THREE.Mesh(tailGeo, furMat);
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);

  const tuft = new THREE.Mesh(
    g('krat_tuft_geo', () => new THREE.ConeGeometry(0.048, 0.16, 7)),
    tuftMat,
  );
  tuft.rotation.z = Math.PI / 2 - 0.25;
  tuft.position.set(-0.99, 0.05, 0);
  tailPivot.add(tuft);

  return { bodyGroup, headPivot, tailPivot, hindLegs, frontPaws };
}

export interface DesertPoseHint {
  walkWeight?: number;
  runWeight?: number;
  stalkWeight?: number;
  grazeWeight?: number;
  pounceWeight?: number;
  feedWeight?: number;
  collapsedWeight?: number;
  headYaw?: number;
}

export function animateKangarooRatRig(
  rig: KangarooRatRig,
  t: number,
  speedMult = 1,
  poseHint?: DesertPoseHint,
): void {
  const runW = THREE.MathUtils.clamp(poseHint?.runWeight ?? 0, 0, 1);
  const grazeW = THREE.MathUtils.clamp(poseHint?.grazeWeight ?? 0, 0, 1);
  const collapsedW = THREE.MathUtils.clamp(poseHint?.collapsedWeight ?? 0, 0, 1);
  const moveW = THREE.MathUtils.clamp(
    poseHint ? Math.max(poseHint.walkWeight ?? 0, runW) : 1,
    0,
    1,
  ) * (1 - collapsedW);

  const hopFreq = (runW > 0.4 ? 8.2 : 5.8) * speedMult;
  const hopCycle = t * hopFreq;
  const air = Math.max(0, Math.sin(hopCycle)) * moveW;
  const hopHeight = runW > 0.4 ? 0.44 : 0.26;

  // Authentic bipedal ricochet kangaroo-rat hop, or crouched seed-nibbling pause, or caught limp pose
  rig.bodyGroup.position.y = 0.28 + air * hopHeight - grazeW * 0.06 - collapsedW * 0.14;
  rig.bodyGroup.rotation.z =
    0.12 - Math.cos(hopCycle) * (runW > 0.4 ? 0.34 : 0.22) * moveW - grazeW * 0.26;
  rig.bodyGroup.rotation.x = collapsedW * 1.45;

  rig.hindLegs.forEach((leg) => {
    leg.rotation.z = -0.35 + air * (runW > 0.4 ? 1.15 : 0.92) + collapsedW * 0.45;
  });
  rig.frontPaws.forEach((paw, i) => {
    const nibblePaw = grazeW * Math.sin(t * 11 + i * 1.6) * 0.35;
    paw.rotation.z = 0.72 + Math.sin(hopCycle * 2 + i) * 0.15 * moveW + nibblePaw;
  });
  rig.tailPivot.rotation.z = -0.18 + Math.cos(hopCycle) * 0.28 * moveW + grazeW * 0.12;
  rig.tailPivot.rotation.y = Math.sin(hopCycle * 0.5) * 0.18 * moveW;
  rig.headPivot.rotation.y =
    (poseHint?.headYaw ?? Math.sin(t * 2.2) * 0.18) * (1 - collapsedW * 0.9);
  rig.headPivot.rotation.z = Math.sin(t * (grazeW > 0.3 ? 11.5 : 7.5)) * (grazeW > 0.3 ? 0.11 : 0.05) - grazeW * 0.24;
}

// ============================================================================
// 2. SERANGGA GURUN (Desert Harvester Beetle / Insect) — Konsumen I
// ============================================================================
export interface DesertInsectRig {
  bodyGroup: THREE.Group;
  legs: THREE.Group[];
  antennae: THREE.Object3D[];
}

export function createDesertInsectModel(group: THREE.Group): DesertInsectRig {
  const shellMat = m('dinsect_shell', () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x2b241d,
      roughness: 0.24,
      metalness: 0.36,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    }),
  );
  const bronzeMat = m('dinsect_bronze', () =>
    new THREE.MeshStandardMaterial({
      color: 0x7c5426,
      roughness: 0.34,
      metalness: 0.32,
    }),
  );
  const legMat = m('dinsect_leg_mat', () =>
    new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.48, metalness: 0.18 }),
  );

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.16;
  group.add(bodyGroup);

  // Domed striated desert darkling beetle abdomen (elytra)
  const abdomen = new THREE.Mesh(
    g('dinsect_abdomen', () => new THREE.SphereGeometry(0.18, 10, 8)),
    shellMat,
  );
  abdomen.scale.set(1.42, 0.78, 1.05);
  abdomen.position.set(-0.08, 0.03, 0);
  abdomen.castShadow = true;
  bodyGroup.add(abdomen);

  // Subtle bronze dorsal wing-seam accent
  const seam = new THREE.Mesh(
    g('dinsect_seam', () => new THREE.BoxGeometry(0.42, 0.018, 0.032)),
    bronzeMat,
  );
  seam.position.set(-0.08, 0.162, 0);
  bodyGroup.add(seam);

  // Pronotum (thorax shield)
  const thorax = new THREE.Mesh(
    g('dinsect_thorax', () => new THREE.SphereGeometry(0.12, 9, 7)),
    bronzeMat,
  );
  thorax.scale.set(0.95, 0.78, 1.12);
  thorax.position.set(0.18, 0.01, 0);
  thorax.castShadow = true;
  bodyGroup.add(thorax);

  // Head + mandibles + eyes
  const head = new THREE.Mesh(
    g('dinsect_head', () => new THREE.SphereGeometry(0.082, 8, 6)),
    shellMat,
  );
  head.position.set(0.31, -0.01, 0);
  bodyGroup.add(head);

  const antGeo = g('dinsect_ant', () => new THREE.CapsuleGeometry(0.009, 0.15, 3, 4));
  const mandGeo = g('dinsect_mand', () => new THREE.ConeGeometry(0.018, 0.07, 5));
  const antennae: THREE.Object3D[] = [];
  for (const s of [-1, 1] as const) {
    const ant = new THREE.Mesh(antGeo, legMat);
    ant.position.set(0.39, 0.03, s * 0.055);
    ant.rotation.z = -1.05;
    ant.rotation.y = s * 0.42;
    bodyGroup.add(ant);
    antennae.push(ant);

    const mand = new THREE.Mesh(mandGeo, bronzeMat);
    mand.position.set(0.38, -0.03, s * 0.032);
    mand.rotation.z = -Math.PI / 2;
    mand.rotation.y = -s * 0.25;
    bodyGroup.add(mand);
  }

  // 6 articulated scuttling insect legs (3 pairs)
  const legs: THREE.Group[] = [];
  const femurGeo = g('dinsect_femur', () => new THREE.CapsuleGeometry(0.014, 0.15, 3, 4));
  const tibiaGeo = g('dinsect_tibia', () => new THREE.CapsuleGeometry(0.011, 0.17, 3, 4));
  const xPairs = [0.22, 0.06, -0.10];
  for (let p = 0; p < 3; p++) {
    for (const s of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(xPairs[p], -0.02, s * 0.11);
      bodyGroup.add(lp);

      const femur = new THREE.Mesh(femurGeo, legMat);
      femur.position.set(0, 0.02, s * 0.07);
      femur.rotation.x = s * 1.15;
      lp.add(femur);

      const tibia = new THREE.Mesh(tibiaGeo, legMat);
      tibia.position.set(0, -0.06, s * 0.15);
      tibia.rotation.x = s * 0.35;
      lp.add(tibia);

      legs.push(lp);
    }
  }

  return { bodyGroup, legs, antennae };
}

export function animateDesertInsectRig(rig: DesertInsectRig, t: number, speedMult = 1): void {
  const step = t * 14.0 * speedMult;
  rig.bodyGroup.position.y = 0.16 + Math.abs(Math.sin(step)) * 0.016;
  rig.bodyGroup.rotation.x = Math.sin(step) * 0.04;
  // Alternating tripod insect gait!
  rig.legs.forEach((leg, idx) => {
    const pair = Math.floor(idx / 2);
    const side = idx % 2;
    const tripodPhase = (pair + side) % 2 === 0 ? 0 : Math.PI;
    leg.rotation.y = Math.sin(step + tripodPhase) * 0.36;
    leg.rotation.z = Math.max(0, Math.cos(step + tripodPhase)) * 0.18;
  });
  rig.antennae.forEach((ant, i) => {
    ant.rotation.z = -1.05 + Math.sin(t * 9.5 + i * 1.4) * 0.18;
  });
}

// ============================================================================
// 3. KELINCI GURUN (Desert Jackrabbit) — Konsumen I
// ============================================================================
export interface JackrabbitRig {
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  earL: THREE.Object3D;
  earR: THREE.Object3D;
  frontLegs: THREE.Group[];
  hindLegs: THREE.Group[];
}

export function createJackrabbitModel(group: THREE.Group): JackrabbitRig {
  const coatMat = m('jack_coat', () =>
    new THREE.MeshStandardMaterial({ color: 0xb9a385, roughness: 0.86, metalness: 0.02 }),
  );
  const creamMat = m('jack_cream', () =>
    new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.88, metalness: 0.01 }),
  );
  const earInnerMat = m('jack_ear_in', () =>
    new THREE.MeshStandardMaterial({ color: 0xdba999, roughness: 0.62, metalness: 0.01 }),
  );
  const tipBlackMat = m('jack_tip', () =>
    new THREE.MeshStandardMaterial({ color: 0x241f1c, roughness: 0.82, metalness: 0.02 }),
  );

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.36;
  group.add(bodyGroup);

  const torso = new THREE.Mesh(
    g('jack_torso', () => new THREE.SphereGeometry(0.24, 10, 8)),
    coatMat,
  );
  torso.scale.set(1.48, 0.92, 0.84);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const chest = new THREE.Mesh(
    g('jack_chest', () => new THREE.SphereGeometry(0.17, 8, 6)),
    creamMat,
  );
  chest.position.set(0.22, -0.02, 0);
  bodyGroup.add(chest);

  // Cotton tail
  const tail = new THREE.Mesh(
    g('jack_tail', () => new THREE.SphereGeometry(0.085, 7, 6)),
    creamMat,
  );
  tail.position.set(-0.36, 0.04, 0);
  bodyGroup.add(tail);

  // Head + iconic oversized black-tipped desert jackrabbit ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0.32, 0.16, 0);
  bodyGroup.add(headPivot);

  const head = new THREE.Mesh(
    g('jack_head', () => new THREE.SphereGeometry(0.145, 9, 7)),
    coatMat,
  );
  head.scale.set(1.24, 0.94, 0.86);
  head.castShadow = true;
  headPivot.add(head);

  const muzzle = new THREE.Mesh(
    g('jack_muzzle', () => new THREE.SphereGeometry(0.078, 7, 6)),
    creamMat,
  );
  muzzle.position.set(0.14, -0.03, 0);
  headPivot.add(muzzle);

  const earGeo = g('jack_ear', () => new THREE.CapsuleGeometry(0.044, 0.34, 4, 7));
  const earTipGeo = g('jack_ear_tip', () => new THREE.ConeGeometry(0.044, 0.11, 7));
  let earL!: THREE.Object3D;
  let earR!: THREE.Object3D;
  for (const s of [-1, 1] as const) {
    const earGrp = new THREE.Group();
    earGrp.position.set(-0.02, 0.13, s * 0.068);
    earGrp.rotation.z = 0.24;
    earGrp.rotation.x = s * 0.18;
    headPivot.add(earGrp);

    const earMain = new THREE.Mesh(earGeo, coatMat);
    earMain.position.y = 0.16;
    earMain.scale.set(0.75, 1.0, 1.08);
    earMain.castShadow = true;
    earGrp.add(earMain);

    const earInner = new THREE.Mesh(earGeo, earInnerMat);
    earInner.position.set(0.015, 0.15, 0);
    earInner.scale.set(0.42, 0.82, 0.72);
    earGrp.add(earInner);

    const earTip = new THREE.Mesh(earTipGeo, tipBlackMat);
    earTip.position.y = 0.36;
    earGrp.add(earTip);

    if (s < 0) earL = earGrp;
    else earR = earGrp;

    const eye = makeEye(0.03, 0x221710);
    eye.position.set(0.085, 0.035, s * 0.105);
    headPivot.add(eye);
  }

  // Articulated front & long bounding hind legs
  const frontLegs: THREE.Group[] = [];
  const hindLegs: THREE.Group[] = [];
  const fLegGeo = g('jack_fleg', () => new THREE.CapsuleGeometry(0.036, 0.24, 4, 6));
  const hThighGeo = g('jack_hthigh', () => new THREE.SphereGeometry(0.145, 8, 6));
  const hFootGeo = g('jack_hfoot', () => new THREE.CapsuleGeometry(0.036, 0.24, 4, 6));

  for (const s of [-1, 1] as const) {
    const fl = new THREE.Group();
    fl.position.set(0.22, -0.06, s * 0.11);
    bodyGroup.add(fl);
    const flMesh = new THREE.Mesh(fLegGeo, coatMat);
    flMesh.position.y = -0.15;
    flMesh.castShadow = true;
    fl.add(flMesh);
    frontLegs.push(fl);

    const hl = new THREE.Group();
    hl.position.set(-0.18, -0.04, s * 0.14);
    bodyGroup.add(hl);
    const thigh = new THREE.Mesh(hThighGeo, coatMat);
    thigh.scale.set(1.18, 0.92, 0.68);
    thigh.castShadow = true;
    hl.add(thigh);
    const foot = new THREE.Mesh(hFootGeo, creamMat);
    foot.rotation.z = Math.PI / 2 - 0.18;
    foot.position.set(0.04, -0.25, 0);
    hl.add(foot);
    hindLegs.push(hl);
  }

  return { bodyGroup, headPivot, earL, earR, frontLegs, hindLegs };
}

export function animateJackrabbitRig(
  rig: JackrabbitRig,
  t: number,
  speedMult = 1,
  poseHint?: DesertPoseHint,
): void {
  const runW = THREE.MathUtils.clamp(poseHint?.runWeight ?? 0, 0, 1);
  const grazeW = THREE.MathUtils.clamp(poseHint?.grazeWeight ?? 0, 0, 1);
  const collapsedW = THREE.MathUtils.clamp(poseHint?.collapsedWeight ?? 0, 0, 1);
  const moveW =
    THREE.MathUtils.clamp(poseHint ? Math.max(poseHint.walkWeight ?? 0, runW) : 1, 0, 1) *
    (1 - collapsedW);

  const bound = t * (runW > 0.4 ? 8.2 : 5.2) * speedMult;
  const air = Math.max(0, Math.sin(bound)) * moveW;
  const hopH = runW > 0.4 ? 0.38 : 0.24;

  rig.bodyGroup.position.y = 0.36 + air * hopH - grazeW * 0.09 - collapsedW * 0.16;
  rig.bodyGroup.rotation.z =
    Math.cos(bound) * (runW > 0.4 ? 0.32 : 0.2) * moveW - grazeW * 0.24;
  rig.bodyGroup.rotation.x = collapsedW * 1.38;

  rig.frontLegs.forEach((fl, i) => {
    fl.rotation.z =
      Math.sin(bound + 0.5 + i * 0.2) * (runW > 0.4 ? 0.82 : 0.55) * moveW +
      collapsedW * (0.4 + Math.sin(t * 14 + i) * 0.22);
  });
  rig.hindLegs.forEach((hl, i) => {
    hl.rotation.z =
      -Math.sin(bound - 0.4 + i * 0.15) * (runW > 0.4 ? 0.92 : 0.65) * moveW -
      collapsedW * (0.35 + Math.sin(t * 14 + i) * 0.25);
  });
  // Sweep long ears back aerodynamically when sprinting from coyote/eagle!
  const earSweep = runW * 0.42 + collapsedW * 0.55;
  rig.earL.rotation.z = 0.24 + earSweep + Math.sin(bound) * 0.14 * moveW;
  rig.earR.rotation.z = 0.24 + earSweep + Math.sin(bound + 0.3) * 0.14 * moveW;
  rig.headPivot.rotation.y =
    (poseHint?.headYaw ?? Math.sin(t * 1.8) * 0.18) * (1 - collapsedW * 0.9);
  rig.headPivot.rotation.z = -grazeW * 0.36 + grazeW * Math.sin(t * 10.5) * 0.09;
}

// ============================================================================
// 4. KADAL GURUN (Horned Desert Lizard / Gecko) — Konsumen II
// ============================================================================
export interface DesertLizardRig {
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  tailSegs: THREE.Object3D[];
  legs: THREE.Group[];
}

export function createDesertLizardModel(group: THREE.Group): DesertLizardRig {
  const scaleMat = m('dliz_scale', () =>
    new THREE.MeshStandardMaterial({ color: 0xc28b52, roughness: 0.68, metalness: 0.06 }),
  );
  const bandMat = m('dliz_band', () =>
    new THREE.MeshStandardMaterial({ color: 0x6e4124, roughness: 0.72, metalness: 0.05 }),
  );
  const spineMat = m('dliz_spine', () =>
    new THREE.MeshStandardMaterial({ color: 0xe2c391, roughness: 0.58, metalness: 0.04 }),
  );

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.14;
  group.add(bodyGroup);

  // Flattened horned desert lizard torso with dorsal banding & spiny fringes
  const torso = new THREE.Mesh(
    g('dliz_torso', () => new THREE.SphereGeometry(0.2, 10, 8)),
    scaleMat,
  );
  torso.scale.set(1.65, 0.52, 1.15);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const bandGeo = g('dliz_band_geo', () => new THREE.BoxGeometry(0.08, 0.06, 0.34));
  for (let b = -1; b <= 1; b++) {
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(b * 0.16, 0.075, 0);
    bodyGroup.add(band);
  }

  // Sculpted angular horned head
  const headPivot = new THREE.Group();
  headPivot.position.set(0.32, 0.03, 0);
  bodyGroup.add(headPivot);

  const skull = new THREE.Mesh(
    g('dliz_skull', () => new THREE.ConeGeometry(0.115, 0.24, 6)),
    scaleMat,
  );
  skull.rotation.z = -Math.PI / 2;
  skull.scale.set(0.68, 1.0, 1.12);
  skull.position.set(0.08, 0, 0);
  skull.castShadow = true;
  headPivot.add(skull);

  // Iconic horned-lizard crown spikes
  const hornGeo = g('dliz_horn', () => new THREE.ConeGeometry(0.018, 0.085, 5));
  for (let h = -2; h <= 2; h++) {
    const horn = new THREE.Mesh(hornGeo, spineMat);
    horn.position.set(-0.02, 0.055, h * 0.042);
    horn.rotation.z = 0.55;
    horn.rotation.x = h * 0.16;
    headPivot.add(horn);
  }
  for (const s of [-1, 1] as const) {
    const eye = makeEye(0.024, 0xd97706);
    eye.position.set(0.07, 0.045, s * 0.072);
    headPivot.add(eye);
  }

  // 4 sprawling reptilian limbs
  const legs: THREE.Group[] = [];
  const legGeo = g('dliz_leg', () => new THREE.CapsuleGeometry(0.028, 0.16, 3, 5));
  const coords: Array<[number, number]> = [
    [0.18, 0.18],
    [0.18, -0.18],
    [-0.18, 0.18],
    [-0.18, -0.18],
  ];
  coords.forEach(([lx, lz]) => {
    const s = Math.sign(lz);
    const lp = new THREE.Group();
    lp.position.set(lx, -0.02, lz);
    bodyGroup.add(lp);

    const upper = new THREE.Mesh(legGeo, scaleMat);
    upper.position.set(0, -0.03, s * 0.07);
    upper.rotation.x = s * 1.1;
    upper.castShadow = true;
    lp.add(upper);

    const lower = new THREE.Mesh(legGeo, bandMat);
    lower.position.set(0.03, -0.08, s * 0.14);
    lower.scale.set(0.8, 0.72, 0.8);
    lp.add(lower);

    legs.push(lp);
  });

  // Segmented tapering desert lizard tail
  const tailSegs: THREE.Object3D[] = [];
  let prevParent: THREE.Object3D = bodyGroup;
  for (let i = 0; i < 4; i++) {
    const segGrp = new THREE.Group();
    segGrp.position.set(i === 0 ? -0.32 : -0.15, i === 0 ? -0.01 : 0, 0);
    prevParent.add(segGrp);
    const segMesh = new THREE.Mesh(
      g(`dliz_tail_${i}`, () => new THREE.ConeGeometry(0.068 * (1 - i * 0.2), 0.17, 6)),
      i % 2 === 0 ? scaleMat : bandMat,
    );
    segMesh.rotation.z = Math.PI / 2;
    segMesh.position.x = -0.07;
    segMesh.castShadow = true;
    segGrp.add(segMesh);
    tailSegs.push(segGrp);
    prevParent = segGrp;
  }

  return { bodyGroup, headPivot, tailSegs, legs };
}

export function animateDesertLizardRig(rig: DesertLizardRig, t: number, speedMult = 1): void {
  const s = t * 9.2 * speedMult;
  // Classic lateral reptilian S-body scurry
  rig.bodyGroup.rotation.y = Math.sin(s) * 0.14;
  rig.headPivot.rotation.y = -Math.sin(s) * 0.18 + Math.sin(t * 2.1) * 0.12;
  rig.legs.forEach((leg, i) => {
    const phase = i === 0 || i === 3 ? 0 : Math.PI;
    leg.rotation.y = Math.sin(s + phase) * 0.48;
  });
  rig.tailSegs.forEach((seg, idx) => {
    seg.rotation.y = Math.sin(s - (idx + 1) * 0.65) * (0.2 + idx * 0.05);
  });
}

// ============================================================================
// 5. RUBAH FENNEC (Fennec Fox) — Konsumen II
// ============================================================================
export interface FennecFoxRig {
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  legs: THREE.Group[];
}

export function createFennecFoxModel(group: THREE.Group): FennecFoxRig {
  const furMat = m('fennec_fur', () =>
    new THREE.MeshStandardMaterial({ color: 0xe6cfa8, roughness: 0.85, metalness: 0.02 }),
  );
  const creamMat = m('fennec_cream', () =>
    new THREE.MeshStandardMaterial({ color: 0xf8f0df, roughness: 0.88, metalness: 0.01 }),
  );
  const earPinkMat = m('fennec_ear_pink', () =>
    new THREE.MeshStandardMaterial({ color: 0xe3b19c, roughness: 0.62, metalness: 0.02 }),
  );
  const darkTipMat = m('fennec_dark', () =>
    new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.72, metalness: 0.04 }),
  );

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.42;
  group.add(bodyGroup);

  const torso = new THREE.Mesh(
    g('fennec_torso', () => new THREE.CapsuleGeometry(0.16, 0.44, 5, 8)),
    furMat,
  );
  torso.rotation.z = Math.PI / 2;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const ruff = new THREE.Mesh(
    g('fennec_ruff', () => new THREE.SphereGeometry(0.15, 8, 6)),
    creamMat,
  );
  ruff.position.set(0.24, 0.02, 0);
  bodyGroup.add(ruff);

  // Sculpted fox head + ICONIC giant triangular heat-dissipating ears!
  const headPivot = new THREE.Group();
  headPivot.position.set(0.36, 0.14, 0);
  bodyGroup.add(headPivot);

  const skull = new THREE.Mesh(
    g('fennec_skull', () => new THREE.SphereGeometry(0.135, 9, 7)),
    furMat,
  );
  skull.scale.set(1.12, 0.92, 0.94);
  skull.castShadow = true;
  headPivot.add(skull);

  const snout = new THREE.Mesh(
    g('fennec_snout', () => new THREE.ConeGeometry(0.068, 0.21, 7)),
    creamMat,
  );
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(0.18, -0.025, 0);
  headPivot.add(snout);

  const nose = new THREE.Mesh(
    g('fennec_nose', () => new THREE.SphereGeometry(0.024, 6, 5)),
    darkTipMat,
  );
  nose.position.set(0.285, -0.02, 0);
  headPivot.add(nose);

  const bigEarGeo = g('fennec_big_ear', () => new THREE.ConeGeometry(0.115, 0.34, 4));
  for (const s of [-1, 1] as const) {
    const earOuter = new THREE.Mesh(bigEarGeo, furMat);
    earOuter.position.set(-0.02, 0.22, s * 0.115);
    earOuter.rotation.x = s * 0.34;
    earOuter.rotation.z = 0.14;
    earOuter.scale.set(0.46, 1.0, 1.05);
    earOuter.castShadow = true;
    headPivot.add(earOuter);

    const earInner = new THREE.Mesh(bigEarGeo, earPinkMat);
    earInner.position.set(0.008, 0.21, s * 0.115);
    earInner.rotation.x = s * 0.34;
    earInner.rotation.z = 0.14;
    earInner.scale.set(0.24, 0.82, 0.74);
    headPivot.add(earInner);

    const eye = makeEye(0.028, 0x1e140e);
    eye.position.set(0.1, 0.025, s * 0.088);
    headPivot.add(eye);
  }

  // Fluffy dark-tipped fox brush tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.34, 0.02, 0);
  bodyGroup.add(tailPivot);

  const tailBody = new THREE.Mesh(
    g('fennec_tail', () => new THREE.CapsuleGeometry(0.068, 0.38, 4, 7)),
    furMat,
  );
  tailBody.rotation.z = Math.PI / 2 + 0.32;
  tailBody.position.set(-0.22, -0.07, 0);
  tailBody.castShadow = true;
  tailPivot.add(tailBody);

  const tailTip = new THREE.Mesh(
    g('fennec_tail_tip', () => new THREE.ConeGeometry(0.062, 0.16, 7)),
    darkTipMat,
  );
  tailTip.rotation.z = Math.PI / 2 + 0.32;
  tailTip.position.set(-0.46, -0.14, 0);
  tailPivot.add(tailTip);

  // 4 slender desert fox legs
  const legs: THREE.Group[] = [];
  const legGeo = g('fennec_leg', () => new THREE.CapsuleGeometry(0.032, 0.32, 4, 6));
  const pawGeo = g('fennec_paw', () => new THREE.SphereGeometry(0.038, 6, 5));
  const legCoords: Array<[number, number]> = [
    [0.2, 0.1],
    [0.2, -0.1],
    [-0.2, 0.1],
    [-0.2, -0.1],
  ];
  legCoords.forEach(([lx, lz]) => {
    const lp = new THREE.Group();
    lp.position.set(lx, -0.06, lz);
    bodyGroup.add(lp);

    const shaft = new THREE.Mesh(legGeo, furMat);
    shaft.position.y = -0.18;
    shaft.castShadow = true;
    lp.add(shaft);

    const paw = new THREE.Mesh(pawGeo, creamMat);
    paw.position.y = -0.34;
    lp.add(paw);

    legs.push(lp);
  });

  return { bodyGroup, headPivot, tailPivot, legs };
}

export function animateFennecFoxRig(
  rig: FennecFoxRig,
  t: number,
  speedMult = 1,
  poseHint?: DesertPoseHint,
): void {
  const runW = THREE.MathUtils.clamp(poseHint?.runWeight ?? 0, 0, 1);
  const stalkW = THREE.MathUtils.clamp(poseHint?.stalkWeight ?? 0, 0, 1);
  const pounceW = THREE.MathUtils.clamp(poseHint?.pounceWeight ?? 0, 0, 1);
  const feedW = THREE.MathUtils.clamp(poseHint?.feedWeight ?? poseHint?.grazeWeight ?? 0, 0, 1);
  const collapsedW = THREE.MathUtils.clamp(poseHint?.collapsedWeight ?? 0, 0, 1);
  const moveW = THREE.MathUtils.clamp(
    poseHint ? Math.max(poseHint.walkWeight ?? 0, runW, stalkW) : 1,
    0,
    1,
  ) * (1 - collapsedW);

  const s = t * (runW > 0.4 ? 9.2 : stalkW > 0.4 ? 4.4 : 6.4) * speedMult;
  const amp = (runW > 0.4 ? 0.76 : stalkW > 0.4 ? 0.34 : 0.52) * moveW;
  const phases = runW > 0.4 ? [0, 0.45, Math.PI, Math.PI + 0.45] : [0, Math.PI, Math.PI, 0];

  rig.bodyGroup.position.y =
    0.42 +
    Math.abs(Math.sin(s)) * (runW > 0.4 ? 0.095 : 0.045) * moveW -
    stalkW * 0.11 +
    pounceW * 0.24 -
    feedW * 0.08 -
    collapsedW * 0.06;
  rig.bodyGroup.rotation.z =
    Math.sin(s * 2) * (runW > 0.4 ? 0.09 : 0.035) * moveW +
    pounceW * 0.34 -
    feedW * 0.18 +
    collapsedW * Math.sin(t * 14) * 0.16;
  rig.bodyGroup.rotation.x = collapsedW * 0.85;

  rig.legs.forEach((leg, i) => {
    const pouncePose = pounceW * (i < 2 ? -0.78 : 0.64);
    const wriggle = collapsedW * Math.sin(t * 15 + i * 1.5) * 0.42;
    leg.rotation.z = Math.sin(s + phases[i]) * amp + pouncePose + wriggle;
  });

  rig.tailPivot.rotation.y = Math.sin(t * (runW > 0.4 ? 6.5 : 3.8)) * (stalkW > 0.4 ? 0.12 : 0.26);
  rig.tailPivot.rotation.z = Math.sin(s) * 0.08 * moveW + pounceW * 0.28 - stalkW * 0.12;

  const chew = feedW * Math.sin(t * 7.2) * 0.12;
  rig.headPivot.rotation.y = (poseHint?.headYaw ?? Math.sin(t * 2.1) * 0.26) * (1 - runW * 0.65);
  rig.headPivot.rotation.z = -feedW * 0.64 + chew + stalkW * 0.08 - pounceW * 0.18;
}

// ============================================================================
// 6. ULAR DERIK (Diamondback Rattlesnake) — Predator Puncak / Konsumen III
// ============================================================================
export interface RattlesnakeRig {
  headGroup: THREE.Group;
  segments: THREE.Mesh[];
  rattleGroup: THREE.Group;
  tongue: THREE.Mesh;
}

export function createRattlesnakeModel(group: THREE.Group): RattlesnakeRig {
  const tanMat = m('rattler_tan', () =>
    new THREE.MeshStandardMaterial({ color: 0xbfa073, roughness: 0.58, metalness: 0.06 }),
  );
  const diamondMat = m('rattler_diamond', () =>
    new THREE.MeshStandardMaterial({ color: 0x4c3522, roughness: 0.62, metalness: 0.08 }),
  );
  const rattleMat = m('rattler_keratin', () =>
    new THREE.MeshStandardMaterial({ color: 0xd9c79e, roughness: 0.46, metalness: 0.08 }),
  );
  const tongueMat = m('rattler_tongue', () =>
    new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.35, metalness: 0.05 }),
  );

  // Broad triangular pit-viper head
  const headGroup = new THREE.Group();
  headGroup.position.set(0.95, 0.11, 0);
  group.add(headGroup);

  const headMesh = new THREE.Mesh(
    g('rattler_head', () => new THREE.ConeGeometry(0.115, 0.26, 4)),
    tanMat,
  );
  headMesh.rotation.z = -Math.PI / 2;
  headMesh.rotation.x = Math.PI / 4;
  headMesh.scale.set(0.58, 1.0, 1.18);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  for (const s of [-1, 1] as const) {
    const eye = makeEye(0.022, 0xd97706);
    eye.position.set(0.04, 0.042, s * 0.065);
    headGroup.add(eye);
  }

  const tongue = new THREE.Mesh(
    g('rattler_tongue_geo', () => new THREE.BoxGeometry(0.14, 0.008, 0.016)),
    tongueMat,
  );
  tongue.position.set(0.16, -0.005, 0);
  headGroup.add(tongue);

  // 14 diamondback muscular segments along body
  const segments: THREE.Mesh[] = [];
  const segCount = 14;
  for (let i = 0; i < segCount; i++) {
    const u = i / (segCount - 1);
    const rad =
      u < 0.2
        ? THREE.MathUtils.lerp(0.055, 0.082, u / 0.2)
        : THREE.MathUtils.lerp(0.082, 0.032, (u - 0.2) / 0.8);
    const seg = new THREE.Mesh(
      g(`rattler_seg_${i}`, () => new THREE.SphereGeometry(rad, 8, 6)),
      i % 2 === 0 ? diamondMat : tanMat,
    );
    seg.scale.set(1.55, 0.78, 1.05);
    seg.position.set(0.8 - i * 0.135, rad * 0.76, 0);
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);
    segments.push(seg);
  }

  // Iconic upturned segmented keratin tail rattle!
  const rattleGroup = new THREE.Group();
  rattleGroup.position.set(0.8 - segCount * 0.135, 0.05, 0);
  group.add(rattleGroup);

  const beadGeo = g('rattler_bead', () => new THREE.SphereGeometry(0.028, 7, 5));
  for (let r = 0; r < 5; r++) {
    const bead = new THREE.Mesh(beadGeo, rattleMat);
    bead.scale.set(0.95 - r * 0.11, 1.15 - r * 0.12, 0.95 - r * 0.11);
    bead.position.set(-r * 0.024, 0.04 + r * 0.042, 0);
    rattleGroup.add(bead);
  }

  return { headGroup, segments, rattleGroup, tongue };
}

export function animateRattlesnakeRig(
  rig: RattlesnakeRig,
  t: number,
  speedMult = 1,
  poseHint?: DesertPoseHint,
): void {
  const runW = THREE.MathUtils.clamp(poseHint?.runWeight ?? 0, 0, 1);
  const stalkW = THREE.MathUtils.clamp(poseHint?.stalkWeight ?? 0, 0, 1);
  const strikeW = THREE.MathUtils.clamp(poseHint?.pounceWeight ?? 0, 0, 1);
  const feedW = THREE.MathUtils.clamp(poseHint?.feedWeight ?? 0, 0, 1);
  const caughtW = THREE.MathUtils.clamp(poseHint?.collapsedWeight ?? 0, 0, 1);

  const wave = t * (caughtW > 0.4 ? 11.5 : runW > 0.4 ? 7.6 : 5.0) * speedMult;
  const coilAmt = Math.max(stalkW * 0.85, strikeW * 0.65);

  // Coiled S-neck raises head high & lunges violently forward along +X during strike!
  const strikeLungeX = strikeW * 0.46;
  const headRaiseY = coilAmt * 0.28 + strikeW * 0.08 - feedW * 0.03;
  rig.headGroup.position.x = 0.95 - coilAmt * 0.22 + strikeLungeX;
  rig.headGroup.position.z =
    Math.sin(wave) * (caughtW > 0.4 ? 0.24 : 0.11 * (1 - coilAmt * 0.6));
  rig.headGroup.position.y = 0.11 + headRaiseY + Math.sin(wave * 0.6) * 0.025;
  rig.headGroup.rotation.y = Math.cos(wave) * 0.22 * (1 - strikeW * 0.8) + (poseHint?.headYaw ?? 0);
  rig.headGroup.rotation.z = stalkW * 0.26 - strikeW * 0.14 + feedW * Math.sin(t * 4.6) * 0.14;

  rig.segments.forEach((seg, idx) => {
    const s = idx / rig.segments.length;
    const baseX = 0.8 - idx * 0.135;
    if (caughtW > 0.35) {
      // Wriggling in eagle's talons
      seg.position.x = baseX * 0.82;
      seg.position.z = Math.sin(wave - idx * 0.72) * (0.18 + s * 0.26);
      seg.position.y = Math.max(0.05, 0.08 - s * 0.36 + Math.cos(wave - idx * 0.55) * 0.08);
    } else if (coilAmt > 0.15) {
      // Dramatic S-shaped striking coil: tight back loops + raised anterior S-neck
      const coilTheta = s * Math.PI * 2.55;
      const coilR = 0.18 + s * 0.26;
      const coilX = 0.22 + Math.cos(coilTheta) * coilR + (idx < 3 ? strikeLungeX * (1 - idx / 3) : 0);
      const coilZ = Math.sin(coilTheta) * coilR;
      const slitherZ = Math.sin(wave - (idx + 1) * 0.52) * (0.12 + Math.sin(s * Math.PI) * 0.18);
      seg.position.x = THREE.MathUtils.lerp(baseX, coilX, coilAmt);
      seg.position.z = THREE.MathUtils.lerp(slitherZ, coilZ, coilAmt);
      const neckLift = idx < 4 ? (1 - idx / 4) * headRaiseY * 0.85 : 0;
      seg.position.y = 0.065 + neckLift;
    } else {
      const amp = (0.12 + Math.sin(s * Math.PI) * 0.18) * (runW > 0.4 ? 1.25 : feedW > 0.4 ? 0.55 : 1.0);
      seg.position.x = baseX;
      seg.position.z = Math.sin(wave - (idx + 1) * 0.52) * amp;
      seg.position.y = 0.062;
    }
  });

  // Tail rattle follows last segment and buzzes furiously when stalking/striking!
  const lastSeg = rig.segments[rig.segments.length - 1];
  const buzzBurst = coilAmt > 0.2 || strikeW > 0.2 ? 1.6 : Math.sin(t * 1.4) > 0.15 ? 1 : 0.2;
  rig.rattleGroup.position.x = lastSeg.position.x - 0.11;
  rig.rattleGroup.position.y = lastSeg.position.y + coilAmt * 0.12;
  rig.rattleGroup.position.z = lastSeg.position.z + Math.sin(t * 68) * 0.022 * buzzBurst;
  rig.rattleGroup.rotation.x = Math.sin(t * 72) * 0.32 * buzzBurst;

  // Intermittent forked tongue flick (faster when stalking)
  const flickPeriod = coilAmt > 0.2 ? 1.15 : 2.8;
  const flick = (t * 1.1) % flickPeriod;
  rig.tongue.visible = flick < 0.36;
  if (rig.tongue.visible) {
    rig.tongue.scale.x = 0.4 + Math.sin((flick / 0.36) * Math.PI) * 0.85;
  }
}

// ============================================================================
// 7. KOYOTE (Desert Coyote) — Predator Puncak / Konsumen III
// ============================================================================
export interface CoyoteRig {
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  legs: THREE.Group[];
}

export function createCoyoteModel(group: THREE.Group): CoyoteRig {
  const coatMat = m('coyote_coat', () =>
    new THREE.MeshStandardMaterial({ color: 0xa18765, roughness: 0.84, metalness: 0.02 }),
  );
  const saddleMat = m('coyote_saddle', () =>
    new THREE.MeshStandardMaterial({ color: 0x5c4c3b, roughness: 0.86, metalness: 0.02 }),
  );
  const creamMat = m('coyote_cream', () =>
    new THREE.MeshStandardMaterial({ color: 0xdfd4bf, roughness: 0.88, metalness: 0.01 }),
  );
  const darkMat = m('coyote_dark', () =>
    new THREE.MeshStandardMaterial({ color: 0x221d18, roughness: 0.72, metalness: 0.04 }),
  );

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.72;
  group.add(bodyGroup);

  // Lean athletic canid torso + dark brindled back saddle + pale chest
  const torso = new THREE.Mesh(
    g('coyote_torso', () => new THREE.CapsuleGeometry(0.21, 0.78, 5, 8)),
    coatMat,
  );
  torso.rotation.z = Math.PI / 2;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const saddle = new THREE.Mesh(
    g('coyote_saddle_geo', () => new THREE.CapsuleGeometry(0.18, 0.56, 4, 7)),
    saddleMat,
  );
  saddle.rotation.z = Math.PI / 2;
  saddle.position.set(-0.04, 0.06, 0);
  bodyGroup.add(saddle);

  const chest = new THREE.Mesh(
    g('coyote_chest', () => new THREE.SphereGeometry(0.21, 8, 6)),
    creamMat,
  );
  chest.position.set(0.36, -0.02, 0);
  bodyGroup.add(chest);

  // Neck + narrow pointed coyote head + tall alert ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0.48, 0.24, 0);
  bodyGroup.add(headPivot);

  const neck = new THREE.Mesh(
    g('coyote_neck', () => new THREE.CapsuleGeometry(0.125, 0.26, 4, 7)),
    coatMat,
  );
  neck.rotation.z = -0.52;
  neck.position.set(-0.08, -0.08, 0);
  neck.castShadow = true;
  headPivot.add(neck);

  const skull = new THREE.Mesh(
    g('coyote_skull', () => new THREE.SphereGeometry(0.155, 9, 7)),
    coatMat,
  );
  skull.scale.set(1.2, 0.92, 0.88);
  skull.position.set(0.06, 0.04, 0);
  skull.castShadow = true;
  headPivot.add(skull);

  const snout = new THREE.Mesh(
    g('coyote_snout', () => new THREE.ConeGeometry(0.075, 0.3, 7)),
    creamMat,
  );
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(0.27, 0.015, 0);
  headPivot.add(snout);

  const nose = new THREE.Mesh(
    g('coyote_nose', () => new THREE.SphereGeometry(0.028, 6, 5)),
    darkMat,
  );
  nose.position.set(0.42, 0.02, 0);
  headPivot.add(nose);

  const earGeo = g('coyote_ear', () => new THREE.ConeGeometry(0.058, 0.2, 5));
  for (const s of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, coatMat);
    ear.position.set(0.02, 0.21, s * 0.085);
    ear.rotation.x = s * 0.14;
    ear.castShadow = true;
    headPivot.add(ear);

    const eye = makeEye(0.027, 0xd97706);
    eye.position.set(0.16, 0.065, s * 0.085);
    headPivot.add(eye);
  }

  // Bushy black-tipped coyote tail carried characteristically low
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.48, 0.02, 0);
  bodyGroup.add(tailPivot);

  const tailMain = new THREE.Mesh(
    g('coyote_tail', () => new THREE.CapsuleGeometry(0.072, 0.44, 4, 7)),
    coatMat,
  );
  tailMain.rotation.z = Math.PI / 2 + 0.56;
  tailMain.position.set(-0.22, -0.14, 0);
  tailMain.castShadow = true;
  tailPivot.add(tailMain);

  const tailTip = new THREE.Mesh(
    g('coyote_tail_tip', () => new THREE.ConeGeometry(0.068, 0.18, 7)),
    darkMat,
  );
  tailTip.rotation.z = Math.PI / 2 + 0.56;
  tailTip.position.set(-0.44, -0.28, 0);
  tailPivot.add(tailTip);

  // 4 long athletic desert runner legs
  const legs: THREE.Group[] = [];
  const legGeo = g('coyote_leg', () => new THREE.CapsuleGeometry(0.044, 0.54, 4, 6));
  const pawGeo = g('coyote_paw', () => new THREE.SphereGeometry(0.05, 6, 5));
  const coords: Array<[number, number]> = [
    [0.34, 0.14],
    [0.34, -0.14],
    [-0.34, 0.14],
    [-0.34, -0.14],
  ];
  coords.forEach(([lx, lz]) => {
    const lp = new THREE.Group();
    lp.position.set(lx, -0.08, lz);
    bodyGroup.add(lp);

    const shaft = new THREE.Mesh(legGeo, coatMat);
    shaft.position.y = -0.32;
    shaft.castShadow = true;
    lp.add(shaft);

    const paw = new THREE.Mesh(pawGeo, creamMat);
    paw.position.y = -0.6;
    lp.add(paw);

    legs.push(lp);
  });

  return { bodyGroup, headPivot, tailPivot, legs };
}

export function animateCoyoteRig(
  rig: CoyoteRig,
  t: number,
  speedMult = 1,
  poseHint?: DesertPoseHint,
): void {
  const runW = THREE.MathUtils.clamp(poseHint?.runWeight ?? 0, 0, 1);
  const stalkW = THREE.MathUtils.clamp(poseHint?.stalkWeight ?? 0, 0, 1);
  const pounceW = THREE.MathUtils.clamp(poseHint?.pounceWeight ?? 0, 0, 1);
  const feedW = THREE.MathUtils.clamp(poseHint?.feedWeight ?? poseHint?.grazeWeight ?? 0, 0, 1);
  const moveW = THREE.MathUtils.clamp(
    poseHint ? Math.max(poseHint.walkWeight ?? 0, runW, stalkW) : 1,
    0,
    1,
  );

  const s = t * (runW > 0.4 ? 9.4 : stalkW > 0.4 ? 4.2 : 5.6) * speedMult;
  const amp = (runW > 0.4 ? 0.82 : stalkW > 0.4 ? 0.34 : 0.56) * moveW;
  // Rotary desert canid gallop vs stealth trot
  const phases = runW > 0.4 ? [0, 0.48, Math.PI, Math.PI + 0.48] : [0, Math.PI, Math.PI * 1.12, 0.12];

  rig.bodyGroup.position.y =
    0.72 +
    Math.abs(Math.sin(s)) * (runW > 0.4 ? 0.11 : 0.065) * moveW -
    stalkW * 0.16 +
    pounceW * 0.26 -
    feedW * 0.12;
  rig.bodyGroup.rotation.z =
    Math.sin(s * 2) * (runW > 0.4 ? 0.1 : 0.04) * moveW +
    pounceW * 0.32 -
    feedW * 0.22;

  rig.legs.forEach((leg, i) => {
    const pouncePose = pounceW * (i < 2 ? -0.82 : 0.64);
    const feedBrace = feedW * (i < 2 ? -0.18 : 0.14);
    leg.rotation.z = Math.sin(s + phases[i]) * amp + pouncePose + feedBrace;
  });

  rig.tailPivot.rotation.y = Math.sin(t * (runW > 0.4 ? 5.8 : 2.8)) * (stalkW > 0.4 ? 0.1 : 0.22);
  rig.tailPivot.rotation.z = Math.sin(s) * 0.08 * moveW + pounceW * 0.28 - stalkW * 0.14;

  const chew = feedW * Math.sin(t * 6.4) * 0.13;
  rig.headPivot.rotation.y =
    (poseHint?.headYaw ?? Math.sin(t * 1.6) * 0.22) * (1 - runW * 0.7 - stalkW * 0.65);
  rig.headPivot.rotation.z = -feedW * 0.78 + chew - stalkW * 0.12 - pounceW * 0.16;
}
