import * as THREE from 'three';
import { AnimalModelType, DisturbanceMode } from '../types/ecosystem';
import { AnimatedActorParts, WildlifePoseHint, animateAnimalParts } from './models/animals';
import { EagleFlightHint } from './models/desertAnimals';
import { FennecBehaviorHint, FennecLocomotionState } from './models/fennecFox';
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
  [12.4, 9.6],
  [-13.5, 7.8],
  [14.2, -10.4],
  [-11.8, -12.6],
  [3.2, 16.4],
  [-16.2, -1.8],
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
      const ang = idx * 1.28 + 0.35;
      const rad = 5.2 + (idx % 6) * 2.95;
      actor.posX = Math.cos(ang) * rad;
      actor.posZ = Math.sin(ang) * rad;
      actor.altitude = isStingray ? 1.35 + (idx % 2) * 0.55 : 2.1 + (idx % 4) * 0.72;
      actor.headingY = ang + Math.PI * 0.5;

      this.fishes.push({
        actor,
        idx,
        isStingray,
        state: idx % 5 === 0 ? 'approaching_kelp' : 'schooling',
        stateTimer: 4.5 + (idx % 5) * 2.5,
        targetX: Math.cos(ang + 0.9) * rad,
        targetY: actor.altitude,
        targetZ: Math.sin(ang + 0.9) * rad,
        targetKelp: null,
        nibbleEmitTimer: 0,
        caughtBySharkIdx: -1,
        schoolPhase: idx * 1.37,
      });
    } else if (actor.modelType === 'hiu') {
      const ang = idx * Math.PI + 0.6;
      const rad = 11.5 + idx * 4.2;
      actor.posX = Math.cos(ang) * rad;
      actor.posZ = Math.sin(ang) * rad;
      actor.altitude = 4.4 + idx * 0.85;
      actor.headingY = ang + Math.PI * 0.5;

      this.sharks.push({
        actor,
        idx,
        state: 'cruising',
        stateTimer: 4.5 + idx * 3.0,
        huntCooldown: 8.5 + idx * 12.0,
        targetFishIdx: -1,
        cruiseAngle: ang,
        cruiseRadius: rad,
        cruiseY: actor.altitude,
      });
    } else if (actor.modelType === 'penyu') {
      const ang = idx * 1.95 + 0.4;
      const rad = 8.4 + (idx % 3) * 4.6;
      actor.posX = Math.cos(ang) * rad;
      actor.posZ = Math.sin(ang) * rad;
      actor.altitude = 2.8 + (idx % 3) * 0.75;
      actor.headingY = ang + Math.PI * 0.5;

      this.turtles.push({
        actor,
        idx,
        state: 'cruising',
        stateTimer: 12.0 + idx * 6.0,
        cruiseAngle: ang,
        cruiseRadius: rad,
        targetY: actor.altitude,
        targetKelp: null,
      });
    } else if (actor.modelType === 'kepiting') {
      const carcassIdx = idx % Math.max(1, this.carcasses.length);
      const car = this.carcasses[carcassIdx];
      const ang = idx * 1.7 + 0.4;
      actor.posX = (car ? car.x : 0) + Math.cos(ang) * (3.6 + (idx % 3) * 2.2);
      actor.posZ = (car ? car.z : 0) + Math.sin(ang) * (3.6 + (idx % 3) * 2.2);
      actor.headingY = ang;

      this.crabs.push({
        actor,
        idx,
        state: idx % 2 === 0 ? 'scuttling' : 'pausing',
        stateTimer: 4.0 + idx * 2.5,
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

        const otherSharkHunting = this.sharks.some(
          (o, oi) => oi !== i && (o.state === 'stalking' || o.state === 'lunging'),
        );
        if (sh.huntCooldown <= 0 && !otherSharkHunting) {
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
            sh.huntCooldown = 5.0;
          }
        }
      } else if (sh.state === 'stalking') {
        const prey = this.fishes[sh.targetFishIdx];
        if (!prey || !prey.actor.active || prey.state === 'caught' || prey.state === 'respawning' || sh.stateTimer <= 0) {
          sh.state = 'cruising';
          sh.targetFishIdx = -1;
          sh.huntCooldown = 9.0 + Math.random() * 5.0;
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
          sh.stateTimer = 4.5;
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
          sh.huntCooldown = 22.0 + Math.random() * 14.0 + sh.idx * 5.0;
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
      if (radial > 23.8) {
        actor.posX *= 23.8 / radial;
        actor.posZ *= 23.8 / radial;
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
          f.stateTimer = 5.0;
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
          f.stateTimer = 8.0;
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
            f.stateTimer = 4.2 + Math.random() * 2.6;
            f.nibbleEmitTimer = 0.25;
          } else if (f.stateTimer <= 0) {
            f.state = 'schooling';
            f.stateTimer = 8.0 + Math.random() * 5.0;
            f.targetKelp = null;
          }
        }
      } else if (f.state === 'eating_kelp') {
        clipMode = 'feed';
        speed = 0.16;
        const k = f.targetKelp;
        if (!k || noProducers || f.stateTimer <= 0) {
          f.state = 'schooling';
          f.stateTimer = 12.0 + Math.random() * 10.0 + (f.idx % 4) * 2.5;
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
          if (!noProducers && this.kelpProducers.length > 0 && Math.random() < 0.24) {
            f.targetKelp = this.kelpProducers[Math.floor(Math.random() * this.kelpProducers.length)];
            f.state = 'approaching_kelp';
            f.stateTimer = 7.5;
          } else {
            const ang = Math.random() * Math.PI * 2;
            const rad = 4.2 + Math.random() * 17.5;
            f.targetX = Math.cos(ang) * rad;
            f.targetZ = Math.sin(ang) * rad;
            f.targetY = f.isStingray
              ? 1.05 + Math.random() * 1.15
              : 1.65 + Math.random() * 2.8;
            f.stateTimer = 8.5 + Math.random() * 6.5;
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
      if (radial > 22.8) {
        actor.posX *= 22.8 / radial;
        actor.posZ *= 22.8 / radial;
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
          tu.stateTimer = 18.0 + Math.random() * 10.0 + tu.idx * 3.5;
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
          tu.stateTimer = 6.5 + Math.random() * 2.5;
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
          cr.state = 'pausing';
          cr.targetCarcassIdx = (cr.targetCarcassIdx + 1) % Math.max(1, this.carcasses.length);
          cr.stateTimer = 7.5 + Math.random() * 5.0;
        } else {
          // Face claws directly toward the seabed carcass while scooping organic matter!
          bodyYawTarget = Math.atan2(-(carcass.z - actor.posZ), carcass.x - actor.posX);
          carcass.integrity = Math.max(0.12, carcass.integrity - dt * 0.024);
          if (carcass.integrity <= 0.14) {
            carcass.respawnTimer = 9.0;
          }
          cr.emitTimer -= dt;
          if (cr.emitTimer <= 0) {
            cr.emitTimer = 0.72;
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
          cr.stateTimer = 9.0 + Math.random() * 4.0;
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
            cr.stateTimer = 6.5 + (cr.idx % 3) * 1.6;
            cr.emitTimer = 0.25;
          } else {
            cr.state = 'pausing';
            cr.stateTimer = 4.5 + Math.random() * 3.5;
            const ang = Math.random() * Math.PI * 2;
            cr.wanderX = Math.cos(ang) * (6.0 + Math.random() * 12.5);
            cr.wanderZ = Math.sin(ang) * (6.0 + Math.random() * 12.5);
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
//    - rubah gunung stalking, chasing, pouncing, feeding on kambing & leaving prey remains
//    - elang soaring over alpine valley, then diving & landing to eat rubah's leftover prey!
// ============================================================================

type GoatState = 'walking' | 'grazing' | 'fleeing' | 'caught' | 'respawning';
type MountainFoxState = 'patrolling' | 'stalking' | 'chasing' | 'pouncing' | 'feeding' | 'cooldown';
type MountainEagleState = 'soaring' | 'diving_to_carcass' | 'feeding_carcass' | 'taking_off' | 'cooldown';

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
  killX: number;
  killZ: number;
}

interface LeftoverCarcass {
  group: THREE.Group;
  active: boolean;
  x: number;
  y: number;
  z: number;
  integrity: number;
  claimedByEagleIdx: number;
  readyDelay: number;
  maxAge: number;
  baseScale: number;
}

interface MountainEagleAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: MountainEagleState;
  stateTimer: number;
  scavengeCooldown: number;
  angle: number;
  radius: number;
  baseAlt: number;
  targetCarcassIdx: number;
  diveStart: THREE.Vector3;
  diveMid: THREE.Vector3;
  diveEnd: THREE.Vector3;
  diveProgress: number;
  perchYaw: number;
  peckEmitTimer: number;
}

function buildTerrestrialCarcassMesh(hideHex: number, fleshHex: number): THREE.Group {
  const grp = new THREE.Group();
  const hideMat = new THREE.MeshStandardMaterial({ color: hideHex, roughness: 0.88, metalness: 0.02 });
  const fleshMat = new THREE.MeshStandardMaterial({ color: fleshHex, roughness: 0.56, metalness: 0.06 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xede7d9, roughness: 0.52, metalness: 0.04 });

  // Furred prey torso remains lying flush on terrain
  const hide = new THREE.Mesh(new THREE.SphereGeometry(0.32, 9, 7), hideMat);
  hide.scale.set(1.38, 0.36, 0.94);
  hide.position.set(-0.04, 0.1, 0);
  hide.castShadow = true;
  hide.receiveShadow = true;
  grp.add(hide);

  // Exposed meat patch for scavenging raptor
  const meat = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), fleshMat);
  meat.scale.set(1.15, 0.34, 0.78);
  meat.position.set(0.08, 0.13, 0.02);
  grp.add(meat);

  // Curved exposed ribs & femur bone accent
  const ribGeo = new THREE.TorusGeometry(0.13, 0.017, 4, 8, Math.PI * 1.15);
  for (let r = 0; r < 3; r++) {
    const rib = new THREE.Mesh(ribGeo, boneMat);
    rib.position.set(0.16 - r * 0.12, 0.14, 0.02);
    rib.rotation.set(Math.PI * 0.44, 0.12 * r, Math.PI * 0.48);
    grp.add(rib);
  }
  const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.24, 3, 5), boneMat);
  bone.position.set(-0.28, 0.06, 0.14);
  bone.rotation.set(0.18, 0.42, Math.PI * 0.48);
  grp.add(bone);

  return grp;
}

function clampToMountainBank(x: number, z: number, bankSide: 1 | -1): { x: number; z: number } {
  const cz = THREE.MathUtils.clamp(z, -21.0, 21.0);
  const rcx = mountainRiverCenterX(cz);
  const minEdge = mountainRiverHalfWidth(cz) + 1.4;
  const maxEdge = 21.5;
  let cx = x;
  if (bankSide > 0) {
    cx = THREE.MathUtils.clamp(cx, rcx + minEdge, maxEdge);
  } else {
    cx = THREE.MathUtils.clamp(cx, -maxEdge, rcx - minEdge);
  }
  return { x: cx, z: cz };
}

function randomMountainBankSpot(bankSide: 1 | -1, zBand?: number): { x: number; z: number } {
  const z =
    zBand !== undefined
      ? THREE.MathUtils.clamp(zBand + (Math.random() - 0.5) * 6.5, -19.5, 19.5)
      : -19.5 + Math.random() * 39.0;
  const rcx = mountainRiverCenterX(z);
  const minEdge = mountainRiverHalfWidth(z) + 1.7;
  const x =
    bankSide > 0
      ? rcx + minEdge + Math.random() * Math.max(3.0, 20.5 - (rcx + minEdge))
      : rcx - minEdge - Math.random() * Math.max(3.0, 20.5 + (rcx - minEdge));
  return clampToMountainBank(x, z, bankSide);
}

export class MountainFoodChainSystem {
  public readonly fxGroup = new THREE.Group();
  private particles: FoodChainParticlePool;
  private goats: GoatAgent[] = [];
  private foxes: MountainFoxAgent[] = [];
  private eagles: MountainEagleAgent[] = [];
  private leftovers: LeftoverCarcass[] = [];
  private poseHint: WildlifePoseHint = {};
  private eagleHint: EagleFlightHint = {
    swoopWeight: 0,
    flapBoost: 0,
    talonExtend: 0,
    headPitch: 0,
    perchedWeight: 0,
    feedWeight: 0,
  };
  private _bezTmp = new THREE.Vector3();

  constructor(lowPower = false) {
    this.particles = new FoodChainParticlePool(lowPower ? 28 : 54, 0xd6d3d1);
    this.fxGroup.add(this.particles.group);
    this.buildLeftoverPool();
  }

  private buildLeftoverPool(): void {
    for (let i = 0; i < 3; i++) {
      const grp = buildTerrestrialCarcassMesh(0xcbc4b8, 0x7f2f2b);
      grp.visible = false;
      this.fxGroup.add(grp);
      this.leftovers.push({
        group: grp,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        integrity: 1,
        claimedByEagleIdx: -1,
        readyDelay: 0,
        maxAge: 28,
        baseScale: 1.08,
      });
    }
    // Seed 1 fresh fox-hunt leftover on an open alpine riverbank so eagle scavenging unfolds naturally after soaring
    const seedSpot = clampToMountainBank(5.4, 2.2, 1);
    this.spawnFoxLeftover(seedSpot.x, seedSpot.z, 4.5);
  }

  private spawnFoxLeftover(x: number, z: number, readyDelay = 2.5): void {
    let slot = this.leftovers.find((c) => !c.active);
    if (!slot) {
      slot = this.leftovers.reduce((oldest, cur) => (cur.maxAge < oldest.maxAge ? cur : oldest), this.leftovers[0]);
      if (slot.claimedByEagleIdx !== -1) return;
    }
    const gy = groundHeightAt('pegunungan', x, z);
    slot.active = true;
    slot.x = x;
    slot.y = gy;
    slot.z = z;
    slot.integrity = 1.0;
    slot.claimedByEagleIdx = -1;
    slot.readyDelay = readyDelay;
    slot.maxAge = 50;
    slot.group.position.set(x, gy + 0.02, z);
    slot.group.rotation.y = Math.random() * Math.PI * 2;
    slot.group.scale.setScalar(slot.baseScale);
    slot.group.visible = true;
  }

  public registerActor(actor: FoodChainActorRef, idx: number): void {
    if (actor.modelType === 'kambing') {
      const bankSide: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      const zBand = -16.0 + ((Math.floor(idx / 2) * 11.5) % 32.0);
      const start = randomMountainBankSpot(bankSide, zBand);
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
      const zBand = -14.0 + ((Math.floor(idx / 2) * 14.0) % 28.0);
      const start = randomMountainBankSpot(bankSide, zBand);
      const next = randomMountainBankSpot(bankSide);
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.foxes.push({
        actor,
        idx,
        bankSide,
        state: 'patrolling',
        stateTimer: 4.5 + idx * 1.8,
        huntCooldown: 7.5 + idx * 12.0,
        targetGoatIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        pounceStartX: start.x,
        pounceStartZ: start.z,
        pounceEndX: start.x,
        pounceEndZ: start.z,
        pounceDur: 0.62,
        pounceTime: 0,
        killX: start.x,
        killZ: start.z,
      });
    } else if (actor.modelType === 'elang') {
      const ang = idx * Math.PI + 0.5;
      const rad = 14.5 + idx * 4.0;
      const baseAlt = 8.2 + idx * 1.4;
      actor.posX = Math.cos(ang) * rad;
      actor.posZ = Math.sin(ang) * rad;
      actor.altitude = baseAlt;
      this.eagles.push({
        actor,
        idx,
        state: 'soaring',
        stateTimer: 4.5,
        scavengeCooldown: 9.5 + idx * 14.0,
        angle: ang,
        radius: rad,
        baseAlt,
        targetCarcassIdx: -1,
        diveStart: new THREE.Vector3(),
        diveMid: new THREE.Vector3(),
        diveEnd: new THREE.Vector3(),
        diveProgress: 0,
        perchYaw: 0,
        peckEmitTimer: 0,
      });
    }
  }

  public update(t: number, dt: number, speedBoost: number): void {
    // Update fox-hunt leftover carcasses on the alpine banks
    for (let c = 0; c < this.leftovers.length; c++) {
      const car = this.leftovers[c];
      if (!car.active) {
        car.group.visible = false;
        continue;
      }
      car.readyDelay = Math.max(0, car.readyDelay - dt);
      car.maxAge -= dt;
      if (car.integrity <= 0.14 || (car.maxAge <= 0 && car.claimedByEagleIdx === -1)) {
        car.active = false;
        car.claimedByEagleIdx = -1;
        car.group.visible = false;
        continue;
      }
      car.group.visible = true;
      const sc = car.baseScale * THREE.MathUtils.clamp(0.32 + car.integrity * 0.68, 0.25, 1.15);
      car.group.scale.set(sc, sc * (0.55 + car.integrity * 0.45), sc);
    }

    // 1. Update Mountain Foxes (Rubah stalking, chasing, pouncing & feeding on Kambing, leaving scraps for Elang!)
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

        const otherFoxHunting = this.foxes.some(
          (o, oi) =>
            oi !== i &&
            (o.state === 'stalking' || o.state === 'chasing' || o.state === 'pouncing' || o.state === 'feeding'),
        );
        if (fox.state === 'patrolling' && fox.huntCooldown <= 0 && !otherFoxHunting) {
          let bestIdx = -1;
          let bestDist = 20.5;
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
            fox.huntCooldown = 5.0;
          }
        }
      } else if (fox.state === 'stalking') {
        const prey = this.goats[fox.targetGoatIdx];
        if (!prey || !prey.actor.active || prey.state === 'caught' || prey.state === 'respawning' || fox.stateTimer <= 0) {
          fox.state = 'patrolling';
          fox.targetGoatIdx = -1;
          fox.huntCooldown = 9.0 + Math.random() * 4.0;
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
          fox.huntCooldown = 12.0 + Math.random() * 5.0;
          fox.stateTimer = 5.0;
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
            prey.stateTimer = 5.6;
            fox.killX = prey.actor.posX;
            fox.killZ = prey.actor.posZ;
            const gy = groundHeightAt('pegunungan', prey.actor.posX, prey.actor.posZ);
            this.particles.emit(prey.actor.posX, gy + 0.35, prey.actor.posZ, 10, 0xd6d3d1, {
              speed: 1.7,
              upMin: 0.5,
              upMax: 1.4,
              gravity: 2.2,
            });
          }
          fox.state = 'feeding';
          fox.stateTimer = 5.5;
        }
      } else if (fox.state === 'feeding') {
        const prey = this.goats[fox.targetGoatIdx];
        hint.feedWeight = 1;
        moveSpeed = 0;
        if (prey) {
          desiredHeading = Math.atan2(-(prey.actor.posZ - actor.posZ), prey.actor.posX - actor.posX);
        }
        if (fox.stateTimer <= 0) {
          // Leave behind visible prey remains right where the fox finished eating so the eagle can scavenge!
          this.spawnFoxLeftover(fox.killX, fox.killZ, 2.8);
          const away = randomMountainBankSpot(fox.bankSide);
          fox.goalX = away.x;
          fox.goalZ = away.z;
          fox.state = 'cooldown';
          fox.stateTimer = 8.0 + Math.random() * 4.0;
          fox.huntCooldown = 24.0 + Math.random() * 14.0 + fox.idx * 5.0;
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
          goat.stateTimer = 7.5;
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
          goat.stateTimer = 6.5;
          actor.group.visible = false;
          continue;
        }
      } else if (goat.state === 'fleeing') {
        hint.runWeight = 1;
        moveSpeed = 2.95 * Math.max(1.0, speedBoost);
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
          goat.stateTimer = 6.5;
        }
      } else if (goat.state === 'grazing') {
        hint.grazeWeight = 1;
        moveSpeed = 0;
        if (goat.stateTimer <= 0) {
          goat.state = 'walking';
          const next = randomMountainBankSpot(goat.bankSide);
          goat.goalX = next.x;
          goat.goalZ = next.z;
          goat.stateTimer = 8.5 + Math.random() * 6.0;
        }
      } else {
        hint.walkWeight = 1;
        const dx = goat.goalX - actor.posX;
        const dz = goat.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 1.1 || goat.stateTimer <= 0) {
          goat.state = 'grazing';
          goat.stateTimer = 4.8 + Math.random() * 3.6;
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

    // 3. Update Mountain Eagles (soaring -> diving to rubah's leftover prey -> landing & pecking -> taking off!)
    for (let i = 0; i < this.eagles.length; i++) {
      const eg = this.eagles[i];
      const actor = eg.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      eg.scavengeCooldown = Math.max(0, eg.scavengeCooldown - dt);
      eg.stateTimer -= dt;

      let divePitch = 0;
      let swoopW = 0;
      let flapW = 0.2;
      let talonW = 0;
      let perchW = 0;
      let feedW = 0;
      let headPitch = -0.14;

      if (eg.state === 'soaring' || eg.state === 'cooldown') {
        eg.angle += dt * (0.34 + eg.idx * 0.05) * speedBoost;
        const r = eg.radius + Math.sin(t * 0.45 + eg.idx * 2.0) * 2.0;
        const nextX = Math.cos(eg.angle) * r;
        const nextZ = Math.sin(eg.angle) * r;
        const desiredHeading = Math.atan2(-(nextZ - actor.posZ), nextX - actor.posX);
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, 3.8 * dt);
        actor.posX = nextX;
        actor.posZ = nextZ;
        actor.altitude = THREE.MathUtils.damp(
          actor.altitude,
          eg.baseAlt + Math.sin(t * 0.75 + eg.idx * 1.8) * 1.0,
          2.4,
          dt,
        );
        actor.currentBank = THREE.MathUtils.damp(
          actor.currentBank,
          THREE.MathUtils.clamp(-diff * 0.65, -0.36, 0.36),
          3.4,
          dt,
        );
        flapW = Math.sin(t * 0.6 + eg.idx) > 0.45 ? 0.8 : 0.16;

        if (eg.state === 'cooldown' && eg.stateTimer <= 0) {
          eg.state = 'soaring';
        }

        if (eg.state === 'soaring' && eg.scavengeCooldown <= 0) {
          // Spot an unclaimed leftover carcass from a fox hunt
          let bestIdx = -1;
          for (let c = 0; c < this.leftovers.length; c++) {
            const car = this.leftovers[c];
            if (!car.active || car.readyDelay > 0 || car.claimedByEagleIdx !== -1) continue;
            bestIdx = c;
            break;
          }
          if (bestIdx !== -1) {
            const car = this.leftovers[bestIdx];
            car.claimedByEagleIdx = i;
            eg.targetCarcassIdx = bestIdx;
            const landAng = Math.atan2(actor.posZ - car.z, actor.posX - car.x);
            const standX = car.x + Math.cos(landAng) * 0.68;
            const standZ = car.z + Math.sin(landAng) * 0.68;
            const standY = groundHeightAt('pegunungan', standX, standZ) + 0.42 * actor.currentScale;
            eg.perchYaw = Math.atan2(-(car.z - standZ), car.x - standX);
            eg.diveStart.set(actor.posX, actor.altitude, actor.posZ);
            eg.diveEnd.set(standX, standY, standZ);
            eg.diveMid.set(
              (eg.diveStart.x + standX) * 0.5 + Math.cos(actor.headingY) * 2.2,
              Math.min(eg.diveStart.y, standY) + 2.4,
              (eg.diveStart.z + standZ) * 0.5 - Math.sin(actor.headingY) * 2.2,
            );
            eg.diveProgress = 0;
            eg.state = 'diving_to_carcass';
          }
        }
      } else if (eg.state === 'diving_to_carcass') {
        const car = this.leftovers[eg.targetCarcassIdx];
        if (!car || !car.active) {
          eg.targetCarcassIdx = -1;
          eg.state = 'taking_off';
          eg.stateTimer = 2.0;
        } else {
          eg.diveProgress = Math.min(1, eg.diveProgress + dt * 0.54 * Math.max(1.0, speedBoost));
          const u = eg.diveProgress;
          const inv = 1 - u;
          this._bezTmp.set(
            inv * inv * eg.diveStart.x + 2 * inv * u * eg.diveMid.x + u * u * eg.diveEnd.x,
            inv * inv * eg.diveStart.y + 2 * inv * u * eg.diveMid.y + u * u * eg.diveEnd.y,
            inv * inv * eg.diveStart.z + 2 * inv * u * eg.diveMid.z + u * u * eg.diveEnd.z,
          );
          const dx = this._bezTmp.x - actor.posX;
          const dy = this._bezTmp.y - actor.altitude;
          const dz = this._bezTmp.z - actor.posZ;
          actor.headingY = u > 0.85 ? eg.perchYaw : Math.atan2(-dz, dx);
          actor.posX = this._bezTmp.x;
          actor.altitude = this._bezTmp.y;
          actor.posZ = this._bezTmp.z;
          actor.currentBank = THREE.MathUtils.damp(actor.currentBank, 0, 5.0, dt);

          const flare = THREE.MathUtils.smoothstep(u, 0.7, 0.98);
          swoopW = (1 - flare) * 0.82;
          flapW = flare * 1.15;
          talonW = THREE.MathUtils.smoothstep(u, 0.62, 0.92);
          perchW = THREE.MathUtils.smoothstep(u, 0.86, 1.0);
          divePitch = THREE.MathUtils.lerp(
            THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz) + 0.01), -0.52, 0.2),
            0.12,
            flare,
          );
          headPitch = -0.38;

          if (u >= 1) {
            eg.state = 'feeding_carcass';
            eg.stateTimer = 6.2;
            eg.peckEmitTimer = 0.35;
            this.particles.emit(actor.posX, car.y + 0.2, actor.posZ, 7, 0xd6d3d1, {
              speed: 1.2,
              upMin: 0.3,
              upMax: 0.9,
              gravity: 2.0,
              scale: 0.72,
            });
          }
        }
      } else if (eg.state === 'feeding_carcass') {
        const car = this.leftovers[eg.targetCarcassIdx];
        perchW = 1;
        feedW = 1;
        flapW = 0;
        divePitch = 0;
        actor.currentBank = THREE.MathUtils.damp(actor.currentBank, 0, 8.0, dt);
        actor.headingY = eg.perchYaw;

        if (!car || !car.active || eg.stateTimer <= 0) {
          if (car && car.claimedByEagleIdx === i) {
            car.claimedByEagleIdx = -1;
            if (car.integrity <= 0.28) car.active = false;
          }
          eg.targetCarcassIdx = -1;
          eg.state = 'taking_off';
          eg.stateTimer = 2.4;
        } else {
          const standY = groundHeightAt('pegunungan', actor.posX, actor.posZ) + 0.42 * actor.currentScale;
          actor.altitude = standY;
          car.integrity = Math.max(0.12, car.integrity - dt * 0.14);
          eg.peckEmitTimer -= dt;
          if (eg.peckEmitTimer <= 0) {
            eg.peckEmitTimer = 0.72;
            this.particles.emit(car.x, car.y + 0.18, car.z, 4, 0xd6d3d1, {
              speed: 0.85,
              upMin: 0.25,
              upMax: 0.75,
              gravity: 2.4,
              scale: 0.56,
            });
          }
        }
      } else if (eg.state === 'taking_off') {
        flapW = 1.18;
        divePitch = 0.22;
        eg.angle += dt * 0.44;
        const targetX = Math.cos(eg.angle) * eg.radius;
        const targetZ = Math.sin(eg.angle) * eg.radius;
        const desiredHeading = Math.atan2(-(targetZ - actor.posZ), targetX - actor.posX);
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, 3.4 * dt);
        actor.posX += Math.cos(actor.headingY) * 4.2 * dt;
        actor.posZ -= Math.sin(actor.headingY) * 4.2 * dt;
        actor.altitude = THREE.MathUtils.damp(actor.altitude, eg.baseAlt, 1.5, dt);
        actor.currentBank = THREE.MathUtils.damp(
          actor.currentBank,
          THREE.MathUtils.clamp(-diff * 0.48, -0.3, 0.3),
          3.2,
          dt,
        );
        if (eg.stateTimer <= 0 || actor.altitude > eg.baseAlt - 0.8) {
          eg.state = 'cooldown';
          eg.stateTimer = 6.0;
          eg.scavengeCooldown = 24.0 + Math.random() * 14.0 + eg.idx * 6.0;
        }
      }

      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, divePitch, 6.0, dt);
      actor.group.position.set(actor.posX, actor.altitude, actor.posZ);
      actor.group.rotation.set(actor.currentBank, actor.headingY, actor.currentPitch);

      if (actor.parts) {
        this.eagleHint.swoopWeight = swoopW;
        this.eagleHint.flapBoost = flapW;
        this.eagleHint.talonExtend = talonW;
        this.eagleHint.headPitch = headPitch;
        this.eagleHint.perchedWeight = perchW;
        this.eagleHint.feedWeight = feedW;
        this.poseHint.eagleHint = this.eagleHint;
        animateAnimalParts(actor.parts, t, flapW > 0.7 ? 1.25 : 1.0, this.poseHint);
      }
    }

    this.particles.update(dt);
  }
}

// ============================================================================
// 3. EKOSISTEM GURUN — DesertFoodChainSystem
//    - unta walking dunes & eating cactus (CamelEatCactus + cactus wobble & pulp FX)
//    - tikus_kanguru & kelinci_gurun hopping/grazing & evasive zig-zag fleeing
//    - ular_derik coiling/rattling/striking & eating tikus_kanguru
//    - kalajengking scuttling, hunting tikus_kanguru, AND territorial scorpion duels!
//    - rubah_fennec (omnivore) hunting tikus_kanguru/kalajengking & leaving scraps
//    - koyote stalking, chasing, pouncing & eating kelinci_gurun / tikus_kanguru
//    - elang hunting kelinci_gurun & tikus_kanguru OR landing to scavenge fennec scraps
// ============================================================================

type CamelState = 'pacing' | 'approaching_cactus' | 'eating_cactus' | 'idle_scan';
type KangarooRatState = 'hopping' | 'foraging' | 'fleeing' | 'caught' | 'caught_by_eagle' | 'respawning';
type JackrabbitState = 'hopping' | 'grazing' | 'fleeing' | 'caught' | 'caught_by_eagle' | 'respawning';
type RattlerState = 'slithering' | 'coiling' | 'striking' | 'feeding' | 'respawning';
type ScorpionState =
  | 'scuttling'
  | 'stalking'
  | 'striking'
  | 'feeding'
  | 'dueling_approach'
  | 'dueling_clash'
  | 'dueling_break'
  | 'caught_by_fennec'
  | 'respawning';
type FennecState =
  | 'idle'
  | 'turning'
  | 'trotting'
  | 'running_play'
  | 'sitting'
  | 'lying'
  | 'sleeping'
  | 'interacting'
  | 'stalking'
  | 'chasing'
  | 'pouncing'
  | 'feeding'
  | 'foraging_flora'
  | 'respawning';
type CoyoteState = 'patrolling' | 'stalking' | 'chasing' | 'pouncing' | 'feeding' | 'cooldown';
type DesertEagleState =
  | 'soaring'
  | 'diving'
  | 'carrying'
  | 'diving_to_carcass'
  | 'feeding_carcass'
  | 'taking_off'
  | 'cooldown';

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

interface JackrabbitAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: JackrabbitState;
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
  duelPartnerIdx: number;
  duelCenterX: number;
  duelCenterZ: number;
  duelAngle: number;
  duelOrbitDir: number;
  duelAttackTimer: number;
  duelLungeTime: number;
  duelRecoilTime: number;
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
  currentSpeed: number;
  walkSpeedTier: number; // slow stroll (~1.05), medium walk (~1.65), brisk trot (~2.25)
  turnPhaseTime: number;
  turnTargetHeading: number;
  turnNextState: 'trotting' | 'running_play' | 'interacting';
  restCooldown: number;
  attentionX: number;
  attentionY: number;
  attentionZ: number;
  attentionTimer: number;
  interactPulse: number;
  interactShiftDone: boolean;
  pounceStartX: number;
  pounceStartZ: number;
  pounceEndX: number;
  pounceEndZ: number;
  pounceTime: number;
  pounceDur: number;
  killX: number;
  killZ: number;
}

interface CoyoteAgent {
  actor: FoodChainActorRef;
  idx: number;
  state: CoyoteState;
  stateTimer: number;
  huntCooldown: number;
  nextPreyPref: 'jackrabbit' | 'rat';
  targetKind: 'jackrabbit' | 'rat' | 'none';
  targetIdx: number;
  goalX: number;
  goalZ: number;
  pounceStartX: number;
  pounceStartZ: number;
  pounceEndX: number;
  pounceEndZ: number;
  pounceTime: number;
  pounceDur: number;
  killX: number;
  killZ: number;
  feedFxTimer: number;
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
  preyKind: 'jackrabbit' | 'rat' | 'carcass' | 'none';
  preyIdx: number;
  nextCycleIdx: number; // cycles: 0 = fennec leftover, 1 = jackrabbit, 2 = kangaroo rat
  targetCarcassIdx: number;
  perchYaw: number;
  peckEmitTimer: number;
  diveStart: THREE.Vector3;
  diveMid: THREE.Vector3;
  diveEnd: THREE.Vector3;
  diveProgress: number;
  carryTimer: number;
}

function clampDesertDryLand(x: number, z: number): { x: number; z: number } {
  let cx = THREE.MathUtils.clamp(x, -23.0, 23.0);
  let cz = THREE.MathUtils.clamp(z, -23.0, 23.0);
  // Keep strictly outside desert oasis pond at (3.2, 2.0), radius 5.4m
  const dx = cx - 3.2;
  const dz = cz - 2.0;
  const distSq = dx * dx + dz * dz;
  const minR = 5.4;
  if (distSq < minR * minR) {
    const dist = Math.sqrt(distSq);
    const nx = dist > 0.001 ? dx / dist : -1;
    const nz = dist > 0.001 ? dz / dist : 0;
    cx = 3.2 + nx * minR;
    cz = 2.0 + nz * minR;
  }
  return { x: cx, z: cz };
}

function randomDesertDrySpot(
  minRad = 5.0,
  maxRad = 21.5,
  sectorAngle?: number,
): { x: number; z: number } {
  // Automatically map roaming ranges onto the broad 22m desert dune expanse
  const effMin = Math.max(5.2, minRad * 1.45);
  const effMax = Math.min(22.2, Math.max(20.5, maxRad * 1.75));
  for (let tries = 0; tries < 14; tries++) {
    const ang =
      sectorAngle !== undefined && tries < 8
        ? sectorAngle + (Math.random() - 0.5) * 0.95
        : Math.random() * Math.PI * 2;
    const rad = effMin + Math.sqrt(Math.random()) * Math.max(2.0, effMax - effMin);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (Math.hypot(x - 3.2, z - 2.0) >= 5.8) return { x, z };
  }
  return { x: -13.5, z: -9.5 };
}

export class DesertFoodChainSystem {
  public readonly fxGroup = new THREE.Group();
  private particles: FoodChainParticlePool;
  private cacti: FoodChainProducerRef[];
  private camels: CamelAgent[] = [];
  private rats: KangarooRatAgent[] = [];
  private jackrabbits: JackrabbitAgent[] = [];
  private rattlers: RattlerAgent[] = [];
  private scorpions: ScorpionAgent[] = [];
  private fennecs: FennecAgent[] = [];
  private coyotes: CoyoteAgent[] = [];
  private eagles: DesertEagleAgent[] = [];
  private leftovers: LeftoverCarcass[] = [];
  private scorpionDuelCooldown = 14.0;
  private globalPredationCooldown = 4.5;
  private poseHint: WildlifePoseHint = {};
  private eagleHint: EagleFlightHint = {
    swoopWeight: 0,
    flapBoost: 0,
    talonExtend: 0,
    headPitch: 0,
    perchedWeight: 0,
    feedWeight: 0,
  };
  private fennecHint: FennecBehaviorHint = {};
  private _bezTmp = new THREE.Vector3();

  constructor(producers: FoodChainProducerRef[], lowPower = false) {
    this.cacti = producers.filter((p) => p.kind === 'cactus');
    this.particles = new FoodChainParticlePool(lowPower ? 42 : 84, 0xefd7a8);
    this.fxGroup.add(this.particles.group);

    // Pool of desert predator leftover carcasses (primarily from rubah_fennec hunts)
    for (let i = 0; i < 3; i++) {
      const grp = buildTerrestrialCarcassMesh(0xd2bc96, 0x7c2d2a);
      grp.visible = false;
      this.fxGroup.add(grp);
      this.leftovers.push({
        group: grp,
        x: 0,
        y: 0,
        z: 0,
        active: false,
        integrity: 1,
        maxAge: 50,
        readyDelay: 0,
        claimedByEagleIdx: -1,
        baseScale: 0.86,
      });
    }
    // Pre-seed one fennec-hunt leftover on dry sand so desert eagle scavenging unfolds naturally after soaring
    this.spawnFennecLeftover(-4.6, 5.2, 5.0);
  }

  private spawnFennecLeftover(x: number, z: number, readyDelay = 2.6): void {
    let slot = this.leftovers.find((c) => !c.active);
    if (!slot) {
      slot = this.leftovers.find((c) => c.claimedByEagleIdx === -1) ?? this.leftovers[0];
    }
    const dry = clampDesertDryLand(x, z);
    const gy = groundHeightAt('gurun', dry.x, dry.z);
    slot.x = dry.x;
    slot.y = gy;
    slot.z = dry.z;
    slot.active = true;
    slot.integrity = 1.0;
    slot.maxAge = 50;
    slot.readyDelay = readyDelay;
    slot.claimedByEagleIdx = -1;
    slot.group.position.set(dry.x, gy + 0.015, dry.z);
    slot.group.rotation.y = Math.random() * Math.PI * 2;
    slot.group.scale.setScalar(slot.baseScale);
    slot.group.visible = true;
  }

  public registerActor(actor: FoodChainActorRef, idx: number): void {
    // Distribute every species across distinct angular sectors of the broad desert landscape
    const speciesOffset = actor.modelType.charCodeAt(0) * 0.43 + actor.modelType.length * 0.27;
    const sectorAng = idx * 1.55 + speciesOffset;
    const start = randomDesertDrySpot(4.5, 12.2, sectorAng);
    const next = randomDesertDrySpot(4.5, 12.2);

    if (actor.modelType === 'unta') {
      const cactus = this.cacti.length > 0 ? this.cacti[(idx * 3) % this.cacti.length] : null;
      actor.posX = idx === 0 && cactus ? clampDesertDryLand(cactus.x + 2.8, cactus.z + 1.5).x : start.x;
      actor.posZ = idx === 0 && cactus ? clampDesertDryLand(cactus.x + 2.8, cactus.z + 1.5).z : start.z;
      actor.headingY = cactus ? Math.atan2(-(cactus.z - actor.posZ), cactus.x - actor.posX) : 0;
      this.camels.push({
        actor,
        idx,
        state: idx === 0 && cactus ? 'approaching_cactus' : 'pacing',
        stateTimer: 5.5 + idx * 4.0,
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
        stateTimer: 3.0 + (idx % 4) * 1.6,
        goalX: next.x,
        goalZ: next.z,
        claimedBy: '',
      });
    } else if (actor.modelType === 'kelinci_gurun') {
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.jackrabbits.push({
        actor,
        idx,
        state: idx % 2 === 0 ? 'hopping' : 'grazing',
        stateTimer: 3.5 + (idx % 3) * 1.8,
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
        stateTimer: 5.5 + idx * 1.8,
        huntCooldown: 12.0 + idx * 12.0,
        targetRatIdx: -1,
        goalX: next.x,
        goalZ: next.z,
      });
    } else if (actor.modelType === 'kalajengking') {
      // Spread scorpions across wide western/southern dunes (first pair within natural territorial duel range)
      const scSpot =
        idx < 2
          ? clampDesertDryLand(-10.8 + idx * 4.2, -7.4 + idx * 2.8)
          : start;
      actor.posX = scSpot.x;
      actor.posZ = scSpot.z;
      actor.headingY = Math.atan2(-(next.z - scSpot.z), next.x - scSpot.x);
      this.scorpions.push({
        actor,
        idx,
        state: 'scuttling',
        stateTimer: 5.0 + idx * 1.6,
        huntCooldown: 15.0 + idx * 10.0,
        targetRatIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        claimedByFennecIdx: -1,
        duelPartnerIdx: -1,
        duelCenterX: scSpot.x,
        duelCenterZ: scSpot.z,
        duelAngle: idx * Math.PI,
        duelOrbitDir: 1,
        duelAttackTimer: 0.8 + idx * 0.7,
        duelLungeTime: 0,
        duelRecoilTime: 0,
      });
    } else if (actor.modelType === 'rubah_fennec') {
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      // Stagger initial behaviors so multiple desert Fennecs feel alive & non-repetitive immediately
      const initState: FennecState = idx % 3 === 1 ? 'sitting' : idx % 3 === 2 ? 'idle' : 'trotting';
      const initWalkTier = idx % 2 === 0 ? 1.55 : 1.18;
      this.fennecs.push({
        actor,
        idx,
        state: initState,
        stateTimer: initState === 'sitting' ? 6.5 : initState === 'idle' ? 3.8 : 5.2 + idx * 1.4,
        huntCooldown: 12.0 + idx * 14.0,
        dietCycle: idx % 3,
        targetKind: 'none',
        targetIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        currentSpeed: initState === 'trotting' ? initWalkTier * 0.7 : 0,
        walkSpeedTier: initWalkTier,
        turnPhaseTime: 0,
        turnTargetHeading: actor.headingY,
        turnNextState: 'trotting',
        restCooldown: initState === 'sitting' ? 24.0 : 12.0 + idx * 5.0,
        attentionX: next.x,
        attentionY: 0.4,
        attentionZ: next.z,
        attentionTimer: 0,
        interactPulse: 0,
        interactShiftDone: false,
        pounceStartX: start.x,
        pounceStartZ: start.z,
        pounceEndX: start.x,
        pounceEndZ: start.z,
        pounceTime: 0,
        pounceDur: 0.48,
        killX: start.x,
        killZ: start.z,
      });
    } else if (actor.modelType === 'koyote') {
      actor.posX = start.x;
      actor.posZ = start.z;
      actor.headingY = Math.atan2(-(next.z - start.z), next.x - start.x);
      this.coyotes.push({
        actor,
        idx,
        state: 'patrolling',
        stateTimer: 4.8 + idx * 1.8,
        huntCooldown: 11.0 + idx * 14.0,
        nextPreyPref: idx % 2 === 0 ? 'jackrabbit' : 'rat',
        targetKind: 'none',
        targetIdx: -1,
        goalX: next.x,
        goalZ: next.z,
        pounceStartX: start.x,
        pounceStartZ: start.z,
        pounceEndX: start.x,
        pounceEndZ: start.z,
        pounceTime: 0,
        pounceDur: 0.46,
        killX: start.x,
        killZ: start.z,
        feedFxTimer: 0,
      });
    } else if (actor.modelType === 'elang') {
      const ang = idx * Math.PI + 0.8;
      this.eagles.push({
        actor,
        idx,
        state: 'soaring',
        stateTimer: 5.5,
        huntCooldown: 10.5 + idx * 14.0,
        soarAngle: ang,
        soarRadius: 15.0 + idx * 4.2,
        soarAlt: 8.2 + idx * 1.4,
        preyKind: 'none',
        preyIdx: -1,
        nextCycleIdx: idx % 3, // Eagle 0 starts scavenging fennec leftover, Eagle 1 hunts jackrabbit/rat!
        targetCarcassIdx: -1,
        perchYaw: 0,
        peckEmitTimer: 0,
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
    this.globalPredationCooldown = Math.max(0, this.globalPredationCooldown - dt);

    // ------------------------------------------------------------------
    // 0. SISA BURUAN RUBAH FENNEC (Leftover Carcasses for Desert Eagle Scavenging)
    // ------------------------------------------------------------------
    for (let i = 0; i < this.leftovers.length; i++) {
      const car = this.leftovers[i];
      if (!car.active) {
        car.group.visible = false;
        continue;
      }
      if (car.readyDelay > 0) car.readyDelay = Math.max(0, car.readyDelay - dt);
      car.maxAge -= dt;
      if (car.maxAge <= 0 || car.integrity <= 0.05) {
        car.active = false;
        car.claimedByEagleIdx = -1;
        car.group.visible = false;
        continue;
      }
      car.group.visible = true;
      const sc = car.baseScale * (0.48 + car.integrity * 0.52);
      car.group.scale.set(sc, sc * (0.65 + car.integrity * 0.35), sc);
    }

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
          cm.stateTimer = 14.0 + Math.random() * 8.0;
        } else {
          desiredHeading = Math.atan2(-(c.z - actor.posZ), c.x - actor.posX);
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
          cm.stateTimer = 9.0;
        } else {
          if (!cm.targetCactus) {
            cm.targetCactus = this.cacti[(cm.idx * 2 + Math.floor(t * 0.5)) % this.cacti.length];
          }
          const c = cm.targetCactus;
          const dx = c.x - actor.posX;
          const dz = c.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist < 1.72) {
            cm.state = 'eating_cactus';
            cm.stateTimer = 6.5 + Math.random() * 3.0;
            cm.crumbTimer = 0.35;
          } else {
            moveSpeed = 1.24 * speedBoost;
            if (cm.stateTimer <= 0) {
              cm.state = 'pacing';
              cm.targetCactus = null;
              cm.stateTimer = 9.0;
            }
          }
        }
      } else if (cm.state === 'idle_scan') {
        clipMode = 'idle';
        moveSpeed = 0;
        if (cm.stateTimer <= 0) {
          if (!noProducers && this.cacti.length > 0 && Math.random() < 0.36) {
            cm.targetCactus = this.cacti[Math.floor(Math.random() * this.cacti.length)];
            cm.state = 'approaching_cactus';
            cm.stateTimer = 11.0;
          } else {
            const spot = randomDesertDrySpot(4.5, 12.2);
            cm.goalX = spot.x;
            cm.goalZ = spot.z;
            cm.state = 'pacing';
            cm.stateTimer = 10.0 + Math.random() * 6.0;
          }
        }
      } else {
        moveSpeed = 1.22 * speedBoost;
        const dx = cm.goalX - actor.posX;
        const dz = cm.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 1.4 || cm.stateTimer <= 0) {
          if (!noProducers && this.cacti.length > 0 && Math.random() < 0.32) {
            cm.targetCactus = this.cacti[Math.floor(Math.random() * this.cacti.length)];
            cm.state = 'approaching_cactus';
            cm.stateTimer = 11.0;
          } else {
            cm.state = 'idle_scan';
            cm.stateTimer = 5.0 + Math.random() * 4.0;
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
          sn.state = 'slithering';
          sn.stateTimer = 6.5;
          sn.huntCooldown = 12.0 + Math.random() * 6.0;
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
          sn.stateTimer = 6.0 + Math.random() * 4.0;
        }

        if (sn.huntCooldown <= 0 && this.globalPredationCooldown <= 0) {
          let bestIdx = -1;
          let bestD = 10.5;
          for (let r = 0; r < this.rats.length; r++) {
            const rat = this.rats[r];
            if (
              !rat.actor.active ||
              rat.state === 'caught' ||
              rat.state === 'caught_by_eagle' ||
              rat.state === 'respawning'
            ) {
              continue;
            }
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
            this.globalPredationCooldown = 8.5 + Math.random() * 6.0;
          } else {
            sn.huntCooldown = 5.0;
          }
        }
      } else if (sn.state === 'coiling') {
        const rat = this.rats[sn.targetRatIdx];
        if (
          !rat ||
          !rat.actor.active ||
          rat.state === 'caught' ||
          rat.state === 'caught_by_eagle' ||
          rat.state === 'respawning' ||
          sn.stateTimer <= 0
        ) {
          if (rat && rat.claimedBy === `snake_${i}`) rat.claimedBy = '';
          sn.state = 'slithering';
          sn.targetRatIdx = -1;
          sn.huntCooldown = 9.0 + Math.random() * 4.0;
        } else {
          const dx = rat.actor.posX - actor.posX;
          const dz = rat.actor.posZ - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist > 1.85) {
            hint.runWeight = 0.8;
            moveSpeed = 2.25 * Math.max(1.0, speedBoost);
          } else {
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
          if (rat && rat.actor.active && rat.state !== 'caught_by_eagle') {
            rat.state = 'caught';
            rat.stateTimer = 5.2;
            const gY = groundHeightAt('gurun', rat.actor.posX, rat.actor.posZ);
            this.particles.emit(rat.actor.posX, gY + 0.18, rat.actor.posZ, 8, 0xe7c996, {
              speed: 1.5,
              upMin: 0.4,
              upMax: 1.2,
              gravity: 2.6,
            });
          }
          sn.state = 'feeding';
          sn.stateTimer = 5.0;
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
          sn.huntCooldown = 26.0 + Math.random() * 14.0 + sn.idx * 5.0;
          sn.stateTimer = 7.5;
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
    // 3. KALAJENGKING (Scorpion) — Territorial Scorpion Duels + Kangaroo Rat Hunting
    // ------------------------------------------------------------------
    this.scorpionDuelCooldown = Math.max(0, this.scorpionDuelCooldown - dt);
    if (this.scorpionDuelCooldown <= 0 && this.scorpions.length >= 2) {
      let fighterA = -1;
      let fighterB = -1;
      for (let i = 0; i < this.scorpions.length; i++) {
        const sc = this.scorpions[i];
        if (
          !sc.actor.active ||
          sc.state !== 'scuttling' ||
          sc.claimedByFennecIdx !== -1 ||
          sc.duelPartnerIdx !== -1
        ) {
          continue;
        }
        if (fighterA === -1) {
          fighterA = i;
        } else {
          fighterB = i;
          break;
        }
      }
      if (fighterA !== -1 && fighterB !== -1) {
        const a = this.scorpions[fighterA];
        const b = this.scorpions[fighterB];
        const midRawX = (a.actor.posX + b.actor.posX) * 0.5;
        const midRawZ = (a.actor.posZ + b.actor.posZ) * 0.5;
        const arena = clampDesertDryLand(midRawX, midRawZ);
        const baseAng = Math.atan2(a.actor.posZ - arena.z, a.actor.posX - arena.x);
        const orbitDir = Math.random() < 0.5 ? 1 : -1;

        a.state = 'dueling_approach';
        a.stateTimer = 7.0;
        a.duelPartnerIdx = fighterB;
        a.duelCenterX = arena.x;
        a.duelCenterZ = arena.z;
        a.duelAngle = baseAng;
        a.duelOrbitDir = orbitDir;
        a.duelAttackTimer = 0.55;
        a.duelLungeTime = 0;
        a.duelRecoilTime = 0;

        b.state = 'dueling_approach';
        b.stateTimer = 7.0;
        b.duelPartnerIdx = fighterA;
        b.duelCenterX = arena.x;
        b.duelCenterZ = arena.z;
        b.duelAngle = baseAng + Math.PI;
        b.duelOrbitDir = orbitDir;
        b.duelAttackTimer = 1.35;
        b.duelLungeTime = 0;
        b.duelRecoilTime = 0;

        this.scorpionDuelCooldown = 36.0 + Math.random() * 16.0;
      } else {
        this.scorpionDuelCooldown = 6.0;
      }
    }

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
          sc.duelPartnerIdx = -1;
          sc.state = 'scuttling';
          sc.stateTimer = 6.0;
          sc.huntCooldown = 12.0 + Math.random() * 6.0;
        }
        continue;
      }

      if (sc.state === 'caught_by_fennec') {
        sc.stateTimer -= dt;
        const gY = groundHeightAt('gurun', actor.posX, actor.posZ);
        actor.group.position.set(actor.posX, gY + 0.06, actor.posZ);
        actor.group.rotation.set(Math.PI * 0.78, actor.headingY, 0);
        if (actor.mixer && actor.actions) {
          setExclusiveWeights(actor.actions, { idle: 1 }, dt, 8.0);
        }
        if (sc.stateTimer <= 0) {
          sc.state = 'respawning';
          sc.stateTimer = 6.0;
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
      let manualStepApplied = false;

      if (sc.state === 'dueling_approach') {
        const partner = this.scorpions[sc.duelPartnerIdx];
        if (
          !partner ||
          !partner.actor.active ||
          partner.duelPartnerIdx !== i ||
          sc.stateTimer <= 0
        ) {
          sc.duelPartnerIdx = -1;
          sc.state = 'scuttling';
          sc.stateTimer = 3.5;
        } else {
          const standR = 0.68;
          const targetX = sc.duelCenterX + Math.cos(sc.duelAngle) * standR;
          const targetZ = sc.duelCenterZ + Math.sin(sc.duelAngle) * standR;
          const dx = targetX - actor.posX;
          const dz = targetZ - actor.posZ;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.35) {
            desiredHeading = Math.atan2(-dz, dx);
            moveSpeed = 1.95 * Math.max(1.0, speedBoost);
            clipMode = 'walk';
          } else {
            desiredHeading = Math.atan2(
              -(partner.actor.posZ - actor.posZ),
              partner.actor.posX - actor.posX,
            );
            moveSpeed = 0;
            clipMode = 'defend';
            const pairDist = Math.hypot(
              partner.actor.posX - actor.posX,
              partner.actor.posZ - actor.posZ,
            );
            if (pairDist < 1.85) {
              sc.state = 'dueling_clash';
              sc.stateTimer = 7.4;
              partner.state = 'dueling_clash';
              partner.stateTimer = 7.4;
            }
          }
        }
      } else if (sc.state === 'dueling_clash') {
        const partner = this.scorpions[sc.duelPartnerIdx];
        if (
          !partner ||
          !partner.actor.active ||
          partner.duelPartnerIdx !== i ||
          sc.stateTimer <= 0
        ) {
          const outAng = Math.atan2(actor.posZ - sc.duelCenterZ, actor.posX - sc.duelCenterX);
          const retreat = clampDesertDryLand(
            sc.duelCenterX + Math.cos(outAng) * 3.8,
            sc.duelCenterZ + Math.sin(outAng) * 3.8,
          );
          sc.goalX = retreat.x;
          sc.goalZ = retreat.z;
          sc.duelPartnerIdx = -1;
          sc.state = 'dueling_break';
          sc.stateTimer = 1.9;
        } else {
          // Circle face-to-face around the duel sand patch with alternating stinger/pincer strikes!
          sc.duelAngle += dt * 0.62 * sc.duelOrbitDir;
          sc.duelAttackTimer -= dt;
          if (sc.duelLungeTime > 0) sc.duelLungeTime = Math.max(0, sc.duelLungeTime - dt);
          if (sc.duelRecoilTime > 0) sc.duelRecoilTime = Math.max(0, sc.duelRecoilTime - dt);

          if (sc.duelAttackTimer <= 0 && sc.duelRecoilTime <= 0) {
            sc.duelAttackTimer = 1.35 + Math.random() * 0.55;
            sc.duelLungeTime = 0.62;
            partner.duelRecoilTime = 0.36;
            if (actor.actions?.pounce) actor.actions.pounce.time = 0;
            const clashX = (actor.posX + partner.actor.posX) * 0.5;
            const clashZ = (actor.posZ + partner.actor.posZ) * 0.5;
            const gY = groundHeightAt('gurun', clashX, clashZ);
            this.particles.emit(clashX, gY + 0.16, clashZ, 7, 0xfbbf24, {
              speed: 1.55,
              upMin: 0.35,
              upMax: 1.15,
              gravity: 2.8,
              scale: 0.62,
            });
          }

          const lungeOffset = sc.duelLungeTime > 0 ? Math.sin((sc.duelLungeTime / 0.62) * Math.PI) * 0.34 : 0;
          const recoilOffset = sc.duelRecoilTime > 0 ? Math.sin((sc.duelRecoilTime / 0.36) * Math.PI) * 0.24 : 0;
          const targetR = Math.max(0.36, 0.72 - lungeOffset + recoilOffset);
          const orbitX = sc.duelCenterX + Math.cos(sc.duelAngle) * targetR;
          const orbitZ = sc.duelCenterZ + Math.sin(sc.duelAngle) * targetR;

          actor.posX = THREE.MathUtils.damp(actor.posX, orbitX, 8.5, dt);
          actor.posZ = THREE.MathUtils.damp(actor.posZ, orbitZ, 8.5, dt);
          desiredHeading = Math.atan2(
            -(partner.actor.posZ - actor.posZ),
            partner.actor.posX - actor.posX,
          );
          clipMode = sc.duelLungeTime > 0 ? 'pounce' : 'defend';
          moveSpeed = 0;
          manualStepApplied = true;
        }
      } else if (sc.state === 'dueling_break') {
        const dx = sc.goalX - actor.posX;
        const dz = sc.goalZ - actor.posZ;
        desiredHeading = Math.atan2(-dz, dx);
        moveSpeed = 1.45 * speedBoost;
        clipMode = 'walk';
        if (sc.stateTimer <= 0 || Math.hypot(dx, dz) < 0.8) {
          sc.state = 'scuttling';
          sc.stateTimer = 6.0;
          sc.huntCooldown = 14.0 + sc.idx * 4.0;
        }
      } else if (sc.state === 'scuttling') {
        const dx = sc.goalX - actor.posX;
        const dz = sc.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 0.9 || sc.stateTimer <= 0) {
          const next = randomDesertDrySpot(3.5, 11.8);
          sc.goalX = next.x;
          sc.goalZ = next.z;
          sc.stateTimer = 6.0 + Math.random() * 3.5;
        }

        if (sc.huntCooldown <= 0 && sc.claimedByFennecIdx === -1 && this.globalPredationCooldown <= 0) {
          let bestIdx = -1;
          let bestD = 9.5;
          for (let r = 0; r < this.rats.length; r++) {
            const rat = this.rats[r];
            if (
              !rat.actor.active ||
              rat.state === 'caught' ||
              rat.state === 'caught_by_eagle' ||
              rat.state === 'respawning'
            ) {
              continue;
            }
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
            this.globalPredationCooldown = 8.5 + Math.random() * 6.0;
          } else {
            sc.huntCooldown = 5.0;
          }
        }
      } else if (sc.state === 'stalking') {
        const rat = this.rats[sc.targetRatIdx];
        if (
          !rat ||
          !rat.actor.active ||
          rat.state === 'caught' ||
          rat.state === 'caught_by_eagle' ||
          rat.state === 'respawning' ||
          sc.stateTimer <= 0
        ) {
          if (rat && rat.claimedBy === `scorp_${i}`) rat.claimedBy = '';
          sc.state = 'scuttling';
          sc.targetRatIdx = -1;
          sc.huntCooldown = 9.0 + Math.random() * 4.0;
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
          if (rat && rat.actor.active && rat.state !== 'caught_by_eagle') {
            rat.state = 'caught';
            rat.stateTimer = 5.0;
            const gY = groundHeightAt('gurun', rat.actor.posX, rat.actor.posZ);
            this.particles.emit(rat.actor.posX, gY + 0.16, rat.actor.posZ, 7, 0xfde68a, {
              speed: 1.4,
              upMin: 0.4,
              upMax: 1.1,
              gravity: 2.5,
            });
          }
          sc.state = 'feeding';
          sc.stateTimer = 4.8;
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
          sc.huntCooldown = 26.0 + Math.random() * 14.0 + sc.idx * 5.0;
          sc.stateTimer = 7.5;
        }
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, (sc.state === 'dueling_clash' ? 10.5 : 6.2) * dt);
      if (!manualStepApplied && moveSpeed > 0.001) {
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
        actor.mixer.timeScale = clipMode === 'pounce' ? 1.35 : 1.05;
      } else if (actor.parts) {
        this.poseHint.walkWeight = clipMode === 'walk' ? 1 : 0;
        animateAnimalParts(actor.parts, t, 1.1, this.poseHint);
      }
    }

    // ------------------------------------------------------------------
    // 4. RUBAH FENNEC (Articulated Omnivorous Fennec Fox)
    //    Full Natural State Machine: IDLE, TURN, WALK (multi-speed), RUN,
    //    SIT, LIE, SLEEP, INTERACTION + Desert Omnivore Hunting/Foraging!
    // ------------------------------------------------------------------
    for (let i = 0; i < this.fennecs.length; i++) {
      const fn = this.fennecs[i];
      const actor = fn.actor;

      if (fn.state === 'respawning') {
        fn.stateTimer -= dt;
        actor.group.visible = false;
        if (fn.stateTimer <= 0) {
          const spot = randomDesertDrySpot(4.5, 16.0);
          actor.posX = spot.x;
          actor.posZ = spot.z;
          actor.currentScale = 0.02;
          fn.currentSpeed = 0;
          fn.state = 'idle';
          fn.stateTimer = 3.2 + Math.random() * 2.0;
          fn.huntCooldown = 14.0 + Math.random() * 6.0;
        }
        continue;
      }

      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      fn.huntCooldown = Math.max(0, fn.huntCooldown - dt);
      fn.restCooldown = Math.max(0, fn.restCooldown - dt);
      fn.attentionTimer = Math.max(0, fn.attentionTimer - dt);
      fn.interactPulse = Math.max(0, fn.interactPulse - dt * 1.45);
      fn.stateTimer -= dt;

      const prevHeading = actor.headingY;
      const prevSpeed = fn.currentSpeed;

      let targetSpeed = 0;
      let desiredHeading = actor.headingY;
      let turnResponsiveness = 4.2;
      let turnAnticipationRad = 0;
      let jumpArcY = 0;
      let locoState: FennecLocomotionState = 'idle';
      let alertness = 0.15;

      const hint = this.poseHint;
      hint.walkWeight = 0;
      hint.runWeight = 0;
      hint.stalkWeight = 0;
      hint.idleWeight = 0;
      hint.pounceWeight = 0;
      hint.feedWeight = 0;
      hint.grazeWeight = 0;
      hint.collapsedWeight = 0;
      hint.headYaw = 0;

      const isScorpionDueling = (st: ScorpionState) =>
        st === 'dueling_approach' || st === 'dueling_clash' || st === 'dueling_break';

      const getTargetPos = (): { x: number; z: number; valid: boolean } => {
        if (fn.targetKind === 'rat') {
          const r = this.rats[fn.targetIdx];
          if (
            r &&
            r.actor.active &&
            r.state !== 'caught' &&
            r.state !== 'caught_by_eagle' &&
            r.state !== 'respawning'
          ) {
            return { x: r.actor.posX, z: r.actor.posZ, valid: true };
          }
        } else if (fn.targetKind === 'scorpion') {
          const s = this.scorpions[fn.targetIdx];
          if (
            s &&
            s.actor.active &&
            s.state !== 'caught_by_fennec' &&
            s.state !== 'respawning' &&
            !isScorpionDueling(s.state)
          ) {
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

      const startMoveToward = (
        gx: number,
        gz: number,
        nextMode: 'trotting' | 'running_play',
      ) => {
        fn.goalX = gx;
        fn.goalZ = gz;
        const h = Math.atan2(-(gz - actor.posZ), gx - actor.posX);
        const angErr = Math.abs(wrapAngleDiff(h, actor.headingY));
        // Natural turn anticipation: if new direction is > 36 deg off, look first then pivot smoothly!
        if (angErr > 0.62 && fn.currentSpeed < 1.2) {
          fn.state = 'turning';
          fn.turnTargetHeading = h;
          fn.turnPhaseTime = 0;
          fn.turnNextState = nextMode;
          fn.stateTimer = 1.35;
        } else {
          fn.state = nextMode;
          if (nextMode === 'running_play') {
            fn.stateTimer = 2.4 + Math.random() * 1.4;
          } else {
            // Varied walking speeds: slow curious stroll, natural desert walk, or brisk trot
            const tierRoll = Math.random();
            fn.walkSpeedTier =
              tierRoll < 0.34 ? 1.05 + Math.random() * 0.2 : tierRoll < 0.74 ? 1.55 + Math.random() * 0.25 : 2.15 + Math.random() * 0.28;
            fn.stateTimer = 4.6 + Math.random() * 3.8;
          }
        }
      };

      const tryStartOmnivoreHunt = (): boolean => {
        if (fn.huntCooldown > 0) return false;
        const mode = fn.dietCycle % 3;
        let found = false;

        if (mode === 0 || mode === 1) {
          if (this.globalPredationCooldown <= 0) {
            fn.dietCycle++;
            const tryScorpionFirst = mode === 1;
            const pickScorpion = () => {
              let best = -1;
              let bestD = 14.0;
              for (let s = 0; s < this.scorpions.length; s++) {
                const sc = this.scorpions[s];
                if (
                  !sc.actor.active ||
                  sc.state === 'caught_by_fennec' ||
                  sc.state === 'respawning' ||
                  isScorpionDueling(sc.state)
                ) {
                  continue;
                }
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
                fn.stateTimer = 5.0;
                found = true;
              }
            };
            const pickRat = () => {
              let best = -1;
              let bestD = 15.0;
              for (let r = 0; r < this.rats.length; r++) {
                const rt = this.rats[r];
                if (
                  !rt.actor.active ||
                  rt.state === 'caught' ||
                  rt.state === 'caught_by_eagle' ||
                  rt.state === 'respawning'
                ) {
                  continue;
                }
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
                fn.stateTimer = 5.0;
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
            if (found) {
              this.globalPredationCooldown = 8.5 + Math.random() * 6.0;
            } else {
              fn.huntCooldown = 5.5;
            }
          }
        } else if (!noProducers && this.cacti.length > 0) {
          fn.dietCycle++;
          fn.targetKind = 'flora';
          fn.targetIdx = Math.floor(Math.random() * this.cacti.length);
          fn.state = 'foraging_flora';
          fn.stateTimer = 7.5;
          found = true;
        } else {
          fn.dietCycle++;
          fn.huntCooldown = 5.5;
        }
        return found;
      };

      // ---- STATE MACHINE EVALUATION ----
      if (fn.state === 'idle') {
        locoState = 'idle';
        hint.idleWeight = 1;
        targetSpeed = 0;
        alertness = 0.28;

        if (fn.stateTimer <= 0) {
          if (!tryStartOmnivoreHunt()) {
            const roll = Math.random();
            if (fn.restCooldown <= 0 && roll < 0.34) {
              // Transition naturally from standing idle into sitting rest
              fn.state = 'sitting';
              fn.stateTimer = 5.8 + Math.random() * 4.5;
              fn.restCooldown = 26.0 + Math.random() * 14.0;
            } else if (roll < 0.5) {
              // Energetic desert sprint burst across dunes!
              const next = randomDesertDrySpot(5.0, 20.5);
              startMoveToward(next.x, next.z, 'running_play');
            } else {
              // Exploratory walk across wide desert area
              const next = randomDesertDrySpot(4.0, 19.5);
              startMoveToward(next.x, next.z, 'trotting');
            }
          }
        }
      } else if (fn.state === 'turning') {
        fn.turnPhaseTime += dt;
        const remain = wrapAngleDiff(fn.turnTargetHeading, actor.headingY);
        turnAnticipationRad = remain;
        alertness = 0.32;

        // First 0.28s: head & giant ears lead the turn before body pivots!
        if (fn.turnPhaseTime < 0.28) {
          locoState = 'turn';
          targetSpeed = 0;
          turnResponsiveness = 0.65;
          desiredHeading = fn.turnTargetHeading;
        } else {
          locoState = 'walk';
          hint.walkWeight = 0.55;
          targetSpeed = 0.42; // Gentle natural pivot step (no mechanical spin in place)
          turnResponsiveness = 3.2;
          desiredHeading = fn.turnTargetHeading;
        }

        if (Math.abs(remain) < 0.16 || fn.stateTimer <= 0) {
          fn.state = fn.turnNextState;
          if (fn.turnNextState === 'running_play') {
            fn.stateTimer = 2.4 + Math.random() * 1.4;
          } else if (fn.turnNextState === 'interacting') {
            fn.stateTimer = 3.2 + Math.random() * 1.2;
          } else {
            const tierRoll = Math.random();
            fn.walkSpeedTier =
              tierRoll < 0.34 ? 1.05 + Math.random() * 0.2 : tierRoll < 0.74 ? 1.55 + Math.random() * 0.25 : 2.15 + Math.random() * 0.28;
            fn.stateTimer = 4.6 + Math.random() * 3.6;
          }
        }
      } else if (fn.state === 'trotting') {
        locoState = 'walk';
        hint.walkWeight = 1;
        const dx = fn.goalX - actor.posX;
        const dz = fn.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        turnAnticipationRad = wrapAngleDiff(desiredHeading, actor.headingY);
        turnResponsiveness = 3.6;

        // Smooth gradual deceleration when approaching destination (no sudden stop!)
        const approachFactor = THREE.MathUtils.clamp((dist - 0.35) / 2.1, 0, 1);
        const turnSlowdown = THREE.MathUtils.clamp(1 - Math.abs(turnAnticipationRad) * 0.38, 0.45, 1);
        targetSpeed = fn.walkSpeedTier * speedBoost * approachFactor * turnSlowdown;

        if (dist < 0.75 || fn.stateTimer <= 0) {
          // Ease smoothly into organic idle pause instead of endlessly looping walks
          fn.state = 'idle';
          fn.stateTimer = 2.6 + Math.random() * 3.4;
        } else if (fn.huntCooldown <= 0 && dist > 2.5) {
          tryStartOmnivoreHunt();
        }
      } else if (fn.state === 'running_play') {
        locoState = 'run';
        hint.runWeight = 1;
        const dx = fn.goalX - actor.posX;
        const dz = fn.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        turnAnticipationRad = wrapAngleDiff(desiredHeading, actor.headingY);
        turnResponsiveness = 4.6;

        const runCruise = (3.45 + (fn.idx % 2) * 0.35) * Math.max(1.0, speedBoost);
        targetSpeed = runCruise * THREE.MathUtils.clamp((dist - 0.4) / 2.6, 0.35, 1);
        alertness = 0.45;

        if (dist < 2.2 || fn.stateTimer <= 0) {
          // Graceful run-to-walk deceleration transition (never snaps from full gallop to stop!)
          fn.walkSpeedTier = 1.45;
          fn.state = 'trotting';
          fn.stateTimer = 2.0 + Math.random() * 1.4;
        }
      } else if (fn.state === 'sitting') {
        locoState = 'sit';
        targetSpeed = 0;
        alertness = 0.24;
        if (fn.stateTimer <= 0) {
          const r = Math.random();
          if (r < 0.56) {
            // Settle down softly onto warm sand
            fn.state = 'lying';
            fn.stateTimer = 6.5 + Math.random() * 4.5;
          } else {
            // Stand smoothly back into calm idle
            fn.state = 'idle';
            fn.stateTimer = 2.2 + Math.random() * 2.0;
          }
        }
      } else if (fn.state === 'lying') {
        locoState = 'lie';
        targetSpeed = 0;
        alertness = 0.1;
        if (fn.stateTimer <= 0) {
          const r = Math.random();
          if (r < 0.54) {
            // Curl up & close eyelids into peaceful desert nap
            fn.state = 'sleeping';
            fn.stateTimer = 8.5 + Math.random() * 5.5;
          } else {
            // Rise gracefully back through sitting or standing idle
            fn.state = r < 0.78 ? 'sitting' : 'idle';
            fn.stateTimer = 2.8 + Math.random() * 2.0;
          }
        }
      } else if (fn.state === 'sleeping') {
        locoState = 'sleep';
        targetSpeed = 0;
        alertness = 0;
        if (fn.stateTimer <= 0) {
          // Wake gently via lying -> idle (never pops up instantly from sleep!)
          fn.state = 'lying';
          fn.stateTimer = 2.4 + Math.random() * 1.6;
        }
      } else if (fn.state === 'interacting') {
        locoState = 'interact';
        alertness = 0.85;
        const dx = fn.attentionX - actor.posX;
        const dz = fn.attentionZ - actor.posZ;
        const distToUser = Math.hypot(dx, dz);
        const faceHeading = Math.atan2(-dz, dx);
        const faceErr = wrapAngleDiff(faceHeading, actor.headingY);

        // Gently turn body partially toward observer while head & giant ears track cleanly!
        desiredHeading = faceHeading;
        turnAnticipationRad = faceErr;
        turnResponsiveness = Math.abs(faceErr) > 0.75 ? 2.6 : 1.1;

        // Optional brief curious/playful step aside if user taps very close
        if (!fn.interactShiftDone && distToUser < 4.5 && fn.stateTimer < 2.2) {
          fn.interactShiftDone = true;
          const sidestepAng = faceHeading + (fn.idx % 2 === 0 ? 1.15 : -1.15);
          const stepSpot = clampDesertDryLand(
            actor.posX + Math.cos(sidestepAng) * 2.4,
            actor.posZ - Math.sin(sidestepAng) * 2.4,
          );
          fn.goalX = stepSpot.x;
          fn.goalZ = stepSpot.z;
          fn.walkSpeedTier = 1.45;
          fn.state = 'trotting';
          fn.stateTimer = 2.5;
        } else {
          targetSpeed = Math.abs(faceErr) > 0.9 ? 0.36 : 0;
          if (fn.stateTimer <= 0) {
            fn.state = 'idle';
            fn.stateTimer = 2.4 + Math.random() * 2.0;
          }
        }
      } else if (fn.state === 'foraging_flora') {
        const tgt = getTargetPos();
        if (!tgt.valid || fn.stateTimer <= 0) {
          releaseFennecClaim();
          fn.state = 'idle';
          fn.stateTimer = 2.6 + Math.random() * 2.0;
          fn.huntCooldown = 14.0 + Math.random() * 6.0;
        } else {
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          turnAnticipationRad = wrapAngleDiff(desiredHeading, actor.headingY);
          if (dist < 1.35) {
            locoState = 'forage';
            hint.grazeWeight = 1;
            targetSpeed = 0;
          } else {
            locoState = 'walk';
            hint.walkWeight = 1;
            targetSpeed = 1.65 * speedBoost * THREE.MathUtils.clamp((dist - 0.9) / 1.4, 0.25, 1);
          }
        }
      } else if (fn.state === 'stalking') {
        const tgt = getTargetPos();
        if (!tgt.valid || fn.stateTimer <= 0) {
          releaseFennecClaim();
          fn.state = 'idle';
          fn.stateTimer = 2.5 + Math.random() * 2.0;
          fn.huntCooldown = 9.0 + Math.random() * 4.0;
        } else {
          locoState = 'stalk';
          hint.stalkWeight = 1;
          alertness = 0.75;
          targetSpeed = 1.15 * speedBoost;
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          turnAnticipationRad = wrapAngleDiff(desiredHeading, actor.headingY);
          fn.attentionX = tgt.x;
          fn.attentionY = 0.22;
          fn.attentionZ = tgt.z;
          fn.attentionTimer = Math.max(fn.attentionTimer, 0.25);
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
          fn.walkSpeedTier = 1.45;
          fn.state = 'trotting';
          fn.stateTimer = 2.5;
          fn.huntCooldown = 12.0 + Math.random() * 5.0;
        } else {
          locoState = 'run';
          hint.runWeight = 1;
          alertness = 0.85;
          targetSpeed = 3.85 * Math.max(1.0, speedBoost);
          turnResponsiveness = 6.8;
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          const flankAngle = fn.targetKind === 'scorpion' && dist > 1.7 ? 0.35 : 0;
          desiredHeading = Math.atan2(-dz, dx) + flankAngle;
          turnAnticipationRad = wrapAngleDiff(desiredHeading, actor.headingY);
          fn.attentionX = tgt.x;
          fn.attentionY = 0.2;
          fn.attentionZ = tgt.z;
          fn.attentionTimer = Math.max(fn.attentionTimer, 0.25);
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
        locoState = 'pounce';
        fn.pounceTime += dt;
        const u = THREE.MathUtils.clamp(fn.pounceTime / fn.pounceDur, 0, 1);
        hint.pounceWeight = Math.sin(u * Math.PI);
        targetSpeed = 0;
        fn.currentSpeed = 0;
        actor.posX = THREE.MathUtils.lerp(fn.pounceStartX, fn.pounceEndX, u);
        actor.posZ = THREE.MathUtils.lerp(fn.pounceStartZ, fn.pounceEndZ, u);
        jumpArcY = Math.sin(u * Math.PI) * 0.85;
        if (u >= 1) {
          fn.killX = actor.posX + Math.cos(actor.headingY) * 0.48;
          fn.killZ = actor.posZ - Math.sin(actor.headingY) * 0.48;
          if (fn.targetKind === 'rat' && this.rats[fn.targetIdx]?.actor.active) {
            const rt = this.rats[fn.targetIdx];
            if (rt.state !== 'caught_by_eagle') {
              rt.state = 'caught';
              rt.stateTimer = 5.2;
              fn.killX = rt.actor.posX;
              fn.killZ = rt.actor.posZ;
              const gY = groundHeightAt('gurun', rt.actor.posX, rt.actor.posZ);
              this.particles.emit(rt.actor.posX, gY + 0.18, rt.actor.posZ, 8, 0xe7c996, { speed: 1.6 });
            }
          } else if (fn.targetKind === 'scorpion' && this.scorpions[fn.targetIdx]?.actor.active) {
            const sc = this.scorpions[fn.targetIdx];
            sc.state = 'caught_by_fennec';
            sc.stateTimer = 5.2;
            fn.killX = sc.actor.posX;
            fn.killZ = sc.actor.posZ;
            const gY = groundHeightAt('gurun', sc.actor.posX, sc.actor.posZ);
            this.particles.emit(sc.actor.posX, gY + 0.18, sc.actor.posZ, 8, 0xfbbf24, { speed: 1.6 });
          }
          fn.state = 'feeding';
          fn.stateTimer = 5.0;
        }
      } else if (fn.state === 'feeding') {
        locoState = 'feed';
        hint.feedWeight = 1;
        targetSpeed = 0;
        if (fn.stateTimer <= 0) {
          // Leave behind scraps of fennec's meal so desert eagles can swoop down & scavenge!
          this.spawnFennecLeftover(fn.killX, fn.killZ, 2.6);
          releaseFennecClaim();
          fn.state = 'idle';
          fn.stateTimer = 3.2 + Math.random() * 2.2;
          fn.huntCooldown = 24.0 + Math.random() * 14.0 + fn.idx * 5.0;
        }
      }

      // ---- SMOOTH KINEMATIC INTEGRATION (Gradual Acceleration, Deceleration & Turning) ----
      const speedDamp = targetSpeed < fn.currentSpeed ? 4.6 : 3.8;
      if (fn.state !== 'pouncing') {
        fn.currentSpeed = THREE.MathUtils.damp(fn.currentSpeed, targetSpeed, speedDamp, dt);
        if (fn.currentSpeed < 0.015 && targetSpeed === 0) fn.currentSpeed = 0;
      }

      const headingDiff = wrapAngleDiff(desiredHeading, actor.headingY);
      const isStaticRest = fn.state === 'sitting' || fn.state === 'lying' || fn.state === 'sleeping';
      if (!isStaticRest && fn.state !== 'pouncing') {
        actor.headingY += headingDiff * Math.min(1, turnResponsiveness * dt);
      }

      if (fn.currentSpeed > 0.005 && fn.state !== 'pouncing') {
        actor.posX += Math.cos(actor.headingY) * fn.currentSpeed * dt;
        actor.posZ -= Math.sin(actor.headingY) * fn.currentSpeed * dt;
      }

      const dry = clampDesertDryLand(actor.posX, actor.posZ);
      actor.posX = dry.x;
      actor.posZ = dry.z;
      this.alignDesertGround(actor, jumpArcY, dt, true);

      // Compute local attention look-at angles (yaw & pitch) toward clicked point / user / prey
      let lookYaw = 0;
      let lookPitch = 0;
      let attentionWeight = 0;
      if (fn.attentionTimer > 0 && fn.state !== 'sleeping') {
        const adx = fn.attentionX - actor.posX;
        const adz = fn.attentionZ - actor.posZ;
        const hDist = Math.hypot(adx, adz);
        if (hDist > 0.15) {
          const targetWorldYaw = Math.atan2(-adz, adx);
          lookYaw = THREE.MathUtils.clamp(wrapAngleDiff(targetWorldYaw, actor.headingY), -1.15, 1.15);
          const foxEyeY = actor.group.position.y + 0.52 * actor.currentScale;
          lookPitch = THREE.MathUtils.clamp(Math.atan2(fn.attentionY - foxEyeY, Math.max(0.8, hDist)), -0.45, 0.5);
          attentionWeight = THREE.MathUtils.clamp(fn.attentionTimer / 0.85, 0, 1);
        }
      }

      // If still decelerating from a walk/run into idle, keep walk blend proportional to ground speed
      const finalLocoState: FennecLocomotionState =
        locoState === 'idle' && fn.currentSpeed > 0.22 ? 'walk' : locoState;

      const fh = this.fennecHint;
      fh.dt = dt;
      fh.state = finalLocoState;
      fh.actualSpeed = fn.currentSpeed;
      fh.walkIntensity = THREE.MathUtils.clamp(fn.currentSpeed / 2.25, 0, 1);
      fh.runIntensity = finalLocoState === 'run' ? THREE.MathUtils.clamp(fn.currentSpeed / 3.6, 0, 1) : 0;
      fh.turnRate = wrapAngleDiff(actor.headingY, prevHeading) / Math.max(0.004, dt);
      fh.turnAnticipation = turnAnticipationRad;
      fh.accel = (fn.currentSpeed - prevSpeed) / Math.max(0.004, dt);
      fh.lookYaw = lookYaw;
      fh.lookPitch = lookPitch;
      fh.attentionWeight = attentionWeight;
      fh.alertness = alertness;
      fh.interactPulse = fn.interactPulse;

      hint.fennecHint = fh;

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, fn.state === 'chasing' || fn.state === 'running_play' ? 1.35 : 1.0, hint);
      }
      hint.fennecHint = undefined;
    }

    // ------------------------------------------------------------------
    // 5. KOYOTE (Coyote) — Stalking, Chasing, Pouncing & Eating Jackrabbit or Kangaroo Rat!
    // ------------------------------------------------------------------
    for (let i = 0; i < this.coyotes.length; i++) {
      const cy = this.coyotes[i];
      const actor = cy.actor;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 4.5, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;
      actor.group.scale.setScalar(actor.currentScale);

      cy.huntCooldown = Math.max(0, cy.huntCooldown - dt);
      cy.stateTimer -= dt;

      let moveSpeed = 1.95 * speedBoost;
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
      hint.headYaw = Math.sin(t * 1.9 + cy.idx) * 0.22;

      const getCoyoteTarget = (): { x: number; z: number; valid: boolean } => {
        if (cy.targetKind === 'jackrabbit') {
          const jr = this.jackrabbits[cy.targetIdx];
          if (
            jr &&
            jr.actor.active &&
            jr.state !== 'caught' &&
            jr.state !== 'caught_by_eagle' &&
            jr.state !== 'respawning'
          ) {
            return { x: jr.actor.posX, z: jr.actor.posZ, valid: true };
          }
        } else if (cy.targetKind === 'rat') {
          const rt = this.rats[cy.targetIdx];
          if (
            rt &&
            rt.actor.active &&
            rt.state !== 'caught' &&
            rt.state !== 'caught_by_eagle' &&
            rt.state !== 'respawning'
          ) {
            return { x: rt.actor.posX, z: rt.actor.posZ, valid: true };
          }
        }
        return { x: cy.goalX, z: cy.goalZ, valid: false };
      };

      const releaseCoyoteClaim = () => {
        if (cy.targetKind === 'jackrabbit') {
          const jr = this.jackrabbits[cy.targetIdx];
          if (jr && jr.claimedBy === `coyote_${i}`) jr.claimedBy = '';
        } else if (cy.targetKind === 'rat') {
          const rt = this.rats[cy.targetIdx];
          if (rt && rt.claimedBy === `coyote_${i}`) rt.claimedBy = '';
        }
        cy.targetKind = 'none';
        cy.targetIdx = -1;
      };

      if (cy.state === 'patrolling' || cy.state === 'cooldown') {
        hint.walkWeight = 1;
        const dx = cy.goalX - actor.posX;
        const dz = cy.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 1.3 || cy.stateTimer <= 0) {
          const next = randomDesertDrySpot(4.0, 12.2);
          cy.goalX = next.x;
          cy.goalZ = next.z;
          cy.stateTimer = 4.6 + Math.random() * 2.4;
          if (cy.state === 'cooldown') cy.state = 'patrolling';
        }

        if (cy.state === 'patrolling' && cy.huntCooldown <= 0 && this.globalPredationCooldown <= 0) {
          const pickJackrabbit = () => {
            let best = -1;
            let bestD = 21.0;
            for (let j = 0; j < this.jackrabbits.length; j++) {
              const jr = this.jackrabbits[j];
              if (
                !jr.actor.active ||
                jr.state === 'caught' ||
                jr.state === 'caught_by_eagle' ||
                jr.state === 'respawning'
              ) {
                continue;
              }
              if (jr.claimedBy && jr.claimedBy !== `coyote_${i}`) continue;
              const d = Math.hypot(jr.actor.posX - actor.posX, jr.actor.posZ - actor.posZ);
              if (d < bestD) {
                bestD = d;
                best = j;
              }
            }
            if (best !== -1) {
              cy.targetKind = 'jackrabbit';
              cy.targetIdx = best;
              this.jackrabbits[best].claimedBy = `coyote_${i}`;
              cy.state = 'stalking';
              cy.stateTimer = 4.8;
              return true;
            }
            return false;
          };

          const pickRat = () => {
            let best = -1;
            let bestD = 20.0;
            for (let r = 0; r < this.rats.length; r++) {
              const rt = this.rats[r];
              if (
                !rt.actor.active ||
                rt.state === 'caught' ||
                rt.state === 'caught_by_eagle' ||
                rt.state === 'respawning'
              ) {
                continue;
              }
              if (rt.claimedBy && rt.claimedBy !== `coyote_${i}`) continue;
              const d = Math.hypot(rt.actor.posX - actor.posX, rt.actor.posZ - actor.posZ);
              if (d < bestD) {
                bestD = d;
                best = r;
              }
            }
            if (best !== -1) {
              cy.targetKind = 'rat';
              cy.targetIdx = best;
              this.rats[best].claimedBy = `coyote_${i}`;
              cy.state = 'stalking';
              cy.stateTimer = 4.8;
              return true;
            }
            return false;
          };

          const locked =
            cy.nextPreyPref === 'jackrabbit'
              ? pickJackrabbit() || pickRat()
              : pickRat() || pickJackrabbit();
          if (locked) {
            cy.nextPreyPref = cy.targetKind === 'jackrabbit' ? 'rat' : 'jackrabbit';
            this.globalPredationCooldown = 8.5 + Math.random() * 6.0;
          } else {
            cy.huntCooldown = 5.0;
          }
        }
      } else if (cy.state === 'stalking') {
        const tgt = getCoyoteTarget();
        if (!tgt.valid || cy.stateTimer <= 0) {
          releaseCoyoteClaim();
          cy.state = 'patrolling';
          cy.huntCooldown = 9.0 + Math.random() * 4.0;
        } else {
          hint.stalkWeight = 1;
          moveSpeed = 1.38 * speedBoost;
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist < 4.8) {
            cy.state = 'chasing';
            cy.stateTimer = 5.4;
            if (cy.targetKind === 'jackrabbit' && this.jackrabbits[cy.targetIdx]) {
              this.jackrabbits[cy.targetIdx].state = 'fleeing';
              this.jackrabbits[cy.targetIdx].stateTimer = 3.8;
            } else if (cy.targetKind === 'rat' && this.rats[cy.targetIdx]) {
              this.rats[cy.targetIdx].state = 'fleeing';
              this.rats[cy.targetIdx].stateTimer = 3.6;
            }
          }
        }
      } else if (cy.state === 'chasing') {
        const tgt = getCoyoteTarget();
        if (!tgt.valid || cy.stateTimer <= 0) {
          releaseCoyoteClaim();
          cy.state = 'patrolling';
          cy.huntCooldown = 12.0 + Math.random() * 5.0;
        } else {
          hint.runWeight = 1;
          moveSpeed = 4.15 * Math.max(1.0, speedBoost);
          const dx = tgt.x - actor.posX;
          const dz = tgt.z - actor.posZ;
          const dist = Math.hypot(dx, dz);
          desiredHeading = Math.atan2(-dz, dx);
          if (dist < 2.05) {
            cy.state = 'pouncing';
            cy.pounceStartX = actor.posX;
            cy.pounceStartZ = actor.posZ;
            cy.pounceEndX = tgt.x - (dx / Math.max(0.01, dist)) * 0.48;
            cy.pounceEndZ = tgt.z - (dz / Math.max(0.01, dist)) * 0.48;
            cy.pounceTime = 0;
            cy.pounceDur = 0.46;
          }
        }
      } else if (cy.state === 'pouncing') {
        cy.pounceTime += dt;
        const u = THREE.MathUtils.clamp(cy.pounceTime / cy.pounceDur, 0, 1);
        hint.pounceWeight = Math.sin(u * Math.PI);
        moveSpeed = 0;
        actor.posX = THREE.MathUtils.lerp(cy.pounceStartX, cy.pounceEndX, u);
        actor.posZ = THREE.MathUtils.lerp(cy.pounceStartZ, cy.pounceEndZ, u);
        jumpArcY = Math.sin(u * Math.PI) * 0.96;
        if (u >= 1) {
          cy.killX = actor.posX + Math.cos(actor.headingY) * 0.55;
          cy.killZ = actor.posZ - Math.sin(actor.headingY) * 0.55;
          if (cy.targetKind === 'jackrabbit' && this.jackrabbits[cy.targetIdx]?.actor.active) {
            const jr = this.jackrabbits[cy.targetIdx];
            if (jr.state !== 'caught_by_eagle') {
              jr.state = 'caught';
              jr.stateTimer = 5.6;
              cy.killX = jr.actor.posX;
              cy.killZ = jr.actor.posZ;
              const gY = groundHeightAt('gurun', jr.actor.posX, jr.actor.posZ);
              this.particles.emit(jr.actor.posX, gY + 0.22, jr.actor.posZ, 10, 0xe7c996, {
                speed: 1.85,
                upMin: 0.45,
                upMax: 1.3,
              });
            }
          } else if (cy.targetKind === 'rat' && this.rats[cy.targetIdx]?.actor.active) {
            const rt = this.rats[cy.targetIdx];
            if (rt.state !== 'caught_by_eagle') {
              rt.state = 'caught';
              rt.stateTimer = 5.5;
              cy.killX = rt.actor.posX;
              cy.killZ = rt.actor.posZ;
              const gY = groundHeightAt('gurun', rt.actor.posX, rt.actor.posZ);
              this.particles.emit(rt.actor.posX, gY + 0.18, rt.actor.posZ, 9, 0xe7c996, {
                speed: 1.75,
                upMin: 0.4,
                upMax: 1.2,
              });
            }
          }
          cy.state = 'feeding';
          cy.stateTimer = 5.4;
          cy.feedFxTimer = 0.5;
        }
      } else if (cy.state === 'feeding') {
        hint.feedWeight = 1;
        moveSpeed = 0;
        desiredHeading = Math.atan2(-(cy.killZ - actor.posZ), cy.killX - actor.posX);
        cy.feedFxTimer -= dt;
        if (cy.feedFxTimer <= 0) {
          cy.feedFxTimer = 0.72;
          const gY = groundHeightAt('gurun', cy.killX, cy.killZ);
          this.particles.emit(cy.killX, gY + 0.16, cy.killZ, 4, 0xd6bfa2, {
            speed: 0.9,
            upMin: 0.2,
            upMax: 0.7,
            gravity: 2.5,
            scale: 0.55,
          });
        }
        if (cy.stateTimer <= 0) {
          releaseCoyoteClaim();
          cy.state = 'cooldown';
          cy.stateTimer = 7.5 + Math.random() * 4.0;
          cy.huntCooldown = 26.0 + Math.random() * 14.0 + cy.idx * 5.0;
          const next = randomDesertDrySpot(4.0, 12.2);
          cy.goalX = next.x;
          cy.goalZ = next.z;
        }
      }

      const diff = wrapAngleDiff(desiredHeading, actor.headingY);
      actor.headingY += diff * Math.min(1, (cy.state === 'chasing' ? 7.0 : 4.5) * dt);
      if (moveSpeed > 0.001) {
        actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
        actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
      }
      const dry = clampDesertDryLand(actor.posX, actor.posZ);
      actor.posX = dry.x;
      actor.posZ = dry.z;
      this.alignDesertGround(actor, jumpArcY, dt, true);

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, cy.state === 'chasing' ? 1.45 : 1.0, hint);
      }
    }

    // ------------------------------------------------------------------
    // 6. KELINCI GURUN (Jackrabbit) — Desert Leaping, Grazing & Coyote/Eagle Evasion
    // ------------------------------------------------------------------
    for (let i = 0; i < this.jackrabbits.length; i++) {
      const jr = this.jackrabbits[i];
      const actor = jr.actor;

      if (jr.state === 'respawning') {
        jr.stateTimer -= dt;
        actor.group.visible = false;
        if (jr.stateTimer <= 0) {
          const spot = randomDesertDrySpot(4.2, 12.0);
          const next = randomDesertDrySpot(3.8, 11.8);
          actor.posX = spot.x;
          actor.posZ = spot.z;
          actor.currentScale = 0.02;
          jr.goalX = next.x;
          jr.goalZ = next.z;
          jr.claimedBy = '';
          jr.state = 'hopping';
          jr.stateTimer = 3.4;
        }
        continue;
      }

      if (jr.state === 'caught_by_eagle') {
        if (actor.parts) {
          const h = this.poseHint;
          h.walkWeight = 0;
          h.runWeight = 0;
          h.grazeWeight = 0;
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

      jr.stateTimer -= dt;
      const hint = this.poseHint;
      hint.walkWeight = 0;
      hint.runWeight = 0;
      hint.grazeWeight = 0;
      hint.collapsedWeight = 0;
      hint.headYaw = Math.sin(t * 2.6 + jr.idx) * 0.24;

      let moveSpeed = 1.85 * speedBoost;
      let desiredHeading = actor.headingY;

      if (jr.state === 'caught') {
        hint.collapsedWeight = 1;
        moveSpeed = 0;
        if (jr.stateTimer <= 0) {
          jr.state = 'respawning';
          jr.stateTimer = 6.0;
          actor.group.visible = false;
          continue;
        }
      } else if (jr.state === 'fleeing') {
        hint.runWeight = 1;
        moveSpeed = 3.35 * Math.max(1.0, speedBoost);
        let px = 0;
        let pz = 0;
        let bestD = 999;
        for (let k = 0; k < this.coyotes.length; k++) {
          const a = this.coyotes[k].actor;
          const d = Math.hypot(a.posX - actor.posX, a.posZ - actor.posZ);
          if (d < bestD) {
            bestD = d;
            px = a.posX;
            pz = a.posZ;
          }
        }
        for (let k = 0; k < this.eagles.length; k++) {
          if (this.eagles[k].state !== 'diving') continue;
          const a = this.eagles[k].actor;
          const d = Math.hypot(a.posX - actor.posX, a.posZ - actor.posZ);
          if (d < bestD) {
            bestD = d;
            px = a.posX;
            pz = a.posZ;
          }
        }
        desiredHeading = Math.atan2(-(actor.posZ - pz), actor.posX - px) + Math.sin(t * 5.8 + jr.idx) * 0.5;
        if (jr.stateTimer <= 0) {
          jr.state = 'hopping';
          jr.stateTimer = 5.5;
        }
      } else if (jr.state === 'grazing') {
        hint.grazeWeight = 1;
        moveSpeed = 0;
        if (jr.stateTimer <= 0) {
          const next = randomDesertDrySpot(3.8, 12.0);
          jr.goalX = next.x;
          jr.goalZ = next.z;
          jr.state = 'hopping';
          jr.stateTimer = 6.0 + Math.random() * 4.0;
        }
      } else {
        hint.walkWeight = 1;
        const dx = jr.goalX - actor.posX;
        const dz = jr.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 1.0 || jr.stateTimer <= 0) {
          jr.state = 'grazing';
          jr.stateTimer = 3.5 + Math.random() * 2.5;
        }
      }

      if (jr.state !== 'caught') {
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, 6.4 * dt);
        if (moveSpeed > 0.001) {
          actor.posX += Math.cos(actor.headingY) * moveSpeed * dt;
          actor.posZ -= Math.sin(actor.headingY) * moveSpeed * dt;
        }
        const dry = clampDesertDryLand(actor.posX, actor.posZ);
        actor.posX = dry.x;
        actor.posZ = dry.z;
      }
      this.alignDesertGround(actor, 0, dt, jr.state !== 'caught');

      if (actor.parts) {
        animateAnimalParts(actor.parts, t, jr.state === 'fleeing' ? 1.4 : 1.0, hint);
      }
    }

    // ------------------------------------------------------------------
    // 7. TIKUS KANGURU (Kangaroo Rat) — Ricochet Bipedal Hopping & Evasive Fleeing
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

      if (rt.state === 'caught_by_eagle') {
        if (actor.parts) {
          const h = this.poseHint;
          h.walkWeight = 0;
          h.runWeight = 0;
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
          rt.stateTimer = 6.0;
          actor.group.visible = false;
          continue;
        }
      } else if (rt.state === 'fleeing') {
        hint.runWeight = 1;
        moveSpeed = 2.95 * Math.max(1.0, speedBoost);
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
        for (let k = 0; k < this.coyotes.length; k++) {
          const a = this.coyotes[k].actor;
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
          rt.stateTimer = 5.5;
        }
      } else if (rt.state === 'foraging') {
        hint.grazeWeight = 1;
        moveSpeed = 0;
        if (rt.stateTimer <= 0) {
          const next = randomDesertDrySpot(3.5, 11.8);
          rt.goalX = next.x;
          rt.goalZ = next.z;
          rt.state = 'hopping';
          rt.stateTimer = 6.0 + Math.random() * 4.0;
        }
      } else {
        hint.walkWeight = 1;
        const dx = rt.goalX - actor.posX;
        const dz = rt.goalZ - actor.posZ;
        const dist = Math.hypot(dx, dz);
        desiredHeading = Math.atan2(-dz, dx);
        if (dist < 0.9 || rt.stateTimer <= 0) {
          rt.state = 'foraging';
          rt.stateTimer = 3.5 + Math.random() * 2.5;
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
    // 8. ELANG GURUN (Desert Eagle) — Hunts Kelinci Gurun & Tikus Kanguru OR Scavenges Fennec Leftovers!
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
      let swoopW = 0;
      let wingBeat = 0.22;
      let perchW = 0;
      let feedW = 0;
      let headPitch = -0.15;

      const releaseEaglePreyClaim = () => {
        if (eg.preyKind === 'jackrabbit') {
          const jr = this.jackrabbits[eg.preyIdx];
          if (jr && jr.claimedBy === `eagle_${i}`) jr.claimedBy = '';
        } else if (eg.preyKind === 'rat') {
          const rt = this.rats[eg.preyIdx];
          if (rt && rt.claimedBy === `eagle_${i}`) rt.claimedBy = '';
        } else if (eg.preyKind === 'carcass') {
          const car = this.leftovers[eg.targetCarcassIdx];
          if (car && car.claimedByEagleIdx === i) car.claimedByEagleIdx = -1;
        }
        eg.preyKind = 'none';
        eg.preyIdx = -1;
        eg.targetCarcassIdx = -1;
      };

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
        actor.currentBank = THREE.MathUtils.damp(
          actor.currentBank,
          THREE.MathUtils.clamp(-diff * 0.65, -0.36, 0.36),
          3.4,
          dt,
        );

        if (eg.state === 'cooldown' && eg.stateTimer <= 0) {
          eg.state = 'soaring';
        }

        if (eg.state === 'soaring' && eg.huntCooldown <= 0 && this.globalPredationCooldown <= 0) {
          const tryCarcass = () => {
            for (let c = 0; c < this.leftovers.length; c++) {
              const car = this.leftovers[c];
              if (!car.active || car.readyDelay > 0 || car.claimedByEagleIdx !== -1) continue;
              car.claimedByEagleIdx = i;
              eg.preyKind = 'carcass';
              eg.targetCarcassIdx = c;
              const landAng = Math.atan2(actor.posZ - car.z, actor.posX - car.x);
              const standX = car.x + Math.cos(landAng) * 0.64;
              const standZ = car.z + Math.sin(landAng) * 0.64;
              const standY = groundHeightAt('gurun', standX, standZ) + 0.42 * actor.currentScale;
              eg.perchYaw = Math.atan2(-(car.z - standZ), car.x - standX);
              eg.diveStart.set(actor.posX, actor.altitude, actor.posZ);
              eg.diveEnd.set(standX, standY, standZ);
              eg.diveMid.set(
                (eg.diveStart.x + standX) * 0.5 + Math.cos(actor.headingY) * 2.2,
                Math.min(eg.diveStart.y, standY) + 2.3,
                (eg.diveStart.z + standZ) * 0.5 - Math.sin(actor.headingY) * 2.2,
              );
              eg.diveProgress = 0;
              eg.state = 'diving_to_carcass';
              return true;
            }
            return false;
          };

          const tryJackrabbit = () => {
            for (let j = 0; j < this.jackrabbits.length; j++) {
              const jr = this.jackrabbits[j];
              if (
                !jr.actor.active ||
                jr.state === 'caught' ||
                jr.state === 'caught_by_eagle' ||
                jr.state === 'respawning'
              ) {
                continue;
              }
              if (jr.claimedBy && jr.claimedBy !== `eagle_${i}`) continue;
              jr.claimedBy = `eagle_${i}`;
              eg.preyKind = 'jackrabbit';
              eg.preyIdx = j;
              const gY = groundHeightAt('gurun', jr.actor.posX, jr.actor.posZ);
              eg.diveStart.set(actor.posX, actor.altitude, actor.posZ);
              eg.diveEnd.set(jr.actor.posX, gY + 0.52, jr.actor.posZ);
              eg.diveMid.set(
                (eg.diveStart.x + eg.diveEnd.x) * 0.5 + Math.cos(actor.headingY) * 2.5,
                Math.min(eg.diveStart.y, eg.diveEnd.y) + 2.2,
                (eg.diveStart.z + eg.diveEnd.z) * 0.5 - Math.sin(actor.headingY) * 2.5,
              );
              eg.diveProgress = 0;
              eg.state = 'diving';
              return true;
            }
            return false;
          };

          const tryRat = () => {
            for (let r = 0; r < this.rats.length; r++) {
              const rt = this.rats[r];
              if (
                !rt.actor.active ||
                rt.state === 'caught' ||
                rt.state === 'caught_by_eagle' ||
                rt.state === 'respawning'
              ) {
                continue;
              }
              if (rt.claimedBy && rt.claimedBy !== `eagle_${i}`) continue;
              rt.claimedBy = `eagle_${i}`;
              eg.preyKind = 'rat';
              eg.preyIdx = r;
              const gY = groundHeightAt('gurun', rt.actor.posX, rt.actor.posZ);
              eg.diveStart.set(actor.posX, actor.altitude, actor.posZ);
              eg.diveEnd.set(rt.actor.posX, gY + 0.48, rt.actor.posZ);
              eg.diveMid.set(
                (eg.diveStart.x + eg.diveEnd.x) * 0.5 + Math.cos(actor.headingY) * 2.5,
                Math.min(eg.diveStart.y, eg.diveEnd.y) + 2.2,
                (eg.diveStart.z + eg.diveEnd.z) * 0.5 - Math.sin(actor.headingY) * 2.5,
              );
              eg.diveProgress = 0;
              eg.state = 'diving';
              return true;
            }
            return false;
          };

          const cycle = eg.nextCycleIdx % 3;
          const locked =
            cycle === 0
              ? tryCarcass() || tryJackrabbit() || tryRat()
              : cycle === 1
                ? tryJackrabbit() || tryRat() || tryCarcass()
                : tryRat() || tryCarcass() || tryJackrabbit();

          if (locked) {
            eg.nextCycleIdx = (eg.nextCycleIdx + 1) % 3;
            this.globalPredationCooldown = 8.5 + Math.random() * 6.0;
          } else {
            eg.huntCooldown = 5.0;
          }
        }
      } else if (eg.state === 'diving_to_carcass') {
        const car = this.leftovers[eg.targetCarcassIdx];
        if (!car || !car.active) {
          releaseEaglePreyClaim();
          eg.state = 'taking_off';
          eg.stateTimer = 2.0;
        } else {
          eg.diveProgress = Math.min(1, eg.diveProgress + dt * 0.56 * Math.max(1.0, speedBoost));
          const u = eg.diveProgress;
          const inv = 1 - u;
          this._bezTmp.set(
            inv * inv * eg.diveStart.x + 2 * inv * u * eg.diveMid.x + u * u * eg.diveEnd.x,
            inv * inv * eg.diveStart.y + 2 * inv * u * eg.diveMid.y + u * u * eg.diveEnd.y,
            inv * inv * eg.diveStart.z + 2 * inv * u * eg.diveMid.z + u * u * eg.diveEnd.z,
          );
          const dx = this._bezTmp.x - actor.posX;
          const dy = this._bezTmp.y - actor.altitude;
          const dz = this._bezTmp.z - actor.posZ;
          actor.headingY = u > 0.85 ? eg.perchYaw : Math.atan2(-dz, dx);
          actor.posX = this._bezTmp.x;
          actor.altitude = this._bezTmp.y;
          actor.posZ = this._bezTmp.z;
          actor.currentBank = THREE.MathUtils.damp(actor.currentBank, 0, 5.0, dt);

          const flare = THREE.MathUtils.smoothstep(u, 0.7, 0.98);
          swoopW = (1 - flare) * 0.82;
          wingBeat = flare * 1.15;
          talons = THREE.MathUtils.smoothstep(u, 0.62, 0.92);
          perchW = THREE.MathUtils.smoothstep(u, 0.86, 1.0);
          divePitch = THREE.MathUtils.lerp(
            THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz) + 0.01), -0.52, 0.2),
            0.12,
            flare,
          );
          headPitch = -0.38;

          if (u >= 1) {
            eg.state = 'feeding_carcass';
            eg.stateTimer = 6.2;
            eg.peckEmitTimer = 0.35;
            this.particles.emit(actor.posX, car.y + 0.18, actor.posZ, 7, 0xe7c996, {
              speed: 1.2,
              upMin: 0.3,
              upMax: 0.9,
              gravity: 2.1,
              scale: 0.68,
            });
          }
        }
      } else if (eg.state === 'feeding_carcass') {
        const car = this.leftovers[eg.targetCarcassIdx];
        perchW = 1;
        feedW = 1;
        wingBeat = 0;
        divePitch = 0;
        actor.currentBank = THREE.MathUtils.damp(actor.currentBank, 0, 8.0, dt);
        actor.headingY = eg.perchYaw;

        if (!car || !car.active || eg.stateTimer <= 0) {
          if (car && car.claimedByEagleIdx === i) {
            car.claimedByEagleIdx = -1;
            if (car.integrity <= 0.28) car.active = false;
          }
          eg.preyKind = 'none';
          eg.targetCarcassIdx = -1;
          eg.state = 'taking_off';
          eg.stateTimer = 2.3;
        } else {
          const standY = groundHeightAt('gurun', actor.posX, actor.posZ) + 0.42 * actor.currentScale;
          actor.altitude = standY;
          car.integrity = Math.max(0.12, car.integrity - dt * 0.14);
          eg.peckEmitTimer -= dt;
          if (eg.peckEmitTimer <= 0) {
            eg.peckEmitTimer = 0.72;
            this.particles.emit(car.x, car.y + 0.16, car.z, 4, 0xe7c996, {
              speed: 0.85,
              upMin: 0.25,
              upMax: 0.72,
              gravity: 2.4,
              scale: 0.54,
            });
          }
        }
      } else if (eg.state === 'taking_off') {
        wingBeat = 1.18;
        divePitch = 0.22;
        eg.soarAngle += dt * 0.44;
        const targetX = Math.cos(eg.soarAngle) * eg.soarRadius;
        const targetZ = Math.sin(eg.soarAngle) * eg.soarRadius;
        const desiredHeading = Math.atan2(-(targetZ - actor.posZ), targetX - actor.posX);
        const diff = wrapAngleDiff(desiredHeading, actor.headingY);
        actor.headingY += diff * Math.min(1, 3.4 * dt);
        actor.posX += Math.cos(actor.headingY) * 4.2 * dt;
        actor.posZ -= Math.sin(actor.headingY) * 4.2 * dt;
        actor.altitude = THREE.MathUtils.damp(actor.altitude, eg.soarAlt, 1.5, dt);
        actor.currentBank = THREE.MathUtils.damp(
          actor.currentBank,
          THREE.MathUtils.clamp(-diff * 0.48, -0.3, 0.3),
          3.2,
          dt,
        );
        if (eg.stateTimer <= 0 || actor.altitude > eg.soarAlt - 0.8) {
          eg.state = 'cooldown';
          eg.stateTimer = 6.0;
          eg.huntCooldown = 26.0 + Math.random() * 14.0 + eg.idx * 6.0;
        }
      } else if (eg.state === 'diving') {
        const preyActor =
          eg.preyKind === 'jackrabbit'
            ? this.jackrabbits[eg.preyIdx]?.actor
            : eg.preyKind === 'rat'
              ? this.rats[eg.preyIdx]?.actor
              : null;

        if (!preyActor || !preyActor.active) {
          releaseEaglePreyClaim();
          eg.state = 'cooldown';
          eg.stateTimer = 6.0;
          eg.huntCooldown = 10.0 + Math.random() * 4.0;
        } else {
          const gY = groundHeightAt('gurun', preyActor.posX, preyActor.posZ);
          eg.diveEnd.set(preyActor.posX, gY + 0.48, preyActor.posZ);

          eg.diveProgress = Math.min(1, eg.diveProgress + dt * 0.64 * Math.max(1.0, speedBoost));
          const u = eg.diveProgress;
          const inv = 1 - u;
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

          swoopW = u > 0.72 ? 0.45 : 0.92;
          divePitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz) + 0.01), -0.62, 0.25);
          talons = THREE.MathUtils.smoothstep(u, 0.55, 0.92);
          wingBeat = u > 0.78 ? 0.95 : 0.18;
          headPitch = -0.45;

          // Alert small prey right as the eagle swoops close
          if (u > 0.52 && u < 0.72) {
            if (eg.preyKind === 'jackrabbit' && this.jackrabbits[eg.preyIdx]?.state !== 'fleeing') {
              this.jackrabbits[eg.preyIdx].state = 'fleeing';
              this.jackrabbits[eg.preyIdx].stateTimer = 1.6;
            } else if (eg.preyKind === 'rat' && this.rats[eg.preyIdx]?.state !== 'fleeing') {
              this.rats[eg.preyIdx].state = 'fleeing';
              this.rats[eg.preyIdx].stateTimer = 1.6;
            }
          }

          if (u >= 1) {
            this.particles.emit(preyActor.posX, gY + 0.28, preyActor.posZ, 11, 0xe7c996, {
              speed: 2.1,
              upMin: 0.65,
              upMax: 1.7,
              gravity: 2.2,
            });
            if (eg.preyKind === 'jackrabbit') {
              this.jackrabbits[eg.preyIdx].state = 'caught_by_eagle';
            } else if (eg.preyKind === 'rat') {
              this.rats[eg.preyIdx].state = 'caught_by_eagle';
            }
            eg.state = 'carrying';
            eg.carryTimer = 3.6;
          }
        }
      } else if (eg.state === 'carrying') {
        eg.carryTimer -= dt;
        wingBeat = 0.94;
        talons = 1;
        divePitch = 0.18;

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
        actor.currentBank = THREE.MathUtils.damp(
          actor.currentBank,
          THREE.MathUtils.clamp(-diff * 0.5, -0.3, 0.3),
          3.0,
          dt,
        );

        const preyActor =
          eg.preyKind === 'jackrabbit'
            ? this.jackrabbits[eg.preyIdx]?.actor
            : eg.preyKind === 'rat'
              ? this.rats[eg.preyIdx]?.actor
              : null;
        if (preyActor) {
          preyActor.posX = actor.posX;
          preyActor.posZ = actor.posZ;
          preyActor.group.position.set(actor.posX, actor.altitude - 0.55, actor.posZ);
          preyActor.group.rotation.set(0.24, actor.headingY + Math.sin(t * 7.5) * 0.25, -0.18);
        }

        if (eg.carryTimer <= 0) {
          if (eg.preyKind === 'jackrabbit' && this.jackrabbits[eg.preyIdx]) {
            this.jackrabbits[eg.preyIdx].state = 'respawning';
            this.jackrabbits[eg.preyIdx].stateTimer = 6.0;
            this.jackrabbits[eg.preyIdx].claimedBy = '';
            this.jackrabbits[eg.preyIdx].actor.group.visible = false;
          } else if (eg.preyKind === 'rat' && this.rats[eg.preyIdx]) {
            this.rats[eg.preyIdx].state = 'respawning';
            this.rats[eg.preyIdx].stateTimer = 6.0;
            this.rats[eg.preyIdx].claimedBy = '';
            this.rats[eg.preyIdx].actor.group.visible = false;
          }
          eg.preyKind = 'none';
          eg.preyIdx = -1;
          eg.state = 'cooldown';
          eg.stateTimer = 6.0;
          eg.huntCooldown = 28.0 + Math.random() * 14.0 + eg.idx * 6.0;
        }
      }

      actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, divePitch, 5.8, dt);
      actor.group.position.set(actor.posX, actor.altitude, actor.posZ);
      actor.group.rotation.set(actor.currentBank, actor.headingY, actor.currentPitch);

      if (actor.parts) {
        this.eagleHint.swoopWeight = swoopW;
        this.eagleHint.flapBoost = wingBeat;
        this.eagleHint.talonExtend = talons;
        this.eagleHint.headPitch = headPitch;
        this.eagleHint.perchedWeight = perchW;
        this.eagleHint.feedWeight = feedW;
        this.poseHint.eagleHint = this.eagleHint;
        animateAnimalParts(actor.parts, t, wingBeat > 0.7 ? 1.25 : 1.0, this.poseHint);
      }
    }

    this.particles.update(dt);
  }

  /**
   * Notifies Desert Fennec Foxes of a user click/tap in the 3D scene without altering camera or UI.
   * - Tapping a Fennec Fox directly triggers a gentle attentive/curious reaction (wakes if resting,
   *   turns head & giant ears toward the observer, perks posture).
   * - Tapping another object or point in the desert causes nearby calm Fennecs to smoothly direct
   *   their head and giant radar ears toward the tapped world point.
   */
  public notifyPointerInteraction(
    worldPoint: THREE.Vector3,
    clickedRoot: THREE.Object3D | null,
    cameraPos: THREE.Vector3,
  ): void {
    for (let i = 0; i < this.fennecs.length; i++) {
      const fn = this.fennecs[i];
      const actor = fn.actor;
      if (!actor.active || !actor.group.visible || fn.state === 'respawning' || fn.state === 'pouncing') {
        continue;
      }

      // Determine whether this specific Fennec Fox was clicked/tapped
      let isClickedFennec = false;
      if (clickedRoot) {
        let node: THREE.Object3D | null = clickedRoot;
        while (node) {
          if (node === actor.group) {
            isClickedFennec = true;
            break;
          }
          node = node.parent;
        }
      }

      if (isClickedFennec) {
        // Look attentively toward the user/camera with giant ears perked forward!
        fn.attentionX = cameraPos.x;
        fn.attentionY = Math.min(cameraPos.y, actor.group.position.y + 3.2);
        fn.attentionZ = cameraPos.z;
        fn.attentionTimer = 4.6;
        fn.interactPulse = 1.0;
        fn.interactShiftDone = false;

        // Smoothly transition into attentive INTERACTION state (unless mid-kill/feeding)
        if (fn.state !== 'feeding') {
          if (fn.targetKind !== 'none') {
            if (fn.targetKind === 'rat') {
              const r = this.rats[fn.targetIdx];
              if (r && r.claimedBy === `fennec_${i}`) r.claimedBy = '';
            } else if (fn.targetKind === 'scorpion') {
              const s = this.scorpions[fn.targetIdx];
              if (s && s.claimedByFennecIdx === i) s.claimedByFennecIdx = -1;
            }
            fn.targetKind = 'none';
            fn.targetIdx = -1;
          }
          fn.state = 'interacting';
          fn.stateTimer = 3.8 + Math.random() * 1.4;
        }
      } else {
        // Another desert object or sand spot was tapped: nearby calm Fennecs smoothly glance over
        const dist = Math.hypot(worldPoint.x - actor.posX, worldPoint.z - actor.posZ);
        if (dist < 24.0 && fn.state !== 'chasing' && fn.state !== 'feeding') {
          if (fn.state === 'sleeping') {
            // Only stir gently from deep sleep if the tap was very close
            if (dist < 5.5) {
              fn.state = 'lying';
              fn.stateTimer = 3.4;
              fn.attentionX = worldPoint.x;
              fn.attentionY = worldPoint.y + 0.35;
              fn.attentionZ = worldPoint.z;
              fn.attentionTimer = 3.2;
            }
          } else {
            fn.attentionX = worldPoint.x;
            fn.attentionY = worldPoint.y + 0.35;
            fn.attentionZ = worldPoint.z;
            fn.attentionTimer = 3.0 + Math.random() * 1.5;
          }
        }
      }
    }
  }
}
