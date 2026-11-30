import * as THREE from 'three';
import { AnimalModelType, DisturbanceMode } from '../types/ecosystem';
import { AnimatedActorParts, WildlifePoseHint, animateAnimalParts } from './models/animals';
import { EagleFlightHint } from './models/desertAnimals';
import { groundHeightAt, mountainRiverCenterX, mountainRiverHalfWidth } from './terrain';

export interface FoodChainActorRef {
  group: THREE.Group;
  parts?: AnimatedActorParts;
  modelType: AnimalModelType;
  baseScale: number;
  currentScale: number;
  active: boolean;
  posX: number;
  posZ: number;
  altitude: number;
  headingY: number;
  walkSpeedMps: number;
  runSpeedMps: number;
  bodyRadius: number;
  currentPitch: number;
  currentBank: number;
  mixer?: THREE.AnimationMixer;
  action?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  actions?: Record<string, THREE.AnimationAction>;
}

export interface FoodChainProducerRef {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  index: number;
  baseScale: number;
  swayPhase: number;
  kind: 'kelp' | 'coral' | 'cactus' | 'other';
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  buoyancy: number;
  gravity: number;
  baseScale: number;
}

class FoodChainParticlePool {
  public readonly group = new THREE.Group();
  private pool: BurstParticle[] = [];
  private cursor = 0;

  constructor(count: number, defaultColor: number) {
    const geo = new THREE.SphereGeometry(0.055, 5, 4);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: defaultColor,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        buoyancy: 0,
        gravity: 0,
        baseScale: 1,
      });
    }
  }

  public emit(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    opts: {
      speed?: number;
      upMin?: number;
      upMax?: number;
      buoyancy?: number;
      gravity?: number;
      lifeMin?: number;
      lifeMax?: number;
      scale?: number;
    } = {},
  ): void {
    const speed = opts.speed ?? 1.4;
    const upMin = opts.upMin ?? 0.5;
    const upMax = opts.upMax ?? 1.8;
    const buoyancy = opts.buoyancy ?? 0;
    const gravity = opts.gravity ?? 2.8;
    const lifeMin = opts.lifeMin ?? 0.55;
    const lifeMax = opts.lifeMax ?? 1.05;
    const scale = opts.scale ?? 1.0;

    for (let i = 0; i < count; i++) {
      const p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % this.pool.length;

      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      p.mesh.position.set(
        x + (Math.random() - 0.5) * 0.32,
        y + (Math.random() - 0.5) * 0.22,
        z + (Math.random() - 0.5) * 0.32,
      );
      p.vx = Math.cos(ang) * spd;
      p.vy = upMin + Math.random() * (upMax - upMin);
      p.vz = Math.sin(ang) * spd;
      p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      p.life = p.maxLife;
      p.buoyancy = buoyancy;
      p.gravity = gravity;
      p.baseScale = scale * (0.7 + Math.random() * 0.65);

      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.88;
      p.mesh.scale.setScalar(p.baseScale);
      p.mesh.visible = true;
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy += (p.buoyancy - p.gravity) * dt;
      p.vx *= Math.max(0.2, 1 - 1.6 * dt);
      p.vz *= Math.max(0.2, 1 - 1.6 * dt);
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const u = p.life / p.maxLife;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = u * 0.85;
      p.mesh.scale.setScalar(p.baseScale * (0.45 + 0.55 * u));
    }
  }
}

function wrapAngleDiff(target: number, current: number): number {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

function setExclusiveWeights(
  actions: Record<string, THREE.AnimationAction> | undefined,
  weights: Partial<Record<string, number>>,
  dt: number,
  rate = 6.5,
): void {
  if (!actions) return;
  const keys = Object.keys(actions);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const act = actions[k];
    if (!act) continue;
    const target = weights[k] ?? 0;
    const next = THREE.MathUtils.damp(act.getEffectiveWeight(), target, rate, dt);
    act.setEffectiveWeight(next);
  }
}

// ============================================================================
// 1. EKOSISTEM LAUT — OceanFoodChainSystem
//    - ikan_kecil (angelfish, clownfish, stingray) swimming & eating kelp/seaweed
//    - hiu hunting & biting ikan_kecil
//    - penyu graceful sea-turtle underwater swimming & seagrass grazing
//    - kepiting sideways scuttling & decomposing dead marine animals on seabed
// ============================================================================

type FishState = 'schooling' | 'approaching_kelp' | 'eating_kelp' | 'fleeing' | 'caught' | 'respawning';
type SharkState = 'cruising' | 'stalking' | 'lunging' | 'post_bite';
type TurtleState = 'cruising' | 'grazing';
type CrabState = 'scuttling' | 'decomposing' | 'pausing';

interface FishAgent {
  actor: FoodChainActorRef;
  idx: number;
  isStingray: boolean;
  state: FishState;
  stateTimer: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetKelp: FoodChainProducerRef | null;
  nibbleEmitTimer: number;
  caughtBySharkIdx: number;
  schoolPhase: number;
}

interface SharkAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: SharkState;
  stateTimer: number;
  huntCooldown: number;
  targetFishIdx: number;
  cruiseAngle: number;
  cruiseRadius: number;
  cruiseY: number;
}

interface TurtleAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: TurtleState;
  stateTimer: number;
  cruiseAngle: number;
  cruiseRadius: number;
  targetY: number;
  targetKelp: FoodChainProducerRef | null;
}

interface CrabAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: CrabState;
  stateTimer: number;
  targetCarcassIdx: number;
  wanderX: number;
  wanderZ: number;
  sidewaysSign: number;
  emitTimer: number;
}

interface SeabedCarcass {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  integrity: number; // 1.0 -> 0.15 as crabs decompose it, then relocates cleanly
  respawnTimer: number;
  baseScale: number;
}

const CARCASS_SPOTS: Array<[number, number]> = [
  [3.6, 4.4],
  [-4.2, 2.8],
  [5.2, -3.5],
  [-3.4, -4.6],
  [0.8, 6.2],
  [-6.2, -0.8],
];

export class OceanFoodChainSystem {
  public readonly fxGroup = new THREE.Group();
  private particles: FoodChainParticlePool;
  private kelpProducers: FoodChainProducerRef[];
  private fishes: FishAgent[] = [];
  private sharks: SharkAgent[] = [];
  private turtles: TurtleAgent[] = [];
  private crabs: CrabAgent[] = [];
  private carcasses: SeabedCarcass[] = [];
  private carcassSpotCursor = 0;
  private _mouthTmp = new THREE.Vector3();

  constructor(producers: FoodChainProducerRef[], lowPower = false) {
    this.kelpProducers = producers.filter((p) => p.kind === 'kelp');
    this.particles = new FoodChainParticlePool(lowPower ? 36 : 72, 0xdbeafe);
    this.fxGroup.add(this.particles.group);
    this.buildSeabedCarcasses();
  }

  private buildSeabedCarcasses(): void {
    // Realistic fallen fish carcasses resting partially on sandy seabed for crabs to decompose
    const fleshMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.72,
      metalness: 0.08,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.62,
      metalness: 0.04,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.76,
      metalness: 0.05,
    });

    const bodyGeo = new THREE.SphereGeometry(0.28, 10, 7);
    const tailGeo = new THREE.ConeGeometry(0.2, 0.34, 4);
    const ribGeo = new THREE.TorusGeometry(0.14, 0.016, 4, 8, Math.PI * 1.1);
    const skullGeo = new THREE.SphereGeometry(0.16, 8, 6);

    for (let c = 0; c < 2; c++) {
      const grp = new THREE.Group();
      const torso = new THREE.Mesh(bodyGeo, fleshMat);
      torso.scale.set(1.9, 0.34, 0.92);
      torso.position.y = 0.09;
      torso.castShadow = true;
      torso.receiveShadow = true;
      grp.add(torso);

      const skull = new THREE.Mesh(skullGeo, boneMat);
      skull.scale.set(1.2, 0.45, 0.85);
      skull.position.set(0.56, 0.09, 0.02);
      grp.add(skull);

      // Subtle exposed marine fish ribs showing natural seabed decomposition
      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(ribGeo, boneMat);
        rib.position.set(0.22 - r * 0.14, 0.11, 0);
        rib.rotation.x = Math.PI * 0.46;
        rib.rotation.z = Math.PI * 0.5;
        grp.add(rib);
      }

      const tail = new THREE.Mesh(tailGeo, finMat);
      tail.rotation.z = -Math.PI / 2;
      tail.scale.set(0.32, 1.0, 1.15);
      tail.position.set(-0.62, 0.07, 0);
      grp.add(tail);

      const [sx, sz] = CARCASS_SPOTS[c];
      const sy = groundHeightAt('laut', sx, sz);
      grp.position.set(sx, sy + 0.02, sz);
      grp.rotation.y = c * 2.1 + 0.5;
      this.fxGroup.add(grp);

      this.carcasses.push({
        group: grp,
        x: sx,
        y: sy,
        z: sz,
        integrity: 1.0,
        respawnTimer: 0,
        baseScale: 1.05,
      });
    }
    this.carcassSpotCursor = 2;
  }

  public registerActor(actor: FoodChainActorRef, idx: number): void {
    if (actor.modelType === 'ikan_kecil') {
      const isStingray = idx % 3 === 2;
      const ang = idx * 0.85;
      const rad = 3.2 + (idx % 5) * 1.7;
      actor.posX = Math.cos(ang) * rad;
      actor.posZ = Math.sin(ang) * rad;
      actor.altitude = isStingray ? 1.35 + (idx % 2) * 0.55 : 2.1 + (idx % 4) * 0.68;
      actor.headingY = ang + Math.PI * 0.5;

      this.fishes.push({
        actor,
        idx,
        isStingray,
        state: idx % 3 === 0 ? 'approaching_kelp' : 'schooling',
        stateTimer: 1.5 + (idx % 5) * 1.2,
        targetX: Math.cos(ang + 0.8) * rad,
        targetY: actor.altitude,
        targetZ: Math.sin(ang + 0.8) * rad,
        targetKelp: null,
        nibbleEmitTimer: 0,
        caughtBySharkIdx: -1,
        schoolPhase: idx * 1.37,
      });
    } else if (actor.modelType === 'hiu') {
      const ang = idx * Math.PI + 0.6;
      const rad = 7.2 + idx * 2.2;
      actor.posX = Math.cos(ang) * rad;
      actor.posZ = Math.sin(ang) * rad;
      actor.altitude = 4.2 + idx * 0.75;
      actor.headingY = ang + Math.PI * 0.5;

      this.sharks.push({
        actor,
        idx,
        state: 'cruising',
        stateTimer: 3.0 + idx * 2.5,
        huntCooldown: 2.2 + idx * 3.0,
        targetFishIdx: -1,
        cruiseAngle: ang,
        cruiseRadius: rad,
        cruiseY: actor.altitude,
      });
    } else if (actor.modelType === 'penyu') {
      const ang = idx * 1.65 + 0.4;
      const rad = 5.4 + (idx % 3) * 2.1;
      actor.posX = Math.cos(ang) * rad;
      actor.posZ = Math.sin(ang) * rad;
      actor.altitude = 2.7 + (idx % 3) * 0.65;
      actor.headingY = ang + Math.PI * 0.5;

      this.turtles.push({
        actor,
        idx,
        state: 'cruising',
        stateTimer: 6.0 + idx * 2.2,
        cruiseAngle: ang,
        cruiseRadius: rad,
        targetY: actor.altitude,
        targetKelp: null,
      });
    } else if (actor.modelType === 'kepiting') {
      const carcassIdx = idx % Math.max(1, this.carcasses.length);
      const car = this.carcasses[carcassIdx];
      const ang = idx * 1.7 + 0.4;
      actor.posX = (car ? car.x : 0) + Math.cos(ang) * (2.4 + (idx % 2) * 1.4);
      actor.posZ = (car ? car.z : 0) + Math.sin(ang) * (2.4 + (idx % 2) * 1.4);
      actor.headingY = ang;

      this.crabs.push({
        actor,
        idx,
        state: 'scuttling',
        stateTimer: 2.5 + idx * 0.8,
        targetCarcassIdx: carcassIdx,
        wanderX: actor.posX,
        wanderZ: actor.posZ,
        sidewaysSign: idx % 2 === 0 ? 1 : -1,
        emitTimer: 0,
      });
    }
  }

  public update(t: number, dt: number, disturbance: DisturbanceMode, speedBoost: number): void {
    const noProducers = disturbance === 'produsen_rusak';

    // Update seabed marine carcasses
    for (let c = 0; c < this.carcasses.length; c++) {
      const car = this.carcasses[c];
      if (car.respawnTimer > 0) {
        car.respawnTimer -= dt;
        car.group.visible = false;
        if (car.respawnTimer <= 0) {
          const spot = CARCASS_SPOTS[this.carcassSpotCursor % CARCASS_SPOTS.length];
          this.carcassSpotCursor++;
          car.x = spot[0] + (Math.random() - 0.5) * 1.4;
          car.z = spot[1] + (Math.random() - 0.5) * 1.4;
          car.y = groundHeightAt('laut', car.x, car.z);
          car.integrity = 1.0;
          car.group.position.set(car.x, car.y + 0.02, car.z);
          car.group.rotation.y = Math.random() * Math.PI * 2;
          car.group.visible = true;
        }
      } else {
        car.group.visible = true;
        const sc = car.baseScale * THREE.MathUtils.clamp(0.32 + car.integrity * 0.68, 0.25, 1.1);
        car.group.scale.set(sc, sc * (0.55 + car.integrity * 0.45), sc);
      }
    }

    // 1. Update Sharks (Hiu hunting & eating Ikan Kecil)
    for (let i = 0; i < this.sharks.length; i++) {
      const sh = this.sharks[i];
      const actor = sh.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      sh.huntCooldown = Math.max(0, sh.huntCooldown - dt);
      sh.stateTimer -= dt;

      let targetX = 0;
      let targetY = sh.cruiseY;
      let targetZ = 0;
      let swimSpeed = actor.walkSpeedMps * speedBoost;
      let clipMode: 'walk' | 'run' | 'feed' = 'walk';

      if (sh.state === 'cruising') {
        sh.cruiseAngle += dt * 0.24 * speedBoost;
        const r = sh.cruiseRadius + Math.sin(t * 0.35 + sh.idx * 2.1) * 1.8;
        targetX = Math.cos(sh.cruiseAngle + 0.35) * r;
        targetZ = Math.sin(sh.cruiseAngle + 0.35) * r;
        targetY = sh.cruiseY + Math.sin(t * 0.6 + sh.idx) * 0.65;

        if (sh.huntCooldown <= 0) {
          // Lock onto an active free small fish
          let bestIdx = -1;
          let bestDist = 18;
          for (let f = 0; f < this.fishes.length; f++) {
            const fish = this.fishes[f];
            if (!fish.actor.active || fish.state === 'caught' || fish.state === 'respawning') continue;
            if (fish.caughtBySharkIdx !== -1 && fish.caughtBySharkIdx !== i) continue;
            const d = Math.hypot(fish.actor.posX - actor.posX, fish.actor.posZ - actor.posZ);
            if (d < bestDist && d > 2.2) {
              bestDist = d;
              bestIdx = f;
            }
          }
          if (bestIdx !== -1) {
            sh.targetFishIdx = bestIdx;
            sh.state = 'stalking';
            sh.stateTimer = 7.5;
          } else {
            sh.huntCooldown = 2.0;
          }
        }
      } else if (sh.state === 'stalking') {
        const prey = this.fishes[sh.targetFishIdx];
        if (!prey || !prey.actor.active || prey.state === 'caught' || prey.state === 'respawning' || sh.stateTimer <= 0) {
          sh.state = 'cruising';
          sh.targetFishIdx = -1;
          sh.huntCooldown = 2.5;
        } else {
          // Aim slightly ahead of fleeing fish (predictive interception!)
          const lead = 0.65;
          targetX = prey.actor.posX + Math.cos(prey.actor.headingY) * lead;
          targetZ = prey.actor.posZ - Math.sin(prey.actor.headingY) * lead;
          targetY = THREE.MathUtils.clamp(prey.actor.altitude + 0.15, 1.4, 5.4);
          swimSpeed = actor.runSpeedMps * Math.max(1.05, speedBoost * 1.12);
          clipMode = 'run';

          const dist3D = Math.hypot(
            prey.actor.posX - actor.posX,
            (prey.actor.altitude - actor.altitude) * 1.1,
            prey.actor.posZ - actor.posZ,
          );
          if (dist3D < 6.5 && prey.state !== 'fleeing') {
            prey.state = 'fleeing';
            prey.stateTimer = 4.0;
          }
          if (dist3D < 1.65) {
            // Shark bite strike!
            sh.state = 'lunging';
            sh.stateTimer = 0.82;
            prey.state = 'caught';
            prey.caughtBySharkIdx = i;
            prey.stateTimer = 0.55;
            if (actor.actions?.feed) actor.actions.feed.time = 0;

            const groundY = groundHeightAt('laut', prey.actor.posX, prey.actor.posZ);
            this.particles.emit(prey.actor.posX, groundY + prey.actor.altitude, prey.actor.posZ, 12, 0xe0f2fe, {
              speed: 2.1,
              upMin: 0.9,
              upMax: 2.4,
              buoyancy: 1.5,
              gravity: 0.1,
              scale: 0.9,
            });
            this.particles.emit(prey.actor.posX, groundY + prey.actor.altitude, prey.actor.posZ, 6, 0xfef08a, {
              speed: 1.5,
              upMin: -0.2,
              upMax: 0.8,
              buoyancy: 0.2,
              gravity: 0.6,
              scale: 0.65,
            });
          }
        }
      } else if (sh.state === 'lunging') {
        clipMode = 'feed';
        swimSpeed = actor.runSpeedMps * 0.95;
        targetX = actor.posX + Math.cos(actor.headingY) * 4;
        targetZ = actor.posZ - Math.sin(actor.headingY) * 4;
        targetY = THREE.MathUtils.clamp(actor.altitude + 0.35, 1.8, 5.5);
        if (sh.stateTimer <= 0) {
          sh.state = 'post_bite';
          sh.stateTimer = 2.8;
          sh.targetFishIdx = -1;
        }
      } else {
        // Post-bite victory cruise upward
        sh.cruiseAngle = Math.atan2(actor.posZ, actor.posX) + 0.3;
        targetX = Math.cos(sh.cruiseAngle + 0.4) * sh.cruiseRadius;
        targetZ = Math.sin(sh.cruiseAngle + 0.4) * sh.cruiseRadius;
        targetY = sh.cruiseY + 0.5;
        swimSpeed = actor.walkSpeedMps * 0.9;
        if (sh.stateTimer <= 0) {
          sh.state = 'cruising';
          sh.huntCooldown = 4.2 + sh.idx * 1.8;
        }
      }

      const dx = targetX - actor.posX;
      const dz = targetZ - actor.posZ;
      const desiredHeading = Math.atan2(-dz, dx);
      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      const turnRate = sh.state === 'stalking' ? 3.8 : 2.1;
      actor.headingY += diff * Math.min(1, turnRate * dt);

      actor.posX += Math.cos(actor.headingY) * swimSpeed * dt;
      actor.posZ -= Math.sin(actor.headingY) * swimSpeed * dt;
      const radial = Math.hypot(actor.posX, actor.posZ);
      if (radial > 15.5) {
        actor.posX *= 15.5 / radial;
        actor.posZ *= 15.5 / radial;
      }

      const prevAlt = actor.altitude;
      actor.altitude = THREE.MathUtils.damp(actor.altitude, targetY, 2.2, dt);
      const velY = (actor.altitude - prevAlt) / Math.max(0.001, dt);
      const groundY = groundHeightAt('laut', actor.posX, actor.posZ);
      actor.group.position.set(actor.posX, groundY + actor.altitude, actor.posZ);

      const targetPitch = THREE.MathUtils.clamp(velY * 0.14, -0.32, 0.32);
      const targetBank = THREE.MathUtils.clamp(-diff * 0.55, -0.34, 0.34);
      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, targetPitch, 4.0, dt);
      actor.currentBank = THREE.MathUtils.damp(actor.currentBank, targetBank, 3.6, dt);
      actor.group.rotation.set(actor.currentBank, actor.headingY, actor.currentPitch);

      if (actor.mixer && actor.actions) {
        setExclusiveWeights(
          actor.actions,
          {
            walk: clipMode === 'walk' ? 1 : 0,
            run: clipMode === 'run' ? 1 : 0,
            feed: clipMode === 'feed' ? 1 : 0,
          },
          dt,
          clipMode === 'feed' ? 12 : 4.5,
        );
        actor.mixer.timeScale = clipMode === 'feed' ? 1.25 : clipMode === 'run' ? 1.2 : 0.96;
      } else if (actor.parts) {
        animateAnimalParts(actor.parts, t, clipMode === 'walk' ? 1.0 : 1.45);
      }
    }

    // 2. Update Small Fish (Angelfish, Clownfish, Stingray) — Schooling, Eating Kelp, Fleeing Shark
    for (let i = 0; i < this.fishes.length; i++) {
      const f = this.fishes[i];
      const actor = f.actor;

      if (f.state === 'caught') {
        f.stateTimer -= dt;
        const sh = this.sharks[f.caughtBySharkIdx];
        if (sh) {
          // Pull smoothly into shark's jaws as it swallows
          const mouthX = sh.actor.posX + Math.cos(sh.actor.headingY) * 1.1;
          const mouthZ = sh.actor.posZ - Math.sin(sh.actor.headingY) * 1.1;
          const gY = groundHeightAt('laut', mouthX, mouthZ);
          this._mouthTmp.set(mouthX, gY + sh.actor.altitude - 0.1, mouthZ);
          actor.group.position.lerp(this._mouthTmp, Math.min(1, 14 * dt));
        }
        actor.currentScale = THREE.MathUtils.damp(actor.currentScale, 0.001, 10, dt);
        actor.group.scale.setScalar(Math.max(0.001, actor.currentScale));
        if (f.stateTimer <= 0) {
          f.state = 'respawning';
          f.stateTimer = 2.4;
          f.caughtBySharkIdx = -1;
          actor.group.visible = false;
        }
        continue;
      }

      if (f.state === 'respawning') {
        f.stateTimer -= dt;
        actor.group.visible = false;
        if (f.stateTimer <= 0) {
          const spawnAng = Math.random() * Math.PI * 2;
          const spawnR = 7.5 + Math.random() * 4.5;
          actor.posX = Math.cos(spawnAng) * spawnR;
          actor.posZ = Math.sin(spawnAng) * spawnR;
          actor.altitude = f.isStingray ? 1.4 : 2.4 + Math.random() * 1.6;
          actor.currentScale = 0.02;
          f.state = 'schooling';
          f.stateTimer = 3.5;
        }
        continue;
      }

      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      f.stateTimer -= dt;

      // Check threat from any nearby shark
      let threatX = 0;
      let threatZ = 0;
      let nearestSharkDist = 999;
      for (let s = 0; s < this.sharks.length; s++) {
        const sh = this.sharks[s];
        if (!sh.actor.active || !sh.actor.group.visible) continue;
        const d = Math.hypot(sh.actor.posX - actor.posX, sh.actor.posZ - actor.posZ);
        if (d < nearestSharkDist) {
          nearestSharkDist = d;
          threatX = sh.actor.posX;
          threatZ = sh.actor.posZ;
        }
      }
      if (nearestSharkDist < 4.8 && f.state !== 'fleeing') {
        f.state = 'fleeing';
        f.stateTimer = 2.4;
        f.targetKelp = null;
      }

      let speed = (f.isStingray ? 1.55 : 1.85) * speedBoost;
      let clipMode: 'walk' | 'run' | 'feed' = 'walk';
      let desiredHeading = actor.headingY;

      if (f.state === 'fleeing') {
        clipMode = 'run';
        speed = (f.isStingray ? 2.65 : 3.25) * Math.max(1.0, speedBoost);
        const awayX = actor.posX - threatX;
        const awayZ = actor.posZ - threatZ;
        const zig = Math.sin(t * 7.5 + f.schoolPhase) * 0.55;
        desiredHeading = Math.atan2(-awayZ, awayX) + zig;
        f.targetY = f.isStingray ? 1.15 : THREE.MathUtils.clamp(actor.altitude + Math.sin(t * 4) * 0.4, 1.3, 4.4);
        if (f.stateTimer <= 0 && nearestSharkDist > 6.5) {
          f.state = 'schooling';
          f.stateTimer = 3.2 + (f.idx % 4) * 1.1;
        }
      } else if (f.state === 'approaching_kelp') {
        if (noProducers || this.kelpProducers.length === 0) {
          f.state = 'schooling';
          f.stateTimer = 4.0;
        } else {
          if (!f.targetKelp) {
            f.targetKelp = this.kelpProducers[(f.idx * 3 + Math.floor(t)) % this.kelpProducers.length];
          }
          const k = f.targetKelp;
          const dx = k.x - actor.posX;
          const dz = k.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          f.targetY = f.isStingray ? 0.95 : 1.45 + (f.idx % 3) * 0.35;
          if (dist < 1.15) {
            f.state = 'eating_kelp';
            f.stateTimer = 3.2 + (f.idx % 3) * 0.9;
            f.nibbleEmitTimer = 0.25;
          } else if (f.stateTimer <= 0) {
            f.state = 'schooling';
            f.stateTimer = 4.0;
            f.targetKelp = null;
          }
        }
      } else if (f.state === 'eating_kelp') {
        clipMode = 'feed';
        speed = 0.16;
        const k = f.targetKelp;
        if (!k || noProducers || f.stateTimer <= 0) {
          f.state = 'schooling';
          f.stateTimer = 4.5 + (f.idx % 4) * 1.4;
          f.targetKelp = null;
        } else {
          const dx = k.x - actor.posX;
          const dz = k.z - actor.posZ;
          desiredHeading = Math.atan2(-dz, dx);
          // Subtle nibbling rock & kelp sway!
          k.group.rotation.x = Math.sin(t * 7.2 + f.idx) * 0.085;
          f.nibbleEmitTimer -= dt;
          if (f.nibbleEmitTimer <= 0) {
            f.nibbleEmitTimer = 0.55;
            const gY = groundHeightAt('laut', k.x, k.z);
            this.particles.emit(
              actor.posX + Math.cos(actor.headingY) * 0.38,
              gY + actor.altitude,
              actor.posZ - Math.sin(actor.headingY) * 0.38,
              3,
              0x4ade80,
              { speed: 0.55, upMin: 0.4, upMax: 1.1, buoyancy: 0.8, gravity: 0.15, scale: 0.52 },
            );
          }
        }
      } else {
        // Schooling / graceful reef cruising
        const distToGoal = Math.hypot(f.targetX - actor.posX, f.targetZ - actor.posZ);
        if (distToGoal < 1.6 || f.stateTimer <= 0) {
          if (!noProducers && this.kelpProducers.length > 0 && Math.random() < 0.48) {
            f.targetKelp = this.kelpProducers[Math.floor(Math.random() * this.kelpProducers.length)];
            f.state = 'approaching_kelp';
            f.stateTimer = 7.0;
          } else {
            const ang = Math.random() * Math.PI * 2;
            const rad = 2.5 + Math.random() * 9.5;
            f.targetX = Math.cos(ang) * rad;
            f.targetZ = Math.sin(ang) * rad;
            f.targetY = f.isStingray
              ? 1.05 + Math.random() * 1.1
              : 1.65 + Math.random() * 2.5;
            f.stateTimer = 4.2 + Math.random() * 3.5;
          }
        }
        const dx = f.targetX - actor.posX;
        const dz = f.targetZ - actor.posZ;
        desiredHeading = Math.atan2(-dz, dx) + Math.sin(t * 1.6 + f.schoolPhase) * 0.22;
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, (f.state === 'fleeing' ? 7.2 : 3.6) * dt);

      actor.posX += Math.cos(actor.headingY) * speed * dt;
      actor.posZ -= Math.sin(actor.headingY) * speed * dt;
      const radial = Math.hypot(actor.posX, actor.posZ);
      if (radial > 13.8) {
        actor.posX *= 13.8 / radial;
        actor.posZ *= 13.8 / radial;
      }

      const prevAlt = actor.altitude;
      const floatTarget = f.targetY + Math.sin(t * 1.8 + f.schoolPhase) * 0.16;
      actor.altitude = THREE.MathUtils.damp(actor.altitude, floatTarget, 2.8, dt);
      const velY = (actor.altitude - prevAlt) / Math.max(0.001, dt);
      const gY = groundHeightAt('laut', actor.posX, actor.posZ);
      actor.group.position.set(actor.posX, gY + actor.altitude, actor.posZ);

      const pitch = THREE.MathUtils.clamp(velY * 0.18 + (f.state === 'eating_kelp' ? -0.14 : 0), -0.35, 0.35);
      const bank = THREE.MathUtils.clamp(-diff * (f.isStingray ? 0.55 : 0.42), -0.38, 0.38);
      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, pitch, 5.0, dt);
      actor.currentBank = THREE.MathUtils.damp(actor.currentBank, bank, 4.5, dt);
      actor.group.rotation.set(actor.currentBank, actor.headingY, actor.currentPitch);

      if (actor.mixer && actor.actions) {
        setExclusiveWeights(
          actor.actions,
          {
            walk: clipMode === 'walk' ? 1 : 0,
            run: clipMode === 'run' ? 1 : 0,
            feed: clipMode === 'feed' ? 1 : 0,
          },
          dt,
          7.0,
        );
        actor.mixer.timeScale = clipMode === 'run' ? 1.35 : clipMode === 'feed' ? 1.05 : 1.0;
      } else if (actor.parts) {
        animateAnimalParts(actor.parts, t, clipMode === 'run' ? 1.6 : 1.0);
      }
    }

    // 3. Update Sea Turtles (Penyu graceful figure-8 flipper flight & kelp grazing)
    for (let i = 0; i < this.turtles.length; i++) {
      const tu = this.turtles[i];
      const actor = tu.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      tu.stateTimer -= dt;
      let speed = 1.42 * speedBoost;
      let isGliding = false;
      let targetX = 0;
      let targetZ = 0;

      if (tu.state === 'grazing' && tu.targetKelp && !noProducers) {
        const k = tu.targetKelp;
        const dx = k.x - actor.posX;
        const dz = k.z - actor.posZ;
        const dist = Math.hypot(dx, dz);
        targetX = k.x;
        targetZ = k.z;
        tu.targetY = 1.35;
        if (dist < 1.35) {
          speed = 0.14;
          isGliding = true;
        }
        if (tu.stateTimer <= 0) {
          tu.state = 'cruising';
          tu.stateTimer = 7.5 + tu.idx * 2.1;
          tu.targetKelp = null;
        }
      } else {
        tu.cruiseAngle += dt * 0.20 * speedBoost * (tu.idx % 2 === 0 ? 1 : -1);
        const r = tu.cruiseRadius + Math.sin(t * 0.42 + tu.idx * 1.9) * 1.5;
        targetX = Math.cos(tu.cruiseAngle + (tu.idx % 2 === 0 ? 0.35 : -0.35)) * r;
        targetZ = Math.sin(tu.cruiseAngle + (tu.idx % 2 === 0 ? 0.35 : -0.35)) * r;
        tu.targetY = 2.6 + Math.sin(t * 0.55 + tu.idx * 1.4) * 0.85;
        if (tu.stateTimer <= 0 && !noProducers && this.kelpProducers.length > 0) {
          tu.targetKelp = this.kelpProducers[(tu.idx * 2 + Math.floor(t)) % this.kelpProducers.length];
          tu.state = 'grazing';
          tu.stateTimer = 5.5;
        }
      }

      const desiredHeading = Math.atan2(-(targetZ - actor.posZ), targetX - actor.posX);
      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, 2.0 * dt);

      actor.posX += Math.cos(actor.headingY) * speed * dt;
      actor.posZ -= Math.sin(actor.headingY) * speed * dt;
      const prevAlt = actor.altitude;
      actor.altitude = THREE.MathUtils.damp(actor.altitude, tu.targetY, 1.8, dt);
      const velY = (actor.altitude - prevAlt) / Math.max(0.001, dt);
      const gY = groundHeightAt('laut', actor.posX, actor.posZ);
      actor.group.position.set(actor.posX, gY + actor.altitude, actor.posZ);

      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, THREE.MathUtils.clamp(velY * 0.2, -0.26, 0.26), 3.0, dt);
      actor.currentBank = THREE.MathUtils.damp(actor.currentBank, THREE.MathUtils.clamp(-diff * 0.48, -0.30, 0.30), 2.8, dt);
      actor.group.rotation.set(actor.currentBank, actor.headingY, actor.currentPitch);

      if (actor.mixer && actor.actions) {
        setExclusiveWeights(
          actor.actions,
          { walk: isGliding ? 0.25 : 1, idle: isGliding ? 0.75 : 0 },
          dt,
          3.5,
        );
        actor.mixer.timeScale = isGliding ? 0.85 : 1.0;
      } else if (actor.parts) {
        animateAnimalParts(actor.parts, t, isGliding ? 0.65 : 1.0);
      }
    }

    // 4. Update Crabs (Kepiting sideways scuttling & decomposing dead marine animals on seabed)
    for (let i = 0; i < this.crabs.length; i++) {
      const cr = this.crabs[i];
      const actor = cr.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      cr.stateTimer -= dt;
      const carcass = this.carcasses[cr.targetCarcassIdx];
      let clipMode: 'walk' | 'feed' | 'idle' = 'walk';
      let bodyYawTarget = actor.headingY;

      if (cr.state === 'decomposing') {
        clipMode = 'feed';
        if (!carcass || carcass.respawnTimer > 0 || cr.stateTimer <= 0) {
          cr.state = 'scuttling';
          cr.targetCarcassIdx = (cr.targetCarcassIdx + 1) % Math.max(1, this.carcasses.length);
          cr.stateTimer = 7.0;
        } else {
          // Face claws directly toward the seabed carcass while scooping organic matter!
          bodyYawTarget = Math.atan2(-(carcass.z - actor.posZ), carcass.x - actor.posX);
          carcass.integrity = Math.max(0.12, carcass.integrity - dt * 0.045);
          if (carcass.integrity <= 0.14) {
            carcass.respawnTimer = 2.6;
          }
          cr.emitTimer -= dt;
          if (cr.emitTimer <= 0) {
            cr.emitTimer = 0.62;
            // Gentle rising organic nutrient specks returning minerals to ocean ecosystem
            this.particles.emit(carcass.x, carcass.y + 0.22, carcass.z, 3, 0xfcd34d, {
              speed: 0.45,
              upMin: 0.35,
              upMax: 0.95,
              buoyancy: 0.75,
              gravity: 0.1,
              scale: 0.48,
            });
          }
        }
      } else if (cr.state === 'pausing') {
        clipMode = 'idle';
        if (cr.stateTimer <= 0) {
          cr.state = 'scuttling';
          cr.stateTimer = 6.5;
        }
      } else {
        // Scuttling sideways toward active seabed carcass
        let goalX = cr.wanderX;
        let goalZ = cr.wanderZ;
        let headingToCarcass = false;
        if (carcass && carcass.respawnTimer <= 0) {
          const offsetAng = (cr.idx * 1.45) % (Math.PI * 2);
          goalX = carcass.x + Math.cos(offsetAng) * 0.88;
          goalZ = carcass.z + Math.sin(offsetAng) * 0.88;
          headingToCarcass = true;
        }

        const dx = goalX - actor.posX;
        const dz = goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.32) {
          if (headingToCarcass) {
            cr.state = 'decomposing';
            cr.stateTimer = 5.5 + (cr.idx % 3) * 1.4;
            cr.emitTimer = 0.2;
          } else {
            cr.state = 'pausing';
            cr.stateTimer = 1.6;
            const ang = Math.random() * Math.PI * 2;
            cr.wanderX = Math.cos(ang) * (3 + Math.random() * 5);
            cr.wanderZ = Math.sin(ang) * (3 + Math.random() * 5);
          }
        } else {
          const travelYaw = Math.atan2(-dz, dx);
          const spd = 1.05 * speedBoost;
          actor.posX += (dx / dist) * spd * dt;
          actor.posZ += (dz / dist) * spd * dt;
          // Iconic authentic sideways crab walk (~72 deg perpendicular to travel direction!)
          bodyYawTarget = travelYaw + cr.sidewaysSign * 1.25;
        }
      }

      const yawDiff = wrapAngleDiff(bodyYawTarget, actor.headingY);
      actor.headingY += yawDiff * Math.min(1, 5.2 * dt);

      const gY = groundHeightAt('laut', actor.posX, actor.posZ);
      actor.group.position.set(actor.posX, gY + 0.02, actor.posZ);
      actor.group.rotation.set(0, actor.headingY, 0);

      if (actor.mixer && actor.actions) {
        setExclusiveWeights(
          actor.actions,
          {
            walk: clipMode === 'walk' ? 1 : 0,
            feed: clipMode === 'feed' ? 1 : 0,
            idle: clipMode === 'idle' ? 1 : 0,
          },
          dt,
          7.0,
        );
        actor.mixer.timeScale = clipMode === 'walk' ? 1.15 : 1.0;
      } else if (actor.parts) {
        animateAnimalParts(actor.parts, t, clipMode === 'walk' ? 1.2 : 0.7);
      }
    }

    this.particles.update(dt);
  }
}

// ============================================================================
// 2. EKOSISTEM PEGUNUNGAN — MountainFoodChainSystem
//    - kambing gunung grazing mossy alpine trails, alert scanning, bounding flee
//    - rubah gunung stalking, chasing, pouncing, and feeding on kambing!
//    - elang majestic alpine valley soaring
// ============================================================================

type GoatState = 'walking' | 'grazing' | 'fleeing' | 'caught' | 'respawning';
type MountainFoxState = 'patrolling' | 'stalking' | 'chasing' | 'pouncing' | 'feeding' | 'cooldown';

interface GoatAgent {
  actor: FoodChainActorRef;
  idx: number;
  bankSide: 1 | -1;
  state: GoatState;
  stateTimer: number;
  goalX: number;
  goalZ: number;
  caughtByFoxIdx: number;
}

interface MountainFoxAgent {
  actor: FoodChainActorRef;
  idx: number;
  bankSide: 1 | -1;
  state: MountainFoxState;
  stateTimer: number;
  huntCooldown: number;
  targetGoatIdx: number;
  goalX: number;
  goalZ: number;
  pounceStartX: number;
  pounceStartZ: number;
  pounceEndX: number;
  pounceEndZ: number;
  pounceDur: number;
  pounceTime: number;
}

interface MountainEagleAgent {
  actor: FoodChainActorRef;
  idx: number;
  angle: number;
  radius: number;
  baseAlt: number;
}

function clampToMountainBank(x: number, z: number, bankSide: 1 | -1): { x: number; z: number } {
  const cz = THREE.MathUtils.clamp(z, -11.5, 11.5);
  const rcx = mountainRiverCenterX(cz);
  const minEdge = mountainRiverHalfWidth(cz) + 1.35;
  const maxEdge = 11.8;
  let cx = x;
  if (bankSide > 0) {
    cx = THREE.MathUtils.clamp(cx, rcx + minEdge, maxEdge);
  } else {
    cx = THREE.MathUtils.clamp(cx, -maxEdge, rcx - minEdge);
  }
  return { x: cx, z: cz };
}

function randomMountainBankSpot(bankSide: 1 | -1): { x: number; z: number } {
  const z = -9.5 + Math.random() * 19.0;
  const rcx = mountainRiverCenterX(z);
  const minEdge = mountainRiverHalfWidth(z) + 1.65;
  const x =
    bankSide > 0
      ? rcx + minEdge + Math.random() * Math.max(1.8, 10.6 - (rcx + minEdge))
      : rcx - minEdge - Math.random() * Math.max(1.8, 10.6 + (rcx - minEdge));
  return clampToMountainBank(x, z, bankSide);
}

export class MountainFoodChainSystem {
  public readonly fxGroup = new THREE.Group();
  private particles: FoodChainParticlePool;
  private goats: GoatAgent[] = [];
  private foxes: MountainFoxAgent[] = [];
  private eagles: MountainEagleAgent[] = [];
  private poseHint: WildlifePoseHint = {};
  private eagleHint: EagleFlightHint = { swoopWeight: 0, flapBoost: 0, talonExtend: 0, headPitch: 0 };

  constructor(lowPower = false) {
    this.particles = new FoodChainParticlePool(lowPower ? 28 : 54, 0xd6d3d1);
    this.fxGroup.add(this.particles.group);
  }

  public registerActor(actor: FoodChainActorRef, idx: number): void {
    if (actor.modelType === 'kambing') {
      const bankSide: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      const start = randomMountainBankSpot(bankSide);
      const next = randomMountainBankSpot(bankSide);
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.goats.push({
        actor,
        idx,
        bankSide,
        state: idx % 3 === 0 ? 'grazing' : 'walking',
        stateTimer: 2.2 + (idx % 4) * 1.4,
        goalX: next.x,
        goalZ: next.z,
        caughtByFoxIdx: -1,
      });
    } else if (actor.modelType === 'rubah') {
      const bankSide: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      const start = randomMountainBankSpot(bankSide);
      const next = randomMountainBankSpot(bankSide);
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.foxes.push({
        actor,
        idx,
        bankSide,
        state: 'patrolling',
        stateTimer: 3.0 + idx * 1.2,
        huntCooldown: 2.0 + idx * 2.4,
        targetGoatIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        pounceStartX: start.x,
        pounceStartZ: start.z,
        pounceEndX: start.x,
        pounceEndZ: start.z,
        pounceDur: 0.62,
        pounceTime: 0,
      });
    } else if (actor.modelType === 'elang') {
      const ang = idx * Math.PI + 0.5;
      this.eagles.push({
        actor,
        idx,
        angle: ang,
        radius: 9.2 + idx * 2.2,
        baseAlt: 7.4 + idx * 1.3,
      });
    }
  }

  public update(t: number, dt: number, speedBoost: number): void {
    // 1. Update Mountain Foxes (Rubah stalking, chasing, pouncing & feeding on Kambing)
    for (let i = 0; i < this.foxes.length; i++) {
      const fox = this.foxes[i];
      const actor = fox.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      fox.huntCooldown = Math.max(0, fox.huntCooldown - dt);
      fox.stateTimer -= dt;

      let moveSpeed = 1.65 * speedBoost;
      let desiredHeading = actor.headingY;
      let jumpArcY = 0;
      const hint = this.poseHint;
      hint.walkWeight = 0;
      hint.runWeight = 0;
      hint.stalkWeight = 0;
      hint.grazeWeight = 0;
      hint.restWeight = 0;
      hint.pounceWeight = 0;
      hint.feedWeight = 0;
      hint.collapsedWeight = 0;
      hint.headYaw = Math.sin(t * 1.8 + fox.idx) * 0.2;

      if (fox.state === 'patrolling' || fox.state === 'cooldown') {
        hint.walkWeight = 1;
        const dx = fox.goalX - actor.posX;
        const dz = fox.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2 || fox.stateTimer <= 0) {
          const next = randomMountainBankSpot(fox.bankSide);
          fox.goalX = next.x;
          fox.goalZ = next.z;
          fox.stateTimer = 5.0 + Math.random() * 3.0;
          if (fox.state === 'cooldown') fox.state = 'patrolling';
        }
        desiredHeading = Math.atan2(-dz, dx);

        if (fox.state === 'patrolling' && fox.huntCooldown <= 0) {
          let bestIdx = -1;
          let bestDist = 14.5;
          for (let g = 0; g < this.goats.length; g++) {
            const goat = this.goats[g];
            if (!goat.actor.active || goat.bankSide !== fox.bankSide) continue;
            if (goat.state === 'caught' || goat.state === 'respawning') continue;
            if (goat.caughtByFoxIdx !== -1 && goat.caughtByFoxIdx !== i) continue;
            const d = Math.hypot(goat.actor.posX - actor.posX, goat.actor.posZ - actor.posZ);
            if (d < bestDist && d > 1.8) {
              bestDist = d;
              bestIdx = g;
            }
          }
          if (bestIdx !== -1) {
            fox.targetGoatIdx = bestIdx;
            fox.state = 'stalking';
            fox.stateTimer = 4.5;
          } else {
            fox.huntCooldown = 2.0;
          }
        }
      } else if (fox.state === 'stalking') {
        const prey = this.goats[fox.targetGoatIdx];
        if (!prey || !prey.actor.active || prey.state === 'caught' || prey.state === 'respawning' || fox.stateTimer <= 0) {
          fox.state = 'patrolling';
          fox.targetGoatIdx = -1;
          fox.huntCooldown = 2.2;
        } else {
          hint.stalkWeight = 1;
          moveSpeed = 1.12 * speedBoost;
          const dx = prey.actor.posX - actor.posX;
          const dz = prey.actor.posZ - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist < 4.6) {
            fox.state = 'chasing';
            fox.stateTimer = 6.2;
            prey.state = 'fleeing';
            prey.stateTimer = 4.5;
          }
        }
      } else if (fox.state === 'chasing') {
        const prey = this.goats[fox.targetGoatIdx];
        if (!prey || !prey.actor.active || prey.state === 'caught' || prey.state === 'respawning' || fox.stateTimer <= 0) {
          fox.state = 'cooldown';
          fox.targetGoatIdx = -1;
          fox.huntCooldown = 4.0;
          fox.stateTimer = 3.0;
        } else {
          hint.runWeight = 1;
          moveSpeed = 3.65 * Math.max(1.0, speedBoost);
          const dx = prey.actor.posX - actor.posX;
          const dz = prey.actor.posZ - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist < 2.25) {
            fox.state = 'pouncing';
            fox.pounceStartX = actor.posX;
            fox.pounceStartZ = actor.posZ;
            fox.pounceEndX = prey.actor.posX - (dx / Math.max(0.01, dist)) * 0.55;
            fox.pounceEndZ = prey.actor.posZ - (dz / Math.max(0.01, dist)) * 0.55;
            fox.pounceTime = 0;
            fox.pounceDur = 0.56;
          }
        }
      } else if (fox.state === 'pouncing') {
        const prey = this.goats[fox.targetGoatIdx];
        fox.pounceTime += dt;
        const u = THREE.MathUtils.clamp(fox.pounceTime / fox.pounceDur, 0, 1);
        hint.pounceWeight = Math.sin(u * Math.PI);
        moveSpeed = 0;
        actor.posX = THREE.MathUtils.lerp(fox.pounceStartX, fox.pounceEndX, u);
        actor.posZ = THREE.MathUtils.lerp(fox.pounceStartZ, fox.pounceEndZ, u);
        jumpArcY = Math.sin(u * Math.PI) * 0.95;
        if (prey) {
          desiredHeading = Math.atan2(-(prey.actor.posZ - actor.posZ), prey.actor.posX - actor.posX);
        }
        if (u >= 1) {
          if (prey && prey.actor.active) {
            prey.state = 'caught';
            prey.caughtByFoxIdx = i;
            prey.stateTimer = 3.8;
            const gy = groundHeightAt('pegunungan', prey.actor.posX, prey.actor.posZ);
            this.particles.emit(prey.actor.posX, gy + 0.35, prey.actor.posZ, 10, 0xd6d3d1, {
              speed: 1.7,
              upMin: 0.5,
              upMax: 1.4,
              gravity: 2.2,
            });
          }
          fox.state = 'feeding';
          fox.stateTimer = 3.6;
        }
      } else if (fox.state === 'feeding') {
        const prey = this.goats[fox.targetGoatIdx];
        hint.feedWeight = 1;
        moveSpeed = 0;
        if (prey) {
          desiredHeading = Math.atan2(-(prey.actor.posZ - actor.posZ), prey.actor.posX - actor.posX);
        }
        if (fox.stateTimer <= 0) {
          fox.state = 'cooldown';
          fox.stateTimer = 4.2;
          fox.huntCooldown = 6.0 + fox.idx * 2.0;
          fox.targetGoatIdx = -1;
        }
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, (fox.state === 'chasing' ? 6.5 : 4.2) * dt);

      if (moveSpeed > 0.001) {
        actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
        actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
      }
      const clamped = clampToMountainBank(actor.posX, actor.posZ, fox.bankSide);
      actor.posX = clamped.x;
      actor.posZ = clamped.z;

      const gy = groundHeightAt('pegunungan', actor.posX, actor.posZ);
      const fwdX = actor.posX + Math.cos(actor.headingY) * 0.45;
      const fwdZ = actor.posZ - Math.sin(actor.headingY) * 0.45;
      const fwdY = groundHeightAt('pegunungan', fwdX, fwdZ);
      const slopePitch = THREE.MathUtils.clamp(Math.atan2(fwdY - gy, 0.45) * 0.72, -0.32, 0.32);
      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, slopePitch, 5.5, dt);

      actor.group.position.set(actor.posX, gy + jumpArcY, actor.posZ);
      actor.group.rotation.set(0, actor.headingY, actor.currentPitch);

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, fox.state === 'chasing' ? 1.5 : 1.0, hint);
      }
    }

    // 2. Update Mountain Goats (Kambing grazing, alert walking, fleeing foxes, collapsing & respawning)
    for (let i = 0; i < this.goats.length; i++) {
      const goat = this.goats[i];
      const actor = goat.actor;

      if (goat.state === 'respawning') {
        goat.stateTimer -= dt;
        actor.group.visible = false;
        if (goat.stateTimer <= 0) {
          const spot = randomMountainBankSpot(goat.bankSide);
          const next = randomMountainBankSpot(goat.bankSide);
          actor.posX = spot.x;
          actor.posZ = spot.z;
          actor.currentScale = 0.02;
          goat.goalX = next.x;
          goat.goalZ = next.z;
          goat.caughtByFoxIdx = -1;
          goat.state = 'walking';
          goat.stateTimer = 4.0;
        }
        continue;
      }

      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      goat.stateTimer -= dt;
      const hint = this.poseHint;
      hint.walkWeight = 0;
      hint.runWeight = 0;
      hint.grazeWeight = 0;
      hint.collapsedWeight = 0;
      hint.headYaw = Math.sin(t * 1.4 + goat.idx) * 0.2;

      let moveSpeed = 1.25 * speedBoost;
      let desiredHeading = actor.headingY;

      if (goat.state === 'caught') {
        hint.collapsedWeight = 1;
        moveSpeed = 0;
        if (goat.stateTimer <= 0) {
          goat.state = 'respawning';
          goat.stateTimer = 2.6;
          actor.group.visible = false;
          continue;
        }
      } else if (goat.state === 'fleeing') {
        hint.runWeight = 1;
        moveSpeed = 2.95 * Math.max(1.0, speedBoost);
        // Flee away from nearest chasing fox along the alpine ridge
        let threatX = 0;
        let threatZ = 0;
        let bestD = 999;
        for (let f = 0; f < this.foxes.length; f++) {
          const fx = this.foxes[f];
          if (!fx.actor.active || fx.bankSide !== goat.bankSide) continue;
          const d = Math.hypot(fx.actor.posX - actor.posX, fx.actor.posZ - actor.posZ);
          if (d < bestD) {
            bestD = d;
            threatX = fx.actor.posX;
            threatZ = fx.actor.posZ;
          }
        }
        desiredHeading = Math.atan2(-(actor.posZ - threatZ), actor.posX - threatX) + Math.sin(t * 4 + goat.idx) * 0.35;
        if (goat.stateTimer <= 0 && bestD > 7.5) {
          goat.state = 'walking';
          goat.stateTimer = 4.0;
        }
      } else if (goat.state === 'grazing') {
        hint.grazeWeight = 1;
        moveSpeed = 0;
        if (goat.stateTimer <= 0) {
          goat.state = 'walking';
          const next = randomMountainBankSpot(goat.bankSide);
          goat.goalX = next.x;
          goat.goalZ = next.z;
          goat.stateTimer = 5.0 + Math.random() * 3.0;
        }
      } else {
        hint.walkWeight = 1;
        const dx = goat.goalX - actor.posX;
        const dz = goat.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 1.1 || goat.stateTimer <= 0) {
          goat.state = 'grazing';
          goat.stateTimer = 3.2 + Math.random() * 2.6;
        }
      }

      if (goat.state !== 'caught') {
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, (goat.state === 'fleeing' ? 5.8 : 3.4) * dt);
        if (moveSpeed > 0.001) {
          actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
          actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
        }
        const clamped = clampToMountainBank(actor.posX, actor.posZ, goat.bankSide);
        actor.posX = clamped.x;
        actor.posZ = clamped.z;
      }

      const gy = groundHeightAt('pegunungan', actor.posX, actor.posZ);
      const fwdX = actor.posX + Math.cos(actor.headingY) * 0.5;
      const fwdZ = actor.posZ - Math.sin(actor.headingY) * 0.5;
      const fwdY = groundHeightAt('pegunungan', fwdX, fwdZ);
      const slopePitch = goat.state === 'caught' ? 0 : THREE.MathUtils.clamp(Math.atan2(fwdY - gy, 0.5) * 0.72, -0.34, 0.34);
      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, slopePitch, 5.0, dt);

      actor.group.position.set(actor.posX, gy, actor.posZ);
      actor.group.rotation.set(0, actor.headingY, actor.currentPitch);

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, goat.state === 'fleeing' ? 1.45 : 1.0, hint);
      }
    }

    // 3. Update Mountain Eagles (majestic soaring over the alpine valley)
    for (let i = 0; i < this.eagles.length; i++) {
      const eg = this.eagles[i];
      const actor = eg.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      eg.angle += dt * (0.34 + eg.idx * 0.06) * speedBoost;
      const r = eg.radius + Math.sin(t * 0.45 + eg.idx * 2.0) * 2.2;
      const nextX = Math.cos(eg.angle) * r;
      const nextZ = Math.sin(eg.angle) * r;
      const desiredHeading = Math.atan2(-(nextZ - actor.posZ), nextX - actor.posX);
      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, 4.0 * dt);
      actor.posX = nextX;
      actor.posZ = nextZ;
      actor.altitude = eg.baseAlt + Math.sin(t * 0.75 + eg.idx * 1.8) * 1.1;

      actor.currentBank = THREE.MathUtils.damp(actor.currentBank, THREE.MathUtils.clamp(-diff * 0.65, -0.38, 0.38), 3.5, dt);
      actor.group.position.set(actor.posX, actor.altitude, actor.posZ);
      actor.group.rotation.set(actor.currentBank, actor.headingY, 0);

      if (actor.parts) {
        const climbing = Math.sin(t * 0.6 + eg.idx) > 0.45;
        this.eagleHint.swoopWeight = 0;
        this.eagleHint.flapBoost = climbing ? 0.8 : 0.15;
        this.eagleHint.talonExtend = 0;
        this.eagleHint.headPitch = -0.14;
        this.poseHint.eagleHint = this.eagleHint;
        animateAnimalParts(actor.parts, t, 1.0, this.poseHint);
      }
    }

    this.particles.update(dt);
  }
}

// ============================================================================
// 3. EKOSISTEM GURUN — DesertFoodChainSystem
//    - unta walking dunes & eating cactus (CamelEatCactus + cactus wobble & pulp FX)
//    - tikus_kanguru authentic bipedal ricochet hopping & evasive zig-zag fleeing
//    - ular_derik coiling/rattling/striking & eating tikus_kanguru
//    - kalajengking scuttling & native GLB Attack stinger-striking tikus_kanguru
//    - rubah_fennec (omnivore!) hunting BOTH tikus_kanguru AND kalajengking + flora foraging
//    - elang soaring & diving to snatch ular_derik OR rubah_fennec!
// ============================================================================

type CamelState = 'pacing' | 'approaching_cactus' | 'eating_cactus' | 'idle_scan';
type KangarooRatState = 'hopping' | 'foraging' | 'fleeing' | 'caught' | 'respawning';
type RattlerState = 'slithering' | 'coiling' | 'striking' | 'feeding' | 'caught_by_eagle' | 'respawning';
type ScorpionState = 'scuttling' | 'stalking' | 'striking' | 'feeding' | 'caught_by_fennec' | 'respawning';
type FennecState = 'trotting' | 'stalking' | 'chasing' | 'pouncing' | 'feeding' | 'foraging_flora' | 'caught_by_eagle' | 'respawning';
type DesertEagleState = 'soaring' | 'diving' | 'carrying' | 'cooldown';

interface CamelAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: CamelState;
  stateTimer: number;
  goalX: number;
  goalZ: number;
  targetCactus: FoodChainProducerRef | null;
  crumbTimer: number;
}

interface KangarooRatAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: KangarooRatState;
  stateTimer: number;
  goalX: number;
  goalZ: number;
  claimedBy: string;
}

interface RattlerAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: RattlerState;
  stateTimer: number;
  huntCooldown: number;
  targetRatIdx: number;
  goalX: number;
  goalZ: number;
  claimedByEagleIdx: number;
}

interface ScorpionAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: ScorpionState;
  stateTimer: number;
  huntCooldown: number;
  targetRatIdx: number;
  goalX: number;
  goalZ: number;
  claimedByFennecIdx: number;
}

interface FennecAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: FennecState;
  stateTimer: number;
  huntCooldown: number;
  dietCycle: number; // cycles: rat -> scorpion -> rat -> desert flora (true omnivore!)
  targetKind: 'rat' | 'scorpion' | 'flora' | 'none';
  targetIdx: number;
  goalX: number;
  goalZ: number;
  pounceStartX: number;
  pounceStartZ: number;
  pounceEndX: number;
  pounceEndZ: number;
  pounceTime: number;
  pounceDur: number;
  claimedByEagleIdx: number;
}

interface DesertEagleAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: DesertEagleState;
  stateTimer: number;
  huntCooldown: number;
  soarAngle: number;
  soarRadius: number;
  soarAlt: number;
  preyKind: 'snake' | 'fennec' | 'none';
  preyIdx: number;
  nextPreyPref: 'snake' | 'fennec';
  diveStart: THREE.Vector3;
  diveMid: THREE.Vector3;
  diveEnd: THREE.Vector3;
  diveProgress: number;
  carryTimer: number;
}

function clampDesertDryLand(x: number, z: number): { x: number; z: number } {
  let cx = THREE.MathUtils.clamp(x, -14.2, 14.2);
  let cz = THREE.MathUtils.clamp(z, -14.2, 14.2);
  // Keep strictly outside desert oasis pond at (3.2, 2.0), radius 5.3m
  const dx = cx - 3.2;
  const dz = cz - 2.0;
  const distSq = dx * dx + dz * dz;
  const minR = 5.3;
  if (distSq < minR * minR) {
    const dist = Math.sqrt(distSq);
    const nx = dist > 0.001 ? dx / dist : -1;
    const nz = dist > 0.001 ? dz / dist : 0;
    cx = 3.2 + nx * minR;
    cz = 2.0 + nz * minR;
  }
  return { x: cx, z: cz };
}

function randomDesertDrySpot(minRad = 3.2, maxRad = 12.2): { x: number; z: number } {
  for (let tries = 0; tries < 10; tries++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = minRad + Math.random() * (maxRad - minRad);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (Math.hypot(x - 3.2, z - 2.0) >= 5.6) return { x, z };
  }
  return { x: -7.5, z: -4.5 };
}

export class DesertFoodChainSystem {
  public readonly fxGroup = new THREE.Group();
  private particles: FoodChainParticlePool;
  private cacti: FoodChainProducerRef[];
  private camels: CamelAgent[] = [];
  private rats: KangarooRatAgent[] = [];
  private rattlers: RattlerAgent[] = [];
  private scorpions: ScorpionAgent[] = [];
  private fennecs: FennecAgent[] = [];
  private eagles: DesertEagleAgent[] = [];
  private poseHint: WildlifePoseHint = {};
  private eagleHint: EagleFlightHint = { swoopWeight: 0, flapBoost: 0, talonExtend: 0, headPitch: 0 };
  private _bezTmp = new THREE.Vector3();

  constructor(producers: FoodChainProducerRef[], lowPower = false) {
    this.cacti = producers.filter((p) => p.kind === 'cactus');
    this.particles = new FoodChainParticlePool(lowPower ? 38 : 74, 0xefd7a8);
    this.fxGroup.add(this.particles.group);
  }

  public registerActor(actor: FoodChainActorRef, idx: number): void {
    const start = randomDesertDrySpot(4.0, 11.5);
    const next = randomDesertDrySpot(3.5, 11.5);

    if (actor.modelType === 'unta') {
      const cactus = this.cacti.length > 0 ? this.cacti[idx % this.cacti.length] : null;
      actor.posX = cactus ? clampDesertDryLand(cactus.x + 2.8, cactus.z + 1.5).x : start.x;
      actor.posZ = cactus ? clampDesertDryLand(cactus.x + 2.8, cactus.z + 1.5).z : start.z;
      actor.headingY = cactus ? Math.atan2(-(cactus.z - actor.posZ), cactus.x - actor.posX) : 0;
      this.camels.push({
        actor,
        idx,
        state: idx % 2 === 0 && cactus ? 'approaching_cactus' : 'pacing',
        stateTimer: 4.5 + idx * 1.5,
        goalX: next.x,
        goalZ: next.z,
        targetCactus: cactus,
        crumbTimer: 0,
      });
    } else if (actor.modelType === 'tikus_kanguru') {
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.rats.push({
        actor,
        idx,
        state: idx % 3 === 0 ? 'foraging' : 'hopping',
        stateTimer: 1.8 + (idx % 4) * 1.1,
        goalX: next.x,
        goalZ: next.z,
        claimedBy: '',
      });
    } else if (actor.modelType === 'ular_derik') {
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.rattlers.push({
        actor,
        idx,
        state: 'slithering',
        stateTimer: 4.0 + idx * 1.4,
        huntCooldown: 2.2 + idx * 2.0,
        targetRatIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        claimedByEagleIdx: -1,
      });
    } else if (actor.modelType === 'kalajengking') {
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.scorpions.push({
        actor,
        idx,
        state: 'scuttling',
        stateTimer: 3.5 + idx * 1.1,
        huntCooldown: 2.6 + idx * 1.9,
        targetRatIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        claimedByFennecIdx: -1,
      });
    } else if (actor.modelType === 'rubah_fennec') {
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.fennecs.push({
        actor,
        idx,
        state: 'trotting',
        stateTimer: 3.2 + idx * 1.2,
        huntCooldown: 1.8 + idx * 2.1,
        dietCycle: idx % 3,
        targetKind: 'none',
        targetIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        pounceStartX: start.x,
        pounceStartZ: start.z,
        pounceEndX: start.x,
        pounceEndZ: start.z,
        pounceTime: 0,
        pounceDur: 0.48,
        claimedByEagleIdx: -1,
      });
    } else if (actor.modelType === 'elang') {
      const ang = idx * Math.PI + 0.8;
      this.eagles.push({
        actor,
        idx,
        state: 'soaring',
        stateTimer: 4.0,
        huntCooldown: 3.2 + idx * 3.5,
        soarAngle: ang,
        soarRadius: 9.0 + idx * 2.0,
        soarAlt: 7.4 + idx * 1.2,
        preyKind: 'none',
        preyIdx: -1,
        nextPreyPref: idx % 2 === 0 ? 'snake' : 'fennec',
        diveStart: new THREE.Vector3(),
        diveMid: new THREE.Vector3(),
        diveEnd: new THREE.Vector3(),
        diveProgress: 0,
        carryTimer: 0,
      });
    }
  }

  private alignDesertGround(actor: FoodChainActorRef, extraY = 0, dt = 0.016, pitchEnabled = true): void {
    const gy = groundHeightAt('gurun', actor.posX, actor.posZ);
    let pitch = 0;
    if (pitchEnabled) {
      const fwdX = actor.posX + Math.cos(actor.headingY) * 0.55;
      const fwdZ = actor.posZ - Math.sin(actor.headingY) * 0.55;
      const fwdY = groundHeightAt('gurun', fwdX, fwdZ);
      pitch = THREE.MathUtils.clamp(Math.atan2(fwdY - gy, 0.55) * 0.65, -0.26, 0.26);
    }
    actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, pitch, 5.2, dt);
    actor.group.position.set(actor.posX, gy + extraY, actor.posZ);
    actor.group.rotation.set(0, actor.headingY, actor.currentPitch);
  }

  public update(t: number, dt: number, disturbance: DisturbanceMode, speedBoost: number): void {
    const noProducers = disturbance === 'produsen_rusak';

    // ------------------------------------------------------------------
    // 1. UNTA (Camel) — Pacing dunes & eating cactus with thick-lipped chewing!
    // ------------------------------------------------------------------
    for (let i = 0; i < this.camels.length; i++) {
      const cm = this.camels[i];
      const actor = cm.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      cm.stateTimer -= dt;
      let moveSpeed = 0;
      let desiredHeading = actor.headingY;
      let clipMode: 'walk' | 'idle' | 'feed' = 'walk';

      if (cm.state === 'eating_cactus') {
        clipMode = 'feed';
        moveSpeed = 0;
        const c = cm.targetCactus;
        if (!c || noProducers || cm.stateTimer <= 0) {
          cm.state = 'pacing';
          cm.targetCactus = null;
          const spot = randomDesertDrySpot(4.5, 12.2);
          cm.goalX = spot.x;
          cm.goalZ = spot.z;
          cm.stateTimer = 7.0 + Math.random() * 4.0;
        } else {
          desiredHeading = Math.atan2(-(c.z - actor.posZ), c.x - actor.posX);
          // Subtle cactus wobble while camel bites & chews cactus pads!
          c.group.rotation.x = Math.sin(t * 5.2 + cm.idx) * 0.055;
          cm.crumbTimer -= dt;
          if (cm.crumbTimer <= 0) {
            cm.crumbTimer = 0.65;
            const snoutX = actor.posX + Math.cos(actor.headingY) * 1.15;
            const snoutZ = actor.posZ - Math.sin(actor.headingY) * 1.15;
            const gY = groundHeightAt('gurun', snoutX, snoutZ);
            this.particles.emit(snoutX, gY + 1.55 * actor.currentScale, snoutZ, 4, 0x4ade80, {
              speed: 0.75,
              upMin: 0.2,
              upMax: 0.85,
              gravity: 3.4,
              scale: 0.58,
            });
          }
        }
      } else if (cm.state === 'approaching_cactus') {
        if (noProducers || this.cacti.length === 0) {
          cm.state = 'pacing';
          cm.stateTimer = 6.0;
        } else {
          if (!cm.targetCactus) {
            cm.targetCactus = this.cacti[(cm.idx * 2 + Math.floor(t * 0.5)) % this.cacti.length];
          }
          const c = cm.targetCactus;
          const dx = c.x - actor.posX;
          const dz = c.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          // Stop cleanly right at snout-eating range (~1.65m from cactus center)
          if (dist < 1.72) {
            cm.state = 'eating_cactus';
            cm.stateTimer = 5.4 + (cm.idx % 3) * 1.4;
            cm.crumbTimer = 0.35;
          } else {
            moveSpeed = 1.24 * speedBoost;
            if (cm.stateTimer <= 0) {
              cm.state = 'pacing';
              cm.targetCactus = null;
              cm.stateTimer = 5.0;
            }
          }
        }
      } else if (cm.state === 'idle_scan') {
        clipMode = 'idle';
        moveSpeed = 0;
        if (cm.stateTimer <= 0) {
          if (!noProducers && this.cacti.length > 0 && Math.random() < 0.68) {
            cm.targetCactus = this.cacti[Math.floor(Math.random() * this.cacti.length)];
            cm.state = 'approaching_cactus';
            cm.stateTimer = 11.0;
          } else {
            const spot = randomDesertDrySpot(4.5, 12.2);
            cm.goalX = spot.x;
            cm.goalZ = spot.z;
            cm.state = 'pacing';
            cm.stateTimer = 7.5;
          }
        }
      } else {
        // Pacing across desert dunes
        moveSpeed = 1.22 * speedBoost;
        const dx = cm.goalX - actor.posX;
        const dz = cm.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 1.4 || cm.stateTimer <= 0) {
          if (!noProducers && this.cacti.length > 0 && Math.random() < 0.62) {
            cm.targetCactus = this.cacti[Math.floor(Math.random() * this.cacti.length)];
            cm.state = 'approaching_cactus';
            cm.stateTimer = 11.0;
          } else {
            cm.state = 'idle_scan';
            cm.stateTimer = 3.2 + Math.random() * 2.0;
          }
        }
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, 2.2 * dt);
      if (moveSpeed > 0.001) {
        actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
        actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
      }
      const dry = clampDesertDryLand(actor.posX, actor.posZ);
      actor.posX = dry.x;
      actor.posZ = dry.z;
      this.alignDesertGround(actor, 0, dt, true);

      if (actor.mixer && actor.actions) {
        setExclusiveWeights(
          actor.actions,
          {
            walk: clipMode === 'walk' ? 1 : 0,
            idle: clipMode === 'idle' ? 1 : 0,
            feed: clipMode === 'feed' ? 1 : 0,
          },
          dt,
          3.4,
        );
        actor.mixer.timeScale = clipMode === 'walk' ? THREE.MathUtils.clamp(speedBoost, 0.85, 1.3) : 1.0;
      } else if (actor.parts) {
        this.poseHint.walkWeight = clipMode === 'walk' ? 1 : 0;
        animateAnimalParts(actor.parts, t, 1.0, this.poseHint);
      }
    }

    // ------------------------------------------------------------------
    // 2. ULAR DERIK (Rattlesnake) — Sidewinding, Coiling, Rattling & Striking Kangaroo Rat
    // ------------------------------------------------------------------
    for (let i = 0; i < this.rattlers.length; i++) {
      const sn = this.rattlers[i];
      const actor = sn.actor;

      if (sn.state === 'respawning') {
        sn.stateTimer -= dt;
        actor.group.visible = false;
        if (sn.stateTimer <= 0) {
          const spot = randomDesertDrySpot(4.5, 12.0);
          actor.posX = spot.x;
          actor.posZ = spot.z;
          actor.currentScale = 0.02;
          sn.claimedByEagleIdx = -1;
          sn.state = 'slithering';
          sn.stateTimer = 4.5;
          sn.huntCooldown = 3.5;
        }
        continue;
      }

      if (sn.state === 'caught_by_eagle') {
        // Position controlled by eagle; keep wriggling animation vivid!
        if (actor.parts) {
          const h = this.poseHint;
          h.walkWeight = 0;
          h.runWeight = 0;
          h.stalkWeight = 0;
          h.pounceWeight = 0;
          h.feedWeight = 0;
          h.collapsedWeight = 1;
          animateAnimalParts(actor.parts, t, 1.35, h);
        }
        continue;
      }

      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      sn.huntCooldown = Math.max(0, sn.huntCooldown - dt);
      sn.stateTimer -= dt;

      let moveSpeed = 1.15 * speedBoost;
      let desiredHeading = actor.headingY;
      const hint = this.poseHint;
      hint.walkWeight = 1;
      hint.runWeight = 0;
      hint.stalkWeight = 0;
      hint.pounceWeight = 0;
      hint.feedWeight = 0;
      hint.collapsedWeight = 0;
      hint.headYaw = 0;

      if (sn.state === 'slithering') {
        const dx = sn.goalX - actor.posX;
        const dz = sn.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx) + Math.sin(t * 2.2 + sn.idx) * 0.25;
        if (dist < 1.2 || sn.stateTimer <= 0) {
          const next = randomDesertDrySpot(3.8, 12.0);
          sn.goalX = next.x;
          sn.goalZ = next.z;
          sn.stateTimer = 5.0 + Math.random() * 3.0;
        }

        if (sn.huntCooldown <= 0) {
          let bestIdx = -1;
          let bestD = 10.5;
          for (let r = 0; r < this.rats.length; r++) {
            const rat = this.rats[r];
            if (!rat.actor.active || rat.state === 'caught' || rat.state === 'respawning') continue;
            if (rat.claimedBy && rat.claimedBy !== `snake_${i}`) continue;
            const d = Math.hypot(rat.actor.posX - actor.posX, rat.actor.posZ - actor.posZ);
            if (d < bestD) {
              bestD = d;
              bestIdx = r;
            }
          }
          if (bestIdx !== -1) {
            sn.targetRatIdx = bestIdx;
            this.rats[bestIdx].claimedBy = `snake_${i}`;
            sn.state = 'coiling';
            sn.stateTimer = 5.5;
          } else {
            sn.huntCooldown = 2.0;
          }
        }
      } else if (sn.state === 'coiling') {
        const rat = this.rats[sn.targetRatIdx];
        if (!rat || !rat.actor.active || rat.state === 'caught' || rat.state === 'respawning' || sn.stateTimer <= 0) {
          if (rat && rat.claimedBy === `snake_${i}`) rat.claimedBy = '';
          sn.state = 'slithering';
          sn.targetRatIdx = -1;
          sn.huntCooldown = 2.5;
        } else {
          const dx = rat.actor.posX - actor.posX;
          const dz = rat.actor.posZ - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist > 1.85) {
            // Fast stalking slither to close strike distance
            hint.runWeight = 0.8;
            moveSpeed = 2.25 * Math.max(1.0, speedBoost);
          } else {
            // Coiled rattle warning posture right before venomous strike!
            hint.walkWeight = 0;
            hint.stalkWeight = 1;
            moveSpeed = 0.15;
            if (rat.state !== 'fleeing' && Math.random() < 0.04) {
              rat.state = 'fleeing';
              rat.stateTimer = 1.6;
            }
            if (dist < 1.65) {
              sn.state = 'striking';
              sn.stateTimer = 0.52;
            }
          }
        }
      } else if (sn.state === 'striking') {
        const rat = this.rats[sn.targetRatIdx];
        hint.walkWeight = 0;
        hint.pounceWeight = 1;
        moveSpeed = 2.6;
        if (rat) {
          desiredHeading = Math.atan2(-(rat.actor.posZ - actor.posZ), rat.actor.posX - actor.posX);
        }
        if (sn.stateTimer <= 0) {
          if (rat && rat.actor.active) {
            rat.state = 'caught';
            rat.stateTimer = 3.2;
            const gY = groundHeightAt('gurun', rat.actor.posX, rat.actor.posZ);
            this.particles.emit(rat.actor.posX, gY + 0.18, rat.actor.posZ, 8, 0xe7c996, {
              speed: 1.5,
              upMin: 0.4,
              upMax: 1.2,
              gravity: 2.6,
            });
          }
          sn.state = 'feeding';
          sn.stateTimer = 3.0;
        }
      } else if (sn.state === 'feeding') {
        const rat = this.rats[sn.targetRatIdx];
        hint.walkWeight = 0;
        hint.feedWeight = 1;
        moveSpeed = 0;
        if (rat) {
          desiredHeading = Math.atan2(-(rat.actor.posZ - actor.posZ), rat.actor.posX - actor.posX);
        }
        if (sn.stateTimer <= 0) {
          if (rat && rat.claimedBy === `snake_${i}`) rat.claimedBy = '';
          sn.state = 'slithering';
          sn.targetRatIdx = -1;
          sn.huntCooldown = 5.5 + sn.idx * 2.0;
          sn.stateTimer = 4.5;
        }
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, 5.2 * dt);
      if (moveSpeed > 0.001) {
        actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
        actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
      }
      const dry = clampDesertDryLand(actor.posX, actor.posZ);
      actor.posX = dry.x;
      actor.posZ = dry.z;
      this.alignDesertGround(actor, 0, dt, true);

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, sn.state === 'striking' ? 1.5 : 1.0, hint);
      }
    }

    // ------------------------------------------------------------------
    // 3. KALAJENGKING (Scorpion) — Scuttling & GLB Attack Stinger-Strike on Kangaroo Rat
    // ------------------------------------------------------------------
    for (let i = 0; i < this.scorpions.length; i++) {
      const sc = this.scorpions[i];
      const actor = sc.actor;

      if (sc.state === 'respawning') {
        sc.stateTimer -= dt;
        actor.group.visible = false;
        if (sc.stateTimer <= 0) {
          const spot = randomDesertDrySpot(4.0, 11.8);
          actor.posX = spot.x;
          actor.posZ = spot.z;
          actor.currentScale = 0.02;
          sc.claimedByFennecIdx = -1;
          sc.state = 'scuttling';
          sc.stateTimer = 4.0;
          sc.huntCooldown = 4.0;
        }
        continue;
      }

      if (sc.state === 'caught_by_fennec') {
        sc.stateTimer -= dt;
        const gY = groundHeightAt('gurun', actor.posX, actor.posZ);
        actor.group.position.set(actor.posX, gY + 0.06, actor.posZ);
        // Flipped/subdued briefly while fennec feeds
        actor.group.rotation.set(Math.PI * 0.78, actor.headingY, 0);
        if (actor.mixer && actor.actions) {
          setExclusiveWeights(actor.actions, { idle: 1 }, dt, 8.0);
        }
        if (sc.stateTimer <= 0) {
          sc.state = 'respawning';
          sc.stateTimer = 2.6;
          actor.group.visible = false;
        }
        continue;
      }

      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      sc.huntCooldown = Math.max(0, sc.huntCooldown - dt);
      sc.stateTimer -= dt;

      let moveSpeed = 1.02 * speedBoost;
      let desiredHeading = actor.headingY;
      let clipMode: 'walk' | 'idle' | 'defend' | 'pounce' = 'walk';

      if (sc.state === 'scuttling') {
        const dx = sc.goalX - actor.posX;
        const dz = sc.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 0.9 || sc.stateTimer <= 0) {
          const next = randomDesertDrySpot(3.5, 11.8);
          sc.goalX = next.x;
          sc.goalZ = next.z;
          sc.stateTimer = 4.5 + Math.random() * 2.5;
        }

        if (sc.huntCooldown <= 0 && sc.claimedByFennecIdx === -1) {
          let bestIdx = -1;
          let bestD = 9.5;
          for (let r = 0; r < this.rats.length; r++) {
            const rat = this.rats[r];
            if (!rat.actor.active || rat.state === 'caught' || rat.state === 'respawning') continue;
            if (rat.claimedBy && rat.claimedBy !== `scorp_${i}`) continue;
            const d = Math.hypot(rat.actor.posX - actor.posX, rat.actor.posZ - actor.posZ);
            if (d < bestD) {
              bestD = d;
              bestIdx = r;
            }
          }
          if (bestIdx !== -1) {
            sc.targetRatIdx = bestIdx;
            this.rats[bestIdx].claimedBy = `scorp_${i}`;
            sc.state = 'stalking';
            sc.stateTimer = 6.0;
          } else {
            sc.huntCooldown = 2.2;
          }
        }
      } else if (sc.state === 'stalking') {
        const rat = this.rats[sc.targetRatIdx];
        if (!rat || !rat.actor.active || rat.state === 'caught' || rat.state === 'respawning' || sc.stateTimer <= 0) {
          if (rat && rat.claimedBy === `scorp_${i}`) rat.claimedBy = '';
          sc.state = 'scuttling';
          sc.targetRatIdx = -1;
          sc.huntCooldown = 2.5;
        } else {
          const dx = rat.actor.posX - actor.posX;
          const dz = rat.actor.posZ - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          moveSpeed = 1.95 * Math.max(1.0, speedBoost);
          if (dist < 1.25) {
            sc.state = 'striking';
            sc.stateTimer = 0.85;
            if (actor.actions?.pounce) actor.actions.pounce.time = 0;
          }
        }
      } else if (sc.state === 'striking') {
        const rat = this.rats[sc.targetRatIdx];
        clipMode = 'pounce';
        moveSpeed = 0.28;
        if (rat) {
          desiredHeading = Math.atan2(-(rat.actor.posZ - actor.posZ), rat.actor.posX - actor.posX);
        }
        if (sc.stateTimer <= 0) {
          if (rat && rat.actor.active) {
            rat.state = 'caught';
            rat.stateTimer = 3.0;
            const gY = groundHeightAt('gurun', rat.actor.posX, rat.actor.posZ);
            this.particles.emit(rat.actor.posX, gY + 0.16, rat.actor.posZ, 7, 0xfde68a, {
              speed: 1.4,
              upMin: 0.4,
              upMax: 1.1,
              gravity: 2.5,
            });
          }
          sc.state = 'feeding';
          sc.stateTimer = 2.8;
        }
      } else if (sc.state === 'feeding') {
        const rat = this.rats[sc.targetRatIdx];
        clipMode = 'defend';
        moveSpeed = 0;
        if (rat) {
          desiredHeading = Math.atan2(-(rat.actor.posZ - actor.posZ), rat.actor.posX - actor.posX);
        }
        if (sc.stateTimer <= 0) {
          if (rat && rat.claimedBy === `scorp_${i}`) rat.claimedBy = '';
          sc.state = 'scuttling';
          sc.targetRatIdx = -1;
          sc.huntCooldown = 5.5 + sc.idx * 2.0;
          sc.stateTimer = 4.2;
        }
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, 6.2 * dt);
      if (moveSpeed > 0.001) {
        actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
        actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
      }
      const dry = clampDesertDryLand(actor.posX, actor.posZ);
      actor.posX = dry.x;
      actor.posZ = dry.z;
      this.alignDesertGround(actor, 0, dt, true);

      if (actor.mixer && actor.actions) {
        setExclusiveWeights(
          actor.actions,
          {
            walk: clipMode === 'walk' ? 1 : 0,
            idle: 0,
            defend: clipMode === 'defend' ? 1 : 0,
            pounce: clipMode === 'pounce' ? 1 : 0,
          },
          dt,
          clipMode === 'pounce' ? 14 : 6.0,
        );
        actor.mixer.timeScale = clipMode === 'pounce' ? 1.25 : 1.05;
      } else if (actor.parts) {
        this.poseHint.walkWeight = clipMode === 'walk' ? 1 : 0;
        animateAnimalParts(actor.parts, t, 1.1, this.poseHint);
      }
    }

    // ------------------------------------------------------------------
    // 4. RUBAH FENNEC (Omnivorous Fennec Fox) — Hunts Kangaroo Rat, Scorpion, & Desert Flora!
    // ------------------------------------------------------------------
    for (let i = 0; i < this.fennecs.length; i++) {
      const fn = this.fennecs[i];
      const actor = fn.actor;

      if (fn.state === 'respawning') {
        fn.stateTimer -= dt;
        actor.group.visible = false;
        if (fn.stateTimer <= 0) {
          const spot = randomDesertDrySpot(4.5, 12.0);
          actor.posX = spot.x;
          actor.posZ = spot.z;
          actor.currentScale = 0.02;
          fn.claimedByEagleIdx = -1;
          fn.state = 'trotting';
          fn.stateTimer = 4.0;
          fn.huntCooldown = 3.2;
        }
        continue;
      }

      if (fn.state === 'caught_by_eagle') {
        if (actor.parts) {
          const h = this.poseHint;
          h.walkWeight = 0;
          h.runWeight = 0;
          h.stalkWeight = 0;
          h.pounceWeight = 0;
          h.feedWeight = 0;
          h.grazeWeight = 0;
          h.collapsedWeight = 1;
          animateAnimalParts(actor.parts, t, 1.4, h);
        }
        continue;
      }

      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      fn.huntCooldown = Math.max(0, fn.huntCooldown - dt);
      fn.stateTimer -= dt;

      let moveSpeed = 1.85 * speedBoost;
      let desiredHeading = actor.headingY;
      let jumpArcY = 0;
      const hint = this.poseHint;
      hint.walkWeight = 0;
      hint.runWeight = 0;
      hint.stalkWeight = 0;
      hint.pounceWeight = 0;
      hint.feedWeight = 0;
      hint.grazeWeight = 0;
      hint.collapsedWeight = 0;
      hint.headYaw = Math.sin(t * 2.4 + fn.idx) * 0.24;

      const getTargetPos = (): { x: number; z: number; valid: boolean } => {
        if (fn.targetKind === 'rat') {
          const r = this.rats[fn.targetIdx];
          if (r && r.actor.active && r.state !== 'caught' && r.state !== 'respawning') {
            return { x: r.actor.posX, z: r.actor.posZ, valid: true };
          }
        } else if (fn.targetKind === 'scorpion') {
          const s = this.scorpions[fn.targetIdx];
          if (s && s.actor.active && s.state !== 'caught_by_fennec' && s.state !== 'respawning') {
            return { x: s.actor.posX, z: s.actor.posZ, valid: true };
          }
        } else if (fn.targetKind === 'flora') {
          const c = this.cacti[fn.targetIdx];
          if (c && !noProducers) return { x: c.x, z: c.z, valid: true };
        }
        return { x: fn.goalX, z: fn.goalZ, valid: false };
      };

      const releaseFennecClaim = () => {
        if (fn.targetKind === 'rat') {
          const r = this.rats[fn.targetIdx];
          if (r && r.claimedBy === `fennec_${i}`) r.claimedBy = '';
        } else if (fn.targetKind === 'scorpion') {
          const s = this.scorpions[fn.targetIdx];
          if (s && s.claimedByFennecIdx === i) s.claimedByFennecIdx = -1;
        }
        fn.targetKind = 'none';
        fn.targetIdx = -1;
      };

      if (fn.state === 'trotting') {
        hint.walkWeight = 1;
        const dx = fn.goalX - actor.posX;
        const dz = fn.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 1.2 || fn.stateTimer <= 0) {
          const next = randomDesertDrySpot(3.5, 12.0);
          fn.goalX = next.x;
          fn.goalZ = next.z;
          fn.stateTimer = 4.5 + Math.random() * 2.5;
        }

        if (fn.huntCooldown <= 0) {
          // Omnivore rotation: 0 = hunt kangaroo rat, 1 = hunt scorpion, 2 = forage desert plants/berries
          const mode = fn.dietCycle % 3;
          fn.dietCycle++;
          let found = false;

          if (mode === 0 || mode === 1) {
            const tryScorpionFirst = mode === 1;
            const pickScorpion = () => {
              let best = -1;
              let bestD = 12.5;
              for (let s = 0; s < this.scorpions.length; s++) {
                const sc = this.scorpions[s];
                if (!sc.actor.active || sc.state === 'caught_by_fennec' || sc.state === 'respawning') continue;
                if (sc.claimedByFennecIdx !== -1 && sc.claimedByFennecIdx !== i) continue;
                const d = Math.hypot(sc.actor.posX - actor.posX, sc.actor.posZ - actor.posZ);
                if (d < bestD) {
                  bestD = d;
                  best = s;
                }
              }
              if (best !== -1) {
                fn.targetKind = 'scorpion';
                fn.targetIdx = best;
                this.scorpions[best].claimedByFennecIdx = i;
                fn.state = 'stalking';
                fn.stateTimer = 4.5;
                found = true;
              }
            };
            const pickRat = () => {
              let best = -1;
              let bestD = 13.5;
              for (let r = 0; r < this.rats.length; r++) {
                const rt = this.rats[r];
                if (!rt.actor.active || rt.state === 'caught' || rt.state === 'respawning') continue;
                if (rt.claimedBy && rt.claimedBy !== `fennec_${i}`) continue;
                const d = Math.hypot(rt.actor.posX - actor.posX, rt.actor.posZ - actor.posZ);
                if (d < bestD) {
                  bestD = d;
                  best = r;
                }
              }
              if (best !== -1) {
                fn.targetKind = 'rat';
                fn.targetIdx = best;
                this.rats[best].claimedBy = `fennec_${i}`;
                fn.state = 'stalking';
                fn.stateTimer = 4.5;
                found = true;
              }
            };

            if (tryScorpionFirst) {
              pickScorpion();
              if (!found) pickRat();
            } else {
              pickRat();
              if (!found) pickScorpion();
            }
          } else if (!noProducers && this.cacti.length > 0) {
            fn.targetKind = 'flora';
            fn.targetIdx = Math.floor(Math.random() * this.cacti.length);
            fn.state = 'foraging_flora';
            fn.stateTimer = 6.5;
            found = true;
          }

          if (!found) fn.huntCooldown = 2.0;
        }
      } else if (fn.state === 'foraging_flora') {
        const tgt = getTargetPos();
        if (!tgt.valid || fn.stateTimer <= 0) {
          releaseFennecClaim();
          fn.state = 'trotting';
          fn.huntCooldown = 3.0;
        } else {
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist < 1.35) {
            hint.grazeWeight = 1;
            moveSpeed = 0;
          } else {
            hint.walkWeight = 1;
            moveSpeed = 1.8 * speedBoost;
          }
        }
      } else if (fn.state === 'stalking') {
        const tgt = getTargetPos();
        if (!tgt.valid || fn.stateTimer <= 0) {
          releaseFennecClaim();
          fn.state = 'trotting';
          fn.huntCooldown = 2.4;
        } else {
          hint.stalkWeight = 1;
          moveSpeed = 1.25 * speedBoost;
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist < 4.2) {
            fn.state = 'chasing';
            fn.stateTimer = 5.2;
            if (fn.targetKind === 'rat' && this.rats[fn.targetIdx]) {
              this.rats[fn.targetIdx].state = 'fleeing';
              this.rats[fn.targetIdx].stateTimer = 3.5;
            }
          }
        }
      } else if (fn.state === 'chasing') {
        const tgt = getTargetPos();
        if (!tgt.valid || fn.stateTimer <= 0) {
          releaseFennecClaim();
          fn.state = 'trotting';
          fn.huntCooldown = 3.2;
        } else {
          hint.runWeight = 1;
          moveSpeed = 3.85 * Math.max(1.0, speedBoost);
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          // When hunting a scorpion, dart slightly sideways around its stinger before pouncing!
          const flankAngle = fn.targetKind === 'scorpion' && dist > 1.7 ? 0.35 : 0;
          desiredHeading = Math.atan2(-dz, dx) + flankAngle;
          if (dist < 1.85) {
            fn.state = 'pouncing';
            fn.pounceStartX = actor.posX;
            fn.pounceStartZ = actor.posZ;
            fn.pounceEndX = tgt.x - (dx / Math.max(0.01, dist)) * 0.42;
            fn.pounceEndZ = tgt.z - (dz / Math.max(0.01, dist)) * 0.42;
            fn.pounceTime = 0;
            fn.pounceDur = 0.44;
          }
        }
      } else if (fn.state === 'pouncing') {
        fn.pounceTime += dt;
        const u = THREE.MathUtils.clamp(fn.pounceTime / fn.pounceDur, 0, 1);
        hint.pounceWeight = Math.sin(u * Math.PI);
        moveSpeed = 0;
        actor.posX = THREE.MathUtils.lerp(fn.pounceStartX, fn.pounceEndX, u);
        actor.posZ = THREE.MathUtils.lerp(fn.pounceStartZ, fn.pounceEndZ, u);
        jumpArcY = Math.sin(u * Math.PI) * 0.85;
        if (u >= 1) {
          if (fn.targetKind === 'rat' && this.rats[fn.targetIdx]?.actor.active) {
            const rt = this.rats[fn.targetIdx];
            rt.state = 'caught';
            rt.stateTimer = 3.1;
            const gY = groundHeightAt('gurun', rt.actor.posX, rt.actor.posZ);
            this.particles.emit(rt.actor.posX, gY + 0.18, rt.actor.posZ, 8, 0xe7c996, { speed: 1.6 });
          } else if (fn.targetKind === 'scorpion' && this.scorpions[fn.targetIdx]?.actor.active) {
            const sc = this.scorpions[fn.targetIdx];
            sc.state = 'caught_by_fennec';
            sc.stateTimer = 3.1;
            const gY = groundHeightAt('gurun', sc.actor.posX, sc.actor.posZ);
            this.particles.emit(sc.actor.posX, gY + 0.18, sc.actor.posZ, 8, 0xfbbf24, { speed: 1.6 });
          }
          fn.state = 'feeding';
          fn.stateTimer = 3.0;
        }
      } else if (fn.state === 'feeding') {
        hint.feedWeight = 1;
        moveSpeed = 0;
        if (fn.stateTimer <= 0) {
          releaseFennecClaim();
          fn.state = 'trotting';
          fn.huntCooldown = 4.6 + fn.idx * 1.8;
          fn.stateTimer = 4.0;
        }
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, (fn.state === 'chasing' ? 7.2 : 4.8) * dt);
      if (moveSpeed > 0.001) {
        actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
        actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
      }
      const dry = clampDesertDryLand(actor.posX, actor.posZ);
      actor.posX = dry.x;
      actor.posZ = dry.z;
      this.alignDesertGround(actor, jumpArcY, dt, true);

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, fn.state === 'chasing' ? 1.45 : 1.0, hint);
      }
    }

    // ------------------------------------------------------------------
    // 5. TIKUS KANGURU (Kangaroo Rat) — Ricochet Bipedal Hopping & Evasive Fleeing
    // ------------------------------------------------------------------
    for (let i = 0; i < this.rats.length; i++) {
      const rt = this.rats[i];
      const actor = rt.actor;

      if (rt.state === 'respawning') {
        rt.stateTimer -= dt;
        actor.group.visible = false;
        if (rt.stateTimer <= 0) {
          const spot = randomDesertDrySpot(4.0, 12.0);
          const next = randomDesertDrySpot(3.5, 11.8);
          actor.posX = spot.x;
          actor.posZ = spot.z;
          actor.currentScale = 0.02;
          rt.goalX = next.x;
          rt.goalZ = next.z;
          rt.claimedBy = '';
          rt.state = 'hopping';
          rt.stateTimer = 3.5;
        }
        continue;
      }

      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      rt.stateTimer -= dt;
      const hint = this.poseHint;
      hint.walkWeight = 0;
      hint.runWeight = 0;
      hint.grazeWeight = 0;
      hint.collapsedWeight = 0;
      hint.headYaw = Math.sin(t * 3.0 + rt.idx) * 0.22;

      let moveSpeed = 1.65 * speedBoost;
      let desiredHeading = actor.headingY;

      if (rt.state === 'caught') {
        hint.collapsedWeight = 1;
        moveSpeed = 0;
        if (rt.stateTimer <= 0) {
          rt.state = 'respawning';
          rt.stateTimer = 2.4;
          actor.group.visible = false;
          continue;
        }
      } else if (rt.state === 'fleeing') {
        hint.runWeight = 1;
        moveSpeed = 2.95 * Math.max(1.0, speedBoost);
        // Zig-zag bipedal escape away from closest predator
        let px = 0;
        let pz = 0;
        let bestD = 999;
        for (let k = 0; k < this.fennecs.length; k++) {
          const a = this.fennecs[k].actor;
          const d = Math.hypot(a.posX - actor.posX, a.posZ - actor.posZ);
          if (d < bestD) {
            bestD = d;
            px = a.posX;
            pz = a.posZ;
          }
        }
        for (let k = 0; k < this.rattlers.length; k++) {
          const a = this.rattlers[k].actor;
          const d = Math.hypot(a.posX - actor.posX, a.posZ - actor.posZ);
          if (d < bestD) {
            bestD = d;
            px = a.posX;
            pz = a.posZ;
          }
        }
        desiredHeading = Math.atan2(-(actor.posZ - pz), actor.posX - px) + Math.sin(t * 6.5 + rt.idx) * 0.45;
        if (rt.stateTimer <= 0) {
          rt.state = 'hopping';
          rt.stateTimer = 3.0;
        }
      } else if (rt.state === 'foraging') {
        hint.grazeWeight = 1;
        moveSpeed = 0;
        if (rt.stateTimer <= 0) {
          const next = randomDesertDrySpot(3.5, 11.8);
          rt.goalX = next.x;
          rt.goalZ = next.z;
          rt.state = 'hopping';
          rt.stateTimer = 3.8 + Math.random() * 2.2;
        }
      } else {
        hint.walkWeight = 1;
        const dx = rt.goalX - actor.posX;
        const dz = rt.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 0.9 || rt.stateTimer <= 0) {
          rt.state = 'foraging';
          rt.stateTimer = 2.0 + Math.random() * 1.8;
        }
      }

      if (rt.state !== 'caught') {
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, 6.8 * dt);
        if (moveSpeed > 0.001) {
          actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
          actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
        }
        const dry = clampDesertDryLand(actor.posX, actor.posZ);
        actor.posX = dry.x;
        actor.posZ = dry.z;
      }
      this.alignDesertGround(actor, 0, dt, rt.state !== 'caught');

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, rt.state === 'fleeing' ? 1.35 : 1.0, hint);
      }
    }

    // ------------------------------------------------------------------
    // 6. ELANG GURUN (Desert Eagle) — Diving Swoop to Snatch Ular Derik OR Rubah Fennec!
    // ------------------------------------------------------------------
    for (let i = 0; i < this.eagles.length; i++) {
      const eg = this.eagles[i];
      const actor = eg.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      eg.huntCooldown = Math.max(0, eg.huntCooldown - dt);
      eg.stateTimer -= dt;

      let divePitch = 0;
      let talons = 0;
      let mode: 'soar' | 'dive' | 'strike' | 'carry' = 'soar';
      let wingBeat = 0.22;

      if (eg.state === 'soaring' || eg.state === 'cooldown') {
        eg.soarAngle += dt * (0.38 + eg.idx * 0.05) * speedBoost;
        const r = eg.soarRadius + Math.sin(t * 0.45 + eg.idx * 1.8) * 1.8;
        const nx = Math.cos(eg.soarAngle) * r;
        const nz = Math.sin(eg.soarAngle) * r;
        const ny = eg.soarAlt + Math.sin(t * 0.7 + eg.idx) * 0.9;
        const desiredHeading = Math.atan2(-(nz - actor.posZ), nx - actor.posX);
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, 3.8 * dt);
        actor.posX = nx;
        actor.posZ = nz;
        actor.altitude = THREE.MathUtils.damp(actor.altitude, ny, 2.5, dt);
        actor.currentBank = THREE.MathUtils.damp(actor.currentBank, THREE.MathUtils.clamp(-diff * 0.65, -0.36, 0.36), 3.4, dt);

        if (eg.state === 'cooldown' && eg.stateTimer <= 0) {
          eg.state = 'soaring';
        }

        if (eg.state === 'soaring' && eg.huntCooldown <= 0) {
          // Alternate cleanly between hunting Rattlesnake and Fennec Fox!
          const trySnake = () => {
            for (let s = 0; s < this.rattlers.length; s++) {
              const sn = this.rattlers[s];
              if (!sn.actor.active || sn.state === 'caught_by_eagle' || sn.state === 'respawning' || sn.claimedByEagleIdx !== -1) continue;
              sn.claimedByEagleIdx = i;
              eg.preyKind = 'snake';
              eg.preyIdx = s;
              return true;
            }
            return false;
          };
          const tryFennec = () => {
            for (let f = 0; f < this.fennecs.length; f++) {
              const fn = this.fennecs[f];
              if (!fn.actor.active || fn.state === 'caught_by_eagle' || fn.state === 'respawning' || fn.claimedByEagleIdx !== -1) continue;
              fn.claimedByEagleIdx = i;
              eg.preyKind = 'fennec';
              eg.preyIdx = f;
              return true;
            }
            return false;
          };

          const locked =
            eg.nextPreyPref === 'snake'
              ? trySnake() || tryFennec()
              : tryFennec() || trySnake();

          if (locked) {
            eg.nextPreyPref = eg.preyKind === 'snake' ? 'fennec' : 'snake';
            const preyActor = eg.preyKind === 'snake' ? this.rattlers[eg.preyIdx].actor : this.fennecs[eg.preyIdx].actor;
            const gY = groundHeightAt('gurun', preyActor.posX, preyActor.posZ);
            eg.diveStart.set(actor.posX, actor.altitude, actor.posZ);
            eg.diveEnd.set(preyActor.posX, gY + 0.52, preyActor.posZ);
            eg.diveMid.set(
              (eg.diveStart.x + eg.diveEnd.x) * 0.5 + Math.cos(actor.headingY) * 2.5,
              Math.min(eg.diveStart.y, eg.diveEnd.y) + 2.2,
              (eg.diveStart.z + eg.diveEnd.z) * 0.5 - Math.sin(actor.headingY) * 2.5,
            );
            eg.diveProgress = 0;
            eg.state = 'diving';
          } else {
            eg.huntCooldown = 2.5;
          }
        }
      } else if (eg.state === 'diving') {
        const preyActor =
          eg.preyKind === 'snake'
            ? this.rattlers[eg.preyIdx]?.actor
            : eg.preyKind === 'fennec'
              ? this.fennecs[eg.preyIdx]?.actor
              : null;

        if (!preyActor || !preyActor.active) {
          eg.state = 'cooldown';
          eg.stateTimer = 2.5;
          eg.preyKind = 'none';
        } else {
          // Track moving ground prey smoothly into dive endpoint
          const gY = groundHeightAt('gurun', preyActor.posX, preyActor.posZ);
          eg.diveEnd.set(preyActor.posX, gY + 0.48, preyActor.posZ);

          eg.diveProgress = Math.min(1, eg.diveProgress + dt * 0.62 * Math.max(1.0, speedBoost));
          const u = eg.diveProgress;
          const inv = 1 - u;
          // Quadratic Bezier dive curve
          this._bezTmp.set(
            inv * inv * eg.diveStart.x + 2 * inv * u * eg.diveMid.x + u * u * eg.diveEnd.x,
            inv * inv * eg.diveStart.y + 2 * inv * u * eg.diveMid.y + u * u * eg.diveEnd.y,
            inv * inv * eg.diveStart.z + 2 * inv * u * eg.diveMid.z + u * u * eg.diveEnd.z,
          );
          const dx = this._bezTmp.x - actor.posX;
          const dy = this._bezTmp.y - actor.altitude;
          const dz = this._bezTmp.z - actor.posZ;
          actor.headingY = Math.atan2(-dz, dx);
          actor.posX = this._bezTmp.x;
          actor.altitude = this._bezTmp.y;
          actor.posZ = this._bezTmp.z;

          mode = u > 0.72 ? 'strike' : 'dive';
          divePitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz) + 0.01), -0.62, 0.25);
          talons = THREE.MathUtils.smoothstep(u, 0.55, 0.92);
          wingBeat = u > 0.78 ? 0.95 : 0.18;

          if (u >= 1) {
            // Snatch prey into eagle's talons with desert dust puff!
            this.particles.emit(preyActor.posX, gY + 0.28, preyActor.posZ, 12, 0xe7c996, {
              speed: 2.2,
              upMin: 0.7,
              upMax: 1.8,
              gravity: 2.2,
            });
            if (eg.preyKind === 'snake') {
              this.rattlers[eg.preyIdx].state = 'caught_by_eagle';
            } else if (eg.preyKind === 'fennec') {
              this.fennecs[eg.preyIdx].state = 'caught_by_eagle';
            }
            eg.state = 'carrying';
            eg.carryTimer = 3.8;
          }
        }
      } else if (eg.state === 'carrying') {
        eg.carryTimer -= dt;
        mode = 'carry';
        wingBeat = 0.92;
        talons = 1;
        divePitch = 0.18;

        // Powerful climb back toward high desert thermal carrying wriggling snake or fennec fox!
        eg.soarAngle += dt * 0.42;
        const climbR = eg.soarRadius + 1.5;
        const targetX = Math.cos(eg.soarAngle) * climbR;
        const targetZ = Math.sin(eg.soarAngle) * climbR;
        const dx = targetX - actor.posX;
        const dz = targetZ - actor.posZ;
        const desiredHeading = Math.atan2(-dz, dx);
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, 3.2 * dt);
        actor.posX += Math.cos(actor.headingY) * 4.2 * dt;
        actor.posZ -= Math.sin(actor.headingY) * 4.2 * dt;
        actor.altitude = THREE.MathUtils.damp(actor.altitude, eg.soarAlt + 1.4, 1.4, dt);
        actor.currentBank = THREE.MathUtils.damp(actor.currentBank, THREE.MathUtils.clamp(-diff * 0.5, -0.3, 0.3), 3.0, dt);

        // Hang prey directly beneath talons
        const preyActor =
          eg.preyKind === 'snake'
            ? this.rattlers[eg.preyIdx]?.actor
            : eg.preyKind === 'fennec'
              ? this.fennecs[eg.preyIdx]?.actor
              : null;
        if (preyActor) {
          preyActor.posX = actor.posX;
          preyActor.posZ = actor.posZ;
          preyActor.group.position.set(actor.posX, actor.altitude - 0.58, actor.posZ);
          preyActor.group.rotation.set(0.25, actor.headingY + Math.sin(t * 7) * 0.25, -0.18);
        }

        if (eg.carryTimer <= 0) {
          if (eg.preyKind === 'snake' && this.rattlers[eg.preyIdx]) {
            this.rattlers[eg.preyIdx].state = 'respawning';
            this.rattlers[eg.preyIdx].stateTimer = 2.4;
            this.rattlers[eg.preyIdx].actor.group.visible = false;
          } else if (eg.preyKind === 'fennec' && this.fennecs[eg.preyIdx]) {
            this.fennecs[eg.preyIdx].state = 'respawning';
            this.fennecs[eg.preyIdx].stateTimer = 2.6;
            this.fennecs[eg.preyIdx].actor.group.visible = false;
          }
          eg.preyKind = 'none';
          eg.preyIdx = -1;
          eg.state = 'cooldown';
          eg.stateTimer = 3.0;
          eg.huntCooldown = 5.5 + eg.idx * 2.5;
        }
      }

      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, divePitch, 5.5, dt);
      actor.group.position.set(actor.posX, actor.altitude, actor.posZ);
      actor.group.rotation.set(actor.currentBank, actor.headingY, actor.currentPitch);

      if (actor.parts) {
        this.eagleHint.swoopWeight = mode === 'dive' ? 0.92 : mode === 'strike' ? 0.45 : 0;
        this.eagleHint.flapBoost = wingBeat;
        this.eagleHint.talonExtend = talons;
        this.eagleHint.headPitch = mode === 'dive' || mode === 'strike' ? -0.45 : -0.15;
        this.poseHint.eagleHint = this.eagleHint;
        animateAnimalParts(actor.parts, t, mode === 'carry' || mode === 'strike' ? 1.25 : 1.0, this.poseHint);
      }
    }

    this.particles.update(dt);
  }
}
