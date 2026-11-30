import * as THREE from 'three';
import { PYRAMID_TIERS } from '../data/ecosystemData';
import { SelectedEntity } from '../types/ecosystem';
import { animateAnimalParts, AnimatedActorParts, createAnimalModel } from './models/animals';
import { createMushroomCluster, createRiceClump, createSunOrb, createTropicalTree } from './models/flora';
import { customAssetStore, ModelSlotId } from './customAssets';
import { createPyramidLabelTexture } from './textures';

export interface PyramidActorEntry {
  group: THREE.Group;
  parts?: AnimatedActorParts;
  isOrbitingActor?: boolean;
  orbitRadius: number;
  orbitSpeed: number;
  phase: number;
  baseY: number;
  bobAmp: number;
}

export interface PyramidTierRig {
  tierNumber: number; // 0 = Decomposer base, 1..4 = Trophic tiers
  group: THREE.Group;
  baseY: number;
  explodeOffset: number;
  actors: PyramidActorEntry[];
}

export interface PyramidSceneRig {
  root: THREE.Group;
  tiers: PyramidTierRig[];
  energyOrbs: Array<{ mesh: THREE.Mesh; phase: number; angle: number; speed: number }>;
  sunGroup: THREE.Group;
  clickables: THREE.Object3D[];
  mixers: THREE.AnimationMixer[];
}

function tagEntity(obj: THREE.Object3D, entity: SelectedEntity): void {
  obj.traverse((child) => {
    child.userData.entity = entity;
  });
}

export function buildInteractiveFoodPyramid(maxAnisotropy: number, isSoftwareGl: boolean): PyramidSceneRig {
  const root = new THREE.Group();
  const tiers: PyramidTierRig[] = [];
  const clickables: THREE.Object3D[] = [];
  const energyOrbs: Array<{ mesh: THREE.Mesh; phase: number; angle: number; speed: number }> = [];
  const mixers: THREE.AnimationMixer[] = [];

  const spawnTierAnimal = (
    kind: 'kepiting' | 'tikus' | 'rusa' | 'ikan_kecil' | 'ular' | 'katak' | 'rubah' | 'elang' | 'harimau',
  ): { group: THREE.Group; parts?: AnimatedActorParts } => {
    const custom = customAssetStore.instantiateModel(kind as ModelSlotId);
    if (custom) {
      if (custom.mixer) mixers.push(custom.mixer);
      return { group: custom.group };
    }
    return createAnimalModel(kind);
  };

  // Architectural base pedestal
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x16221f, roughness: 0.55, metalness: 0.25 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x334b44, roughness: 0.28, metalness: 0.65 });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.8, 0.55, 32), pedMat);
  ped.position.y = 0.275;
  ped.receiveShadow = true;
  root.add(ped);

  const pedRim = new THREE.Mesh(new THREE.TorusGeometry(7.35, 0.09, 10, 48), rimMat);
  pedRim.rotation.x = Math.PI / 2;
  pedRim.position.y = 0.56;
  root.add(pedRim);

  // Decomposer base ring (Tier 0)
  const tier0Data = PYRAMID_TIERS.find((t) => t.tier === 0)!;
  const tier0Entity: SelectedEntity = {
    id: tier0Data.id,
    title: tier0Data.name,
    subtitle: `${tier0Data.energyKcal} · ${tier0Data.energyPercent}`,
    roleLabel: tier0Data.roleLabel,
    category: 'piramida',
    energyText: `${tier0Data.energyKcal} (${tier0Data.energyPercent})`,
    description: tier0Data.explanation,
    extraNote: tier0Data.energyTransferNote,
    ipaFact: tier0Data.ipaKeyPoint,
  };

  const decomposerGroup = new THREE.Group();
  decomposerGroup.position.y = 0.58;
  const decompRingMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    emissive: 0x4c1d95,
    emissiveIntensity: 0.25,
    roughness: 0.38,
    metalness: 0.25,
  });
  const decompRing = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.22, 12, 48), decompRingMat);
  decompRing.rotation.x = Math.PI / 2;
  decomposerGroup.add(decompRing);

  const decompActors: PyramidActorEntry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const mush = createMushroomCluster(0.75);
    mush.position.set(Math.cos(a) * 6.35, 0.05, Math.sin(a) * 6.35);
    decomposerGroup.add(mush);
  }
  for (let i = 0; i < 3; i++) {
    const { group: crab, parts } = spawnTierAnimal('kepiting');
    crab.scale.setScalar(0.72);
    decomposerGroup.add(crab);
    decompActors.push({
      group: crab,
      parts,
      isOrbitingActor: true,
      orbitRadius: 6.35,
      orbitSpeed: 0.32,
      phase: (i / 3) * Math.PI * 2,
      baseY: 0.14,
      bobAmp: 0,
    });
  }
  tagEntity(decomposerGroup, tier0Entity);
  root.add(decomposerGroup);
  clickables.push(decomposerGroup);
  tiers.push({
    tierNumber: 0,
    group: decomposerGroup,
    baseY: 0.58,
    explodeOffset: -0.25,
    actors: decompActors,
  });

  // 4 Dissectible Pyramid Trophic Tiers (bottom = 1, apex = 4)
  const tierSpecs = [
    { tier: 1, bottomR: 5.2, topR: 3.9, height: 1.75, baseY: 0.65, explodeOffset: 0.0 },
    { tier: 2, bottomR: 3.85, topR: 2.65, height: 1.7, baseY: 2.48, explodeOffset: 1.25 },
    { tier: 3, bottomR: 2.6, topR: 1.45, height: 1.65, baseY: 4.26, explodeOffset: 2.55 },
    { tier: 4, bottomR: 1.4, topR: 0.12, height: 1.85, baseY: 6.0, explodeOffset: 3.95 },
  ];

  tierSpecs.forEach((spec) => {
    const data = PYRAMID_TIERS.find((t) => t.tier === spec.tier)!;
    const tierGroup = new THREE.Group();
    tierGroup.position.y = spec.baseY;

    const entity: SelectedEntity = {
      id: data.id,
      title: data.name,
      subtitle: `Energi: ${data.energyKcal} (${data.energyPercent})`,
      roleLabel: data.roleLabel,
      category: 'piramida',
      energyText: `${data.energyKcal} · ${data.energyPercent} energi awal`,
      diet: `Contoh organisme: ${data.examples.join(', ')}`,
      description: data.explanation,
      extraNote: data.energyTransferNote,
      ipaFact: data.ipaKeyPoint,
    };

    const color = new THREE.Color(data.colorHex);

    // Solid bevelled platform floor inside tier
    const floorMat = new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.55),
      roughness: 0.48,
      metalness: 0.22,
    });
    const floorPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.bottomR * 0.96, spec.bottomR * 1.0, 0.2, 4),
      floorMat,
    );
    floorPlate.rotation.y = Math.PI / 4;
    floorPlate.position.y = 0.1;
    floorPlate.receiveShadow = true;
    floorPlate.castShadow = true;
    tierGroup.add(floorPlate);

    // Translucent outer pyramid frustum shell (respecting software-WebGL safety: no expensive transmission pass)
    const shellGeo = new THREE.CylinderGeometry(spec.topR, spec.bottomR, spec.height, 4, 1, false);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: isSoftwareGl ? 0.2 : 0.85,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.rotation.y = Math.PI / 4;
    shell.position.y = spec.height / 2 + 0.12;
    shell.renderOrder = 2;
    tierGroup.add(shell);

    // Crisp architectural wireframe edges around the tier
    const edges = new THREE.EdgesGeometry(shellGeo);
    const edgeLine = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: color.clone().offsetHSL(0, 0.1, 0.2) }),
    );
    edgeLine.rotation.y = Math.PI / 4;
    edgeLine.position.y = spec.height / 2 + 0.12;
    tierGroup.add(edgeLine);

    // Front & Back crisp CanvasTexture Info Signboards
    const shortTitle =
      spec.tier === 1
        ? 'Trofik I · Produsen'
        : spec.tier === 2
          ? 'Trofik II · Konsumen I'
          : spec.tier === 3
            ? 'Trofik III · Konsumen II'
            : 'Trofik IV · Predator Puncak';
    const labelTex = createPyramidLabelTexture(
      shortTitle,
      `${data.energyKcal} (${data.energyPercent})`,
      data.colorHex,
      maxAnisotropy,
    );
    const signW = Math.max(1.85, spec.bottomR * 0.65);
    const signH = signW * 0.32;
    const signMat = new THREE.MeshBasicMaterial({ map: labelTex, transparent: true });
    const signDist = spec.bottomR * 0.72 + 0.18;

    [0, Math.PI].forEach((rotY) => {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
      sign.position.set(Math.sin(rotY) * signDist, 0.56, Math.cos(rotY) * signDist);
      sign.rotation.y = rotY;
      tierGroup.add(sign);
    });

    // Moving 3D animated characters living INSIDE / ON each tier!
    const tierActors: PyramidActorEntry[] = [];
    if (spec.tier === 1) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = 2.45 + (i % 2) * 0.55;
        const customFlora = customAssetStore.instantiateModel(
          i % 2 === 0 ? 'flora_sawah' : 'flora_hutan',
        );
        let plant: THREE.Group;
        if (customFlora) {
          if (customFlora.mixer) mixers.push(customFlora.mixer);
          plant = customFlora.group;
          plant.scale.setScalar(i % 2 === 0 ? 0.72 : 0.24);
        } else {
          plant = i % 2 === 0 ? createRiceClump(0.85, 0.65) : createTropicalTree(0.24, i);
        }
        plant.position.set(Math.cos(a) * rad, 0.2, Math.sin(a) * rad);
        tierGroup.add(plant);
        tierActors.push({
          group: plant,
          isOrbitingActor: false,
          orbitRadius: rad,
          orbitSpeed: 0.08,
          phase: a,
          baseY: 0.2,
          bobAmp: 0.03,
        });
      }
    } else if (spec.tier === 2) {
      const kinds: Array<'tikus' | 'rusa' | 'ikan_kecil'> = ['tikus', 'rusa', 'tikus', 'ikan_kecil'];
      kinds.forEach((k, idx) => {
        const { group: m, parts } = spawnTierAnimal(k);
        m.scale.setScalar(k === 'rusa' ? 0.52 : k === 'ikan_kecil' ? 0.85 : 0.95);
        tierGroup.add(m);
        tierActors.push({
          group: m,
          parts,
          isOrbitingActor: true,
          orbitRadius: 1.85,
          orbitSpeed: 0.65,
          phase: (idx / kinds.length) * Math.PI * 2,
          baseY: k === 'ikan_kecil' ? 0.52 : 0.2,
          bobAmp: k === 'ikan_kecil' ? 0.08 : 0,
        });
      });
    } else if (spec.tier === 3) {
      const kinds: Array<'ular' | 'katak' | 'rubah'> = ['ular', 'katak', 'rubah'];
      kinds.forEach((k, idx) => {
        const { group: m, parts } = spawnTierAnimal(k);
        m.scale.setScalar(k === 'rubah' ? 0.62 : 0.88);
        tierGroup.add(m);
        tierActors.push({
          group: m,
          parts,
          isOrbitingActor: true,
          orbitRadius: 1.15,
          orbitSpeed: 0.58,
          phase: (idx / kinds.length) * Math.PI * 2,
          baseY: 0.2,
          bobAmp: k === 'katak' ? 0.14 : 0,
        });
      });
    } else if (spec.tier === 4) {
      const { group: eagle, parts } = spawnTierAnimal('elang');
      eagle.scale.setScalar(0.88);
      tierGroup.add(eagle);
      tierActors.push({
        group: eagle,
        parts,
        isOrbitingActor: true,
        orbitRadius: 1.35,
        orbitSpeed: 0.95,
        phase: 0,
        baseY: 1.65,
        bobAmp: 0.18,
      });

      const { group: tiger, parts: tigerParts } = spawnTierAnimal('harimau');
      tiger.scale.setScalar(0.42);
      tierGroup.add(tiger);
      tierActors.push({
        group: tiger,
        parts: tigerParts,
        isOrbitingActor: true,
        orbitRadius: 0.45,
        orbitSpeed: 0.45,
        phase: Math.PI,
        baseY: 0.2,
        bobAmp: 0,
      });
    }

    tagEntity(tierGroup, entity);
    root.add(tierGroup);
    clickables.push(tierGroup);
    tiers.push({
      tierNumber: spec.tier,
      group: tierGroup,
      baseY: spec.baseY,
      explodeOffset: spec.explodeOffset,
      actors: tierActors,
    });
  });

  // Rising glowing energy particles demonstrating the 10% energy flow upward
  const orbGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.1,
  });
  for (let i = 0; i < 28; i++) {
    const orb = new THREE.Mesh(orbGeo, orbMat);
    root.add(orb);
    energyOrbs.push({
      mesh: orb,
      phase: i / 28,
      angle: (i * 1.37) % (Math.PI * 2),
      speed: 0.14 + (i % 4) * 0.025,
    });
  }

  // Sun energy source orbiting high-right of the pyramid
  const sunGroup = createSunOrb();
  sunGroup.position.set(8.5, 9.2, -5.5);
  sunGroup.scale.setScalar(0.75);
  tagEntity(sunGroup, {
    id: 'pyr_sun',
    title: 'Energi Cahaya Matahari',
    subtitle: 'Sumber Energi Utama Ekosistem',
    roleLabel: 'Komponen Abiotik',
    category: 'abiotik',
    energyText: '100% Sumber Awal Fotosintesis',
    description:
      'Matahari adalah sumber energi utama bagi seluruh kehidupan di Bumi. Tumbuhan hijau (Produsen) menangkap cahaya matahari untuk membuat makanan yang kemudian mengalir ke seluruh piramida makanan.',
    ipaFact: 'Energi mengalir satu arah dari Matahari → Produsen → Konsumen I → Konsumen II → Konsumen III.',
  });
  root.add(sunGroup);
  clickables.push(sunGroup);

  return { root, tiers, energyOrbs, sunGroup, clickables, mixers };
}

export function updateInteractiveFoodPyramid(
  rig: PyramidSceneRig,
  t: number,
  dt: number,
  targetExplode: number,
  showEnergyFlow: boolean,
  currentExplodeRef: { value: number },
): void {
  // Smooth exponential damping for exploded-view dissection
  currentExplodeRef.value = THREE.MathUtils.damp(currentExplodeRef.value, targetExplode, 5.5, dt);
  const exp = currentExplodeRef.value;

  rig.tiers.forEach((tier) => {
    const idleFloat = Math.sin(t * 1.25 + tier.tierNumber * 0.95) * (0.045 + exp * 0.035);
    const targetY = tier.baseY + tier.explodeOffset * exp + idleFloat;
    tier.group.position.y = targetY;
    tier.group.rotation.y = Math.sin(t * 0.42 + tier.tierNumber * 1.15) * 0.032;

    tier.actors.forEach((actor) => {
      const a = actor.phase + t * actor.orbitSpeed;
      if (actor.isOrbitingActor || actor.parts) {
        actor.group.position.x = Math.cos(a) * actor.orbitRadius;
        actor.group.position.z = Math.sin(a) * actor.orbitRadius;
        const bob = actor.bobAmp > 0 ? Math.abs(Math.sin(t * 3.5 + actor.phase)) * actor.bobAmp : 0;
        actor.group.position.y = actor.baseY + bob;
        actor.group.rotation.y = -a - Math.PI / 2;
        if (actor.parts) {
          animateAnimalParts(actor.parts, t + actor.phase, 1.0);
        }
      } else {
        actor.group.rotation.z = Math.sin(t * 1.8 + actor.phase) * 0.05;
      }
    });
  });

  // Update rising 10% energy transfer orbs (narrowing cone matching pyramid & shrinking scale as energy drops!)
  const maxHeight = 7.6 + 3.95 * exp;
  rig.energyOrbs.forEach((orb) => {
    orb.mesh.visible = showEnergyFlow;
    if (!showEnergyFlow) return;
    const progress = (orb.phase + t * orb.speed) % 1;
    const y = 0.8 + progress * maxHeight;
    const radius = THREE.MathUtils.lerp(4.7, 0.45, progress);
    const angle = orb.angle + t * 0.65;
    orb.mesh.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    // Shrink orb slightly as it climbs to visualize 10% energy retention!
    const s = THREE.MathUtils.lerp(1.3, 0.45, progress);
    orb.mesh.scale.setScalar(s);
  });

  rig.sunGroup.position.y = 9.2 + Math.sin(t * 1.15) * 0.24;
  rig.sunGroup.rotation.y = t * 0.28;
  rig.sunGroup.rotation.z = Math.sin(t * 0.65) * 0.08;
}
