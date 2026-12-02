import * as THREE from 'three';
import { AnimalModelType, DisturbanceMode } from '../types/ecosystem';
import {
  AnimatedActorParts,
  animateAnimalParts,
  updateReticulatedPythonWorldSpine,
  WildlifePoseHint,
} from './models/animals';
import { getSawahTerraceSample, groundHeightAt, sawahStreamCenterZ, sawahStreamHalfWidth } from './terrain';

export interface SawahActorRef {
  group: THREE.Group;
  parts?: AnimatedActorParts;
  modelType: AnimalModelType;
  baseScale: number;
  currentScale: number;
  active: boolean;
  posX: number;
  posZ: number;
  headingY: number;
  altitude: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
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

export interface SawahProducerRef {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  baseScale: number;
  currentScale: number;
  active: boolean;
  phase: number;
}

type RatState =
  | 'seeking_padi'
  | 'eating_padi'
  | 'sniff_pause'
  | 'scurrying'
  | 'fleeing'
  | 'captured_by_snake'
  | 'respawning';

type SnakeState =
  | 'patrolling'
  | 'stalking_rat'
  | 'strike_windup'
  | 'striking'
  | 'constricting'
  | 'swallowing'
  | 'post_meal_rest'
  | 'caught_by_eagle'
  | 'respawning';

type EagleState =
  | 'soaring'
  | 'lining_up'
  | 'swooping'
  | 'carrying_snake'
  | 'releasing';

interface RatBrain {
  actor: SawahActorRef;
  index: number;
  rand: () => number;
  state: RatState;
  stateTimer: number;
  destX: number;
  destZ: number;
  targetProducer: SawahProducerRef | null;
  eatFaceYaw: number;
  moveWeight: number;
  runBlend: number;
  eatBlend: number;
  captor: SnakeBrain | null;
  captureX: number;
  captureY: number;
  captureZ: number;
  captureTimer: number;
  captureScaleMult: number;
  respawnFade: number;
}

const SNAKE_RINGS = 36;
const SNAKE_TRAIL_LEN = 180;
const SNAKE_TRAIL_STEP = 0.055; // ~9.9m path history

interface SnakeBrain {
  actor: SawahActorRef;
  index: number;
  rand: () => number;
  state: SnakeState;
  stateTimer: number;
  huntCooldown: number;
  destX: number;
  destZ: number;
  currentSpeed: number;
  slitherPhase: number;
  breathePhase: number;
  targetRat: RatBrain | null;
  capturedRat: RatBrain | null;
  eagleCaptor: EagleBrain | null;
  // Anchor & strike kinematics
  strikeStartX: number;
  strikeStartZ: number;
  strikeTargetX: number;
  strikeTargetZ: number;
  coilCenterX: number;
  coilCenterZ: number;
  coilBaseYaw: number;
  // Circular path trail for smooth ground-hugging terrace slithering
  trailX: Float32Array;
  trailZ: Float32Array;
  trailHead: number;
  trailAccum: number;
  // Zero-GC reusable spine buffers for updateReticulatedPythonWorldSpine
  spinePos: Float32Array;
  spineUp: Float32Array;
  // Saved snapshot at start of strike/coil for smooth blend
  snapSpinePos: Float32Array;
  contactShadow: THREE.Object3D | null;
  respawnFade: number;
}

interface EagleBrain {
  actor: SawahActorRef;
  index: number;
  rand: () => number;
  state: EagleState;
  stateTimer: number;
  huntCooldown: number;
  posY: number;
  velX: number;
  velY: number;
  velZ: number;
  soarAngle: number;
  soarRadius: number;
  soarAltitude: number;
  soarCenterX: number;
  soarCenterZ: number;
  targetSnake: SnakeBrain | null;
  // Dive Bezier control points
  diveStartX: number;
  diveStartY: number;
  diveStartZ: number;
  diveCtrlX: number;
  diveCtrlY: number;
  diveCtrlZ: number;
  diveDur: number;
  // Carry climb trajectory
  carryHeading: number;
  carryStartX: number;
  carryStartY: number;
  carryStartZ: number;
  carryDur: number;
  // Smooth animated flight hints
  swoopWeight: number;
  flapBoost: number;
  talonExtend: number;
  // Exact world-space talon clutch point (read directly by captured snake)
  clutchX: number;
  clutchY: number;
  clutchZ: number;
}

interface GrainCrumb {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

function makeSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Clamp a ground coordinate safely onto the southern/central playable paddy terraces
 * strictly south of the meandering irrigation stream so rats & pythons never walk through deep water.
 */
function clampToSawahLand(x: number, z: number): { x: number; z: number } {
  const cx = THREE.MathUtils.clamp(x, -21.5, 21.5);
  const minSouthZ = sawahStreamCenterZ(cx) + sawahStreamHalfWidth(cx) + 1.05;
  const cz = THREE.MathUtils.clamp(z, minSouthZ, 19.5);
  return { x: cx, z: cz };
}

function pickGoodSawahPoint(rand: () => number, preferCenter = false): { x: number; z: number } {
  for (let tries = 0; tries < 14; tries++) {
    const xRange = preferCenter ? 15.8 : 20.5;
    const x = (rand() * 2 - 1) * xRange;
    const minZ = sawahStreamCenterZ(x) + sawahStreamHalfWidth(x) + 1.25;
    const maxZ = preferCenter ? 15.5 : 18.8;
    const z = minZ + rand() * Math.max(1.5, maxZ - minZ);
    const sample = getSawahTerraceSample(x, z);
    if (sample.isStream < 0.05 && sample.plotVariant !== 'water') {
      return { x, z };
    }
  }
  return clampToSawahPointFallback(rand);
}

function clampToSawahPointFallback(rand: () => number): { x: number; z: number } {
  const x = (rand() * 2 - 1) * 16.5;
  const minZ = sawahStreamCenterZ(x) + sawahStreamHalfWidth(x) + 1.6;
  return { x, z: minZ + rand() * 14.0 };
}

const _eaglePoseHint: WildlifePoseHint = {
  eagleHint: {
    swoopWeight: 0,
    flapBoost: 0,
    talonExtend: 0,
    headPitch: -0.1,
  },
};

export class SawahFoodChainSystem {
  public readonly fxGroup: THREE.Group;

  private rats: RatBrain[] = [];
  private snakes: SnakeBrain[] = [];
  private eagles: EagleBrain[] = [];
  private producers: SawahProducerRef[] = [];
  private crumbs: GrainCrumb[] = [];
  private crumbCursor = 0;
  private crumbSpawnTimer = 0;

  constructor(producers: SawahProducerRef[]) {
    this.producers = producers;
    this.fxGroup = new THREE.Group();
    this.fxGroup.name = 'SawahFoodChainFX';

    // Lightweight pooled golden rice-grain & leaf-nibble crumbs (zero runtime allocations!)
    const crumbGeo = new THREE.DodecahedronGeometry(0.032, 0);
    const crumbMat = new THREE.MeshStandardMaterial({
      color: 0xe6c85c,
      roughness: 0.72,
      metalness: 0.04,
    });
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(crumbGeo, crumbMat);
      mesh.visible = false;
      mesh.scale.set(1.3, 0.75, 0.85);
      this.fxGroup.add(mesh);
      this.crumbs.push({
        mesh,
        active: false,
        age: 0,
        life: 0.6,
        vx: 0,
        vy: 0,
        vz: 0,
      });
    }
  }

  public registerActor(actor: SawahActorRef, speciesIndex: number): void {
    const rand = makeSeededRand(7331 + speciesIndex * 977 + actor.modelType.charCodeAt(0) * 31);

    if (actor.modelType === 'tikus') {
      // Spread field rats broadly across foreground, east/west bunds, and outer paddy terraces!
      const reachableProds = this.getReachableProducers();
      const sectorX = -17.5 + ((speciesIndex * 7.3) % 35.0);
      const sectorMinZ = sawahStreamCenterZ(sectorX) + sawahStreamHalfWidth(sectorX) + 1.5;
      const sectorZ = sectorMinZ + ((speciesIndex * 4.7) % Math.max(3.0, 18.2 - sectorMinZ));
      let startPos = clampToSawahLand(sectorX + (rand() - 0.5) * 2.4, sectorZ + (rand() - 0.5) * 2.0);
      let initialProd: SawahProducerRef | null = null;
      if (reachableProds.length > 0 && speciesIndex % 2 === 0) {
        const prod = reachableProds[(speciesIndex * 3) % reachableProds.length];
        const ang = rand() * Math.PI * 2;
        const clamped = clampToSawahLand(prod.x + Math.cos(ang) * 0.95, prod.z + Math.sin(ang) * 0.95);
        startPos = clamped;
        initialProd = prod;
      }

      actor.posX = startPos.x;
      actor.posZ = startPos.z;
      const startEating = initialProd !== null && speciesIndex % 2 === 0;
      const faceYaw = initialProd
        ? Math.atan2(-(initialProd.z - startPos.z), initialProd.x - startPos.x)
        : rand() * Math.PI * 2;
      actor.headingY = faceYaw;

      this.rats.push({
        actor,
        index: speciesIndex,
        rand,
        state: startEating ? 'eating_padi' : 'seeking_padi',
        stateTimer: startEating ? 3.5 + rand() * 3.5 : 0.4 + rand() * 1.2,
        destX: initialProd ? startPos.x : startPos.x + (rand() * 2 - 1) * 5.0,
        destZ: initialProd ? startPos.z : startPos.z + (rand() * 2 - 1) * 4.0,
        targetProducer: initialProd,
        eatFaceYaw: faceYaw,
        moveWeight: startEating ? 0 : 1,
        runBlend: 0,
        eatBlend: startEating ? 1 : 0,
        captor: null,
        captureX: startPos.x,
        captureY: groundHeightAt('sawah', startPos.x, startPos.z),
        captureZ: startPos.z,
        captureTimer: 0,
        captureScaleMult: 1,
        respawnFade: 1,
      });
    } else if (actor.modelType === 'ular') {
      // Spread pythons broadly across left, center, right, foreground & far paddy terraces
      const startSlots: Array<[number, number]> = [
        [-14.5, 4.6],
        [13.8, 3.2],
        [0.8, 13.6],
        [-17.4, 11.4],
        [16.6, 12.8],
        [-7.6, 16.5],
        [9.2, 1.4],
        [-9.8, 8.4],
      ];
      const slot = startSlots[speciesIndex % startSlots.length];
      const startPos = clampToSawahLand(slot[0], slot[1]);
      actor.posX = startPos.x;
      actor.posZ = startPos.z;
      actor.headingY = rand() * Math.PI * 2;

      const trailX = new Float32Array(SNAKE_TRAIL_LEN);
      const trailZ = new Float32Array(SNAKE_TRAIL_LEN);
      const backX = -Math.cos(actor.headingY);
      const backZ = Math.sin(actor.headingY);
      for (let k = 0; k < SNAKE_TRAIL_LEN; k++) {
        trailX[k] = startPos.x + backX * k * SNAKE_TRAIL_STEP;
        trailZ[k] = startPos.z + backZ * k * SNAKE_TRAIL_STEP;
      }

      const contactShadow =
        actor.group.children.find(
          (ch) => (ch as THREE.Mesh).isMesh && (ch as THREE.Mesh).geometry?.type === 'PlaneGeometry',
        ) ?? null;

      const dest = pickGoodSawahPoint(rand, true);
      this.snakes.push({
        actor,
        index: speciesIndex,
        rand,
        state: 'patrolling',
        stateTimer: 2.5 + rand() * 2.5,
        // Stagger initial snake hunts naturally so pythons patrol calmly before stalking
        huntCooldown: speciesIndex === 0 ? 7.5 : 22.0 + speciesIndex * 11.0,
        destX: dest.x,
        destZ: dest.z,
        currentSpeed: 1.38,
        slitherPhase: rand() * Math.PI * 2,
        breathePhase: rand() * Math.PI * 2,
        targetRat: null,
        capturedRat: null,
        eagleCaptor: null,
        strikeStartX: startPos.x,
        strikeStartZ: startPos.z,
        strikeTargetX: startPos.x,
        strikeTargetZ: startPos.z,
        coilCenterX: startPos.x,
        coilCenterZ: startPos.z,
        coilBaseYaw: actor.headingY,
        trailX,
        trailZ,
        trailHead: 0,
        trailAccum: 0,
        spinePos: new Float32Array(SNAKE_RINGS * 3),
        spineUp: new Float32Array(SNAKE_RINGS * 3),
        snapSpinePos: new Float32Array(SNAKE_RINGS * 3),
        contactShadow,
        respawnFade: 1,
      });
    } else if (actor.modelType === 'elang') {
      const soarAngle = (speciesIndex * Math.PI) + 0.55;
      const soarRadius = 13.5 + speciesIndex * 4.2;
      const soarAltitude = 7.4 + speciesIndex * 1.25;
      const cx = 0.2;
      const cz = 3.2;
      const sx = cx + Math.cos(soarAngle) * soarRadius;
      const sz = cz + Math.sin(soarAngle) * soarRadius;
      actor.posX = sx;
      actor.posZ = sz;
      actor.headingY = Math.atan2(-Math.cos(soarAngle), -Math.sin(soarAngle));

      this.eagles.push({
        actor,
        index: speciesIndex,
        rand,
        state: 'soaring',
        stateTimer: 4.0,
        // Stagger eagle swoops so raptors soar gracefully over the terraces between hunts
        huntCooldown: speciesIndex === 0 ? 12.5 : 28.0 + speciesIndex * 10.0,
        posY: soarAltitude,
        velX: 0,
        velY: 0,
        velZ: 0,
        soarAngle,
        soarRadius,
        soarAltitude,
        soarCenterX: cx,
        soarCenterZ: cz,
        targetSnake: null,
        diveStartX: sx,
        diveStartY: soarAltitude,
        diveStartZ: sz,
        diveCtrlX: sx,
        diveCtrlY: soarAltitude * 0.5,
        diveCtrlZ: sz,
        diveDur: 1.75,
        carryHeading: 0,
        carryStartX: sx,
        carryStartY: 1,
        carryStartZ: sz,
        carryDur: 5.8,
        swoopWeight: 0,
        flapBoost: 0,
        talonExtend: 0,
        clutchX: sx,
        clutchY: soarAltitude - 0.5,
        clutchZ: sz,
      });
    }
  }

  private getReachableProducers(): SawahProducerRef[] {
    const out: SawahProducerRef[] = [];
    for (let i = 0; i < this.producers.length; i++) {
      const p = this.producers[i];
      if (!p.active || p.currentScale < 0.35) continue;
      const minSouthZ = sawahStreamCenterZ(p.x) + sawahStreamHalfWidth(p.x) + 0.65;
      if (p.z >= minSouthZ && p.z <= 19.2 && Math.abs(p.x) <= 21.0) {
        out.push(p);
      }
    }
    return out;
  }

  private spawnGrainCrumb(x: number, y: number, z: number, rand: () => number): void {
    const c = this.crumbs[this.crumbCursor % this.crumbs.length];
    this.crumbCursor++;
    c.active = true;
    c.age = 0;
    c.life = 0.48 + rand() * 0.32;
    c.mesh.visible = true;
    c.mesh.position.set(x, y, z);
    c.mesh.rotation.set(rand() * 6, rand() * 6, rand() * 6);
    c.vx = (rand() - 0.5) * 0.72;
    c.vy = 0.65 + rand() * 0.65;
    c.vz = (rand() - 0.5) * 0.72;
  }

  private isAnySnakeCurrentlyHunting(exclude?: SnakeBrain): boolean {
    for (let i = 0; i < this.snakes.length; i++) {
      const s = this.snakes[i];
      if (s === exclude || !s.actor.active) continue;
      if (
        s.state === 'stalking_rat' ||
        s.state === 'strike_windup' ||
        s.state === 'striking' ||
        s.state === 'constricting' ||
        s.state === 'swallowing'
      ) {
        return true;
      }
    }
    return false;
  }

  private isAnyEagleCurrentlyHunting(exclude?: EagleBrain): boolean {
    for (let i = 0; i < this.eagles.length; i++) {
      const e = this.eagles[i];
      if (e === exclude || !e.actor.active) continue;
      if (e.state !== 'soaring') return true;
    }
    return false;
  }

  public update(
    t: number,
    dt: number,
    disturbance: DisturbanceMode,
    surgeSpeedBoost: number,
  ): void {
    const noProducers = disturbance === 'produsen_rusak';
    const noConsumers1 = disturbance === 'konsumen_hilang';
    const noPredator1 = disturbance === 'predator_menengah_turun';
    const noPredator2 = disturbance === 'predator_puncak_hilang';

    this.crumbSpawnTimer = Math.max(0, this.crumbSpawnTimer - dt);

    // 1. Update Eagles first so exact world-space talon clutch coordinates are fresh for any carried snake!
    for (let i = 0; i < this.eagles.length; i++) {
      this.updateEagle(this.eagles[i], t, dt, noProducers || noConsumers1 || noPredator1, surgeSpeedBoost);
    }

    // 2. Update Pythons (patrolling, stalking rats, striking, 3D helical constricting, swallowing, or dangling in eagle talons)
    for (let i = 0; i < this.snakes.length; i++) {
      this.updateSnake(this.snakes[i], t, dt, noProducers || noConsumers1, noPredator2, surgeSpeedBoost);
    }

    // 3. Update Field Rats (seeking rice clumps, nibbling padi with MouseEatPadi, sniffing, fleeing snakes, or captured)
    for (let i = 0; i < this.rats.length; i++) {
      this.updateRat(this.rats[i], t, dt, noProducers, noPredator1, surgeSpeedBoost);
    }

    // 4. Update pooled golden rice-nibble grain flecks
    for (let i = 0; i < this.crumbs.length; i++) {
      const c = this.crumbs[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        c.mesh.visible = false;
        continue;
      }
      c.vy -= 3.2 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += 5.0 * dt;
      c.mesh.rotation.y += 4.2 * dt;
      const fade = 1 - c.age / c.life;
      c.mesh.scale.set(1.3 * fade, 0.75 * fade, 0.85 * fade);
    }
  }

  // ==========================================================================
  // A. FIELD RAT (TIKUS SAWAH) — FORAGING & EATING RICE PLANTS (PADI)
  // ==========================================================================
  private updateRat(
    rat: RatBrain,
    t: number,
    dt: number,
    noProducers: boolean,
    noPredator1: boolean,
    surgeSpeedBoost: number,
  ): void {
    const actor = rat.actor;

    // Visibility & smooth scale (respects population disturbance + snake consumption + respawn fade)
    const desiredScale = actor.active
      ? actor.baseScale * rat.captureScaleMult * rat.respawnFade
      : 0.0001;
    const scaleDampRate =
      rat.state === 'captured_by_snake'
        ? 10.0
        : noPredator1 && actor.active
          ? 9.2
          : 5.0;
    actor.currentScale = THREE.MathUtils.damp(actor.currentScale, desiredScale, scaleDampRate, dt);
    actor.group.visible = actor.currentScale > 0.015;
    if (!actor.active && !actor.group.visible) {
      // Cleanly detach from any captor if disturbance hid rats
      if (rat.captor) {
        if (rat.captor.capturedRat === rat) rat.captor.capturedRat = null;
        if (rat.captor.targetRat === rat) rat.captor.targetRat = null;
        rat.captor = null;
      }
      rat.captureScaleMult = 1;
      rat.respawnFade = 1;
      rat.state = 'seeking_padi';
      return;
    }
    actor.group.scale.setScalar(Math.max(0.001, actor.currentScale));

    // Handle captured state (held inside python's helical coils!)
    if (rat.state === 'captured_by_snake') {
      if (!rat.captor || !rat.captor.actor.active || (rat.captor.state !== 'constricting' && rat.captor.state !== 'swallowing')) {
        // Released or aborted -> quiet respawn
        rat.captor = null;
        rat.state = 'respawning';
        rat.stateTimer = 0;
        rat.respawnFade = 0.01;
        rat.captureScaleMult = 1;
        const fresh = pickGoodSawahPoint(rat.rand, false);
        actor.posX = fresh.x;
        actor.posZ = fresh.z;
        return;
      }

      rat.captureTimer += dt;
      // Struggles weakly for first ~2.0s inside coils, then goes still
      const struggle = Math.max(0, 1 - rat.captureTimer / 2.2);
      const jitterX = Math.sin(t * 24 + rat.index) * 0.025 * struggle;
      const jitterZ = Math.cos(t * 21 + rat.index) * 0.025 * struggle;
      const roll = Math.sin(t * 16 + rat.index) * 0.28 * struggle + (1 - struggle) * 0.55;

      actor.posX = rat.captureX;
      actor.posZ = rat.captureZ;
      actor.group.position.set(rat.captureX + jitterX, rat.captureY + 0.03, rat.captureZ + jitterZ);
      actor.group.rotation.set(roll, actor.headingY, 0.08 * (1 - struggle));

      if (actor.mixer && actor.actions) {
        if (actor.actions.run) actor.actions.run.setEffectiveWeight(struggle * 0.75);
        if (actor.actions.walk) actor.actions.walk.setEffectiveWeight(0);
        if (actor.actions.idle) actor.actions.idle.setEffectiveWeight(1 - struggle * 0.75);
        if (actor.actions.feed) actor.actions.feed.setEffectiveWeight(0);
        actor.mixer.timeScale = 0.35 + struggle * 1.45;
      }
      return;
    }

    // Handle smooth respawn fade-in after being consumed
    if (rat.state === 'respawning') {
      rat.stateTimer += dt;
      rat.respawnFade = smoothstep(0, 1.4, rat.stateTimer);
      rat.captureScaleMult = 1;
      const gy = groundHeightAt('sawah', actor.posX, actor.posZ);
      actor.group.position.set(actor.posX, gy, actor.posZ);
      actor.group.rotation.set(0, actor.headingY, 0);
      if (rat.stateTimer >= 1.5) {
        rat.respawnFade = 1;
        rat.state = 'seeking_padi';
        rat.stateTimer = 0.4;
      }
      return;
    }

    // Check if any nearby active python is stalking very close -> rodent flee impulse!
    if (rat.state !== 'fleeing') {
      for (let s = 0; s < this.snakes.length; s++) {
        const sn = this.snakes[s];
        if (!sn.actor.active || sn.state === 'caught_by_eagle' || sn.state === 'respawning') continue;
        // Let a rat that's eating padi be slightly distracted until the snake gets within ~1.9m (makes hunts exciting & realistic!)
        const alertDist = rat.state === 'eating_padi' ? 1.85 : 2.35;
        const dist = Math.hypot(sn.actor.posX - actor.posX, sn.actor.posZ - actor.posZ);
        if (dist < alertDist && sn.targetRat !== rat) {
          rat.state = 'fleeing';
          rat.stateTimer = 1.6 + rat.rand() * 1.0;
          const awayX = actor.posX - sn.actor.posX;
          const awayZ = actor.posZ - sn.actor.posZ;
          const len = Math.hypot(awayX, awayZ) || 1;
          const esc = clampToSawahLand(actor.posX + (awayX / len) * 4.5, actor.posZ + (awayZ / len) * 4.5);
          rat.destX = esc.x;
          rat.destZ = esc.z;
          rat.targetProducer = null;
          break;
        }
      }
    }

    rat.stateTimer -= dt;
    let targetMove = 0;
    let targetRun = 0;
    let targetEat = 0;

    if (rat.state === 'seeking_padi') {
      targetMove = 1;
      targetRun = noPredator1 || surgeSpeedBoost > 1.1 ? 0.85 : 0.15;

      // Pick a healthy reachable rice clump if we don't have one
      if (!rat.targetProducer || !rat.targetProducer.active || noProducers) {
        const prods = noProducers ? [] : this.getReachableProducers();
        if (prods.length > 0) {
          // During rat explosion, bias toward prominent foreground paddy plots so swarm is clearly visible
          let bestProd = prods[Math.floor(rat.rand() * prods.length)];
          let bestScore = 1e9;
          const samples = noPredator1 ? Math.min(10, prods.length) : Math.min(6, prods.length);
          for (let k = 0; k < samples; k++) {
            const cand = prods[Math.floor(rat.rand() * prods.length)];
            let score = Math.hypot(cand.x - actor.posX, cand.z - actor.posZ);
            if (noPredator1) {
              // Favor visible foreground & mid-terrace plots around (0, 3.8)
              score += Math.hypot(cand.x, cand.z - 3.8) * 0.65;
            }
            if (score < bestScore) {
              bestScore = score;
              bestProd = cand;
            }
          }
          rat.targetProducer = bestProd;
          const approachAng = Math.atan2(actor.posZ - bestProd.z, actor.posX - bestProd.x) + (rat.rand() - 0.5) * 0.9;
          const clamped = clampToSawahLand(
            bestProd.x + Math.cos(approachAng) * (noPredator1 ? 0.52 : 0.68),
            bestProd.z + Math.sin(approachAng) * (noPredator1 ? 0.52 : 0.68),
          );
          rat.destX = clamped.x;
          rat.destZ = clamped.z;
          rat.eatFaceYaw = Math.atan2(-(bestProd.z - clamped.z), bestProd.x - clamped.x);
          rat.stateTimer = noPredator1 ? 5.5 : 8.0;
        } else {
          // No producers available -> wander searching
          const pt = pickGoodSawahPoint(rat.rand, true);
          rat.destX = pt.x;
          rat.destZ = pt.z;
          rat.state = 'scurrying';
          rat.stateTimer = 3.0 + rat.rand() * 2.5;
        }
      }

      const distToDest = Math.hypot(rat.destX - actor.posX, rat.destZ - actor.posZ);
      if (distToDest < 0.38 && rat.targetProducer && !noProducers) {
        rat.state = 'eating_padi';
        rat.stateTimer = noPredator1 ? 4.2 + rat.rand() * 2.8 : 5.5 + rat.rand() * 3.5;
        rat.eatFaceYaw = Math.atan2(
          -(rat.targetProducer.z - actor.posZ),
          rat.targetProducer.x - actor.posX,
        );
      } else if (rat.stateTimer <= 0) {
        rat.targetProducer = null;
        rat.state = noPredator1 ? 'seeking_padi' : 'sniff_pause';
        rat.stateTimer = noPredator1 ? 5.0 : 3.5 + rat.rand() * 3.0;
      }
    } else if (rat.state === 'eating_padi') {
      if (noProducers || !rat.targetProducer || !rat.targetProducer.active) {
        rat.targetProducer = null;
        rat.state = 'sniff_pause';
        rat.stateTimer = 1.5;
      } else {
        targetMove = 0;
        targetRun = 0;
        targetEat = 1;

        // Smoothly face the rice stalks while gnawing
        const yawDiff = wrapAngle(rat.eatFaceYaw - actor.headingY);
        actor.headingY += yawDiff * Math.min(1, 7.5 * dt);

        // Live physical feedback: additive stalk nibble rustle (more frantic during rat plague!)
        const frenzyMult = noPredator1 ? 1.65 : 1.0;
        const nibbleShake = Math.sin(t * (noPredator1 ? 21.0 : 16.5) + rat.index * 2.1) * 0.068 * frenzyMult * rat.eatBlend;
        const nibbleTilt = Math.cos(t * 12.4 + rat.index) * 0.042 * frenzyMult * rat.eatBlend;
        rat.targetProducer.mesh.rotation.z += nibbleShake;
        rat.targetProducer.mesh.rotation.x += nibbleTilt;

        // Golden rice-grain & shredded-leaf flecks fluttering from chewed panicles
        const crumbChance = noPredator1 ? 0.55 : 0.22;
        if (this.crumbSpawnTimer <= 0 && rat.eatBlend > 0.65 && rat.rand() < crumbChance) {
          this.crumbSpawnTimer = noPredator1 ? 0.08 : 0.24;
          const snoutX = actor.posX + Math.cos(actor.headingY) * 0.34;
          const snoutZ = actor.posZ - Math.sin(actor.headingY) * 0.34;
          const snoutY = groundHeightAt('sawah', snoutX, snoutZ) + 0.24;
          this.spawnGrainCrumb(snoutX, snoutY, snoutZ, rat.rand);
        }

        if (rat.stateTimer <= 0) {
          rat.targetProducer = null;
          rat.state = noPredator1 ? 'seeking_padi' : 'sniff_pause';
          rat.stateTimer = noPredator1 ? 4.5 : 3.8 + rat.rand() * 3.2;
        }
      }
    } else if (rat.state === 'sniff_pause') {
      targetMove = 0;
      targetRun = 0;
      targetEat = 0;
      if (rat.stateTimer <= 0) {
        if (!noProducers && rat.rand() < (noPredator1 ? 0.85 : 0.38)) {
          rat.state = 'seeking_padi';
          rat.targetProducer = null;
          rat.stateTimer = 7.5;
        } else {
          const pt = pickGoodSawahPoint(rat.rand, rat.index < 5);
          rat.destX = pt.x;
          rat.destZ = pt.z;
          rat.state = 'scurrying';
          rat.stateTimer = noPredator1 ? 2.6 + rat.rand() * 2.0 : 5.2 + rat.rand() * 4.0;
        }
      }
    } else if (rat.state === 'scurrying') {
      targetMove = 1;
      targetRun = rat.rand() < 0.35 || noPredator1 ? 1 : 0;
      const dist = Math.hypot(rat.destX - actor.posX, rat.destZ - actor.posZ);
      if (dist < 0.45 || rat.stateTimer <= 0) {
        rat.state = !noProducers && rat.rand() < (noPredator1 ? 0.82 : 0.36) ? 'seeking_padi' : 'sniff_pause';
        rat.targetProducer = null;
        rat.stateTimer = rat.state === 'sniff_pause' ? (noPredator1 ? 1.4 : 3.6 + rat.rand() * 3.0) : 7.5;
      }
    } else if (rat.state === 'fleeing') {
      targetMove = 1;
      targetRun = 1;
      const dist = Math.hypot(rat.destX - actor.posX, rat.destZ - actor.posZ);
      if (dist < 0.65 || rat.stateTimer <= 0) {
        rat.state = 'sniff_pause';
        rat.stateTimer = 1.2 + rat.rand() * 1.0;
      }
    }

    // Smooth crossfade weights between MouseWalk, MouseScurryRun, MouseSniffIdle, & MouseEatPadi
    rat.moveWeight = THREE.MathUtils.damp(rat.moveWeight, targetMove, 8.5, dt);
    rat.runBlend = THREE.MathUtils.damp(rat.runBlend, targetRun, 7.0, dt);
    rat.eatBlend = THREE.MathUtils.damp(rat.eatBlend, targetEat, 7.5, dt);

    const speedMult = noProducers ? 0.55 : surgeSpeedBoost;
    const blendedSpeed = THREE.MathUtils.lerp(actor.walkSpeedMps, actor.runSpeedMps, rat.runBlend);
    const moveSpeedMps = blendedSpeed * speedMult * rat.moveWeight;

    // Steer & advance along ground
    if (moveSpeedMps > 0.02) {
      const dx = rat.destX - actor.posX;
      const dz = rat.destZ - actor.posZ;
      if (dx * dx + dz * dz > 0.01) {
        const desiredHeading = Math.atan2(-dz, dx);
        const angleDiff = wrapAngle(desiredHeading - actor.headingY);
        actor.headingY += angleDiff * Math.min(1, 7.2 * dt);
      }
      const nextPos = clampToSawahLand(
        actor.posX + Math.cos(actor.headingY) * moveSpeedMps * dt,
        actor.posZ - Math.sin(actor.headingY) * moveSpeedMps * dt,
      );
      actor.posX = nextPos.x;
      actor.posZ = nextPos.z;
    }

    // Apply SkinnedMesh AnimationAction weights (walk, run, idle, feed=MouseEatPadi)
    if (actor.mixer && actor.actions) {
      const walkW = rat.moveWeight * (1 - rat.runBlend);
      const runW = rat.moveWeight * rat.runBlend;
      const stationaryW = Math.max(0, 1 - rat.moveWeight);
      const eatW = stationaryW * rat.eatBlend;
      const idleW = stationaryW * (1 - rat.eatBlend);

      if (actor.actions.walk) actor.actions.walk.setEffectiveWeight(walkW);
      if (actor.actions.run) actor.actions.run.setEffectiveWeight(runW);
      if (actor.actions.feed) actor.actions.feed.setEffectiveWeight(eatW);
      if (actor.actions.idle) actor.actions.idle.setEffectiveWeight(actor.actions.feed ? idleW : stationaryW);

      actor.mixer.timeScale = THREE.MathUtils.lerp(
        1.0,
        THREE.MathUtils.clamp(speedMult, 0.85, 1.38),
        rat.moveWeight,
      );
    }

    // Ground height & subtle terrace slope pitch
    const gy = groundHeightAt('sawah', actor.posX, actor.posZ);
    const fwdX = Math.cos(actor.headingY);
    const fwdZ = -Math.sin(actor.headingY);
    const hAhead = groundHeightAt('sawah', actor.posX + fwdX * 0.4, actor.posZ + fwdZ * 0.4);
    const hBehind = groundHeightAt('sawah', actor.posX - fwdX * 0.4, actor.posZ - fwdZ * 0.4);
    const terrainPitch = THREE.MathUtils.clamp(Math.atan2(hAhead - hBehind, 0.8), -0.26, 0.26);
    actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, terrainPitch, 7.0, dt);

    actor.group.position.set(actor.posX, gy, actor.posZ);
    actor.group.rotation.set(0, actor.headingY, actor.currentPitch);

    if (actor.parts) {
      animateAnimalParts(actor.parts, t + rat.index * 1.7, speedMult);
    }
  }

  // ==========================================================================
  // B. RETICULATED PYTHON (ULAR SAWAH) — STALKING, STRIKING, COILING RAT & EAGLE DANGLE
  // ==========================================================================
  private updateSnake(
    snake: SnakeBrain,
    t: number,
    dt: number,
    starving: boolean,
    noPredator2: boolean,
    surgeSpeedBoost: number,
  ): void {
    const actor = snake.actor;
    const pythonRig = actor.parts?.pythonRig;

    // Visibility & smooth scale
    const desiredScale = actor.active ? actor.baseScale * snake.respawnFade : 0.0001;
    actor.currentScale = THREE.MathUtils.damp(actor.currentScale, desiredScale, 5.5, dt);
    actor.group.visible = actor.currentScale > 0.02;
    if (!actor.active && !actor.group.visible) {
      // Abort any ongoing hunts cleanly when snakes are hidden by disturbance
      if (snake.capturedRat) {
        snake.capturedRat.captor = null;
        snake.capturedRat.state = 'respawning';
        snake.capturedRat.stateTimer = 0;
        snake.capturedRat = null;
      }
      if (snake.eagleCaptor) {
        snake.eagleCaptor.targetSnake = null;
        snake.eagleCaptor.state = 'soaring';
        snake.eagleCaptor = null;
      }
      snake.targetRat = null;
      snake.state = 'patrolling';
      snake.respawnFade = 1;
      return;
    }

    actor.group.scale.setScalar(Math.max(0.001, actor.currentScale));
    // World-space spine deformation handles orientation directly -> keep actor.group rotation strictly zero!
    actor.group.rotation.set(0, 0, 0);
    if (snake.contactShadow) {
      snake.contactShadow.visible = snake.state !== 'caught_by_eagle';
    }

    const scale = Math.max(0.05, actor.currentScale);
    const invScale = 1 / scale;
    const speedMult = starving ? 0.45 : noPredator2 ? 1.32 : surgeSpeedBoost;
    snake.breathePhase += dt * (snake.state === 'constricting' ? 2.6 : 1.35);

    // ------------------------------------------------------------------
    // 1. CAUGHT BY EAGLE: Midair writhing python suspended in talons!
    // ------------------------------------------------------------------
    if (snake.state === 'caught_by_eagle') {
      const eagle = snake.eagleCaptor;
      if (!eagle || !eagle.actor.active || (eagle.state !== 'carrying_snake' && eagle.state !== 'releasing')) {
        // Respawn quietly back on a terrace
        snake.eagleCaptor = null;
        snake.state = 'respawning';
        snake.stateTimer = 0;
        snake.respawnFade = 0.01;
        const fresh = pickGoodSawahPoint(snake.rand, false);
        this.resetSnakeTrailAt(snake, fresh.x, fresh.z, snake.rand() * Math.PI * 2);
        return;
      }

      if (eagle.state === 'releasing') {
        snake.respawnFade = Math.max(0.01, 1 - eagle.stateTimer / 1.15);
      } else {
        snake.respawnFade = 1;
      }

      const cx = eagle.clutchX;
      const cy = eagle.clutchY;
      const cz = eagle.clutchZ;
      actor.posX = cx;
      actor.posZ = cz;
      actor.group.position.set(cx, cy, cz);

      if (pythonRig) {
        // Clutch point is at ring 10 (~29% down from head):
        // - Rings 0..9 (head & upper neck) hang forward/downward, thrashing side-to-side!
        // - Rings 11..35 (heavy midbody & long tapered tail) dangle downward & stream trailing behind eagle, writhing in 3D S-coils!
        const flyFwdX = Math.cos(eagle.actor.headingY);
        const flyFwdZ = -Math.sin(eagle.actor.headingY);
        const flyRightX = Math.sin(eagle.actor.headingY);
        const flyRightZ = Math.cos(eagle.actor.headingY);
        const totalWorldLen = 3.55 * scale;
        const clutchIdx = 10;
        const segLen = totalWorldLen / (SNAKE_RINGS - 1);

        // Pin ring 10 directly in the eagle's curved talons
        snake.spinePos[clutchIdx * 3] = cx;
        snake.spinePos[clutchIdx * 3 + 1] = cy;
        snake.spinePos[clutchIdx * 3 + 2] = cz;
        snake.spineUp[clutchIdx * 3] = 0;
        snake.spineUp[clutchIdx * 3 + 1] = 1;
        snake.spineUp[clutchIdx * 3 + 2] = 0;

        // Upper neck & head (rings 9 -> 0) dangling forward & writhing vigorously
        let px = cx;
        let py = cy;
        let pz = cz;
        for (let r = clutchIdx - 1; r >= 0; r--) {
          const u = (clutchIdx - r) / clutchIdx; // 0 at talons -> 1 at head
          const writheLat = Math.sin(t * 7.8 - u * 3.2 + snake.index) * (0.28 + u * 0.45);
          const writheFwd = 0.24 + Math.cos(t * 5.6 - u * 2.4) * 0.22;
          const dropY = -0.82 - u * 0.14;
          const vx = flyFwdX * writheFwd + flyRightX * writheLat;
          const vy = dropY;
          const vz = flyFwdZ * writheFwd + flyRightZ * writheLat;
          const vLen = Math.hypot(vx, vy, vz) || 1;
          px += (vx / vLen) * segLen;
          py += (vy / vLen) * segLen;
          pz += (vz / vLen) * segLen;
          const i3 = r * 3;
          snake.spinePos[i3] = px;
          snake.spinePos[i3 + 1] = py;
          snake.spinePos[i3 + 2] = pz;
          snake.spineUp[i3] = flyFwdX;
          snake.spineUp[i3 + 1] = 0.35;
          snake.spineUp[i3 + 2] = flyFwdZ;
        }

        // Midbody & tail (rings 11 -> 35) hanging down under gravity & trailing smoothly behind flight path
        px = cx;
        py = cy;
        pz = cz;
        for (let r = clutchIdx + 1; r < SNAKE_RINGS; r++) {
          const u = (r - clutchIdx) / (SNAKE_RINGS - 1 - clutchIdx); // 0 at talons -> 1 at tail tip
          const writheLat = Math.sin(t * 6.8 - u * 5.6 + snake.index) * (0.18 + u * 0.56);
          const trailBack = -0.34 - u * 0.34 + Math.cos(t * 4.5 - u * 4.2) * 0.14;
          const dropY = -0.86 + u * 0.22;
          const vx = flyFwdX * trailBack + flyRightX * writheLat;
          const vy = dropY;
          const vz = flyFwdZ * trailBack + flyRightZ * writheLat;
          const vLen = Math.hypot(vx, vy, vz) || 1;
          px += (vx / vLen) * segLen;
          py += (vy / vLen) * segLen;
          pz += (vz / vLen) * segLen;
          const i3 = r * 3;
          snake.spinePos[i3] = px;
          snake.spinePos[i3 + 1] = py;
          snake.spinePos[i3 + 2] = pz;
          snake.spineUp[i3] = -flyFwdX;
          snake.spineUp[i3 + 1] = 0.35;
          snake.spineUp[i3 + 2] = -flyFwdZ;
        }

        updateReticulatedPythonWorldSpine(
          pythonRig,
          snake.spinePos,
          snake.spineUp,
          cx,
          cy,
          cz,
          invScale,
          t,
          Math.sin(t * 9.0) * 0.32,
          0.18,
          snake.breathePhase,
          2.8,
        );
      }
      return;
    }

    // ------------------------------------------------------------------
    // 2. RESPAWNING ON TERRACE AFTER EAGLE RELEASE
    // ------------------------------------------------------------------
    if (snake.state === 'respawning') {
      snake.stateTimer += dt;
      snake.respawnFade = smoothstep(0, 1.6, snake.stateTimer);
      this.deformSnakeAlongTrail(snake, t, scale, invScale, 0.08, 0.8);
      if (snake.stateTimer >= 1.7) {
        snake.respawnFade = 1;
        snake.state = 'patrolling';
        snake.huntCooldown = 18.0 + snake.rand() * 10.0;
      }
      return;
    }

    // ------------------------------------------------------------------
    // 3. PATROLLING / STALKING / STRIKE / CONSTRICT / SWALLOW STATE MACHINE
    // ------------------------------------------------------------------
    snake.huntCooldown = Math.max(0, snake.huntCooldown - dt);
    snake.stateTimer -= dt;

    if (snake.state === 'patrolling') {
      // Look for an active foreground rat to stalk & prey upon!
      if (!starving && snake.huntCooldown <= 0 && !this.isAnySnakeCurrentlyHunting(snake)) {
        let bestRat: RatBrain | null = null;
        let bestDist = 11.5;
        for (let r = 0; r < this.rats.length; r++) {
          const cand = this.rats[r];
          if (!cand.actor.active || cand.state === 'captured_by_snake' || cand.state === 'respawning') continue;
          const d = Math.hypot(cand.actor.posX - actor.posX, cand.actor.posZ - actor.posZ);
          // Prefer rats actively eating padi in clear foreground view!
          const score = d - (cand.state === 'eating_padi' ? 2.8 : 0);
          if (score < bestDist) {
            bestDist = score;
            bestRat = cand;
          }
        }
        if (bestRat) {
          snake.targetRat = bestRat;
          snake.state = 'stalking_rat';
          snake.stateTimer = 11.0;
        }
      }

      // Advance smoothly toward patrol destination
      const dist = Math.hypot(snake.destX - actor.posX, snake.destZ - actor.posZ);
      if (dist < 1.1 || snake.stateTimer <= 0) {
        const pt = pickGoodSawahPoint(snake.rand, true);
        snake.destX = pt.x;
        snake.destZ = pt.z;
        snake.stateTimer = 5.0 + snake.rand() * 4.5;
      }

      snake.currentSpeed = THREE.MathUtils.damp(snake.currentSpeed, 1.36 * speedMult, 3.5, dt);
      this.advanceSnakeGroundTrail(snake, snake.destX, snake.destZ, dt, 2.8, 0.14);
      this.deformSnakeAlongTrail(snake, t, scale, invScale, 0.08, 1.1);
    } else if (snake.state === 'stalking_rat') {
      const target = snake.targetRat;
      if (
        starving ||
        !target ||
        !target.actor.active ||
        target.state === 'captured_by_snake' ||
        target.state === 'respawning' ||
        snake.stateTimer <= 0
      ) {
        snake.targetRat = null;
        snake.state = 'patrolling';
        snake.huntCooldown = 12.0 + snake.rand() * 6.0;
        snake.stateTimer = 5.5;
        this.deformSnakeAlongTrail(snake, t, scale, invScale, 0.08, 1.0);
        return;
      }

      const dx = target.actor.posX - actor.posX;
      const dz = target.actor.posZ - actor.posZ;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.48) {
        // Enter coiled S-ambush strike windup!
        snake.state = 'strike_windup';
        snake.stateTimer = 0.82;
        snake.strikeStartX = actor.posX;
        snake.strikeStartZ = actor.posZ;
        snake.strikeTargetX = target.actor.posX;
        snake.strikeTargetZ = target.actor.posZ;
        snake.coilBaseYaw = Math.atan2(-dz, dx);
        snake.snapSpinePos.set(snake.spinePos);
      } else {
        // Purposeful predatory slither straight toward rat
        snake.currentSpeed = THREE.MathUtils.damp(snake.currentSpeed, 2.05 * speedMult, 4.5, dt);
        this.advanceSnakeGroundTrail(snake, target.actor.posX, target.actor.posZ, dt, 4.6, 0.09);
      }
      this.deformSnakeAlongTrail(snake, t, scale, invScale, 0.05, 2.5);
    } else if (snake.state === 'strike_windup') {
      const target = snake.targetRat;
      if (target && target.actor.active && target.state !== 'captured_by_snake') {
        snake.strikeTargetX = target.actor.posX;
        snake.strikeTargetZ = target.actor.posZ;
        snake.coilBaseYaw = Math.atan2(
          -(snake.strikeTargetZ - actor.posZ),
          snake.strikeTargetX - actor.posX,
        );
      }

      // Pull forebody back into dramatic raised S-coil aiming straight at the rat
      const windU = 1 - THREE.MathUtils.clamp(snake.stateTimer / 0.82, 0, 1);
      this.deformSnakeStrikeWindup(snake, windU, t, scale, invScale);

      if (snake.stateTimer <= 0) {
        snake.state = 'striking';
        snake.stateTimer = 0.34;
        snake.snapSpinePos.set(snake.spinePos);
      }
    } else if (snake.state === 'striking') {
      const lungeU = smoothstep(0, 1, 1 - THREE.MathUtils.clamp(snake.stateTimer / 0.34, 0, 1));
      const target = snake.targetRat;
      if (target && target.actor.active && target.state !== 'captured_by_snake') {
        snake.strikeTargetX = target.actor.posX;
        snake.strikeTargetZ = target.actor.posZ;
      }

      // Explosive forward strike lunge from windup straight onto the rat!
      this.deformSnakeStrikeLunge(snake, lungeU, t, scale, invScale);

      if (snake.stateTimer <= 0) {
        if (target && target.actor.active && target.state !== 'captured_by_snake') {
          // Rat captured! Lock rat inside python's helical constriction coils!
          if (target.targetProducer) {
            target.targetProducer.mesh.rotation.z = 0;
            target.targetProducer.mesh.rotation.x = 0;
            target.targetProducer = null;
          }
          snake.capturedRat = target;
          snake.targetRat = null;
          target.captor = snake;
          target.state = 'captured_by_snake';
          target.captureTimer = 0;
          target.captureScaleMult = 1;
          target.captureX = target.actor.posX;
          target.captureZ = target.actor.posZ;
          target.captureY = groundHeightAt('sawah', target.captureX, target.captureZ);
          snake.coilCenterX = target.captureX;
          snake.coilCenterZ = target.captureZ;
          snake.snapSpinePos.set(snake.spinePos);
          snake.state = 'constricting';
          snake.stateTimer = 4.6;
        } else {
          snake.targetRat = null;
          snake.state = 'patrolling';
          snake.huntCooldown = 12.0 + snake.rand() * 5.0;
        }
      }
    } else if (snake.state === 'constricting') {
      const elapsed = 4.6 - Math.max(0, snake.stateTimer);
      const wrapBlend = smoothstep(0, 0.85, elapsed);
      // 3D double-loop helical python constriction coils tightening around the captured rat!
      this.deformSnakeHelicalCoil(snake, wrapBlend, 0, t, scale, invScale, -1, 0);

      if (snake.stateTimer <= 0) {
        snake.state = 'swallowing';
        snake.stateTimer = 2.6;
      }
    } else if (snake.state === 'swallowing') {
      const u = 1 - THREE.MathUtils.clamp(snake.stateTimer / 2.6, 0, 1);
      // Rat smoothly shrinks/tucks beneath the python's jaws as it is swallowed
      if (snake.capturedRat) {
        snake.capturedRat.captureScaleMult = Math.max(0.01, 1 - smoothstep(0.1, 0.78, u));
      }
      // Swallowed prey bulge travels visibly down the python's neck into upper body!
      const bulgeS = THREE.MathUtils.lerp(0.05, 0.28, smoothstep(0.15, 0.95, u));
      const bulgeAmp = Math.sin(u * Math.PI) * 0.44;
      this.deformSnakeHelicalCoil(snake, 1, u, t, scale, invScale, bulgeS, bulgeAmp);

      if (snake.stateTimer <= 0) {
        if (snake.capturedRat) {
          const rat = snake.capturedRat;
          rat.captor = null;
          rat.state = 'respawning';
          rat.stateTimer = 0;
          rat.respawnFade = 0.01;
          rat.captureScaleMult = 1;
          const fresh = pickGoodSawahPoint(rat.rand, false);
          rat.actor.posX = fresh.x;
          rat.actor.posZ = fresh.z;
          snake.capturedRat = null;
        }
        snake.state = 'post_meal_rest';
        snake.stateTimer = 5.5;
      }
    } else if (snake.state === 'post_meal_rest') {
      const u = 1 - THREE.MathUtils.clamp(snake.stateTimer / 5.5, 0, 1);
      // Calm resting coil with settling digestion bulge before uncoiling to patrol
      const bulgeS = THREE.MathUtils.lerp(0.28, 0.36, u);
      const bulgeAmp = (1 - u) * 0.26;
      this.deformSnakeHelicalCoil(snake, 1 - u * 0.18, 1.0, t, scale, invScale, bulgeS, bulgeAmp);

      if (snake.stateTimer <= 0) {
        // Re-seed path trail cleanly from current head position so uncoil flows seamlessly!
        const headX = snake.spinePos[0];
        const headZ = snake.spinePos[2];
        this.resetSnakeTrailAt(snake, headX, headZ, snake.coilBaseYaw);
        const pt = pickGoodSawahPoint(snake.rand, true);
        snake.destX = pt.x;
        snake.destZ = pt.z;
        snake.state = 'patrolling';
        snake.stateTimer = 7.5;
        snake.huntCooldown = 26.0 + snake.rand() * 14.0;
      }
    }
  }

  private resetSnakeTrailAt(snake: SnakeBrain, hx: number, hz: number, yaw: number): void {
    const clamped = clampToSawahLand(hx, hz);
    snake.actor.posX = clamped.x;
    snake.actor.posZ = clamped.z;
    snake.actor.headingY = yaw;
    snake.trailHead = 0;
    snake.trailAccum = 0;
    const backX = -Math.cos(yaw);
    const backZ = Math.sin(yaw);
    for (let k = 0; k < SNAKE_TRAIL_LEN; k++) {
      snake.trailX[k] = clamped.x + backX * k * SNAKE_TRAIL_STEP;
      snake.trailZ[k] = clamped.z + backZ * k * SNAKE_TRAIL_STEP;
    }
  }

  private advanceSnakeGroundTrail(
    snake: SnakeBrain,
    targetX: number,
    targetZ: number,
    dt: number,
    turnRate: number,
    wiggleAmp: number,
  ): void {
    const actor = snake.actor;
    const dx = targetX - actor.posX;
    const dz = targetZ - actor.posZ;
    if (dx * dx + dz * dz > 0.04) {
      const desired = Math.atan2(-dz, dx);
      const diff = wrapAngle(desired - actor.headingY);
      actor.headingY += diff * Math.min(1, turnRate * dt);
    }

    const stepDist = snake.currentSpeed * dt;
    snake.slitherPhase += dt * (2.6 + snake.currentSpeed * 1.45);
    const steerWiggle = Math.sin(snake.slitherPhase) * wiggleAmp;
    const moveYaw = actor.headingY + steerWiggle;

    const next = clampToSawahLand(
      actor.posX + Math.cos(moveYaw) * stepDist,
      actor.posZ - Math.sin(moveYaw) * stepDist,
    );
    const moved = Math.hypot(next.x - actor.posX, next.z - actor.posZ);
    actor.posX = next.x;
    actor.posZ = next.z;

    snake.trailAccum += moved;
    while (snake.trailAccum >= SNAKE_TRAIL_STEP) {
      snake.trailAccum -= SNAKE_TRAIL_STEP;
      snake.trailHead = (snake.trailHead - 1 + SNAKE_TRAIL_LEN) % SNAKE_TRAIL_LEN;
      snake.trailX[snake.trailHead] = actor.posX;
      snake.trailZ[snake.trailHead] = actor.posZ;
    }
    // Always pin freshest head sample smoothly
    snake.trailX[snake.trailHead] = actor.posX;
    snake.trailZ[snake.trailHead] = actor.posZ;
  }

  private deformSnakeAlongTrail(
    snake: SnakeBrain,
    t: number,
    scale: number,
    invScale: number,
    latAmp: number,
    tongueRate: number,
  ): void {
    const pythonRig = snake.actor.parts?.pythonRig;
    if (!pythonRig) return;

    const totalLen = 3.55 * scale;
    const ringStepSamples = (totalLen / (SNAKE_RINGS - 1)) / SNAKE_TRAIL_STEP;

    const anchorX = snake.actor.posX;
    const anchorZ = snake.actor.posZ;
    const anchorY = groundHeightAt('sawah', anchorX, anchorZ);
    snake.actor.group.position.set(anchorX, anchorY, anchorZ);

    for (let r = 0; r < SNAKE_RINGS; r++) {
      const fIdx = r * ringStepSamples;
      const i0 = Math.min(SNAKE_TRAIL_LEN - 2, Math.floor(fIdx));
      const frac = fIdx - i0;
      const idx0 = (snake.trailHead + i0) % SNAKE_TRAIL_LEN;
      const idx1 = (snake.trailHead + i0 + 1) % SNAKE_TRAIL_LEN;

      let wx = THREE.MathUtils.lerp(snake.trailX[idx0], snake.trailX[idx1], frac);
      let wz = THREE.MathUtils.lerp(snake.trailZ[idx0], snake.trailZ[idx1], frac);

      // Add organic serpentine lateral S-undulation perpendicular to trail tangent
      const idxPrev = (snake.trailHead + Math.max(0, i0 - 1)) % SNAKE_TRAIL_LEN;
      const tdx = snake.trailX[idxPrev] - snake.trailX[idx1];
      const tdz = snake.trailZ[idxPrev] - snake.trailZ[idx1];
      const tLen = Math.hypot(tdx, tdz) || 1;
      const rx = -tdz / tLen;
      const rz = tdx / tLen;

      const s = r / (SNAKE_RINGS - 1);
      const env = Math.sin(Math.min(1, s * 1.25) * Math.PI * 0.88);
      const wave = Math.sin(snake.slitherPhase * 1.15 - s * 7.8) * latAmp * scale * (0.25 + env * 1.15);
      wx += rx * wave;
      wz += rz * wave;

      const rad = pythonRig.ringRadius[r] * scale;
      const neckLift = Math.pow(Math.max(0, 1 - s / 0.14), 2) * 0.045 * scale;
      const wy = groundHeightAt('sawah', wx, wz) + rad * 0.78 + 0.01 + neckLift;

      const r3 = r * 3;
      snake.spinePos[r3] = wx;
      snake.spinePos[r3 + 1] = wy;
      snake.spinePos[r3 + 2] = wz;
      snake.spineUp[r3] = 0;
      snake.spineUp[r3 + 1] = 1;
      snake.spineUp[r3 + 2] = 0;
    }

    updateReticulatedPythonWorldSpine(
      pythonRig,
      snake.spinePos,
      snake.spineUp,
      anchorX,
      anchorY,
      anchorZ,
      invScale,
      t,
      Math.sin(t * 1.6) * 0.08,
      0.04,
      snake.breathePhase,
      tongueRate,
    );
  }

  private deformSnakeStrikeWindup(
    snake: SnakeBrain,
    windU: number,
    t: number,
    scale: number,
    invScale: number,
  ): void {
    const pythonRig = snake.actor.parts?.pythonRig;
    if (!pythonRig) return;

    const fwdX = Math.cos(snake.coilBaseYaw);
    const fwdZ = -Math.sin(snake.coilBaseYaw);
    const rightX = Math.sin(snake.coilBaseYaw);
    const rightZ = Math.cos(snake.coilBaseYaw);

    const anchorX = snake.actor.posX;
    const anchorZ = snake.actor.posZ;
    const anchorY = groundHeightAt('sawah', anchorX, anchorZ);
    snake.actor.group.position.set(anchorX, anchorY, anchorZ);

    const w = smoothstep(0, 1, windU);
    for (let r = 0; r < SNAKE_RINGS; r++) {
      const s = r / (SNAKE_RINGS - 1);
      const r3 = r * 3;
      const baseX = snake.snapSpinePos[r3];
      const baseY = snake.snapSpinePos[r3 + 1];
      const baseZ = snake.snapSpinePos[r3 + 2];

      // Pull forebody (s < 0.42) back into a tight raised S-curve ambush strike stance!
      const foreMask = Math.max(0, 1 - s / 0.46);
      const pullback = -0.32 * Math.sin(foreMask * Math.PI * 0.65) * w * scale;
      const sBend = Math.sin(s * 16.5) * 0.24 * foreMask * w * scale;
      const headRaise = Math.pow(Math.max(0, 1 - s / 0.22), 1.6) * 0.22 * w * scale;

      const wx = baseX + fwdX * pullback + rightX * sBend;
      const wz = baseZ + fwdZ * pullback + rightZ * sBend;
      const wy = Math.max(groundHeightAt('sawah', wx, wz) + pythonRig.ringRadius[r] * scale * 0.78, baseY + headRaise);

      snake.spinePos[r3] = wx;
      snake.spinePos[r3 + 1] = wy;
      snake.spinePos[r3 + 2] = wz;
      snake.spineUp[r3] = 0;
      snake.spineUp[r3 + 1] = 1;
      snake.spineUp[r3 + 2] = 0;
    }

    updateReticulatedPythonWorldSpine(
      pythonRig,
      snake.spinePos,
      snake.spineUp,
      anchorX,
      anchorY,
      anchorZ,
      invScale,
      t,
      0,
      -0.08 * w,
      snake.breathePhase,
      3.4,
    );
  }

  private deformSnakeStrikeLunge(
    snake: SnakeBrain,
    lungeU: number,
    t: number,
    scale: number,
    invScale: number,
  ): void {
    const pythonRig = snake.actor.parts?.pythonRig;
    if (!pythonRig) return;

    const headStartX = snake.snapSpinePos[0];
    const headStartZ = snake.snapSpinePos[2];
    const dx = snake.strikeTargetX - headStartX;
    const dz = snake.strikeTargetZ - headStartZ;
    const strikeReachX = dx * lungeU;
    const strikeReachZ = dz * lungeU;

    const anchorX = headStartX + strikeReachX;
    const anchorZ = headStartZ + strikeReachZ;
    const anchorY = groundHeightAt('sawah', anchorX, anchorZ);
    snake.actor.posX = anchorX;
    snake.actor.posZ = anchorZ;
    snake.actor.group.position.set(anchorX, anchorY, anchorZ);

    for (let r = 0; r < SNAKE_RINGS; r++) {
      const s = r / (SNAKE_RINGS - 1);
      const r3 = r * 3;
      const follow = Math.pow(Math.max(0, 1 - s * 1.12), 1.45);
      const wx = snake.snapSpinePos[r3] + strikeReachX * follow;
      const wz = snake.snapSpinePos[r3 + 2] + strikeReachZ * follow;
      const arcLift = Math.sin(lungeU * Math.PI) * 0.14 * follow * scale;
      const rad = pythonRig.ringRadius[r] * scale;
      const wy = groundHeightAt('sawah', wx, wz) + rad * 0.78 + 0.015 + arcLift;

      snake.spinePos[r3] = wx;
      snake.spinePos[r3 + 1] = wy;
      snake.spinePos[r3 + 2] = wz;
      snake.spineUp[r3] = 0;
      snake.spineUp[r3 + 1] = 1;
      snake.spineUp[r3 + 2] = 0;
    }

    updateReticulatedPythonWorldSpine(
      pythonRig,
      snake.spinePos,
      snake.spineUp,
      anchorX,
      anchorY,
      anchorZ,
      invScale,
      t,
      0,
      -0.14,
      snake.breathePhase,
      3.0,
    );
  }

  private deformSnakeHelicalCoil(
    snake: SnakeBrain,
    wrapBlend: number,
    swallowU: number,
    t: number,
    scale: number,
    invScale: number,
    bulgeS: number,
    bulgeAmp: number,
  ): void {
    const pythonRig = snake.actor.parts?.pythonRig;
    if (!pythonRig) return;

    const cx = snake.coilCenterX;
    const cz = snake.coilCenterZ;
    const cy = groundHeightAt('sawah', cx, cz);
    snake.actor.posX = cx;
    snake.actor.posZ = cz;
    snake.actor.group.position.set(cx, cy, cz);

    // Muscular squeeze pulse during constriction
    const squeezePulse = Math.sin(snake.breathePhase * 1.4) * 0.022 * (1 - swallowU * 0.65);

    for (let r = 0; r < SNAKE_RINGS; r++) {
      const s = r / (SNAKE_RINGS - 1);
      const r3 = r * 3;

      // Double-loop 3D helical coil wrapping tightly around the captured rat at (cx, cy, cz):
      // - Head (s=0) presses close & slightly arched over the rat (dipping forward during swallowing!)
      // - Midbody (s=0.12..0.78) wraps 2.15 muscular helical turns around radius ~0.27..0.44m
      // - Tail (s=0.78..1.0) anchors smoothly along outer base on the soil
      const turns = 2.15;
      const theta = snake.coilBaseYaw + s * Math.PI * 2 * turns;
      const baseRadius =
        (0.24 + 0.19 * smoothstep(0.08, 0.92, s) + swallowU * 0.055 + squeezePulse) * scale;
      // Pull head inward right onto rat during strike/swallow!
      const headTuck = Math.pow(Math.max(0, 1 - s / 0.14), 2);
      const radCoil = THREE.MathUtils.lerp(baseRadius, (0.11 - swallowU * 0.04) * scale, headTuck);

      const coilX = cx + Math.cos(theta) * radCoil;
      const coilZ = cz - Math.sin(theta) * radCoil;

      // Vertical helical stacking: inner upper coil climbs cleanly up to ~0.32m around rat, outer tail rests on ground
      const rad = pythonRig.ringRadius[r] * scale;
      const localGroundY = groundHeightAt('sawah', coilX, coilZ);
      const stackLift =
        (1 - smoothstep(0.18, 0.85, s)) * 0.22 * scale +
        headTuck * (0.06 - swallowU * 0.08 + Math.sin(t * 4.5) * 0.025 * swallowU) * scale;
      const coilY = localGroundY + rad * 0.82 + 0.012 + Math.max(0, stackLift);

      const wx = THREE.MathUtils.lerp(snake.snapSpinePos[r3], coilX, wrapBlend);
      const wy = THREE.MathUtils.lerp(snake.snapSpinePos[r3 + 1], coilY, wrapBlend);
      const wz = THREE.MathUtils.lerp(snake.snapSpinePos[r3 + 2], coilZ, wrapBlend);

      snake.spinePos[r3] = wx;
      snake.spinePos[r3 + 1] = wy;
      snake.spinePos[r3 + 2] = wz;
      snake.spineUp[r3] = 0;
      snake.spineUp[r3 + 1] = 1;
      snake.spineUp[r3 + 2] = 0;
    }

    const headPitch = swallowU > 0.05 ? -0.22 + Math.sin(t * 5.2) * 0.1 : -0.18;
    updateReticulatedPythonWorldSpine(
      pythonRig,
      snake.spinePos,
      snake.spineUp,
      cx,
      cy,
      cz,
      invScale,
      t,
      swallowU > 0.05 ? Math.sin(t * 3.8) * 0.14 : 0.06,
      headPitch,
      snake.breathePhase,
      swallowU > 0.05 ? 0.25 : 1.8,
      bulgeS,
      bulgeAmp,
    );
  }

  // ==========================================================================
  // C. EAGLE (BURUNG ELANG) — SOARING, STOOPING DIVE & CATCHING PYTHON
  // ==========================================================================
  private updateEagle(
    eagle: EagleBrain,
    t: number,
    dt: number,
    noPrey: boolean,
    surgeSpeedBoost: number,
  ): void {
    const actor = eagle.actor;
    const targetS = actor.active ? actor.baseScale : 0.0001;
    actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 5.0, dt);
    actor.group.visible = actor.currentScale > 0.02;
    if (!actor.active && !actor.group.visible) {
      if (eagle.targetSnake && eagle.targetSnake.eagleCaptor === eagle) {
        eagle.targetSnake.eagleCaptor = null;
        eagle.targetSnake.state = 'respawning';
        eagle.targetSnake.stateTimer = 0;
        eagle.targetSnake = null;
      }
      eagle.state = 'soaring';
      return;
    }
    actor.group.scale.setScalar(Math.max(0.001, actor.currentScale));

    const prevX = actor.posX;
    const prevY = eagle.posY;
    const prevZ = actor.posZ;

    eagle.huntCooldown = Math.max(0, eagle.huntCooldown - dt);
    eagle.stateTimer += dt;

    let desiredSwoop = 0;
    let desiredFlap = 0;
    let desiredTalon = 0;
    let desiredHeadPitch = -0.1;
    let desiredBank = 0;

    if (eagle.state === 'soaring') {
      // Wide majestic thermal soaring circle high over the terraced sawah
      const angSpeed = (0.34 + eagle.index * 0.06) * (noPrey ? 0.65 : 1.0);
      eagle.soarAngle += dt * angSpeed;
      const targetX = eagle.soarCenterX + Math.cos(eagle.soarAngle) * eagle.soarRadius;
      const targetZ = eagle.soarCenterZ + Math.sin(eagle.soarAngle) * eagle.soarRadius;
      const targetY = eagle.soarAltitude + Math.sin(t * 0.9 + eagle.index * 2.1) * 0.45;

      actor.posX = THREE.MathUtils.damp(actor.posX, targetX, 2.2, dt);
      actor.posZ = THREE.MathUtils.damp(actor.posZ, targetZ, 2.2, dt);
      eagle.posY = THREE.MathUtils.damp(eagle.posY, targetY, 2.2, dt);
      desiredBank = 0.24;

      // Look for an available patrolling python to swoop down and catch!
      if (!noPrey && eagle.huntCooldown <= 0 && !this.isAnyEagleCurrentlyHunting(eagle)) {
        let bestSnake: SnakeBrain | null = null;
        let bestScore = 1e9;
        for (let s = 0; s < this.snakes.length; s++) {
          const cand = this.snakes[s];
          if (!cand.actor.active || cand.state !== 'patrolling' || cand.eagleCaptor) continue;
          // Prefer a snake in open foreground/midground terraces for clear visual sightline!
          const centerDist = Math.hypot(cand.actor.posX, cand.actor.posZ - 3.5);
          if (centerDist < bestScore) {
            bestScore = centerDist;
            bestSnake = cand;
          }
        }
        if (bestSnake) {
          eagle.targetSnake = bestSnake;
          eagle.state = 'lining_up';
          eagle.stateTimer = 0;
        }
      }
    } else if (eagle.state === 'lining_up') {
      const sn = eagle.targetSnake;
      if (noPrey || !sn || !sn.actor.active || sn.state !== 'patrolling' || sn.eagleCaptor) {
        eagle.targetSnake = null;
        eagle.state = 'soaring';
        eagle.huntCooldown = 10.0 + eagle.rand() * 4.5;
      } else {
        // Position ~9.8m away from the snake on an elevated stoop approach corridor
        const approachAng = Math.atan2(actor.posZ - sn.actor.posZ, actor.posX - sn.actor.posX);
        const entryX = THREE.MathUtils.clamp(sn.actor.posX + Math.cos(approachAng) * 10.5, -22.5, 22.5);
        const entryZ = THREE.MathUtils.clamp(sn.actor.posZ + Math.sin(approachAng) * 10.5, -14.5, 21.5);
        const entryY = groundHeightAt('sawah', sn.actor.posX, sn.actor.posZ) + 6.4;

        const dx = entryX - actor.posX;
        const dz = entryZ - actor.posZ;
        const distXZ = Math.hypot(dx, dz);
        const speed = 6.2;
        if (distXZ > 0.2) {
          actor.posX += (dx / distXZ) * Math.min(distXZ, speed * dt);
          actor.posZ += (dz / distXZ) * Math.min(distXZ, speed * dt);
        }
        eagle.posY = THREE.MathUtils.damp(eagle.posY, entryY, 2.5, dt);
        desiredFlap = 0.45;
        desiredHeadPitch = -0.34;
        desiredBank = 0.28;

        if (distXZ < 1.35 || eagle.stateTimer >= 2.2) {
          // Commit to the dramatic predatory stoop dive straight onto the python!
          eagle.state = 'swooping';
          eagle.stateTimer = 0;
          eagle.diveDur = 1.72;
          eagle.diveStartX = actor.posX;
          eagle.diveStartY = eagle.posY;
          eagle.diveStartZ = actor.posZ;
          // Control point creates an authentic steep curved stoop into a low horizontal snatch flare!
          eagle.diveCtrlX = THREE.MathUtils.lerp(actor.posX, sn.actor.posX, 0.58);
          eagle.diveCtrlZ = THREE.MathUtils.lerp(actor.posZ, sn.actor.posZ, 0.58);
          eagle.diveCtrlY = groundHeightAt('sawah', sn.actor.posX, sn.actor.posZ) + 1.85;
        }
      }
    } else if (eagle.state === 'swooping') {
      const sn = eagle.targetSnake;
      if (noPrey || !sn || !sn.actor.active || (sn.state !== 'patrolling' && sn.state !== 'stalking_rat')) {
        eagle.targetSnake = null;
        eagle.state = 'soaring';
        eagle.huntCooldown = 10.5 + eagle.rand() * 4.5;
      } else {
        const rawU = THREE.MathUtils.clamp(eagle.stateTimer / eagle.diveDur, 0, 1);
        // Accelerating raptor stoop easing gently into the talon snatch flare
        const u = rawU < 0.72 ? Math.pow(rawU / 0.72, 1.18) * 0.72 : 0.72 + ((rawU - 0.72) / 0.28) * 0.28;
        const oneMinus = 1 - u;

        const targetX = sn.actor.posX;
        const targetZ = sn.actor.posZ;
        const targetY = groundHeightAt('sawah', targetX, targetZ) + 0.62 * actor.currentScale;

        // Quadratic Bezier dive curve straight onto the snake's exact live position
        actor.posX = oneMinus * oneMinus * eagle.diveStartX + 2 * oneMinus * u * eagle.diveCtrlX + u * u * targetX;
        eagle.posY = oneMinus * oneMinus * eagle.diveStartY + 2 * oneMinus * u * eagle.diveCtrlY + u * u * targetY;
        actor.posZ = oneMinus * oneMinus * eagle.diveStartZ + 2 * oneMinus * u * eagle.diveCtrlZ + u * u * targetZ;

        // Tucked aerodynamic stoop early -> sudden wing flare & forward-extended yellow talons right before strike!
        desiredSwoop = rawU < 0.72 ? smoothstep(0.0, 0.25, rawU) * 0.95 : (1 - smoothstep(0.72, 0.96, rawU)) * 0.95;
        desiredFlap = rawU > 0.74 ? smoothstep(0.74, 0.98, rawU) * 1.15 : 0;
        desiredTalon = smoothstep(0.58, 0.92, rawU);
        desiredHeadPitch = -0.45;

        if (rawU >= 1.0) {
          // SNATCH! Eagle grabs the python off the rice terrace and climbs into the sky!
          sn.state = 'caught_by_eagle';
          sn.eagleCaptor = eagle;
          sn.targetRat = null;
          if (sn.capturedRat) {
            sn.capturedRat.captor = null;
            sn.capturedRat.state = 'scurrying';
            sn.capturedRat = null;
          }
          eagle.state = 'carrying_snake';
          eagle.stateTimer = 0;
          eagle.carryDur = 5.8;
          eagle.carryStartX = actor.posX;
          eagle.carryStartY = eagle.posY;
          eagle.carryStartZ = actor.posZ;
          eagle.carryHeading = actor.headingY;
        }
      }
    } else if (eagle.state === 'carrying_snake') {
      const u = THREE.MathUtils.clamp(eagle.stateTimer / eagle.carryDur, 0, 1);
      // Graceful sweeping climbing arc across the sunlit terraced valley so the dangling writhing python is super visible!
      const curveYaw = eagle.carryHeading + u * 2.15;
      const climbSpeed = THREE.MathUtils.lerp(4.4, 5.8, u);
      actor.posX += Math.cos(curveYaw) * climbSpeed * dt;
      actor.posZ -= Math.sin(curveYaw) * climbSpeed * dt;
      // Keep gently bounded inside scenic valley airspace
      const radFromCenter = Math.hypot(actor.posX, actor.posZ - 1.5);
      if (radFromCenter > 13.5) {
        const pull = (radFromCenter - 13.5) * 0.55 * dt;
        actor.posX -= (actor.posX / radFromCenter) * pull;
        actor.posZ -= ((actor.posZ - 1.5) / radFromCenter) * pull;
      }

      const targetClimbY = THREE.MathUtils.lerp(
        eagle.carryStartY + 0.5,
        eagle.soarAltitude + 1.4,
        smoothstep(0.0, 0.92, u),
      );
      const minClearY = groundHeightAt('sawah', actor.posX, actor.posZ) + 1.2 + u * 4.5;
      eagle.posY = Math.max(minClearY, THREE.MathUtils.damp(eagle.posY, targetClimbY, 2.4, dt));

      // Powerful wingbeats lifting heavy python prey, talons locked downward!
      desiredSwoop = 0;
      desiredFlap = 1.28 - u * 0.25;
      desiredTalon = 0.92;
      desiredHeadPitch = -0.18;
      desiredBank = -0.26;

      if (u >= 1.0) {
        eagle.state = 'releasing';
        eagle.stateTimer = 0;
      }
    } else if (eagle.state === 'releasing') {
      const u = THREE.MathUtils.clamp(eagle.stateTimer / 1.35, 0, 1);
      // Smoothly transition back onto high thermal soaring circle
      const angSpeed = 0.36;
      eagle.soarAngle = Math.atan2(actor.posZ - eagle.soarCenterZ, actor.posX - eagle.soarCenterX) + dt * angSpeed;
      const targetX = eagle.soarCenterX + Math.cos(eagle.soarAngle) * eagle.soarRadius;
      const targetZ = eagle.soarCenterZ + Math.sin(eagle.soarAngle) * eagle.soarRadius;
      actor.posX = THREE.MathUtils.damp(actor.posX, targetX, 1.8, dt);
      actor.posZ = THREE.MathUtils.damp(actor.posZ, targetZ, 1.8, dt);
      eagle.posY = THREE.MathUtils.damp(eagle.posY, eagle.soarAltitude, 1.8, dt);

      desiredTalon = 1 - smoothstep(0.2, 0.85, u);
      desiredFlap = 0.35 * (1 - u);
      desiredBank = 0.2;

      if (u >= 1.0) {
        if (eagle.targetSnake && eagle.targetSnake.eagleCaptor === eagle) {
          eagle.targetSnake.eagleCaptor = null;
          eagle.targetSnake.state = 'respawning';
          eagle.targetSnake.stateTimer = 0;
          eagle.targetSnake.respawnFade = 0.01;
          const fresh = pickGoodSawahPoint(eagle.targetSnake.rand, false);
          this.resetSnakeTrailAt(eagle.targetSnake, fresh.x, fresh.z, eagle.targetSnake.rand() * Math.PI * 2);
        }
        eagle.targetSnake = null;
        eagle.state = 'soaring';
        eagle.stateTimer = 0;
        eagle.huntCooldown = 30.0 + eagle.rand() * 15.0;
      }
    }

    // Compute instantaneous velocity for natural heading, pitch, and aerodynamic banking
    const invDt = dt > 0.0005 ? 1 / dt : 60;
    eagle.velX = THREE.MathUtils.damp(eagle.velX, (actor.posX - prevX) * invDt, 8.0, dt);
    eagle.velY = THREE.MathUtils.damp(eagle.velY, (eagle.posY - prevY) * invDt, 8.0, dt);
    eagle.velZ = THREE.MathUtils.damp(eagle.velZ, (actor.posZ - prevZ) * invDt, 8.0, dt);

    const horizSpeed = Math.hypot(eagle.velX, eagle.velZ);
    if (horizSpeed > 0.25) {
      const targetHeading = Math.atan2(-eagle.velZ, eagle.velX);
      const diff = wrapAngle(targetHeading - actor.headingY);
      actor.headingY += diff * Math.min(1, 6.8 * dt);
    }

    const flightPitch = THREE.MathUtils.clamp(
      Math.atan2(eagle.velY, Math.max(1.8, horizSpeed)),
      -0.48,
      0.34,
    );
    actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, flightPitch, 6.0, dt);
    actor.currentBank = THREE.MathUtils.damp(actor.currentBank, desiredBank, 4.2, dt);

    actor.group.position.set(actor.posX, eagle.posY, actor.posZ);
    actor.group.rotation.set(actor.currentBank, actor.headingY, actor.currentPitch);

    // Smooth flight animation hints
    eagle.swoopWeight = THREE.MathUtils.damp(eagle.swoopWeight, desiredSwoop, 6.5, dt);
    eagle.flapBoost = THREE.MathUtils.damp(eagle.flapBoost, desiredFlap, 5.5, dt);
    eagle.talonExtend = THREE.MathUtils.damp(eagle.talonExtend, desiredTalon, 7.5, dt);

    // Compute exact world-space talon clutch position directly beneath eagle's extended curved talons
    const sc = actor.currentScale;
    const fwdX = Math.cos(actor.headingY);
    const fwdZ = -Math.sin(actor.headingY);
    eagle.clutchX = actor.posX - fwdX * (0.04 * sc);
    eagle.clutchY = eagle.posY - (0.39 * sc);
    eagle.clutchZ = actor.posZ - fwdZ * (0.04 * sc);

    if (actor.parts) {
      _eaglePoseHint.eagleHint!.swoopWeight = eagle.swoopWeight;
      _eaglePoseHint.eagleHint!.flapBoost = eagle.flapBoost;
      _eaglePoseHint.eagleHint!.talonExtend = eagle.talonExtend;
      _eaglePoseHint.eagleHint!.headPitch = desiredHeadPitch;
      animateAnimalParts(actor.parts, t + eagle.index * 1.9, surgeSpeedBoost, _eaglePoseHint);
    }
  }
}
