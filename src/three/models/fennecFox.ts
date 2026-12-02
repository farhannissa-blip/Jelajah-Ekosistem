import * as THREE from 'three';

/**
 * Advanced Articulated 3D Fennec Fox (Vulpes zerda) Rig & Biomechanical Animation System.
 * Coordinate convention: +X forward, +Y up, +Z right / -Z left, grounded flush at Y = 0.
 *
 * Hierarchy:
 *  group (world root, grounded at Y = 0)
 *   └── pelvisGroup (center of mass, height, weight shift, pitch/roll, sit/lie/sleep drop)
 *        ├── rearBodyGroup (haunches + lumbar counter-pitch)
 *        │    ├── tailSeg0 -> tailSeg1 -> tailSeg2 -> tailSeg3 (4-segment spring brush tail)
 *        │    ├── legRL (hip -> knee -> hock/paw)
 *        │    └── legRR (hip -> knee -> hock/paw)
 *        └── spineMidGroup (lumbar flex/extension & lateral turn curve)
 *             └── chestGroup (ribcage with breathing expansion, ruff, shoulders)
 *                  ├── legFL (shoulder -> elbow -> wrist/paw)
 *                  ├── legFR (shoulder -> elbow -> wrist/paw)
 *                  └── neckPivot
 *                       └── headPivot (stabilized head, curious tilts, gaze tracking)
 *                            ├── jawPivot (subtle chewing / breathing)
 *                            ├── leftEye + leftEyelid, rightEye + rightEyelid
 *                            ├── leftEarPivot (independent giant fennec radar ear)
 *                            └── rightEarPivot (independent giant fennec radar ear)
 */

export type FennecLocomotionState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'turn'
  | 'sit'
  | 'lie'
  | 'sleep'
  | 'interact'
  | 'stalk'
  | 'pounce'
  | 'feed'
  | 'forage';

export interface FennecBehaviorHint {
  /** Frame delta in seconds (clamped internally for stability). */
  dt?: number;
  /** High-level animation state from the Fennec state machine. */
  state?: FennecLocomotionState;
  /** Actual forward ground speed in meters/second (prevents foot sliding). */
  actualSpeed?: number;
  /** Normalized walk/trot intensity 0..1 (slow stroll ~0.35, walk ~0.65, brisk trot ~1.0). */
  walkIntensity?: number;
  /** Normalized run/gallop intensity 0..1. */
  runIntensity?: number;
  /** Current body angular yaw velocity in rad/s (+left, -right). */
  turnRate?: number;
  /** Desired heading angle error in rad (+left, -right) used for turn anticipation (head looks first). */
  turnAnticipation?: number;
  /** Forward acceleration in m/s² (+accelerating, -braking/stopping). */
  accel?: number;
  /** Local target look yaw in radians relative to fox heading (+left, -right). */
  lookYaw?: number;
  /** Local target look pitch in radians (+up, -down). */
  lookPitch?: number;
  /** 0..1 strength of directed attention (e.g. user click, prey, or point of interest). */
  attentionWeight?: number;
  /** 0..1 curiosity/alertness boost (raises ears and head subtly). */
  alertness?: number;
  /** 0..1 interaction reaction pulse (brief playful/attentive posture shift when clicked). */
  interactPulse?: number;
}

export interface FennecPoseInput {
  walkWeight?: number;
  runWeight?: number;
  stalkWeight?: number;
  idleWeight?: number;
  grazeWeight?: number;
  restWeight?: number;
  pounceWeight?: number;
  feedWeight?: number;
  collapsedWeight?: number;
  headYaw?: number;
  fennecHint?: FennecBehaviorHint;
}

export interface FennecLegRig {
  /** Shoulder (front) or Hip (hind) joint pivot. */
  upper: THREE.Group;
  /** Elbow (front) or Knee/Stifle (hind) joint pivot. */
  lower: THREE.Group;
  /** Wrist/Carpus (front) or Hock/Ankle (hind) joint pivot. */
  paw: THREE.Group;
  /** Side sign: -1 left, +1 right. */
  side: -1 | 1;
  /** True for front legs, false for hind legs. */
  isFront: boolean;
}

interface FennecAnimRuntime {
  initialized: boolean;
  lastT: number;
  seed: number;
  gaitPhase: number;
  breathPhase: number;
  // Smoothed state weights
  wIdle: number;
  wWalk: number;
  wRun: number;
  wTurn: number;
  wSit: number;
  wLie: number;
  wSleep: number;
  wStalk: number;
  wPounce: number;
  wFeed: number;
  wForage: number;
  wInteract: number;
  wCollapsed: number;
  // Smoothed kinematic signals
  smoothSpeed: number;
  smoothTurnRate: number;
  smoothTurnAnticipation: number;
  smoothAccel: number;
  // Varied organic idle scheduler
  idleLookTimer: number;
  idleHeadYawTarget: number;
  idleHeadPitchTarget: number;
  idleHeadRollTarget: number;
  idleAlertLiftTarget: number;
  idleHeadYaw: number;
  idleHeadPitch: number;
  idleHeadRoll: number;
  idleAlertLift: number;
  // Subtle standing weight transfer
  weightShiftTimer: number;
  weightShiftTarget: number;
  weightShift: number;
  // Independent left & right ear radar controllers
  leftEarTimer: number;
  rightEarTimer: number;
  leftEarYawTarget: number;
  leftEarPitchTarget: number;
  rightEarYawTarget: number;
  rightEarPitchTarget: number;
  leftEarYaw: number;
  leftEarPitch: number;
  leftEarRoll: number;
  rightEarYaw: number;
  rightEarPitch: number;
  rightEarRoll: number;
  // Natural eyelid blinking
  blinkTimer: number;
  blinkPhase: number; // -1 inactive, 0..1 active blink
  doubleBlink: boolean;
  eyelidClosure: number;
  // 4-segment spring-damped tail chain
  tailYaw: [number, number, number, number];
  tailYawVel: [number, number, number, number];
  tailPitch: [number, number, number, number];
  tailPitchVel: [number, number, number, number];
  // Foot settle blend (0 = stride active, 1 = settled neutral stance)
  footSettle: number;
  // Smoothed attention gaze
  lookYawCur: number;
  lookPitchCur: number;
  attentionCur: number;
}

export interface FennecFoxRig {
  /** Legacy alias pointing to pelvisGroup for external compatibility. */
  bodyGroup: THREE.Group;
  pelvisGroup: THREE.Group;
  rearBodyGroup: THREE.Group;
  spineMidGroup: THREE.Group;
  chestGroup: THREE.Group;
  ribcageMesh: THREE.Mesh;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  leftEarPivot: THREE.Group;
  rightEarPivot: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  /** Legacy alias pointing to tailSegs[0]. */
  tailPivot: THREE.Group;
  tailSegs: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  /** Legacy alias array of upper leg pivots [FL, FR, RL, RR]. */
  legs: THREE.Group[];
  /** Full multi-joint leg rigs: [FL, FR, RL, RR]. */
  legRigs: [FennecLegRig, FennecLegRig, FennecLegRig, FennecLegRig];
  /** Per-instance procedural animation state (zero allocations per frame). */
  runtime: FennecAnimRuntime;
}

// Shared geometry and material caches (userData.shared = true so EcosystemEngine preserves them)
const fennecGeoCache = new Map<string, THREE.BufferGeometry>();
const fennecMatCache = new Map<string, THREE.Material>();
let fennecInstanceCounter = 0;

function g<T extends THREE.BufferGeometry>(key: string, fn: () => T): T {
  const cached = fennecGeoCache.get(key);
  if (cached) return cached as T;
  const built = fn();
  built.userData.shared = true;
  fennecGeoCache.set(key, built);
  return built;
}

function m<T extends THREE.Material>(key: string, fn: () => T): T {
  const cached = fennecMatCache.get(key);
  if (cached) return cached as T;
  const built = fn();
  built.userData.shared = true;
  fennecMatCache.set(key, built);
  return built;
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createInitialRuntime(seed: number): FennecAnimRuntime {
  return {
    initialized: false,
    lastT: 0,
    seed,
    gaitPhase: seed * 1.7,
    breathPhase: seed * 2.3,
    wIdle: 1,
    wWalk: 0,
    wRun: 0,
    wTurn: 0,
    wSit: 0,
    wLie: 0,
    wSleep: 0,
    wStalk: 0,
    wPounce: 0,
    wFeed: 0,
    wForage: 0,
    wInteract: 0,
    wCollapsed: 0,
    smoothSpeed: 0,
    smoothTurnRate: 0,
    smoothTurnAnticipation: 0,
    smoothAccel: 0,
    idleLookTimer: 1.2 + pseudoRand(seed + 1) * 2.4,
    idleHeadYawTarget: 0,
    idleHeadPitchTarget: 0,
    idleHeadRollTarget: 0,
    idleAlertLiftTarget: 0,
    idleHeadYaw: 0,
    idleHeadPitch: 0,
    idleHeadRoll: 0,
    idleAlertLift: 0,
    weightShiftTimer: 2.5 + pseudoRand(seed + 2) * 3.0,
    weightShiftTarget: 0,
    weightShift: 0,
    leftEarTimer: 0.9 + pseudoRand(seed + 3) * 2.0,
    rightEarTimer: 1.4 + pseudoRand(seed + 4) * 2.2,
    leftEarYawTarget: 0,
    leftEarPitchTarget: 0,
    rightEarYawTarget: 0,
    rightEarPitchTarget: 0,
    leftEarYaw: 0,
    leftEarPitch: 0,
    leftEarRoll: 0,
    rightEarYaw: 0,
    rightEarPitch: 0,
    rightEarRoll: 0,
    blinkTimer: 1.8 + pseudoRand(seed + 5) * 3.2,
    blinkPhase: -1,
    doubleBlink: false,
    eyelidClosure: 0,
    tailYaw: [0, 0, 0, 0],
    tailYawVel: [0, 0, 0, 0],
    tailPitch: [-0.22, -0.06, 0.04, 0.08],
    tailPitchVel: [0, 0, 0, 0],
    footSettle: 1,
    lookYawCur: 0,
    lookPitchCur: 0,
    attentionCur: 0,
  };
}

/**
 * Builds an articulated, multi-part procedural 3D Fennec Fox model grounded at Y = 0.
 */
export function createFennecFoxModel(group: THREE.Group): FennecFoxRig {
  const furMat = m('fennec_v2_fur', () =>
    new THREE.MeshStandardMaterial({ color: 0xe8d0a7, roughness: 0.86, metalness: 0.01 }),
  );
  const dorsalMat = m('fennec_v2_dorsal', () =>
    new THREE.MeshStandardMaterial({ color: 0xdcb988, roughness: 0.88, metalness: 0.01 }),
  );
  const creamMat = m('fennec_v2_cream', () =>
    new THREE.MeshStandardMaterial({ color: 0xf9f1e2, roughness: 0.9, metalness: 0.01 }),
  );
  const earPinkMat = m('fennec_v2_ear_pink', () =>
    new THREE.MeshStandardMaterial({ color: 0xe6b29e, roughness: 0.62, metalness: 0.02 }),
  );
  const darkTipMat = m('fennec_v2_dark', () =>
    new THREE.MeshStandardMaterial({ color: 0x261c15, roughness: 0.66, metalness: 0.04 }),
  );
  const noseMat = m('fennec_v2_nose', () =>
    new THREE.MeshStandardMaterial({ color: 0x1a130e, roughness: 0.28, metalness: 0.08 }),
  );
  const eyeMat = m('fennec_v2_eye', () =>
    new THREE.MeshStandardMaterial({ color: 0x160f0a, roughness: 0.08, metalness: 0.28 }),
  );
  const glintMat = m('fennec_v2_eye_glint', () =>
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      roughness: 0.05,
    }),
  );

  // ==========================================================================
  // ROOT PELVIS / CENTER OF MASS (base standing height = 0.405m)
  // ==========================================================================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.405, 0);
  group.add(pelvisGroup);

  // ==========================================================================
  // REAR BODY / HAUNCHES (attached to pelvisGroup)
  // ==========================================================================
  const rearBodyGroup = new THREE.Group();
  rearBodyGroup.position.set(-0.14, 0, 0);
  pelvisGroup.add(rearBodyGroup);

  const haunchMesh = new THREE.Mesh(
    g('fennec_v2_haunch', () => new THREE.SphereGeometry(0.142, 10, 8)),
    furMat,
  );
  haunchMesh.scale.set(1.25, 0.94, 0.9);
  haunchMesh.position.set(-0.04, 0.005, 0);
  haunchMesh.castShadow = true;
  haunchMesh.receiveShadow = true;
  rearBodyGroup.add(haunchMesh);

  // ==========================================================================
  // MID SPINE / LUMBAR WAIST (flexes during gallop, curves during turns)
  // ==========================================================================
  const spineMidGroup = new THREE.Group();
  spineMidGroup.position.set(-0.02, 0, 0);
  pelvisGroup.add(spineMidGroup);

  const lumbarMesh = new THREE.Mesh(
    g('fennec_v2_lumbar', () => new THREE.CapsuleGeometry(0.122, 0.24, 5, 9)),
    dorsalMat,
  );
  lumbarMesh.rotation.z = Math.PI / 2;
  lumbarMesh.position.set(0.03, 0.008, 0);
  lumbarMesh.scale.set(0.95, 1.0, 0.9);
  lumbarMesh.castShadow = true;
  lumbarMesh.receiveShadow = true;
  spineMidGroup.add(lumbarMesh);

  const bellyMesh = new THREE.Mesh(
    g('fennec_v2_belly', () => new THREE.CapsuleGeometry(0.095, 0.22, 4, 8)),
    creamMat,
  );
  bellyMesh.rotation.z = Math.PI / 2;
  bellyMesh.position.set(0.04, -0.048, 0);
  bellyMesh.scale.set(0.84, 1.0, 0.82);
  spineMidGroup.add(bellyMesh);

  // ==========================================================================
  // CHEST / RIBCAGE & SHOULDERS (breathing + front limb anchor)
  // ==========================================================================
  const chestGroup = new THREE.Group();
  chestGroup.position.set(0.16, 0.012, 0);
  spineMidGroup.add(chestGroup);

  const ribcageMesh = new THREE.Mesh(
    g('fennec_v2_ribcage', () => new THREE.SphereGeometry(0.148, 10, 8)),
    furMat,
  );
  ribcageMesh.scale.set(1.18, 0.98, 0.92);
  ribcageMesh.position.set(0.02, 0.004, 0);
  ribcageMesh.castShadow = true;
  ribcageMesh.receiveShadow = true;
  chestGroup.add(ribcageMesh);

  const chestRuff = new THREE.Mesh(
    g('fennec_v2_ruff', () => new THREE.SphereGeometry(0.125, 9, 7)),
    creamMat,
  );
  chestRuff.scale.set(1.02, 0.94, 0.88);
  chestRuff.position.set(0.115, -0.015, 0);
  chestRuff.castShadow = true;
  chestGroup.add(chestRuff);

  // ==========================================================================
  // NECK & HEAD HIERARCHY
  // ==========================================================================
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0.14, 0.055, 0);
  chestGroup.add(neckPivot);

  const neckMesh = new THREE.Mesh(
    g('fennec_v2_neck', () => new THREE.CapsuleGeometry(0.078, 0.12, 4, 8)),
    furMat,
  );
  neckMesh.rotation.z = -0.68;
  neckMesh.position.set(0.052, 0.055, 0);
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);

  const throatMesh = new THREE.Mesh(
    g('fennec_v2_throat', () => new THREE.SphereGeometry(0.072, 8, 6)),
    creamMat,
  );
  throatMesh.scale.set(1.1, 0.9, 0.85);
  throatMesh.position.set(0.068, 0.02, 0);
  neckPivot.add(throatMesh);

  const headPivot = new THREE.Group();
  headPivot.position.set(0.1, 0.112, 0);
  neckPivot.add(headPivot);

  // Sculpted fox cranium
  const skull = new THREE.Mesh(
    g('fennec_v2_skull', () => new THREE.SphereGeometry(0.122, 10, 8)),
    furMat,
  );
  skull.scale.set(1.14, 0.92, 0.98);
  skull.position.set(0.02, 0.012, 0);
  skull.castShadow = true;
  headPivot.add(skull);

  // Soft cream cheek tufts (widens the iconic triangular fennec face)
  const cheekGeo = g('fennec_v2_cheek', () => new THREE.SphereGeometry(0.068, 7, 6));
  for (const s of [-1, 1] as const) {
    const cheek = new THREE.Mesh(cheekGeo, creamMat);
    cheek.scale.set(1.05, 0.78, 0.82);
    cheek.position.set(0.04, -0.022, s * 0.078);
    headPivot.add(cheek);
  }

  // Slender tapering upper muzzle
  const snoutUpper = new THREE.Mesh(
    g('fennec_v2_snout_upper', () => new THREE.ConeGeometry(0.058, 0.185, 8)),
    creamMat,
  );
  snoutUpper.rotation.z = -Math.PI / 2;
  snoutUpper.scale.set(0.84, 1.0, 0.92);
  snoutUpper.position.set(0.165, -0.008, 0);
  snoutUpper.castShadow = true;
  headPivot.add(snoutUpper);

  // Subtle sandy bridge along top of snout
  const snoutBridge = new THREE.Mesh(
    g('fennec_v2_snout_bridge', () => new THREE.ConeGeometry(0.036, 0.155, 6)),
    dorsalMat,
  );
  snoutBridge.rotation.z = -Math.PI / 2 + 0.06;
  snoutBridge.scale.set(0.65, 1.0, 0.85);
  snoutBridge.position.set(0.15, 0.016, 0);
  headPivot.add(snoutBridge);

  // Articulated lower jaw (subtle chewing / foraging / breathing motion)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0.085, -0.034, 0);
  headPivot.add(jawPivot);

  const lowerJaw = new THREE.Mesh(
    g('fennec_v2_jaw', () => new THREE.ConeGeometry(0.038, 0.135, 7)),
    creamMat,
  );
  lowerJaw.rotation.z = -Math.PI / 2;
  lowerJaw.scale.set(0.62, 1.0, 0.82);
  lowerJaw.position.set(0.064, -0.004, 0);
  jawPivot.add(lowerJaw);

  // Dark wet button nose
  const nose = new THREE.Mesh(
    g('fennec_v2_nose', () => new THREE.SphereGeometry(0.023, 7, 6)),
    noseMat,
  );
  nose.scale.set(1.05, 0.88, 1.0);
  nose.position.set(0.258, -0.004, 0);
  headPivot.add(nose);

  // Expressive glossy eyes + catchlight + animated upper eyelids (for blink & sleep)
  const eyeGeo = g('fennec_v2_eye_geo', () => new THREE.SphereGeometry(0.027, 9, 7));
  const glintGeo = g('fennec_v2_glint_geo', () => new THREE.SphereGeometry(0.007, 5, 4));
  const eyelidGeo = g('fennec_v2_eyelid_geo', () =>
    new THREE.SphereGeometry(0.0305, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
  );

  let leftEyelid!: THREE.Mesh;
  let rightEyelid!: THREE.Mesh;

  for (const s of [-1, 1] as const) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(0.095, 0.022, s * 0.078);
    headPivot.add(eyeSocket);

    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eyeSocket.add(eye);

    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(0.02, 0.01, s * 0.012);
    eyeSocket.add(glint);

    const eyelid = new THREE.Mesh(eyelidGeo, furMat);
    // Open posture tilts cap back over brow; closing rotates down over eye
    eyelid.rotation.z = 0.85;
    eyelid.rotation.x = s * 0.25;
    eyeSocket.add(eyelid);
    if (s === -1) leftEyelid = eyelid;
    else rightEyelid = eyelid;
  }

  // ==========================================================================
  // ICONIC GIANT FENNEC EARS — Independent Left & Right Pivots at Skull Base
  // ==========================================================================
  const earOuterGeo = g('fennec_v2_ear_outer', () => {
    const geo = new THREE.ConeGeometry(0.118, 0.365, 5);
    // Translate so pivot sits right at the ear base (y = 0)
    geo.translate(0, 0.175, 0);
    return geo;
  });
  const earInnerGeo = g('fennec_v2_ear_inner', () => {
    const geo = new THREE.ConeGeometry(0.088, 0.305, 5);
    geo.translate(0, 0.152, 0);
    return geo;
  });
  const earTuftGeo = g('fennec_v2_ear_tuft', () => new THREE.SphereGeometry(0.044, 6, 5));

  const buildEar = (side: -1 | 1): THREE.Group => {
    const earPivot = new THREE.Group();
    earPivot.position.set(-0.015, 0.088, side * 0.072);
    headPivot.add(earPivot);

    const outer = new THREE.Mesh(earOuterGeo, furMat);
    outer.scale.set(0.42, 1.0, 1.06);
    outer.castShadow = true;
    earPivot.add(outer);

    const inner = new THREE.Mesh(earInnerGeo, earPinkMat);
    inner.position.set(0.022, 0.014, 0);
    inner.scale.set(0.24, 0.92, 0.78);
    earPivot.add(inner);

    // Cream furry inner-base hair tufts (signature Fennec ear detail)
    const tuft = new THREE.Mesh(earTuftGeo, creamMat);
    tuft.position.set(0.025, 0.048, -side * 0.012);
    tuft.scale.set(0.55, 1.2, 0.75);
    earPivot.add(tuft);

    return earPivot;
  };

  const leftEarPivot = buildEar(-1);
  const rightEarPivot = buildEar(1);

  // ==========================================================================
  // 4-SEGMENT FLEXIBLE FLUFFY BRUSH TAIL (Chained for secondary spring motion)
  // ==========================================================================
  const tailSeg0 = new THREE.Group();
  tailSeg0.position.set(-0.175, 0.02, 0);
  rearBodyGroup.add(tailSeg0);

  const tGeo0 = g('fennec_v2_tail_0', () => new THREE.CapsuleGeometry(0.056, 0.105, 4, 7));
  const tMesh0 = new THREE.Mesh(tGeo0, furMat);
  tMesh0.rotation.z = Math.PI / 2;
  tMesh0.position.set(-0.07, 0, 0);
  tMesh0.castShadow = true;
  tailSeg0.add(tMesh0);

  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(-0.135, 0, 0);
  tailSeg0.add(tailSeg1);

  const tGeo1 = g('fennec_v2_tail_1', () => new THREE.CapsuleGeometry(0.068, 0.12, 4, 7));
  const tMesh1 = new THREE.Mesh(tGeo1, furMat);
  tMesh1.rotation.z = Math.PI / 2;
  tMesh1.position.set(-0.075, 0, 0);
  tMesh1.castShadow = true;
  tailSeg1.add(tMesh1);

  // Authentic dark dorsal supracaudal tail-gland spot
  const glandSpot = new THREE.Mesh(
    g('fennec_v2_tail_gland', () => new THREE.SphereGeometry(0.036, 6, 5)),
    darkTipMat,
  );
  glandSpot.scale.set(1.45, 0.55, 0.78);
  glandSpot.position.set(-0.03, 0.048, 0);
  tailSeg1.add(glandSpot);

  const tailSeg2 = new THREE.Group();
  tailSeg2.position.set(-0.148, 0, 0);
  tailSeg1.add(tailSeg2);

  const tGeo2 = g('fennec_v2_tail_2', () => new THREE.CapsuleGeometry(0.064, 0.12, 4, 7));
  const tMesh2 = new THREE.Mesh(tGeo2, creamMat);
  tMesh2.rotation.z = Math.PI / 2;
  tMesh2.position.set(-0.074, 0, 0);
  tMesh2.castShadow = true;
  tailSeg2.add(tMesh2);

  const tailSeg3 = new THREE.Group();
  tailSeg3.position.set(-0.145, 0, 0);
  tailSeg2.add(tailSeg3);

  const tGeo3 = g('fennec_v2_tail_3', () => new THREE.ConeGeometry(0.062, 0.165, 7));
  const tMesh3 = new THREE.Mesh(tGeo3, darkTipMat);
  tMesh3.rotation.z = Math.PI / 2;
  tMesh3.position.set(-0.076, 0, 0);
  tMesh3.castShadow = true;
  tailSeg3.add(tMesh3);

  const tailSegs: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    tailSeg0,
    tailSeg1,
    tailSeg2,
    tailSeg3,
  ];

  // ==========================================================================
  // 4 MULTI-JOINT ARTICULATED LEGS (Shoulder/Hip -> Elbow/Knee -> Wrist/Hock -> Paw)
  // Carefully dimensioned so standing neutral paw sole sits flush at Y = 0!
  // ==========================================================================
  const frontUpperGeo = g('fennec_v2_fl_upper', () => new THREE.CapsuleGeometry(0.036, 0.115, 4, 7));
  const frontLowerGeo = g('fennec_v2_fl_lower', () => new THREE.CapsuleGeometry(0.026, 0.125, 4, 7));
  const hindUpperGeo = g('fennec_v2_hl_upper', () => new THREE.CapsuleGeometry(0.046, 0.105, 4, 7));
  const hindLowerGeo = g('fennec_v2_hl_lower', () => new THREE.CapsuleGeometry(0.028, 0.105, 4, 7));
  const hindMetaGeo = g('fennec_v2_hl_meta', () => new THREE.CapsuleGeometry(0.022, 0.058, 4, 6));
  const pawGeo = g('fennec_v2_paw', () => new THREE.SphereGeometry(0.032, 7, 6));

  const buildFrontLeg = (side: -1 | 1): FennecLegRig => {
    // Chest is at root Y = 0.417; shoulder socket at local y = -0.055 => root Y = 0.362
    const upper = new THREE.Group();
    upper.position.set(0.055, -0.055, side * 0.104);
    chestGroup.add(upper);

    const humerus = new THREE.Mesh(frontUpperGeo, furMat);
    humerus.position.y = -0.082;
    humerus.castShadow = true;
    upper.add(humerus);

    const lower = new THREE.Group();
    lower.position.set(0, -0.162, 0);
    upper.add(lower);

    const forearm = new THREE.Mesh(frontLowerGeo, creamMat);
    forearm.position.y = -0.082;
    forearm.castShadow = true;
    lower.add(forearm);

    const paw = new THREE.Group();
    paw.position.set(0, -0.168, 0);
    lower.add(paw);

    const pawMesh = new THREE.Mesh(pawGeo, creamMat);
    pawMesh.scale.set(1.26, 0.72, 0.94);
    pawMesh.position.set(0.014, -0.01, 0);
    paw.add(pawMesh);

    return { upper, lower, paw, side, isFront: true };
  };

  const buildHindLeg = (side: -1 | 1): FennecLegRig => {
    // Rear body is at root Y = 0.405; hip socket at local y = -0.032 => root Y = 0.373
    const upper = new THREE.Group();
    upper.position.set(-0.045, -0.032, side * 0.106);
    rearBodyGroup.add(upper);

    const thigh = new THREE.Mesh(hindUpperGeo, furMat);
    thigh.position.y = -0.076;
    thigh.scale.set(1.14, 1.0, 0.88);
    thigh.castShadow = true;
    upper.add(thigh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.15, 0);
    upper.add(lower);

    const tibia = new THREE.Mesh(hindLowerGeo, furMat);
    tibia.position.y = -0.068;
    tibia.castShadow = true;
    lower.add(tibia);

    const paw = new THREE.Group();
    paw.position.set(0, -0.132, 0);
    lower.add(paw);

    const metatarsal = new THREE.Mesh(hindMetaGeo, creamMat);
    metatarsal.position.y = -0.036;
    metatarsal.castShadow = true;
    paw.add(metatarsal);

    const pawMesh = new THREE.Mesh(pawGeo, creamMat);
    pawMesh.scale.set(1.3, 0.72, 0.94);
    pawMesh.position.set(0.015, -0.074, 0);
    paw.add(pawMesh);

    return { upper, lower, paw, side, isFront: false };
  };

  const legFL = buildFrontLeg(-1);
  const legFR = buildFrontLeg(1);
  const legRL = buildHindLeg(-1);
  const legRR = buildHindLeg(1);

  const legRigs: [FennecLegRig, FennecLegRig, FennecLegRig, FennecLegRig] = [
    legFL,
    legFR,
    legRL,
    legRR,
  ];
  const legs = [legFL.upper, legFR.upper, legRL.upper, legRR.upper];

  const seed = ++fennecInstanceCounter * 3.173 + 0.41;

  return {
    bodyGroup: pelvisGroup,
    pelvisGroup,
    rearBodyGroup,
    spineMidGroup,
    chestGroup,
    ribcageMesh,
    neckPivot,
    headPivot,
    jawPivot,
    leftEarPivot,
    rightEarPivot,
    leftEyelid,
    rightEyelid,
    tailPivot: tailSeg0,
    tailSegs,
    legs,
    legRigs,
    runtime: createInitialRuntime(seed),
  };
}

/**
 * Evaluates a single quadruped leg cycle using a 5-phase biomechanical curve:
 *   1. Foot lift (0.00..0.11)
 *   2. Forward swing (0.11..0.28)
 *   3. Foot placement (0.28..0.38)
 *   4. Weight support (0.38..0.78) — linear sweep matching ground motion (no foot sliding!)
 *   5. Push off (0.78..1.00)
 *
 * Writes results directly into a scratch tuple [upperZ, lowerZ, pawZ, liftAmount] to avoid allocations.
 */
const _legEval: [number, number, number, number] = [0, 0, 0, 0];

function evaluateQuadrupedLeg(
  phaseRad: number,
  isFront: boolean,
  walkAmp: number,
  runWeight: number,
  stalkWeight: number,
  out: [number, number, number, number],
): void {
  const TWO_PI = Math.PI * 2;
  let u = (phaseRad % TWO_PI) / TWO_PI;
  if (u < 0) u += 1;

  // Walk has longer ground contact (duty = 0.62); gallop has shorter contact & longer airborne swing (duty = 0.42)
  const swingEnd = THREE.MathUtils.lerp(0.38, 0.58, runWeight);

  let swingPos = 0; // -1 (back) .. +1 (forward)
  let lift = 0; // 0 (grounded) .. 1 (peak lift)
  let pushOff = 0;
  let supportFlex = 0;

  if (u < swingEnd) {
    // SWING PHASE: 1. Foot lift -> 2. Forward swing -> 3. Foot placement
    const s = u / swingEnd; // 0..1
    // Smooth cosine sweep from back (-1) to forward (+1)
    swingPos = -Math.cos(s * Math.PI);
    // Asymmetric lift: rapid lift early, smooth controlled descent for placement
    const liftShape = Math.sin(Math.pow(s, 0.78) * Math.PI);
    lift = liftShape;
  } else {
    // STANCE PHASE: 4. Weight support -> 5. Push off
    const st = (u - swingEnd) / (1 - swingEnd); // 0..1
    // Constant-velocity backward sweep relative to torso while planted on sand
    swingPos = 1 - st * 2;
    lift = 0;
    // Slight mid-stance compliance under body weight
    supportFlex = Math.sin(st * Math.PI) * 0.14;
    // Push-off extension during final 30% of stance
    if (st > 0.68) {
      pushOff = Math.sin(((st - 0.68) / 0.32) * Math.PI);
    }
  }

  const strideScale = THREE.MathUtils.lerp(0.56, 0.96, runWeight) * walkAmp;
  const crouchBias = stalkWeight * 0.24;

  if (isFront) {
    // Neutral standing: shoulder slightly back (-0.12), elbow slightly forward (+0.14), paw neutral
    const upperNeutral = -0.1 - crouchBias * 0.9;
    const lowerNeutral = 0.12 + crouchBias * 1.45;
    const pawNeutral = -0.02 - crouchBias * 0.45;

    // Shoulder swings smoothly; elbow tucks backward (-Z) during foot lift and extends forward on placement!
    const upperZ = upperNeutral + swingPos * strideScale + lift * 0.16 * walkAmp;
    const lowerZ =
      lowerNeutral -
      lift * (0.78 + runWeight * 0.42) * walkAmp +
      supportFlex * walkAmp -
      pushOff * 0.22 * walkAmp;
    const pawZ =
      pawNeutral -
      lift * (0.42 + runWeight * 0.28) * walkAmp -
      swingPos * 0.14 * walkAmp -
      pushOff * 0.34 * walkAmp;

    out[0] = upperZ;
    out[1] = lowerZ;
    out[2] = pawZ;
    out[3] = lift;
  } else {
    // Hind leg neutral: femur forward (+0.20), tibia back (-0.42), hock forward (+0.24)
    const upperNeutral = 0.2 + crouchBias * 0.95;
    const lowerNeutral = -0.42 - crouchBias * 1.35;
    const pawNeutral = 0.24 + crouchBias * 0.42;

    const upperZ =
      upperNeutral + swingPos * strideScale * 1.06 + lift * (0.28 + runWeight * 0.22) * walkAmp;
    const lowerZ =
      lowerNeutral -
      lift * (0.58 + runWeight * 0.35) * walkAmp -
      supportFlex * 1.2 * walkAmp +
      pushOff * (0.34 + runWeight * 0.26) * walkAmp;
    const pawZ =
      pawNeutral +
      lift * (0.35 + runWeight * 0.25) * walkAmp -
      swingPos * 0.16 * walkAmp -
      pushOff * (0.42 + runWeight * 0.28) * walkAmp;

    out[0] = upperZ;
    out[1] = lowerZ;
    out[2] = pawZ;
    out[3] = lift;
  }
}

/**
 * Updates the articulated Fennec Fox rig with coordinated biomechanics, smooth state blending,
 * non-repetitive idle micro-behaviors, independent radar ears, and 4-segment spring tail dynamics.
 * Zero heap allocations per frame.
 */
export function animateFennecFoxRig(
  rig: FennecFoxRig,
  t: number,
  speedMult = 1,
  poseHint?: FennecPoseInput,
): void {
  const rt = rig.runtime;
  const fh = poseHint?.fennecHint;

  let dt = fh?.dt;
  if (dt === undefined) {
    if (!rt.initialized) {
      dt = 1 / 60;
    } else {
      dt = t - rt.lastT;
    }
  }
  dt = THREE.MathUtils.clamp(dt, 0.001, 0.05);
  rt.lastT = t;
  rt.initialized = true;

  // --------------------------------------------------------------------------
  // 1. RESOLVE TARGET STATE WEIGHTS & SMOOTH BLENDING (zero abrupt snapping)
  // --------------------------------------------------------------------------
  const state = fh?.state;
  const collapsedTarget = THREE.MathUtils.clamp(poseHint?.collapsedWeight ?? 0, 0, 1);

  let tIdle = 0;
  let tWalk = 0;
  let tRun = 0;
  let tTurn = 0;
  let tSit = 0;
  let tLie = 0;
  let tSleep = 0;
  let tStalk = 0;
  let tPounce = 0;
  let tFeed = 0;
  let tForage = 0;
  let tInteract = 0;

  if (state) {
    if (state === 'idle') tIdle = 1;
    else if (state === 'walk') tWalk = 1;
    else if (state === 'run') tRun = 1;
    else if (state === 'turn') tTurn = 1;
    else if (state === 'sit') tSit = 1;
    else if (state === 'lie') tLie = 1;
    else if (state === 'sleep') tSleep = 1;
    else if (state === 'interact') tInteract = 1;
    else if (state === 'stalk') tStalk = 1;
    else if (state === 'pounce') tPounce = THREE.MathUtils.clamp(poseHint?.pounceWeight ?? 1, 0, 1);
    else if (state === 'feed') tFeed = 1;
    else if (state === 'forage') tForage = 1;
  } else {
    tRun = THREE.MathUtils.clamp(poseHint?.runWeight ?? 0, 0, 1);
    tStalk = THREE.MathUtils.clamp(poseHint?.stalkWeight ?? 0, 0, 1);
    tPounce = THREE.MathUtils.clamp(poseHint?.pounceWeight ?? 0, 0, 1);
    tFeed = THREE.MathUtils.clamp(poseHint?.feedWeight ?? 0, 0, 1);
    tForage = THREE.MathUtils.clamp(poseHint?.grazeWeight ?? 0, 0, 1);
    tWalk = THREE.MathUtils.clamp(poseHint?.walkWeight ?? (poseHint ? 0 : 1), 0, 1);
    const activeSum = tRun + tStalk + tPounce + tFeed + tForage + tWalk + collapsedTarget;
    tIdle = activeSum < 0.05 ? 1 : 0;
  }

  // Smooth exponential state weight transitions (posture changes like sit/lie/sleep glide gracefully)
  rt.wIdle = THREE.MathUtils.damp(rt.wIdle, tIdle, 6.2, dt);
  rt.wWalk = THREE.MathUtils.damp(rt.wWalk, tWalk, 7.5, dt);
  rt.wRun = THREE.MathUtils.damp(rt.wRun, tRun, 8.2, dt);
  rt.wTurn = THREE.MathUtils.damp(rt.wTurn, tTurn, 7.2, dt);
  rt.wSit = THREE.MathUtils.damp(rt.wSit, tSit, 4.2, dt);
  rt.wLie = THREE.MathUtils.damp(rt.wLie, tLie, 3.6, dt);
  rt.wSleep = THREE.MathUtils.damp(rt.wSleep, tSleep, 2.8, dt);
  rt.wStalk = THREE.MathUtils.damp(rt.wStalk, tStalk, 6.5, dt);
  rt.wPounce = THREE.MathUtils.damp(rt.wPounce, tPounce, 14.0, dt);
  rt.wFeed = THREE.MathUtils.damp(rt.wFeed, tFeed, 6.5, dt);
  rt.wForage = THREE.MathUtils.damp(rt.wForage, tForage, 6.2, dt);
  rt.wInteract = THREE.MathUtils.damp(rt.wInteract, tInteract, 7.5, dt);
  rt.wCollapsed = THREE.MathUtils.damp(rt.wCollapsed, collapsedTarget, 8.0, dt);

  const restTotal = THREE.MathUtils.clamp(rt.wSit + rt.wLie + rt.wSleep, 0, 1);
  const groundRest = THREE.MathUtils.clamp(rt.wLie + rt.wSleep, 0, 1);

  // Smooth kinematic signals (speed, yaw turn rate, turn anticipation, acceleration)
  const rawSpeed =
    fh?.actualSpeed !== undefined
      ? fh.actualSpeed
      : (tRun * 3.8 + tWalk * 1.75 + tStalk * 1.15) * speedMult;
  rt.smoothSpeed = THREE.MathUtils.damp(rt.smoothSpeed, rawSpeed, 7.5, dt);
  rt.smoothTurnRate = THREE.MathUtils.damp(rt.smoothTurnRate, fh?.turnRate ?? 0, 8.5, dt);
  rt.smoothTurnAnticipation = THREE.MathUtils.damp(
    rt.smoothTurnAnticipation,
    fh?.turnAnticipation ?? 0,
    7.0,
    dt,
  );
  rt.smoothAccel = THREE.MathUtils.damp(rt.smoothAccel, fh?.accel ?? 0, 6.0, dt);

  // --------------------------------------------------------------------------
  // 2. STRIDE PHASE INTEGRATION (locked to ground displacement -> zero foot sliding!)
  // --------------------------------------------------------------------------
  // Effective locomotion amplitude smoothly drops to 0 as speed settles
  const speedNorm = THREE.MathUtils.clamp(rt.smoothSpeed / 2.2, 0, 1.4);
  const turnStepAmp = THREE.MathUtils.clamp(Math.abs(rt.smoothTurnRate) * 0.22, 0, 0.42) * (1 - restTotal);
  const locoAmp = THREE.MathUtils.clamp(
    Math.max(
      THREE.MathUtils.clamp(rt.smoothSpeed / 1.35, 0, 1),
      rt.wRun,
      turnStepAmp,
    ) *
      (1 - restTotal) *
      (1 - rt.wPounce) *
      (1 - rt.wCollapsed),
    0,
    1,
  );

  // Stride length adapts cleanly between slow walk (~0.72m), brisk trot (~0.92m), and gallop (~1.38m)
  const strideLength = THREE.MathUtils.lerp(0.76, 1.36, rt.wRun);
  const turnCadence = Math.abs(rt.smoothTurnRate) * 0.45 * (1 - restTotal);
  const effectiveMoveRate = Math.max(rt.smoothSpeed / strideLength, turnCadence);

  if (locoAmp > 0.025) {
    rt.gaitPhase += effectiveMoveRate * Math.PI * 2 * dt;
    rt.footSettle = THREE.MathUtils.damp(rt.footSettle, 0, 8.0, dt);
  } else {
    // Smooth stopping: finish current step gracefully to neutral stance instead of freezing mid-air
    rt.footSettle = THREE.MathUtils.damp(rt.footSettle, 1, 5.2, dt);
  }

  // --------------------------------------------------------------------------
  // 3. CONTINUOUS BREATHING & NON-REPETITIVE ORGANIC IDLE VARIATIONS
  // --------------------------------------------------------------------------
  const breathHz = THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(0.39, 0.82, THREE.MathUtils.clamp(rt.wRun + rt.smoothSpeed * 0.14, 0, 1)),
    0.23,
    rt.wSleep,
  );
  rt.breathPhase += breathHz * Math.PI * 2 * dt;
  const breathWave = Math.sin(rt.breathPhase);
  // Subtle organic double-harmonic breath curve (gentle inhale pause, soft exhale)
  const breathCurve = breathWave * 0.78 + Math.sin(rt.breathPhase * 2 - 0.6) * 0.22;

  // Non-repeating idle head glance, tilt, and listening raise scheduler
  rt.idleLookTimer -= dt;
  if (rt.idleLookTimer <= 0) {
    const r1 = pseudoRand(rt.seed + t * 1.13);
    const r2 = pseudoRand(rt.seed + t * 2.71 + 17.3);
    const r3 = pseudoRand(rt.seed + t * 4.07 + 41.9);
    const r4 = pseudoRand(rt.seed + t * 5.83 + 9.2);
    rt.idleLookTimer = 1.65 + r1 * 2.95;

    if (r2 < 0.24) {
      // Return softly toward forward neutral
      rt.idleHeadYawTarget = (r3 - 0.5) * 0.16;
      rt.idleHeadPitchTarget = (r4 - 0.5) * 0.08;
      rt.idleHeadRollTarget = 0;
      rt.idleAlertLiftTarget = 0;
    } else if (r2 < 0.62) {
      // Curious side glance with subtle natural fox head-tilt
      const dir = r3 > 0.5 ? 1 : -1;
      rt.idleHeadYawTarget = dir * (0.22 + r4 * 0.42);
      rt.idleHeadPitchTarget = (r1 - 0.4) * 0.16;
      rt.idleHeadRollTarget = dir * (0.05 + r4 * 0.12);
      rt.idleAlertLiftTarget = 0.08;
    } else if (r2 < 0.84) {
      // Alert listening lift (head perks up slightly as if catching desert sound!)
      rt.idleHeadYawTarget = (r3 - 0.5) * 0.55;
      rt.idleHeadPitchTarget = 0.14 + r4 * 0.12;
      rt.idleHeadRollTarget = (r1 - 0.5) * 0.14;
      rt.idleAlertLiftTarget = 0.35 + r4 * 0.35;
    } else {
      // Brief curious sniff downward toward sand
      rt.idleHeadYawTarget = (r3 - 0.5) * 0.35;
      rt.idleHeadPitchTarget = -0.22 - r4 * 0.12;
      rt.idleHeadRollTarget = (r1 - 0.5) * 0.06;
      rt.idleAlertLiftTarget = 0;
    }
  }

  const idleHeadLambda = rt.wSleep > 0.5 ? 1.8 : 3.2;
  rt.idleHeadYaw = THREE.MathUtils.damp(rt.idleHeadYaw, rt.idleHeadYawTarget, idleHeadLambda, dt);
  rt.idleHeadPitch = THREE.MathUtils.damp(rt.idleHeadPitch, rt.idleHeadPitchTarget, idleHeadLambda, dt);
  rt.idleHeadRoll = THREE.MathUtils.damp(rt.idleHeadRoll, rt.idleHeadRollTarget, idleHeadLambda, dt);
  rt.idleAlertLift = THREE.MathUtils.damp(rt.idleAlertLift, rt.idleAlertLiftTarget, 3.6, dt);

  // Subtle standing weight shift between left & right legs
  rt.weightShiftTimer -= dt;
  if (rt.weightShiftTimer <= 0) {
    const rw = pseudoRand(rt.seed + t * 0.77 + 53.1);
    rt.weightShiftTimer = 3.2 + rw * 3.8;
    rt.weightShiftTarget = (pseudoRand(rt.seed + t * 1.91 + 11.4) - 0.5) * 2.0; // -1..+1
  }
  rt.weightShift = THREE.MathUtils.damp(
    rt.weightShift,
    rt.weightShiftTarget * (rt.wIdle + rt.wInteract * 0.6),
    1.6,
    dt,
  );

  // Independent Left & Right Giant Ear radar scheduler
  rt.leftEarTimer -= dt;
  if (rt.leftEarTimer <= 0) {
    const rL1 = pseudoRand(rt.seed + t * 2.31 + 7.1);
    const rL2 = pseudoRand(rt.seed + t * 3.67 + 23.4);
    rt.leftEarTimer = 1.05 + rL1 * 2.65;
    rt.leftEarYawTarget = (rL2 - 0.42) * 0.62;
    rt.leftEarPitchTarget = (rL1 - 0.45) * 0.24;
  }
  rt.rightEarTimer -= dt;
  if (rt.rightEarTimer <= 0) {
    const rR1 = pseudoRand(rt.seed + t * 2.89 + 31.7);
    const rR2 = pseudoRand(rt.seed + t * 4.19 + 61.2);
    rt.rightEarTimer = 1.15 + rR1 * 2.75;
    rt.rightEarYawTarget = (rR2 - 0.58) * 0.62;
    rt.rightEarPitchTarget = (rR1 - 0.45) * 0.24;
  }

  // Natural Eyelid Blinking + Smooth Sleep Eyelid Closure
  if (rt.blinkPhase >= 0) {
    rt.blinkPhase += dt * 5.8; // ~0.17s full natural blink
    if (rt.blinkPhase >= 1) {
      rt.blinkPhase = -1;
      if (rt.doubleBlink) {
        rt.doubleBlink = false;
        rt.blinkTimer = 0.16;
      } else {
        const rb = pseudoRand(rt.seed + t * 3.33 + 19.7);
        rt.blinkTimer = 2.6 + rb * 3.8;
        rt.doubleBlink = rb > 0.84;
      }
    }
  } else {
    rt.blinkTimer -= dt;
    if (rt.blinkTimer <= 0) {
      rt.blinkPhase = 0;
    }
  }
  const blinkAmt = rt.blinkPhase >= 0 ? Math.sin(rt.blinkPhase * Math.PI) : 0;
  const targetClosure = Math.max(blinkAmt, rt.wSleep * 0.98 + rt.wLie * 0.14);
  rt.eyelidClosure = THREE.MathUtils.damp(rt.eyelidClosure, targetClosure, rt.blinkPhase >= 0 ? 28 : 4.2, dt);

  // Smooth Attention / Directed Look-At
  const targetAtt = THREE.MathUtils.clamp(fh?.attentionWeight ?? 0, 0, 1) * (1 - rt.wSleep * 0.85);
  rt.attentionCur = THREE.MathUtils.damp(rt.attentionCur, targetAtt, 5.5, dt);
  rt.lookYawCur = THREE.MathUtils.damp(
    rt.lookYawCur,
    THREE.MathUtils.clamp(fh?.lookYaw ?? poseHint?.headYaw ?? 0, -1.25, 1.25),
    5.8,
    dt,
  );
  rt.lookPitchCur = THREE.MathUtils.damp(
    rt.lookPitchCur,
    THREE.MathUtils.clamp(fh?.lookPitch ?? 0, -0.55, 0.55),
    5.4,
    dt,
  );

  // --------------------------------------------------------------------------
  // 4. TORSO, PELVIS, SPINE FLEXION & POSTURES (Walk, Gallop, Sit, Lie, Sleep, Stalk)
  // --------------------------------------------------------------------------
  const gallopWave = Math.sin(rt.gaitPhase);
  const walkDoubleBob = Math.sin(rt.gaitPhase * 2);
  const runSuspension = Math.max(0, Math.sin(rt.gaitPhase - 0.45)) * rt.wRun;

  // Base standing height = 0.405m; sit lowers rear pelvis (~0.255m); lie/sleep lowers onto sand (~0.155m)
  const standBob =
    (Math.abs(walkDoubleBob) * 0.022 * (1 - rt.wRun) + runSuspension * 0.088) * locoAmp;
  const breathLift = breathCurve * (0.0055 + rt.wSleep * 0.0035) * (1 - locoAmp * 0.6);

  const pelvisY =
    0.405 +
    standBob +
    breathLift -
    rt.wSit * 0.145 -
    groundRest * 0.248 -
    rt.wStalk * 0.098 +
    rt.wPounce * 0.24 -
    rt.wFeed * 0.055 -
    rt.wForage * 0.045 -
    rt.wCollapsed * 0.23;

  // Subtle lateral weight shift during idle & walking
  const walkLateralShift = Math.sin(rt.gaitPhase) * 0.012 * locoAmp * (1 - rt.wRun);
  const idleLateralShift = rt.weightShift * 0.016 * (1 - restTotal) * (1 - locoAmp);

  rig.pelvisGroup.position.set(
    -rt.wSit * 0.04 + rt.wPounce * 0.04,
    Math.max(0.145, pelvisY),
    walkLateralShift + idleLateralShift,
  );

  // Torso pitch (+Z = nose up): sit lifts chest upright! gallop rocks torso! feed dips forward!
  const decelPitch = THREE.MathUtils.clamp(-rt.smoothAccel * 0.018, -0.08, 0.09) * (1 - restTotal);
  const gallopPitch = Math.cos(rt.gaitPhase) * 0.12 * rt.wRun * locoAmp;
  const walkPitch = Math.sin(rt.gaitPhase * 2) * 0.022 * locoAmp * (1 - rt.wRun);
  const interactPerk = (fh?.interactPulse ?? 0) * 0.09 * rt.wInteract;

  rig.pelvisGroup.rotation.z =
    walkPitch +
    gallopPitch +
    decelPitch +
    rt.wSit * 0.44 +
    rt.wPounce * 0.32 -
    rt.wFeed * 0.15 -
    rt.wForage * 0.12 -
    rt.wStalk * 0.06 +
    interactPerk +
    rt.wCollapsed * Math.sin(t * 12) * 0.12;

  // Torso banking into turns & subtle stride roll
  const turnBank = THREE.MathUtils.clamp(rt.smoothTurnRate * 0.085, -0.22, 0.22) * (0.35 + locoAmp * 0.65);
  const walkRoll = Math.sin(rt.gaitPhase) * 0.032 * locoAmp * (1 - rt.wRun);
  rig.pelvisGroup.rotation.x =
    turnBank +
    walkRoll +
    rt.weightShift * 0.028 * (1 - restTotal) * (1 - locoAmp) +
    rt.wSleep * 0.16 +
    rt.wCollapsed * 0.85;
  rig.pelvisGroup.rotation.y = 0;

  // Lumbar spine articulation:
  // - Gallop flexion/extension (spine arches on gather, extends on suspension)
  // - Turn anticipation lateral curve (body bends smoothly into the turn!)
  // - Sleep curl (torso curves gently around paws)
  const spineTurnCurve = THREE.MathUtils.clamp(
    rt.smoothTurnRate * 0.14 + rt.smoothTurnAnticipation * 0.18,
    -0.32,
    0.32,
  );
  const spineGallopFlex = gallopWave * 0.16 * rt.wRun * locoAmp;
  const spineWalkSway = Math.sin(rt.gaitPhase + 0.35) * 0.045 * locoAmp * (1 - rt.wRun);

  rig.spineMidGroup.rotation.z =
    spineGallopFlex +
    rt.wSit * 0.08 -
    groundRest * 0.04 -
    rt.wFeed * 0.06 +
    rt.wPounce * 0.14;
  rig.spineMidGroup.rotation.y =
    spineTurnCurve * (1 - groundRest) + spineWalkSway + rt.wSleep * 0.28 + rt.wLie * 0.12;
  rig.spineMidGroup.rotation.x = -walkRoll * 0.55;

  // Rear haunches counter-flex during gallop & sit
  rig.rearBodyGroup.rotation.z = -spineGallopFlex * 0.72 - rt.wSit * 0.34 + groundRest * 0.08;
  rig.rearBodyGroup.rotation.y = -spineTurnCurve * 0.35 * (1 - groundRest) - spineWalkSway * 0.6 - rt.wSleep * 0.18;

  // Chest breathing expansion + counter-stabilization during sit & walk
  const breathExp = 1 + breathCurve * (0.042 + rt.wSleep * 0.024 + rt.wRun * 0.022);
  rig.ribcageMesh.scale.set(1.18 * (1 + breathCurve * 0.014), 0.98 * breathExp, 0.92 * breathExp);
  rig.chestGroup.rotation.z =
    -walkPitch * 0.45 -
    rt.wSit * 0.14 -
    rt.wFeed * 0.1 -
    rt.wForage * 0.08 +
    breathCurve * 0.016;
  rig.chestGroup.rotation.y = spineTurnCurve * 0.55 * (1 - groundRest) + rt.wSleep * 0.22;

  // --------------------------------------------------------------------------
  // 5. COORDINATED NECK, HEAD, JAW & EYELIDS
  // --------------------------------------------------------------------------
  const alertAmt = THREE.MathUtils.clamp(
    (fh?.alertness ?? 0) + rt.idleAlertLift * (rt.wIdle + rt.wSit * 0.7) + rt.wInteract * 0.55,
    0,
    1,
  );

  // Turn anticipation: head & neck turn toward new heading BEFORE torso finishes rotating!
  const turnLeadYaw = THREE.MathUtils.clamp(
    rt.smoothTurnAnticipation * 0.72 + rt.smoothTurnRate * 0.22,
    -0.85,
    0.85,
  );

  // Blend idle scanning, turn anticipation, and directed attention (user tap / prey / POI)
  const freeIdleWeight = THREE.MathUtils.clamp(
    (rt.wIdle + rt.wSit * 0.85 + rt.wLie * 0.65 + rt.wWalk * 0.35) * (1 - rt.attentionCur * 0.88),
    0,
    1,
  );

  const desiredTotalYaw = THREE.MathUtils.clamp(
    rt.idleHeadYaw * freeIdleWeight +
      turnLeadYaw * (1 - rt.attentionCur * 0.65) * (1 - rt.wSleep) +
      rt.lookYawCur * rt.attentionCur +
      rt.wSleep * 0.42 +
      rt.wLie * 0.14,
    -1.08,
    1.08,
  );

  const chewOsc = (rt.wFeed + rt.wForage * 0.85) * Math.sin(t * 7.8 + rt.seed);
  const walkHeadStab = -walkPitch * 0.8 - gallopPitch * 0.65;
  const desiredTotalPitch = THREE.MathUtils.clamp(
    rt.idleHeadPitch * freeIdleWeight +
      rt.lookPitchCur * rt.attentionCur +
      alertAmt * 0.16 * (1 - rt.wFeed - rt.wForage - rt.wSleep) +
      walkHeadStab -
      rt.wSit * 0.26 -
      rt.wLie * 0.08 -
      rt.wSleep * 0.46 -
      rt.wFeed * 0.68 -
      rt.wForage * 0.58 +
      rt.wStalk * 0.05 -
      rt.wPounce * 0.24 +
      chewOsc * 0.07,
    -0.95,
    0.65,
  );

  // Split yaw & pitch gracefully between neck (42%) and head (58%) for true anatomical curvature
  rig.neckPivot.rotation.y = desiredTotalYaw * 0.44;
  rig.neckPivot.rotation.z =
    desiredTotalPitch * 0.46 +
    rt.wRun * -0.14 +
    rt.wStalk * -0.16 +
    alertAmt * 0.12 * (1 - rt.wSleep - rt.wFeed - rt.wForage) +
    breathCurve * 0.015;
  rig.neckPivot.rotation.x = -turnBank * 0.45;

  rig.headPivot.rotation.y = desiredTotalYaw * 0.56;
  rig.headPivot.rotation.z = desiredTotalPitch * 0.54 + chewOsc * 0.04;
  // Curious fox head-tilt (roll around +X) during idle, sit, and user interaction!
  const interactTilt =
    rt.wInteract * Math.sin(t * 1.45 + rt.seed) * 0.14 +
    (fh?.interactPulse ?? 0) * 0.16;
  rig.headPivot.rotation.x =
    rt.idleHeadRoll * freeIdleWeight +
    interactTilt +
    rt.wSleep * 0.26 -
    turnBank * 0.45;

  // Subtle jaw motion for feeding, foraging, and warm desert panting after running
  const pantOpen = THREE.MathUtils.clamp(rt.wRun * 0.65 + (speedNorm > 0.9 ? 0.25 : 0), 0, 0.7) *
    (0.5 + 0.5 * Math.sin(t * 9.5 + rt.seed));
  const chewOpen = (rt.wFeed + rt.wForage * 0.85) * (0.5 + 0.5 * Math.sin(t * 7.8 + rt.seed));
  rig.jawPivot.rotation.z = -(chewOpen * 0.18 + pantOpen * 0.09);

  // Eyelids: open (~0.88 rad tilted back) -> closed (~0.02 rad covering eye)
  const lidAngle = THREE.MathUtils.lerp(0.88, 0.02, rt.eyelidClosure);
  rig.leftEyelid.rotation.z = lidAngle;
  rig.rightEyelid.rotation.z = lidAngle;

  // --------------------------------------------------------------------------
  // 6. SIGNATURE GIANT FENNEC EARS (Independent, Responsive, Never Jittery)
  // --------------------------------------------------------------------------
  // Sleep/lie softens ear droop; run sweeps ears back aerodynamically; alert/interact perks ears forward!
  const earAttentionScale = 1 - rt.wSleep * 0.9;
  const runSweep = rt.wRun * 0.42 + rt.wStalk * 0.18 + rt.wPounce * 0.26;
  const walkBounceL = Math.sin(rt.gaitPhase * 2 - 0.35) * 0.045 * locoAmp * (1 - rt.wRun);
  const walkBounceR = Math.sin(rt.gaitPhase * 2 - 0.55) * 0.045 * locoAmp * (1 - rt.wRun);
  const sleepTwitch =
    rt.wSleep > 0.6 && Math.sin(t * 0.7 + rt.seed * 3.1) > 0.96
      ? Math.sin(t * 22) * 0.08
      : 0;

  // Attention steers both ears smoothly toward clicked point / user / prey
  const attEarYawL = THREE.MathUtils.clamp(rt.lookYawCur * 0.55 + 0.18, -0.55, 0.72);
  const attEarYawR = THREE.MathUtils.clamp(rt.lookYawCur * 0.55 - 0.18, -0.72, 0.55);

  const lTargetYaw =
    THREE.MathUtils.lerp(rt.leftEarYawTarget * earAttentionScale, attEarYawL, rt.attentionCur) +
    turnLeadYaw * 0.22 * (1 - rt.wSleep);
  const rTargetYaw =
    THREE.MathUtils.lerp(rt.rightEarYawTarget * earAttentionScale, attEarYawR, rt.attentionCur) +
    turnLeadYaw * 0.22 * (1 - rt.wSleep);

  // Pitch (+Z tilts ear forward, -Z sweeps ear back)
  const lTargetPitch =
    0.12 +
    rt.leftEarPitchTarget * earAttentionScale * 0.7 +
    alertAmt * 0.16 -
    runSweep -
    rt.wLie * 0.18 -
    rt.wSleep * 0.32 +
    walkBounceL +
    sleepTwitch;
  const rTargetPitch =
    0.12 +
    rt.rightEarPitchTarget * earAttentionScale * 0.7 +
    alertAmt * 0.16 -
    runSweep -
    rt.wLie * 0.18 -
    rt.wSleep * 0.32 +
    walkBounceR;

  // Lateral splay (rotation.x): negative tilts left ear outward (-Z), positive tilts right ear outward (+Z)
  const baseSplay =
    0.34 +
    rt.wLie * 0.22 +
    rt.wSleep * 0.42 +
    runSweep * 0.32 -
    alertAmt * 0.12;
  const lTargetRoll = -(baseSplay + Math.sin(t * 0.9 + rt.seed) * 0.025 * (1 - rt.wSleep));
  const rTargetRoll = baseSplay + Math.cos(t * 0.83 + rt.seed) * 0.025 * (1 - rt.wSleep);

  const earDamp = rt.wSleep > 0.5 ? 2.8 : 6.8;
  rt.leftEarYaw = THREE.MathUtils.damp(rt.leftEarYaw, lTargetYaw, earDamp, dt);
  rt.leftEarPitch = THREE.MathUtils.damp(rt.leftEarPitch, lTargetPitch, earDamp, dt);
  rt.leftEarRoll = THREE.MathUtils.damp(rt.leftEarRoll, lTargetRoll, earDamp, dt);

  rt.rightEarYaw = THREE.MathUtils.damp(rt.rightEarYaw, rTargetYaw, earDamp, dt);
  rt.rightEarPitch = THREE.MathUtils.damp(rt.rightEarPitch, rTargetPitch, earDamp, dt);
  rt.rightEarRoll = THREE.MathUtils.damp(rt.rightEarRoll, rTargetRoll, earDamp, dt);

  rig.leftEarPivot.rotation.set(rt.leftEarRoll, rt.leftEarYaw, rt.leftEarPitch);
  rig.rightEarPivot.rotation.set(rt.rightEarRoll, rt.rightEarYaw, rt.rightEarPitch);

  // --------------------------------------------------------------------------
  // 7. 4-SEGMENT MULTI-JOINT LEGS (5-Phase Walk / Gallop / Sit / Lie / Sleep / Pounce)
  // --------------------------------------------------------------------------
  // Phase offsets smoothly morph:
  //   Slow/Medium Walk (4-beat lateral canid sequence): FL=0, RL=0.25, FR=0.50, RR=0.75
  //   Brisk Trot (diagonal pairs): FL=0, RR=0.04, FR=0.50, RL=0.54
  //   Gallop (asymmetric rotary bound): FL=0, FR=0.17, RL=0.53, RR=0.70
  const briskTrotBlend = THREE.MathUtils.clamp((rt.smoothSpeed - 1.65) / 0.85, 0, 1) * (1 - rt.wRun);
  const TWO_PI = Math.PI * 2;
  const flPhase = rt.gaitPhase;
  const frPhase = rt.gaitPhase + THREE.MathUtils.lerp(0.5, 0.17, rt.wRun) * TWO_PI;
  const rlWalkOff = THREE.MathUtils.lerp(0.25, 0.52, briskTrotBlend);
  const rrWalkOff = THREE.MathUtils.lerp(0.75, 0.02, briskTrotBlend);
  const rlPhase = rt.gaitPhase + THREE.MathUtils.lerp(rlWalkOff, 0.53, rt.wRun) * TWO_PI;
  const rrPhase = rt.gaitPhase + THREE.MathUtils.lerp(rrWalkOff, 0.7, rt.wRun) * TWO_PI;

  const legPhases = [flPhase, frPhase, rlPhase, rrPhase];
  const activeStrideAmp = locoAmp * (1 - rt.footSettle);

  for (let i = 0; i < 4; i++) {
    const leg = rig.legRigs[i];
    evaluateQuadrupedLeg(
      legPhases[i],
      leg.isFront,
      activeStrideAmp,
      rt.wRun,
      rt.wStalk,
      _legEval,
    );

    let upperZ = _legEval[0];
    let lowerZ = _legEval[1];
    let pawZ = _legEval[2];
    let upperX = 0;

    // Subtle idle weight-shift compliance (legs flex slightly on weighted side)
    if (locoAmp < 0.25 && restTotal < 0.3) {
      const sideWeight = rt.weightShift * leg.side * 0.045 * (1 - restTotal);
      upperZ += leg.isFront ? -sideWeight : sideWeight;
      lowerZ += leg.isFront ? sideWeight * 1.4 : -sideWeight * 1.4;
    }

    // SIT POSTURE: front legs planted cleanly upright supporting raised chest; hind legs folded compactly!
    if (rt.wSit > 0.002) {
      if (leg.isFront) {
        const sitUpper = -0.34;
        const sitLower = 0.08;
        const sitPaw = -0.14;
        upperZ = THREE.MathUtils.lerp(upperZ, sitUpper, rt.wSit);
        lowerZ = THREE.MathUtils.lerp(lowerZ, sitLower, rt.wSit);
        pawZ = THREE.MathUtils.lerp(pawZ, sitPaw, rt.wSit);
      } else {
        const sitUpper = 1.18;
        const sitLower = -1.68;
        const sitPaw = 0.62;
        upperZ = THREE.MathUtils.lerp(upperZ, sitUpper, rt.wSit);
        lowerZ = THREE.MathUtils.lerp(lowerZ, sitLower, rt.wSit);
        pawZ = THREE.MathUtils.lerp(pawZ, sitPaw, rt.wSit);
        upperX += leg.side * 0.14 * rt.wSit;
      }
    }

    // LIE & SLEEP POSTURES: legs gracefully tucked/extended low against warm desert sand
    if (groundRest > 0.002) {
      if (leg.isFront) {
        // Real Fennecs stretch forepaws softly forward when lying and tuck them slightly closer when sleeping
        const lieUpper = THREE.MathUtils.lerp(1.18, 0.96, rt.wSleep);
        const lieLower = THREE.MathUtils.lerp(0.18, -0.35, rt.wSleep);
        const liePaw = THREE.MathUtils.lerp(-0.18, 0.12, rt.wSleep);
        upperZ = THREE.MathUtils.lerp(upperZ, lieUpper, groundRest);
        lowerZ = THREE.MathUtils.lerp(lowerZ, lieLower, groundRest);
        pawZ = THREE.MathUtils.lerp(pawZ, liePaw, groundRest);
        upperX += leg.side * 0.12 * groundRest;
      } else {
        // Hind legs folded tightly beside hips
        const lieUpper = 1.24;
        const lieLower = -1.78;
        const liePaw = 0.64;
        upperZ = THREE.MathUtils.lerp(upperZ, lieUpper, groundRest);
        lowerZ = THREE.MathUtils.lerp(lowerZ, lieLower, groundRest);
        pawZ = THREE.MathUtils.lerp(pawZ, liePaw, groundRest);
        upperX += leg.side * 0.24 * groundRest;
      }
    }

    // POUNCE POSTURE: front paws reach eagerly forward-down, hind legs kick back in leap!
    if (rt.wPounce > 0.002) {
      if (leg.isFront) {
        upperZ = THREE.MathUtils.lerp(upperZ, 0.78, rt.wPounce);
        lowerZ = THREE.MathUtils.lerp(lowerZ, -0.22, rt.wPounce);
        pawZ = THREE.MathUtils.lerp(pawZ, -0.25, rt.wPounce);
      } else {
        upperZ = THREE.MathUtils.lerp(upperZ, -0.76, rt.wPounce);
        lowerZ = THREE.MathUtils.lerp(lowerZ, -0.18, rt.wPounce);
        pawZ = THREE.MathUtils.lerp(pawZ, -0.22, rt.wPounce);
      }
    }

    // FEED / FORAGE STANCE: slight forward brace
    const feedTot = THREE.MathUtils.clamp(rt.wFeed + rt.wForage, 0, 1);
    if (feedTot > 0.002) {
      if (leg.isFront) {
        upperZ += 0.18 * feedTot;
        lowerZ -= 0.12 * feedTot;
        upperX += leg.side * 0.09 * feedTot;
      } else {
        upperZ -= 0.1 * feedTot;
      }
    }

    // COLLAPSED fallback
    if (rt.wCollapsed > 0.002) {
      const wriggle = Math.sin(t * 14 + i * 1.5) * 0.36 * rt.wCollapsed;
      upperZ += wriggle;
    }

    leg.upper.rotation.set(upperX, 0, upperZ);
    leg.lower.rotation.set(0, 0, lowerZ);
    leg.paw.rotation.set(0, 0, pawZ);
  }

  // --------------------------------------------------------------------------
  // 8. 4-SEGMENT SPRING-DAMPED TAIL (Secondary Motion, Turn Drag, Rest Curl)
  // --------------------------------------------------------------------------
  // Base yaw target: soft organic idle sway + walk counterbalance + centrifugal turn drag + sit/lie/sleep wrap!
  const idleTailSway =
    (Math.sin(t * 1.55 + rt.seed) * 0.16 + Math.sin(t * 0.72 + rt.seed * 2.1) * 0.1) *
    (rt.wIdle + rt.wInteract * 1.45) *
    (1 - rt.wSleep);
  const interactWag = rt.wInteract * Math.sin(t * 5.2 + rt.seed) * 0.22;
  const walkTailSway = Math.sin(rt.gaitPhase + 1.1) * 0.14 * locoAmp * (1 - rt.wRun);
  const turnDrag = THREE.MathUtils.clamp(-rt.smoothTurnRate * 0.42, -0.68, 0.68) * (1 - restTotal);

  // When sitting, lying, or sleeping, the fluffy Fennec brush tail curls warmly around one flank!
  const curlDir = rt.seed % 2 > 1 ? 1 : -1;
  const wrapWeight = THREE.MathUtils.clamp(rt.wSit * 0.72 + rt.wLie * 0.92 + rt.wSleep * 1.1, 0, 1.1);

  const rootTargetYaw =
    (idleTailSway + interactWag + walkTailSway + turnDrag) * (1 - wrapWeight * 0.75) +
    curlDir * wrapWeight * 0.56;

  // Base pitch target (-Z drops tail toward sand, +Z lifts tail up):
  // Idle: relaxed gentle arch (-0.28); Walk: balanced horizontal (-0.06); Run: lifted counterbalance (+0.16);
  // Sit/Lie/Sleep: resting softly on the desert sand (-0.34 -> curling flat)
  const gallopTailBounce = Math.sin(rt.gaitPhase - 0.8) * 0.16 * rt.wRun * locoAmp;
  const walkTailBounce = Math.sin(rt.gaitPhase * 2 - 0.6) * 0.055 * locoAmp * (1 - rt.wRun);
  const rootTargetPitch =
    -0.28 * rt.wIdle +
    -0.06 * rt.wWalk +
    0.16 * rt.wRun +
    -0.16 * rt.wStalk +
    0.34 * rt.wPounce +
    0.04 * rt.wInteract +
    -0.42 * rt.wSit +
    -0.14 * groundRest +
    gallopTailBounce +
    walkTailBounce;

  // Integrate 4-segment spring chain with progressive inertia lag from root (0) to brush tip (3)
  const stiffnessY = [34, 28, 22, 17];
  const dampingY = [8.2, 7.2, 6.2, 5.4];
  const stiffnessP = [36, 28, 22, 18];
  const dampingP = [8.6, 7.4, 6.4, 5.6];

  for (let s = 0; s < 4; s++) {
    let targetY: number;
    let targetP: number;

    if (s === 0) {
      targetY = rootTargetYaw;
      targetP = rootTargetPitch;
    } else {
      // Child segments inherit flowing follow-through from parent + curl tightly when resting
      const waveDelay =
        Math.sin(t * (rt.wInteract > 0.3 ? 5.2 : 1.55) + rt.seed - s * 0.75) *
        (rt.wInteract > 0.3 ? 0.12 : 0.08) *
        (1 - rt.wSleep);
      const runTrail = rt.wRun * Math.sin(rt.gaitPhase - s * 0.85) * 0.08;
      targetY =
        rt.tailYaw[s - 1] * 0.62 +
        waveDelay * (1 - restTotal * 0.6) +
        curlDir * wrapWeight * (0.34 + s * 0.06);

      // Natural upward flick at the fluffy tail tip during standing/walking, flat on sand when resting
      const restFlatten = s === 1 ? 0.24 * rt.wSit + 0.08 * groundRest : 0.08 * rt.wSit;
      const standingCurve = (s === 1 ? -0.04 : 0.08) * (1 - restTotal);
      targetP = rt.tailPitch[s - 1] * 0.45 + standingCurve + restFlatten + runTrail;
    }

    // Semi-implicit Euler spring update (stable for dt <= 0.05)
    const forceY = (targetY - rt.tailYaw[s]) * stiffnessY[s] - rt.tailYawVel[s] * dampingY[s];
    rt.tailYawVel[s] += forceY * dt;
    rt.tailYaw[s] = THREE.MathUtils.clamp(rt.tailYaw[s] + rt.tailYawVel[s] * dt, -1.15, 1.15);

    const forceP = (targetP - rt.tailPitch[s]) * stiffnessP[s] - rt.tailPitchVel[s] * dampingP[s];
    rt.tailPitchVel[s] += forceP * dt;
    rt.tailPitch[s] = THREE.MathUtils.clamp(rt.tailPitch[s] + rt.tailPitchVel[s] * dt, -0.78, 0.78);

    rig.tailSegs[s].rotation.set(0, rt.tailYaw[s], rt.tailPitch[s]);
  }
}
