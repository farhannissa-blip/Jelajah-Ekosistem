import * as THREE from 'three';
import { AnimalModelType } from '../types/ecosystem';
import {
  AnimatedActorParts,
  animateAnimalParts,
  updateReticulatedPythonWorldSpine,
  WildlifePoseHint,
} from './models/animals';
import { ClimbableTreeBranch, ClimbableTreeTarget } from './sumatranRainforest';
import { groundHeightAt, rainforestRiverSignedSide, rainforestWaterSurfaceY } from './terrain';
import { RainforestWaterFx } from './rainforestWaterFx';

export interface WildlifeObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface RainforestActorRef {
  group: THREE.Group;
  parts?: AnimatedActorParts;
  modelType: AnimalModelType;
  baseScale: number;
  currentScale: number;
  active: boolean;
  posX: number;
  posZ: number;
  headingY: number;
  bodyRadius: number;
  walkSpeedMps: number;
  runSpeedMps: number;
  steerBias: number;
  mixer?: THREE.AnimationMixer;
  action?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  actions?: Record<string, THREE.AnimationAction>;
  isRunning: boolean;
  runBlend: number;
  currentPitch: number;
  currentBank: number;
}

type TigerState =
  | 'roaming'
  | 'slow_stalk'
  | 'idle_observe'
  | 'resting'
  | 'chasing'
  | 'pouncing'
  | 'feeding'
  | 'returning_home'
  | 'post_chase_observe';

type DeerState =
  | 'roaming'
  | 'grazing'
  | 'idle_look'
  | 'alert'
  | 'fleeing'
  | 'captured'
  | 'collapsed'
  | 'respawning'
  | 'resting';

type PythonState =
  | 'ground_crawl'
  | 'ground_rest'
  | 'approaching_tree'
  | 'climbing_up'
  | 'trunk_perch'
  | 'branch_crawl'
  | 'branch_perch'
  | 'climbing_down';

interface ActionWeightSet {
  walk: number;
  run: number;
  stalk: number;
  idle: number;
  graze: number;
  rest: number;
  pounce: number;
  feed: number;
  collapsed: number;
}

interface TigerBrain {
  kind: 'harimau';
  actor: RainforestActorRef;
  rand: () => number;
  state: TigerState;
  stateTimer: number;
  destX: number;
  destZ: number;
  prevDestX: number;
  prevDestZ: number;
  currentSpeed: number;
  walkCruiseSpeed: number;
  stalkSpeed: number;
  runCruiseSpeed: number;
  wanderPhase: number;
  wanderFreq: number;
  restDropY: number;
  gaitPhase: number;
  lookTargetX: number;
  lookTargetZ: number;
  hasLookTarget: boolean;
  weights: ActionWeightSet;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  prevPosX: number;
  prevPosZ: number;
  actualSpeed: number;
  chaseTarget: DeerBrain | null;
  shadowMesh: THREE.Mesh | null;
  shadowBaseScale: number;
  wadeDepth: number;
  wadeFactor: number;
  pawWaterActive: [boolean, boolean, boolean, boolean];
  pawRippleTimer: [number, number, number, number];
  prevPawSine: [number, number, number, number];
  bodyWakeTimer: number;
}

interface DeerBrain {
  kind: 'rusa';
  actor: RainforestActorRef;
  rand: () => number;
  state: DeerState;
  stateTimer: number;
  destX: number;
  destZ: number;
  prevDestX: number;
  prevDestZ: number;
  currentSpeed: number;
  walkCruiseSpeed: number;
  runCruiseSpeed: number;
  wanderPhase: number;
  wanderFreq: number;
  gaitPhase: number;
  alertCooldown: number;
  stimulusX: number;
  stimulusZ: number;
  hasStimulus: boolean;
  weights: ActionWeightSet;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  pursuer: TigerBrain | null;
  herdId: number;
  isLeader: boolean;
  shadowMesh: THREE.Mesh | null;
  shadowBaseScale: number;
  wadeFactor: number;
  waterRippleTimer: number;
}

const PYTHON_TRAIL_CAP = 140;
const PYTHON_TRAIL_STEP = 0.055; // meters between stored path samples (~7.7m history)

interface PythonBrain {
  kind: 'ular';
  actor: RainforestActorRef;
  rand: () => number;
  state: PythonState;
  stateTimer: number;
  headX: number;
  headY: number;
  headZ: number;
  headingY: number;
  destX: number;
  destZ: number;
  prevDestX: number;
  prevDestZ: number;
  currentSpeed: number;
  crawlSpeed: number;
  wavePhase: number;
  waveAmpBlend: number;
  breathePhase: number;
  wanderPhase: number;
  // Tree climbing & wrapping state
  targetTreeIdx: number;
  targetBranchIdx: number;
  trunkU: number;
  targetTrunkU: number;
  spiralAngle: number;
  spiralDir: number;
  branchT: number;
  branchReturning: boolean;
  climbCooldown: number;
  // Ring buffer of world-space head trail positions + surface normals (index 0 = newest head sample)
  trailCount: number;
  trailX: Float32Array;
  trailY: Float32Array;
  trailZ: Float32Array;
  trailUpX: Float32Array;
  trailUpY: Float32Array;
  trailUpZ: Float32Array;
  trailOnTree: Uint8Array;
  // Per-frame 36-ring scratch output for updateReticulatedPythonWorldSpine
  ringPos: Float32Array;
  ringUp: Float32Array;
  contactShadowObj: THREE.Object3D | null;
}

interface ChaseCoordinator {
  active: boolean;
  phase: 'stalk' | 'alert' | 'chase' | 'pounce' | 'feeding';
  timer: number;
  cooldown: number;
  endingStyle: 0 | 1 | 2;
  tiger: TigerBrain | null;
  deer: DeerBrain | null;
  feedOffsetX: number;
  feedOffsetZ: number;
}

// Module-scope scratch vectors & pools (ZERO per-frame heap allocations)
const _tmpCurvePt = new THREE.Vector3();
const _tmpCurveTan = new THREE.Vector3();
const _tmpBranchPt = new THREE.Vector3();
const _tmpBranchTan = new THREE.Vector3();
const _tmpUp = new THREE.Vector3(0, 1, 0);
const _tmpSide = new THREE.Vector3();
const _tmpRadial = new THREE.Vector3();
const _pyTargetPos = new THREE.Vector3();
const _pyTargetNorm = new THREE.Vector3();
const _quadScratchAll: RainforestActorRef[] = [];
const _quadScratchStationary: boolean[] = [];

function makeSeededRand(seed: number): () => number {
  let s = (Math.floor(seed) % 2147483647) || 1337;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function randRange(rand: () => number, min: number, max: number): number {
  return min + rand() * (max - min);
}

/**
 * Exact tapered trunk radius matching createSumatranHeroTree() in sumatranRainforest.ts
 * so the climbing python wraps flush on the bark surface with zero trunk clipping.
 */
function trunkRadiusAtU(tree: ClimbableTreeTarget, u: number): number {
  const clampedU = THREE.MathUtils.clamp(u, 0, 1);
  const taper =
    clampedU < 0.15
      ? 1.42 - clampedU * 2.8
      : Math.max(0.28, 1.0 - (clampedU - 0.15) * 0.78);
  return tree.baseRadius * taper;
}

/**
 * Computes a world-space point & outward bark normal on a hero Sumatran tree trunk at height u & angle theta.
 */
function evaluateTreeWrapPoint(
  tree: ClimbableTreeTarget,
  u: number,
  angle: number,
  snakeSurfaceOffset: number,
  outPos: THREE.Vector3,
  outNormal: THREE.Vector3,
): void {
  const clampedU = THREE.MathUtils.clamp(u, 0.02, 0.92);
  tree.trunkCurve.getPointAt(clampedU, _tmpCurvePt);
  const r = trunkRadiusAtU(tree, clampedU) + snakeSurfaceOffset;
  const nx = Math.cos(angle);
  const nz = Math.sin(angle);
  outNormal.set(nx, 0.08, nz).normalize();
  outPos.set(
    tree.x + _tmpCurvePt.x + nx * r,
    tree.y + _tmpCurvePt.y,
    tree.z + _tmpCurvePt.z + nz * r,
  );
}

/**
 * Computes a world-space point & outward normal spiraling gently along a primary tree branch.
 */
function evaluateBranchWrapPoint(
  tree: ClimbableTreeTarget,
  branch: ClimbableTreeBranch,
  tBranch: number,
  wrapAngleRad: number,
  snakeSurfaceOffset: number,
  outPos: THREE.Vector3,
  outNormal: THREE.Vector3,
): void {
  const clampedT = THREE.MathUtils.clamp(tBranch, 0.02, 0.88);
  branch.curve.getPointAt(clampedT, _tmpBranchPt);
  branch.curve.getTangentAt(clampedT, _tmpBranchTan).normalize();

  _tmpSide.crossVectors(_tmpBranchTan, _tmpUp);
  if (_tmpSide.lengthSq() < 1e-4) _tmpSide.set(1, 0, 0);
  else _tmpSide.normalize();
  _tmpRadial.crossVectors(_tmpSide, _tmpBranchTan).normalize(); // points roughly upward from branch

  const r = branch.radius * (1 - clampedT * 0.25) + snakeSurfaceOffset;
  const cosA = Math.cos(wrapAngleRad);
  const sinA = Math.sin(wrapAngleRad);

  outNormal
    .set(
      _tmpRadial.x * cosA + _tmpSide.x * sinA,
      _tmpRadial.y * cosA + _tmpSide.y * sinA,
      _tmpRadial.z * cosA + _tmpSide.z * sinA,
    )
    .normalize();

  outPos.set(
    tree.x + _tmpBranchPt.x + outNormal.x * r,
    tree.y + _tmpBranchPt.y + outNormal.y * r,
    tree.z + _tmpBranchPt.z + outNormal.z * r,
  );
}

/**
 * Lightweight, environment-aware Wildlife Behavior AI & Kinematics Engine for the
 * Sumatran Rainforest (`hutan`) ecosystem:
 *  - Sumatran Tigers (`harimau`): wide forest roaming, calm feline walk, slow observation stalking,
 *    resting/lying down with ear/head/tail motion, and event-based non-contact pursuit.
 *  - Sumatran Deer (`rusa`): agile roaming, natural grazing with chewing/scanning, probabilistic
 *    alert vigilance, evasive non-circular fleeing around obstacles, and calm herd variation.
 *  - Giant Reticulated Pythons (`ular`): continuous arc-length path-following sinuous ground crawling,
 *    resting coils, and seamless ground -> helical tree trunk climbing -> trunk/branch wrapping -> descent.
 */
export class RainforestWildlifeSystem {
  public readonly fxGroup = new THREE.Group();
  private obstacles: WildlifeObstacle[];
  private trees: ClimbableTreeTarget[];
  private tigers: TigerBrain[] = [];
  private deer: DeerBrain[] = [];
  private pythons: PythonBrain[] = [];
  private waterFx: RainforestWaterFx;
  private chase: ChaseCoordinator = {
    active: false,
    phase: 'stalk',
    timer: 0,
    cooldown: 5.5, // Brief calm period before the first tiger wades across the shallow forest pond
    endingStyle: 0,
    tiger: null,
    deer: null,
    feedOffsetX: 0.86,
    feedOffsetZ: 0,
  };
  private coordRand = makeSeededRand(7419);

  constructor(obstacles: WildlifeObstacle[], trees: ClimbableTreeTarget[], lowPower = false) {
    this.obstacles = obstacles;
    this.trees = trees;
    this.waterFx = new RainforestWaterFx(lowPower);
    this.fxGroup.add(this.waterFx.group);
  }

  public registerActor(actor: RainforestActorRef, indexInSpecies: number): void {
    const seed =
      (actor.modelType === 'harimau' ? 1103 : actor.modelType === 'rusa' ? 3217 : 5849) +
      indexInSpecies * 313;
    const rand = makeSeededRand(seed);

    if (actor.modelType === 'harimau') {
      // Tigers reside calmly spread across the entire North/Far bank across the forest river (signedSide <= -3.2)
      const sectorAng = -Math.PI * 0.85 + (indexInSpecies % 4) * 0.62;
      const startSpot = this.pickHabitatSpot(
        rand,
        0,
        0,
        0,
        0,
        5.0,
        22.0,
        actor.bodyRadius + 0.45,
        'tiger',
        sectorAng,
      );
      actor.posX = startSpot.x;
      actor.posZ = startSpot.z;
      const dest = this.pickHabitatSpot(
        rand,
        startSpot.x,
        startSpot.z,
        startSpot.x,
        startSpot.z,
        8.5,
        22.5,
        actor.bodyRadius + 0.45,
        'tiger',
      );
      actor.headingY = Math.atan2(-(dest.z - startSpot.z), dest.x - startSpot.x);

      const initialState: TigerState = indexInSpecies === 0 ? 'roaming' : 'idle_observe';
      const walkCruiseSpeed = randRange(rand, 0.96, 1.20) * actor.baseScale;
      const stalkSpeed = randRange(rand, 0.54, 0.68) * actor.baseScale;
      const runCruiseSpeed = randRange(rand, 3.85, 4.35) * actor.baseScale;
      const initialSpeed = initialState === 'roaming' ? walkCruiseSpeed : 0;

      let tigerShadowMesh: THREE.Mesh | null = null;
      for (let c = 0; c < actor.group.children.length; c++) {
        const child = actor.group.children[c];
        if ((child as THREE.Mesh).isMesh && child !== actor.parts?.body) {
          tigerShadowMesh = child as THREE.Mesh;
          break;
        }
      }

      const brain: TigerBrain = {
        kind: 'harimau',
        actor,
        rand,
        state: initialState,
        stateTimer: initialState === 'roaming' ? randRange(rand, 9, 15) : randRange(rand, 2.5, 5.0),
        destX: dest.x,
        destZ: dest.z,
        prevDestX: startSpot.x,
        prevDestZ: startSpot.z,
        currentSpeed: initialSpeed,
        walkCruiseSpeed,
        stalkSpeed,
        runCruiseSpeed,
        wanderPhase: rand() * Math.PI * 2,
        wanderFreq: randRange(rand, 0.28, 0.46),
        restDropY: 0,
        gaitPhase: rand() * Math.PI * 2,
        lookTargetX: dest.x,
        lookTargetZ: dest.z,
        hasLookTarget: false,
        weights: {
          walk: initialState === 'roaming' ? 1 : 0,
          run: 0,
          stalk: 0,
          idle: initialState === 'idle_observe' ? 1 : 0,
          graze: 0,
          rest: 0,
          pounce: 0,
          feed: 0,
          collapsed: 0,
        },
        stuckTimer: 0,
        lastCheckX: startSpot.x,
        lastCheckZ: startSpot.z,
        prevPosX: startSpot.x,
        prevPosZ: startSpot.z,
        actualSpeed: initialSpeed,
        chaseTarget: null,
        shadowMesh: tigerShadowMesh,
        shadowBaseScale: tigerShadowMesh ? tigerShadowMesh.scale.x : 0.95,
        wadeDepth: 0,
        wadeFactor: 0,
        pawWaterActive: [false, false, false, false],
        pawRippleTimer: [0, 0, 0, 0],
        prevPawSine: [0, 0, 0, 0],
        bodyWakeTimer: 0,
      };
      // Match initial clip weights & timeScales immediately from frame 0 so standing tigers never slide
      if (actor.mixer && actor.actions) {
        actor.mixer.timeScale = 1.0;
        const sc = Math.max(0.25, actor.baseScale);
        if (actor.actions.walk) {
          actor.actions.walk.setEffectiveWeight(brain.weights.walk);
          actor.actions.walk.timeScale = THREE.MathUtils.clamp(initialSpeed / (1.06 * sc), 0, 1.65);
        }
        if (actor.actions.idle) {
          actor.actions.idle.setEffectiveWeight(brain.weights.idle);
          actor.actions.idle.timeScale = 1.0;
        }
        if (actor.actions.stalk) {
          actor.actions.stalk.setEffectiveWeight(0);
          actor.actions.stalk.timeScale = 0;
        }
        if (actor.actions.run) {
          actor.actions.run.setEffectiveWeight(0);
          actor.actions.run.timeScale = 0;
        }
        if (actor.actions.rest) {
          actor.actions.rest.setEffectiveWeight(0);
          actor.actions.rest.timeScale = 1.0;
        }
        if (actor.actions.pounce) {
          actor.actions.pounce.setEffectiveWeight(0);
          actor.actions.pounce.timeScale = 1.0;
        }
        if (actor.actions.feed) {
          actor.actions.feed.setEffectiveWeight(0);
          actor.actions.feed.timeScale = 1.0;
        }
      }
      this.tigers.push(brain);
      return;
    }

    if (actor.modelType === 'rusa') {
      // Organize rainforest deer into 3 natural family herds across distinct sunlit clearings
      // on the South/Near Deer bank (West glade, Central meadow, East clearing)
      const herdCount = 3;
      const herdId = indexInSpecies % herdCount;
      const memberRank = Math.floor(indexInSpecies / herdCount);
      const isLeader = memberRank === 0;
      const herdLeader = !isLeader
        ? this.deer.find((d) => d.herdId === herdId && d.isLeader) ?? null
        : null;

      // Distinct sunlit clearing angles across the broad South Deer bank
      const herdClearingAngles = [0.42, 1.38, 2.34];
      const startSpot = herdLeader
        ? this.pickSpotNearPoint(
            rand,
            herdLeader.actor.posX,
            herdLeader.actor.posZ,
            2.1,
            5.0,
            actor.bodyRadius + 0.35,
            'deer',
          )
        : this.pickHabitatSpot(
            rand,
            0,
            0,
            0,
            0,
            5.2,
            19.5,
            actor.bodyRadius + 0.35,
            'deer',
            herdClearingAngles[herdId],
          );

      actor.posX = startSpot.x;
      actor.posZ = startSpot.z;
      const dest = herdLeader
        ? this.pickSpotNearPoint(
            rand,
            herdLeader.destX,
            herdLeader.destZ,
            2.0,
            5.2,
            actor.bodyRadius + 0.35,
            'deer',
          )
        : this.pickHabitatSpot(
            rand,
            startSpot.x,
            startSpot.z,
            startSpot.x,
            startSpot.z,
            7.5,
            21.5,
            actor.bodyRadius + 0.35,
            'deer',
            herdClearingAngles[herdId],
          );
      actor.headingY = Math.atan2(-(dest.z - startSpot.z), dest.x - startSpot.x);

      // Rich staggered herd life immediately on entry: grazing clusters, sentinels scanning, calm resting, gentle strolling
      const statePool: DeerState[] = [
        'grazing',
        'grazing',
        'roaming',
        'idle_look',
        'grazing',
        'resting',
        'roaming',
        'grazing',
        'idle_look',
        'roaming',
      ];
      const initialState = statePool[indexInSpecies % statePool.length];

      let deerShadowMesh: THREE.Mesh | null = null;
      for (let c = 0; c < actor.group.children.length; c++) {
        const child = actor.group.children[c];
        if ((child as THREE.Mesh).isMesh && child !== actor.parts?.body) {
          deerShadowMesh = child as THREE.Mesh;
          break;
        }
      }

      const brain: DeerBrain = {
        kind: 'rusa',
        actor,
        rand,
        state: initialState,
        stateTimer:
          initialState === 'grazing'
            ? randRange(rand, 6.5, 13.0)
            : initialState === 'resting'
              ? randRange(rand, 6.0, 11.0)
              : initialState === 'idle_look'
                ? randRange(rand, 2.6, 5.2)
                : randRange(rand, 7.5, 14.0),
        destX: dest.x,
        destZ: dest.z,
        prevDestX: startSpot.x,
        prevDestZ: startSpot.z,
        currentSpeed: initialState === 'roaming' ? 0.85 : 0,
        walkCruiseSpeed: randRange(rand, 0.88, 1.14) * Math.max(0.86, actor.baseScale),
        runCruiseSpeed: randRange(rand, 2.62, 2.95) * Math.max(0.88, actor.baseScale),
        wanderPhase: rand() * Math.PI * 2,
        wanderFreq: randRange(rand, 0.34, 0.56),
        gaitPhase: rand() * Math.PI * 2,
        alertCooldown: randRange(rand, 3.0, 8.0),
        stimulusX: 0,
        stimulusZ: 0,
        hasStimulus: false,
        weights: {
          walk: initialState === 'roaming' ? 1 : 0,
          run: 0,
          stalk: 0,
          idle: initialState === 'idle_look' ? 1 : 0,
          graze: initialState === 'grazing' ? 1 : 0,
          rest: initialState === 'resting' ? 1 : 0,
          pounce: 0,
          feed: 0,
          collapsed: 0,
        },
        stuckTimer: 0,
        lastCheckX: startSpot.x,
        lastCheckZ: startSpot.z,
        pursuer: null,
        herdId,
        isLeader,
        shadowMesh: deerShadowMesh,
        shadowBaseScale: deerShadowMesh ? deerShadowMesh.scale.x : 0.72,
        wadeFactor: 0,
        waterRippleTimer: 0,
      };
      this.deer.push(brain);
      return;
    }

    if (actor.modelType === 'ular') {
      const rings = actor.parts?.pythonRig?.rings ?? 36;
      // Locate contact shadow child so we can softly hide it while the python is climbing up a tree
      let contactShadowObj: THREE.Object3D | null = null;
      for (let c = 0; c < actor.group.children.length; c++) {
        const child = actor.group.children[c];
        if ((child as THREE.Mesh).isMesh && child !== actor.parts?.body) {
          contactShadowObj = child;
          break;
        }
      }

      const pySectorAng = (indexInSpecies * 2.15) % (Math.PI * 2);
      const startSpot = this.pickHabitatSpot(rand, 0, 0, 0, 0, 5.0, 21.8, 0.9, 'any', pySectorAng);
      const dest = this.pickHabitatSpot(
        rand,
        startSpot.x,
        startSpot.z,
        startSpot.x,
        startSpot.z,
        9.0,
        22.0,
        0.9,
      );
      const heading = Math.atan2(-(dest.z - startSpot.z), dest.x - startSpot.x);
      const startY = groundHeightAt('hutan', startSpot.x, startSpot.z) + 0.08;

      const brain: PythonBrain = {
        kind: 'ular',
        actor,
        rand,
        state: 'ground_crawl',
        stateTimer: randRange(rand, 8, 15),
        headX: startSpot.x,
        headY: startY,
        headZ: startSpot.z,
        headingY: heading,
        destX: dest.x,
        destZ: dest.z,
        prevDestX: startSpot.x,
        prevDestZ: startSpot.z,
        currentSpeed: 0.42,
        crawlSpeed: randRange(rand, 0.40, 0.54),
        wavePhase: rand() * Math.PI * 2,
        waveAmpBlend: 1,
        breathePhase: rand() * Math.PI * 2,
        wanderPhase: rand() * Math.PI * 2,
        targetTreeIdx: -1,
        targetBranchIdx: -1,
        trunkU: 0.04,
        targetTrunkU: 0.56,
        spiralAngle: rand() * Math.PI * 2,
        spiralDir: indexInSpecies % 2 === 0 ? 1 : -1,
        branchT: 0,
        branchReturning: false,
        climbCooldown: indexInSpecies === 0 ? 0 : randRange(rand, 6, 14),
        trailCount: 0,
        trailX: new Float32Array(PYTHON_TRAIL_CAP),
        trailY: new Float32Array(PYTHON_TRAIL_CAP),
        trailZ: new Float32Array(PYTHON_TRAIL_CAP),
        trailUpX: new Float32Array(PYTHON_TRAIL_CAP),
        trailUpY: new Float32Array(PYTHON_TRAIL_CAP),
        trailUpZ: new Float32Array(PYTHON_TRAIL_CAP),
        trailOnTree: new Uint8Array(PYTHON_TRAIL_CAP),
        ringPos: new Float32Array(rings * 3),
        ringUp: new Float32Array(rings * 3),
        contactShadowObj,
      };

      // Pre-warm python #0 gracefully climbing & wrapping a scenic foreground tree so arboreal behavior is visible early!
      const scenicTreeIdx = indexInSpecies === 0 ? this.findScenicClimbableTree(8.2, 6.8) : -1;
      if (scenicTreeIdx >= 0) {
        this.prewarmPythonOnTree(brain, scenicTreeIdx);
      } else {
        this.prewarmPythonOnGround(brain);
      }

      actor.posX = brain.headX;
      actor.posZ = brain.headZ;
      actor.headingY = brain.headingY;
      this.pythons.push(brain);
    }
  }

  /**
   * Samples a dry, unobstructed destination across the Sumatran rainforest floor
   * while respecting territorial riverbank separation across the water channel
   * ('tiger': North/Far bank, 'deer': South/Near bank, 'any': full forest).
   */
  private pickHabitatSpot(
    rand: () => number,
    currX: number,
    currZ: number,
    prevX: number,
    prevZ: number,
    minDistFromCurr: number,
    maxRadius: number,
    clearance: number,
    territorySide: 'tiger' | 'deer' | 'any' = 'any',
    preferredAngle?: number,
  ): { x: number; z: number } {
    let bestX = territorySide === 'tiger' ? -7.5 : 8.5;
    let bestZ = territorySide === 'tiger' ? -10.5 : 11.5;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 64; attempt++) {
      const a =
        preferredAngle !== undefined && attempt < 28
          ? preferredAngle + (rand() - 0.5) * 1.15
          : rand() * Math.PI * 2;
      const rad = 4.2 + Math.sqrt(rand()) * Math.max(2.0, maxRadius - 4.2);
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;

      const side = rainforestRiverSignedSide(x, z);
      if (territorySide === 'tiger' && side > -3.2) continue;
      if (territorySide === 'deer' && side < 3.2) continue;
      if (territorySide === 'any' && Math.abs(side) < 2.6) continue;

      const h = groundHeightAt('hutan', x, z);
      if (h < 0.14) continue; // stay strictly on dry mossy forest floor outside river channel

      if (this.isNearObstacle(x, z, clearance)) continue;

      const dCurr = Math.hypot(x - currX, z - currZ);
      const dPrev = Math.hypot(x - prevX, z - prevZ);
      if (dCurr >= minDistFromCurr && dPrev >= minDistFromCurr * 0.65) {
        return { x, z };
      }

      const score = dCurr + dPrev * 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestX = x;
        bestZ = z;
      }
    }

    return { x: bestX, z: bestZ };
  }

  /**
   * Picks a valid dry habitat spot clustered naturally around a family-herd anchor point,
   * preserving personal spacing from other deer and obstacle clearance.
   */
  private pickSpotNearPoint(
    rand: () => number,
    anchorX: number,
    anchorZ: number,
    minDist: number,
    maxDist: number,
    clearance: number,
    territorySide: 'tiger' | 'deer' | 'any' = 'deer',
  ): { x: number; z: number } {
    for (let attempt = 0; attempt < 36; attempt++) {
      const ang = rand() * Math.PI * 2;
      const dist = minDist + Math.sqrt(rand()) * Math.max(0.5, maxDist - minDist);
      const x = anchorX + Math.cos(ang) * dist;
      const z = anchorZ + Math.sin(ang) * dist;
      if (Math.hypot(x, z) > 22.0) continue;

      const side = rainforestRiverSignedSide(x, z);
      if (territorySide === 'deer' && side < 3.2) continue;
      if (territorySide === 'tiger' && side > -3.2) continue;
      if (groundHeightAt('hutan', x, z) < 0.14) continue;
      if (this.isNearObstacle(x, z, clearance)) continue;

      let crowded = false;
      for (let d = 0; d < this.deer.length; d++) {
        const other = this.deer[d].actor;
        if (Math.hypot(x - other.posX, z - other.posZ) < 1.85) {
          crowded = true;
          break;
        }
      }
      if (!crowded) return { x, z };
    }
    return this.pickHabitatSpot(rand, anchorX, anchorZ, anchorX, anchorZ, 4.0, 21.0, clearance, territorySide);
  }

  /**
   * Unit vector pointing deeper into the specified dry riverbank ('tiger' or 'deer') away from the river centerline.
   */
  private getTerritoryBankPush(x: number, side: 'tiger' | 'deer'): { x: number; z: number } {
    const gx = 0.35 - 0.36 * Math.cos(x * 0.2);
    const gz = 1.0;
    const len = Math.hypot(gx, gz) || 1;
    const sign = side === 'deer' ? 1 : -1;
    return { x: (gx / len) * sign, z: (gz / len) * sign };
  }

  private isNearObstacle(x: number, z: number, clearance: number): boolean {
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const dx = x - o.x;
      const dz = z - o.z;
      const minD = o.radius + clearance;
      if (dx * dx + dz * dz < minD * minD) return true;
    }
    return false;
  }

  private isDryForestPoint(x: number, z: number): boolean {
    if (Math.hypot(x, z) > 17.2) return false;
    return groundHeightAt('hutan', x, z) >= 0.12;
  }

  private getDryUphillVector(x: number, z: number): { x: number; z: number } {
    const gx = groundHeightAt('hutan', x + 0.65, z) - groundHeightAt('hutan', x - 0.65, z);
    const gz = groundHeightAt('hutan', x, z + 0.65) - groundHeightAt('hutan', x, z - 0.65);
    const len = Math.hypot(gx, gz);
    if (len > 0.001) return { x: gx / len, z: gz / len };
    return { x: 0.7, z: 0.7 };
  }

  private findScenicClimbableTree(prefX: number, prefZ: number): number {
    if (this.trees.length === 0) return -1;
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.trees.length; i++) {
      const tr = this.trees[i];
      if (tr.height < 6.5 || tr.baseRadius < 0.24) continue;
      if (groundHeightAt('hutan', tr.x, tr.z) < 0.1) continue;
      const d = Math.hypot(tr.x - prefX, tr.z - prefZ);
      if (d < bestDist && Math.hypot(tr.x, tr.z) < 18.6) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private pickClimbableTreeForPython(py: PythonBrain): number {
    if (this.trees.length === 0) return -1;
    const occupied = new Set<number>();
    for (let i = 0; i < this.pythons.length; i++) {
      const other = this.pythons[i];
      if (other !== py && other.targetTreeIdx >= 0) occupied.add(other.targetTreeIdx);
    }

    const candidates: number[] = [];
    for (let i = 0; i < this.trees.length; i++) {
      if (occupied.has(i) || i === py.targetTreeIdx) continue;
      const tr = this.trees[i];
      if (tr.height < 6.4) continue;
      if (groundHeightAt('hutan', tr.x, tr.z) < 0.08) continue;
      const d = Math.hypot(tr.x - py.headX, tr.z - py.headZ);
      if (d > 2.2 && d < 18.5 && Math.hypot(tr.x, tr.z) < 18.8) {
        candidates.push(i);
      }
    }
    if (candidates.length === 0) return -1;
    return candidates[Math.floor(py.rand() * candidates.length)];
  }

  private prewarmPythonOnGround(py: PythonBrain): void {
    const fwdX = Math.cos(py.headingY);
    const fwdZ = -Math.sin(py.headingY);
    py.trailCount = PYTHON_TRAIL_CAP;
    for (let i = 0; i < PYTHON_TRAIL_CAP; i++) {
      const distBack = i * PYTHON_TRAIL_STEP;
      const px = py.headX - fwdX * distBack;
      const pz = py.headZ - fwdZ * distBack;
      const pyGround = groundHeightAt('hutan', px, pz) + 0.095;
      py.trailX[i] = px;
      py.trailY[i] = pyGround;
      py.trailZ[i] = pz;
      py.trailUpX[i] = 0;
      py.trailUpY[i] = 1;
      py.trailUpZ[i] = 0;
      py.trailOnTree[i] = 0;
    }
  }

  private prewarmPythonOnTree(py: PythonBrain, treeIdx: number): void {
    const tree = this.trees[treeIdx];
    py.targetTreeIdx = treeIdx;
    py.state = 'climbing_up';
    py.trunkU = 0.34;
    py.targetTrunkU = randRange(py.rand, 0.54, 0.68);
    py.spiralAngle = py.rand() * Math.PI * 2;
    py.spiralDir = 1;
    py.stateTimer = randRange(py.rand, 10, 16);
    py.waveAmpBlend = 0;

    const snakeOffset = 0.115 * py.actor.baseScale;
    const pos = new THREE.Vector3();
    const norm = new THREE.Vector3();
    py.trailCount = PYTHON_TRAIL_CAP;

    // Back-trace smooth helical spiral down the trunk and onto the mossy root floor
    let u = py.trunkU;
    let ang = py.spiralAngle;
    const duPerStep = PYTHON_TRAIL_STEP / Math.max(4.5, tree.height * 1.45);
    const dAngPerStep = PYTHON_TRAIL_STEP / Math.max(0.32, tree.baseRadius * 1.15);

    for (let i = 0; i < PYTHON_TRAIL_CAP; i++) {
      if (u >= 0.04) {
        evaluateTreeWrapPoint(tree, u, ang, snakeOffset, pos, norm);
        py.trailX[i] = pos.x;
        py.trailY[i] = pos.y;
        py.trailZ[i] = pos.z;
        py.trailUpX[i] = norm.x;
        py.trailUpY[i] = norm.y;
        py.trailUpZ[i] = norm.z;
        py.trailOnTree[i] = 1;
        u -= duPerStep;
        ang -= dAngPerStep * py.spiralDir;
      } else {
        // Extend tail smoothly outward along mossy forest floor from trunk root flare
        const prevX = i > 0 ? py.trailX[i - 1] : tree.x;
        const prevZ = i > 0 ? py.trailZ[i - 1] : tree.z;
        const outDirX = Math.cos(ang);
        const outDirZ = Math.sin(ang);
        const gx = prevX + outDirX * PYTHON_TRAIL_STEP;
        const gz = prevZ + outDirZ * PYTHON_TRAIL_STEP;
        py.trailX[i] = gx;
        py.trailY[i] = groundHeightAt('hutan', gx, gz) + 0.095;
        py.trailZ[i] = gz;
        py.trailUpX[i] = 0;
        py.trailUpY[i] = 1;
        py.trailUpZ[i] = 0;
        py.trailOnTree[i] = 0;
      }
    }

    py.headX = py.trailX[0];
    py.headY = py.trailY[0];
    py.headZ = py.trailZ[0];
  }

  private pushPythonTrailHead(
    py: PythonBrain,
    x: number,
    y: number,
    z: number,
    upX: number,
    upY: number,
    upZ: number,
    onTree: number,
  ): void {
    if (py.trailCount === 0) {
      py.trailX[0] = x;
      py.trailY[0] = y;
      py.trailZ[0] = z;
      py.trailUpX[0] = upX;
      py.trailUpY[0] = upY;
      py.trailUpZ[0] = upZ;
      py.trailOnTree[0] = onTree;
      py.trailCount = 1;
      return;
    }

    const dx = x - py.trailX[0];
    const dy = y - py.trailY[0];
    const dz = z - py.trailZ[0];
    const dist = Math.hypot(dx, dy, dz);
    if (dist < PYTHON_TRAIL_STEP * 0.45) {
      // Gently refine head sample in-place without stalling small motion
      py.trailX[0] = x;
      py.trailY[0] = y;
      py.trailZ[0] = z;
      py.trailUpX[0] = upX;
      py.trailUpY[0] = upY;
      py.trailUpZ[0] = upZ;
      py.trailOnTree[0] = onTree;
      return;
    }

    const subSteps = Math.min(4, Math.max(1, Math.floor(dist / PYTHON_TRAIL_STEP)));
    const startX = py.trailX[0];
    const startY = py.trailY[0];
    const startZ = py.trailZ[0];
    const startUx = py.trailUpX[0];
    const startUy = py.trailUpY[0];
    const startUz = py.trailUpZ[0];

    for (let st = 1; st <= subSteps; st++) {
      const f = st / subSteps;
      const limit = Math.min(py.trailCount, PYTHON_TRAIL_CAP - 1);
      for (let k = limit; k >= 1; k--) {
        py.trailX[k] = py.trailX[k - 1];
        py.trailY[k] = py.trailY[k - 1];
        py.trailZ[k] = py.trailZ[k - 1];
        py.trailUpX[k] = py.trailUpX[k - 1];
        py.trailUpY[k] = py.trailUpY[k - 1];
        py.trailUpZ[k] = py.trailUpZ[k - 1];
        py.trailOnTree[k] = py.trailOnTree[k - 1];
      }
      if (py.trailCount < PYTHON_TRAIL_CAP) py.trailCount++;

      py.trailX[0] = THREE.MathUtils.lerp(startX, x, f);
      py.trailY[0] = THREE.MathUtils.lerp(startY, y, f);
      py.trailZ[0] = THREE.MathUtils.lerp(startZ, z, f);
      const ux = THREE.MathUtils.lerp(startUx, upX, f);
      const uy = THREE.MathUtils.lerp(startUy, upY, f);
      const uz = THREE.MathUtils.lerp(startUz, upZ, f);
      const uLen = Math.hypot(ux, uy, uz) || 1;
      py.trailUpX[0] = ux / uLen;
      py.trailUpY[0] = uy / uLen;
      py.trailUpZ[0] = uz / uLen;
      py.trailOnTree[0] = onTree;
    }
  }

  /**
   * Main per-frame update for all Sumatran Rainforest wildlife (`harimau`, `rusa`, `ular`).
   */
  public update(t: number, dt: number, surgeSpeedBoost: number): void {
    // 1. Update event-based non-contact Tiger <-> Deer chase coordinator
    this.updateChaseCoordinator(dt);

    // 2. Update Sumatran Tigers
    for (let i = 0; i < this.tigers.length; i++) {
      this.updateTiger(this.tigers[i], t, dt, surgeSpeedBoost);
    }

    // 3. Update Sumatran Deer
    for (let i = 0; i < this.deer.length; i++) {
      this.updateDeer(this.deer[i], t, dt, surgeSpeedBoost);
    }

    // 4. Soft non-clipping separation among visible quadrupeds (non-contact, never jittery)
    this.resolveQuadrupedSafety(dt);

    // 5. Apply final grounded transforms, slope pitch, turning bank, & clip/fallback animation
    for (let i = 0; i < this.tigers.length; i++) {
      this.applyQuadrupedTransform(this.tigers[i], t, dt);
    }
    for (let i = 0; i < this.deer.length; i++) {
      this.applyQuadrupedTransform(this.deer[i], t, dt);
    }

    // 6. Update Giant Reticulated Pythons (world-space 3D trail & arboreal tree climbing/wrapping)
    for (let i = 0; i < this.pythons.length; i++) {
      this.updatePython(this.pythons[i], t, dt);
    }

    // 7. Advance shallow-water ripples, leg-collar wake, and splash droplets
    this.waterFx.update(dt, rainforestWaterSurfaceY(t));
  }

  /**
   * Returns true and writes the midpoint of an active hunt / pounce / feeding interaction into `out`,
   * allowing the camera tree-occlusion system to keep trees see-through around the action.
   */
  public getActiveHuntFocus(out: THREE.Vector3): boolean {
    if (!this.chase.active || !this.chase.tiger || !this.chase.deer) return false;
    const t = this.chase.tiger.actor;
    const d = this.chase.deer.actor;
    if (!t.group.visible || !d.group.visible) return false;
    const mx = (t.posX + d.posX) * 0.5;
    const mz = (t.posZ + d.posZ) * 0.5;
    out.set(mx, groundHeightAt('hutan', mx, mz) + 1.0, mz);
    return true;
  }

  // ===========================================================================
  // EVENT-BASED NATURAL PREDATOR-PREY HUNT, CAPTURE & FEEDING COORDINATOR
  // ===========================================================================

  private isTigerAllowedAcrossWater(tb: TigerBrain): boolean {
    return (
      tb.state === 'slow_stalk' ||
      tb.state === 'chasing' ||
      tb.state === 'pouncing' ||
      tb.state === 'feeding' ||
      tb.state === 'returning_home'
    );
  }

  private updateChaseCoordinator(dt: number): void {
    const c = this.chase;

    if (c.active) {
      const tiger = c.tiger;
      const deer = c.deer;
      if (
        !tiger ||
        !deer ||
        !tiger.actor.active ||
        !deer.actor.active ||
        !tiger.actor.group.visible ||
        !deer.actor.group.visible
      ) {
        this.endChaseEvent(false);
        return;
      }

      c.timer -= dt;
      const dist = Math.hypot(deer.actor.posX - tiger.actor.posX, deer.actor.posZ - tiger.actor.posZ);

      if (c.phase === 'stalk') {
        // Hunting tiger crosses the water low and silently toward the target deer on the opposite bank
        tiger.destX = deer.actor.posX;
        tiger.destZ = deer.actor.posZ;
        if (dist <= 7.8 || c.timer <= 0) {
          c.phase = 'alert';
          c.timer = randRange(this.coordRand, 0.85, 1.25);

          // Target deer snaps alert toward approaching tiger
          deer.state = 'alert';
          deer.stateTimer = c.timer + 0.4;
          deer.stimulusX = tiger.actor.posX;
          deer.stimulusZ = tiger.actor.posZ;
          deer.hasStimulus = true;
          deer.pursuer = tiger;

          // Nearby herd mates briefly alert too for authentic herd reaction
          for (let j = 0; j < this.deer.length; j++) {
            const mate = this.deer[j];
            if (mate === deer || !mate.actor.active || mate.state === 'collapsed' || mate.state === 'respawning') continue;
            if (Math.hypot(mate.actor.posX - deer.actor.posX, mate.actor.posZ - deer.actor.posZ) < 6.5) {
              mate.state = 'alert';
              mate.stateTimer = randRange(mate.rand, 1.6, 3.0);
              mate.stimulusX = tiger.actor.posX;
              mate.stimulusZ = tiger.actor.posZ;
              mate.hasStimulus = true;
            }
          }
        }
      } else if (c.phase === 'alert') {
        tiger.destX = deer.actor.posX;
        tiger.destZ = deer.actor.posZ;
        if (c.timer <= 0) {
          // Explosive chase across the clearing!
          c.phase = 'chase';
          c.timer = randRange(this.coordRand, 9.5, 14.0);
          deer.state = 'fleeing';
          deer.pursuer = tiger;
          this.pickDeerEscapeDestination(deer, tiger);
          tiger.state = 'chasing';
          tiger.chaseTarget = deer;
        }
      } else if (c.phase === 'chase') {
        // Tiger sprints faster than fleeing deer and captures it cleanly upon closing within strike distance!
        if (dist <= 1.95) {
          c.phase = 'pounce';
          c.timer = 0.72;

          // Compute natural side-flank feeding offset beside the fallen deer (so meshes never clip!)
          const deerFwdX = Math.cos(deer.actor.headingY);
          const deerFwdZ = -Math.sin(deer.actor.headingY);
          const flankX = -deerFwdZ;
          const flankZ = deerFwdX;
          // Stand on the side the tiger approached from
          const toTigerX = tiger.actor.posX - deer.actor.posX;
          const toTigerZ = tiger.actor.posZ - deer.actor.posZ;
          const sideSign = toTigerX * flankX + toTigerZ * flankZ >= 0 ? 1 : -1;
          const standoff = 0.88 * tiger.actor.currentScale;
          c.feedOffsetX = flankX * sideSign * standoff + deerFwdX * 0.16;
          c.feedOffsetZ = flankZ * sideSign * standoff + deerFwdZ * 0.16;

          tiger.state = 'pouncing';
          tiger.stateTimer = c.timer;
          if (tiger.actor.actions?.pounce) {
            tiger.actor.actions.pounce.reset().play();
          }

          deer.state = 'captured';
          deer.stateTimer = c.timer;
          deer.currentSpeed *= 0.35;
        } else if (c.timer <= 0) {
          this.endChaseEvent(false);
        }
      } else if (c.phase === 'pounce') {
        // Tiger completes pounce takedown onto deer -> deer collapses helplessly, tiger settles into natural feeding!
        if (c.timer <= 0) {
          c.phase = 'feeding';
          c.timer = randRange(this.coordRand, 10.5, 13.5);

          tiger.state = 'feeding';
          tiger.stateTimer = c.timer;
          tiger.currentSpeed = 0;
          if (tiger.actor.actions?.feed) {
            tiger.actor.actions.feed.reset().play();
          }

          deer.state = 'collapsed';
          deer.stateTimer = c.timer + 3.0;
          deer.currentSpeed = 0;
        }
      } else if (c.phase === 'feeding') {
        if (c.timer <= 0) {
          this.endChaseEvent(true);
        }
      }
      return;
    }

    // Cooldown between hunting events lets both separated groups relax visibly across the water
    c.cooldown -= dt;
    if (c.cooldown > 0) return;

    // Pick a calm/patrolling tiger on the Tiger bank and a relaxed deer on the opposite Deer bank
    let bestTiger: TigerBrain | null = null;
    let bestDeer: DeerBrain | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.tigers.length; i++) {
      const tb = this.tigers[i];
      if (!tb.actor.active || !tb.actor.group.visible) continue;
      if (tb.state === 'resting' || tb.state === 'returning_home' || tb.state === 'feeding' || tb.state === 'pouncing') continue;

      for (let j = 0; j < this.deer.length; j++) {
        const db = this.deer[j];
        if (!db.actor.active || !db.actor.group.visible) continue;
        if (db.state === 'fleeing' || db.state === 'captured' || db.state === 'collapsed' || db.state === 'respawning') continue;

        const d = Math.hypot(db.actor.posX - tb.actor.posX, db.actor.posZ - tb.actor.posZ);
        if (d >= 5.0 && d <= 24.0 && d < bestDist) {
          bestDist = d;
          bestTiger = tb;
          bestDeer = db;
        }
      }
    }

    if (bestTiger && bestDeer) {
      c.active = true;
      c.phase = 'stalk';
      c.timer = 9.5;
      c.endingStyle = Math.floor(this.coordRand() * 3) as 0 | 1 | 2;
      c.tiger = bestTiger;
      c.deer = bestDeer;

      // Hunting tiger lowers into stealthy stalk and crosses the water channel toward the deer bank
      bestTiger.state = 'slow_stalk';
      bestTiger.stateTimer = 10.5;
      bestTiger.destX = bestDeer.actor.posX;
      bestTiger.destZ = bestDeer.actor.posZ;
      bestTiger.chaseTarget = bestDeer;
    } else {
      c.cooldown = 5.0;
    }
  }

  private endChaseEvent(wasCaptured: boolean): void {
    const c = this.chase;
    const tiger = c.tiger;
    const deer = c.deer;

    if (deer) {
      deer.pursuer = null;
      if (wasCaptured) {
        // Keep deer collapsed briefly after tiger steps away, then gently respawn back in Deer Territory
        deer.state = 'respawning';
        deer.stateTimer = 3.2;
      } else {
        const safeSpot = this.pickHabitatSpot(
          deer.rand,
          deer.actor.posX,
          deer.actor.posZ,
          tiger ? tiger.actor.posX : deer.prevDestX,
          tiger ? tiger.actor.posZ : deer.prevDestZ,
          7.0,
          22.2,
          deer.actor.bodyRadius + 0.35,
          'deer',
        );
        deer.state = 'roaming';
        deer.stateTimer = randRange(deer.rand, 8.0, 14.0);
        deer.destX = safeSpot.x;
        deer.destZ = safeSpot.z;
        deer.alertCooldown = randRange(deer.rand, 8.0, 14.0);
      }
    }

    if (tiger) {
      tiger.chaseTarget = null;
      const homeSpot = this.pickHabitatSpot(
        tiger.rand,
        tiger.actor.posX,
        tiger.actor.posZ,
        deer ? deer.actor.posX : tiger.prevDestX,
        deer ? deer.actor.posZ : tiger.prevDestZ,
        8.0,
        22.0,
        tiger.actor.bodyRadius + 0.45,
        'tiger',
      );
      tiger.prevDestX = tiger.destX;
      tiger.prevDestZ = tiger.destZ;
      tiger.destX = homeSpot.x;
      tiger.destZ = homeSpot.z;

      // Brief proud observation pause after feeding, then walk calmly back across the water to Tiger Territory!
      tiger.state = 'post_chase_observe';
      tiger.stateTimer = wasCaptured ? randRange(tiger.rand, 2.2, 3.4) : randRange(tiger.rand, 2.8, 4.5);
      tiger.hasLookTarget = false;
    }

    c.active = false;
    c.tiger = null;
    c.deer = null;
    // Long, natural territorial interval across the water before the next hunt begins
    c.cooldown = randRange(this.coordRand, 28.0, 44.0);
  }

  private pickDeerEscapeDestination(deer: DeerBrain, pursuer: TigerBrain): void {
    const awayX = deer.actor.posX - pursuer.actor.posX;
    const awayZ = deer.actor.posZ - pursuer.actor.posZ;
    const awayAngle = Math.atan2(awayZ, awayX);

    let bestX = deer.destX;
    let bestZ = deer.destZ;
    let bestScore = -Infinity;

    // Flee dynamically across the open Deer bank (staying on dry Deer territory so the chase stays in view!)
    for (let attempt = 0; attempt < 30; attempt++) {
      const spread = (deer.rand() - 0.5) * 2.2;
      const ang = awayAngle + spread;
      const dist = randRange(deer.rand, 7.5, 15.5);
      const cx = deer.actor.posX + Math.cos(ang) * dist;
      const cz = deer.actor.posZ + Math.sin(ang) * dist;
      const r = Math.hypot(cx, cz);
      if (r > 22.4) continue;
      if (rainforestRiverSignedSide(cx, cz) < 3.0) continue;
      if (groundHeightAt('hutan', cx, cz) < 0.14) continue;
      if (this.isNearObstacle(cx, cz, deer.actor.bodyRadius + 0.55)) continue;

      const distFromTiger = Math.hypot(cx - pursuer.actor.posX, cz - pursuer.actor.posZ);
      const score = distFromTiger - Math.abs(spread) * 2.2;
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestZ = cz;
      }
    }

    if (bestScore > -Infinity) {
      deer.destX = bestX;
      deer.destZ = bestZ;
    } else {
      const fallback = this.pickHabitatSpot(
        deer.rand,
        deer.actor.posX,
        deer.actor.posZ,
        pursuer.actor.posX,
        pursuer.actor.posZ,
        8.0,
        22.0,
        deer.actor.bodyRadius + 0.45,
        'deer',
      );
      deer.destX = fallback.x;
      deer.destZ = fallback.z;
    }
  }

  // ===========================================================================
  // SUMATRAN TIGER BEHAVIOR STATE MACHINE & STEERING
  // ===========================================================================

  private updateTiger(tb: TigerBrain, t: number, dt: number, surgeSpeedBoost: number): void {
    const actor = tb.actor;
    const targetS = actor.active ? actor.baseScale : 0.0001;
    actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 5.0, dt);
    actor.group.visible = actor.currentScale > 0.02;
    if (!actor.group.visible) return;
    actor.group.scale.setScalar(actor.currentScale);

    // Snapshot pre-step position so actual post-collision ground speed can be measured 1:1
    tb.prevPosX = actor.posX;
    tb.prevPosZ = actor.posZ;

    tb.stateTimer -= dt;
    const distToDest = Math.hypot(tb.destX - actor.posX, tb.destZ - actor.posZ);

    // State transitions (strict territorial separation across the water except for the active hunter)
    if (tb.state === 'chasing') {
      const prey = tb.chaseTarget;
      if (!prey || !prey.actor.active) {
        tb.state = 'post_chase_observe';
        tb.stateTimer = randRange(tb.rand, 2.5, 4.0);
        tb.chaseTarget = null;
      } else {
        // Direct athletic pursuit lead slightly ahead of fleeing deer to close in for capture
        const preyFwdX = Math.cos(prey.actor.headingY);
        const preyFwdZ = -Math.sin(prey.actor.headingY);
        tb.destX = prey.actor.posX + preyFwdX * 0.45;
        tb.destZ = prey.actor.posZ + preyFwdZ * 0.45;
      }
    } else if (tb.state === 'pouncing' || tb.state === 'feeding') {
      // Managed by ChaseCoordinator; position locks cleanly alongside fallen deer flank below
    } else if (tb.state === 'returning_home') {
      const side = rainforestRiverSignedSide(actor.posX, actor.posZ);
      if (side <= -3.4 && (distToDest < 2.2 || tb.stateTimer <= 0)) {
        tb.state = tb.rand() < 0.5 ? 'resting' : 'roaming';
        tb.stateTimer = tb.state === 'resting' ? randRange(tb.rand, 8.5, 14.0) : randRange(tb.rand, 9.0, 15.0);
        if (tb.state === 'roaming') this.assignNewTigerDestination(tb);
      } else if (distToDest < 1.5 && side > -3.4) {
        this.assignNewTigerDestination(tb);
      }
    } else if (tb.state === 'roaming') {
      // Calm tigers explore strictly within Tiger Territory on the far side of the water
      if (distToDest < 1.65 || tb.stateTimer <= 0) {
        const roll = tb.rand();
        if (roll < 0.34) {
          tb.state = 'idle_observe';
          tb.stateTimer = randRange(tb.rand, 2.8, 5.8);
          tb.hasLookTarget = false;
        } else if (roll < 0.56) {
          tb.state = 'resting';
          tb.stateTimer = randRange(tb.rand, 9.0, 16.0);
          tb.hasLookTarget = false;
        } else {
          this.assignNewTigerDestination(tb);
          tb.stateTimer = randRange(tb.rand, 10.0, 18.0);
        }
      }
    } else if (tb.state === 'slow_stalk') {
      if (this.chase.active && this.chase.tiger === tb && this.chase.deer) {
        tb.destX = this.chase.deer.actor.posX;
        tb.destZ = this.chase.deer.actor.posZ;
      } else if (tb.stateTimer <= 0 || distToDest < 3.4) {
        if (rainforestRiverSignedSide(actor.posX, actor.posZ) > -3.0) {
          tb.state = 'returning_home';
          this.assignNewTigerDestination(tb);
          tb.stateTimer = 18.0;
        } else {
          tb.state = tb.rand() < 0.55 ? 'idle_observe' : 'roaming';
          tb.stateTimer = tb.state === 'idle_observe' ? randRange(tb.rand, 2.5, 4.8) : randRange(tb.rand, 9.0, 15.0);
          if (tb.state === 'roaming') this.assignNewTigerDestination(tb);
        }
      }
    } else if (tb.state === 'idle_observe' || tb.state === 'post_chase_observe') {
      if (tb.stateTimer <= 0) {
        const side = rainforestRiverSignedSide(actor.posX, actor.posZ);
        if (tb.state === 'post_chase_observe' && side > -3.0) {
          // After finishing the hunt/meal, walk calmly back across the water to Tiger Territory!
          tb.state = 'returning_home';
          this.assignNewTigerDestination(tb);
          tb.stateTimer = 20.0;
        } else {
          const roll = tb.rand();
          if (tb.state === 'idle_observe' && roll < 0.28) {
            tb.state = 'resting';
            tb.stateTimer = randRange(tb.rand, 8.5, 15.0);
          } else {
            tb.state = 'roaming';
            this.assignNewTigerDestination(tb);
            tb.stateTimer = randRange(tb.rand, 10.0, 17.0);
          }
        }
        tb.hasLookTarget = false;
      }
    } else if (tb.state === 'resting') {
      if (tb.stateTimer <= 0) {
        tb.state = 'idle_observe';
        tb.stateTimer = randRange(tb.rand, 2.2, 3.8);
      }
    }

    // Track shallow-water depth & apply realistic hydrodynamic water drag while wading
    const waterY = rainforestWaterSurfaceY(t);
    const tigerGroundY = groundHeightAt('hutan', actor.posX, actor.posZ);
    const rawWadeDepth = Math.max(0, waterY - tigerGroundY);
    tb.wadeDepth = THREE.MathUtils.damp(tb.wadeDepth, rawWadeDepth, 6.5, dt);
    tb.wadeFactor = THREE.MathUtils.clamp(tb.wadeDepth / 0.22, 0, 1);

    // Target locomotion speed
    let targetSpeed = 0;
    if (tb.state === 'roaming') {
      const arrivalEase = THREE.MathUtils.clamp(distToDest / 2.5, 0.35, 1.0);
      targetSpeed = tb.walkCruiseSpeed * arrivalEase;
    } else if (tb.state === 'returning_home') {
      targetSpeed = tb.walkCruiseSpeed * 1.08;
    } else if (tb.state === 'slow_stalk') {
      const stalkEase = THREE.MathUtils.clamp((distToDest - 2.0) / 3.0, 0.28, 1.0);
      targetSpeed = tb.stalkSpeed * stalkEase;
    } else if (tb.state === 'chasing') {
      const prey = tb.chaseTarget;
      // Sustain an athletic burst slightly faster than fleeing deer so capture completes naturally
      const catchSpeed = prey ? prey.runCruiseSpeed * 1.34 : tb.runCruiseSpeed * 1.18;
      targetSpeed = Math.max(tb.runCruiseSpeed * 1.18, catchSpeed) * surgeSpeedBoost;
    }

    // Fluid water drag slows footsteps slightly when wading through shallow forest stream/pond
    if (tb.wadeFactor > 0.02) {
      const waterDrag = 1 - tb.wadeFactor * (tb.state === 'chasing' ? 0.12 : 0.24);
      targetSpeed *= waterDrag;
    }

    const accelLambda =
      targetSpeed === 0 ? 8.5 : tb.state === 'chasing' ? 5.2 : 3.2;
    tb.currentSpeed = THREE.MathUtils.damp(tb.currentSpeed, targetSpeed, accelLambda, dt);
    if (targetSpeed === 0 && tb.currentSpeed < 0.06) {
      tb.currentSpeed = 0;
    }

    // Special grounded choreography for pounce takedown & stationary crouched feeding beside fallen deer
    const activePrey = this.chase.active && this.chase.tiger === tb ? this.chase.deer : null;
    if ((tb.state === 'pouncing' || tb.state === 'feeding') && activePrey) {
      const goalX = activePrey.actor.posX + this.chase.feedOffsetX;
      const goalZ = activePrey.actor.posZ + this.chase.feedOffsetZ;
      const posLambda = tb.state === 'pouncing' ? 6.5 : 5.5;
      actor.posX = THREE.MathUtils.damp(actor.posX, goalX, posLambda, dt);
      actor.posZ = THREE.MathUtils.damp(actor.posZ, goalZ, posLambda, dt);

      const faceHeading = Math.atan2(
        -(activePrey.actor.posZ - actor.posZ),
        activePrey.actor.posX - actor.posX,
      );
      const faceDiff = wrapAngle(faceHeading - actor.headingY);
      actor.headingY += faceDiff * Math.min(1, (tb.state === 'pouncing' ? 10.0 : 5.5) * dt);
      actor.currentBank = THREE.MathUtils.damp(actor.currentBank, 0, 7.0, dt);
      tb.currentSpeed = 0;
      tb.hasLookTarget = true;
      tb.lookTargetX = activePrey.actor.posX;
      tb.lookTargetZ = activePrey.actor.posZ;
    } else if (tb.currentSpeed > 0.05) {
      // Smooth steering & obstacle avoidance when moving; keep paws 100% locked when halted
      const allowWater = this.isTigerAllowedAcrossWater(tb);
      this.steerQuadruped(
        actor,
        tb.destX,
        tb.destZ,
        tb.currentSpeed,
        tb.state === 'chasing' ? 3.8 : tb.state === 'slow_stalk' ? 2.0 : 2.35,
        tb.wanderPhase,
        tb.wanderFreq,
        tb.state === 'chasing' || tb.state === 'returning_home' ? 0.06 : 0.22,
        t,
        dt,
        'tiger',
        allowWater,
      );

      // Anti-stuck safeguard
      tb.stuckTimer += dt;
      if (tb.stuckTimer > 2.4) {
        const moved = Math.hypot(actor.posX - tb.lastCheckX, actor.posZ - tb.lastCheckZ);
        tb.lastCheckX = actor.posX;
        tb.lastCheckZ = actor.posZ;
        tb.stuckTimer = 0;
        if (moved < 0.35 && (tb.state === 'roaming' || tb.state === 'returning_home')) {
          this.assignNewTigerDestination(tb);
        }
      }
    } else {
      actor.currentBank = THREE.MathUtils.damp(actor.currentBank, 0, 5.5, dt);
    }

    // Smooth grounded animation clip weight blending (snappy transition into Pounce/Feed/Idle/Rest)
    const isMoving = tb.currentSpeed > 0.07;
    const isMovingFast = tb.currentSpeed > tb.walkCruiseSpeed * 1.48;
    const targetW: ActionWeightSet = {
      walk: (tb.state === 'roaming' || tb.state === 'returning_home') && isMoving ? 1 : 0,
      run: tb.state === 'chasing' && isMovingFast ? 1 : tb.state === 'chasing' && isMoving ? 0.55 : 0,
      stalk:
        tb.state === 'slow_stalk' && isMoving
          ? 1
          : tb.state === 'chasing' && isMoving && !isMovingFast
            ? 0.45
            : 0,
      idle:
        tb.state === 'idle_observe' ||
        tb.state === 'post_chase_observe' ||
        ((tb.state === 'roaming' || tb.state === 'slow_stalk' || tb.state === 'chasing' || tb.state === 'returning_home') &&
          !isMoving)
          ? 1
          : 0,
      graze: 0,
      rest: tb.state === 'resting' ? 1 : 0,
      pounce: tb.state === 'pouncing' ? 1 : 0,
      feed: tb.state === 'feeding' ? 1 : 0,
      collapsed: 0,
    };
    const weightLambda =
      tb.state === 'pouncing' || tb.state === 'feeding' ? 9.5 : targetSpeed === 0 ? 8.5 : 4.8;
    this.blendActionWeights(actor, tb.weights, targetW, weightLambda, dt);

    // Smooth resting belly settle (Feed & Stalk already lower Bip01 internally so paws never dip underground)
    const desiredDrop = tb.weights.rest * -0.14 * actor.currentScale;
    tb.restDropY = THREE.MathUtils.damp(tb.restDropY, desiredDrop, 3.0, dt);

    // Slightly slower, deeper stride rhythm while legs push through shallow water
    tb.gaitPhase += dt * (tb.currentSpeed * (3.6 - tb.wadeFactor * 0.48) + 0.6);
    actor.isRunning = tb.weights.run > 0.4;
    actor.runBlend = tb.weights.run;
  }

  private assignNewTigerDestination(tb: TigerBrain): void {
    const next = this.pickHabitatSpot(
      tb.rand,
      tb.actor.posX,
      tb.actor.posZ,
      tb.prevDestX,
      tb.prevDestZ,
      9.0,
      22.5,
      tb.actor.bodyRadius + 0.45,
      'tiger',
    );
    tb.prevDestX = tb.destX;
    tb.prevDestZ = tb.destZ;
    tb.destX = next.x;
    tb.destZ = next.z;
  }

  // ===========================================================================
  // SUMATRAN DEER BEHAVIOR STATE MACHINE & STEERING
  // ===========================================================================

  private updateDeer(db: DeerBrain, t: number, dt: number, surgeSpeedBoost: number): void {
    const actor = db.actor;
    const isFadingRespawn = db.state === 'respawning' && db.stateTimer <= 1.0;
    const targetS = actor.active && !isFadingRespawn ? actor.baseScale : 0.0001;
    actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, isFadingRespawn ? 6.5 : 5.0, dt);
    actor.group.visible = actor.currentScale > 0.02 || db.state === 'respawning';
    if (!actor.group.visible) return;
    actor.group.scale.setScalar(Math.max(0.001, actor.currentScale));

    db.stateTimer -= dt;
    if (db.alertCooldown > 0) db.alertCooldown -= dt;

    const distToDest = Math.hypot(db.destX - actor.posX, db.destZ - actor.posZ);

    // Environmental vigilance: only react to a tiger that actually crossed near the Deer bank!
    const isDowned = db.state === 'captured' || db.state === 'collapsed' || db.state === 'respawning';
    if (!isDowned && db.state !== 'fleeing' && db.state !== 'alert' && db.alertCooldown <= 0) {
      const closeTiger = this.findNearestVisibleTiger(actor.posX, actor.posZ, 8.8);
      if (
        closeTiger &&
        (rainforestRiverSignedSide(closeTiger.actor.posX, closeTiger.actor.posZ) > -1.5 ||
          this.isTigerAllowedAcrossWater(closeTiger)) &&
        db.rand() < dt * 0.42
      ) {
        db.state = 'alert';
        db.stateTimer = randRange(db.rand, 2.0, 4.2);
        db.stimulusX = closeTiger.actor.posX;
        db.stimulusZ = closeTiger.actor.posZ;
        db.hasStimulus = true;
        db.alertCooldown = randRange(db.rand, 7.0, 13.0);
        this.propagateHerdAlarm(db, closeTiger);
      }
    }

    // Herd alarm ripple when a tiger actively pursues one deer: nearby herd mates alert or scatter smoothly!
    if (
      !isDowned &&
      db.state !== 'fleeing' &&
      db.state !== 'alert' &&
      this.chase.active &&
      this.chase.tiger &&
      this.chase.deer &&
      this.chase.deer !== db &&
      (this.chase.phase === 'chase' || this.chase.phase === 'alert') &&
      db.alertCooldown <= 0
    ) {
      const distToThreat = Math.hypot(
        this.chase.tiger.actor.posX - actor.posX,
        this.chase.tiger.actor.posZ - actor.posZ,
      );
      const distToChasedMate = Math.hypot(
        this.chase.deer.actor.posX - actor.posX,
        this.chase.deer.actor.posZ - actor.posZ,
      );
      if (distToThreat < 8.8 || distToChasedMate < 7.2) {
        db.stimulusX = this.chase.tiger.actor.posX;
        db.stimulusZ = this.chase.tiger.actor.posZ;
        db.hasStimulus = true;
        db.alertCooldown = randRange(db.rand, 6.5, 11.0);
        if (distToThreat < 6.4) {
          db.state = 'fleeing';
          db.stateTimer = randRange(db.rand, 2.8, 4.4);
          db.pursuer = null;
          this.pickDeerEscapeDestination(db, this.chase.tiger);
        } else {
          db.state = 'alert';
          db.stateTimer = randRange(db.rand, 2.2, 4.0);
        }
      }
    }

    // State machine transitions
    if (db.state === 'captured') {
      // Deer decelerates sharply as tiger strikes & collapses onto its side
      db.currentSpeed = THREE.MathUtils.damp(db.currentSpeed, 0, 10.0, dt);
    } else if (db.state === 'collapsed') {
      // Lies helplessly on the forest floor while the tiger feeds
      db.currentSpeed = 0;
    } else if (db.state === 'respawning') {
      db.currentSpeed = 0;
      if (db.stateTimer <= 0) {
        // Quietly rejoin the deer family herd at a fresh sunlit spot in Deer Territory
        const leader = this.getActiveHerdLeader(db);
        const freshSpot = leader
          ? this.pickSpotNearPoint(
              db.rand,
              leader.actor.posX,
              leader.actor.posZ,
              2.6,
              6.2,
              actor.bodyRadius + 0.4,
              'deer',
            )
          : this.pickHabitatSpot(
              db.rand,
              0,
              0,
              actor.posX,
              actor.posZ,
              7.0,
              22.0,
              actor.bodyRadius + 0.4,
              'deer',
            );
        actor.posX = freshSpot.x;
        actor.posZ = freshSpot.z;
        db.prevDestX = freshSpot.x;
        db.prevDestZ = freshSpot.z;
        this.assignNewDeerDestination(db);
        actor.headingY = Math.atan2(-(db.destZ - freshSpot.z), db.destX - freshSpot.x);
        db.weights.collapsed = 0;
        db.weights.graze = 1;
        db.weights.walk = 0;
        db.weights.run = 0;
        db.weights.idle = 0;
        db.weights.rest = 0;
        db.state = 'grazing';
        db.stateTimer = randRange(db.rand, 7.0, 12.0);
        db.alertCooldown = 6.0;
      }
    } else if (db.state === 'fleeing') {
      const pursuer = db.pursuer;
      if (distToDest < 2.6 && pursuer) {
        this.pickDeerEscapeDestination(db, pursuer);
      }
      if (!pursuer && db.stateTimer <= 0) {
        db.state = 'alert';
        db.stateTimer = randRange(db.rand, 2.0, 3.6);
      }
    } else if (db.state === 'roaming') {
      if (distToDest < 1.35 || db.stateTimer <= 0) {
        const leader = this.getActiveHerdLeader(db);
        const leaderGrazing = leader && leader.state === 'grazing';
        const roll = db.rand();
        if (roll < (leaderGrazing ? 0.58 : 0.46)) {
          db.state = 'grazing';
          db.stateTimer = randRange(db.rand, 7.0, 14.0);
        } else if (roll < 0.72) {
          db.state = 'idle_look';
          db.stateTimer = randRange(db.rand, 2.4, 5.2);
        } else if (roll < 0.84) {
          db.state = 'resting';
          db.stateTimer = randRange(db.rand, 5.5, 10.5);
        } else {
          this.assignNewDeerDestination(db);
          db.stateTimer = randRange(db.rand, 8.0, 15.0);
        }
      }
    } else if (db.state === 'grazing') {
      if (db.stateTimer <= 0) {
        const leader = this.getActiveHerdLeader(db);
        const leaderDist = leader
          ? Math.hypot(leader.actor.posX - actor.posX, leader.actor.posZ - actor.posZ)
          : 0;
        const roll = db.rand();
        if (leader && leaderDist > 7.2) {
          // Follower notices its family herd moved on and strolls over to rejoin!
          db.state = 'roaming';
          this.assignNewDeerDestination(db);
          db.stateTimer = randRange(db.rand, 7.5, 13.5);
        } else if (roll < 0.34) {
          db.state = 'idle_look';
          db.stateTimer = randRange(db.rand, 2.2, 4.4);
        } else {
          db.state = 'roaming';
          this.assignNewDeerDestination(db);
          db.stateTimer = randRange(db.rand, 7.5, 14.0);
        }
      }
    } else if (db.state === 'alert') {
      const inChaseAlert = this.chase.active && this.chase.phase === 'alert' && this.chase.deer === db;
      if (!inChaseAlert && db.stateTimer <= 0) {
        const nearbyTiger = this.findNearestVisibleTiger(actor.posX, actor.posZ, 6.2);
        if (
          nearbyTiger &&
          rainforestRiverSignedSide(nearbyTiger.actor.posX, nearbyTiger.actor.posZ) > -1.0 &&
          db.rand() < 0.52
        ) {
          db.state = 'fleeing';
          db.stateTimer = randRange(db.rand, 3.2, 5.2);
          db.pursuer = null;
          this.pickDeerEscapeDestination(db, nearbyTiger);
        } else {
          db.state = db.rand() < 0.48 ? 'grazing' : 'roaming';
          if (db.state === 'roaming') this.assignNewDeerDestination(db);
          db.stateTimer = randRange(db.rand, 7.0, 13.0);
          db.hasStimulus = false;
        }
      }
    } else if (db.state === 'idle_look' || db.state === 'resting') {
      if (db.stateTimer <= 0) {
        const leader = this.getActiveHerdLeader(db);
        const leaderDist = leader
          ? Math.hypot(leader.actor.posX - actor.posX, leader.actor.posZ - actor.posZ)
          : 0;
        if (leader && leaderDist > 7.4) {
          db.state = 'roaming';
          this.assignNewDeerDestination(db);
          db.stateTimer = randRange(db.rand, 7.5, 13.5);
        } else {
          db.state = db.rand() < 0.42 ? 'grazing' : 'roaming';
          if (db.state === 'roaming') this.assignNewDeerDestination(db);
          db.stateTimer = randRange(db.rand, 7.5, 14.0);
        }
      }
    }

    // Target speed with natural light deer acceleration & deceleration
    let targetSpeed = 0;
    if (db.state === 'roaming') {
      const arrivalEase = THREE.MathUtils.clamp(distToDest / 2.0, 0.35, 1.0);
      targetSpeed = db.walkCruiseSpeed * surgeSpeedBoost * arrivalEase;
    } else if (db.state === 'fleeing') {
      const surgeWave = 1.0 + Math.sin(t * 0.65 + db.wanderPhase) * 0.08;
      targetSpeed = db.runCruiseSpeed * surgeSpeedBoost * surgeWave;
    }

    const accelLambda = db.state === 'captured' ? 10.5 : db.state === 'fleeing' ? 4.6 : 3.2;
    db.currentSpeed = THREE.MathUtils.damp(db.currentSpeed, targetSpeed, accelLambda, dt);
    if (isDowned && db.currentSpeed < 0.05) db.currentSpeed = 0;

    if (!isDowned && db.currentSpeed > 0.05) {
      this.steerQuadruped(
        actor,
        db.destX,
        db.destZ,
        db.currentSpeed,
        db.state === 'fleeing' ? 3.85 : 2.55,
        db.wanderPhase,
        db.wanderFreq,
        db.state === 'fleeing' ? 0.14 : 0.24,
        t,
        dt,
        'deer',
        false,
      );

      db.stuckTimer += dt;
      if (db.stuckTimer > 2.2) {
        const moved = Math.hypot(actor.posX - db.lastCheckX, actor.posZ - db.lastCheckZ);
        db.lastCheckX = actor.posX;
        db.lastCheckZ = actor.posZ;
        db.stuckTimer = 0;
        if (moved < 0.32 && db.state === 'roaming') {
          this.assignNewDeerDestination(db);
        }
      }
    } else {
      actor.currentBank = THREE.MathUtils.damp(actor.currentBank, 0, 5.0, dt);
      if (db.state === 'alert' && db.hasStimulus) {
        const stimHeading = Math.atan2(-(db.stimulusZ - actor.posZ), db.stimulusX - actor.posX);
        const diff = wrapAngle(stimHeading - actor.headingY);
        actor.headingY += diff * Math.min(1, 2.2 * dt);
      }
    }

    // Smooth animation clip weight blending across all 6 deer clips (including Collapsed)
    const isGalloping = db.currentSpeed > db.walkCruiseSpeed * 1.45;
    const collapsedTarget = db.state === 'captured' || db.state === 'collapsed' || db.state === 'respawning' ? 1 : 0;
    const targetW: ActionWeightSet = {
      walk: !collapsedTarget && (db.state === 'roaming' || (db.state === 'fleeing' && !isGalloping)) && db.currentSpeed > 0.12 ? 1 : 0,
      run: !collapsedTarget && db.state === 'fleeing' && isGalloping ? 1 : 0,
      stalk: 0,
      idle:
        !collapsedTarget &&
        (db.state === 'alert' ||
          db.state === 'idle_look' ||
          (db.state === 'roaming' && db.currentSpeed <= 0.12))
          ? 1
          : 0,
      graze: !collapsedTarget && db.state === 'grazing' ? 1 : 0,
      rest: !collapsedTarget && db.state === 'resting' ? 1 : 0,
      pounce: 0,
      feed: 0,
      collapsed: collapsedTarget,
    };
    const deerWeightLambda = collapsedTarget ? 5.8 : 4.2;
    this.blendActionWeights(actor, db.weights, targetW, deerWeightLambda, dt);

    // Synchronize AnimationMixer timeScale 1:1 to real ground speed to prevent foot sliding
    if (actor.mixer) {
      if (db.weights.collapsed > 0.35) {
        actor.mixer.timeScale = 1.0;
      } else if (db.weights.run > 0.45) {
        actor.mixer.timeScale = THREE.MathUtils.clamp((db.currentSpeed / Math.max(0.8, db.runCruiseSpeed)) * 1.05, 0.78, 1.32);
      } else if (db.weights.walk > 0.35) {
        actor.mixer.timeScale = THREE.MathUtils.clamp(db.currentSpeed / Math.max(0.35, db.walkCruiseSpeed), 0.55, 1.32);
      } else {
        actor.mixer.timeScale = 0.95;
      }
    }

    db.gaitPhase += dt * (db.currentSpeed * 4.4 + 0.5);
    actor.isRunning = db.weights.run > 0.4;
    actor.runBlend = db.weights.run;
  }

  private getActiveHerdLeader(db: DeerBrain): DeerBrain | null {
    if (db.isLeader) return null;
    for (let i = 0; i < this.deer.length; i++) {
      const cand = this.deer[i];
      if (
        cand !== db &&
        cand.herdId === db.herdId &&
        cand.isLeader &&
        cand.actor.active &&
        cand.state !== 'captured' &&
        cand.state !== 'collapsed' &&
        cand.state !== 'respawning'
      ) {
        return cand;
      }
    }
    return null;
  }

  private propagateHerdAlarm(alerted: DeerBrain, threat: TigerBrain): void {
    for (let i = 0; i < this.deer.length; i++) {
      const mate = this.deer[i];
      if (
        mate === alerted ||
        !mate.actor.active ||
        mate.state === 'fleeing' ||
        mate.state === 'alert' ||
        mate.state === 'captured' ||
        mate.state === 'collapsed' ||
        mate.state === 'respawning' ||
        mate.alertCooldown > 0
      ) {
        continue;
      }
      const dist = Math.hypot(
        mate.actor.posX - alerted.actor.posX,
        mate.actor.posZ - alerted.actor.posZ,
      );
      if (dist < 8.5) {
        mate.state = 'alert';
        mate.stateTimer = randRange(mate.rand, 1.9, 3.8);
        mate.stimulusX = threat.actor.posX;
        mate.stimulusZ = threat.actor.posZ;
        mate.hasStimulus = true;
        mate.alertCooldown = randRange(mate.rand, 7.0, 12.0);
      }
    }
  }

  private assignNewDeerDestination(db: DeerBrain): void {
    const leader = this.getActiveHerdLeader(db);
    // Herd followers stay organically grouped near their family leader (2.2m - 5.4m offset)
    const next =
      leader && db.rand() < 0.84
        ? this.pickSpotNearPoint(
            db.rand,
            leader.state === 'roaming' ? leader.destX : leader.actor.posX,
            leader.state === 'roaming' ? leader.destZ : leader.actor.posZ,
            2.2,
            5.4,
            db.actor.bodyRadius + 0.38,
            'deer',
          )
        : this.pickHabitatSpot(
            db.rand,
            db.actor.posX,
            db.actor.posZ,
            db.prevDestX,
            db.prevDestZ,
            7.2,
            22.0,
            db.actor.bodyRadius + 0.38,
            'deer',
          );
    db.prevDestX = db.destX;
    db.prevDestZ = db.destZ;
    db.destX = next.x;
    db.destZ = next.z;
  }

  // ===========================================================================
  // SHARED QUADRUPED STEERING, OBSTACLE AVOIDANCE & CLIP BLENDING
  // ===========================================================================

  private steerQuadruped(
    actor: RainforestActorRef,
    targetX: number,
    targetZ: number,
    speedMps: number,
    turnRate: number,
    wanderPhase: number,
    wanderFreq: number,
    wanderStrength: number,
    t: number,
    dt: number,
    territorySide: 'tiger' | 'deer' | 'any' = 'any',
    allowWaterCrossing = false,
  ): void {
    let sx = targetX - actor.posX;
    let sz = targetZ - actor.posZ;
    const len = Math.hypot(sx, sz);
    if (len > 0.001) {
      sx /= len;
      sz /= len;
    } else {
      sx = Math.cos(actor.headingY);
      sz = -Math.sin(actor.headingY);
    }

    // Subtle organic lateral wandering drift so travel paths arc softly instead of rigid straight lines
    const wanderOffset = Math.sin(t * wanderFreq + wanderPhase) * wanderStrength;
    const rx = -sz;
    const rz = sx;
    sx += rx * wanderOffset;
    sz += rz * wanderOffset;

    // Anticipatory whisker obstacle avoidance around tree trunks & mossy volcanic boulders
    const lookDist = Math.max(1.6, speedMps * 0.95);
    for (let o = 0; o < this.obstacles.length; o++) {
      const obs = this.obstacles[o];
      const dx = actor.posX - obs.x;
      const dz = actor.posZ - obs.z;
      const avoidDist = actor.bodyRadius + obs.radius + 0.95;
      const distSq = dx * dx + dz * dz;
      if (distSq < avoidDist * avoidDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const strength = Math.pow(1 - dist / avoidDist, 1.4) * 2.1;
        sx += (nx - nz * actor.steerBias * 0.65) * strength;
        sz += (nz + nx * actor.steerBias * 0.65) * strength;
      } else {
        const pDx = actor.posX + sx * lookDist - obs.x;
        const pDz = actor.posZ + sz * lookDist - obs.z;
        const pClear = actor.bodyRadius + obs.radius + 0.55;
        if (pDx * pDx + pDz * pDz < pClear * pClear) {
          const toObsX = obs.x - actor.posX;
          const toObsZ = obs.z - actor.posZ;
          const cross = sx * toObsZ - sz * toObsX;
          const sideSign = cross >= 0 ? -1 : 1;
          sx += -sz * sideSign * 0.95;
          sz += sx * sideSign * 0.95;
        }
      }
    }

    // Soft social personal-space separation between deer so larger family herds flow gracefully without crowding
    if (territorySide === 'deer') {
      for (let d = 0; d < this.deer.length; d++) {
        const other = this.deer[d].actor;
        if (other === actor || !other.active || !other.group.visible) continue;
        const dx = actor.posX - other.posX;
        const dz = actor.posZ - other.posZ;
        const sepDist = 1.85;
        const distSq = dx * dx + dz * dz;
        if (distSq < sepDist * sepDist && distSq > 0.0004) {
          const dist = Math.sqrt(distSq);
          const push = (1 - dist / sepDist) * 1.35;
          sx += (dx / dist) * push;
          sz += (dz / dist) * push;
        }
      }
    }

    // Territorial riverbank steering: keep relaxed tigers and deer on opposite sides of the water pond/river
    if (!allowWaterCrossing) {
      const probeX = actor.posX + sx * 1.9;
      const probeZ = actor.posZ + sz * 1.9;
      const probeSide = rainforestRiverSignedSide(probeX, probeZ);
      if (territorySide === 'tiger' && probeSide > -2.9) {
        const push = this.getTerritoryBankPush(actor.posX, 'tiger');
        sx += push.x * 3.2;
        sz += push.z * 3.2;
      } else if (territorySide === 'deer' && probeSide < 2.9) {
        const push = this.getTerritoryBankPush(actor.posX, 'deer');
        sx += push.x * 3.2;
        sz += push.z * 3.2;
      } else if (territorySide === 'any' && !this.isDryForestPoint(probeX, probeZ)) {
        const dryPush = this.getDryUphillVector(actor.posX, actor.posZ);
        sx += dryPush.x * 2.6;
        sz += dryPush.z * 2.6;
      }
    }

    // Soft habitat boundary turn-back well inside outer jungle wall
    const radial = Math.hypot(actor.posX, actor.posZ);
    if (radial > 22.5) {
      const pull = (radial - 22.5) * 1.4;
      sx -= (actor.posX / radial) * pull;
      sz -= (actor.posZ / radial) * pull;
    }

    const desiredHeading = Math.atan2(-sz, sx);
    const angleDiff = wrapAngle(desiredHeading - actor.headingY);
    actor.headingY += angleDiff * Math.min(1, turnRate * dt);

    // Subtle inward turn lean when curving at speed
    const speedFactor = THREE.MathUtils.clamp(speedMps / 2.2, 0, 1);
    const targetBank = THREE.MathUtils.clamp(-angleDiff * 0.14 * speedFactor, -0.09, 0.09);
    actor.currentBank = THREE.MathUtils.damp(actor.currentBank, targetBank, 5.2, dt);

    actor.posX += Math.cos(actor.headingY) * speedMps * dt;
    actor.posZ += -Math.sin(actor.headingY) * speedMps * dt;
  }

  private resolveQuadrupedSafety(dt: number): void {
    const all = _quadScratchAll;
    const isStat = _quadScratchStationary;
    all.length = 0;
    isStat.length = 0;

    const activeHuntTiger = this.chase.active ? this.chase.tiger?.actor ?? null : null;
    const activeHuntDeer = this.chase.active ? this.chase.deer?.actor ?? null : null;

    for (let i = 0; i < this.tigers.length; i++) {
      const tb = this.tigers[i];
      if (tb.actor.group.visible) {
        all.push(tb.actor);
        isStat.push(tb.currentSpeed < 0.08 || tb.state === 'pouncing' || tb.state === 'feeding');
      }
    }
    for (let i = 0; i < this.deer.length; i++) {
      const db = this.deer[i];
      if (db.actor.group.visible) {
        all.push(db.actor);
        isStat.push(
          db.currentSpeed < 0.08 ||
            db.state === 'captured' ||
            db.state === 'collapsed' ||
            db.state === 'respawning',
        );
      }
    }

    const pushLerp = Math.min(1, dt * 8.0);
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      const statA = isStat[i];
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        const statB = isStat[j];

        // Allow the actively hunting/pouncing/feeding tiger to close right up to its captured prey flank
        const isActiveHuntPair =
          (a === activeHuntTiger && b === activeHuntDeer) ||
          (b === activeHuntTiger && a === activeHuntDeer);
        if (
          isActiveHuntPair &&
          (this.chase.phase === 'chase' ||
            this.chase.phase === 'pounce' ||
            this.chase.phase === 'feeding')
        ) {
          continue;
        }

        const dx = b.posX - a.posX;
        const dz = b.posZ - a.posZ;
        const isPredPrey = a.modelType !== b.modelType;
        const minDist = a.bodyRadius + b.bodyRadius + (isPredPrey ? 0.95 : 0.45);
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          const overlap = (minDist - dist) * 0.38 * pushLerp;
          // Never push a standing, resting, feeding, or collapsed animal sideways across the ground!
          if (statA && !statB) {
            b.posX += nx * overlap * 2.0;
            b.posZ += nz * overlap * 2.0;
          } else if (!statA && statB) {
            a.posX -= nx * overlap * 2.0;
            a.posZ -= nz * overlap * 2.0;
          } else if (!statA && !statB) {
            a.posX -= nx * overlap;
            a.posZ -= nz * overlap;
            b.posX += nx * overlap;
            b.posZ += nz * overlap;
          }
        }
      }
    }

    // Hard zero-clipping safety vs trees, boulders, territorial water banks, & arena boundary
    for (let i = 0; i < this.tigers.length; i++) {
      const tb = this.tigers[i];
      const actor = tb.actor;
      if (!actor.group.visible) continue;
      if (tb.state !== 'pouncing' && tb.state !== 'feeding') {
        for (let o = 0; o < this.obstacles.length; o++) {
          const obs = this.obstacles[o];
          const dx = actor.posX - obs.x;
          const dz = actor.posZ - obs.z;
          const minDist = actor.bodyRadius + obs.radius + 0.16;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dist > 0.001 ? dx / dist : 1;
            const nz = dist > 0.001 ? dz / dist : 0;
            actor.posX = obs.x + nx * minDist;
            actor.posZ = obs.z + nz * minDist;
          }
        }
      }
      // Keep calm/relaxed tigers strictly on Tiger Territory bank across the water
      if (!this.isTigerAllowedAcrossWater(tb)) {
        for (let step = 0; step < 3; step++) {
          if (rainforestRiverSignedSide(actor.posX, actor.posZ) <= -2.75) break;
          const push = this.getTerritoryBankPush(actor.posX, 'tiger');
          actor.posX += push.x * 0.42;
          actor.posZ += push.z * 0.42;
        }
      }
      const radial = Math.hypot(actor.posX, actor.posZ);
      if (radial > 24.0) {
        actor.posX *= 24.0 / radial;
        actor.posZ *= 24.0 / radial;
      }
    }

    for (let i = 0; i < this.deer.length; i++) {
      const db = this.deer[i];
      const actor = db.actor;
      if (!actor.group.visible) continue;
      const isDowned = db.state === 'captured' || db.state === 'collapsed' || db.state === 'respawning';
      if (!isDowned) {
        for (let o = 0; o < this.obstacles.length; o++) {
          const obs = this.obstacles[o];
          const dx = actor.posX - obs.x;
          const dz = actor.posZ - obs.z;
          const minDist = actor.bodyRadius + obs.radius + 0.16;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dist > 0.001 ? dx / dist : 1;
            const nz = dist > 0.001 ? dz / dist : 0;
            actor.posX = obs.x + nx * minDist;
            actor.posZ = obs.z + nz * minDist;
          }
        }
        // Keep deer herd strictly on dry Deer Territory bank across the water
        for (let step = 0; step < 3; step++) {
          if (rainforestRiverSignedSide(actor.posX, actor.posZ) >= 2.75) break;
          const push = this.getTerritoryBankPush(actor.posX, 'deer');
          actor.posX += push.x * 0.42;
          actor.posZ += push.z * 0.42;
        }
      }
      const radial = Math.hypot(actor.posX, actor.posZ);
      if (radial > 24.0) {
        actor.posX *= 24.0 / radial;
        actor.posZ *= 24.0 / radial;
      }
    }
  }

  private blendActionWeights(
    actor: RainforestActorRef,
    curr: ActionWeightSet,
    target: ActionWeightSet,
    lambda: number,
    dt: number,
  ): void {
    curr.walk = THREE.MathUtils.damp(curr.walk, target.walk, lambda, dt);
    curr.run = THREE.MathUtils.damp(curr.run, target.run, lambda, dt);
    curr.stalk = THREE.MathUtils.damp(curr.stalk, target.stalk, lambda, dt);
    curr.idle = THREE.MathUtils.damp(curr.idle, target.idle, lambda, dt);
    curr.graze = THREE.MathUtils.damp(curr.graze, target.graze, lambda, dt);
    curr.rest = THREE.MathUtils.damp(curr.rest, target.rest, lambda, dt);
    curr.pounce = THREE.MathUtils.damp(curr.pounce, target.pounce, lambda, dt);
    curr.feed = THREE.MathUtils.damp(curr.feed, target.feed, lambda, dt);
    curr.collapsed = THREE.MathUtils.damp(curr.collapsed, target.collapsed, lambda, dt);

    const sum =
      curr.walk +
      curr.run +
      curr.stalk +
      curr.idle +
      curr.graze +
      curr.rest +
      curr.pounce +
      curr.feed +
      curr.collapsed;
    if (sum > 0.0001) {
      curr.walk /= sum;
      curr.run /= sum;
      curr.stalk /= sum;
      curr.idle /= sum;
      curr.graze /= sum;
      curr.rest /= sum;
      curr.pounce /= sum;
      curr.feed /= sum;
      curr.collapsed /= sum;
    }

    if (actor.actions) {
      if (actor.actions.walk) actor.actions.walk.setEffectiveWeight(curr.walk);
      if (actor.actions.run) actor.actions.run.setEffectiveWeight(curr.run);
      if (actor.actions.stalk) actor.actions.stalk.setEffectiveWeight(curr.stalk);
      if (actor.actions.idle) actor.actions.idle.setEffectiveWeight(curr.idle);
      if (actor.actions.graze) actor.actions.graze.setEffectiveWeight(curr.graze);
      if (actor.actions.rest) actor.actions.rest.setEffectiveWeight(curr.rest);
      if (actor.actions.pounce) actor.actions.pounce.setEffectiveWeight(curr.pounce);
      if (actor.actions.feed) actor.actions.feed.setEffectiveWeight(curr.feed);
      if (actor.actions.collapsed) actor.actions.collapsed.setEffectiveWeight(curr.collapsed);
    } else if (actor.action && actor.runAction) {
      actor.action.setEffectiveWeight(1 - curr.run);
      actor.runAction.setEffectiveWeight(curr.run);
    }
  }

  private applyQuadrupedTransform(brain: TigerBrain | DeerBrain, t: number, dt: number): void {
    const actor = brain.actor;
    if (!actor.group.visible) return;

    // Lock tiger per-action playback 1:1 to TRUE post-collision displacement so paws grip every meter traveled
    if (brain.kind === 'harimau') {
      const movedDist = Math.hypot(actor.posX - brain.prevPosX, actor.posZ - brain.prevPosZ);
      const rawActualSpeed = dt > 1e-4 ? movedDist / dt : 0;
      brain.actualSpeed =
        rawActualSpeed < 0.025
          ? 0
          : THREE.MathUtils.damp(brain.actualSpeed, rawActualSpeed, 14.0, dt);

      if (actor.mixer) {
        actor.mixer.timeScale = 1.0;
        const sc = Math.max(0.25, actor.currentScale);
        if (actor.actions) {
          // Measured 1.0x ground speeds of harimau.glb stance phases:
          // Walk = 1.06 m/s, Stalk = 0.57 m/s, Run = 8.12 m/s (at scale 1.0)
          if (actor.actions.walk) {
            actor.actions.walk.timeScale = THREE.MathUtils.clamp(brain.actualSpeed / (1.06 * sc), 0.0, 1.65);
          }
          if (actor.actions.stalk) {
            actor.actions.stalk.timeScale = THREE.MathUtils.clamp(brain.actualSpeed / (0.57 * sc), 0.0, 1.55);
          }
          if (actor.actions.run) {
            actor.actions.run.timeScale = THREE.MathUtils.clamp(brain.actualSpeed / (8.12 * sc), 0.0, 1.15);
          }
          if (actor.actions.idle) actor.actions.idle.timeScale = 1.0;
          if (actor.actions.rest) actor.actions.rest.timeScale = 1.0;
          if (actor.actions.pounce) actor.actions.pounce.timeScale = 1.0;
          if (actor.actions.feed) actor.actions.feed.timeScale = 1.0;
        }
      }
    }

    const groundY = groundHeightAt('hutan', actor.posX, actor.posZ);
    const waterY = rainforestWaterSurfaceY(t);
    const dropY = brain.kind === 'harimau' && !actor.parts?.tigerRig ? brain.restDropY : 0;

    // Fluid wading buoyancy rhythm & contact-shadow suppression in shallow water
    let wadeBobY = 0;
    let wadeHeadLiftPitch = 0;
    if (brain.kind === 'harimau') {
      const moveFactor = Math.min(1, brain.actualSpeed * 1.35);
      wadeBobY = Math.sin(brain.gaitPhase * 2.0) * 0.024 * brain.wadeFactor * moveFactor;
      wadeHeadLiftPitch = 0.048 * brain.wadeFactor;
      if (brain.shadowMesh) {
        const s = brain.shadowBaseScale * (1 - brain.wadeFactor * 0.92);
        brain.shadowMesh.scale.set(s, s, 1);
        brain.shadowMesh.visible = brain.wadeFactor < 0.78;
      }
      this.emitTigerWaterInteractions(brain, dt, waterY);
    } else {
      const rawDeerDepth = Math.max(0, waterY - groundY);
      const targetDeerWade = THREE.MathUtils.clamp(rawDeerDepth / 0.2, 0, 1);
      brain.wadeFactor = THREE.MathUtils.damp(brain.wadeFactor, targetDeerWade, 6.5, dt);
      if (brain.shadowMesh) {
        const s = brain.shadowBaseScale * (1 - brain.wadeFactor * 0.92);
        brain.shadowMesh.scale.set(s, s, 1);
        brain.shadowMesh.visible = brain.wadeFactor < 0.78;
      }
      if (brain.wadeFactor > 0.08) {
        brain.waterRippleTimer -= dt;
        if (brain.waterRippleTimer <= 0 && brain.currentSpeed > 0.14) {
          const spdN = THREE.MathUtils.clamp(brain.currentSpeed / 2.6, 0.15, 1.0);
          this.waterFx.spawnRipple(
            actor.posX,
            waterY,
            actor.posZ,
            0.12 * actor.currentScale,
            (0.75 + spdN * 0.5) * actor.currentScale,
            1.15,
            0.55 + spdN * 0.16,
          );
          if (spdN > 0.45) {
            this.waterFx.spawnSplash(
              actor.posX,
              waterY,
              actor.posZ,
              0.25 + spdN * 0.35,
              Math.cos(actor.headingY),
              -Math.sin(actor.headingY),
            );
          }
          brain.waterRippleTimer = 0.28 - spdN * 0.12;
        }
      }
    }

    actor.group.position.set(actor.posX, groundY + dropY + wadeBobY, actor.posZ);
    actor.group.rotation.y = actor.headingY;

    // Terrain slope pitch following forest hills cleanly (keep collapsed deer settled flush on mossy floor)
    if (brain.kind === 'rusa' && brain.weights.collapsed > 0.5) {
      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, 0, 6.0, dt);
      actor.group.rotation.z = actor.currentPitch;
      actor.group.rotation.x = 0;
    } else {
      const fwdX = Math.cos(actor.headingY);
      const fwdZ = -Math.sin(actor.headingY);
      const hAhead = groundHeightAt('hutan', actor.posX + fwdX * 0.72, actor.posZ + fwdZ * 0.72);
      const hBehind = groundHeightAt('hutan', actor.posX - fwdX * 0.72, actor.posZ - fwdZ * 0.72);
      const targetPitch = THREE.MathUtils.clamp(
        Math.atan2(hAhead - hBehind, 1.44) + wadeHeadLiftPitch,
        -0.22,
        0.22,
      );
      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, targetPitch, 5.5, dt);
      actor.group.rotation.z = actor.currentPitch;
      actor.group.rotation.x = actor.currentBank;
    }

    if (actor.parts) {
      let headYaw: number | undefined;
      if (brain.kind === 'harimau' && brain.hasLookTarget) {
        const lookHeading = Math.atan2(-(brain.lookTargetZ - actor.posZ), brain.lookTargetX - actor.posX);
        headYaw = THREE.MathUtils.clamp(wrapAngle(lookHeading - actor.headingY), -0.68, 0.68);
      }
      const hint: WildlifePoseHint = {
        walkWeight: brain.weights.walk,
        runWeight: brain.weights.run,
        stalkWeight: brain.weights.stalk,
        idleWeight: brain.weights.idle,
        grazeWeight: brain.weights.graze,
        restWeight: brain.weights.rest,
        pounceWeight: brain.weights.pounce,
        feedWeight: brain.weights.feed,
        collapsedWeight: brain.weights.collapsed,
        headYaw,
        gaitPhase: brain.gaitPhase,
      };
      animateAnimalParts(actor.parts, t + brain.wanderPhase, 1.0, hint);
    }
  }

  private readonly _pawPhases: [number, number, number, number] = [0, 0, 0, 0];
  private static readonly TIGER_PAW_FWD: readonly [number, number, number, number] = [0.62, 0.62, -0.56, -0.56];
  private static readonly TIGER_PAW_LAT: readonly [number, number, number, number] = [-0.22, 0.22, -0.22, 0.22];

  /**
   * Emits paw-synchronized concentric water ripples, leg-collar meniscus waves,
   * trailing body wake rings, and ballistic upward splash droplets whenever
   * a Sumatran Tiger steps into or wades across the shallow rainforest pond.
   */
  private emitTigerWaterInteractions(tb: TigerBrain, dt: number, waterY: number): void {
    const actor = tb.actor;
    const sc = Math.max(0.45, actor.currentScale);
    const fwdX = Math.cos(actor.headingY);
    const fwdZ = -Math.sin(actor.headingY);
    const rightX = Math.sin(actor.headingY);
    const rightZ = Math.cos(actor.headingY);

    const speed = tb.actualSpeed;
    const speedNorm = THREE.MathUtils.clamp(speed / (tb.runCruiseSpeed * 0.95), 0, 1);
    const isRunning = tb.weights.run > 0.45;
    const strideSwing = (isRunning ? 0.34 : 0.22) * Math.min(1, speed * 1.15);

    const phases = this._pawPhases;
    phases[0] = tb.gaitPhase;
    phases[1] = tb.gaitPhase + (isRunning ? 0.55 : Math.PI);
    phases[2] = tb.gaitPhase + (isRunning ? Math.PI : Math.PI * 1.5);
    phases[3] = tb.gaitPhase + (isRunning ? Math.PI + 0.55 : Math.PI * 0.5);

    const fwds = RainforestWildlifeSystem.TIGER_PAW_FWD;
    const lats = RainforestWildlifeSystem.TIGER_PAW_LAT;

    let anyPawInWater = false;

    for (let p = 0; p < 4; p++) {
      const currSine = Math.sin(phases[p]);
      const localF = (fwds[p] + currSine * strideSwing) * sc;
      const localL = lats[p] * sc;
      const pawX = actor.posX + fwdX * localF + rightX * localL;
      const pawZ = actor.posZ + fwdZ * localF + rightZ * localL;
      const pawDepth = waterY - groundHeightAt('hutan', pawX, pawZ);
      const inWater = pawDepth > 0.015;
      const wasInWater = tb.pawWaterActive[p];

      if (inWater) {
        anyPawInWater = true;
        tb.pawRippleTimer[p] -= dt;

        // 1. Fresh water entry OR downward foot-plunge stroke into shallow pond
        const footPlunge = speed > 0.14 && tb.prevPawSine[p] >= 0 && currSine < 0;
        if (!wasInWater || footPlunge) {
          const impactStrength = THREE.MathUtils.clamp(0.32 + speedNorm * 0.68, 0.28, 1.0);
          this.waterFx.spawnRipple(
            pawX,
            waterY,
            pawZ,
            0.15 * sc,
            (1.08 + speedNorm * 0.72) * sc,
            1.28 + speedNorm * 0.34,
            0.72 + speedNorm * 0.20,
            fwdX * 0.12 + 0.14,
            fwdZ * 0.12 - 0.04,
          );
          // Secondary tighter inner foam ring slightly offset for layered wave realism
          if (speed > 0.35 || !wasInWater) {
            this.waterFx.spawnSplash(pawX, waterY, pawZ, impactStrength, fwdX, fwdZ);
          }
          tb.pawRippleTimer[p] = isRunning ? 0.18 : 0.26;
        } else if (tb.pawRippleTimer[p] <= 0) {
          if (speed > 0.12) {
            // 2. Continuous leg-meniscus & drag ripple ring around submerged moving leg
            this.waterFx.spawnRipple(
              pawX,
              waterY,
              pawZ,
              0.12 * sc,
              (0.76 + speedNorm * 0.44) * sc,
              1.05,
              0.56 + speedNorm * 0.16,
              fwdX * 0.08 + 0.12,
              fwdZ * 0.08 - 0.04,
            );
            if (speedNorm > 0.38 && tb.rand() < 0.45) {
              this.waterFx.spawnSplash(pawX, waterY, pawZ, 0.22 + speedNorm * 0.42, fwdX, fwdZ);
            }
            tb.pawRippleTimer[p] = THREE.MathUtils.lerp(0.34, 0.16, speedNorm);
          } else {
            // 3. Delicate slow standing ripples when tiger pauses briefly in shallow water
            this.waterFx.spawnRipple(
              pawX,
              waterY,
              pawZ,
              0.11 * sc,
              0.58 * sc,
              1.35,
              0.38,
              0.12,
              -0.04,
            );
            tb.pawRippleTimer[p] = 0.85 + tb.rand() * 0.45;
          }
        }
      } else {
        tb.pawRippleTimer[p] = 0;
      }

      tb.pawWaterActive[p] = inWater;
      tb.prevPawSine[p] = currSine;
    }

    // 4. Broad trailing V-wake / chest displacement wave behind wading tiger
    if (anyPawInWater && tb.wadeFactor > 0.22 && speed > 0.22) {
      tb.bodyWakeTimer -= dt;
      if (tb.bodyWakeTimer <= 0) {
        const wakeX = actor.posX + fwdX * 0.14 * sc;
        const wakeZ = actor.posZ + fwdZ * 0.14 * sc;
        this.waterFx.spawnRipple(
          wakeX,
          waterY,
          wakeZ,
          0.26 * sc,
          (1.52 + speedNorm * 0.68) * sc,
          1.62,
          0.48 + speedNorm * 0.14,
          -fwdX * 0.14 + 0.14,
          -fwdZ * 0.14 - 0.04,
        );
        tb.bodyWakeTimer = THREE.MathUtils.lerp(0.38, 0.20, speedNorm);
      }
    } else {
      tb.bodyWakeTimer = 0.08;
    }
  }

  private findNearestVisibleDeer(x: number, z: number, maxRange: number): DeerBrain | null {
    let best: DeerBrain | null = null;
    let bestD = maxRange;
    for (let i = 0; i < this.deer.length; i++) {
      const d = this.deer[i];
      if (!d.actor.active || !d.actor.group.visible) continue;
      const dist = Math.hypot(d.actor.posX - x, d.actor.posZ - z);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  private findNearestVisibleTiger(x: number, z: number, maxRange: number): TigerBrain | null {
    let best: TigerBrain | null = null;
    let bestD = maxRange;
    for (let i = 0; i < this.tigers.length; i++) {
      const tb = this.tigers[i];
      if (!tb.actor.active || !tb.actor.group.visible) continue;
      const dist = Math.hypot(tb.actor.posX - x, tb.actor.posZ - z);
      if (dist < bestD) {
        bestD = dist;
        best = tb;
      }
    }
    return best;
  }

  // ===========================================================================
  // GIANT RETICULATED PYTHON: GROUND SINUOUS TRAIL + TREE CLIMBING & WRAPPING
  // ===========================================================================

  private updatePython(py: PythonBrain, t: number, dt: number): void {
    const actor = py.actor;
    const targetS = actor.active ? actor.baseScale : 0.0001;
    actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 5.0, dt);
    actor.group.visible = actor.currentScale > 0.02;
    if (!actor.group.visible) return;
    actor.group.scale.setScalar(actor.currentScale);

    py.stateTimer -= dt;
    if (py.climbCooldown > 0) py.climbCooldown -= dt;
    py.breathePhase += dt * 1.35;

    const snakeSurfaceOffset = 0.115 * actor.baseScale;
    const isArboreal =
      py.state === 'climbing_up' ||
      py.state === 'trunk_perch' ||
      py.state === 'branch_crawl' ||
      py.state === 'branch_perch' ||
      py.state === 'climbing_down';

    if (py.state === 'ground_crawl') {
      const distDest = Math.hypot(py.destX - py.headX, py.destZ - py.headZ);
      if (distDest < 1.1 || py.stateTimer <= 0) {
        const roll = py.rand();
        if (py.climbCooldown <= 0 && roll < 0.48) {
          const treeIdx = this.pickClimbableTreeForPython(py);
          if (treeIdx >= 0) {
            py.targetTreeIdx = treeIdx;
            py.state = 'approaching_tree';
            py.stateTimer = 26;
          } else {
            this.assignNewPythonDestination(py);
            py.stateTimer = randRange(py.rand, 9, 16);
          }
        } else if (roll < 0.72) {
          py.state = 'ground_rest';
          py.stateTimer = randRange(py.rand, 7.5, 14.5);
        } else {
          this.assignNewPythonDestination(py);
          py.stateTimer = randRange(py.rand, 10, 17);
        }
      }

      py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, py.crawlSpeed, 2.2, dt);
      py.waveAmpBlend = THREE.MathUtils.damp(py.waveAmpBlend, 1.0, 2.0, dt);
      this.advancePythonOnGround(py, py.destX, py.destZ, -1, t, dt);
    } else if (py.state === 'ground_rest') {
      py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, 0, 2.4, dt);
      py.waveAmpBlend = THREE.MathUtils.damp(py.waveAmpBlend, 0.25, 1.5, dt);
      if (py.currentSpeed > 0.02) {
        this.advancePythonOnGround(py, py.destX, py.destZ, -1, t, dt);
      }
      if (py.stateTimer <= 0) {
        if (py.climbCooldown <= 0 && py.rand() < 0.55) {
          const treeIdx = this.pickClimbableTreeForPython(py);
          if (treeIdx >= 0) {
            py.targetTreeIdx = treeIdx;
            py.state = 'approaching_tree';
            py.stateTimer = 26;
          } else {
            py.state = 'ground_crawl';
            this.assignNewPythonDestination(py);
            py.stateTimer = randRange(py.rand, 10, 16);
          }
        } else {
          py.state = 'ground_crawl';
          this.assignNewPythonDestination(py);
          py.stateTimer = randRange(py.rand, 10, 16);
        }
      }
    } else if (py.state === 'approaching_tree') {
      const tree = this.trees[py.targetTreeIdx];
      if (!tree || py.stateTimer <= 0) {
        py.state = 'ground_crawl';
        py.targetTreeIdx = -1;
        this.assignNewPythonDestination(py);
        py.stateTimer = randRange(py.rand, 8, 14);
      } else {
        // Aim smoothly for a tangent point on the base of the trunk so transition onto bark is seamless
        const angleFromTree = Math.atan2(py.headZ - tree.z, py.headX - tree.x);
        const entryR = trunkRadiusAtU(tree, 0.04) + snakeSurfaceOffset + 0.14;
        const entryX = tree.x + Math.cos(angleFromTree) * entryR;
        const entryZ = tree.z + Math.sin(angleFromTree) * entryR;
        const distEntry = Math.hypot(entryX - py.headX, entryZ - py.headZ);

        py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, py.crawlSpeed * 0.95, 2.2, dt);
        py.waveAmpBlend = THREE.MathUtils.damp(
          py.waveAmpBlend,
          THREE.MathUtils.clamp(distEntry / 1.8, 0.0, 1.0),
          3.2,
          dt,
        );
        this.advancePythonOnGround(py, entryX, entryZ, py.targetTreeIdx, t, dt);

        if (distEntry < 0.34) {
          // Seamless handoff from mossy ground onto helical trunk climb!
          py.state = 'climbing_up';
          py.trunkU = 0.04;
          py.spiralAngle = Math.atan2(py.headZ - tree.z, py.headX - tree.x);
          py.spiralDir = py.rand() < 0.5 ? 1 : -1;
          py.targetTrunkU = randRange(py.rand, 0.46, 0.68);
          py.stateTimer = 32;
        }
      }
    } else if (py.state === 'climbing_up') {
      const tree = this.trees[py.targetTreeIdx];
      if (!tree) {
        py.state = 'ground_crawl';
      } else {
        const climbSpeed = py.crawlSpeed * 0.84;
        py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, climbSpeed, 2.4, dt);
        py.waveAmpBlend = THREE.MathUtils.damp(py.waveAmpBlend, 0.0, 3.0, dt);

        // Helical ascent: slow graceful wrap (~1.4 turns over the trunk height, never tightly coiled or fast)
        const r = trunkRadiusAtU(tree, py.trunkU) + snakeSurfaceOffset;
        const verticalSlope = 0.42; // rises smoothly while spiraling around bark
        const arcMove = py.currentSpeed * dt;
        const du = (arcMove * verticalSlope) / Math.max(4.0, tree.height * 0.92);
        const dAng = (arcMove * Math.sqrt(1 - verticalSlope * verticalSlope)) / Math.max(0.28, r);

        py.trunkU = Math.min(py.targetTrunkU, py.trunkU + du);
        py.spiralAngle += dAng * py.spiralDir;

        evaluateTreeWrapPoint(tree, py.trunkU, py.spiralAngle, snakeSurfaceOffset, _pyTargetPos, _pyTargetNorm);

        // Smooth blend on entry from ground so head lifts gently onto bark with zero snap
        const blendK = 1 - Math.exp(-6.5 * dt);
        py.headX = THREE.MathUtils.lerp(py.headX, _pyTargetPos.x, blendK);
        py.headY = THREE.MathUtils.lerp(py.headY, _pyTargetPos.y, blendK);
        py.headZ = THREE.MathUtils.lerp(py.headZ, _pyTargetPos.z, blendK);

        this.pushPythonTrailHead(
          py,
          py.headX,
          py.headY,
          py.headZ,
          _pyTargetNorm.x,
          _pyTargetNorm.y,
          _pyTargetNorm.z,
          1,
        );

        if (py.trunkU >= py.targetTrunkU - 0.01) {
          // Decide whether to perch wrapped on trunk OR glide out onto a nearby primary branch
          const branchIdx = this.findReachableBranch(tree, py.trunkU);
          if (branchIdx >= 0 && py.rand() < 0.48) {
            py.targetBranchIdx = branchIdx;
            py.branchT = 0.04;
            py.branchReturning = false;
            py.state = 'branch_crawl';
            py.stateTimer = 22;
          } else {
            py.state = 'trunk_perch';
            py.stateTimer = randRange(py.rand, 10.0, 18.0);
          }
        }
      }
    } else if (py.state === 'trunk_perch') {
      py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, 0, 2.5, dt);
      py.waveAmpBlend = THREE.MathUtils.damp(py.waveAmpBlend, 0.0, 3.0, dt);
      if (py.stateTimer <= 0) {
        const tree = this.trees[py.targetTreeIdx];
        if (tree && py.trunkU < 0.62 && py.rand() < 0.36) {
          // Continue climbing a bit higher before eventually descending
          py.targetTrunkU = Math.min(0.72, py.trunkU + randRange(py.rand, 0.1, 0.16));
          py.state = 'climbing_up';
          py.stateTimer = 18;
        } else {
          py.state = 'climbing_down';
          py.stateTimer = 34;
        }
      }
    } else if (py.state === 'branch_crawl') {
      const tree = this.trees[py.targetTreeIdx];
      const branch = tree?.branches[py.targetBranchIdx];
      if (!tree || !branch) {
        py.state = 'climbing_down';
      } else {
        const crawlSpeed = py.crawlSpeed * 0.72;
        py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, crawlSpeed, 2.4, dt);
        py.waveAmpBlend = THREE.MathUtils.damp(py.waveAmpBlend, 0.0, 3.0, dt);

        const branchLen = Math.max(1.8, branch.curve.getLength());
        const dtBranch = (py.currentSpeed * dt) / branchLen;

        if (!py.branchReturning) {
          py.branchT = Math.min(0.76, py.branchT + dtBranch);
          if (py.branchT >= 0.74) {
            py.state = 'branch_perch';
            py.stateTimer = randRange(py.rand, 9.0, 15.0);
          }
        } else {
          py.branchT = Math.max(0.03, py.branchT - dtBranch);
          if (py.branchT <= 0.04) {
            // Smoothly rejoin trunk descent
            py.trunkU = branch.startU;
            py.state = 'climbing_down';
            py.stateTimer = 34;
          }
        }

        const wrapAng = Math.sin(py.branchT * Math.PI * 2.2) * 0.85;
        evaluateBranchWrapPoint(tree, branch, py.branchT, wrapAng, snakeSurfaceOffset * 0.9, _pyTargetPos, _pyTargetNorm);
        const blendK = 1 - Math.exp(-5.5 * dt);
        py.headX = THREE.MathUtils.lerp(py.headX, _pyTargetPos.x, blendK);
        py.headY = THREE.MathUtils.lerp(py.headY, _pyTargetPos.y, blendK);
        py.headZ = THREE.MathUtils.lerp(py.headZ, _pyTargetPos.z, blendK);

        this.pushPythonTrailHead(
          py,
          py.headX,
          py.headY,
          py.headZ,
          _pyTargetNorm.x,
          _pyTargetNorm.y,
          _pyTargetNorm.z,
          1,
        );
      }
    } else if (py.state === 'branch_perch') {
      py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, 0, 2.5, dt);
      if (py.stateTimer <= 0) {
        py.branchReturning = true;
        py.state = 'branch_crawl';
        py.stateTimer = 22;
      }
    } else if (py.state === 'climbing_down') {
      const tree = this.trees[py.targetTreeIdx];
      if (!tree) {
        py.state = 'ground_crawl';
      } else {
        const descSpeed = py.crawlSpeed * 0.82;
        py.currentSpeed = THREE.MathUtils.damp(py.currentSpeed, descSpeed, 2.4, dt);
        py.waveAmpBlend = THREE.MathUtils.damp(py.waveAmpBlend, 0.0, 3.0, dt);

        const r = trunkRadiusAtU(tree, py.trunkU) + snakeSurfaceOffset;
        const verticalSlope = 0.44;
        const arcMove = py.currentSpeed * dt;
        const du = (arcMove * verticalSlope) / Math.max(4.0, tree.height * 0.92);
        const dAng = (arcMove * Math.sqrt(1 - verticalSlope * verticalSlope)) / Math.max(0.28, r);

        py.trunkU = Math.max(0.03, py.trunkU - du);
        py.spiralAngle += dAng * py.spiralDir; // continue spiraling smoothly downward

        evaluateTreeWrapPoint(tree, py.trunkU, py.spiralAngle, snakeSurfaceOffset, _pyTargetPos, _pyTargetNorm);

        const blendK = 1 - Math.exp(-6.0 * dt);
        py.headX = THREE.MathUtils.lerp(py.headX, _pyTargetPos.x, blendK);
        py.headY = THREE.MathUtils.lerp(py.headY, _pyTargetPos.y, blendK);
        py.headZ = THREE.MathUtils.lerp(py.headZ, _pyTargetPos.z, blendK);

        this.pushPythonTrailHead(
          py,
          py.headX,
          py.headY,
          py.headZ,
          _pyTargetNorm.x,
          _pyTargetNorm.y,
          _pyTargetNorm.z,
          1,
        );

        if (py.trunkU <= 0.04) {
          // Smoothly flow off the trunk base outward onto the forest floor!
          const exitAngle = py.spiralAngle + py.spiralDir * 0.35;
          py.headingY = Math.atan2(-Math.sin(exitAngle), Math.cos(exitAngle));
          py.state = 'ground_crawl';
          py.climbCooldown = randRange(py.rand, 14.0, 24.0);
          py.targetTreeIdx = -1;
          this.assignNewPythonDestination(py);
          py.stateTimer = randRange(py.rand, 11.0, 18.0);
        }
      }
    }

    // Advance serpentine travelling wave phase proportional to actual crawl velocity
    py.wavePhase += dt * (py.currentSpeed * 5.2 + 0.18);

    // Sample all 36 anatomical rings along the continuous 3D trail buffer & deform python mesh
    this.deformPythonFromTrail(py, t, isArboreal);
  }

  private advancePythonOnGround(
    py: PythonBrain,
    targetX: number,
    targetZ: number,
    ignoreTreeIdx: number,
    t: number,
    dt: number,
  ): void {
    let sx = targetX - py.headX;
    let sz = targetZ - py.headZ;
    const len = Math.hypot(sx, sz);
    if (len > 0.001) {
      sx /= len;
      sz /= len;
    } else {
      sx = Math.cos(py.headingY);
      sz = -Math.sin(py.headingY);
    }

    // Gentle serpentine wandering curve on the forest floor
    const wander = Math.sin(t * 0.42 + py.wanderPhase) * 0.28;
    sx += -sz * wander;
    sz += sx * wander;

    // Obstacle avoidance (ignore target climb tree when approaching its trunk)
    const ignoreTree = ignoreTreeIdx >= 0 ? this.trees[ignoreTreeIdx] : null;
    for (let o = 0; o < this.obstacles.length; o++) {
      const obs = this.obstacles[o];
      if (ignoreTree && Math.hypot(obs.x - ignoreTree.x, obs.z - ignoreTree.z) < 0.65) {
        continue;
      }
      const dx = py.headX - obs.x;
      const dz = py.headZ - obs.z;
      const avoidD = obs.radius + 0.85;
      const distSq = dx * dx + dz * dz;
      if (distSq < avoidD * avoidD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const str = Math.pow(1 - dist / avoidD, 1.4) * 2.0;
        sx += (nx - nz * py.actor.steerBias * 0.6) * str;
        sz += (nz + nx * py.actor.steerBias * 0.6) * str;
      }
    }

    // Stay on dry forest floor outside the river channel & arena rim
    const probeX = py.headX + sx * 1.4;
    const probeZ = py.headZ + sz * 1.4;
    if (!this.isDryForestPoint(probeX, probeZ)) {
      const dry = this.getDryUphillVector(py.headX, py.headZ);
      sx += dry.x * 2.4;
      sz += dry.z * 2.4;
    }

    const desiredH = Math.atan2(-sz, sx);
    const diff = wrapAngle(desiredH - py.headingY);
    py.headingY += diff * Math.min(1, 1.85 * dt); // slow gradual serpentine turning

    py.headX += Math.cos(py.headingY) * py.currentSpeed * dt;
    py.headZ += -Math.sin(py.headingY) * py.currentSpeed * dt;

    // Clamp softly within broad rainforest arena
    const rad = Math.hypot(py.headX, py.headZ);
    if (rad > 23.5) {
      py.headX *= 23.5 / rad;
      py.headZ *= 23.5 / rad;
    }

    const groundY = groundHeightAt('hutan', py.headX, py.headZ);
    const targetHeadY = groundY + 0.095 * py.actor.baseScale;
    py.headY = THREE.MathUtils.lerp(py.headY, targetHeadY, 1 - Math.exp(-7.0 * dt));

    this.pushPythonTrailHead(py, py.headX, py.headY, py.headZ, 0, 1, 0, 0);
  }

  private assignNewPythonDestination(py: PythonBrain): void {
    const next = this.pickHabitatSpot(
      py.rand,
      py.headX,
      py.headZ,
      py.prevDestX,
      py.prevDestZ,
      8.5,
      22.0,
      0.95,
    );
    py.prevDestX = py.destX;
    py.prevDestZ = py.destZ;
    py.destX = next.x;
    py.destZ = next.z;
  }

  private findReachableBranch(tree: ClimbableTreeTarget, trunkU: number): number {
    let bestIdx = -1;
    let bestDiff = 0.14;
    for (let i = 0; i < tree.branches.length; i++) {
      const diff = Math.abs(tree.branches[i].startU - trunkU);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private deformPythonFromTrail(py: PythonBrain, t: number, isArboreal: boolean): void {
    const rig = py.actor.parts?.pythonRig;
    if (!rig || py.trailCount < 2) return;

    const scale = Math.max(0.05, py.actor.currentScale);
    const invScale = 1 / scale;
    const rings = rig.rings;
    const totalWorldLen = rig.totalLength * scale;

    // Walk along the stored trail buffer once (O(rings + trailCount)) to sample exact arc-length rings
    let tIdx = 0;
    let accArc = 0;
    let segLen = 0;
    let lastX = py.trailX[0];
    let lastY = py.trailY[0];
    let lastZ = py.trailZ[0];

    for (let r = 0; r < rings; r++) {
      const s = rig.ringS[r];
      const desiredArc = s * totalWorldLen;

      while (tIdx < py.trailCount - 1) {
        const nx = py.trailX[tIdx + 1];
        const ny = py.trailY[tIdx + 1];
        const nz = py.trailZ[tIdx + 1];
        segLen = Math.hypot(nx - lastX, ny - lastY, nz - lastZ);
        if (accArc + segLen >= desiredArc || tIdx === py.trailCount - 2) {
          break;
        }
        accArc += segLen;
        lastX = nx;
        lastY = ny;
        lastZ = nz;
        tIdx++;
      }

      const nextIdx = Math.min(py.trailCount - 1, tIdx + 1);
      const frac = segLen > 1e-5 ? THREE.MathUtils.clamp((desiredArc - accArc) / segLen, 0, 1) : 0;

      let wx = THREE.MathUtils.lerp(py.trailX[tIdx], py.trailX[nextIdx], frac);
      let wy = THREE.MathUtils.lerp(py.trailY[tIdx], py.trailY[nextIdx], frac);
      let wz = THREE.MathUtils.lerp(py.trailZ[tIdx], py.trailZ[nextIdx], frac);
      const ux = THREE.MathUtils.lerp(py.trailUpX[tIdx], py.trailUpX[nextIdx], frac);
      const uy = THREE.MathUtils.lerp(py.trailUpY[tIdx], py.trailUpY[nextIdx], frac);
      const uz = THREE.MathUtils.lerp(py.trailUpZ[tIdx], py.trailUpZ[nextIdx], frac);
      const ringOnTree = py.trailOnTree[tIdx] === 1 || py.trailOnTree[nextIdx] === 1;

      // Apply authentic lateral serpentine body wave ONLY on ground segments (smoothly zero on bark!)
      if (!ringOnTree && py.waveAmpBlend > 0.01) {
        const prevIdx = Math.max(0, tIdx - 1);
        let tx = py.trailX[prevIdx] - py.trailX[nextIdx];
        let tz = py.trailZ[prevIdx] - py.trailZ[nextIdx];
        const tLen = Math.hypot(tx, tz) || 1;
        tx /= tLen;
        tz /= tLen;
        // Lateral right perpendicular in XZ plane
        const latX = -tz;
        const latZ = tx;

        const waveEnv =
          (0.045 + 0.195 * Math.sin(Math.min(1, s * 1.15) * Math.PI * 0.88) + 0.04 * s) *
          py.waveAmpBlend *
          scale;
        const lateralShift =
          Math.sin(py.wavePhase - s * 7.6) * waveEnv +
          Math.sin(py.wavePhase * 0.48 - s * 3.4) * waveEnv * 0.2;

        wx += latX * lateralShift;
        wz += latZ * lateralShift;

        // Ground every ring directly onto terrain contour + anatomical belly radius + slight neck lift
        const neckLift = Math.pow(Math.max(0, 1 - s / 0.14), 2) * 0.032 * scale;
        const ringRadWorld = rig.ringRadius[r] * scale;
        wy = groundHeightAt('hutan', wx, wz) + ringRadWorld * 0.78 + 0.012 + neckLift;
      }

      const r3 = r * 3;
      py.ringPos[r3] = wx;
      py.ringPos[r3 + 1] = wy;
      py.ringPos[r3 + 2] = wz;
      py.ringUp[r3] = ux;
      py.ringUp[r3 + 1] = uy;
      py.ringUp[r3 + 2] = uz;
    }

    // Anchor actor group at mid-anterior body (ring 8) so selection ring, click raycasting, & frustum stay centered
    const anchorIdx = Math.min(rings - 1, 8) * 3;
    const anchorX = py.ringPos[anchorIdx];
    const anchorY = py.ringPos[anchorIdx + 1];
    const anchorZ = py.ringPos[anchorIdx + 2];

    py.actor.posX = anchorX;
    py.actor.posZ = anchorZ;
    py.actor.group.position.set(anchorX, anchorY, anchorZ);
    py.actor.group.rotation.set(0, 0, 0);

    // Hide flat ground contact shadow while elevated on a tree trunk/branch
    if (py.contactShadowObj) {
      const groundUnderAnchor = groundHeightAt('hutan', anchorX, anchorZ);
      py.contactShadowObj.visible = anchorY - groundUnderAnchor < 0.42;
    }

    // Subtle curious head look & slight lift when perched/resting vs focused forward gaze while crawling
    const isRestingOrPerched =
      py.state === 'ground_rest' || py.state === 'trunk_perch' || py.state === 'branch_perch';
    const headYawOffset = isRestingOrPerched
      ? Math.sin(t * 0.65 + py.wanderPhase) * 0.32
      : Math.sin(t * 1.15 + py.wanderPhase) * 0.11;
    const headPitchOffset = isRestingOrPerched
      ? (isArboreal ? 0.16 : 0.12) + Math.sin(t * 0.9 + py.wanderPhase) * 0.06
      : 0.04 + Math.sin(t * 1.5) * 0.02;

    updateReticulatedPythonWorldSpine(
      rig,
      py.ringPos,
      py.ringUp,
      anchorX,
      anchorY,
      anchorZ,
      invScale,
      t + py.wanderPhase,
      headYawOffset,
      headPitchOffset,
      py.breathePhase,
      isRestingOrPerched ? 0.72 : 1.05,
    );
  }
}
