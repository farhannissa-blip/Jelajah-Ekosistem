import * as THREE from 'three';
import { BiomeId, DisturbanceMode, SelectedEntity } from '../types/ecosystem';
import { createMushroomCluster } from './models/flora';
import {
  groundHeightAt,
  rainforestRiverSignedSide,
  sawahStreamCenterZ,
  sawahStreamHalfWidth,
} from './terrain';

export interface OvergrowthWeedRecord {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  stagger: number;
  swayPhase: number;
}

export interface OvergrowthMushroomRecord {
  group: THREE.Group;
  targetScale: number;
  stagger: number;
  pulsePhase: number;
}

export interface NoConsumerEffectsRig {
  biomeId: BiomeId;
  group: THREE.Group;
  overgrowthGroup: THREE.Group;
  overgrowthBlend: number;
  weedsMesh: THREE.InstancedMesh;
  weedsData: OvergrowthWeedRecord[];
  mushrooms: OvergrowthMushroomRecord[];
  litterPoints: THREE.Points;
  litterBasePos: Float32Array;
  litterSeeds: Float32Array;
  litterIsSpore: Uint8Array;
  litterMat: THREE.PointsMaterial;
  // Dramatic barren/drought/bleaching visual layer for "Tanpa Produsen" (produsen_rusak)
  droughtBlend: number;
  droughtPoints: THREE.Points;
  droughtBasePos: Float32Array;
  droughtSeeds: Float32Array;
  droughtMat: THREE.PointsMaterial;
  // Grazing-damage debris particles for "Tanpa Predator I" (herbivore explosion eating producers)
  grazeBlend: number;
  grazePoints: THREE.Points;
  grazeBasePos: Float32Array;
  grazeSeeds: Float32Array;
  grazeMat: THREE.PointsMaterial;
}

function makeRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a multi-blade wild weed / tangled undergrowth / tall algal frond clump geometry
 * with vertex colors tailored to each biome so uncontrolled overgrowth reads vividly in 3D.
 */
function buildOvergrowthClumpGeo(biomeId: BiomeId): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const isOcean = biomeId === 'laut';
  const isDesert = biomeId === 'gurun';
  const bladeCount = isOcean ? 9 : 13;
  const segs = 5;

  const baseCol = new THREE.Color(
    isOcean ? 0x1a5e3c : isDesert ? 0x4b642c : biomeId === 'sawah' ? 0x2f5f1e : 0x1e4a1f,
  );
  const midCol = new THREE.Color(
    isOcean ? 0x3b9d54 : isDesert ? 0x768b3b : biomeId === 'sawah' ? 0x629628 : 0x3f842b,
  );
  const tipCol = new THREE.Color(
    isOcean ? 0x86c959 : isDesert ? 0xa9a24c : biomeId === 'sawah' ? 0xb5b838 : 0x8db53c,
  );
  const tmpCol = new THREE.Color();

  let vOff = 0;
  for (let b = 0; b < bladeCount; b++) {
    const angle = b * 2.39996 + Math.sin(b * 2.7) * 0.28;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const perpX = -sinA;
    const perpZ = cosA;

    const ringR = 0.04 + (b % 3) * 0.065;
    const height = isOcean
      ? 1.35 + ((b * 29) % 9) * 0.16
      : isDesert
        ? 0.58 + ((b * 23) % 8) * 0.09
        : 0.92 + ((b * 31) % 9) * 0.11;
    const lean = isOcean
      ? 0.34 + ((b * 17) % 6) * 0.06
      : 0.42 + ((b * 19) % 7) * 0.085;
    const droop = isOcean ? 0.08 : lean * 0.44;
    const maxHW = isOcean ? 0.065 : 0.036 + (b % 3) * 0.008;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const wave = isOcean ? Math.sin(u * Math.PI * 2 + b) * 0.12 : 0;
      const radial = ringR + lean * Math.pow(u, 1.32) + wave;
      const y = 0.02 + height * u - droop * Math.pow(u, 2.3);
      const hw = maxHW * (1 - Math.pow(u, 1.55));
      const cx = cosA * radial;
      const cz = sinA * radial;

      if (u < 0.48) {
        tmpCol.copy(baseCol).lerp(midCol, u / 0.48);
      } else {
        tmpCol.copy(midCol).lerp(tipCol, (u - 0.48) / 0.52);
      }

      positions.push(cx - perpX * hw, y, cz - perpZ * hw);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      positions.push(cx + perpX * hw, y, cz + perpZ * hw);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);

      if (s < segs) {
        const r0 = vOff + s * 2;
        const r1 = r0 + 2;
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      }
    }
    vOff += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function isValidLandPoint(biomeId: BiomeId, x: number, z: number): boolean {
  if (biomeId === 'sawah') {
    const cz = sawahStreamCenterZ(x);
    const hw = sawahStreamHalfWidth(x);
    return Math.abs(z - cz) > hw + 0.55;
  }
  if (biomeId === 'hutan') {
    return Math.abs(rainforestRiverSignedSide(x, z)) > 2.8 && groundHeightAt('hutan', x, z) > 0.04;
  }
  if (biomeId === 'gurun') {
    return Math.hypot(x - 3.2, z - 2.0) > 4.4;
  }
  return true;
}

/**
 * Builds hidden-until-triggered 3D ecosystem imbalance effects across all 5 biomes:
 * 1. "Tanpa Konsumen I" (konsumen_hilang): uncontrolled wild producer overgrowth, booming mushrooms, falling litter/spores/algal bloom
 * 2. "Tanpa Produsen" (produsen_rusak): swirling dry drought dust / volcanic ash / bleached marine sediment haze
 * 3. "Tanpa Predator I" (predator_menengah_turun): fluttering chewed-leaf & crop-damage debris particles during herbivore explosion
 */
export function buildNoConsumerEffects(opts: {
  biomeId: BiomeId;
  lowPower: boolean;
  decompEntity: SelectedEntity;
  tagClickable: (obj: THREE.Object3D, entity: SelectedEntity) => void;
}): NoConsumerEffectsRig {
  const { biomeId, lowPower, decompEntity, tagClickable } = opts;
  const group = new THREE.Group();
  const overgrowthGroup = new THREE.Group();
  overgrowthGroup.visible = false;
  group.add(overgrowthGroup);

  const rand = makeRand(4051 + biomeId.charCodeAt(0) * 131);
  const isOcean = biomeId === 'laut';

  // 1. Overgrowth Wild Weeds / Undergrowth / Algal Bloom Fronds (InstancedMesh)
  const targetWeeds = lowPower ? 64 : 104;
  const weedsData: OvergrowthWeedRecord[] = [];
  for (let attempt = 0; attempt < targetWeeds * 5 && weedsData.length < targetWeeds; attempt++) {
    let x: number;
    let z: number;
    if (biomeId === 'gurun') {
      const ang = rand() * Math.PI * 2;
      const rad = 4.6 + rand() * 8.5;
      x = 3.2 + Math.cos(ang) * rad;
      z = 2.0 + Math.sin(ang) * rad;
    } else {
      const ang = rand() * Math.PI * 2;
      const rad = 1.6 + Math.sqrt(rand()) * 13.8;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    }

    if (!isValidLandPoint(biomeId, x, z)) continue;
    const y = groundHeightAt(biomeId, x, z);

    weedsData.push({
      x,
      y,
      z,
      rotY: rand() * Math.PI * 2,
      scale: 0.85 + rand() * 0.72,
      stagger: rand() * 0.42,
      swayPhase: rand() * Math.PI * 2,
    });
  }

  const weedGeo = buildOvergrowthClumpGeo(biomeId);
  const weedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: isOcean ? 0.52 : 0.8,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const weedsMesh = new THREE.InstancedMesh(weedGeo, weedMat, Math.max(1, weedsData.length));
  weedsMesh.castShadow = false;
  weedsMesh.receiveShadow = true;

  const initDummy = new THREE.Object3D();
  const tintCol = new THREE.Color();
  const palettes: Record<BiomeId, number[]> = {
    sawah: [0xcbe896, 0xdce68a, 0xb6df8c, 0xe3dc84],
    hutan: [0xb4de90, 0xcce38e, 0xa2d48a, 0xd8d786],
    laut: [0x9be884, 0x82d67c, 0xb6e878, 0x6ec97a],
    pegunungan: [0xc0de94, 0xd5de90, 0xaccf8c, 0xded388],
    gurun: [0xd2d88e, 0xc8c87a, 0xbfcf84, 0xdcd088],
  };
  const pal = palettes[biomeId];

  for (let i = 0; i < weedsData.length; i++) {
    const w = weedsData[i];
    initDummy.position.set(w.x, w.y - 0.04, w.z);
    initDummy.rotation.set(0, w.rotY, 0);
    initDummy.scale.setScalar(0.001);
    initDummy.updateMatrix();
    weedsMesh.setMatrixAt(i, initDummy.matrix);

    tintCol.setHex(pal[i % pal.length]);
    tintCol.offsetHSL((rand() - 0.5) * 0.025, 0, (rand() - 0.5) * 0.07);
    weedsMesh.setColorAt(i, tintCol);
  }
  weedsMesh.instanceMatrix.needsUpdate = true;
  if (weedsMesh.instanceColor) weedsMesh.instanceColor.needsUpdate = true;
  overgrowthGroup.add(weedsMesh);

  // 2. Dynamic Decomposer Mushroom Surge (popping up on litter-covered ground)
  const mushrooms: OvergrowthMushroomRecord[] = [];
  const targetMushrooms = lowPower ? 9 : 15;
  for (let attempt = 0; attempt < targetMushrooms * 5 && mushrooms.length < targetMushrooms; attempt++) {
    const ang = rand() * Math.PI * 2;
    const rad = 2.2 + rand() * 10.2;
    const mx = Math.cos(ang) * rad;
    const mz = Math.sin(ang) * rad;
    if (!isValidLandPoint(biomeId, mx, mz)) continue;

    const my = groundHeightAt(biomeId, mx, mz);
    const mush = createMushroomCluster(1.0);
    mush.position.set(mx, my - 0.02, mz);
    mush.rotation.y = rand() * Math.PI * 2;
    mush.scale.setScalar(0.001);
    tagClickable(mush, decompEntity);
    overgrowthGroup.add(mush);

    mushrooms.push({
      group: mush,
      targetScale: 1.05 + rand() * 0.65,
      stagger: 0.15 + rand() * 0.45,
      pulsePhase: rand() * Math.PI * 2,
    });
  }

  // 3. Falling Organic Litter, Decomposer Spores, & Underwater Algal Bloom Cloud (Tanpa Konsumen I)
  const pCount = lowPower ? 80 : 140;
  const litterBasePos = new Float32Array(pCount * 3);
  const litterPos = new Float32Array(pCount * 3);
  const litterColors = new Float32Array(pCount * 3);
  const litterSeeds = new Float32Array(pCount);
  const litterIsSpore = new Uint8Array(pCount);

  const leafColA = new THREE.Color(isOcean ? 0x4ade80 : 0xd9c24c);
  const leafColB = new THREE.Color(isOcean ? 0x84cc16 : 0xb8893a);
  const sporeCol = new THREE.Color(isOcean ? 0x2dd4bf : 0xc084fc);
  const tmpC = new THREE.Color();

  for (let i = 0; i < pCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 14.5;
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    const gy = groundHeightAt(biomeId, px, pz);
    const isSpore = i % 3 === 0 ? 1 : 0;
    const py = isOcean
      ? gy + 0.6 + rand() * 6.5
      : isSpore
        ? gy + 0.25 + rand() * 1.9
        : gy + 1.2 + rand() * 5.2;

    litterBasePos[i * 3] = px;
    litterBasePos[i * 3 + 1] = py;
    litterBasePos[i * 3 + 2] = pz;
    litterPos[i * 3] = px;
    litterPos[i * 3 + 1] = py;
    litterPos[i * 3 + 2] = pz;
    litterSeeds[i] = rand() * Math.PI * 2;
    litterIsSpore[i] = isSpore;

    if (isSpore) {
      tmpC.copy(sporeCol);
    } else {
      tmpC.copy(leafColA).lerp(leafColB, rand());
    }
    litterColors[i * 3] = tmpC.r;
    litterColors[i * 3 + 1] = tmpC.g;
    litterColors[i * 3 + 2] = tmpC.b;
  }

  const litterGeo = new THREE.BufferGeometry();
  litterGeo.setAttribute('position', new THREE.BufferAttribute(litterPos, 3));
  litterGeo.setAttribute('color', new THREE.BufferAttribute(litterColors, 3));
  const litterMat = new THREE.PointsMaterial({
    size: isOcean ? 0.22 : 0.16,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const litterPoints = new THREE.Points(litterGeo, litterMat);
  overgrowthGroup.add(litterPoints);

  // 4. Dramatic Barren / Drought Dust / Ash / Bleached Sediment Layer ("Tanpa Produsen")
  const dCount = lowPower ? 85 : 150;
  const droughtBasePos = new Float32Array(dCount * 3);
  const droughtPos = new Float32Array(dCount * 3);
  const droughtCols = new Float32Array(dCount * 3);
  const droughtSeeds = new Float32Array(dCount);

  const dustA = new THREE.Color(
    isOcean ? 0xcbd5e1 : biomeId === 'pegunungan' ? 0x9ca3af : biomeId === 'hutan' ? 0xa16207 : 0xb48a5a,
  );
  const dustB = new THREE.Color(
    isOcean ? 0x94a3b8 : biomeId === 'pegunungan' ? 0x64748b : biomeId === 'hutan' ? 0x57534e : 0x8c6239,
  );
  for (let i = 0; i < dCount; i++) {
    const px = (rand() - 0.5) * 30;
    const pz = (rand() - 0.5) * 30;
    const py = groundHeightAt(biomeId, px, pz) + 0.35 + rand() * 5.4;
    droughtBasePos[i * 3] = px;
    droughtBasePos[i * 3 + 1] = py;
    droughtBasePos[i * 3 + 2] = pz;
    droughtPos[i * 3] = px;
    droughtPos[i * 3 + 1] = py;
    droughtPos[i * 3 + 2] = pz;
    droughtSeeds[i] = rand() * Math.PI * 2;

    tmpC.copy(dustA).lerp(dustB, rand());
    droughtCols[i * 3] = tmpC.r;
    droughtCols[i * 3 + 1] = tmpC.g;
    droughtCols[i * 3 + 2] = tmpC.b;
  }

  const droughtGeo = new THREE.BufferGeometry();
  droughtGeo.setAttribute('position', new THREE.BufferAttribute(droughtPos, 3));
  droughtGeo.setAttribute('color', new THREE.BufferAttribute(droughtCols, 3));
  const droughtMat = new THREE.PointsMaterial({
    size: isOcean ? 0.2 : 0.19,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const droughtPoints = new THREE.Points(droughtGeo, droughtMat);
  droughtPoints.visible = false;
  group.add(droughtPoints);

  // 5. Chewed Leaf / Crop Damage Debris Cloud ("Tanpa Predator I" herbivore explosion)
  const gCount = lowPower ? 55 : 95;
  const grazeBasePos = new Float32Array(gCount * 3);
  const grazePos = new Float32Array(gCount * 3);
  const grazeSeeds = new Float32Array(gCount);
  for (let i = 0; i < gCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 1.5 + rand() * 12.5;
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    const py = groundHeightAt(biomeId, px, pz) + 0.4 + rand() * 2.2;
    grazeBasePos[i * 3] = px;
    grazeBasePos[i * 3 + 1] = py;
    grazeBasePos[i * 3 + 2] = pz;
    grazePos[i * 3] = px;
    grazePos[i * 3 + 1] = py;
    grazePos[i * 3 + 2] = pz;
    grazeSeeds[i] = rand() * Math.PI * 2;
  }
  const grazeGeo = new THREE.BufferGeometry();
  grazeGeo.setAttribute('position', new THREE.BufferAttribute(grazePos, 3));
  const grazeMat = new THREE.PointsMaterial({
    color: isOcean ? 0x6ee7b7 : 0xca8a04,
    size: 0.14,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const grazePoints = new THREE.Points(grazeGeo, grazeMat);
  grazePoints.visible = false;
  group.add(grazePoints);

  return {
    biomeId,
    group,
    overgrowthGroup,
    overgrowthBlend: 0,
    weedsMesh,
    weedsData,
    mushrooms,
    litterPoints,
    litterBasePos,
    litterSeeds,
    litterIsSpore,
    litterMat,
    droughtBlend: 0,
    droughtPoints,
    droughtBasePos,
    droughtSeeds,
    droughtMat,
    grazeBlend: 0,
    grazePoints,
    grazeBasePos,
    grazeSeeds,
    grazeMat,
  };
}

// Reusable scratch dummy for zero-GC InstancedMesh animation
const _weedDummy = new THREE.Object3D();

export function updateNoConsumerEffects(
  rig: NoConsumerEffectsRig,
  disturbance: DisturbanceMode,
  t: number,
  dt: number,
): void {
  const isNoConsumer1 = disturbance === 'konsumen_hilang';
  const isNoProducer = disturbance === 'produsen_rusak';
  const isNoPredator1 = disturbance === 'predator_menengah_turun';
  const isOcean = rig.biomeId === 'laut';

  // --- A. "Tanpa Konsumen I" (Wild Producer Overgrowth + Booming Mushrooms + Litter/Spores/Algal Bloom) ---
  rig.overgrowthBlend = THREE.MathUtils.damp(
    rig.overgrowthBlend,
    isNoConsumer1 ? 1 : 0,
    isNoConsumer1 ? 1.85 : 3.2,
    dt,
  );
  if (rig.overgrowthBlend < 0.005) {
    rig.overgrowthGroup.visible = false;
  } else {
    rig.overgrowthGroup.visible = true;
    const b = rig.overgrowthBlend;

    const weeds = rig.weedsData;
    for (let i = 0; i < weeds.length; i++) {
      const w = weeds[i];
      const localT = THREE.MathUtils.clamp((b - w.stagger) / (1 - w.stagger), 0, 1);
      const eased = localT * localT * (3 - 2 * localT);
      const pulse = 1 + Math.sin(t * 1.3 + w.swayPhase) * 0.045 * eased;
      const s = Math.max(0.001, w.scale * eased * pulse);

      const swayFreq = isOcean ? 1.45 : 1.15;
      const swayAmp = (isOcean ? 0.14 : 0.065) * eased;
      const swayZ = Math.sin(t * swayFreq + w.swayPhase + w.x * 0.2) * swayAmp;
      const swayX = Math.cos(t * (swayFreq * 0.8) + w.swayPhase + w.z * 0.2) * swayAmp * 0.65;

      _weedDummy.position.set(w.x, w.y - 0.04, w.z);
      _weedDummy.rotation.set(swayX, w.rotY, swayZ);
      _weedDummy.scale.set(s, s * (0.9 + 0.25 * eased), s);
      _weedDummy.updateMatrix();
      rig.weedsMesh.setMatrixAt(i, _weedDummy.matrix);
    }
    rig.weedsMesh.instanceMatrix.needsUpdate = true;

    const mushList = rig.mushrooms;
    for (let i = 0; i < mushList.length; i++) {
      const m = mushList[i];
      const localT = THREE.MathUtils.clamp((b - m.stagger) / (1 - m.stagger), 0, 1);
      const eased =
        localT <= 0
          ? 0
          : localT >= 1
            ? 1
            : 1 - Math.pow(1 - localT, 3) * Math.cos(localT * Math.PI * 1.2);
      const breathe = 1 + Math.sin(t * 2.0 + m.pulsePhase) * 0.045 * eased;
      const s = Math.max(0.001, m.targetScale * eased * breathe);
      m.group.scale.set(s, s * (0.95 + 0.1 * Math.sin(t * 2.0 + m.pulsePhase)), s);
    }

    rig.litterMat.opacity = (isOcean ? 0.72 : 0.78) * b;
    const posAttr = rig.litterPoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const base = rig.litterBasePos;
    const seeds = rig.litterSeeds;
    const isSporeArr = rig.litterIsSpore;

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const i3 = i * 3;
      const bx = base[i3];
      const by = base[i3 + 1];
      const bz = base[i3 + 2];

      if (isOcean) {
        arr[i3] = bx + Math.sin(t * 0.55 + s) * 1.15;
        arr[i3 + 1] = by + Math.cos(t * 0.42 + s * 1.4) * 0.55;
        arr[i3 + 2] = bz + Math.cos(t * 0.48 + s * 0.9) * 1.15;
      } else if (isSporeArr[i] === 1) {
        const cycle = ((t * 0.36 + s * 0.45) % 1 + 1) % 1;
        arr[i3] = bx + Math.sin(t * 0.9 + s) * 0.55;
        arr[i3 + 1] = by - 0.15 + cycle * 2.1;
        arr[i3 + 2] = bz + Math.cos(t * 0.85 + s * 1.2) * 0.55;
      } else {
        const fallCycle = ((t * 0.28 + s * 0.35) % 1 + 1) % 1;
        arr[i3] = bx + Math.sin(t * 1.1 + s) * 0.85;
        arr[i3 + 1] = Math.max(0.12, by + 2.4 - fallCycle * 4.6);
        arr[i3 + 2] = bz + Math.cos(t * 0.95 + s * 1.3) * 0.75;
      }
    }
    posAttr.needsUpdate = true;
  }

  // --- B. "Tanpa Produsen" (Swirling Dry Drought Dust / Ash / Bleached Sediment Haze) ---
  rig.droughtBlend = THREE.MathUtils.damp(
    rig.droughtBlend,
    isNoProducer ? 1 : 0,
    isNoProducer ? 2.2 : 3.5,
    dt,
  );
  if (rig.droughtBlend < 0.005) {
    rig.droughtPoints.visible = false;
  } else {
    rig.droughtPoints.visible = true;
    rig.droughtMat.opacity = 0.72 * rig.droughtBlend;
    const dAttr = rig.droughtPoints.geometry.attributes.position as THREE.BufferAttribute;
    const dArr = dAttr.array as Float32Array;
    const dBase = rig.droughtBasePos;
    const dSeeds = rig.droughtSeeds;
    for (let i = 0; i < dSeeds.length; i++) {
      const s = dSeeds[i];
      const i3 = i * 3;
      // Sweeping dry windstorm drift across barren landscape
      const driftX = ((dBase[i3] + t * (isOcean ? 0.65 : 2.3) + s * 3 + 15) % 30) - 15;
      dArr[i3] = driftX;
      dArr[i3 + 1] = dBase[i3 + 1] + Math.sin(t * 1.4 + s) * 0.45;
      dArr[i3 + 2] = dBase[i3 + 2] + Math.cos(t * 0.9 + s) * 0.85;
    }
    dAttr.needsUpdate = true;
  }

  // --- C. "Tanpa Predator I" (Herbivore Explosion Chewed-Leaf & Crop-Damage Debris) ---
  rig.grazeBlend = THREE.MathUtils.damp(
    rig.grazeBlend,
    isNoPredator1 ? 1 : 0,
    isNoPredator1 ? 2.4 : 3.5,
    dt,
  );
  if (rig.grazeBlend < 0.005) {
    rig.grazePoints.visible = false;
  } else {
    rig.grazePoints.visible = true;
    rig.grazeMat.opacity = 0.65 * rig.grazeBlend;
    const gAttr = rig.grazePoints.geometry.attributes.position as THREE.BufferAttribute;
    const gArr = gAttr.array as Float32Array;
    const gBase = rig.grazeBasePos;
    const gSeeds = rig.grazeSeeds;
    for (let i = 0; i < gSeeds.length; i++) {
      const s = gSeeds[i];
      const i3 = i * 3;
      const flutter = ((t * 0.52 + s * 0.4) % 1 + 1) % 1;
      gArr[i3] = gBase[i3] + Math.sin(t * 2.2 + s) * 0.65;
      gArr[i3 + 1] = Math.max(0.08, gBase[i3 + 1] + 0.8 - flutter * 1.8);
      gArr[i3 + 2] = gBase[i3 + 2] + Math.cos(t * 1.9 + s) * 0.65;
    }
    gAttr.needsUpdate = true;
  }
}
