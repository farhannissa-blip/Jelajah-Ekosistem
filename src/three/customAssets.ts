import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { AnimalModelType, BiomeId } from '../types/ecosystem';

export type FloraSlotId =
  | 'flora_hutan'
  | 'flora_sawah'
  | 'flora_pegunungan'
  | 'flora_gurun'
  | 'flora_laut_karang'
  | 'flora_laut_alga';

export type ModelSlotId = AnimalModelType | FloraSlotId;
export type GroundTextureSlotId = `tex_${BiomeId}`;

/**
 * ============================================================================
 * TEMPAT KONFIGURASI ASET .GLB & GAMBAR PERMANEN DI DALAM KODE
 * ============================================================================
 * 1. Masukkan file .glb atau gambar (.png/.jpg/.webp) ke folder: /public/models/
 * 2. Isi path-nya di bawah ini (contoh: harimau: '/models/harimau.glb').
 * 3. Jika dibiarkan kosong (''), aplikasi otomatis memakai model 3D bawaan.
 */
export const STATIC_CODE_GLB_PATHS: Partial<Record<ModelSlotId, string>> = {
  // --- Hewan / Karakter ---
  harimau: '/models/harimau.glb',
  rusa: '/models/rusa.glb',
  // ular: '/models/ular.glb',
  tikus: '/models/tikus_sawah.glb',
  // elang: '/models/elang.glb',
  katak: '/models/katak.glb',
  ikan_kecil: '/models/ikan_kecil1.glb',
  penyu: '/models/penyu.glb',
  hiu: '/models/hiu.glb',
  kepiting: '/models/kepiting.glb',
  // kambing: '/models/kambing.glb',
  // rubah: '/models/rubah.glb',
  unta: '/models/unta.glb',
  kalajengking: '/models/kalajengking.glb',

  // --- Flora / Tumbuhan ---
  flora_hutan: '/models/pohon_hutan.glb',
  // flora_sawah: '/models/padi.glb',
  // flora_pegunungan: '/models/pohon_pinus.glb',
  // flora_gurun: '/models/kaktus.glb',
  // flora_laut_karang: '/models/terumbu_karang.glb',
  // flora_laut_alga: '/models/rumput_laut.glb',
};

export const STATIC_CODE_GLB_VARIANTS: Partial<Record<ModelSlotId, string[]>> = {
  ikan_kecil: ['/models/ikan_kecil1.glb', '/models/ikan_kecil2.glb', '/models/ikan_kecil3.glb'],
};

export const STATIC_CODE_TEXTURE_PATHS: Partial<Record<GroundTextureSlotId, string>> = {
  // tex_hutan: '/models/tanah_hutan.jpg',
  // tex_laut: '/models/dasar_laut.jpg',
  // tex_sawah: '/models/tanah_sawah.jpg',
  // tex_pegunungan: '/models/tanah_pegunungan.jpg',
  // tex_gurun: '/models/pasir_gurun.jpg',
};

export interface AssetSlotMeta {
  id: ModelSlotId | GroundTextureSlotId;
  label: string;
  biomeHint: string;
  kind: 'animal' | 'flora' | 'texture';
  targetHeight: number;
  suggestedFile: string;
}

export const ASSET_SLOT_CATALOG: AssetSlotMeta[] = [
  // Animals
  { id: 'harimau', label: 'Harimau Sumatra', biomeHint: 'Hutan Tropis & Piramida', kind: 'animal', targetHeight: 1.85, suggestedFile: 'harimau.glb' },
  { id: 'rusa', label: 'Rusa Hutan', biomeHint: 'Hutan Tropis & Piramida', kind: 'animal', targetHeight: 1.95, suggestedFile: 'rusa.glb' },
  { id: 'ular', label: 'Ular (Piton / Sawah)', biomeHint: 'Hutan, Sawah & Piramida', kind: 'animal', targetHeight: 0.55, suggestedFile: 'ular.glb' },
  { id: 'tikus', label: 'Tikus Sawah', biomeHint: 'Sawah & Piramida', kind: 'animal', targetHeight: 0.68, suggestedFile: 'tikus_sawah.glb' },
  { id: 'elang', label: 'Burung Elang', biomeHint: 'Sawah, Pegunungan, Gurun & Piramida', kind: 'animal', targetHeight: 1.15, suggestedFile: 'elang.glb' },
  { id: 'katak', label: 'Katak Sawah', biomeHint: 'Sawah & Piramida', kind: 'animal', targetHeight: 0.42, suggestedFile: 'katak.glb' },
  { id: 'ikan_kecil', label: 'Ikan Karang Kecil', biomeHint: 'Laut & Piramida', kind: 'animal', targetHeight: 0.72, suggestedFile: 'ikan_kecil.glb' },
  { id: 'penyu', label: 'Penyu Laut', biomeHint: 'Ekosistem Laut', kind: 'animal', targetHeight: 0.95, suggestedFile: 'penyu.glb' },
  { id: 'hiu', label: 'Hiu Karang', biomeHint: 'Ekosistem Laut', kind: 'animal', targetHeight: 1.85, suggestedFile: 'hiu.glb' },
  { id: 'kepiting', label: 'Kepiting Pengurai', biomeHint: 'Laut & Piramida', kind: 'animal', targetHeight: 0.55, suggestedFile: 'kepiting.glb' },
  { id: 'kambing', label: 'Kambing Gunung', biomeHint: 'Pegunungan', kind: 'animal', targetHeight: 1.45, suggestedFile: 'kambing.glb' },
  { id: 'rubah', label: 'Rubah Gunung', biomeHint: 'Pegunungan & Piramida', kind: 'animal', targetHeight: 1.1, suggestedFile: 'rubah.glb' },
  { id: 'unta', label: 'Unta Gurun', biomeHint: 'Gurun Pasir', kind: 'animal', targetHeight: 2.15, suggestedFile: 'unta.glb' },
  { id: 'kalajengking', label: 'Kalajengking', biomeHint: 'Gurun Pasir', kind: 'animal', targetHeight: 0.78, suggestedFile: 'kalajengking.glb' },

  // Flora
  { id: 'flora_hutan', label: 'Pohon Hutan Tropis', biomeHint: 'Hutan Tropis', kind: 'flora', targetHeight: 5.8, suggestedFile: 'pohon_hutan.glb' },
  { id: 'flora_sawah', label: 'Tanaman Padi', biomeHint: 'Ekosistem Sawah', kind: 'flora', targetHeight: 1.45, suggestedFile: 'padi.glb' },
  { id: 'flora_pegunungan', label: 'Pohon Pinus', biomeHint: 'Pegunungan', kind: 'flora', targetHeight: 5.4, suggestedFile: 'pohon_pinus.glb' },
  { id: 'flora_gurun', label: 'Kaktus Saguaro', biomeHint: 'Gurun Pasir', kind: 'flora', targetHeight: 3.1, suggestedFile: 'kaktus.glb' },
  { id: 'flora_laut_karang', label: 'Terumbu Karang', biomeHint: 'Ekosistem Laut', kind: 'flora', targetHeight: 1.8, suggestedFile: 'terumbu_karang.glb' },
  { id: 'flora_laut_alga', label: 'Rumput Laut / Kelp', biomeHint: 'Ekosistem Laut', kind: 'flora', targetHeight: 2.4, suggestedFile: 'rumput_laut.glb' },

  // Ground Image Textures
  { id: 'tex_hutan', label: 'Tekstur Tanah Hutan', biomeHint: 'Gambar JPG/PNG/WebP', kind: 'texture', targetHeight: 1, suggestedFile: 'tanah_hutan.jpg' },
  { id: 'tex_laut', label: 'Tekstur Dasar Laut', biomeHint: 'Gambar JPG/PNG/WebP', kind: 'texture', targetHeight: 1, suggestedFile: 'dasar_laut.jpg' },
  { id: 'tex_sawah', label: 'Tekstur Tanah Sawah', biomeHint: 'Gambar JPG/PNG/WebP', kind: 'texture', targetHeight: 1, suggestedFile: 'tanah_sawah.jpg' },
  { id: 'tex_pegunungan', label: 'Tekstur Lereng Gunung', biomeHint: 'Gambar JPG/PNG/WebP', kind: 'texture', targetHeight: 1, suggestedFile: 'tanah_pegunungan.jpg' },
  { id: 'tex_gurun', label: 'Tekstur Pasir Gurun', biomeHint: 'Gambar JPG/PNG/WebP', kind: 'texture', targetHeight: 1, suggestedFile: 'pasir_gurun.jpg' },
];

export interface LoadedGlbEntry {
  slotId: ModelSlotId;
  fileName: string;
  template: THREE.Group;
  animations: THREE.AnimationClip[];
  scaleMultiplier: number;
  rotationYDeg: number;
}

export interface LoadedTextureEntry {
  slotId: GroundTextureSlotId;
  fileName: string;
  texture: THREE.Texture;
}

export interface CustomAssetSummary {
  models: Record<string, { fileName: string; scaleMultiplier: number; rotationYDeg: number; animCount: number }>;
  textures: Record<string, { fileName: string }>;
}

const TARGET_HEIGHT_MAP = new Map<string, number>(
  ASSET_SLOT_CATALOG.map((item) => [item.id, item.targetHeight]),
);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Automatically converts a static deer mesh (such as Sketchfab's rusa.glb) into a smooth
 * 6-bone SkinnedMesh with a 12-second looping AnimationClip:
 *  - Slow, calm 4-leg walking steps (langkah kaki perlahan)
 *  - Slow, occasional left & right head turns (menengok ke kanan dan ke kiri sesekali)
 */
function autoRigStaticDeerIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  let hasSkinned = false;
  rawScene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (hasSkinned || !targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  const srcGeo = mesh.geometry;
  const posAttr = srcGeo?.attributes?.position as THREE.BufferAttribute | undefined;
  if (!parent || !posAttr || posAttr.count < 100) return animations;

  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  if (!bb) return animations;

  const spanX = bb.max.x - bb.min.x;
  const spanY = bb.max.y - bb.min.y;
  const spanZ = bb.max.z - bb.min.z;
  // Detect Z-up mesh (rusa.glb has X=length, Y=width, Z=height)
  const isZUp = spanZ > spanY * 1.4 && spanX > spanY * 1.4;
  if (!isZUp) return animations;

  const zLegFull = bb.min.z + spanZ * 0.28;
  const zLegFade = bb.min.z + spanZ * 0.44;
  const zPivot = bb.min.z + spanZ * 0.405;
  const zKnee = bb.min.z + spanZ * 0.205;

  // Measure actual leg bounding midpoints & 4 leg centers
  let legMinX = Infinity;
  let legMaxX = -Infinity;
  let legMinY = Infinity;
  let legMaxY = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const z = posAttr.getZ(i);
    if (z <= zLegFade) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      if (x < legMinX) legMinX = x;
      if (x > legMaxX) legMaxX = x;
      if (y < legMinY) legMinY = y;
      if (y > legMaxY) legMaxY = y;
    }
  }
  const midX = (legMinX + legMaxX) * 0.5;
  const midY = (legMinY + legMaxY) * 0.5;

  const legSums = [
    { x: 0, y: 0, n: 0 }, // FL (+X, +Y)
    { x: 0, y: 0, n: 0 }, // FR (+X, -Y)
    { x: 0, y: 0, n: 0 }, // BL (-X, +Y)
    { x: 0, y: 0, n: 0 }, // BR (-X, -Y)
  ];
  let neckSumX = 0;
  let neckSumY = 0;
  let neckSumZ = 0;
  let neckCount = 0;
  let topSumX = 0;
  let topCount = 0;

  const zNeckMin = bb.min.z + spanZ * 0.55;
  const zNeckMax = bb.min.z + spanZ * 0.68;
  const zTopMin = bb.min.z + spanZ * 0.72;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (z <= zLegFade && Math.abs(x - midX) > spanX * 0.08) {
      const idx = (x >= midX ? 0 : 2) + (y >= midY ? 0 : 1);
      legSums[idx].x += x;
      legSums[idx].y += y;
      legSums[idx].n += 1;
    }
    if (z >= zTopMin) {
      topSumX += x;
      topCount += 1;
    }
  }

  const headSign = topCount > 0 && topSumX / topCount >= midX ? 1 : -1;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (z >= zNeckMin && z <= zNeckMax && (x - midX) * headSign > spanX * 0.18) {
      neckSumX += x;
      neckSumY += y;
      neckSumZ += z;
      neckCount += 1;
    }
  }

  const neckPivot =
    neckCount > 0
      ? new THREE.Vector3(neckSumX / neckCount, neckSumY / neckCount, neckSumZ / neckCount)
      : new THREE.Vector3(midX + headSign * spanX * 0.35, midY, bb.min.z + spanZ * 0.62);

  const legPivots = legSums.map((s, idx) => {
    if (s.n > 0) return new THREE.Vector3(s.x / s.n, s.y / s.n, zPivot);
    const sx = idx < 2 ? 1 : -1;
    const sy = idx % 2 === 0 ? 1 : -1;
    return new THREE.Vector3(midX + sx * spanX * 0.25, midY + sy * spanY * 0.2, zPivot);
  });

  // Build smooth 10-bone skin weights:
  // 0: Root/Torso, 1: NeckHead, 2..5: Upper Legs (FL,FR,BL,BR), 6..9: Lower Legs/Knees (FL,FR,BL,BR)
  const skinnedGeo = srcGeo.clone();
  const count = posAttr.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const neckZStart = neckPivot.z - spanZ * 0.085;
  const neckZFull = neckPivot.z + spanZ * 0.055;
  const neckXStart = midX + headSign * spanX * 0.22;
  const neckXFull = midX + headSign * spanX * 0.33;
  const kneeBand = spanZ * 0.048;

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);

    let b1 = 0;
    let w1 = 0;
    let b2 = 0;
    let w2 = 0;

    if (z > neckZStart && (x - midX) * headSign > spanX * 0.15) {
      const wz = smoothstep(neckZStart, neckZFull, z);
      const wx =
        headSign > 0
          ? smoothstep(neckXStart, neckXFull, x)
          : smoothstep(neckXStart, neckXFull, -x);
      const wAboveBack = smoothstep(bb.min.z + spanZ * 0.62, bb.min.z + spanZ * 0.67, z);
      b1 = 1;
      w1 = Math.max(wAboveBack, wz * wx);
    } else if (z < zLegFade) {
      const wz = 1 - smoothstep(zLegFull, zLegFade, z);
      const wMidGuard = smoothstep(spanX * 0.04, spanX * 0.12, Math.abs(x - midX));
      const wLegTotal = wz * wMidGuard;
      if (wLegTotal > 0.001) {
        const legIdx = (x >= midX ? 0 : 2) + (y >= midY ? 0 : 1);
        const lowerRatio = 1 - smoothstep(zKnee - kneeBand, zKnee + kneeBand, z);
        b1 = 2 + legIdx; // Upper leg
        w1 = wLegTotal * (1 - lowerRatio);
        b2 = 6 + legIdx; // Lower leg / knee
        w2 = wLegTotal * lowerRatio;
      }
    }

    const w0 = Math.max(0, 1 - w1 - w2);
    const i4 = i * 4;
    skinIndices[i4] = 0;
    skinIndices[i4 + 1] = b1;
    skinIndices[i4 + 2] = b2;
    skinIndices[i4 + 3] = 0;
    skinWeights[i4] = w0;
    skinWeights[i4 + 1] = w1;
    skinWeights[i4 + 2] = w2;
    skinWeights[i4 + 3] = 0;
  }

  skinnedGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  skinnedGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  // Soften overly metallic Sketchfab deer material so fur renders warm and natural
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  mats.forEach((mat) => {
    if (mat && 'metalness' in mat) {
      const std = mat as THREE.MeshStandardMaterial;
      std.metalness = Math.min(std.metalness, 0.1);
    }
  });

  const skinnedMesh = new THREE.SkinnedMesh(skinnedGeo, mesh.material);
  skinnedMesh.name = mesh.name;
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const rootBone = new THREE.Bone();
  rootBone.name = 'AutoRig_Root';
  rootBone.position.set(0, 0, 0);

  const neckBone = new THREE.Bone();
  neckBone.name = 'AutoRig_Neck';
  neckBone.position.copy(neckPivot);

  const legNames = ['AutoRig_LegFL', 'AutoRig_LegFR', 'AutoRig_LegBL', 'AutoRig_LegBR'];
  const kneeNames = ['AutoRig_KneeFL', 'AutoRig_KneeFR', 'AutoRig_KneeBL', 'AutoRig_KneeBR'];
  const kneeOffsetZ = zKnee - zPivot;

  const legBones: THREE.Bone[] = [];
  const kneeBones: THREE.Bone[] = [];
  legPivots.forEach((piv, idx) => {
    const upper = new THREE.Bone();
    upper.name = legNames[idx];
    upper.position.copy(piv);

    const lower = new THREE.Bone();
    lower.name = kneeNames[idx];
    lower.position.set(0, 0, kneeOffsetZ);
    upper.add(lower);

    legBones.push(upper);
    kneeBones.push(lower);
  });

  rootBone.add(neckBone, ...legBones);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([rootBone, neckBone, ...legBones, ...kneeBones]);
  skinnedMesh.bind(skeleton);

  // Build TWO biomechanically synchronized clips for the 10-bone deer rig:
  //  1) 'WalkBrisk' (10s, 7 brisk synchronized diagonal strides -> ~0.95 m/s) + slow occasional glances
  //  2) 'RunCanter' (0.72s rotary bounding gallop -> ~2.25 m/s) for energetic running variation
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'ZYX');

  const computeHeadYaw = (sec: number): number => {
    // 0..1.8s forward -> 1.8..3.1s look right -> 3.1..4.1s pause -> 4.1..5.2s forward
    // 5.2..6.6s forward -> 6.6..7.9s look left -> 7.9..8.8s pause -> 8.8..10.0s forward
    const maxAngle = 0.52;
    if (sec < 1.8) return 0;
    if (sec < 3.1) return -maxAngle * smoothstep(1.8, 3.1, sec);
    if (sec < 4.1) return -maxAngle;
    if (sec < 5.2) return -maxAngle * (1 - smoothstep(4.1, 5.2, sec));
    if (sec < 6.6) return 0;
    if (sec < 7.9) return maxAngle * smoothstep(6.6, 7.9, sec);
    if (sec < 8.8) return maxAngle;
    return maxAngle * (1 - smoothstep(8.8, 10.0, sec));
  };

  /**
   * Evaluates one leg's brisk synchronized walk/trot cycle (wide 53 deg total sweep + crisp knee fold).
   */
  const evaluateBriskLeg = (cycleU: number, isFront: boolean): { upper: number; knee: number } => {
    const u = ((cycleU % 1) + 1) % 1;
    const stanceEnd = 0.52;
    const forwardReach = isFront ? -0.49 : -0.46;
    const rearPush = isFront ? 0.44 : 0.48;

    if (u < stanceEnd) {
      const p = u / stanceEnd;
      const upper = forwardReach + (rearPush - forwardReach) * p;
      const strikeFlex = Math.sin(Math.min(1, p / 0.25) * Math.PI) * (isFront ? 0.09 : 0.12);
      const pushFlex = p > 0.76 ? smoothstep(0.76, 1.0, p) * (isFront ? 0.2 : 0.16) : 0;
      return { upper, knee: strikeFlex + pushFlex };
    }

    const q = (u - stanceEnd) / (1 - stanceEnd);
    const eased = smoothstep(0, 1, q);
    const reachLift = -Math.sin(q * Math.PI) * 0.06;
    const upper = rearPush + (forwardReach - rearPush) * eased + reachLift;

    const swingArc = Math.sin(Math.pow(q, 0.82) * Math.PI);
    const knee = isFront ? 0.2 * (1 - q) + swingArc * 0.68 : 0.16 * (1 - q) + swingArc * 0.54;
    return { upper, knee };
  };

  // --- CLIP 1: WalkBrisk (10s, 7 brisk synchronized diagonal strides) ---
  const walkDuration = 10;
  const walkSteps = 100;
  const walkCycles = 7; // ~1.43s per brisk wide stride -> exact zero-slip speed ~0.95 m/s
  const walkTimes: number[] = [];
  const walkRootPos: number[] = [];
  const walkRootQuat: number[] = [];
  const walkNeckQuat: number[] = [];
  const walkLegQuat: number[][] = [[], [], [], []];
  const walkKneeQuat: number[][] = [[], [], [], []];

  // Crisp synchronized diagonal walk/trot pairing: (FL + BR) alternating cleanly with (FR + BL)
  const walkOffsets = [0.0, 0.5, 0.56, 0.06]; // [FL, FR, BL, BR]

  for (let s = 0; s <= walkSteps; s++) {
    const sec = (s / walkSteps) * walkDuration;
    walkTimes.push(sec);

    const cycleProgress = (sec / walkDuration) * walkCycles;
    const walkRad = cycleProgress * Math.PI * 2;

    const bobZ = Math.sin(walkRad * 2) * (spanZ * 0.012) + spanZ * 0.008;
    const swayY = Math.sin(walkRad) * (spanY * 0.02);
    walkRootPos.push(0, swayY, bobZ);

    const bodyRollX = Math.cos(walkRad) * 0.036;
    const bodyPitchY = Math.sin(walkRad * 2 - 0.4) * 0.028;
    tmpEuler.set(bodyRollX, bodyPitchY, 0, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    const headYaw = computeHeadYaw(sec);
    const headPitch = Math.sin(walkRad * 2 + 0.5) * 0.048;
    const headRoll = headYaw * 0.1 - bodyRollX * 0.55;
    tmpEuler.set(headRoll, headPitch, headYaw, 'ZYX');
    tmpQuat.setFromEuler(tmpEuler);
    walkNeckQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      const { upper, knee } = evaluateBriskLeg(cycleProgress + walkOffsets[l], l < 2);
      tmpEuler.set(0, upper, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      walkLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, knee, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      walkKneeQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const walkClip = new THREE.AnimationClip('WalkBrisk', walkDuration, [
    new THREE.VectorKeyframeTrack('AutoRig_Root.position', walkTimes, walkRootPos),
    new THREE.QuaternionKeyframeTrack('AutoRig_Root.quaternion', walkTimes, walkRootQuat),
    new THREE.QuaternionKeyframeTrack('AutoRig_Neck.quaternion', walkTimes, walkNeckQuat),
    ...legNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, walkTimes, walkLegQuat[idx]),
    ),
    ...kneeNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, walkTimes, walkKneeQuat[idx]),
    ),
  ]);

  // --- CLIP 2: RunCanter (0.72s energetic bounding deer run / canter -> ~2.25 m/s) ---
  const evaluateRunLeg = (cycleU: number, isFront: boolean): { upper: number; knee: number } => {
    const u = ((cycleU % 1) + 1) % 1;
    const stanceEnd = 0.42;
    const forwardReach = isFront ? -0.68 : -0.62;
    const rearPush = isFront ? 0.56 : 0.64;

    if (u < stanceEnd) {
      const p = u / stanceEnd;
      const upper = forwardReach + (rearPush - forwardReach) * p;
      const strikeFlex = Math.sin(Math.min(1, p / 0.35) * Math.PI) * (isFront ? 0.14 : 0.18);
      const pushFlex = p > 0.72 ? smoothstep(0.72, 1.0, p) * (isFront ? 0.28 : 0.24) : 0;
      return { upper, knee: strikeFlex + pushFlex };
    }

    const q = (u - stanceEnd) / (1 - stanceEnd);
    const eased = smoothstep(0, 1, q);
    const reachLift = -Math.sin(q * Math.PI) * 0.08;
    const upper = rearPush + (forwardReach - rearPush) * eased + reachLift;

    const swingArc = Math.sin(Math.pow(q, 0.78) * Math.PI);
    const knee = isFront ? 0.28 * (1 - q) + swingArc * 0.94 : 0.24 * (1 - q) + swingArc * 0.72;
    return { upper, knee };
  };

  const runDuration = 0.72;
  const runSteps = 24;
  const runTimes: number[] = [];
  const runRootPos: number[] = [];
  const runRootQuat: number[] = [];
  const runNeckQuat: number[] = [];
  const runLegQuat: number[][] = [[], [], [], []];
  const runKneeQuat: number[][] = [[], [], [], []];

  // Rotary gallop/canter offsets: front pair leads (FL 0.00, FR 0.11), hind pair drives (BL 0.48, BR 0.59)
  const runOffsets = [0.0, 0.11, 0.48, 0.59];

  for (let s = 0; s <= runSteps; s++) {
    const sec = (s / runSteps) * runDuration;
    runTimes.push(sec);

    const u = s / runSteps;
    const rad = u * Math.PI * 2;

    // Graceful bounding suspension arc
    const boundLift = Math.max(0, Math.sin(rad - 0.5)) * (spanZ * 0.044) + spanZ * 0.012;
    const runSway = Math.sin(rad) * (spanY * 0.018);
    runRootPos.push(0, runSway, boundLift);

    // Dynamic deer gallop pitch (front lifts during reach, hind drives forward)
    const gallopPitch = Math.sin(rad + 0.35) * 0.105;
    const gallopRoll = Math.cos(rad) * 0.025;
    tmpEuler.set(gallopRoll, gallopPitch, 0, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    runRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Focused forward head stretch with counter-stabilizing pitch while running
    const runNeckPitch = -gallopPitch * 0.75 + 0.09;
    tmpEuler.set(0, runNeckPitch, 0, 'ZYX');
    tmpQuat.setFromEuler(tmpEuler);
    runNeckQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      const { upper, knee } = evaluateRunLeg(u + runOffsets[l], l < 2);
      tmpEuler.set(0, upper, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      runLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, knee, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      runKneeQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const runClip = new THREE.AnimationClip('RunCanter', runDuration, [
    new THREE.VectorKeyframeTrack('AutoRig_Root.position', runTimes, runRootPos),
    new THREE.QuaternionKeyframeTrack('AutoRig_Root.quaternion', runTimes, runRootQuat),
    new THREE.QuaternionKeyframeTrack('AutoRig_Neck.quaternion', runTimes, runNeckQuat),
    ...legNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, runTimes, runLegQuat[idx]),
    ),
    ...kneeNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, runTimes, runKneeQuat[idx]),
    ),
  ]);

  // --- CLIP 3: IdleAlert (6.4s upright alert stance: subtle breathing, focused ear/head scan, slight weight shift) ---
  const idleDuration = 6.4;
  const idleSteps = 48;
  const idleTimes: number[] = [];
  const idleRootPos: number[] = [];
  const idleRootQuat: number[] = [];
  const idleNeckQuat: number[] = [];
  const idleLegQuat: number[][] = [[], [], [], []];
  const idleKneeQuat: number[][] = [[], [], [], []];

  for (let s = 0; s <= idleSteps; s++) {
    const sec = (s / idleSteps) * idleDuration;
    const u = s / idleSteps;
    const rad = u * Math.PI * 2;
    idleTimes.push(sec);

    const breatheZ = Math.sin(rad * 2) * (spanZ * 0.0055);
    const weightShiftY = Math.sin(rad) * (spanY * 0.012);
    idleRootPos.push(0, weightShiftY, breatheZ);

    tmpEuler.set(Math.sin(rad) * 0.014, Math.sin(rad * 2) * 0.012, 0, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Alert upright head scanning left -> hold -> right -> center
    let alertYaw = 0;
    if (sec < 1.3) alertYaw = 0.42 * smoothstep(0.15, 1.25, sec);
    else if (sec < 2.5) alertYaw = 0.42;
    else if (sec < 4.0) alertYaw = THREE.MathUtils.lerp(0.42, -0.38, smoothstep(2.5, 4.0, sec));
    else if (sec < 5.1) alertYaw = -0.38;
    else alertYaw = -0.38 * (1 - smoothstep(5.1, 6.25, sec));

    // Slightly raised alert neck posture (-Y pitch raises head on Z-up +X-forward deer)
    const alertPitch = -0.14 * headSign + Math.sin(rad * 2) * 0.024;
    tmpEuler.set(alertYaw * 0.08, alertPitch, alertYaw, 'ZYX');
    tmpQuat.setFromEuler(tmpEuler);
    idleNeckQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      const stanceTilt = (l === 0 ? 0.04 : l === 1 ? -0.03 : l === 2 ? -0.02 : 0.03) + Math.sin(rad + l) * 0.012;
      tmpEuler.set(0, stanceTilt, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      idleLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, 0.04 + Math.max(0, Math.sin(rad + l * 1.4)) * 0.025, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      idleKneeQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const idleClip = new THREE.AnimationClip('IdleAlert', idleDuration, [
    new THREE.VectorKeyframeTrack('AutoRig_Root.position', idleTimes, idleRootPos),
    new THREE.QuaternionKeyframeTrack('AutoRig_Root.quaternion', idleTimes, idleRootQuat),
    new THREE.QuaternionKeyframeTrack('AutoRig_Neck.quaternion', idleTimes, idleNeckQuat),
    ...legNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, idleTimes, idleLegQuat[idx]),
    ),
    ...kneeNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, idleTimes, idleKneeQuat[idx]),
    ),
  ]);

  // --- CLIP 4: Graze (8.5s natural grazing: lowers head smoothly, nibbles grass, light step shift, brief head-up scan) ---
  const grazeDuration = 8.5;
  const grazeSteps = 68;
  const grazeTimes: number[] = [];
  const grazeRootPos: number[] = [];
  const grazeRootQuat: number[] = [];
  const grazeNeckQuat: number[] = [];
  const grazeLegQuat: number[][] = [[], [], [], []];
  const grazeKneeQuat: number[][] = [[], [], [], []];

  for (let s = 0; s <= grazeSteps; s++) {
    const sec = (s / grazeSteps) * grazeDuration;
    const u = s / grazeSteps;
    const rad = u * Math.PI * 2;
    grazeTimes.push(sec);

    // Lower head smoothly (0..1.4s), nibble grass (1.4..5.6s), lift briefly to scan (5.6..7.2s), lower back (7.2..8.5s)
    let grazeDepth = 0;
    if (sec < 1.35) grazeDepth = smoothstep(0.0, 1.35, sec);
    else if (sec < 5.5) grazeDepth = 1.0;
    else if (sec < 6.45) grazeDepth = 1.0 - smoothstep(5.5, 6.45, sec) * 0.85;
    else if (sec < 7.35) grazeDepth = 0.15;
    else grazeDepth = 0.15 + smoothstep(7.35, 8.5, sec) * 0.85;

    // Gentle front shoulder dip while reaching down to forest grass
    const bodyDipZ = -grazeDepth * (spanZ * 0.032) + Math.sin(rad * 3) * (spanZ * 0.004);
    const bodyShiftY = Math.sin(rad) * (spanY * 0.015);
    grazeRootPos.push(0, bodyShiftY, bodyDipZ);

    const bodyPitch = grazeDepth * 0.11 * headSign;
    const bodyRoll = Math.sin(rad) * 0.018;
    tmpEuler.set(bodyRoll, bodyPitch, 0, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    grazeRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Subtle chewing/nibbling micro-head bob & grass-patch lateral sweep while grazing, or glance during scan
    const nibblePhase = sec * 5.2;
    const isGrazingLow = grazeDepth > 0.72;
    const nibblePitch = isGrazingLow ? Math.sin(nibblePhase) * 0.048 + Math.sin(nibblePhase * 0.45) * 0.03 : 0;
    const grazeYaw = isGrazingLow
      ? Math.sin(sec * 1.15) * 0.22
      : Math.sin((sec - 5.5) * 2.1) * 0.36;
    const neckDownPitch = grazeDepth * 0.84 * headSign + nibblePitch;
    tmpEuler.set(grazeYaw * 0.08, neckDownPitch, grazeYaw, 'ZYX');
    tmpQuat.setFromEuler(tmpEuler);
    grazeNeckQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Subtle natural front-leg stance adjustment (one front leg slightly forward for balance while grazing)
    const stepShift = smoothstep(3.2, 4.1, sec) * (1 - smoothstep(4.2, 5.1, sec));
    for (let l = 0; l < 4; l++) {
      let upper = 0;
      let knee = 0.04;
      if (l === 0) {
        upper = -0.18 * grazeDepth - stepShift * 0.12;
        knee = 0.05 + stepShift * 0.22;
      } else if (l === 1) {
        upper = 0.12 * grazeDepth;
        knee = 0.06;
      } else if (l === 2) {
        upper = 0.05 * grazeDepth;
        knee = 0.04;
      } else {
        upper = -0.04 * grazeDepth;
        knee = 0.04;
      }
      tmpEuler.set(0, upper, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      grazeLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, knee, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      grazeKneeQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const grazeClip = new THREE.AnimationClip('Graze', grazeDuration, [
    new THREE.VectorKeyframeTrack('AutoRig_Root.position', grazeTimes, grazeRootPos),
    new THREE.QuaternionKeyframeTrack('AutoRig_Root.quaternion', grazeTimes, grazeRootQuat),
    new THREE.QuaternionKeyframeTrack('AutoRig_Neck.quaternion', grazeTimes, grazeNeckQuat),
    ...legNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, grazeTimes, grazeLegQuat[idx]),
    ),
    ...kneeNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, grazeTimes, grazeKneeQuat[idx]),
    ),
  ]);

  // --- CLIP 5: Rest (7.2s calm relaxed resting stand with soft head droop & gentle breathing) ---
  const restDuration = 7.2;
  const restSteps = 36;
  const restTimes: number[] = [];
  const restRootPos: number[] = [];
  const restRootQuat: number[] = [];
  const restNeckQuat: number[] = [];
  const restLegQuat: number[][] = [[], [], [], []];
  const restKneeQuat: number[][] = [[], [], [], []];

  for (let s = 0; s <= restSteps; s++) {
    const sec = (s / restSteps) * restDuration;
    const rad = (s / restSteps) * Math.PI * 2;
    restTimes.push(sec);

    restRootPos.push(0, Math.sin(rad) * (spanY * 0.008), -spanZ * 0.01 + Math.sin(rad * 2) * (spanZ * 0.004));
    tmpEuler.set(Math.sin(rad) * 0.01, 0.02 * headSign, 0, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    restRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    const restYaw = Math.sin(rad) * 0.24;
    const restPitch = 0.14 * headSign + Math.sin(rad * 2) * 0.028;
    tmpEuler.set(restYaw * 0.05, restPitch, restYaw, 'ZYX');
    tmpQuat.setFromEuler(tmpEuler);
    restNeckQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      tmpEuler.set(0, l === 0 ? -0.05 : l === 1 ? 0.04 : 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      restLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, 0.07, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      restKneeQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const restClip = new THREE.AnimationClip('Rest', restDuration, [
    new THREE.VectorKeyframeTrack('AutoRig_Root.position', restTimes, restRootPos),
    new THREE.QuaternionKeyframeTrack('AutoRig_Root.quaternion', restTimes, restRootQuat),
    new THREE.QuaternionKeyframeTrack('AutoRig_Neck.quaternion', restTimes, restNeckQuat),
    ...legNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, restTimes, restLegQuat[idx]),
    ),
    ...kneeNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, restTimes, restKneeQuat[idx]),
    ),
  ]);

  // --- CLIP 6: Collapsed (4.8s helpless fallen deer lying on its side with limp legs & faint weak breathing) ---
  const collapseDuration = 4.8;
  const collapseSteps = 32;
  const collapseTimes: number[] = [];
  const collapseRootPos: number[] = [];
  const collapseRootQuat: number[] = [];
  const collapseNeckQuat: number[] = [];
  const collapseLegQuat: number[][] = [[], [], [], []];
  const collapseKneeQuat: number[][] = [[], [], [], []];

  for (let s = 0; s <= collapseSteps; s++) {
    const sec = (s / collapseSteps) * collapseDuration;
    const rad = (s / collapseSteps) * Math.PI * 2;
    collapseTimes.push(sec);

    // AutoRig_Root sits at hoof level (z=0), so after rolling ~81° onto its side a small +0.11*spanZ lift
    // rests the deer's flank cleanly on top of the mossy forest floor with faint weak chest heave
    const weakBreath = Math.sin(rad * 2) * (spanZ * 0.005);
    collapseRootPos.push(0, 0, spanZ * 0.11 + weakBreath);

    // Roll ~81 degrees onto side (lying helplessly on mossy ground)
    const sideRoll = 1.42 + Math.sin(rad * 2) * 0.012;
    tmpEuler.set(sideRoll, 0.05 * headSign, 0, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    collapseRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Neck & head resting limply onto the forest floor with very weak breathing tremor
    const limpPitch = 0.36 * headSign + Math.sin(rad * 2) * 0.025;
    const limpYaw = 0.24 + Math.sin(rad) * 0.03;
    tmpEuler.set(-0.22, limpPitch, limpYaw, 'ZYX');
    tmpQuat.setFromEuler(tmpEuler);
    collapseNeckQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Legs limp & asymmetrically outstretched sideways with occasional weak exhausted twitch
    const baseLegAngles = [-0.34, 0.16, -0.26, 0.34];
    const baseKneeAngles = [0.34, 0.22, 0.42, 0.28];
    for (let l = 0; l < 4; l++) {
      const weakTwitch = Math.pow(Math.max(0, Math.sin(rad * 2 + l * 1.45)), 8) * 0.065;
      tmpEuler.set(0, baseLegAngles[l] + weakTwitch, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      collapseLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, baseKneeAngles[l] + weakTwitch * 0.8, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      collapseKneeQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const collapsedClip = new THREE.AnimationClip('Collapsed', collapseDuration, [
    new THREE.VectorKeyframeTrack('AutoRig_Root.position', collapseTimes, collapseRootPos),
    new THREE.QuaternionKeyframeTrack('AutoRig_Root.quaternion', collapseTimes, collapseRootQuat),
    new THREE.QuaternionKeyframeTrack('AutoRig_Neck.quaternion', collapseTimes, collapseNeckQuat),
    ...legNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, collapseTimes, collapseLegQuat[idx]),
    ),
    ...kneeNames.map(
      (name, idx) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, collapseTimes, collapseKneeQuat[idx]),
    ),
  ]);

  return [walkClip, runClip, idleClip, grazeClip, restClip, collapsedClip];
}

/**
 * Automatically converts a static Y-up, +Z-facing field mouse GLB (such as public/models/tikus_sawah.glb)
 * into an articulated 8-bone SkinnedMesh with 3 authentic rodent AnimationClips:
 *  1) 'MouseWalk' (0.52s)      — crisp alternating diagonal 4-paw stepping with vertical paw lift & spine flex
 *  2) 'MouseScurryRun' (0.36s) — energetic half-bound rodent darting sprint
 *  3) 'MouseSniffIdle' (4.6s)  — characteristic mouse freeze: rapid snout-sniffing twitches, snappy left/right glances, breathing & paw fidget
 */
function autoRigStaticMouseIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  let hasSkinned = false;
  rawScene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (hasSkinned || !targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  const srcGeo = mesh.geometry;
  const posAttr = srcGeo?.attributes?.position as THREE.BufferAttribute | undefined;
  if (!parent || !posAttr || posAttr.count < 100) return animations;

  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  if (!bb) return animations;

  const spanX = bb.max.x - bb.min.x;
  const spanY = bb.max.y - bb.min.y;
  const spanZ = bb.max.z - bb.min.z;
  // Verify Y-up +Z-long rodent geometry
  if (spanZ < spanY * 1.2 || spanY < 0.05) return animations;

  // Measure actual torso centerline X from upper body & head vertices (unaffected by curved side tail!)
  const upperThresholdY = bb.min.y + spanY * 0.3;
  let bodySumX = 0;
  let bodyCount = 0;
  for (let i = 0; i < posAttr.count; i++) {
    if (posAttr.getY(i) > upperThresholdY) {
      bodySumX += posAttr.getX(i);
      bodyCount++;
    }
  }
  const bodyCenterX = bodyCount > 0 ? bodySumX / bodyCount : (bb.min.x + bb.max.x) * 0.5;

  // Detect curled tail side (+X or -X beyond main torso width)
  const rightExtent = bb.max.x - bodyCenterX;
  const leftExtent = bodyCenterX - bb.min.x;
  const tailSideSign = rightExtent >= leftExtent ? 1 : -1;
  const tailSplitOffset = Math.min(rightExtent, leftExtent) * 0.88;

  // Clone geometry so we can cleanly uncurl the bent/curled GLB tail into a natural straight trailing tail
  // extending straight backward along -Z behind the rump, preserving all UVs and outward face normals!
  const skinnedGeo = srcGeo.clone();
  const sPosAttr = skinnedGeo.attributes.position as THREE.BufferAttribute;
  const count = sPosAttr.count;

  // 1. Identify exact connected tail tube via mesh-graph BFS + Dijkstra arc-length from tail tip
  const tailArcS = new Float32Array(count); // 0 = non-tail, >0 = arc length from rump root toward tip
  let tailMaxArc = 0;
  let rumpExitY = bb.min.y + spanY * 0.14;
  let rumpExitZ = bb.min.z + spanZ * 0.05;
  let straightTailLen = spanZ * 0.82;

  {
    const adj: number[][] = Array.from({ length: count }, () => []);
    const idxAttr = skinnedGeo.index;
    if (idxAttr) {
      const idxArr = idxAttr.array;
      for (let t = 0; t + 2 < idxArr.length; t += 3) {
        const a = idxArr[t];
        const b = idxArr[t + 1];
        const c = idxArr[t + 2];
        adj[a].push(b, c);
        adj[b].push(a, c);
        adj[c].push(a, b);
      }
    }
    // Weld coincident UV-seam vertices so BFS crosses texture seams smoothly along the tail tube
    const weldMap = new Map<string, number[]>();
    for (let i = 0; i < count; i++) {
      const k = `${Math.round(sPosAttr.getX(i) * 1000)},${Math.round(sPosAttr.getY(i) * 1000)},${Math.round(sPosAttr.getZ(i) * 1000)}`;
      let arr = weldMap.get(k);
      if (!arr) {
        arr = [];
        weldMap.set(k, arr);
      }
      arr.push(i);
    }
    weldMap.forEach((grp) => {
      if (grp.length > 1) {
        for (let a = 0; a < grp.length; a++) {
          for (let b = 0; b < grp.length; b++) {
            if (a !== b) adj[grp[a]].push(grp[b]);
          }
        }
      }
    });

    // Seed at the farthest lateral vertex on the curled-tail side (guaranteed mid-tail)
    let seed = -1;
    let bestLat = -1e9;
    const tailYMax = bb.min.y + spanY * 0.255;
    for (let i = 0; i < count; i++) {
      const y = sPosAttr.getY(i);
      if (y > tailYMax) continue;
      const lat = (sPosAttr.getX(i) - bodyCenterX) * tailSideSign;
      if (lat > bestLat) {
        bestLat = lat;
        seed = i;
      }
    }

    const inTailMask = (i: number): boolean => {
      const x = sPosAttr.getX(i);
      const y = sPosAttr.getY(i);
      const z = sPosAttr.getZ(i);
      if (y > tailYMax) return false;
      const lat = (x - bodyCenterX) * tailSideSign;
      if (lat > tailSplitOffset * 0.92) return true;
      // Include rear tail root junction exiting the rump
      if (z < bb.min.z + spanZ * 0.105 && lat > tailSplitOffset * 0.12) return true;
      return false;
    };

    if (seed >= 0 && bestLat > tailSplitOffset * 1.15) {
      const inTail = new Uint8Array(count);
      const tailVerts: number[] = [];
      const queue: number[] = [seed];
      inTail[seed] = 1;
      let tipIdx = seed;
      let bestTipZ = sPosAttr.getZ(seed);

      for (let qh = 0; qh < queue.length; qh++) {
        const u = queue[qh];
        tailVerts.push(u);
        const uz = sPosAttr.getZ(u);
        if (uz > bestTipZ) {
          bestTipZ = uz;
          tipIdx = u;
        }
        const nbrs = adj[u];
        for (let j = 0; j < nbrs.length; j++) {
          const v = nbrs[j];
          if (!inTail[v] && inTailMask(v)) {
            inTail[v] = 1;
            queue.push(v);
          }
        }
      }

      // Compute geodesic edge-length distance from tail tip back to rump root (Dijkstra on ~280 tail verts)
      if (tailVerts.length > 24) {
        const dist = new Float32Array(count);
        dist.fill(1e9);
        dist[tipIdx] = 0;
        const settled = new Uint8Array(count);

        for (let iter = 0; iter < tailVerts.length; iter++) {
          let u = -1;
          let bestD = 1e8;
          for (let j = 0; j < tailVerts.length; j++) {
            const tv = tailVerts[j];
            if (!settled[tv] && dist[tv] < bestD) {
              bestD = dist[tv];
              u = tv;
            }
          }
          if (u < 0) break;
          settled[u] = 1;
          const ux = sPosAttr.getX(u);
          const uy = sPosAttr.getY(u);
          const uz = sPosAttr.getZ(u);
          const nbrs = adj[u];
          for (let j = 0; j < nbrs.length; j++) {
            const v = nbrs[j];
            if (!inTail[v] || settled[v]) continue;
            const d = Math.hypot(
              ux - sPosAttr.getX(v),
              uy - sPosAttr.getY(v),
              uz - sPosAttr.getZ(v),
            );
            const nd = bestD + d;
            if (nd < dist[v]) dist[v] = nd;
          }
        }

        let maxD = 0;
        for (let j = 0; j < tailVerts.length; j++) {
          const tv = tailVerts[j];
          if (dist[tv] < 1e7 && dist[tv] > maxD) maxD = dist[tv];
        }

        if (maxD > 0.25) {
          tailMaxArc = maxD;
          straightTailLen = Math.min(spanZ * 0.86, maxD * 0.80);

          // Sample smooth original centerline C_orig(s) where s = 0 at rump root -> maxD at tail tip
          const BINS = 26;
          const cX = new Float32Array(BINS + 1);
          const cY = new Float32Array(BINS + 1);
          const cZ = new Float32Array(BINS + 1);
          const binSpan = maxD / BINS;
          for (let b = 0; b <= BINS; b++) {
            const targetS = b * binSpan;
            let sx = 0;
            let sy = 0;
            let sz = 0;
            let wSum = 0;
            for (let j = 0; j < tailVerts.length; j++) {
              const tv = tailVerts[j];
              const s = maxD - dist[tv];
              const ds = Math.abs(s - targetS);
              if (ds < binSpan * 1.45) {
                const w = Math.max(0.01, 1 - ds / (binSpan * 1.45));
                sx += sPosAttr.getX(tv) * w;
                sy += sPosAttr.getY(tv) * w;
                sz += sPosAttr.getZ(tv) * w;
                wSum += w;
              }
            }
            if (wSum > 0) {
              cX[b] = sx / wSum;
              cY[b] = sy / wSum;
              cZ[b] = sz / wSum;
            }
          }
          // Fill any sparse edge bin smoothly from neighbor
          for (let b = 1; b <= BINS; b++) {
            if (cX[b] === 0 && cY[b] === 0 && cZ[b] === 0) {
              cX[b] = cX[b - 1];
              cY[b] = cY[b - 1];
              cZ[b] = cZ[b - 1];
            }
          }
          // 2 light Laplacian smoothing passes along the centerline for ultra-clean tangents
          for (let pass = 0; pass < 2; pass++) {
            for (let b = 1; b < BINS; b++) {
              cX[b] = cX[b - 1] * 0.25 + cX[b] * 0.5 + cX[b + 1] * 0.25;
              cY[b] = cY[b - 1] * 0.25 + cY[b] * 0.5 + cY[b + 1] * 0.25;
              cZ[b] = cZ[b - 1] * 0.25 + cZ[b] * 0.5 + cZ[b + 1] * 0.25;
            }
          }

          rumpExitY = cY[0];
          rumpExitZ = cZ[0];
          const rootX0 = cX[0];
          const rootY0 = cY[0];
          const rootZ0 = cZ[0];
          const tipGroundY = bb.min.y + 0.015;

          const sampleCenter = (s: number, out: THREE.Vector3) => {
            const f = THREE.MathUtils.clamp(s / maxD, 0, 1) * BINS;
            const b0 = Math.min(BINS - 1, Math.floor(f));
            const b1 = b0 + 1;
            const frac = f - b0;
            out.set(
              THREE.MathUtils.lerp(cX[b0], cX[b1], frac),
              THREE.MathUtils.lerp(cY[b0], cY[b1], frac),
              THREE.MathUtils.lerp(cZ[b0], cZ[b1], frac),
            );
          };

          const pOrig = new THREE.Vector3();
          const c0 = new THREE.Vector3();
          const cPrev = new THREE.Vector3();
          const cNext = new THREE.Vector3();
          const tOrig = new THREE.Vector3();
          const rOrig = new THREE.Vector3();
          const dVec = new THREE.Vector3();
          const upAxis = new THREE.Vector3(0, 1, 0);
          const epsS = binSpan * 0.65;

          // Target straight tail frame: extends straight backward along -Z from the rump!
          // Right_new = T_new x Up = (0, 0, -1) x (0, 1, 0) = (1, 0, 0) -> preserves right-handed winding!
          for (let j = 0; j < tailVerts.length; j++) {
            const tv = tailVerts[j];
            const s = Math.max(0, maxD - dist[tv]);
            tailArcS[tv] = s + 0.001; // mark strictly > 0 as tail vertex

            pOrig.set(sPosAttr.getX(tv), sPosAttr.getY(tv), sPosAttr.getZ(tv));
            sampleCenter(s, c0);
            sampleCenter(Math.max(0, s - epsS), cPrev);
            sampleCenter(Math.min(maxD, s + epsS), cNext);

            tOrig.subVectors(cNext, cPrev);
            tOrig.y = 0;
            if (tOrig.lengthSq() < 1e-8) tOrig.set(0, 0, -1);
            else tOrig.normalize();
            rOrig.crossVectors(tOrig, upAxis).normalize();

            dVec.subVectors(pOrig, c0);
            const offT = dVec.dot(tOrig);
            const offU = dVec.y;
            const offR = dVec.dot(rOrig);

            const uTail = THREE.MathUtils.clamp(s / maxD, 0, 1);
            // Smoothly pull tail centerline from rump exit onto exact torso centerline X, extending straight back (-Z)
            const centerAlign = smoothstep(0.0, 0.22, uTail);
            const newCX = THREE.MathUtils.lerp(rootX0, bodyCenterX, centerAlign);
            const newCY = THREE.MathUtils.lerp(rootY0, tipGroundY, smoothstep(0.0, 0.65, uTail));
            const newCZ = rootZ0 - uTail * straightTailLen;

            // Keep rump-boundary vertices smoothly welded to original torso with zero tear or kink
            const uncurlBlend = smoothstep(0.0, 0.11, uTail);
            const straightX = newCX + offR;
            const straightY = Math.max(bb.min.y + 0.004, newCY + offU);
            const straightZ = newCZ - offT;

            sPosAttr.setXYZ(
              tv,
              THREE.MathUtils.lerp(pOrig.x, straightX, uncurlBlend),
              THREE.MathUtils.lerp(pOrig.y, straightY, uncurlBlend),
              THREE.MathUtils.lerp(pOrig.z, straightZ, uncurlBlend),
            );
          }

          sPosAttr.needsUpdate = true;
          skinnedGeo.computeVertexNormals();
          skinnedGeo.computeBoundingBox();
        }
      }
    }
  }

  const isTailVertex = (idx: number, x: number, y: number, z: number): boolean => {
    if (tailMaxArc > 0) return tailArcS[idx] > 0;
    const lowEnough = y < bb.min.y + spanY * 0.25;
    if (!lowEnough) return false;
    const lateralFromCenter = (x - bodyCenterX) * tailSideSign;
    if (lateralFromCenter > tailSplitOffset) return true;
    if (z < bb.min.z + spanZ * 0.12 && lateralFromCenter > tailSplitOffset * 0.42) return true;
    return false;
  };

  // Measure anatomical Z span of torso (excluding tail) and compute 4 paw pivots
  const legFadeY = bb.min.y + spanY * 0.36;
  const legFullY = bb.min.y + spanY * 0.2;
  const pawPivotY = bb.min.y + spanY * 0.29;
  const midBodyZ = bb.min.z + spanZ * 0.53; // cleanly separates front paws (+0.16) from hind paws (-0.08)

  const legSums = [
    { x: 0, z: 0, n: 0 }, // 0: FL (-X, +Z)
    { x: 0, z: 0, n: 0 }, // 1: FR (+X, +Z)
    { x: 0, z: 0, n: 0 }, // 2: BL (-X, -Z)
    { x: 0, z: 0, n: 0 }, // 3: BR (+X, -Z)
  ];

  for (let i = 0; i < count; i++) {
    const x = sPosAttr.getX(i);
    const y = sPosAttr.getY(i);
    const z = sPosAttr.getZ(i);
    if (y > legFullY || isTailVertex(i, x, y, z)) continue;
    if (z < bb.min.z + spanZ * 0.16 || z > bb.min.z + spanZ * 0.78) continue;
    const isFront = z >= midBodyZ;
    const isLeft = x < bodyCenterX;
    const idx = (isFront ? 0 : 2) + (isLeft ? 0 : 1);
    legSums[idx].x += x;
    legSums[idx].z += z;
    legSums[idx].n += 1;
  }

  const legPivots = legSums.map((s, idx) => {
    if (s.n > 6) {
      return new THREE.Vector3(s.x / s.n, pawPivotY, s.z / s.n);
    }
    const isFront = idx < 2;
    const isLeft = idx % 2 === 0;
    return new THREE.Vector3(
      bodyCenterX + (isLeft ? -1 : 1) * (isFront ? 0.075 : 0.125),
      pawPivotY,
      midBodyZ + (isFront ? 0.14 : -0.14),
    );
  });

  // Neck/head pivot sits right behind the ears & skull base
  const neckZ = bb.min.z + spanZ * 0.62;
  const neckPivot = new THREE.Vector3(bodyCenterX, bb.min.y + spanY * 0.52, neckZ);

  // Straight rear-extending tail pivots right behind the rump centerline!
  const tailBasePivot = new THREE.Vector3(
    bodyCenterX,
    rumpExitY,
    rumpExitZ - 0.06,
  );
  const tailTipPivot = new THREE.Vector3(
    bodyCenterX,
    bb.min.y + 0.018,
    rumpExitZ - straightTailLen * 0.52,
  );

  // Build smooth 8-bone skin weights:
  // 0: Mouse_Root, 1: Mouse_Head, 2..5: Mouse_LegFL/FR/BL/BR, 6: Mouse_TailBase, 7: Mouse_TailTip
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const headStartZ = neckZ - spanZ * 0.065;
  const headFullZ = neckZ + spanZ * 0.095;
  const headMinY = bb.min.y + spanY * 0.2;
  const headFullY = bb.min.y + spanY * 0.36;

  for (let i = 0; i < count; i++) {
    const x = sPosAttr.getX(i);
    const y = sPosAttr.getY(i);
    const z = sPosAttr.getZ(i);

    let b1 = 0;
    let w1 = 0;
    let b2 = 0;
    let w2 = 0;

    if (isTailVertex(i, x, y, z)) {
      // Smooth blend along the straight trailing tail from rump root -> TailBase (6) -> TailTip (7)
      const uTail = tailMaxArc > 0
        ? THREE.MathUtils.clamp((tailArcS[i] - 0.001) / tailMaxArc, 0, 1)
        : smoothstep(rumpExitZ, rumpExitZ - straightTailLen, z);
      const tailTotal = smoothstep(0.02, 0.20, uTail);
      const tipT = smoothstep(0.32, 0.88, uTail);
      b1 = 6;
      w1 = tailTotal * (1 - tipT * 0.65);
      b2 = 7;
      w2 = tailTotal * (tipT * 0.65);
    } else if (z > headStartZ && y > headMinY) {
      // Head, snout, and ears
      const wz = smoothstep(headStartZ, headFullZ, z);
      const wy = smoothstep(headMinY, headFullY, y);
      b1 = 1;
      w1 = wz * wy;
    } else if (y < legFadeY && z > bb.min.z + spanZ * 0.14 && z < bb.min.z + spanZ * 0.8) {
      // 4 articulated paws & lower legs
      const wy = 1 - smoothstep(legFullY, legFadeY, y);
      const isFront = z >= midBodyZ;
      const isLeft = x < bodyCenterX;
      const legIdx = (isFront ? 0 : 2) + (isLeft ? 0 : 1);
      // Keep center belly strip attached gently to torso root while outer legs move cleanly
      const centerGuard = smoothstep(0.015, 0.048, Math.abs(x - bodyCenterX));
      const midZGuard = smoothstep(0.02, 0.065, Math.abs(z - midBodyZ));
      const wLeg = wy * centerGuard * midZGuard;
      if (wLeg > 0.001) {
        b1 = 2 + legIdx;
        w1 = wLeg;
      }
    }

    const w0 = Math.max(0, 1 - w1 - w2);
    const sum = w0 + w1 + w2 || 1;
    const i4 = i * 4;
    skinIndices[i4] = 0;
    skinIndices[i4 + 1] = b1;
    skinIndices[i4 + 2] = b2;
    skinIndices[i4 + 3] = 0;
    skinWeights[i4] = w0 / sum;
    skinWeights[i4 + 1] = w1 / sum;
    skinWeights[i4 + 2] = w2 / sum;
    skinWeights[i4 + 3] = 0;
  }

  skinnedGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  skinnedGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(skinnedGeo, mesh.material);
  skinnedMesh.name = mesh.name || 'TikusSawahSkinned';
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const rootBone = new THREE.Bone();
  rootBone.name = 'Mouse_Root';
  rootBone.position.set(0, 0, 0);

  const headBone = new THREE.Bone();
  headBone.name = 'Mouse_Head';
  headBone.position.copy(neckPivot);

  const legNames = ['Mouse_LegFL', 'Mouse_LegFR', 'Mouse_LegBL', 'Mouse_LegBR'];
  const legBones = legPivots.map((piv, idx) => {
    const b = new THREE.Bone();
    b.name = legNames[idx];
    b.position.copy(piv);
    return b;
  });

  const tailBaseBone = new THREE.Bone();
  tailBaseBone.name = 'Mouse_TailBase';
  tailBaseBone.position.copy(tailBasePivot);

  const tailTipBone = new THREE.Bone();
  tailTipBone.name = 'Mouse_TailTip';
  tailTipBone.position.copy(tailTipPivot).sub(tailBasePivot);
  tailBaseBone.add(tailTipBone);

  rootBone.add(headBone, ...legBones, tailBaseBone);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([rootBone, headBone, ...legBones, tailBaseBone, tailTipBone]);
  skinnedMesh.bind(skeleton);

  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  // Helper evaluating one paw's step cycle (in Y-up +Z-forward local coords:
  // -X rotation swings lower paw FORWARD along +Z; +X rotation pushes paw BACKWARD along -Z!)
  const evalMouseLeg = (
    uRaw: number,
    stanceEnd: number,
    fwdReach: number,
    rearPush: number,
    liftAmp: number,
    strideSlideZ: number,
  ): { rx: number; dy: number; dz: number } => {
    const u = ((uRaw % 1) + 1) % 1;
    if (u < stanceEnd) {
      // Stance phase: paw stays grounded and sweeps smoothly backward to propel mouse forward
      const p = u / stanceEnd;
      return {
        rx: THREE.MathUtils.lerp(-fwdReach, rearPush, p),
        dy: 0,
        dz: THREE.MathUtils.lerp(strideSlideZ, -strideSlideZ, p),
      };
    }
    // Swing phase: paw lifts visibly off the ground and reaches crisply forward to next footfall
    const q = (u - stanceEnd) / (1 - stanceEnd);
    const eased = smoothstep(0, 1, q);
    const arc = Math.sin(q * Math.PI);
    return {
      rx: THREE.MathUtils.lerp(rearPush, -fwdReach, eased),
      dy: arc * liftAmp,
      dz: THREE.MathUtils.lerp(-strideSlideZ, strideSlideZ, eased),
    };
  };

  // --- CLIP 1: MouseWalk (0.52s crisp natural diagonal 4-paw rodent walk/trot) ---
  const walkDur = 0.52;
  const walkSteps = 20;
  const walkTimes: number[] = [];
  const walkRootPos: number[] = [];
  const walkRootQuat: number[] = [];
  const walkHeadQuat: number[] = [];
  const walkTailBaseQuat: number[] = [];
  const walkTailTipQuat: number[] = [];
  const walkLegPos: number[][] = [[], [], [], []];
  const walkLegQuat: number[][] = [[], [], [], []];
  // Crisp diagonal quadruped gait: (FL + BR) alternating with (FR + BL)
  const walkOffsets = [0.0, 0.5, 0.54, 0.04];

  for (let s = 0; s <= walkSteps; s++) {
    const u = s / walkSteps;
    const rad = u * Math.PI * 2;
    walkTimes.push(u * walkDur);

    const stepHeave = Math.abs(Math.sin(rad)) * (spanY * 0.032) + spanY * 0.008;
    const waddleX = Math.sin(rad) * (spanX * 0.012);
    walkRootPos.push(waddleX, stepHeave, 0);

    // Subtle arched-back scurry pitch & light lateral waddle roll
    const pitchX = Math.sin(rad * 2 - 0.3) * 0.055;
    const rollZ = Math.cos(rad) * 0.048;
    const yawY = Math.sin(rad) * 0.035;
    tmpEuler.set(pitchX, yawY, rollZ, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Curious nose-forward low posture with delicate micro-sniff bob while walking
    const headPitch = 0.05 - pitchX * 0.65 + Math.sin(rad * 2 + 0.6) * 0.045;
    const headYaw = -yawY * 0.6 + Math.sin(rad) * 0.05;
    tmpEuler.set(headPitch, headYaw, -rollZ * 0.4, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkHeadQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Sleek straight trailing tail with delicate natural balance sway (never curled)
    tmpEuler.set(0, Math.sin(rad - 0.8) * 0.045, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkTailBaseQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    tmpEuler.set(0, Math.sin(rad - 1.5) * 0.06, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkTailTipQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      const isFront = l < 2;
      const piv = legPivots[l];
      const st = evalMouseLeg(
        u + walkOffsets[l],
        0.52,
        isFront ? 0.56 : 0.52,
        isFront ? 0.48 : 0.52,
        spanY * (isFront ? 0.062 : 0.055),
        spanZ * (isFront ? 0.042 : 0.046),
      );
      walkLegPos[l].push(piv.x, piv.y + st.dy, piv.z + st.dz);
      tmpEuler.set(st.rx, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      walkLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const walkClip = new THREE.AnimationClip('MouseWalk', walkDur, [
    new THREE.VectorKeyframeTrack('Mouse_Root.position', walkTimes, walkRootPos),
    new THREE.QuaternionKeyframeTrack('Mouse_Root.quaternion', walkTimes, walkRootQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_Head.quaternion', walkTimes, walkHeadQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailBase.quaternion', walkTimes, walkTailBaseQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailTip.quaternion', walkTimes, walkTailTipQuat),
    ...legNames.map((n, idx) => new THREE.VectorKeyframeTrack(`${n}.position`, walkTimes, walkLegPos[idx])),
    ...legNames.map((n, idx) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, walkTimes, walkLegQuat[idx])),
  ]);

  // --- CLIP 2: MouseScurryRun (0.36s agile half-bound darting rodent sprint) ---
  const runDur = 0.36;
  const runSteps = 16;
  const runTimes: number[] = [];
  const runRootPos: number[] = [];
  const runRootQuat: number[] = [];
  const runHeadQuat: number[] = [];
  const runTailBaseQuat: number[] = [];
  const runTailTipQuat: number[] = [];
  const runLegPos: number[][] = [[], [], [], []];
  const runLegQuat: number[][] = [[], [], [], []];
  // Rodent half-bound: front paws lead together (0.0, 0.14), hind legs drive powerfully (0.50, 0.64)
  const runOffsets = [0.0, 0.14, 0.5, 0.64];

  for (let s = 0; s <= runSteps; s++) {
    const u = s / runSteps;
    const rad = u * Math.PI * 2;
    runTimes.push(u * runDur);

    const boundLift = Math.max(0, Math.sin(rad - 0.35)) * (spanY * 0.075) + spanY * 0.012;
    runRootPos.push(0, boundLift, 0);

    const boundPitch = Math.sin(rad + 0.4) * 0.115;
    const boundRoll = Math.cos(rad) * 0.035;
    tmpEuler.set(boundPitch, 0, boundRoll, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    runRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Streamlined forward head reach counter-stabilized against body bound
    tmpEuler.set(-boundPitch * 0.72 + 0.08, 0, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    runHeadQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    tmpEuler.set(0, Math.sin(rad - 0.7) * 0.055, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    runTailBaseQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    tmpEuler.set(0, Math.sin(rad - 1.4) * 0.07, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    runTailTipQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      const isFront = l < 2;
      const piv = legPivots[l];
      const st = evalMouseLeg(
        u + runOffsets[l],
        0.44,
        isFront ? 0.7 : 0.66,
        isFront ? 0.58 : 0.66,
        spanY * (isFront ? 0.082 : 0.075),
        spanZ * (isFront ? 0.056 : 0.062),
      );
      runLegPos[l].push(piv.x, piv.y + st.dy, piv.z + st.dz);
      tmpEuler.set(st.rx, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      runLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const runClip = new THREE.AnimationClip('MouseScurryRun', runDur, [
    new THREE.VectorKeyframeTrack('Mouse_Root.position', runTimes, runRootPos),
    new THREE.QuaternionKeyframeTrack('Mouse_Root.quaternion', runTimes, runRootQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_Head.quaternion', runTimes, runHeadQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailBase.quaternion', runTimes, runTailBaseQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailTip.quaternion', runTimes, runTailTipQuat),
    ...legNames.map((n, idx) => new THREE.VectorKeyframeTrack(`${n}.position`, runTimes, runLegPos[idx])),
    ...legNames.map((n, idx) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, runTimes, runLegQuat[idx])),
  ]);

  // --- CLIP 3: MouseSniffIdle (4.6s authentic rodent freeze: rapid nose-sniffing, snappy head darts & curious paw fidget) ---
  const idleDur = 4.6;
  const idleSteps = 64;
  const idleTimes: number[] = [];
  const idleRootPos: number[] = [];
  const idleRootQuat: number[] = [];
  const idleHeadQuat: number[] = [];
  const idleTailBaseQuat: number[] = [];
  const idleTailTipQuat: number[] = [];
  const idleLegPos: number[][] = [[], [], [], []];
  const idleLegQuat: number[][] = [[], [], [], []];

  for (let s = 0; s <= idleSteps; s++) {
    const u = s / idleSteps;
    const sec = u * idleDur;
    const rad = u * Math.PI * 2;
    idleTimes.push(sec);

    // Rapid delicate rodent breathing heave (~2.6 Hz) + slight alert front lift while sniffing air
    const sniffAlertLift =
      smoothstep(0.25, 0.55, sec) * (1 - smoothstep(1.35, 1.65, sec)) +
      smoothstep(2.0, 2.3, sec) * (1 - smoothstep(3.15, 3.45, sec));
    const breathY = Math.sin(sec * Math.PI * 5.2) * (spanY * 0.008) + sniffAlertLift * (spanY * 0.015);
    idleRootPos.push(0, breathY, 0);

    // Slight alert upward chest pitch when sniffing
    const bodyAlertPitch = -sniffAlertLift * 0.065;
    tmpEuler.set(bodyAlertPitch, 0, Math.sin(rad) * 0.015, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Snappy characteristic mouse head darts: quick left turn -> freeze-sniff -> quick right turn -> center
    let headYaw = 0;
    if (sec < 0.45) headYaw = 0;
    else if (sec < 0.72) headYaw = 0.48 * smoothstep(0.45, 0.72, sec);
    else if (sec < 1.65) headYaw = 0.48;
    else if (sec < 1.92) headYaw = THREE.MathUtils.lerp(0.48, -0.44, smoothstep(1.65, 1.92, sec));
    else if (sec < 3.05) headYaw = -0.44;
    else if (sec < 3.32) headYaw = THREE.MathUtils.lerp(-0.44, 0.14, smoothstep(3.05, 3.32, sec));
    else if (sec < 3.95) headYaw = 0.14;
    else headYaw = 0.14 * (1 - smoothstep(3.95, 4.45, sec));

    // Rapid nose-up/down sniffing micro-twitches (~5 Hz bursts!)
    const sniffWindow =
      (sec > 0.5 && sec < 1.55) || (sec > 1.95 && sec < 3.0) || (sec > 3.35 && sec < 4.15) ? 1 : 0;
    const sniffTwitch = sniffWindow * Math.sin(sec * Math.PI * 9.5) * 0.072;
    const headPitch = -0.14 * sniffAlertLift + sniffTwitch;
    tmpEuler.set(headPitch, headYaw, -headYaw * 0.12, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleHeadQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Subtle straight tail resting behind body with tiny alert tip flick
    const tailTwitch = Math.pow(Math.max(0, Math.sin(rad * 2 + 0.4)), 6) * 0.055;
    tmpEuler.set(0, Math.sin(rad) * 0.018, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleTailBaseQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    tmpEuler.set(0, tailTwitch, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleTailTipQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Planted stance with one curious front-right paw adjustment tap at sec 2.15..2.55
    const pawFidget =
      sec > 2.15 && sec < 2.55 ? Math.sin(((sec - 2.15) / 0.4) * Math.PI) : 0;
    for (let l = 0; l < 4; l++) {
      const piv = legPivots[l];
      const fidgetY = l === 1 ? pawFidget * (spanY * 0.055) : 0;
      const fidgetRx = l === 1 ? -pawFidget * 0.34 : 0;
      idleLegPos[l].push(piv.x, piv.y + fidgetY, piv.z);
      tmpEuler.set(fidgetRx, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      idleLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const idleClip = new THREE.AnimationClip('MouseSniffIdle', idleDur, [
    new THREE.VectorKeyframeTrack('Mouse_Root.position', idleTimes, idleRootPos),
    new THREE.QuaternionKeyframeTrack('Mouse_Root.quaternion', idleTimes, idleRootQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_Head.quaternion', idleTimes, idleHeadQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailBase.quaternion', idleTimes, idleTailBaseQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailTip.quaternion', idleTimes, idleTailTipQuat),
    ...legNames.map((n, idx) => new THREE.VectorKeyframeTrack(`${n}.position`, idleTimes, idleLegPos[idx])),
    ...legNames.map((n, idx) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, idleTimes, idleLegQuat[idx])),
  ]);

  // --- CLIP 4: MouseEatPadi (1.8s authentic rodent rice-nibbling: crouched reach, front paws clutching stalk, rapid chewing nods) ---
  const eatDur = 1.8;
  const eatSteps = 32;
  const eatTimes: number[] = [];
  const eatRootPos: number[] = [];
  const eatRootQuat: number[] = [];
  const eatHeadQuat: number[] = [];
  const eatTailBaseQuat: number[] = [];
  const eatTailTipQuat: number[] = [];
  const eatLegPos: number[][] = [[], [], [], []];
  const eatLegQuat: number[][] = [[], [], [], []];

  for (let s = 0; s <= eatSteps; s++) {
    const u = s / eatSteps;
    const rad = u * Math.PI * 2;
    eatTimes.push(u * eatDur);

    // Slight forward-crouched nibble heave & subtle rhythmic chew bob
    const nibbleBeat = Math.sin(rad * 5);
    const tugBeat = Math.pow(Math.max(0, Math.sin(rad * 2)), 2);
    const liftY = spanY * (0.022 + tugBeat * 0.016 + Math.abs(nibbleBeat) * 0.006);
    eatRootPos.push(0, liftY, spanZ * (0.018 + tugBeat * 0.012));

    // Slightly lifted chest leaning into the rice stalk
    const bodyPitch = -0.11 - tugBeat * 0.07 + nibbleBeat * 0.022;
    const bodyRoll = Math.sin(rad * 2.5) * 0.032;
    tmpEuler.set(bodyPitch, Math.sin(rad) * 0.04, bodyRoll, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    eatRootQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Rapid rodent gnawing & chewing head nods (~5.5 Hz nibble + occasional stalk-bite tug)
    const chewPitch = 0.09 + nibbleBeat * 0.13 + tugBeat * 0.11;
    const chewYaw = Math.sin(rad * 3) * 0.12;
    tmpEuler.set(chewPitch, chewYaw, Math.cos(rad * 5) * 0.04, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    eatHeadQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Straight tail resting steadily behind on the soil for balance
    tmpEuler.set(0.04, Math.sin(rad) * 0.025, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    eatTailBaseQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    tmpEuler.set(0, Math.sin(rad - 0.6) * 0.03, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    eatTailTipQuat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      const isFront = l < 2;
      const piv = legPivots[l];
      if (isFront) {
        // Front paws raised gently forward to grip/steady the rice stalk while gnawing
        const pawShift = Math.sin(rad * 5 + (l === 0 ? 0 : 1.1)) * (spanY * 0.014);
        eatLegPos[l].push(piv.x, piv.y + spanY * 0.045 + pawShift, piv.z + spanZ * 0.028);
        tmpEuler.set(-0.42 - tugBeat * 0.12, 0, 0, 'XYZ');
      } else {
        // Hind paws firmly braced on the paddy earth
        eatLegPos[l].push(piv.x, piv.y, piv.z);
        tmpEuler.set(0.08, 0, 0, 'XYZ');
      }
      tmpQuat.setFromEuler(tmpEuler);
      eatLegQuat[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const eatClip = new THREE.AnimationClip('MouseEatPadi', eatDur, [
    new THREE.VectorKeyframeTrack('Mouse_Root.position', eatTimes, eatRootPos),
    new THREE.QuaternionKeyframeTrack('Mouse_Root.quaternion', eatTimes, eatRootQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_Head.quaternion', eatTimes, eatHeadQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailBase.quaternion', eatTimes, eatTailBaseQuat),
    new THREE.QuaternionKeyframeTrack('Mouse_TailTip.quaternion', eatTimes, eatTailTipQuat),
    ...legNames.map((n, idx) => new THREE.VectorKeyframeTrack(`${n}.position`, eatTimes, eatLegPos[idx])),
    ...legNames.map((n, idx) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, eatTimes, eatLegQuat[idx])),
  ]);

  return [walkClip, runClip, idleClip, eatClip];
}

/**
 * Synthesizes natural multi-state feline AnimationClips (Walk, Stalk, Idle, Rest) directly from
 * harimau.glb's native Bip01 'Run' skeleton clip so every clip matches the exact 3ds Max Bip01
 * bone hierarchy with zero gimbal distortion, smooth crossfading, and authentic Sumatran tiger gait.
 */
function autoSynthesizeTigerClipsIfNeeded(
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length === 0) return animations;
  // If the uploaded GLB already ships multiple clips (e.g., walk + run + idle), keep them untouched
  if (animations.length >= 3) return animations;

  const runClip = animations[0];
  const srcDur = Math.max(0.1, runClip.duration);

  // Sample a QuaternionKeyframeTrack at normalized phase u in [0, 1) with linear slerp
  const sampleQuatTrack = (track: THREE.QuaternionKeyframeTrack, u: number, out: THREE.Quaternion): THREE.Quaternion => {
    const times = track.times;
    const vals = track.values;
    const n = times.length;
    if (n === 0) return out.identity();
    if (n === 1) return out.set(vals[0], vals[1], vals[2], vals[3]).normalize();

    const targetT = (((u % 1) + 1) % 1) * srcDur;
    let hi = 1;
    while (hi < n - 1 && times[hi] < targetT) hi++;
    const lo = Math.max(0, hi - 1);
    const span = Math.max(1e-5, times[hi] - times[lo]);
    const alpha = THREE.MathUtils.clamp((targetT - times[lo]) / span, 0, 1);

    const qA = new THREE.Quaternion(vals[lo * 4], vals[lo * 4 + 1], vals[lo * 4 + 2], vals[lo * 4 + 3]);
    const qB = new THREE.Quaternion(vals[hi * 4], vals[hi * 4 + 1], vals[hi * 4 + 2], vals[hi * 4 + 3]);
    if (qA.dot(qB) < 0) qB.set(-qB.x, -qB.y, -qB.z, -qB.w);
    return out.copy(qA).slerp(qB, alpha).normalize();
  };

  // Compute hemisphere-aligned spherical average quaternion for any bone across the Run cycle
  const computeNeutralQuat = (track: THREE.QuaternionKeyframeTrack): THREE.Quaternion => {
    const vals = track.values;
    const n = track.times.length;
    if (n === 0) return new THREE.Quaternion();
    const refX = vals[0];
    const refY = vals[1];
    const refZ = vals[2];
    const refW = vals[3];
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let sw = 0;
    for (let i = 0; i < n; i++) {
      let x = vals[i * 4];
      let y = vals[i * 4 + 1];
      let z = vals[i * 4 + 2];
      let w = vals[i * 4 + 3];
      if (x * refX + y * refY + z * refZ + w * refW < 0) {
        x = -x;
        y = -y;
        z = -z;
        w = -w;
      }
      sx += x;
      sy += y;
      sz += z;
      sw += w;
    }
    const len = Math.hypot(sx, sy, sz, sw) || 1;
    return new THREE.Quaternion(sx / len, sy / len, sz / len, sw / len);
  };

  const sampleVecTrack = (track: THREE.VectorKeyframeTrack, u: number, out: THREE.Vector3): THREE.Vector3 => {
    const times = track.times;
    const vals = track.values;
    const n = times.length;
    if (n === 0) return out.set(0, 0, 0);
    if (n === 1) return out.set(vals[0], vals[1], vals[2]);
    const targetT = (((u % 1) + 1) % 1) * srcDur;
    let hi = 1;
    while (hi < n - 1 && times[hi] < targetT) hi++;
    const lo = Math.max(0, hi - 1);
    const span = Math.max(1e-5, times[hi] - times[lo]);
    const alpha = THREE.MathUtils.clamp((targetT - times[lo]) / span, 0, 1);
    return out.set(
      THREE.MathUtils.lerp(vals[lo * 3], vals[hi * 3], alpha),
      THREE.MathUtils.lerp(vals[lo * 3 + 1], vals[hi * 3 + 1], alpha),
      THREE.MathUtils.lerp(vals[lo * 3 + 2], vals[hi * 3 + 2], alpha),
    );
  };

  const computeMeanVec = (track: THREE.VectorKeyframeTrack): THREE.Vector3 => {
    const vals = track.values;
    const n = track.times.length;
    if (n === 0) return new THREE.Vector3();
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let i = 0; i < n; i++) {
      sx += vals[i * 3];
      sy += vals[i * 3 + 1];
      sz += vals[i * 3 + 2];
    }
    return new THREE.Vector3(sx / n, sy / n, sz / n);
  };

  const classifyLimb = (
    name: string,
  ): 'root' | 'pelvis' | 'fl' | 'fr' | 'bl' | 'br' | 'spine' | 'neck' | 'head' | 'tail' | 'ear' | 'other' => {
    if (/^Bip01(\.|$)/i.test(name)) return 'root';
    if (/Pelvis/i.test(name)) return 'pelvis';
    // Three.js GLTFLoader converts spaces in glTF node names to underscores ("Bip01_L_UpperArm_018")
    if (/[_\s]L[_\s](Clavicle|UpperArm|Forearm|Hand|Finger)/i.test(name)) return 'fl';
    if (/[_\s]R[_\s](Clavicle|UpperArm|Forearm|Hand|Finger)/i.test(name)) return 'fr';
    if (/[_\s]L[_\s](Thigh|Calf|HorseLink|Foot|Toe)/i.test(name)) return 'bl';
    if (/[_\s]R[_\s](Thigh|Calf|HorseLink|Foot|Toe)/i.test(name)) return 'br';
    if (/Spine/i.test(name)) return 'spine';
    if (/Neck/i.test(name)) return 'neck';
    if (/Head/i.test(name)) return 'head';
    if (/Tail/i.test(name)) return 'tail';
    if (/Ponytail/i.test(name)) return 'ear';
    return 'other';
  };

  // Measured ground-contact phases inside harimau.glb's native Run clip:
  // Each paw plants squarely at y≈0.02..0.04 under its shoulder/hip at midStance,
  // touches down at touchdown, and lifts off after stanceSpan.
  const limbGaitWindow: Record<'fl' | 'fr' | 'bl' | 'br', { touchdown: number; stanceSpan: number; midStance: number }> = {
    fl: { touchdown: 0.74, stanceSpan: 0.24, midStance: 0.85 },
    fr: { touchdown: 0.62, stanceSpan: 0.23, midStance: 0.72 },
    bl: { touchdown: 0.12, stanceSpan: 0.23, midStance: 0.16 },
    br: { touchdown: 0.24, stanceSpan: 0.24, midStance: 0.36 },
  };

  // Pre-compute grounded standing reference pose for every track:
  // Limbs use their exact planted mid-stance phase (all 4 paws firmly at y ≈ 0!),
  // while root/pelvis/spine use the calm level standing phase (u = 0.40).
  const neutralQuats = new Map<string, THREE.Quaternion>();
  const standQuats = new Map<string, THREE.Quaternion>();
  const neutralVecs = new Map<string, THREE.Vector3>();
  const standVecs = new Map<string, THREE.Vector3>();

  for (const track of runClip.tracks) {
    const boneType = classifyLimb(track.name);
    if (track instanceof THREE.QuaternionKeyframeTrack) {
      const avg = computeNeutralQuat(track);
      neutralQuats.set(track.name, avg);
      if (boneType === 'fl' || boneType === 'fr' || boneType === 'bl' || boneType === 'br') {
        const qStand = new THREE.Quaternion();
        sampleQuatTrack(track, limbGaitWindow[boneType].midStance, qStand);
        standQuats.set(track.name, qStand);
      } else if (boneType === 'root' || boneType === 'pelvis' || boneType === 'spine') {
        // Use symmetric cycle-averaged quaternion so left & right hips/shoulders stay completely level!
        standQuats.set(track.name, avg.clone());
      } else {
        standQuats.set(track.name, avg.clone());
      }
    } else if (track instanceof THREE.VectorKeyframeTrack) {
      const meanV = computeMeanVec(track);
      neutralVecs.set(track.name, meanV);
      if (boneType === 'root') {
        // Sample standing root height (u = 0.40) and seat cleanly so all 4 paw pads rest flush at y = 0.00!
        const vStand = new THREE.Vector3();
        sampleVecTrack(track, 0.40, vStand);
        vStand.z -= 1.0;
        standVecs.set(track.name, vStand);
      } else {
        standVecs.set(track.name, meanV.clone());
      }
    }
  }

  const qSample = new THREE.Quaternion();
  const qBlended = new THREE.Quaternion();
  const qMod = new THREE.Quaternion();
  const eMod = new THREE.Euler(0, 0, 0, 'XYZ');
  const vSample = new THREE.Vector3();

  type TigerClipStyle = 'walk' | 'stalk' | 'idle' | 'rest' | 'pounce' | 'feed';

  // Maps a walking cycle phase w ∈ [0, 1) into the Run clip's phase so that each paw
  // spends 62% of the cycle firmly planted on the ground sweeping linearly backward (stance)
  // and 38% lifting cleanly forward to the next touchdown (swing) — eliminating gallop hover!
  const mapWalkPhaseToRunU = (
    w: number,
    win: { touchdown: number; stanceSpan: number },
    stanceDuty: number,
  ): { runU: number; isSwing: boolean; swingArc: number } => {
    const ww = ((w % 1) + 1) % 1;
    if (ww < stanceDuty) {
      const f = ww / stanceDuty; // 0 (touchdown) -> 1 (liftoff)
      return {
        runU: (win.touchdown + f * win.stanceSpan) % 1,
        isSwing: false,
        swingArc: 0,
      };
    }
    const f = (ww - stanceDuty) / (1 - stanceDuty); // 0 (liftoff) -> 1 (next touchdown)
    const swingSpan = 1 - win.stanceSpan;
    return {
      runU: (win.touchdown + win.stanceSpan + f * swingSpan) % 1,
      isSwing: true,
      swingArc: Math.sin(f * Math.PI),
    };
  };

  const buildVariantClip = (clipName: string, style: TigerClipStyle, duration: number, steps: number): THREE.AnimationClip => {
    const outTracks: THREE.KeyframeTrack[] = [];
    const times: number[] = [];
    for (let s = 0; s <= steps; s++) times.push((s / steps) * duration);

    // Authentic 4-beat feline lateral walk sequence: FL(0.00) -> BR(0.25) -> FR(0.50) -> BL(0.75)
    // At every instant, 2 to 3 paws are firmly planted on the forest floor!
    const walkBeat: Record<'fl' | 'fr' | 'bl' | 'br', number> = {
      fl: 0.0,
      br: 0.25,
      fr: 0.5,
      bl: 0.75,
    };

    for (const track of runClip.tracks) {
      const boneType = classifyLimb(track.name);

      if (track instanceof THREE.QuaternionKeyframeTrack) {
        const standQ = standQuats.get(track.name) ?? neutralQuats.get(track.name)!;
        const vals: number[] = [];
        let prevQ: THREE.Quaternion | null = null;

        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const rad = u * Math.PI * 2;
          qBlended.copy(standQ);

          if (style === 'walk' || style === 'stalk') {
            const isStalk = style === 'stalk';
            const stanceDuty = isStalk ? 0.68 : 0.62;
            const baseStanceAmp = isStalk ? 0.52 : 0.70;

            if (boneType === 'fl' || boneType === 'fr' || boneType === 'bl' || boneType === 'br') {
              const w = (u - walkBeat[boneType] + 1) % 1;
              const win = limbGaitWindow[boneType];
              const mapped = mapWalkPhaseToRunU(w, win, stanceDuty);
              sampleQuatTrack(track, mapped.runU, qSample);
              if (qBlended.dot(qSample) < 0) qSample.set(-qSample.x, -qSample.y, -qSample.z, -qSample.w);

              // During stance: crisp full ground-sweep extension; during swing: moderate natural lift (not a 75cm gallop leap!)
              const swingDamp = mapped.isSwing ? 1.0 - mapped.swingArc * (isStalk ? 0.54 : 0.42) : 1.0;
              qBlended.slerp(qSample, baseStanceAmp * swingDamp);
            } else if (boneType === 'spine') {
              // Subtle feline lateral shoulder-to-hip flexibility without lifting planted forepaws
              const isMidSpine = /Spine1/i.test(track.name);
              const amp = isMidSpine ? 1.0 : 0.45;
              eMod.set(
                Math.sin(rad) * (isStalk ? 0.012 : 0.018) * amp,
                Math.sin(rad) * (isStalk ? 0.022 : 0.032) * amp,
                Math.sin(rad * 2) * 0.010 * amp,
              );
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'neck') {
              const stalkDrop = isStalk ? -0.15 : 0.01;
              const yawLook = isStalk ? Math.sin(rad) * 0.05 : Math.sin(rad) * 0.09;
              eMod.set(0, yawLook, stalkDrop + Math.sin(rad * 2) * 0.02);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'head') {
              const pitchComp = isStalk ? 0.13 : -0.01;
              const yawLook = isStalk ? Math.sin(rad + 0.25) * 0.04 : Math.sin(rad - 0.3) * 0.08;
              eMod.set(0, yawLook, pitchComp - Math.sin(rad * 2) * 0.016);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'tail') {
              const tailIdx = /Tail3/i.test(track.name) ? 3 : /Tail2/i.test(track.name) ? 2 : /Tail1/i.test(track.name) ? 1 : 0;
              const tailWave = Math.sin(rad - tailIdx * 0.72) * (isStalk ? 0.15 : 0.20);
              const tailLift = Math.cos(rad * 2 - tailIdx * 0.55) * 0.05;
              eMod.set(0, tailWave, tailLift);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'ear') {
              const earTwitch = Math.sin(rad * 3) * (isStalk ? 0.07 : 0.045);
              eMod.set(earTwitch, 0, 0);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            }
          } else if (style === 'idle') {
            // Standing alert / calm observation: spine, neck (parent of Bip01 clavicles!), and all 4 legs
            // stay 100% locked on the ground (0.000m paw slip!) while head, ears, and tail animate naturally.
            if (boneType === 'head') {
              const lookYaw = Math.sin(rad) * 0.34 + Math.sin(rad * 2) * 0.07;
              eMod.set(Math.sin(rad) * 0.05, lookYaw, 0.015 + Math.cos(rad * 2) * 0.025);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'tail') {
              const tailIdx = /Tail3/i.test(track.name) ? 3 : /Tail2/i.test(track.name) ? 2 : /Tail1/i.test(track.name) ? 1 : 0;
              const sway = Math.sin(rad * 2 - tailIdx * 0.85) * 0.24;
              eMod.set(0, sway, -0.04 + Math.sin(rad - tailIdx * 0.5) * 0.045);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'ear') {
              const twitch = Math.pow(Math.max(0, Math.sin(rad * 3 + 0.5)), 8) * 0.22;
              eMod.set(twitch, 0, 0);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            }
          } else if (style === 'pounce') {
            // Dynamic predator leap & forepaw strike takedown onto fleeing deer
            const lungeArc = Math.sin(u * Math.PI);
            if (boneType === 'fl' || boneType === 'fr') {
              // Reach forelimbs forward to seize & pin the prey's shoulder
              const baseU = boneType === 'fl' ? 0.60 : 0.48;
              sampleQuatTrack(track, (baseU + u * 0.22) % 1, qSample);
              if (qBlended.dot(qSample) < 0) qSample.set(-qSample.x, -qSample.y, -qSample.z, -qSample.w);
              qBlended.slerp(qSample, 0.88);
            } else if (boneType === 'bl' || boneType === 'br') {
              // Hindquarters launch powerfully forward
              const baseU = boneType === 'bl' ? 0.14 : 0.26;
              sampleQuatTrack(track, (baseU + u * 0.24) % 1, qSample);
              if (qBlended.dot(qSample) < 0) qSample.set(-qSample.x, -qSample.y, -qSample.z, -qSample.w);
              qBlended.slerp(qSample, 0.85);
            } else if (boneType === 'spine') {
              eMod.set(0, 0, -0.14 * lungeArc + (u > 0.6 ? -0.08 : 0));
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'head') {
              // On Bip01_Head_06, local +X = snout forward, +Y = world down, +Z = left -> +Z rotation pitches snout DOWN
              eMod.set(0, 0, 0.22 + 0.16 * lungeArc);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'tail') {
              const tailIdx = /Tail3/i.test(track.name) ? 3 : /Tail2/i.test(track.name) ? 2 : /Tail1/i.test(track.name) ? 1 : 0;
              eMod.set(0, Math.sin(rad - tailIdx * 0.5) * 0.18, 0.14 * lungeArc);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'ear') {
              eMod.set(-0.28, 0, 0);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            }
          } else if (style === 'feed') {
            // Natural crouched predation feeding beside fallen deer:
            // All 4 paws stay 100% locked on ground (0.000m slip!) while head dips deeply down to bite, tug, chew & scan.
            if (boneType === 'fl' || boneType === 'fr') {
              sampleQuatTrack(track, boneType === 'fl' ? 0.78 : 0.67, qSample);
              if (qBlended.dot(qSample) < 0) qSample.set(-qSample.x, -qSample.y, -qSample.z, -qSample.w);
              qBlended.slerp(qSample, 0.70);
            } else if (boneType === 'bl' || boneType === 'br') {
              sampleQuatTrack(track, boneType === 'bl' ? 0.16 : 0.28, qSample);
              if (qBlended.dot(qSample) < 0) qSample.set(-qSample.x, -qSample.y, -qSample.z, -qSample.w);
              qBlended.slerp(qSample, 0.74);
            } else if (boneType === 'head') {
              // 0.00..0.68: deeply lowered snout biting, pulling/tugging & chewing; 0.68..0.90: vigilant lift & side-glance; 0.90..1.00: dip back down
              let dipFactor = 1.0;
              let glanceYaw = 0;
              let tugRoll = 0;
              let chewPitch = 0;
              if (u < 0.68) {
                const f = u / 0.68; // 3 rhythmic bite-tug-chew beats
                const beat = f * Math.PI * 6;
                const tugPull = Math.pow(Math.max(0, Math.sin(beat)), 2) * 0.22;
                const chewMicro = Math.sin(beat * 2.5) * 0.07;
                chewPitch = -tugPull + chewMicro; // negative pulls head slightly up on tug beat
                tugRoll = Math.sin(beat * 0.5) * 0.18;
                glanceYaw = Math.sin(beat * 0.5 + 0.4) * 0.14;
              } else if (u < 0.76) {
                const k = (u - 0.68) / 0.08;
                dipFactor = 1.0 - (3 * k * k - 2 * k * k * k) * 0.85;
              } else if (u < 0.88) {
                const k = (u - 0.76) / 0.12;
                dipFactor = 0.15;
                glanceYaw = Math.sin(k * Math.PI * 2) * 0.36;
              } else {
                const k = (u - 0.88) / 0.12;
                dipFactor = 0.15 + (3 * k * k - 2 * k * k * k) * 0.85;
              }
              const feedPitch = 0.72 * dipFactor + chewPitch;
              eMod.set(tugRoll, glanceYaw, feedPitch);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'tail') {
              const tailIdx = /Tail3/i.test(track.name) ? 3 : /Tail2/i.test(track.name) ? 2 : /Tail1/i.test(track.name) ? 1 : 0;
              const sway = Math.sin(rad * 2 - tailIdx * 0.8) * (0.12 + tailIdx * 0.06);
              eMod.set(0, sway, -0.05 + Math.cos(rad - tailIdx * 0.4) * 0.04);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'ear') {
              const alertTwitch = u >= 0.68 && u <= 0.90 ? 0.16 : -0.10 + Math.sin(rad * 4) * 0.06;
              eMod.set(alertTwitch, 0, 0);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            }
          } else {
            // 'rest': calm crouched/sphinx resting tiger — paws & shoulders stay 100% settled on the ground!
            if (boneType === 'fl' || boneType === 'fr') {
              // Extend forearms calmly forward along ground contact window (u=0.77 FL, u=0.66 FR)
              sampleQuatTrack(track, boneType === 'fl' ? 0.77 : 0.66, qSample);
              if (qBlended.dot(qSample) < 0) qSample.set(-qSample.x, -qSample.y, -qSample.z, -qSample.w);
              qBlended.slerp(qSample, 0.65);
            } else if (boneType === 'bl' || boneType === 'br') {
              // Tuck hind thighs & calves calmly underneath hindquarters on the forest floor
              sampleQuatTrack(track, boneType === 'bl' ? 0.16 : 0.28, qSample);
              if (qBlended.dot(qSample) < 0) qSample.set(-qSample.x, -qSample.y, -qSample.z, -qSample.w);
              qBlended.slerp(qSample, 0.72);
            } else if (boneType === 'head') {
              const scanYaw = Math.sin(rad) * 0.36;
              eMod.set(Math.sin(rad) * 0.05, scanYaw, 0.05 + Math.cos(rad * 2) * 0.022);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'tail') {
              const tailIdx = /Tail3/i.test(track.name) ? 3 : /Tail2/i.test(track.name) ? 2 : /Tail1/i.test(track.name) ? 1 : 0;
              const flick = Math.sin(rad * 2 - tailIdx * 0.9) * (0.09 + tailIdx * 0.08);
              eMod.set(0, flick, -0.04);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            } else if (boneType === 'ear') {
              const twitch = Math.pow(Math.max(0, Math.sin(rad * 4)), 10) * 0.24;
              eMod.set(twitch, 0, 0);
              qMod.setFromEuler(eMod);
              qBlended.multiply(qMod);
            }
          }

          qBlended.normalize();
          if (prevQ && prevQ.dot(qBlended) < 0) {
            qBlended.set(-qBlended.x, -qBlended.y, -qBlended.z, -qBlended.w);
          }
          prevQ = prevQ ? prevQ.copy(qBlended) : qBlended.clone();
          vals.push(qBlended.x, qBlended.y, qBlended.z, qBlended.w);
        }

        outTracks.push(new THREE.QuaternionKeyframeTrack(track.name, times, vals));
      } else if (track instanceof THREE.VectorKeyframeTrack) {
        const baseV = standVecs.get(track.name) ?? neutralVecs.get(track.name)!;
        const vals: number[] = [];
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const rad = u * Math.PI * 2;
          if (boneType === 'root' && (style === 'walk' || style === 'stalk')) {
            // Subtle weighted footfall compression on Bip01 vertical axis (Z in 3ds Max Bip01 local space)
            const weightShift = Math.sin(rad * 2) * (style === 'stalk' ? 0.9 : 1.5);
            const stalkCrouchOffset = style === 'stalk' ? -2.2 : 0;
            vals.push(baseV.x, baseV.y, baseV.z + stalkCrouchOffset + weightShift);
          } else if (boneType === 'root' && style === 'pounce') {
            const pounceLift = Math.sin(u * Math.PI) * 14.0 - 4.0;
            vals.push(baseV.x, baseV.y, baseV.z + pounceLift);
          } else if (boneType === 'root' && style === 'feed') {
            // Rock-steady crouched feeding posture right over the fallen prey (zero paw sliding!)
            vals.push(baseV.x, baseV.y, baseV.z - 6.5);
          } else if (boneType === 'root' && (style === 'idle' || style === 'rest')) {
            // Completely rock-steady grounded root when standing idle or resting (zero vertical bob/slide!)
            vals.push(baseV.x, baseV.y, baseV.z);
          } else {
            const vecAmp = style === 'walk' ? 0.08 : style === 'stalk' ? 0.05 : 0.0;
            if (vecAmp > 0) {
              sampleVecTrack(track, u, vSample);
              vals.push(
                THREE.MathUtils.lerp(baseV.x, vSample.x, vecAmp),
                THREE.MathUtils.lerp(baseV.y, vSample.y, vecAmp),
                THREE.MathUtils.lerp(baseV.z, vSample.z, vecAmp),
              );
            } else {
              vals.push(baseV.x, baseV.y, baseV.z);
            }
          }
        }
        outTracks.push(new THREE.VectorKeyframeTrack(track.name, times, vals));
      }
    }

    return new THREE.AnimationClip(clipName, duration, outTracks);
  };

  // Calibrated durations so Walk, Stalk, Idle, Rest, Pounce, and Feed play with natural feline weight
  const walkClip = buildVariantClip('Walk', 'walk', 1.32, 32);
  const stalkClip = buildVariantClip('Stalk', 'stalk', 1.85, 32);
  const idleClip = buildVariantClip('Idle', 'idle', 6.4, 32);
  const restClip = buildVariantClip('Rest', 'rest', 7.6, 32);
  const pounceClip = buildVariantClip('Pounce', 'pounce', 0.72, 20);
  const feedClip = buildVariantClip('Feed', 'feed', 3.8, 36);

  // Keep Walk first so default playback in Piramida or simple scenes is a natural calm feline walk,
  // while Run, Stalk, Idle, Rest, Pounce, Feed are all immediately available for smooth weight blending!
  return [walkClip, runClip, stalkClip, idleClip, restClip, pounceClip, feedClip];
}

/**
 * Auto-rigs a static shark GLB (hiu.glb, white-tip reef shark facing +Z) into an articulated
 * 8-bone SkinnedMesh (Root, Head, Pectoral L/R, Mid, Rear, Peduncle, Caudal Tail) with smooth
 * pelagic carangiform S-wave swimming (SharkSwim) and predatory surge (SharkHunt) clips.
 */
function autoRigStaticSharkIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  rawScene.traverse((obj) => {
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (!targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  if (!parent) return animations;

  const geom = mesh.geometry.clone();
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return animations;

  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb) return animations;

  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const spanZ = Math.max(maxZ - minZ, 0.001);
  const midX = (minX + maxX) * 0.5;
  const bodyY = minY + spanY * 0.42;

  // Spine bone Z positions (normalized uz from 0 = tail tip to 1 = snout tip):
  // 0: Root (0.64), 1: Head (0.83), 2: PecL, 3: PecR, 4: Mid (0.48), 5: Rear (0.33), 6: Peduncle (0.19), 7: Tail (0.07)
  const zRoot = minZ + spanZ * 0.64;
  const zHead = minZ + spanZ * 0.83;
  const zMid = minZ + spanZ * 0.48;
  const zRear = minZ + spanZ * 0.33;
  const zPed = minZ + spanZ * 0.19;
  const zTail = minZ + spanZ * 0.07;

  const spineCenters = [
    { bone: 7, u: 0.06, sig: 0.095 },
    { bone: 6, u: 0.19, sig: 0.105 },
    { bone: 5, u: 0.34, sig: 0.115 },
    { bone: 4, u: 0.50, sig: 0.12 },
    { bone: 0, u: 0.66, sig: 0.125 },
    { bone: 1, u: 0.85, sig: 0.12 },
  ];

  const vertCount = posAttr.count;
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const uz = (vz - minZ) / spanZ;
    const uy = (vy - minY) / spanY;
    const dxAbs = Math.abs(vx - midX) / spanX;

    // Pectoral fins extend laterally outside the fuselage near uz ∈ [0.43, 0.72]
    const pecFactor =
      smoothstep(0.16, 0.28, dxAbs) *
      smoothstep(0.41, 0.50, uz) *
      (1 - smoothstep(0.66, 0.75, uz)) *
      (1 - smoothstep(0.40, 0.56, uy));

    const entries: Array<{ idx: number; w: number }> = [];
    if (pecFactor > 0.02) {
      const pecBone = vx >= midX ? 2 : 3;
      entries.push({ idx: pecBone, w: pecFactor });
      entries.push({ idx: 0, w: Math.max(0.01, 1 - pecFactor) });
    } else {
      for (let k = 0; k < spineCenters.length; k++) {
        const c = spineCenters[k];
        const d = (uz - c.u) / c.sig;
        const w = Math.exp(-0.5 * d * d);
        if (w > 0.005) entries.push({ idx: c.bone, w });
      }
      entries.sort((a, b) => b.w - a.w);
      if (entries.length > 4) entries.length = 4;
    }

    let sum = 0;
    for (let k = 0; k < entries.length; k++) sum += entries[k].w;
    if (sum < 1e-5) {
      entries.length = 0;
      entries.push({ idx: 0, w: 1 });
      sum = 1;
    }

    const base = i * 4;
    for (let k = 0; k < 4; k++) {
      if (k < entries.length) {
        skinIndices[base + k] = entries[k].idx;
        skinWeights[base + k] = entries[k].w / sum;
      } else {
        skinIndices[base + k] = 0;
        skinWeights[base + k] = 0;
      }
    }
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(geom, mesh.material);
  skinnedMesh.name = mesh.name || 'AutoRiggedShark';
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const rootBone = new THREE.Bone();
  rootBone.name = 'Shark_Root';
  rootBone.position.set(midX, bodyY, zRoot);

  const headBone = new THREE.Bone();
  headBone.name = 'Shark_Head';
  headBone.position.set(0, 0, zHead - zRoot);

  const pecLBone = new THREE.Bone();
  pecLBone.name = 'Shark_PecL';
  pecLBone.position.set(spanX * 0.17, -spanY * 0.14, -spanZ * 0.03);

  const pecRBone = new THREE.Bone();
  pecRBone.name = 'Shark_PecR';
  pecRBone.position.set(-spanX * 0.17, -spanY * 0.14, -spanZ * 0.03);

  const midBone = new THREE.Bone();
  midBone.name = 'Shark_Mid';
  midBone.position.set(0, 0, zMid - zRoot);

  const rearBone = new THREE.Bone();
  rearBone.name = 'Shark_Rear';
  rearBone.position.set(0, 0, zRear - zMid);

  const pedBone = new THREE.Bone();
  pedBone.name = 'Shark_Peduncle';
  pedBone.position.set(0, 0, zPed - zRear);

  const tailBone = new THREE.Bone();
  tailBone.name = 'Shark_Tail';
  tailBone.position.set(0, 0, zTail - zPed);

  rootBone.add(headBone, pecLBone, pecRBone, midBone);
  midBone.add(rearBone);
  rearBone.add(pedBone);
  pedBone.add(tailBone);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([
    rootBone,
    headBone,
    pecLBone,
    pecRBone,
    midBone,
    rearBone,
    pedBone,
    tailBone,
  ]);
  skinnedMesh.bind(skeleton);

  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const buildSharkClip = (name: string, duration: number, steps: number, amp: number): THREE.AnimationClip => {
    const times: number[] = [];
    const rootPos: number[] = [];
    const rootQ: number[] = [];
    const headQ: number[] = [];
    const pecLQ: number[] = [];
    const pecRQ: number[] = [];
    const midQ: number[] = [];
    const rearQ: number[] = [];
    const pedQ: number[] = [];
    const tailQ: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const rad = u * Math.PI * 2;
      times.push(u * duration);

      // Subtle lateral recoil & gentle dorsal glide sway
      const swayX = Math.sin(rad) * (spanX * 0.014 * amp);
      const swayY = Math.sin(rad * 2) * (spanY * 0.006 * amp);
      rootPos.push(midX + swayX, bodyY + swayY, zRoot);

      const rootYaw = Math.sin(rad) * 0.032 * amp;
      const rootRoll = Math.cos(rad) * 0.028 * amp;
      tmpEuler.set(0, rootYaw, rootRoll, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Head counter-stabilizes against recoil so snout slices smoothly forward
      tmpEuler.set(0, -rootYaw * 0.72 + Math.sin(rad + 0.35) * 0.015 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      headQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Pectoral fins gently feather to balance the tail thrust
      const pecFeather = Math.sin(rad + 0.5) * 0.048 * amp;
      tmpEuler.set(pecFeather * 0.35, 0, pecFeather, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pecLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(-pecFeather * 0.35, 0, -pecFeather, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pecRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Traveling carangiform S-wave: amplitude increases & phase lags smoothly down to caudal fin!
      tmpEuler.set(0, Math.sin(rad - 0.62) * 0.068 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      midQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad - 1.32) * 0.125 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rearQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad - 2.02) * 0.185 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pedQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad - 2.75) * 0.255 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      tailQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }

    return new THREE.AnimationClip(name, duration, [
      new THREE.VectorKeyframeTrack('Shark_Root.position', times, rootPos),
      new THREE.QuaternionKeyframeTrack('Shark_Root.quaternion', times, rootQ),
      new THREE.QuaternionKeyframeTrack('Shark_Head.quaternion', times, headQ),
      new THREE.QuaternionKeyframeTrack('Shark_PecL.quaternion', times, pecLQ),
      new THREE.QuaternionKeyframeTrack('Shark_PecR.quaternion', times, pecRQ),
      new THREE.QuaternionKeyframeTrack('Shark_Mid.quaternion', times, midQ),
      new THREE.QuaternionKeyframeTrack('Shark_Rear.quaternion', times, rearQ),
      new THREE.QuaternionKeyframeTrack('Shark_Peduncle.quaternion', times, pedQ),
      new THREE.QuaternionKeyframeTrack('Shark_Tail.quaternion', times, tailQ),
    ]);
  };

  // Predatory lunge & snap-bite clip for shark hunting small fish
  const buildSharkBiteClip = (): THREE.AnimationClip => {
    const duration = 0.72;
    const steps = 18;
    const times: number[] = [];
    const rootPos: number[] = [];
    const rootQ: number[] = [];
    const headQ: number[] = [];
    const pecLQ: number[] = [];
    const pecRQ: number[] = [];
    const midQ: number[] = [];
    const rearQ: number[] = [];
    const pedQ: number[] = [];
    const tailQ: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const rad = u * Math.PI * 2;
      const lunge = Math.sin(u * Math.PI);
      const snap = Math.sin(u * Math.PI * 2);
      times.push(u * duration);

      rootPos.push(
        midX + Math.sin(rad * 2) * (spanX * 0.024),
        bodyY + lunge * (spanY * 0.018),
        zRoot + lunge * (spanZ * 0.048),
      );

      tmpEuler.set(-lunge * 0.09, Math.sin(rad * 2) * 0.06, Math.cos(rad) * 0.08, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Sharp biting strike shake & snout pitch upward to expose jaws
      tmpEuler.set(-lunge * 0.16, snap * 0.22, snap * 0.1, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      headQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      const pecFlare = 0.16 * lunge;
      tmpEuler.set(pecFlare * 0.6, 0, pecFlare, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pecLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(-pecFlare * 0.6, 0, -pecFlare, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pecRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad * 2 - 0.6) * 0.12, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      midQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad * 2 - 1.3) * 0.2, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rearQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad * 2 - 2.0) * 0.28, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pedQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad * 2 - 2.7) * 0.36, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      tailQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }

    return new THREE.AnimationClip('SharkBite', duration, [
      new THREE.VectorKeyframeTrack('Shark_Root.position', times, rootPos),
      new THREE.QuaternionKeyframeTrack('Shark_Root.quaternion', times, rootQ),
      new THREE.QuaternionKeyframeTrack('Shark_Head.quaternion', times, headQ),
      new THREE.QuaternionKeyframeTrack('Shark_PecL.quaternion', times, pecLQ),
      new THREE.QuaternionKeyframeTrack('Shark_PecR.quaternion', times, pecRQ),
      new THREE.QuaternionKeyframeTrack('Shark_Mid.quaternion', times, midQ),
      new THREE.QuaternionKeyframeTrack('Shark_Rear.quaternion', times, rearQ),
      new THREE.QuaternionKeyframeTrack('Shark_Peduncle.quaternion', times, pedQ),
      new THREE.QuaternionKeyframeTrack('Shark_Tail.quaternion', times, tailQ),
    ]);
  };

  const swimClip = buildSharkClip('SharkSwim', 1.85, 28, 1.0);
  const huntClip = buildSharkClip('SharkHunt', 1.06, 24, 1.32);
  const biteClip = buildSharkBiteClip();
  return [swimClip, huntClip, biteClip];
}

/**
 * Auto-rigs a static dromedary camel GLB (unta.glb, Y-up, +Z forward) into an articulated
 * 11-bone SkinnedMesh (Root, Neck, Head, and 4 two-segment upper+knee legs) with authentic
 * ipsilateral desert camel pacing gait (CamelPaceWalk) and calm horizon-scanning idle (CamelDesertIdle).
 */
function autoRigStaticCamelIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  rawScene.traverse((obj) => {
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (!targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  if (!parent) return animations;

  const geom = mesh.geometry.clone();
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return animations;

  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb) return animations;

  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const spanZ = Math.max(maxZ - minZ, 0.001);
  const midX = (minX + maxX) * 0.5;

  // Bone indices:
  // 0: Root, 1: Neck, 2: Head,
  // 3: FL_Up, 4: FL_Lo, 5: FR_Up, 6: FR_Lo, 7: BL_Up, 8: BL_Lo, 9: BR_Up, 10: BR_Lo
  const rootPos0 = new THREE.Vector3(midX, minY + spanY * 0.64, minZ + spanZ * 0.32);
  const neckPos0 = new THREE.Vector3(midX, minY + spanY * 0.56, minZ + spanZ * 0.61);
  const headPos0 = new THREE.Vector3(midX, minY + spanY * 0.75, minZ + spanZ * 0.82);

  const flUpPos0 = new THREE.Vector3(midX + spanX * 0.24, minY + spanY * 0.50, minZ + spanZ * 0.495);
  const flLoPos0 = new THREE.Vector3(midX + spanX * 0.25, minY + spanY * 0.26, minZ + spanZ * 0.49);
  const frUpPos0 = new THREE.Vector3(midX - spanX * 0.25, minY + spanY * 0.50, minZ + spanZ * 0.495);
  const frLoPos0 = new THREE.Vector3(midX - spanX * 0.26, minY + spanY * 0.26, minZ + spanZ * 0.49);
  const blUpPos0 = new THREE.Vector3(midX + spanX * 0.21, minY + spanY * 0.52, minZ + spanZ * 0.075);
  const blLoPos0 = new THREE.Vector3(midX + spanX * 0.20, minY + spanY * 0.27, minZ + spanZ * 0.055);
  const brUpPos0 = new THREE.Vector3(midX - spanX * 0.22, minY + spanY * 0.52, minZ + spanZ * 0.075);
  const brLoPos0 = new THREE.Vector3(midX - spanX * 0.21, minY + spanY * 0.27, minZ + spanZ * 0.055);

  const vertCount = posAttr.count;
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const uy = (vy - minY) / spanY;
    const uz = (vz - minZ) / spanZ;

    let i0 = 0;
    let w0 = 1;
    let i1 = 0;
    let w1 = 0;
    let i2 = 0;
    let w2 = 0;

    // 1. Neck & Head (forward of chest uz > 0.57 and above lower legs uy > 0.44)
    if (uz > 0.57 && uy > 0.44) {
      const neckMask = smoothstep(0.57, 0.67, uz) * smoothstep(0.44, 0.52, uy);
      const headFrac = smoothstep(0.76, 0.85, uz);
      w0 = 1 - neckMask;
      i1 = 1;
      w1 = neckMask * (1 - headFrac);
      i2 = 2;
      w2 = neckMask * headFrac;
    } else if (uy < 0.56) {
      // 2. Front legs (uz ∈ [0.36, 0.62]) or Hind legs (uz ∈ [0.00, 0.23])
      const frontBand = smoothstep(0.35, 0.41, uz) * (1 - smoothstep(0.57, 0.63, uz));
      const rearBand = 1 - smoothstep(0.16, 0.23, uz);
      const legBand = Math.max(frontBand, rearBand);
      if (legBand > 0.01) {
        const legMask = smoothstep(0.55, 0.44, uy) * legBand;
        const lowerFrac = smoothstep(0.31, 0.21, uy);
        const isFront = frontBand >= rearBand;
        const isLeft = vx >= midX;
        const upBone = isFront ? (isLeft ? 3 : 5) : isLeft ? 7 : 9;
        const loBone = upBone + 1;
        w0 = 1 - legMask;
        i1 = upBone;
        w1 = legMask * (1 - lowerFrac);
        i2 = loBone;
        w2 = legMask * lowerFrac;
      }
    }

    const sum = Math.max(1e-5, w0 + w1 + w2);
    const base = i * 4;
    skinIndices[base] = i0;
    skinWeights[base] = w0 / sum;
    skinIndices[base + 1] = i1;
    skinWeights[base + 1] = w1 / sum;
    skinIndices[base + 2] = i2;
    skinWeights[base + 2] = w2 / sum;
    skinIndices[base + 3] = 0;
    skinWeights[base + 3] = 0;
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(geom, mesh.material);
  skinnedMesh.name = mesh.name || 'AutoRiggedCamel';
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const makeBone = (name: string, worldPos: THREE.Vector3, parentPos: THREE.Vector3 | null) => {
    const b = new THREE.Bone();
    b.name = name;
    if (parentPos) b.position.copy(worldPos).sub(parentPos);
    else b.position.copy(worldPos);
    return b;
  };

  const rootBone = makeBone('Camel_Root', rootPos0, null);
  const neckBone = makeBone('Camel_Neck', neckPos0, rootPos0);
  const headBone = makeBone('Camel_Head', headPos0, neckPos0);
  const flUp = makeBone('Camel_FL_Up', flUpPos0, rootPos0);
  const flLo = makeBone('Camel_FL_Lo', flLoPos0, flUpPos0);
  const frUp = makeBone('Camel_FR_Up', frUpPos0, rootPos0);
  const frLo = makeBone('Camel_FR_Lo', frLoPos0, frUpPos0);
  const blUp = makeBone('Camel_BL_Up', blUpPos0, rootPos0);
  const blLo = makeBone('Camel_BL_Lo', blLoPos0, blUpPos0);
  const brUp = makeBone('Camel_BR_Up', brUpPos0, rootPos0);
  const brLo = makeBone('Camel_BR_Lo', brLoPos0, brUpPos0);

  neckBone.add(headBone);
  flUp.add(flLo);
  frUp.add(frLo);
  blUp.add(blLo);
  brUp.add(brLo);
  rootBone.add(neckBone, flUp, frUp, blUp, brUp);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([
    rootBone,
    neckBone,
    headBone,
    flUp,
    flLo,
    frUp,
    frLo,
    blUp,
    blLo,
    brUp,
    brLo,
  ]);
  skinnedMesh.bind(skeleton);

  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  // Helper evaluating camel's slow long-legged swing with knee bend (+X bends lower leg cleanly backward)
  const evalCamelLeg = (uRaw: number, isFront: boolean): { upRx: number; loRx: number } => {
    const u = ((uRaw % 1) + 1) % 1;
    const stanceEnd = 0.58;
    const fwdReach = isFront ? 0.25 : 0.24;
    const rearPush = isFront ? 0.24 : 0.26;
    if (u < stanceEnd) {
      const p = u / stanceEnd;
      // Planted hoof sweeps smoothly backward as body glides forward over the leg
      return {
        upRx: THREE.MathUtils.lerp(-fwdReach, rearPush, p),
        loRx: Math.sin(p * Math.PI) * 0.05,
      };
    }
    const q = (u - stanceEnd) / (1 - stanceEnd);
    const eased = smoothstep(0, 1, q);
    const liftArc = Math.sin(q * Math.PI);
    return {
      upRx: THREE.MathUtils.lerp(rearPush, -fwdReach, eased) - liftArc * 0.08,
      loRx: liftArc * (isFront ? 0.54 : 0.48),
    };
  };

  // --- CLIP 1: CamelPaceWalk (1.68s authentic ipsilateral desert camel pacing gait) ---
  const walkDur = 1.68;
  const walkSteps = 28;
  const walkTimes: number[] = [];
  const walkRootPos: number[] = [];
  const walkRootQ: number[] = [];
  const walkNeckQ: number[] = [];
  const walkHeadQ: number[] = [];
  const legUpNames = ['Camel_FL_Up', 'Camel_FR_Up', 'Camel_BL_Up', 'Camel_BR_Up'];
  const legLoNames = ['Camel_FL_Lo', 'Camel_FR_Lo', 'Camel_BL_Lo', 'Camel_BR_Lo'];
  const walkUpQ: number[][] = [[], [], [], []];
  const walkLoQ: number[][] = [[], [], [], []];
  // Authentic camel pacing: Left pair (FL=0.00, BL=0.06) alternates with Right pair (FR=0.50, BR=0.56)!
  const paceOffsets = [0.0, 0.5, 0.06, 0.56];

  for (let s = 0; s <= walkSteps; s++) {
    const u = s / walkSteps;
    const rad = u * Math.PI * 2;
    walkTimes.push(u * walkDur);

    // Gentle "ship of the desert" rolling sway + subtle double-beat vertical stride cushion
    const heaveY = Math.abs(Math.sin(rad)) * (spanY * 0.015);
    const swayX = Math.sin(rad) * (spanX * 0.032);
    walkRootPos.push(rootPos0.x + swayX, rootPos0.y + heaveY, rootPos0.z);

    const pitchX = Math.sin(rad * 2 - 0.25) * 0.024;
    const rollZ = Math.cos(rad) * 0.044;
    const yawY = Math.sin(rad) * 0.022;
    tmpEuler.set(pitchX, yawY, rollZ, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkRootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Iconic camel S-neck counterbalance nod & gentle desert sway
    const neckPitch = Math.sin(rad * 2 - 0.55) * 0.075;
    const neckYaw = -yawY * 0.65 + Math.sin(rad - 0.4) * 0.042;
    tmpEuler.set(neckPitch, neckYaw, -rollZ * 0.55, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkNeckQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Head counter-stabilizes so camel's proud gaze stays level across the dunes
    tmpEuler.set(-neckPitch * 0.72 + Math.sin(rad * 2 + 0.3) * 0.028, -neckYaw * 0.45, -rollZ * 0.3, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    walkHeadQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    for (let l = 0; l < 4; l++) {
      const st = evalCamelLeg(u + paceOffsets[l], l < 2);
      tmpEuler.set(st.upRx, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      walkUpQ[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(st.loRx, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      walkLoQ[l].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
  }

  const walkClip = new THREE.AnimationClip('CamelPaceWalk', walkDur, [
    new THREE.VectorKeyframeTrack('Camel_Root.position', walkTimes, walkRootPos),
    new THREE.QuaternionKeyframeTrack('Camel_Root.quaternion', walkTimes, walkRootQ),
    new THREE.QuaternionKeyframeTrack('Camel_Neck.quaternion', walkTimes, walkNeckQ),
    new THREE.QuaternionKeyframeTrack('Camel_Head.quaternion', walkTimes, walkHeadQ),
    ...legUpNames.map((n, idx) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, walkTimes, walkUpQ[idx])),
    ...legLoNames.map((n, idx) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, walkTimes, walkLoQ[idx])),
  ]);

  // --- CLIP 2: CamelDesertIdle (5.6s calm grounded pause, breathing & proud desert horizon scan) ---
  const idleDur = 5.6;
  const idleSteps = 40;
  const idleTimes: number[] = [];
  const idleRootPos: number[] = [];
  const idleRootQ: number[] = [];
  const idleNeckQ: number[] = [];
  const idleHeadQ: number[] = [];
  const idleLegZeroQ: number[] = [];

  for (let s = 0; s <= idleSteps; s++) {
    const u = s / idleSteps;
    const rad = u * Math.PI * 2;
    idleTimes.push(u * idleDur);

    const breathY = Math.sin(rad * 2) * (spanY * 0.005);
    idleRootPos.push(rootPos0.x, rootPos0.y + breathY, rootPos0.z);

    tmpEuler.set(Math.sin(rad * 2) * 0.008, 0, Math.sin(rad) * 0.008, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleRootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    const scanYaw = Math.sin(rad) * 0.22;
    const neckBreath = Math.sin(rad * 2 - 0.4) * 0.035;
    tmpEuler.set(neckBreath, scanYaw * 0.55, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleNeckQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Subtle ruminating jaw/head micro-nod while surveying desert horizon
    const chewNod = Math.sin(rad * 5) * 0.022;
    tmpEuler.set(-neckBreath * 0.4 + chewNod, scanYaw * 0.65, -scanYaw * 0.08, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    idleHeadQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    idleLegZeroQ.push(0, 0, 0, 1);
  }

  const idleClip = new THREE.AnimationClip('CamelDesertIdle', idleDur, [
    new THREE.VectorKeyframeTrack('Camel_Root.position', idleTimes, idleRootPos),
    new THREE.QuaternionKeyframeTrack('Camel_Root.quaternion', idleTimes, idleRootQ),
    new THREE.QuaternionKeyframeTrack('Camel_Neck.quaternion', idleTimes, idleNeckQ),
    new THREE.QuaternionKeyframeTrack('Camel_Head.quaternion', idleTimes, idleHeadQ),
    ...legUpNames.map((n) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, idleTimes, idleLegZeroQ)),
    ...legLoNames.map((n) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, idleTimes, idleLegZeroQ)),
  ]);

  // --- CLIP 3: CamelEatCactus (2.6s reaching forward to nibble & chew desert cactus pads!) ---
  const eatDur = 2.6;
  const eatSteps = 32;
  const eatTimes: number[] = [];
  const eatRootPos: number[] = [];
  const eatRootQ: number[] = [];
  const eatNeckQ: number[] = [];
  const eatHeadQ: number[] = [];
  const eatLegZeroQ: number[] = [];

  for (let s = 0; s <= eatSteps; s++) {
    const u = s / eatSteps;
    const rad = u * Math.PI * 2;
    eatTimes.push(u * eatDur);

    const reachPulse = 0.5 + 0.5 * Math.sin(rad);
    const chewPhase = rad * 4;
    // Slight forward lean while keeping all 4 feet steadily planted on desert sand
    eatRootPos.push(
      rootPos0.x,
      rootPos0.y - spanY * 0.012 * reachPulse,
      rootPos0.z + spanZ * 0.018 * reachPulse,
    );

    tmpEuler.set(0.055 * reachPulse, 0, Math.sin(rad * 2) * 0.012, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    eatRootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Neck lowers & stretches forward toward cactus pad, gently bobbing as camel bites off a chunk
    const neckPitch = 0.24 + Math.sin(rad) * 0.14 + Math.sin(rad * 2) * 0.05;
    const neckYaw = Math.sin(rad * 2) * 0.09;
    tmpEuler.set(neckPitch, neckYaw, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    eatNeckQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    // Thick-lipped camel chewing: rhythmic lateral ruminant jaw grind + crunching nibble nod
    const headNibblePitch = -0.1 + Math.sin(chewPhase) * 0.11;
    const headChewYaw = Math.cos(chewPhase) * 0.14;
    const headTiltRoll = Math.sin(chewPhase * 0.5) * 0.09;
    tmpEuler.set(headNibblePitch, headChewYaw, headTiltRoll, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    eatHeadQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

    eatLegZeroQ.push(0, 0, 0, 1);
  }

  const eatClip = new THREE.AnimationClip('CamelEatCactus', eatDur, [
    new THREE.VectorKeyframeTrack('Camel_Root.position', eatTimes, eatRootPos),
    new THREE.QuaternionKeyframeTrack('Camel_Root.quaternion', eatTimes, eatRootQ),
    new THREE.QuaternionKeyframeTrack('Camel_Neck.quaternion', eatTimes, eatNeckQ),
    new THREE.QuaternionKeyframeTrack('Camel_Head.quaternion', eatTimes, eatHeadQ),
    ...legUpNames.map((n) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, eatTimes, eatLegZeroQ)),
    ...legLoNames.map((n) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, eatTimes, eatLegZeroQ)),
  ]);

  return [walkClip, idleClip, eatClip];
}

/**
 * Prepares katak.glb's native Frog|Jump clip (softening local horizontal snap-back so world leap
 * integrates cleanly) and synthesizes a calm grounded FrogIdle breathing clip directly from t=0.
 */
function autoPrepareFrogClipsIfNeeded(
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length === 0) return animations;
  if (animations.length >= 2) return animations;

  const srcJump = animations[0];
  const jumpTracks: THREE.KeyframeTrack[] = [];
  const idleTracks: THREE.KeyframeTrack[] = [];
  const idleDur = 3.2;
  const idleSteps = 24;
  const idleTimes: number[] = [];
  for (let s = 0; s <= idleSteps; s++) idleTimes.push((s / idleSteps) * idleDur);

  const qBase = new THREE.Quaternion();
  const qMod = new THREE.Quaternion();
  const eMod = new THREE.Euler(0, 0, 0, 'YXZ');

  for (const track of srcJump.tracks) {
    // 1. Refined Jump track: keep exact authentic leg kick & vertical arc, soften Bone_00 Z return hitch
    if (track instanceof THREE.VectorKeyframeTrack && /Bone_00\.position$/i.test(track.name)) {
      const baseX = track.values[0];
      const baseY = track.values[1];
      const baseZ = track.values[2];
      const tunedVals = new Float32Array(track.values.length);
      for (let i = 0; i < track.times.length; i++) {
        const o = i * 3;
        tunedVals[o] = track.values[o];
        tunedVals[o + 1] = track.values[o + 1];
        // Dampen local forward/back return oscillation so world forward velocity carries the hop smoothly
        tunedVals[o + 2] = baseZ + (track.values[o + 2] - baseZ) * 0.45;
      }
      jumpTracks.push(new THREE.VectorKeyframeTrack(track.name, track.times, tunedVals));

      // Grounded idle root position (rock-steady on sawah bund/mud with delicate amphibian breath heave)
      const idlePosVals: number[] = [];
      for (let s = 0; s <= idleSteps; s++) {
        const rad = (s / idleSteps) * Math.PI * 2;
        const breathLift = Math.sin(rad * 4) * 0.06;
        idlePosVals.push(baseX, baseY - breathLift, baseZ);
      }
      idleTracks.push(new THREE.VectorKeyframeTrack(track.name, idleTimes, idlePosVals));
    } else {
      jumpTracks.push(track.clone());

      // Synthesize resting idle frame from t=0 of Frog|Jump (natural folded-leg crouch!)
      if (track instanceof THREE.QuaternionKeyframeTrack && track.values.length >= 4) {
        qBase.set(track.values[0], track.values[1], track.values[2], track.values[3]).normalize();
        const isSpine = /Bone\.001_01/i.test(track.name);
        const isHead = /Bone\.002_02/i.test(track.name);
        const vals: number[] = [];
        for (let s = 0; s <= idleSteps; s++) {
          const rad = (s / idleSteps) * Math.PI * 2;
          const qOut = qBase.clone();
          if (isSpine) {
            // Subtle rhythmic amphibian flank breathing (~1.25 Hz)
            eMod.set(Math.sin(rad * 4) * 0.032, 0, 0, 'YXZ');
            qMod.setFromEuler(eMod);
            qOut.multiply(qMod).normalize();
          } else if (isHead) {
            // Curious subtle head throat-pulse & gentle alert glance
            eMod.set(Math.sin(rad * 4 + 0.5) * 0.045, Math.sin(rad) * 0.14, 0, 'YXZ');
            qMod.setFromEuler(eMod);
            qOut.multiply(qMod).normalize();
          }
          vals.push(qOut.x, qOut.y, qOut.z, qOut.w);
        }
        idleTracks.push(new THREE.QuaternionKeyframeTrack(track.name, idleTimes, vals));
      } else if (track instanceof THREE.VectorKeyframeTrack && track.values.length >= 3) {
        const vx = track.values[0];
        const vy = track.values[1];
        const vz = track.values[2];
        const vals: number[] = [];
        for (let s = 0; s <= idleSteps; s++) vals.push(vx, vy, vz);
        idleTracks.push(new THREE.VectorKeyframeTrack(track.name, idleTimes, vals));
      }
    }
  }

  const jumpClip = new THREE.AnimationClip('FrogJump', srcJump.duration, jumpTracks);
  const idleClip = new THREE.AnimationClip('FrogIdle', idleDur, idleTracks);
  return [jumpClip, idleClip];
}

/**
 * Reorders kalajengking.glb's native clips so Walk is default (idx 0), followed by Idle, Defend,
 * and Area Attack (excluding Death from ambient playback).
 */
function autoPrepareScorpionClipsIfNeeded(
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length <= 1) return animations;

  const findBy = (re: RegExp) => animations.find((c) => re.test(c.name || ''));
  const walk = findBy(/walk/i);
  const idle = findBy(/idle/i);
  const defend = findBy(/defend/i);
  const attack = findBy(/attack/i);

  const ordered: THREE.AnimationClip[] = [];
  if (walk) ordered.push(walk);
  if (idle) ordered.push(idle);
  if (defend) ordered.push(defend);
  if (attack) ordered.push(attack);

  return ordered.length > 0 ? ordered : animations;
}

/**
 * Auto-rigs a static Y-up +Z-forward stingray GLB (ikan_kecil3.glb) into an articulated
 * 9-bone rajiform undulating wing-flight SkinnedMesh with traveling front-to-rear pectoral wave.
 */
function autoRigStaticStingrayIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  rawScene.traverse((obj) => {
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (!targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  if (!parent) return animations;

  const geom = mesh.geometry.clone();
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return animations;

  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb) return animations;

  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const spanZ = Math.max(maxZ - minZ, 0.001);
  const midX = (minX + maxX) * 0.5;
  const midY = minY + spanY * 0.45;
  const halfX = spanX * 0.5;

  // Bone indices:
  // 0: Ray_Root
  // 1: Ray_WL_Front, 2: Ray_WL_Mid, 3: Ray_WL_Rear  (+X wing, 3 longitudinal wave zones!)
  // 4: Ray_WR_Front, 5: Ray_WR_Mid, 6: Ray_WR_Rear  (-X wing, 3 longitudinal wave zones!)
  // 7: Ray_Tail1, 8: Ray_Tail2 (-Z whip tail)
  const rootPos0 = new THREE.Vector3(midX, midY, minZ + spanZ * 0.56);
  const wlFPos0 = new THREE.Vector3(midX + halfX * 0.28, midY, minZ + spanZ * 0.78);
  const wlMPos0 = new THREE.Vector3(midX + halfX * 0.30, midY, minZ + spanZ * 0.58);
  const wlRPos0 = new THREE.Vector3(midX + halfX * 0.24, midY, minZ + spanZ * 0.38);
  const wrFPos0 = new THREE.Vector3(midX - halfX * 0.28, midY, minZ + spanZ * 0.78);
  const wrMPos0 = new THREE.Vector3(midX - halfX * 0.30, midY, minZ + spanZ * 0.58);
  const wrRPos0 = new THREE.Vector3(midX - halfX * 0.24, midY, minZ + spanZ * 0.38);
  const tail1Pos0 = new THREE.Vector3(midX, midY, minZ + spanZ * 0.32);
  const tail2Pos0 = new THREE.Vector3(midX, midY, minZ + spanZ * 0.14);

  const vertCount = posAttr.count;
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const uz = (vz - minZ) / spanZ; // 0 = whip tail tip, 1 = snout
    const absLat = Math.abs(vx - midX) / halfX; // 0 = spine, 1 = wingtip
    const isLeft = vx >= midX;

    let i0 = 0;
    let w0 = 1;
    let i1 = 0;
    let w1 = 0;
    let i2 = 0;
    let w2 = 0;

    if (uz < 0.36 && absLat < 0.22) {
      // Long whip tail behind body disc
      const tailMask = smoothstep(0.36, 0.26, uz);
      const t2Frac = smoothstep(0.24, 0.08, uz);
      w0 = 1 - tailMask;
      i1 = 7;
      w1 = tailMask * (1 - t2Frac);
      i2 = 8;
      w2 = tailMask * t2Frac;
    } else if (absLat > 0.16 && uz > 0.25) {
      // Smooth lateral ramp so center body stays rock-solid while outer wingtips sweep gracefully
      const wingMask = smoothstep(0.16, 0.58, absLat) * smoothstep(0.25, 0.36, uz);
      const bFront = isLeft ? 1 : 4;
      const bMid = isLeft ? 2 : 5;
      const bRear = isLeft ? 3 : 6;
      // Overlapping Gaussian-like longitudinal bands for seamless traveling wave
      const wf = Math.exp(-Math.pow((uz - 0.80) / 0.18, 2));
      const wm = Math.exp(-Math.pow((uz - 0.58) / 0.18, 2));
      const wr = Math.exp(-Math.pow((uz - 0.38) / 0.18, 2));
      const wTot = Math.max(1e-4, wf + wm + wr);
      const nf = wf / wTot;
      const nm = wm / wTot;
      const nr = wr / wTot;

      w0 = 1 - wingMask;
      // Pick top 2 wing wave bands + root
      if (nf >= nr) {
        i1 = bFront;
        w1 = wingMask * (nf + nr * 0.25);
        i2 = bMid;
        w2 = wingMask * (nm + nr * 0.75);
      } else {
        i1 = bMid;
        w1 = wingMask * (nm + nf * 0.75);
        i2 = bRear;
        w2 = wingMask * (nr + nf * 0.25);
      }
    }

    const sum = Math.max(1e-5, w0 + w1 + w2);
    const base = i * 4;
    skinIndices[base] = i0;
    skinWeights[base] = w0 / sum;
    skinIndices[base + 1] = i1;
    skinWeights[base + 1] = w1 / sum;
    skinIndices[base + 2] = i2;
    skinWeights[base + 2] = w2 / sum;
    skinIndices[base + 3] = 0;
    skinWeights[base + 3] = 0;
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(geom, mesh.material);
  skinnedMesh.name = mesh.name || 'AutoRiggedStingray';
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const mkBone = (name: string, wp: THREE.Vector3, pp: THREE.Vector3 | null) => {
    const b = new THREE.Bone();
    b.name = name;
    if (pp) b.position.copy(wp).sub(pp);
    else b.position.copy(wp);
    return b;
  };

  const rootBone = mkBone('Ray_Root', rootPos0, null);
  const wlF = mkBone('Ray_WL_Front', wlFPos0, rootPos0);
  const wlM = mkBone('Ray_WL_Mid', wlMPos0, rootPos0);
  const wlR = mkBone('Ray_WL_Rear', wlRPos0, rootPos0);
  const wrF = mkBone('Ray_WR_Front', wrFPos0, rootPos0);
  const wrM = mkBone('Ray_WR_Mid', wrMPos0, rootPos0);
  const wrR = mkBone('Ray_WR_Rear', wrRPos0, rootPos0);
  const tail1 = mkBone('Ray_Tail1', tail1Pos0, rootPos0);
  const tail2 = mkBone('Ray_Tail2', tail2Pos0, tail1Pos0);

  tail1.add(tail2);
  rootBone.add(wlF, wlM, wlR, wrF, wrM, wrR, tail1);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  skinnedMesh.bind(new THREE.Skeleton([rootBone, wlF, wlM, wlR, wrF, wrM, wrR, tail1, tail2]));

  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const buildRayClip = (name: string, duration: number, steps: number, amp: number, hoverBob = 1): THREE.AnimationClip => {
    const times: number[] = [];
    const rootPos: number[] = [];
    const rootQ: number[] = [];
    const wlFQ: number[] = [];
    const wlMQ: number[] = [];
    const wlRQ: number[] = [];
    const wrFQ: number[] = [];
    const wrMQ: number[] = [];
    const wrRQ: number[] = [];
    const t1Q: number[] = [];
    const t2Q: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const rad = u * Math.PI * 2;
      times.push(u * duration);

      // Gentle rhythmic lift from wing downstroke
      const heaveY = Math.sin(rad - 0.6) * (spanY * 0.09 * amp * hoverBob);
      rootPos.push(rootPos0.x, rootPos0.y + heaveY, rootPos0.z);

      tmpEuler.set(Math.cos(rad) * 0.045 * amp, 0, Math.sin(rad * 0.5) * 0.015, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Traveling sinusoidal wing wave from front to rear (authentic rajiform underwater flight!)
      const wF = Math.sin(rad) * 0.30 * amp;
      const wM = Math.sin(rad - 1.15) * 0.36 * amp;
      const wR = Math.sin(rad - 2.30) * 0.28 * amp;

      tmpEuler.set(0, 0, wF, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      wlFQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, 0, wM, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      wlMQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, 0, wR, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      wlRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Symmetrical opposite roll on -X right wing
      tmpEuler.set(0, 0, -wF, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      wrFQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, 0, -wM, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      wrMQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, 0, -wR, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      wrRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Trailing whip tail sways gently behind the body
      tmpEuler.set(Math.sin(rad - 1.5) * 0.06, Math.sin(rad - 0.8) * 0.14 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      t1Q.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(Math.sin(rad - 2.4) * 0.08, Math.sin(rad - 1.8) * 0.22 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      t2Q.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }

    return new THREE.AnimationClip(name, duration, [
      new THREE.VectorKeyframeTrack('Ray_Root.position', times, rootPos),
      new THREE.QuaternionKeyframeTrack('Ray_Root.quaternion', times, rootQ),
      new THREE.QuaternionKeyframeTrack('Ray_WL_Front.quaternion', times, wlFQ),
      new THREE.QuaternionKeyframeTrack('Ray_WL_Mid.quaternion', times, wlMQ),
      new THREE.QuaternionKeyframeTrack('Ray_WL_Rear.quaternion', times, wlRQ),
      new THREE.QuaternionKeyframeTrack('Ray_WR_Front.quaternion', times, wrFQ),
      new THREE.QuaternionKeyframeTrack('Ray_WR_Mid.quaternion', times, wrMQ),
      new THREE.QuaternionKeyframeTrack('Ray_WR_Rear.quaternion', times, wrRQ),
      new THREE.QuaternionKeyframeTrack('Ray_Tail1.quaternion', times, t1Q),
      new THREE.QuaternionKeyframeTrack('Ray_Tail2.quaternion', times, t2Q),
    ]);
  };

  return [
    buildRayClip('RaySwim', 1.65, 24, 1.0, 1.0),
    buildRayClip('RayDart', 0.85, 20, 1.32, 1.15),
    buildRayClip('RayEat', 1.35, 20, 0.72, 0.5),
  ];
}

/**
 * Auto-rigs static Y-up +Z-forward reef fish GLBs (ikan_kecil1.glb angelfish, ikan_kecil2.glb clownfish;
 * automatically routes flat wide stingray ikan_kecil3.glb to autoRigStaticStingrayIfNeeded).
 */
function autoRigStaticFishIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  rawScene.traverse((obj) => {
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (!targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  if (!parent) return animations;

  mesh.geometry.computeBoundingBox();
  const bbCheck = mesh.geometry.boundingBox;
  if (!bbCheck) return animations;
  const checkSpanX = bbCheck.max.x - bbCheck.min.x;
  const checkSpanY = bbCheck.max.y - bbCheck.min.y;
  // Detect flat wide stingray (ikan_kecil3.glb: spanX=13.08 vs spanY=2.47)
  if (checkSpanX > checkSpanY * 2.2) {
    return autoRigStaticStingrayIfNeeded(rawScene, animations);
  }

  const geom = mesh.geometry.clone();
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return animations;

  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb) return animations;

  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const spanZ = Math.max(maxZ - minZ, 0.001);
  const midX = (minX + maxX) * 0.5;
  const midY = minY + spanY * 0.5;

  // 7-bone carangiform reef fish:
  // 0: Fish_Root, 1: Fish_Head, 2: Fish_PecL, 3: Fish_PecR, 4: Fish_Mid, 5: Fish_Rear, 6: Fish_Tail
  const zHead = minZ + spanZ * 0.78;
  const zRoot = minZ + spanZ * 0.58;
  const zMid = minZ + spanZ * 0.44;
  const zRear = minZ + spanZ * 0.27;
  const zTail = minZ + spanZ * 0.14;

  const vertCount = posAttr.count;
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const uz = (vz - minZ) / spanZ; // 0 = caudal fin tip, 1 = snout
    const uy = (vy - minY) / spanY;
    const latFrac = Math.abs(vx - midX) / Math.max(0.001, spanX * 0.5);

    // Detect pectoral fins extending laterally near mid-front body
    const pecMask =
      smoothstep(0.42, 0.72, latFrac) *
      smoothstep(0.38, 0.52, uz) *
      (1 - smoothstep(0.76, 0.88, uz)) *
      smoothstep(0.18, 0.34, uy) *
      (1 - smoothstep(0.68, 0.82, uy));

    let i0 = 0;
    let w0 = 1;
    let i1 = 0;
    let w1 = 0;

    if (pecMask > 0.08) {
      i0 = 0;
      w0 = 1 - pecMask;
      i1 = vx >= midX ? 2 : 3;
      w1 = pecMask;
    } else if (uz >= 0.70) {
      const f = smoothstep(0.70, 0.86, uz);
      i0 = 0;
      w0 = 1 - f;
      i1 = 1;
      w1 = f;
    } else if (uz >= 0.44) {
      const f = smoothstep(0.62, 0.44, uz);
      i0 = 0;
      w0 = 1 - f;
      i1 = 4;
      w1 = f;
    } else if (uz >= 0.27) {
      const f = smoothstep(0.44, 0.27, uz);
      i0 = 4;
      w0 = 1 - f;
      i1 = 5;
      w1 = f;
    } else {
      const f = smoothstep(0.27, 0.12, uz);
      i0 = 5;
      w0 = 1 - f;
      i1 = 6;
      w1 = f;
    }

    const sum = Math.max(1e-5, w0 + w1);
    const base = i * 4;
    skinIndices[base] = i0;
    skinWeights[base] = w0 / sum;
    skinIndices[base + 1] = i1;
    skinWeights[base + 1] = w1 / sum;
    skinIndices[base + 2] = 0;
    skinWeights[base + 2] = 0;
    skinIndices[base + 3] = 0;
    skinWeights[base + 3] = 0;
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(geom, mesh.material);
  skinnedMesh.name = mesh.name || 'AutoRiggedFish';
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const rootBone = new THREE.Bone();
  rootBone.name = 'Fish_Root';
  rootBone.position.set(midX, midY, zRoot);

  const headBone = new THREE.Bone();
  headBone.name = 'Fish_Head';
  headBone.position.set(0, 0, zHead - zRoot);

  const pecLBone = new THREE.Bone();
  pecLBone.name = 'Fish_PecL';
  pecLBone.position.set(spanX * 0.24, -spanY * 0.04, spanZ * 0.04);

  const pecRBone = new THREE.Bone();
  pecRBone.name = 'Fish_PecR';
  pecRBone.position.set(-spanX * 0.24, -spanY * 0.04, spanZ * 0.04);

  const midBone = new THREE.Bone();
  midBone.name = 'Fish_Mid';
  midBone.position.set(0, 0, zMid - zRoot);

  const rearBone = new THREE.Bone();
  rearBone.name = 'Fish_Rear';
  rearBone.position.set(0, 0, zRear - zMid);

  const tailBone = new THREE.Bone();
  tailBone.name = 'Fish_Tail';
  tailBone.position.set(0, 0, zTail - zRear);

  midBone.add(rearBone);
  rearBone.add(tailBone);
  rootBone.add(headBone, pecLBone, pecRBone, midBone);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  skinnedMesh.bind(new THREE.Skeleton([rootBone, headBone, pecLBone, pecRBone, midBone, rearBone, tailBone]));

  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const buildFishClip = (name: string, duration: number, steps: number, amp: number, isEating = false): THREE.AnimationClip => {
    const times: number[] = [];
    const rootPos: number[] = [];
    const rootQ: number[] = [];
    const headQ: number[] = [];
    const pecLQ: number[] = [];
    const pecRQ: number[] = [];
    const midQ: number[] = [];
    const rearQ: number[] = [];
    const tailQ: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const rad = u * Math.PI * 2;
      times.push(u * duration);

      const eatPeck = isEating ? Math.sin(rad * 2) : 0;
      const swayX = Math.sin(rad) * (spanX * 0.025 * amp);
      const bobY = isEating ? eatPeck * (spanY * 0.04) : Math.sin(rad * 2) * (spanY * 0.012 * amp);
      const peckZ = isEating ? Math.max(0, eatPeck) * (spanZ * 0.065) : 0;
      rootPos.push(midX + swayX, midY + bobY, zRoot + peckZ);

      const rootYaw = Math.sin(rad) * 0.055 * amp;
      const rootPitch = isEating ? 0.14 + eatPeck * 0.18 : 0;
      const rootRoll = Math.cos(rad) * 0.045 * amp;
      tmpEuler.set(rootPitch, rootYaw, rootRoll, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(isEating ? eatPeck * 0.14 : 0, -rootYaw * 0.65, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      headQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      const pecBeat = Math.sin(rad * (isEating ? 2 : 1) + 0.5) * (isEating ? 0.28 : 0.18) * amp;
      tmpEuler.set(pecBeat * 0.25, pecBeat, pecBeat * 0.35, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pecLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(pecBeat * 0.25, -pecBeat, -pecBeat * 0.35, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      pecRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad - 0.72) * 0.11 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      midQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad - 1.55) * 0.21 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rearQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(0, Math.sin(rad - 2.38) * 0.34 * amp, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      tailQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }

    return new THREE.AnimationClip(name, duration, [
      new THREE.VectorKeyframeTrack('Fish_Root.position', times, rootPos),
      new THREE.QuaternionKeyframeTrack('Fish_Root.quaternion', times, rootQ),
      new THREE.QuaternionKeyframeTrack('Fish_Head.quaternion', times, headQ),
      new THREE.QuaternionKeyframeTrack('Fish_PecL.quaternion', times, pecLQ),
      new THREE.QuaternionKeyframeTrack('Fish_PecR.quaternion', times, pecRQ),
      new THREE.QuaternionKeyframeTrack('Fish_Mid.quaternion', times, midQ),
      new THREE.QuaternionKeyframeTrack('Fish_Rear.quaternion', times, rearQ),
      new THREE.QuaternionKeyframeTrack('Fish_Tail.quaternion', times, tailQ),
    ]);
  };

  return [
    buildFishClip('FishSwim', 0.96, 20, 1.0, false),
    buildFishClip('FishDart', 0.46, 16, 1.42, false),
    buildFishClip('FishEat', 1.15, 20, 0.78, true),
  ];
}

/**
 * Auto-rigs static Y-up +Z-forward sea turtle GLB (penyu.glb) into an articulated 6-bone
 * SkinnedMesh with figure-8 hydrofoil front flipper strokes, rear steering flippers, and calm head sweep.
 */
function autoRigStaticTurtleIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  rawScene.traverse((obj) => {
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (!targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  if (!parent) return animations;

  const geom = mesh.geometry.clone();
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return animations;

  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb) return animations;

  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const spanZ = Math.max(maxZ - minZ, 0.001);
  const midX = (minX + maxX) * 0.5;
  const halfX = spanX * 0.5;

  // Bone indices: 0: Turtle_Root, 1: Turtle_Head, 2: Turtle_FlipL, 3: Turtle_FlipR, 4: Turtle_RearL, 5: Turtle_RearR
  const rootPos0 = new THREE.Vector3(midX, minY + spanY * 0.48, minZ + spanZ * 0.50);
  const headPos0 = new THREE.Vector3(midX, minY + spanY * 0.54, minZ + spanZ * 0.77);
  const flipLPos0 = new THREE.Vector3(midX + halfX * 0.29, minY + spanY * 0.40, minZ + spanZ * 0.64);
  const flipRPos0 = new THREE.Vector3(midX - halfX * 0.29, minY + spanY * 0.40, minZ + spanZ * 0.64);
  const rearLPos0 = new THREE.Vector3(midX + halfX * 0.20, minY + spanY * 0.30, minZ + spanZ * 0.22);
  const rearRPos0 = new THREE.Vector3(midX - halfX * 0.20, minY + spanY * 0.30, minZ + spanZ * 0.22);

  const vertCount = posAttr.count;
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const uz = (vz - minZ) / spanZ; // 0 = rear flippers, 1 = turtle head tip
    const absLat = Math.abs(vx - midX) / halfX;
    const isLeft = vx >= midX;

    let i0 = 0;
    let w0 = 1;
    let i1 = 0;
    let w1 = 0;

    if (uz > 0.75 && absLat < 0.26) {
      // Head & neck protruding from front of carapace
      const f = smoothstep(0.75, 0.85, uz) * (1 - smoothstep(0.18, 0.26, absLat));
      w0 = 1 - f;
      i1 = 1;
      w1 = f;
    } else if (uz >= 0.32 && absLat > 0.26) {
      // Long front hydrofoil flippers
      const f = smoothstep(0.26, 0.42, absLat) * smoothstep(0.32, 0.44, uz);
      w0 = 1 - f;
      i1 = isLeft ? 2 : 3;
      w1 = f;
    } else if (uz < 0.28 && absLat > 0.14) {
      // Rear rudder flippers
      const f = smoothstep(0.28, 0.18, uz) * smoothstep(0.14, 0.26, absLat);
      w0 = 1 - f;
      i1 = isLeft ? 4 : 5;
      w1 = f;
    }

    const sum = Math.max(1e-5, w0 + w1);
    const base = i * 4;
    skinIndices[base] = i0;
    skinWeights[base] = w0 / sum;
    skinIndices[base + 1] = i1;
    skinWeights[base + 1] = w1 / sum;
    skinIndices[base + 2] = 0;
    skinWeights[base + 2] = 0;
    skinIndices[base + 3] = 0;
    skinWeights[base + 3] = 0;
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(geom, mesh.material);
  skinnedMesh.name = mesh.name || 'AutoRiggedTurtle';
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const mkBone = (name: string, wp: THREE.Vector3, pp: THREE.Vector3 | null) => {
    const b = new THREE.Bone();
    b.name = name;
    if (pp) b.position.copy(wp).sub(pp);
    else b.position.copy(wp);
    return b;
  };

  const rootBone = mkBone('Turtle_Root', rootPos0, null);
  const headBone = mkBone('Turtle_Head', headPos0, rootPos0);
  const flipLBone = mkBone('Turtle_FlipL', flipLPos0, rootPos0);
  const flipRBone = mkBone('Turtle_FlipR', flipRPos0, rootPos0);
  const rearLBone = mkBone('Turtle_RearL', rearLPos0, rootPos0);
  const rearRBone = mkBone('Turtle_RearR', rearRPos0, rootPos0);

  rootBone.add(headBone, flipLBone, flipRBone, rearLBone, rearRBone);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  skinnedMesh.bind(new THREE.Skeleton([rootBone, headBone, flipLBone, flipRBone, rearLBone, rearRBone]));

  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const buildTurtleClip = (name: string, duration: number, steps: number, amp: number): THREE.AnimationClip => {
    const times: number[] = [];
    const rootPos: number[] = [];
    const rootQ: number[] = [];
    const headQ: number[] = [];
    const flipLQ: number[] = [];
    const flipRQ: number[] = [];
    const rearLQ: number[] = [];
    const rearRQ: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const rad = u * Math.PI * 2;
      times.push(u * duration);

      // Gentle buoyant surge during flipper power downstroke
      const heaveY = Math.sin(rad - 0.7) * (spanY * 0.04 * amp);
      const surgeZ = Math.cos(rad - 0.5) * (spanZ * 0.016 * amp);
      rootPos.push(rootPos0.x, rootPos0.y + heaveY, rootPos0.z + surgeZ);

      tmpEuler.set(Math.sin(rad - 0.4) * 0.045 * amp, 0, Math.sin(rad * 0.5) * 0.02, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Calm underwater gaze scanning slightly left & right
      tmpEuler.set(Math.sin(rad - 0.3) * 0.06, Math.sin(rad) * 0.11, 0, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      headQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Iconic sea-turtle figure-8 rowing stroke: down-and-back power stroke + feathered up-and-forward recovery
      const flapZ = Math.sin(rad) * 0.46 * amp;
      const sweepY = Math.cos(rad) * 0.24 * amp;
      const twistX = Math.cos(rad) * 0.26 * amp;

      tmpEuler.set(twistX, sweepY, flapZ, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      flipLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(twistX, -sweepY, -flapZ, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      flipRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      // Rear flippers act as serene underwater rudders
      const rearPitch = Math.sin(rad - 1.1) * 0.12 * amp;
      tmpEuler.set(rearPitch, 0, Math.cos(rad) * 0.08 * amp, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rearLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

      tmpEuler.set(-rearPitch, 0, -Math.cos(rad) * 0.08 * amp, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      rearRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }

    return new THREE.AnimationClip(name, duration, [
      new THREE.VectorKeyframeTrack('Turtle_Root.position', times, rootPos),
      new THREE.QuaternionKeyframeTrack('Turtle_Root.quaternion', times, rootQ),
      new THREE.QuaternionKeyframeTrack('Turtle_Head.quaternion', times, headQ),
      new THREE.QuaternionKeyframeTrack('Turtle_FlipL.quaternion', times, flipLQ),
      new THREE.QuaternionKeyframeTrack('Turtle_FlipR.quaternion', times, flipRQ),
      new THREE.QuaternionKeyframeTrack('Turtle_RearL.quaternion', times, rearLQ),
      new THREE.QuaternionKeyframeTrack('Turtle_RearR.quaternion', times, rearRQ),
    ]);
  };

  return [
    buildTurtleClip('TurtleSwim', 2.25, 28, 1.0),
    buildTurtleClip('TurtleGlide', 3.4, 24, 0.48),
  ];
}

/**
 * Auto-rigs static Y-up +Z-pincer crab GLB (kepiting.glb) into an articulated 7-bone SkinnedMesh
 * with crisp crustacean sideways scuttling (CrabWalk), seabed-carcass scooping/decomposing (CrabFeed),
 * and calm benthic breathing (CrabIdle).
 */
function autoRigStaticCrabIfNeeded(
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
): THREE.AnimationClip[] {
  if (animations.length > 0) return animations;

  let targetMesh: THREE.Mesh | null = null;
  rawScene.traverse((obj) => {
    if (!targetMesh && (obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      targetMesh = obj as THREE.Mesh;
    }
  });
  if (!targetMesh) return animations;

  const mesh = targetMesh as THREE.Mesh;
  const parent = mesh.parent;
  if (!parent) return animations;

  const geom = mesh.geometry.clone();
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return animations;

  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  if (!bb) return animations;

  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;
  const spanX = Math.max(maxX - minX, 0.001);
  const spanY = Math.max(maxY - minY, 0.001);
  const spanZ = Math.max(maxZ - minZ, 0.001);
  const midX = (minX + maxX) * 0.5;
  const halfX = spanX * 0.5;

  // Bone indices:
  // 0: Crab_Root
  // 1: Crab_ClawL (+X, +Z), 2: Crab_ClawR (-X, +Z)
  // 3: Crab_LegsLF, 4: Crab_LegsLR, 5: Crab_LegsRF, 6: Crab_LegsRR
  const rootPos0 = new THREE.Vector3(midX, minY + spanY * 0.34, minZ + spanZ * 0.44);
  const clawLPos0 = new THREE.Vector3(midX + halfX * 0.28, minY + spanY * 0.44, minZ + spanZ * 0.66);
  const clawRPos0 = new THREE.Vector3(midX - halfX * 0.28, minY + spanY * 0.44, minZ + spanZ * 0.66);
  const legsLFPos0 = new THREE.Vector3(midX + halfX * 0.34, minY + spanY * 0.28, minZ + spanZ * 0.48);
  const legsLRPos0 = new THREE.Vector3(midX + halfX * 0.32, minY + spanY * 0.28, minZ + spanZ * 0.26);
  const legsRFPos0 = new THREE.Vector3(midX - halfX * 0.34, minY + spanY * 0.28, minZ + spanZ * 0.48);
  const legsRRPos0 = new THREE.Vector3(midX - halfX * 0.32, minY + spanY * 0.28, minZ + spanZ * 0.26);

  const vertCount = posAttr.count;
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const uy = (vy - minY) / spanY;
    const uz = (vz - minZ) / spanZ;
    const absLat = Math.abs(vx - midX) / halfX;
    const isLeft = vx >= midX;

    let i0 = 0;
    let w0 = 1;
    let i1 = 0;
    let w1 = 0;

    // Front raised pincers (verified: Z-slice 4-5 has high Y midY01=0.71..0.82!)
    const clawMask = smoothstep(0.58, 0.72, uz) * smoothstep(0.32, 0.50, uy);
    if (clawMask > 0.05) {
      w0 = 1 - clawMask;
      i1 = isLeft ? 1 : 2;
      w1 = clawMask;
    } else if (absLat > 0.24 && uz < 0.66 && uy < 0.56) {
      // Lateral walking legs split into front & rear clusters per side for alternating gait
      const legMask = smoothstep(0.24, 0.42, absLat) * (1 - smoothstep(0.46, 0.58, uy));
      const isFrontLeg = uz >= 0.38;
      w0 = 1 - legMask;
      i1 = isLeft ? (isFrontLeg ? 3 : 4) : isFrontLeg ? 5 : 6;
      w1 = legMask;
    }

    const sum = Math.max(1e-5, w0 + w1);
    const base = i * 4;
    skinIndices[base] = i0;
    skinWeights[base] = w0 / sum;
    skinIndices[base + 1] = i1;
    skinWeights[base + 1] = w1 / sum;
    skinIndices[base + 2] = 0;
    skinWeights[base + 2] = 0;
    skinIndices[base + 3] = 0;
    skinWeights[base + 3] = 0;
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinnedMesh = new THREE.SkinnedMesh(geom, mesh.material);
  skinnedMesh.name = mesh.name || 'AutoRiggedCrab';
  skinnedMesh.position.copy(mesh.position);
  skinnedMesh.quaternion.copy(mesh.quaternion);
  skinnedMesh.scale.copy(mesh.scale);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const mkBone = (name: string, wp: THREE.Vector3, pp: THREE.Vector3 | null) => {
    const b = new THREE.Bone();
    b.name = name;
    if (pp) b.position.copy(wp).sub(pp);
    else b.position.copy(wp);
    return b;
  };

  const rootBone = mkBone('Crab_Root', rootPos0, null);
  const clawL = mkBone('Crab_ClawL', clawLPos0, rootPos0);
  const clawR = mkBone('Crab_ClawR', clawRPos0, rootPos0);
  const legsLF = mkBone('Crab_LegsLF', legsLFPos0, rootPos0);
  const legsLR = mkBone('Crab_LegsLR', legsLRPos0, rootPos0);
  const legsRF = mkBone('Crab_LegsRF', legsRFPos0, rootPos0);
  const legsRR = mkBone('Crab_LegsRR', legsRRPos0, rootPos0);

  rootBone.add(clawL, clawR, legsLF, legsLR, legsRF, legsRR);
  skinnedMesh.add(rootBone);

  parent.remove(mesh);
  parent.add(skinnedMesh);

  rawScene.updateMatrixWorld(true);
  skinnedMesh.bind(new THREE.Skeleton([rootBone, clawL, clawR, legsLF, legsLR, legsRF, legsRR]));

  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const buildCrabClip = (name: string, duration: number, steps: number, mode: 'walk' | 'feed' | 'idle'): THREE.AnimationClip => {
    const times: number[] = [];
    const rootPos: number[] = [];
    const rootQ: number[] = [];
    const clawLQ: number[] = [];
    const clawRQ: number[] = [];
    const lfQ: number[] = [];
    const lrQ: number[] = [];
    const rfQ: number[] = [];
    const rrQ: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const rad = u * Math.PI * 2;
      times.push(u * duration);

      if (mode === 'walk') {
        const scuttleBob = Math.abs(Math.sin(rad * 2)) * (spanY * 0.032);
        rootPos.push(rootPos0.x, rootPos0.y + scuttleBob, rootPos0.z);
        tmpEuler.set(Math.sin(rad * 2) * 0.03, 0, Math.sin(rad) * 0.055, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        // Alert balanced pincers bobbing slightly during sideways scuttle
        tmpEuler.set(-0.08 + Math.sin(rad) * 0.09, Math.cos(rad) * 0.07, 0.04, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        clawLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        tmpEuler.set(-0.08 - Math.sin(rad) * 0.09, -Math.cos(rad) * 0.07, -0.04, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        clawRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        // Alternating multi-leg scuttling cadence
        const a1 = Math.sin(rad) * 0.28;
        const a2 = Math.sin(rad + Math.PI) * 0.28;
        const lift1 = Math.max(0, Math.cos(rad)) * 0.22;
        const lift2 = Math.max(0, Math.cos(rad + Math.PI)) * 0.22;

        tmpEuler.set(0, a1, lift1, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        lfQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        tmpEuler.set(0, a2, lift2, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        lrQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        tmpEuler.set(0, -a2, -lift2, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        rfQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        tmpEuler.set(0, -a1, -lift1, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        rrQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
      } else if (mode === 'feed') {
        // Lowered over dead seabed carcass, alternating left/right pincers tearing & scooping organic bits to mouth!
        rootPos.push(rootPos0.x, rootPos0.y - spanY * 0.035, rootPos0.z + spanZ * 0.02);
        tmpEuler.set(0.14 + Math.sin(rad * 2) * 0.045, Math.sin(rad) * 0.06, 0, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        const scoopL = Math.sin(rad);
        const scoopR = Math.sin(rad + Math.PI);
        tmpEuler.set(0.28 + scoopL * 0.24, -0.18 - scoopL * 0.22, -0.10, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        clawLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        tmpEuler.set(0.28 + scoopR * 0.24, 0.18 + scoopR * 0.22, 0.10, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        clawRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        // Subtle stabilizing foot shifts while feeding
        const shift = Math.sin(rad) * 0.06;
        tmpEuler.set(0, shift, 0.03, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        lfQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
        lrQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
        tmpEuler.set(0, -shift, -0.03, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        rfQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
        rrQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
      } else {
        // Calm idle on seabed
        rootPos.push(rootPos0.x, rootPos0.y + Math.sin(rad) * (spanY * 0.012), rootPos0.z);
        tmpEuler.set(0, 0, Math.sin(rad) * 0.015, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        rootQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        tmpEuler.set(Math.sin(rad) * 0.08, Math.cos(rad) * 0.06, 0, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        clawLQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        tmpEuler.set(Math.sin(rad + 0.8) * 0.08, -Math.cos(rad + 0.8) * 0.06, 0, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        clawRQ.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);

        lfQ.push(0, 0, 0, 1);
        lrQ.push(0, 0, 0, 1);
        rfQ.push(0, 0, 0, 1);
        rrQ.push(0, 0, 0, 1);
      }
    }

    return new THREE.AnimationClip(name, duration, [
      new THREE.VectorKeyframeTrack('Crab_Root.position', times, rootPos),
      new THREE.QuaternionKeyframeTrack('Crab_Root.quaternion', times, rootQ),
      new THREE.QuaternionKeyframeTrack('Crab_ClawL.quaternion', times, clawLQ),
      new THREE.QuaternionKeyframeTrack('Crab_ClawR.quaternion', times, clawRQ),
      new THREE.QuaternionKeyframeTrack('Crab_LegsLF.quaternion', times, lfQ),
      new THREE.QuaternionKeyframeTrack('Crab_LegsLR.quaternion', times, lrQ),
      new THREE.QuaternionKeyframeTrack('Crab_LegsRF.quaternion', times, rfQ),
      new THREE.QuaternionKeyframeTrack('Crab_LegsRR.quaternion', times, rrQ),
    ]);
  };

  return [
    buildCrabClip('CrabWalk', 0.68, 18, 'walk'),
    buildCrabClip('CrabFeed', 1.28, 22, 'feed'),
    buildCrabClip('CrabIdle', 2.8, 16, 'idle'),
  ];
}

/**
 * Normalizes any imported GLB/GLTF scene so its bottom-center rests cleanly at (0, 0, 0)
 * and its bounding height matches the ecosystem scale automatically.
 */
function normalizeImportedGlb(
  rawScene: THREE.Group,
  targetHeight: number,
  isFlora = false,
  slotId?: ModelSlotId,
): THREE.Group {
  const wrapper = new THREE.Group();
  rawScene.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rawScene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // For tikus (with straightened trailing tail), scale by torso height/width rather than tail-extended Z span
  // For flat wide stingray (ikan_kecil3.glb), scale smoothly by wingspan so it glides at a graceful ~1.55m
  const isStingray = slotId === 'ikan_kecil' && size.x > size.y * 2.2;
  const maxAxis =
    slotId === 'tikus'
      ? Math.max(size.y * 1.28, size.x * 0.85, 0.001)
      : isStingray
        ? Math.max(size.y, size.x * 0.48, size.z * 0.48, 0.001)
        : Math.max(size.y, size.x * 0.65, size.z * 0.65, 0.001);
  const effectiveTarget = isStingray ? targetHeight * 1.12 : targetHeight;
  const normScale = effectiveTarget / maxAxis;

  rawScene.scale.multiplyScalar(normScale);
  rawScene.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(rawScene);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  // Center X & Z and ground bottom flush at Y = 0 (center Y for swimming marine animals)
  rawScene.position.x -= scaledCenter.x;
  if (slotId === 'tikus') {
    const scaledH = scaledBox.max.y - scaledBox.min.y;
    const torsoCenterZ = scaledBox.max.z - scaledH * 0.96;
    rawScene.position.z -= torsoCenterZ;
  } else {
    rawScene.position.z -= scaledCenter.z;
  }
  const centerY = slotId === 'hiu' || slotId === 'ikan_kecil' || slotId === 'penyu';
  rawScene.position.y -= centerY ? scaledCenter.y : scaledBox.min.y;

  rawScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      }
      if (mesh.geometry) {
        mesh.geometry.userData.shared = true;
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        if (!mat) return;
        mat.userData.shared = true;
        // Fix common Sketchfab/FBX-to-GLB alphaMode: BLEND depth-sorting glitches & foliage leaf cards
        if (mat.transparent) {
          mat.depthWrite = true;
          if (mat.alphaTest === 0) {
            mat.alphaTest = isFlora ? 0.35 : 0.25;
          }
          if (isFlora) {
            mat.side = THREE.DoubleSide;
            mesh.receiveShadow = false;
          }
        }
        if ('envMapIntensity' in mat) {
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace;
          }
          std.envMapIntensity = isFlora ? 0.92 : 0.9;
          if (isFlora) {
            std.metalness = Math.min(std.metalness, 0.06);
            std.roughness = Math.max(std.roughness, 0.52);
          } else if (slotId === 'unta') {
            // Natural matte desert camel wool/hide instead of glossy 0.266 roughness
            std.metalness = Math.min(std.metalness, 0.04);
            std.roughness = Math.max(std.roughness, 0.78);
          } else if (slotId === 'hiu' || slotId === 'ikan_kecil') {
            // Wet iridescent underwater fish & shark scales
            std.metalness = Math.min(std.metalness, 0.08);
            std.roughness = THREE.MathUtils.clamp(std.roughness, 0.32, 0.52);
            std.envMapIntensity = 0.98;
          } else if (slotId === 'penyu') {
            // Smooth damp sea-turtle carapace & skin underwater
            std.metalness = Math.min(std.metalness, 0.06);
            std.roughness = THREE.MathUtils.clamp(std.roughness, 0.38, 0.58);
            std.envMapIntensity = 0.94;
          } else if (slotId === 'kepiting') {
            // Wet crustacean chitin shell on sandy seabed
            std.metalness = Math.min(std.metalness, 0.10);
            std.roughness = THREE.MathUtils.clamp(std.roughness, 0.34, 0.54);
            std.envMapIntensity = 0.95;
          } else if (slotId === 'katak') {
            // Moist paddy frog skin
            std.metalness = Math.min(std.metalness, 0.04);
            std.roughness = THREE.MathUtils.clamp(std.roughness, 0.42, 0.62);
          } else if (slotId === 'kalajengking') {
            // Rich desert chitin carapace without neon emissive blowout in daylight
            std.roughness = Math.max(std.roughness, 0.38);
            if (std.emissiveIntensity !== undefined) {
              std.emissiveIntensity = Math.min(std.emissiveIntensity, 0.24);
            }
          }
        }
      });
    }
  });

  wrapper.add(rawScene);
  return wrapper;
}

const DEFAULT_MODEL_ROTATION_Y: Partial<Record<ModelSlotId, number>> = {
  // Ecosystem actors move along local +X:
  // +Z-facing GLBs rotate +90deg; -Z-facing GLBs (katak.glb) rotate -90deg.
  harimau: 90,
  tikus: 90,
  ikan_kecil: 90,
  penyu: 90,
  hiu: 90,
  kepiting: 90,
  unta: 90,
  kalajengking: 90,
  katak: -90,
};

class CustomAssetRegistry {
  private gltfLoader = new GLTFLoader();
  private textureLoader = new THREE.TextureLoader();
  private models = new Map<ModelSlotId, LoadedGlbEntry>();
  private modelVariants = new Map<ModelSlotId, LoadedGlbEntry[]>();
  private textures = new Map<GroundTextureSlotId, LoadedTextureEntry>();
  private listeners = new Set<() => void>();
  private staticLoaded = false;

  constructor() {
    // Support legacy Sketchfab GLBs using KHR_materials_pbrSpecularGlossiness (e.g. hiu.glb)
    // which was removed from core Three.js r150+ GLTFLoader.
    this.gltfLoader.register((parser) => ({
      name: 'KHR_materials_pbrSpecularGlossiness',
      extendMaterialParams(materialIndex: number, materialParams: Record<string, unknown>) {
        const materialDef = parser.json.materials?.[materialIndex];
        const ext = materialDef?.extensions?.KHR_materials_pbrSpecularGlossiness;
        if (!ext) return null;

        const pending: Promise<unknown>[] = [];
        if (Array.isArray(ext.diffuseFactor)) {
          const [r, g, b, a] = ext.diffuseFactor;
          materialParams.color = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
          if (typeof a === 'number') materialParams.opacity = a;
        }
        if (ext.diffuseTexture) {
          pending.push(
            parser.assignTexture(materialParams, 'map', ext.diffuseTexture, THREE.SRGBColorSpace),
          );
        }
        const gloss = typeof ext.glossinessFactor === 'number' ? ext.glossinessFactor : 0.55;
        materialParams.roughness = THREE.MathUtils.clamp(1 - gloss * 0.65, 0.36, 0.85);
        materialParams.metalness = 0.05;
        return Promise.all(pending);
      },
    }));
  }

  private prepareSlotAnimations(
    slotId: ModelSlotId,
    scene: THREE.Group,
    animations: THREE.AnimationClip[],
  ): THREE.AnimationClip[] {
    if (slotId === 'rusa') return autoRigStaticDeerIfNeeded(scene, animations);
    if (slotId === 'harimau') return autoSynthesizeTigerClipsIfNeeded(animations);
    if (slotId === 'tikus') return autoRigStaticMouseIfNeeded(scene, animations);
    if (slotId === 'hiu') return autoRigStaticSharkIfNeeded(scene, animations);
    if (slotId === 'unta') return autoRigStaticCamelIfNeeded(scene, animations);
    if (slotId === 'katak') return autoPrepareFrogClipsIfNeeded(animations);
    if (slotId === 'kalajengking') return autoPrepareScorpionClipsIfNeeded(animations);
    if (slotId === 'ikan_kecil') return autoRigStaticFishIfNeeded(scene, animations);
    if (slotId === 'penyu') return autoRigStaticTurtleIfNeeded(scene, animations);
    if (slotId === 'kepiting') return autoRigStaticCrabIfNeeded(scene, animations);
    return animations;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  public getSummary(): CustomAssetSummary {
    const models: CustomAssetSummary['models'] = {};
    this.models.forEach((v, k) => {
      models[k] = {
        fileName: v.fileName,
        scaleMultiplier: v.scaleMultiplier,
        rotationYDeg: v.rotationYDeg,
        animCount: v.animations.length,
      };
    });
    const textures: CustomAssetSummary['textures'] = {};
    this.textures.forEach((v, k) => {
      textures[k] = { fileName: v.fileName };
    });
    return { models, textures };
  }

  /**
   * Automatically loads any static .glb or texture paths configured in STATIC_CODE_GLB_PATHS
   * and multi-variant pools configured in STATIC_CODE_GLB_VARIANTS.
   */
  public async preloadConfiguredCodeAssets(): Promise<void> {
    if (this.staticLoaded) return;
    this.staticLoaded = true;

    const tasks: Promise<void>[] = [];

    const loadGlbWithFallback = (urls: string[]) =>
      new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[]; loadedUrl: string } | null>(
        (resolve) => {
          const tryIndex = (idx: number) => {
            if (idx >= urls.length) {
              resolve(null);
              return;
            }
            const url = urls[idx];
            this.gltfLoader.load(
              url,
              (gltf) => {
                resolve({
                  scene: gltf.scene,
                  animations: gltf.animations || [],
                  loadedUrl: url,
                });
              },
              undefined,
              () => tryIndex(idx + 1),
            );
          };
          tryIndex(0);
        },
      );

    // 1. Multi-variant GLB slots (e.g. ikan_kecil -> angelfish, clownfish, stingray)
    const variantSlotSet = new Set<ModelSlotId>();
    (Object.entries(STATIC_CODE_GLB_VARIANTS) as Array<[ModelSlotId, string[] | undefined]>).forEach(
      ([slotId, urls]) => {
        if (!urls || urls.length === 0) return;
        variantSlotSet.add(slotId);
        const variantTasks = urls.map((url) => {
          const fileName = url.split('/').pop() || url;
          const candidateUrls = url.startsWith('/models/')
            ? [url, `/${fileName}`]
            : [url, `/models/${fileName}`];
          return loadGlbWithFallback(candidateUrls).then((result): LoadedGlbEntry | null => {
            if (!result) return null;
            const preparedAnims = this.prepareSlotAnimations(slotId, result.scene, result.animations);
            const targetH = TARGET_HEIGHT_MAP.get(slotId) ?? 1.4;
            const template = normalizeImportedGlb(
              result.scene,
              targetH,
              slotId.startsWith('flora_'),
              slotId,
            );
            return {
              slotId,
              fileName: result.loadedUrl.split('/').pop() || result.loadedUrl,
              template,
              animations: preparedAnims,
              scaleMultiplier: 1,
              rotationYDeg: DEFAULT_MODEL_ROTATION_Y[slotId] ?? 0,
            };
          });
        });

        tasks.push(
          Promise.all(variantTasks).then((entries) => {
            const valid = entries.filter((e): e is LoadedGlbEntry => e !== null);
            if (valid.length > 0) {
              this.modelVariants.set(slotId, valid);
              this.models.set(slotId, valid[0]);
            }
          }),
        );
      },
    );

    // 2. Single-model GLB slots
    (Object.entries(STATIC_CODE_GLB_PATHS) as Array<[ModelSlotId, string | undefined]>).forEach(
      ([slotId, url]) => {
        if (!url || !url.trim() || variantSlotSet.has(slotId)) return;
        const fileName = url.split('/').pop() || url;
        const candidateUrls = url.startsWith('/models/')
          ? [url, `/${fileName}`]
          : [url, `/models/${fileName}`];
        tasks.push(
          loadGlbWithFallback(candidateUrls).then((result) => {
            if (!result) return;
            const preparedAnims = this.prepareSlotAnimations(slotId, result.scene, result.animations);
            const targetH = TARGET_HEIGHT_MAP.get(slotId) ?? 1.4;
            const template = normalizeImportedGlb(
              result.scene,
              targetH,
              slotId.startsWith('flora_'),
              slotId,
            );
            this.models.set(slotId, {
              slotId,
              fileName: result.loadedUrl.split('/').pop() || result.loadedUrl,
              template,
              animations: preparedAnims,
              scaleMultiplier: 1,
              rotationYDeg: DEFAULT_MODEL_ROTATION_Y[slotId] ?? 0,
            });
          }),
        );
      },
    );

    (Object.entries(STATIC_CODE_TEXTURE_PATHS) as Array<[GroundTextureSlotId, string | undefined]>).forEach(
      ([slotId, url]) => {
        if (!url || !url.trim()) return;
        tasks.push(
          new Promise((resolve) => {
            this.textureLoader.load(
              url,
              (tex) => {
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.RepeatWrapping;
                tex.repeat.set(7, 7);
                this.textures.set(slotId, {
                  slotId,
                  fileName: url.split('/').pop() || url,
                  texture: tex,
                });
                resolve();
              },
              undefined,
              () => resolve(),
            );
          }),
        );
      },
    );

    if (tasks.length > 0) {
      await Promise.all(tasks);
      this.emit();
    }
  }

  public async uploadGlbFile(slotId: ModelSlotId, file: File): Promise<void> {
    const buffer = await file.arrayBuffer();
    const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
      (resolve, reject) => {
        this.gltfLoader.parse(
          buffer,
          '',
          (parsed) => resolve({ scene: parsed.scene, animations: parsed.animations || [] }),
          (err) => reject(err),
        );
      },
    );

    const preparedAnims = this.prepareSlotAnimations(slotId, gltf.scene, gltf.animations);
    const targetH = TARGET_HEIGHT_MAP.get(slotId) ?? 1.4;
    const template = normalizeImportedGlb(
      gltf.scene,
      targetH,
      slotId.startsWith('flora_'),
      slotId,
    );

    const entry: LoadedGlbEntry = {
      slotId,
      fileName: file.name,
      template,
      animations: preparedAnims,
      scaleMultiplier: 1,
      rotationYDeg: DEFAULT_MODEL_ROTATION_Y[slotId] ?? 0,
    };
    this.modelVariants.delete(slotId);
    this.models.set(slotId, entry);
    this.emit();
  }

  public async uploadGroundTextureFile(slotId: GroundTextureSlotId, file: File): Promise<void> {
    const objectUrl = URL.createObjectURL(file);
    try {
      const texture = await new Promise<THREE.Texture>((resolve, reject) => {
        this.textureLoader.load(
          objectUrl,
          (tex) => resolve(tex),
          undefined,
          (err) => reject(err),
        );
      });
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(7, 7);
      texture.needsUpdate = true;

      const prev = this.textures.get(slotId);
      if (prev) prev.texture.dispose();

      this.textures.set(slotId, {
        slotId,
        fileName: file.name,
        texture,
      });
      this.emit();
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  public updateModelTransform(
    slotId: ModelSlotId,
    scaleMultiplier: number,
    rotationYDeg: number,
  ): void {
    const entry = this.models.get(slotId);
    if (!entry) return;
    entry.scaleMultiplier = scaleMultiplier;
    entry.rotationYDeg = rotationYDeg;
    const variants = this.modelVariants.get(slotId);
    if (variants) {
      variants.forEach((v) => {
        v.scaleMultiplier = scaleMultiplier;
        v.rotationYDeg = rotationYDeg;
      });
    }
    this.emit();
  }

  public removeModel(slotId: ModelSlotId): void {
    this.modelVariants.delete(slotId);
    if (this.models.delete(slotId)) {
      this.emit();
    }
  }

  public removeTexture(slotId: GroundTextureSlotId): void {
    const existing = this.textures.get(slotId);
    if (existing) {
      existing.texture.dispose();
      this.textures.delete(slotId);
      this.emit();
    }
  }

  public clearAll(): void {
    this.models.clear();
    this.modelVariants.clear();
    this.textures.forEach((t) => t.texture.dispose());
    this.textures.clear();
    this.emit();
  }

  public hasModel(slotId: ModelSlotId): boolean {
    return this.models.has(slotId);
  }

  public getGroundTexture(biomeId: BiomeId): THREE.Texture | null {
    return this.textures.get(`tex_${biomeId}`)?.texture ?? null;
  }

  /**
   * Clones a loaded GLB (safely supporting SkinnedMesh rigs via SkeletonUtils)
   * and returns an optional AnimationMixer ready to play embedded GLB clips.
   */
  public instantiateModel(
    slotId: ModelSlotId,
    variantIndex = 0,
  ): {
    group: THREE.Group;
    mixer?: THREE.AnimationMixer;
    action?: THREE.AnimationAction;
    runAction?: THREE.AnimationAction;
    actions?: Record<string, THREE.AnimationAction>;
    scaleMultiplier: number;
  } | null {
    const variants = this.modelVariants.get(slotId);
    const entry =
      variants && variants.length > 0
        ? variants[Math.abs(variantIndex) % variants.length]
        : this.models.get(slotId);
    if (!entry) return null;

    const container = new THREE.Group();
    const cloned = SkeletonUtils.clone(entry.template);
    cloned.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        obj.frustumCulled = false;
      }
    });
    cloned.scale.setScalar(entry.scaleMultiplier);
    cloned.rotation.y = THREE.MathUtils.degToRad(entry.rotationYDeg);
    container.add(cloned);

    let mixer: THREE.AnimationMixer | undefined;
    let action: THREE.AnimationAction | undefined;
    let runAction: THREE.AnimationAction | undefined;
    let actions: Record<string, THREE.AnimationAction> | undefined;
    if (entry.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      actions = {};

      entry.animations.forEach((clip, idx) => {
        const act = mixer!.clipAction(clip);
        if (clip.duration > 0) {
          act.time = Math.random() * clip.duration;
        }
        act.setEffectiveWeight(idx === 0 ? 1 : 0);
        act.play();

        const rawName = (clip.name || '').toLowerCase();
        if (/walk|swim|pace/i.test(rawName)) actions!.walk = act;
        else if (/run|canter|gallop|hunt|dart/i.test(rawName)) actions!.run = act;
        else if (/jump|hop/i.test(rawName)) actions!.jump = act;
        else if (/defend/i.test(rawName)) actions!.defend = act;
        else if (/stalk|sneak|prowl/i.test(rawName)) actions!.stalk = act;
        else if (/pounce|leap|attack/i.test(rawName)) actions!.pounce = act;
        else if (/feed|prey|bite|eat/i.test(rawName)) actions!.feed = act;
        else if (/collapse|down|fallen/i.test(rawName)) actions!.collapsed = act;
        else if (/graze/i.test(rawName)) actions!.graze = act;
        else if (/rest|sit|lie|sleep/i.test(rawName)) actions!.rest = act;
        else if (/idle|alert|stand|glide/i.test(rawName)) actions!.idle = act;

        if (idx === 0) {
          action = act;
          action.timeScale =
            slotId === 'rusa' ||
            slotId === 'hiu' ||
            slotId === 'unta' ||
            slotId === 'katak' ||
            slotId === 'kalajengking' ||
            slotId === 'ikan_kecil' ||
            slotId === 'penyu' ||
            slotId === 'kepiting'
              ? 1.0
              : 0.92;
        } else if (idx === 1) {
          runAction = act;
        }
      });

      if (!actions.walk && action) actions.walk = action;
      if (!actions.run && runAction) actions.run = runAction;
    }

    return { group: container, mixer, action, runAction, actions, scaleMultiplier: entry.scaleMultiplier };
  }
}

export const customAssetStore = new CustomAssetRegistry();
