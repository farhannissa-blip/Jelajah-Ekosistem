import * as THREE from 'three';
import { AnimalModelType } from '../../types/ecosystem';
import {
  animateSumatranTigerRig,
  createSumatranTigerModel,
  type SumatranTigerRig,
} from './sumatranTiger';
import {
  animateCamelRig,
  animateDesertEagleRig,
  animateScorpionRig,
  type CamelRig,
  createCamelModel,
  createDesertEagleModel,
  createScorpionModel,
  type DesertEagleRig,
  type EagleFlightHint,
  type ScorpionRig,
} from './desertAnimals';
import {
  animateMountainGoatRig,
  createMountainGoatModel,
  type MountainGoatRig,
} from './mountainGoat';
import {
  animateCoyoteRig,
  animateDesertInsectRig,
  animateDesertLizardRig,
  animateFennecFoxRig,
  animateJackrabbitRig,
  animateKangarooRatRig,
  animateRattlesnakeRig,
  type CoyoteRig,
  createCoyoteModel,
  createDesertInsectModel,
  createDesertLizardModel,
  createFennecFoxModel,
  createJackrabbitModel,
  createKangarooRatModel,
  createRattlesnakeModel,
  type DesertInsectRig,
  type DesertLizardRig,
  type FennecBehaviorHint,
  type FennecFoxRig,
  type JackrabbitRig,
  type KangarooRatRig,
  type RattlesnakeRig,
} from './desertExtraAnimals';

/**
 * Shared-Geometry & Shared-Material Articulated Procedural Animal Models.
 * Keeps every distinct composite silhouette and articulated limb/wing/tail/slither
 * animation while drastically reducing draw-call shader switches & vertex counts on HP/iPad.
 */

export interface ReticulatedPythonRig {
  bodyGeo: THREE.BufferGeometry;
  headGroup: THREE.Group;
  tongue: THREE.Object3D;
  rings: number;
  radialCols: number;
  totalLength: number;
  ringS: Float32Array;
  ringBaseX: Float32Array;
  ringRadius: Float32Array;
  shapeRight: Float32Array;
  shapeUp: Float32Array;
  spineX: Float32Array;
  spineZ: Float32Array;
  tanX: Float32Array;
  tanZ: Float32Array;
}

export interface WildlifePoseHint {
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
  gaitPhase?: number;
  eagleHint?: EagleFlightHint;
  fennecHint?: FennecBehaviorHint;
}

export interface AnimatedActorParts {
  legs?: THREE.Object3D[];
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  tail?: THREE.Object3D;
  segments?: THREE.Object3D[];
  head?: THREE.Object3D;
  body?: THREE.Object3D;
  pythonRig?: ReticulatedPythonRig;
  tigerRig?: SumatranTigerRig;
  desertEagleRig?: DesertEagleRig;
  camelRig?: CamelRig;
  scorpionRig?: ScorpionRig;
  goatRig?: MountainGoatRig;
  kangarooRatRig?: KangarooRatRig;
  desertInsectRig?: DesertInsectRig;
  jackrabbitRig?: JackrabbitRig;
  desertLizardRig?: DesertLizardRig;
  fennecFoxRig?: FennecFoxRig;
  rattlesnakeRig?: RattlesnakeRig;
  coyoteRig?: CoyoteRig;
  kind: AnimalModelType;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

function g<T extends THREE.BufferGeometry>(key: string, fn: () => T): T {
  const cached = geoCache.get(key);
  if (cached) return cached as T;
  const created = fn();
  created.userData.shared = true;
  geoCache.set(key, created);
  return created;
}

function m<T extends THREE.Material>(key: string, fn: () => T): T {
  const cached = matCache.get(key);
  if (cached) return cached as T;
  const created = fn();
  created.userData.shared = true;
  matCache.set(key, created);
  return created;
}

function makeEye(r = 0.055): THREE.Mesh {
  const mat = m('animal_eye_mat', () => new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.08, metalness: 0.25 }));
  const geo = g('animal_eye_unit', () => new THREE.SphereGeometry(1, 6, 5));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(r);
  return mesh;
}

// ============================================================================
// ULTRA-REALISTIC 3D GIANT RETICULATED PYTHON (Malayopython reticulatus)
// Cached PBR Scale Textures, Anatomical Sculpted Head, & Seamless Muscular Rig
// ============================================================================

interface ReticulatedPythonAssets {
  bodyMat: THREE.MeshPhysicalMaterial;
  headMat: THREE.MeshPhysicalMaterial;
  jawMat: THREE.MeshPhysicalMaterial;
  eyeMat: THREE.MeshPhysicalMaterial;
  nostrilMat: THREE.MeshStandardMaterial;
  tongueMat: THREE.MeshStandardMaterial;
}

let cachedPythonAssets: ReticulatedPythonAssets | null = null;

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getReticulatedPythonAssets(): ReticulatedPythonAssets {
  if (cachedPythonAssets) return cachedPythonAssets;

  // 1. High-resolution 1024x512 Reticulated Python Body PBR Maps (Albedo + Bump + Roughness)
  const W = 1024;
  const H = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(W, H);
  const aData = aImg.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(W, H);
  const bData = bImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(W, H);
  const rData = rImg.data;

  // Tile counts: 3 full interlocking diamond reticulated cycles along u;
  // v = 0 & 1 is dorsal spine, v = 0.25 & 0.75 are flanks, v = 0.5 is ventral belly
  const diamondCyclesU = 3;
  const scaleCols = 68;
  const scaleRows = 32;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    // Distance from dorsal midline: 0 at top crest (v=0 or v=1), 1 at belly center (v=0.5)
    const distFromDorsal = 1 - Math.abs(v * 2 - 1);
    const bellyBlend = THREE.MathUtils.smoothstep(distFromDorsal, 0.72, 0.88);
    const flankZone = Math.exp(-Math.pow((distFromDorsal - 0.54) / 0.17, 2));

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const idx = (y * W + x) * 4;

      // Subtle organic warp so reticulated net looks like real living hide
      const warpU =
        u * diamondCyclesU +
        0.028 * Math.sin(v * Math.PI * 6 + u * Math.PI * 6) +
        0.015 * Math.cos(u * Math.PI * 12);
      const warpV =
        distFromDorsal +
        0.022 * Math.sin(u * Math.PI * 2 * diamondCyclesU * 2) +
        0.012 * Math.cos(v * Math.PI * 8);

      // Primary dorsal diamond saddle coordinates (periodic in U)
      const cellU = ((warpU % 1) + 1) % 1; // 0..1
      const du = Math.abs(cellU - 0.5) * 2; // 0 at diamond center, 1 at X-bridge
      const dv = warpV;

      // Iconic reticulated diamond & X-lattice distance fields
      const dorsalDiamond = du * 0.82 + dv * 1.45;
      // Offset lateral cream/ivory ocelli (eye-spots along flanks between diamonds)
      const flankCellU = (((warpU + 0.5) % 1) + 1) % 1;
      const fdu = Math.abs(flankCellU - 0.5) * 2;
      const fdv = Math.abs(distFromDorsal - 0.50) * 3.1;
      const lateralOcellus = fdu * 0.92 + fdv * 1.05;

      // Secondary lower-flank dark reticulated mesh
      const subLattice = Math.abs(Math.sin((warpU * 2 + distFromDorsal * 1.35) * Math.PI));

      // Base warm golden-olive / ochre python skin
      let r = 178;
      let gCol = 136;
      let b = 66;

      // Rich burnt-umber / chestnut-brown dorsal diamond center
      if (dorsalDiamond < 0.62) {
        const innerT = THREE.MathUtils.clamp(dorsalDiamond / 0.62, 0, 1);
        // Warm golden-amber glow near center fading to rich mahogany-brown
        r = THREE.MathUtils.lerp(168, 108, innerT * innerT);
        gCol = THREE.MathUtils.lerp(116, 63, innerT * innerT);
        b = THREE.MathUtils.lerp(46, 26, innerT * innerT);
      } else if (dorsalDiamond < 0.78) {
        // Bold jet-black reticulated lattice outline
        const edgeT = Math.abs((dorsalDiamond - 0.70) / 0.08);
        const darkFactor = 1 - THREE.MathUtils.smoothstep(edgeT, 0.45, 1.0);
        r = THREE.MathUtils.lerp(r, 18, darkFactor);
        gCol = THREE.MathUtils.lerp(gCol, 15, darkFactor);
        b = THREE.MathUtils.lerp(b, 13, darkFactor);
      } else if (dorsalDiamond < 0.92) {
        // Bright burnished gold / cream-gold halo framing the black net
        const goldT = 1 - Math.abs((dorsalDiamond - 0.85) / 0.07);
        r = THREE.MathUtils.lerp(r, 224, goldT * 0.78);
        gCol = THREE.MathUtils.lerp(gCol, 186, goldT * 0.78);
        b = THREE.MathUtils.lerp(b, 102, goldT * 0.78);
      }

      // Authentic ivory-cream lateral diamond ocelli with jet-black frame along flanks
      if (lateralOcellus < 0.68 && distFromDorsal > 0.24 && distFromDorsal < 0.78) {
        if (lateralOcellus < 0.36) {
          // Creamy ivory diamond center
          const cT = THREE.MathUtils.clamp(lateralOcellus / 0.36, 0, 1);
          r = THREE.MathUtils.lerp(240, 208, cT);
          gCol = THREE.MathUtils.lerp(225, 186, cT);
          b = THREE.MathUtils.lerp(184, 138, cT);
        } else if (lateralOcellus < 0.56) {
          // Velvety black ring framing each lateral cream spot
          const ringT = 1 - Math.abs((lateralOcellus - 0.46) / 0.10);
          const bf = THREE.MathUtils.smoothstep(ringT, 0.05, 0.75);
          r = THREE.MathUtils.lerp(r, 20, bf);
          gCol = THREE.MathUtils.lerp(gCol, 17, bf);
          b = THREE.MathUtils.lerp(b, 14, bf);
        } else {
          // Warm golden-tan outer border
          r = THREE.MathUtils.lerp(r, 204, 0.55);
          gCol = THREE.MathUtils.lerp(gCol, 162, 0.55);
          b = THREE.MathUtils.lerp(b, 86, 0.55);
        }
      }

      // Subtle dark flank reticulation accents
      if (flankZone > 0.15 && subLattice < 0.13) {
        const sf = (1 - subLattice / 0.13) * flankZone * 0.65;
        r = THREE.MathUtils.lerp(r, 26, sf);
        gCol = THREE.MathUtils.lerp(gCol, 22, sf);
        b = THREE.MathUtils.lerp(b, 18, sf);
      }

      // Ventral belly transition: pale creamy ivory with subtle lateral brown flecks
      if (bellyBlend > 0.001) {
        const fleckNoise = hash2D(Math.floor(u * 90), Math.floor(v * 40));
        const fleck = distFromDorsal < 0.87 && fleckNoise > 0.76 ? 0.35 : 0;
        const br = THREE.MathUtils.lerp(236, 120, fleck);
        const bg = THREE.MathUtils.lerp(224, 102, fleck);
        const bb = THREE.MathUtils.lerp(192, 74, fleck);
        r = THREE.MathUtils.lerp(r, br, bellyBlend);
        gCol = THREE.MathUtils.lerp(gCol, bg, bellyBlend);
        b = THREE.MathUtils.lerp(b, bb, bellyBlend);
      }

      // Individual overlapping reptilian scales (imbricated rhombic dorsal scales vs broad ventral scutes)
      let scaleCrown = 0.75;
      let scaleCrease = 0.0;
      let scaleJitter = 0.0;

      if (bellyBlend > 0.62) {
        // Broad overlapping transverse ventral belly scutes
        const scuteU = (u * 52) % 1;
        const scuteEdge = scuteU < 0.11 ? scuteU / 0.11 : 1.0;
        scaleCrown = 0.58 + 0.42 * Math.sin(scuteU * Math.PI);
        scaleCrease = 1.0 - scuteEdge;
        scaleJitter = (hash2D(Math.floor(u * 52), 7) - 0.5) * 0.05;
      } else {
        // Staggered hexagonal/diamond overlapping python scales
        const sy = v * scaleRows;
        const rowIdx = Math.floor(sy);
        const sx = u * scaleCols + (rowIdx % 2 === 0 ? 0 : 0.5);
        const colIdx = Math.floor(sx);
        const fu = sx - colIdx - 0.5; // -0.5..0.5
        const fv = sy - rowIdx - 0.5; // -0.5..0.5
        // Rhombic scale distance (slightly elongated along body length)
        const scaleDist = Math.abs(fu) * 1.18 + Math.abs(fv) * 1.32;
        const inside = THREE.MathUtils.clamp(1.0 - scaleDist, 0, 1);
        scaleCrown = Math.pow(inside, 0.55);
        scaleCrease = THREE.MathUtils.smoothstep(scaleDist, 0.76, 1.02);
        scaleJitter = (hash2D(colIdx, rowIdx) - 0.5) * 0.11;
      }

      // Apply organic per-scale tonal nuance, micro-ridge specular warmth, and dark inter-scale shadows
      const shadeMul = (0.84 + scaleCrown * 0.24 + scaleJitter) * (1.0 - scaleCrease * 0.42);
      const specLift = Math.pow(scaleCrown, 3.0) * 14;

      aData[idx] = THREE.MathUtils.clamp(Math.round(r * shadeMul + specLift), 0, 255);
      aData[idx + 1] = THREE.MathUtils.clamp(Math.round(gCol * shadeMul + specLift * 0.9), 0, 255);
      aData[idx + 2] = THREE.MathUtils.clamp(Math.round(b * shadeMul + specLift * 0.7), 0, 255);
      aData[idx + 3] = 255;

      // Bump map: crisp raised scale domes (bright) and recessed skin grooves (dark)
      const bumpVal = THREE.MathUtils.clamp(
        Math.round(52 + scaleCrown * 195 - scaleCrease * 42),
        0,
        255,
      );
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;

      // Roughness map: glossy wet scale crowns (low roughness ~0.24) vs satin creases (~0.72)
      const roughVal = THREE.MathUtils.clamp(
        Math.round(62 + (1 - scaleCrown) * 95 + scaleCrease * 60),
        0,
        255,
      );
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.wrapT = THREE.RepeatWrapping;
  albedoTex.anisotropy = 8;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.anisotropy = 8;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.anisotropy = 8;

  // 2. Authentic Reticulated Python Head Crown Texture (512x512)
  // Signature golden-tan crown, razor-thin black median stripe, and dark post-ocular cheek stripes
  const headCanvas = document.createElement('canvas');
  headCanvas.width = 512;
  headCanvas.height = 512;
  const hCtx = headCanvas.getContext('2d')!;
  const hImg = hCtx.createImageData(512, 512);
  const hData = hImg.data;

  for (let y = 0; y < 512; y++) {
    const v = y / 512; // 0 & 1 = top dorsal midline, 0.25/0.75 = cheeks/eyes, 0.5 = chin
    const dorsalDist = 1 - Math.abs(v * 2 - 1); // 0 top, 1 chin
    for (let x = 0; x < 512; x++) {
      const u = x / 512; // 0 back of neck -> 1 snout tip
      const idx = (y * 512 + x) * 4;

      // Warm golden-olive / champagne-tan head base typical of Malayopython reticulatus
      let r = THREE.MathUtils.lerp(174, 198, u);
      let gCol = THREE.MathUtils.lerp(140, 162, u);
      let b = THREE.MathUtils.lerp(76, 94, u);

      // Creamy buff upper lips & pale ivory throat
      const lipBlend = THREE.MathUtils.smoothstep(dorsalDist, 0.52, 0.78);
      r = THREE.MathUtils.lerp(r, 232, lipBlend);
      gCol = THREE.MathUtils.lerp(gCol, 218, lipBlend);
      b = THREE.MathUtils.lerp(b, 178, lipBlend);

      // Iconic thin jet-black median crown stripe from snout tip to back of skull
      const medianBand = dorsalDist < 0.045 && u > 0.04 && u < 0.94
        ? 1.0 - THREE.MathUtils.smoothstep(dorsalDist, 0.018, 0.045)
        : 0;
      if (medianBand > 0.01) {
        r = THREE.MathUtils.lerp(r, 20, medianBand * 0.92);
        gCol = THREE.MathUtils.lerp(gCol, 16, medianBand * 0.92);
        b = THREE.MathUtils.lerp(b, 14, medianBand * 0.92);
      }

      // Signature dark diagonal post-ocular stripe sweeping back from behind each eye to jaw angle
      const targetDiagV = 0.30 + (0.62 - u) * 0.34;
      const diagDist = Math.abs(dorsalDist - targetDiagV);
      if (u > 0.08 && u < 0.62 && diagDist < 0.055) {
        const stripeF = (1 - diagDist / 0.055) * THREE.MathUtils.smoothstep(u, 0.08, 0.22);
        r = THREE.MathUtils.lerp(r, 24, stripeF * 0.88);
        gCol = THREE.MathUtils.lerp(gCol, 19, stripeF * 0.88);
        b = THREE.MathUtils.lerp(b, 15, stripeF * 0.88);
      }

      // Subtle dark brow shadow right over the eyes & subtle scale grain
      const sx = (u * 34) % 1 - 0.5;
      const sy = (v * 28) % 1 - 0.5;
      const plateShade = 0.91 + 0.14 * Math.max(0, 1 - (Math.abs(sx) + Math.abs(sy)) * 1.45);
      const grain = (hash2D(Math.floor(u * 42), Math.floor(v * 34)) - 0.5) * 0.06;

      hData[idx] = THREE.MathUtils.clamp(Math.round(r * (plateShade + grain)), 0, 255);
      hData[idx + 1] = THREE.MathUtils.clamp(Math.round(gCol * (plateShade + grain)), 0, 255);
      hData[idx + 2] = THREE.MathUtils.clamp(Math.round(b * (plateShade + grain)), 0, 255);
      hData[idx + 3] = 255;
    }
  }
  hCtx.putImageData(hImg, 0, 0);
  const headTex = new THREE.CanvasTexture(headCanvas);
  headTex.colorSpace = THREE.SRGBColorSpace;
  headTex.wrapT = THREE.RepeatWrapping;
  headTex.anisotropy = 8;

  // 3. Photorealistic Fiery-Amber Eye with Crisp Black Vertical Slit Pupil (256x256)
  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 256;
  eyeCanvas.height = 256;
  const eCtx = eyeCanvas.getContext('2d')!;
  const grad = eCtx.createRadialGradient(128, 128, 18, 128, 128, 126);
  grad.addColorStop(0.0, '#f59e0b');
  grad.addColorStop(0.45, '#d97706');
  grad.addColorStop(0.78, '#9a3412');
  grad.addColorStop(1.0, '#291006');
  eCtx.fillStyle = grad;
  eCtx.fillRect(0, 0, 256, 256);

  // Fine radial amber iris striations
  eCtx.save();
  eCtx.translate(128, 128);
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    eCtx.strokeStyle = i % 2 === 0 ? 'rgba(254, 215, 110, 0.28)' : 'rgba(67, 20, 7, 0.30)';
    eCtx.lineWidth = 2;
    eCtx.beginPath();
    eCtx.moveTo(Math.cos(ang) * 26, Math.sin(ang) * 26);
    eCtx.lineTo(Math.cos(ang) * 114, Math.sin(ang) * 114);
    eCtx.stroke();
  }
  // Sharp glossy black vertical slit pupil (cat-like python pupil)
  eCtx.fillStyle = '#050404';
  eCtx.beginPath();
  eCtx.ellipse(0, 0, 16, 76, 0, 0, Math.PI * 2);
  eCtx.fill();
  // Subtle golden rim around pupil
  eCtx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  eCtx.lineWidth = 2.5;
  eCtx.stroke();
  eCtx.restore();

  const eyeTex = new THREE.CanvasTexture(eyeCanvas);
  eyeTex.colorSpace = THREE.SRGBColorSpace;

  const bodyMat = m('reticulated_python_body_mat', () =>
    new THREE.MeshPhysicalMaterial({
      map: albedoTex,
      bumpMap: bumpTex,
      bumpScale: 0.034,
      roughnessMap: roughTex,
      roughness: 0.86,
      metalness: 0.04,
      clearcoat: 0.54,
      clearcoatRoughness: 0.24,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xcfa85a),
      sheenRoughness: 0.42,
    }),
  );

  const headMat = m('reticulated_python_head_mat', () =>
    new THREE.MeshPhysicalMaterial({
      map: headTex,
      bumpMap: bumpTex,
      bumpScale: 0.018,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.58,
      clearcoatRoughness: 0.22,
    }),
  );

  const jawMat = m('reticulated_python_jaw_mat', () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xe6d9b4,
      bumpMap: bumpTex,
      bumpScale: 0.014,
      roughness: 0.46,
      metalness: 0.02,
      clearcoat: 0.32,
      clearcoatRoughness: 0.34,
    }),
  );

  const eyeMat = m('reticulated_python_eye_mat', () =>
    new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      roughness: 0.04,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      emissive: new THREE.Color(0x3a1803),
      emissiveIntensity: 0.28,
    }),
  );

  const nostrilMat = m('reticulated_python_nostril_mat', () =>
    new THREE.MeshStandardMaterial({
      color: 0x16110e,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );

  const tongueMat = m('reticulated_python_tongue_mat', () =>
    new THREE.MeshStandardMaterial({
      color: 0x3b0b12,
      roughness: 0.22,
      metalness: 0.05,
    }),
  );

  cachedPythonAssets = { bodyMat, headMat, jawMat, eyeMat, nostrilMat, tongueMat };
  return cachedPythonAssets;
}

/**
 * Custom anatomically sculpted spear-shaped Malayopython reticulatus cranium & snout.
 * Faces +X forward, +Y up, +Z right. Outward-facing normals verified mathematically.
 */
function buildReticulatedPythonHeadGeo(): THREE.BufferGeometry {
  return g('reticulated_python_cranium_geo', () => {
    // Stations from neck base (-0.04) -> wide muscular temporal jaw -> brow -> elongated rounded snout tip (+0.29)
    // [x, halfWidth, topY, bottomY, browLift]
    const stations: [number, number, number, number, number][] = [
      [-0.045, 0.068, 0.058, -0.048, 0.0],
      [0.005, 0.094, 0.064, -0.044, 0.0],
      [0.055, 0.112, 0.066, -0.036, 0.004], // Wide muscular posterior jaw/temporal bulge
      [0.100, 0.104, 0.063, -0.028, 0.009], // Supraocular brow ridge over eyes
      [0.145, 0.086, 0.056, -0.022, 0.007], // Eye socket level
      [0.190, 0.068, 0.047, -0.018, 0.002], // Sleek tapering snout
      [0.232, 0.052, 0.038, -0.015, 0.0],   // Nostril bridge
      [0.264, 0.036, 0.027, -0.011, 0.0],   // Anterior snout taper
      [0.284, 0.016, 0.014, -0.006, 0.0],   // Rostral tip curve
      [0.292, 0.002, 0.004, -0.002, 0.0],   // Smooth closed snout tip
    ];

    const radialSegs = 16;
    const cols = radialSegs + 1;
    const rows = stations.length;
    const positions = new Float32Array(rows * cols * 3);
    const uvs = new Float32Array(rows * cols * 2);
    const indices: number[] = [];

    for (let i = 0; i < rows; i++) {
      const [sx, hw, topY, botY, browLift] = stations[i];
      const u = i / (rows - 1);
      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const theta = v * Math.PI * 2; // 0 = dorsal crown (+Y), pi/2 = +Z right, pi = mouth/chin (-Y)
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Flatten crown subtly & add supraocular brow ridges at +/- 38 deg from dorsal midline
        const browRidge = browLift * Math.exp(-Math.pow((Math.abs(sinT) - 0.62) / 0.24, 2)) * Math.max(0, cosT);
        // Slightly fuller rounded cheek/lip contour
        const sideBulge = 1.0 + 0.08 * Math.pow(Math.abs(sinT), 2);
        const px = sx;
        const py = (cosT >= 0 ? cosT * topY : -cosT * botY) + browRidge;
        const pz = sinT * hw * sideBulge;

        const vi = (i * cols + j) * 3;
        positions[vi] = px;
        positions[vi + 1] = py;
        positions[vi + 2] = pz;

        const uvi = (i * cols + j) * 2;
        uvs[uvi] = u;
        uvs[uvi + 1] = v;
      }
    }

    // As i increases, x increases (+X). dP/di = (+1, 0, 0), dP/dtheta at top = (0, 0, +1).
    // (dP/dtheta) x (dP/di) = (0, 0, 1) x (1, 0, 0) = (0, +1, 0) OUTWARD!
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * cols + j;
        const b = (i + 1) * cols + j;
        const c = i * cols + (j + 1);
        const d = (i + 1) * cols + (j + 1);
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

function buildReticulatedPythonJawGeo(): THREE.BufferGeometry {
  return g('reticulated_python_jaw_geo', () => {
    const stations: [number, number, number, number][] = [
      [-0.015, 0.072, -0.014, -0.048],
      [0.055, 0.092, -0.014, -0.046],
      [0.125, 0.078, -0.012, -0.039],
      [0.195, 0.054, -0.010, -0.030],
      [0.248, 0.032, -0.008, -0.020],
      [0.272, 0.010, -0.006, -0.011],
    ];
    const radialSegs = 12;
    const cols = radialSegs + 1;
    const rows = stations.length;
    const positions = new Float32Array(rows * cols * 3);
    const uvs = new Float32Array(rows * cols * 2);
    const indices: number[] = [];

    for (let i = 0; i < rows; i++) {
      const [sx, hw, topY, botY] = stations[i];
      const midY = (topY + botY) * 0.5;
      const halfH = (topY - botY) * 0.5;
      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const theta = v * Math.PI * 2;
        const vi = (i * cols + j) * 3;
        positions[vi] = sx;
        positions[vi + 1] = midY + Math.cos(theta) * halfH;
        positions[vi + 2] = Math.sin(theta) * hw;
        const uvi = (i * cols + j) * 2;
        uvs[uvi] = i / (rows - 1);
        uvs[uvi + 1] = v;
      }
    }

    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * cols + j;
        const b = (i + 1) * cols + j;
        const c = i * cols + (j + 1);
        const d = (i + 1) * cols + (j + 1);
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });
}

function updateReticulatedPythonPose(rig: ReticulatedPythonRig, t: number, speedMult: number): void {
  const {
    bodyGeo,
    headGroup,
    tongue,
    rings,
    radialCols,
    ringS,
    ringBaseX,
    ringRadius,
    shapeRight,
    shapeUp,
    spineX,
    spineZ,
    tanX,
    tanZ,
  } = rig;

  const wavePhase = t * 3.65 * speedMult;
  const waveFreq = 7.4;

  // 1. Compute smooth travelling serpentine S-wave spine with realistic arc-length foreshortening
  let accX = ringBaseX[0];
  for (let i = 0; i < rings; i++) {
    const s = ringS[i];
    // Natural python lateral undulation envelope: steadier head, powerful sweeping midbody coils, fluid tail
    const amp = 0.085 + 0.255 * Math.sin(Math.min(1, s * 1.18) * Math.PI * 0.86) + 0.065 * s;
    const z = Math.sin(wavePhase - s * waveFreq) * amp + Math.sin(wavePhase * 0.5 - s * 3.4) * 0.045 * s;
    spineZ[i] = z;

    if (i === 0) {
      spineX[0] = accX;
    } else {
      const ds = ringBaseX[i - 1] - ringBaseX[i];
      const dz = spineZ[i] - spineZ[i - 1];
      const dx = Math.sqrt(Math.max(ds * ds * 0.38, ds * ds - dz * dz * 0.72));
      accX -= dx;
      spineX[i] = accX;
    }
  }

  // Re-center midbody cleanly around x = 0 so turns pivot smoothly over contact shadow
  const midIdx = Math.floor(rings * 0.36);
  const shiftX = -spineX[midIdx];
  for (let i = 0; i < rings; i++) {
    spineX[i] += shiftX;
  }

  // 2. Compute smooth forward (+X direction) unit tangents along the spine
  for (let i = 0; i < rings; i++) {
    const prev = Math.max(0, i - 1);
    const next = Math.min(rings - 1, i + 1);
    const dx = spineX[prev] - spineX[next];
    const dz = spineZ[prev] - spineZ[next];
    const len = Math.hypot(dx, dz) || 1;
    tanX[i] = dx / len;
    tanZ[i] = dz / len;
  }

  // 3. Sweep anatomical cross-section along spine (zero GC allocations)
  const posAttr = bodyGeo.getAttribute('position') as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;

  for (let i = 0; i < rings; i++) {
    const s = ringS[i];
    const sx = spineX[i];
    const sz = spineZ[i];
    const tx = tanX[i];
    const tz = tanZ[i];
    // Right vector = Forward x Up = (tx, 0, tz) x (0, 1, 0) = (-tz, 0, tx)
    const rx = -tz;
    const rz = tx;
    const rad = ringRadius[i];

    // Gentle natural neck lift right behind the head, heavy belly grounded along rest of body
    const neckLift = Math.pow(Math.max(0, 1 - s / 0.14), 2) * 0.036;
    const centerY = rad * 0.78 + 0.008 + neckLift;

    const baseOffset = i * radialCols * 3;
    for (let j = 0; j < radialCols; j++) {
      const localRight = shapeRight[j] * rad;
      const localUp = shapeUp[j] * rad;
      const vi = baseOffset + j * 3;
      posArr[vi] = sx + rx * localRight;
      posArr[vi + 1] = Math.max(0.005, centerY + localUp);
      posArr[vi + 2] = sz + rz * localRight;
    }
  }

  posAttr.needsUpdate = true;
  bodyGeo.computeVertexNormals();

  // 4. Attach & orient sculpted anatomical head seamlessly onto neck ring 0
  const headBaseY = ringRadius[0] * 0.78 + 0.044;
  headGroup.position.set(spineX[0], headBaseY, spineZ[0]);
  const neckYaw = Math.atan2(-tanZ[0], tanX[0]);
  const subtleSearchYaw = Math.sin(t * 1.15) * 0.11;
  headGroup.rotation.set(0, neckYaw + subtleSearchYaw, 0.045 + Math.sin(t * 1.7) * 0.025);

  // 5. Realistic intermittent forked-tongue flicking (flicks briefly every ~3.4 seconds)
  const flickCycle = (t * 0.95) % 3.4;
  if (flickCycle < 0.42) {
    const flickEnv = Math.sin((flickCycle / 0.42) * Math.PI);
    tongue.visible = true;
    tongue.scale.set(0.35 + flickEnv * 0.85, 1, 1);
    tongue.position.x = 0.255 + flickEnv * 0.045;
    tongue.rotation.z = Math.sin(t * 42) * 0.24 * flickEnv;
  } else {
    tongue.visible = false;
  }
}

// Pre-allocated scratch vectors/basis for zero-GC 3D world-space python spline deformation
const _pyFwd = new THREE.Vector3();
const _pyUp = new THREE.Vector3();
const _pyRight = new THREE.Vector3();
const _pyTrueUp = new THREE.Vector3();
const _pyPrevRight = new THREE.Vector3();
const _pyHeadMat = new THREE.Matrix4();
const _pyHeadQuat = new THREE.Quaternion();
const _pyLocalEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _pyLocalQuat = new THREE.Quaternion();

/**
 * Deforms the Giant Reticulated Python's seamless 36-ring muscular tubular mesh & sculpted head
 * along an arbitrary 3D world-space spine (ground terrain contour, vertical tree trunk spiral,
 * or canopy branch), transformed cleanly into the actor group's local space around an anchor.
 * Guarantees twist-free parallel-transport cross-sections so the flattened ventral belly always
 * hugs the ground or tree bark without clipping or rigid-body rotation artifacts.
 */
export function updateReticulatedPythonWorldSpine(
  rig: ReticulatedPythonRig,
  spineWorldPos: Float32Array, // length >= rings * 3 (x,y,z for ring 0=neck..rings-1=tail tip)
  spineWorldUp: Float32Array,  // length >= rings * 3 (surface outward/up unit normal per ring)
  anchorX: number,
  anchorY: number,
  anchorZ: number,
  invScale: number,
  t: number,
  headYawOffset: number,
  headPitchOffset: number,
  breathePhase: number,
  tongueRate = 1.0,
  bulgeS = -1,
  bulgeAmp = 0,
): void {
  const { bodyGeo, headGroup, tongue, rings, radialCols, ringS, ringRadius, shapeRight, shapeUp } = rig;
  const posAttr = bodyGeo.getAttribute('position') as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;

  let headTx = 1;
  let headTy = 0;
  let headTz = 0;
  let headUx = 0;
  let headUy = 1;
  let headUz = 0;
  let headRx = 0;
  let headRy = 0;
  let headRz = 1;
  let neckLocalX = 0;
  let neckLocalY = 0;
  let neckLocalZ = 0;

  for (let i = 0; i < rings; i++) {
    const i3 = i * 3;
    const prev3 = Math.max(0, i - 1) * 3;
    const next3 = Math.min(rings - 1, i + 1) * 3;

    // Forward tangent (+X head direction points from ring i+1 toward ring i-1)
    _pyFwd.set(
      spineWorldPos[prev3] - spineWorldPos[next3],
      spineWorldPos[prev3 + 1] - spineWorldPos[next3 + 1],
      spineWorldPos[prev3 + 2] - spineWorldPos[next3 + 2],
    );
    if (_pyFwd.lengthSq() < 1e-8) {
      _pyFwd.set(1, 0, 0);
    } else {
      _pyFwd.normalize();
    }

    // Desired surface-normal up (terrain +Y on ground, radial outward from trunk/branch when climbing)
    _pyUp.set(spineWorldUp[i3], spineWorldUp[i3 + 1], spineWorldUp[i3 + 2]);
    if (_pyUp.lengthSq() < 1e-6) {
      _pyUp.set(0, 1, 0);
    } else {
      _pyUp.normalize();
    }

    // Compute right = forward x up; guard against near-collinear forward & up using previous frame continuity
    _pyRight.crossVectors(_pyFwd, _pyUp);
    if (_pyRight.lengthSq() < 1e-5) {
      if (i > 0) {
        _pyRight.copy(_pyPrevRight);
        // Project orthogonal to forward
        _pyRight.addScaledVector(_pyFwd, -_pyRight.dot(_pyFwd));
        if (_pyRight.lengthSq() < 1e-5) _pyRight.set(0, 0, 1);
        _pyRight.normalize();
      } else {
        _pyRight.set(0, 0, 1);
      }
    } else {
      _pyRight.normalize();
      if (i > 0 && _pyRight.dot(_pyPrevRight) < -0.5) {
        _pyRight.negate();
      }
    }
    _pyPrevRight.copy(_pyRight);

    // Re-orthogonalize trueUp = right x forward (Right-handed basis: X=fwd, Y=trueUp, Z=right)
    _pyTrueUp.crossVectors(_pyRight, _pyFwd).normalize();

    const lx = (spineWorldPos[i3] - anchorX) * invScale;
    const ly = (spineWorldPos[i3 + 1] - anchorY) * invScale;
    const lz = (spineWorldPos[i3 + 2] - anchorZ) * invScale;

    if (i === 0) {
      neckLocalX = lx;
      neckLocalY = ly;
      neckLocalZ = lz;
      headTx = _pyFwd.x;
      headTy = _pyFwd.y;
      headTz = _pyFwd.z;
      headUx = _pyTrueUp.x;
      headUy = _pyTrueUp.y;
      headUz = _pyTrueUp.z;
      headRx = _pyRight.x;
      headRy = _pyRight.y;
      headRz = _pyRight.z;
    }

    // Subtle organic ribcage breathing pulse + optional swallowed prey bulge along upper body
    const s = ringS[i];
    const breathEnv = Math.exp(-Math.pow((s - 0.28) / 0.18, 2));
    const preyBulge = bulgeAmp > 0.001 && bulgeS >= 0 ? Math.exp(-Math.pow((s - bulgeS) / 0.085, 2)) * bulgeAmp : 0;
    const rad = ringRadius[i] * (1.0 + Math.sin(breathePhase) * 0.045 * breathEnv + preyBulge);

    const baseOffset = i * radialCols * 3;
    for (let j = 0; j < radialCols; j++) {
      const localR = shapeRight[j] * rad;
      const localU = shapeUp[j] * rad;
      const vi = baseOffset + j * 3;
      posArr[vi] = lx + _pyRight.x * localR + _pyTrueUp.x * localU;
      posArr[vi + 1] = ly + _pyRight.y * localR + _pyTrueUp.y * localU;
      posArr[vi + 2] = lz + _pyRight.z * localR + _pyTrueUp.z * localU;
    }
  }

  posAttr.needsUpdate = true;
  bodyGeo.computeVertexNormals();
  bodyGeo.computeBoundingSphere();

  // Orient sculpted spear-shaped head onto neck ring 0 with full 3D basis + subtle curious head look
  headGroup.position.set(neckLocalX, neckLocalY, neckLocalZ);
  _pyHeadMat.makeBasis(
    _pyFwd.set(headTx, headTy, headTz),
    _pyTrueUp.set(headUx, headUy, headUz),
    _pyRight.set(headRx, headRy, headRz),
  );
  _pyHeadQuat.setFromRotationMatrix(_pyHeadMat);
  _pyLocalEuler.set(0, headYawOffset, headPitchOffset, 'YXZ');
  _pyLocalQuat.setFromEuler(_pyLocalEuler);
  _pyHeadQuat.multiply(_pyLocalQuat);
  headGroup.quaternion.copy(_pyHeadQuat);

  // Intermittent chemosensory forked-tongue flicking
  const flickPeriod = 3.2 / Math.max(0.35, tongueRate);
  const flickCycle = (t * 0.92) % flickPeriod;
  if (flickCycle < 0.44) {
    const flickEnv = Math.sin((flickCycle / 0.44) * Math.PI);
    tongue.visible = true;
    tongue.scale.set(0.35 + flickEnv * 0.88, 1, 1);
    tongue.position.x = 0.255 + flickEnv * 0.046;
    tongue.rotation.z = Math.sin(t * 42) * 0.24 * flickEnv;
  } else {
    tongue.visible = false;
  }
}

function createReticulatedPython(group: THREE.Group, parts: AnimatedActorParts): void {
  const assets = getReticulatedPythonAssets();

  const RINGS = 36;
  const RADIAL_SEGS = 14;
  const RADIAL_COLS = RADIAL_SEGS + 1;
  const TOTAL_LEN = 2.95;

  const ringS = new Float32Array(RINGS);
  const ringBaseX = new Float32Array(RINGS);
  const ringRadius = new Float32Array(RINGS);
  const shapeRight = new Float32Array(RADIAL_COLS);
  const shapeUp = new Float32Array(RADIAL_COLS);

  // Precompute anatomically sculpted python cross-section (dorsal ridge + rounded flanks + flattened ventral belly)
  for (let j = 0; j < RADIAL_COLS; j++) {
    const theta = (j / RADIAL_SEGS) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    // Subtle vertebral dorsal keel at top (theta ~ 0), wider muscular flanks, gently flattened belly on ground
    const dorsalKeel = cosT > 0.55 ? (cosT - 0.55) * 0.16 : 0;
    shapeRight[j] = sinT * (cosT < -0.2 ? 1.12 : 1.07);
    shapeUp[j] = cosT >= 0 ? cosT * 0.98 + dorsalKeel : cosT * 0.78;
  }

  // Anatomically proportioned giant reticulated python thickness curve (neck -> muscular midbody -> tapered tail)
  for (let i = 0; i < RINGS; i++) {
    const s = i / (RINGS - 1);
    ringS[i] = s;
    ringBaseX[i] = 1.02 - s * TOTAL_LEN;

    let r: number;
    if (s < 0.08) {
      // Slender defined neck behind the spear-shaped head
      const k = s / 0.08;
      r = THREE.MathUtils.lerp(0.068, 0.086, k * k * (3 - 2 * k));
    } else if (s < 0.44) {
      // Thick powerful muscular upper & mid-body coils
      const k = (s - 0.08) / 0.36;
      r = THREE.MathUtils.lerp(0.086, 0.136, Math.sin(k * Math.PI * 0.5));
    } else if (s < 0.86) {
      // Gradual muscular posterior taper
      const k = (s - 0.44) / 0.42;
      r = THREE.MathUtils.lerp(0.136, 0.056, k * k * 0.65 + k * 0.35);
    } else {
      // Slender tapering python tail ending cleanly in a rounded tip
      const k = (s - 0.86) / 0.14;
      r = THREE.MathUtils.lerp(0.056, 0.008, Math.pow(k, 1.15));
    }
    ringRadius[i] = r;
  }

  // Allocate per-instance dynamic tubular BufferGeometry (userData.shared = false so scene switch disposes cleanly)
  const positions = new Float32Array(RINGS * RADIAL_COLS * 3);
  const uvs = new Float32Array(RINGS * RADIAL_COLS * 2);
  const indices: number[] = [];

  for (let i = 0; i < RINGS; i++) {
    const u = ringS[i] * 3.6;
    for (let j = 0; j < RADIAL_COLS; j++) {
      const v = j / RADIAL_SEGS;
      const uvi = (i * RADIAL_COLS + j) * 2;
      uvs[uvi] = u;
      uvs[uvi + 1] = v;
    }
  }

  // Outward-facing winding order verified for -X progression & +Z right
  for (let i = 0; i < RINGS - 1; i++) {
    for (let j = 0; j < RADIAL_SEGS; j++) {
      const a = i * RADIAL_COLS + j;
      const b = (i + 1) * RADIAL_COLS + j;
      const c = i * RADIAL_COLS + (j + 1);
      const d = (i + 1) * RADIAL_COLS + (j + 1);
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  bodyGeo.setIndex(indices);
  bodyGeo.userData.shared = false;

  const bodyMesh = new THREE.Mesh(bodyGeo, assets.bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);
  parts.body = bodyMesh;

  // Build anatomically sculpted head group attached cleanly to neck
  const headGroup = new THREE.Group();

  const cranium = new THREE.Mesh(buildReticulatedPythonHeadGeo(), assets.headMat);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headGroup.add(cranium);

  const lowerJaw = new THREE.Mesh(buildReticulatedPythonJawGeo(), assets.jawMat);
  lowerJaw.castShadow = true;
  lowerJaw.receiveShadow = true;
  headGroup.add(lowerJaw);

  // Subtle dark recessed mouth line between upper & lower jaw
  const mouthSeamGeo = g('python_mouth_seam', () => new THREE.BoxGeometry(0.24, 0.006, 0.132));
  const mouthSeam = new THREE.Mesh(mouthSeamGeo, assets.nostrilMat);
  mouthSeam.position.set(0.145, -0.015, 0);
  mouthSeam.scale.set(1, 1, 0.92);
  headGroup.add(mouthSeam);

  // Glossy fiery-amber eyes with vertical slit pupils positioned beneath supraocular brow ridges
  const eyeGeo = g('python_eye_sphere', () => new THREE.SphereGeometry(0.023, 14, 12));
  const nostrilGeo = g('python_nostril_geo', () => new THREE.SphereGeometry(0.0085, 8, 6));
  const heatPitGeo = g('python_heat_pit_geo', () => new THREE.SphereGeometry(0.0055, 6, 5));

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(eyeGeo, assets.eyeMat);
    eye.position.set(0.142, 0.024, side * 0.072);
    // SphereGeometry u=0.5 (slit pupil center) sits on +X; rotate +/-1.22 rad so both eyes gaze outward & slightly forward
    eye.rotation.set(0, -side * 1.22, 0);
    headGroup.add(eye);

    // Recessed bilateral nostril (naris) near snout tip
    const nostril = new THREE.Mesh(nostrilGeo, assets.nostrilMat);
    nostril.scale.set(1.35, 0.72, 0.55);
    nostril.position.set(0.236, 0.022, side * 0.036);
    nostril.rotation.y = side * -0.45;
    headGroup.add(nostril);

    // Authentic row of 4 dark labial heat-sensing pits along upper lip margin
    for (let p = 0; p < 4; p++) {
      const pit = new THREE.Mesh(heatPitGeo, assets.nostrilMat);
      pit.scale.set(0.75, 1.25, 0.55);
      const px = 0.188 + p * 0.022;
      const pz = side * (0.068 - p * 0.0095);
      pit.position.set(px, -0.005, pz);
      headGroup.add(pit);
    }
  });

  // Delicate dark bifurcated forked tongue emerging from anterior rostral notch
  const tongueGroup = new THREE.Group();
  tongueGroup.position.set(0.265, -0.011, 0);
  const stemGeo = g('python_tongue_stem', () => new THREE.CylinderGeometry(0.0032, 0.0045, 0.085, 6));
  const stem = new THREE.Mesh(stemGeo, assets.tongueMat);
  stem.rotation.z = -Math.PI / 2;
  stem.position.x = 0.042;
  tongueGroup.add(stem);

  const tineGeo = g('python_tongue_tine', () => new THREE.CylinderGeometry(0.0012, 0.0028, 0.044, 5));
  [-1, 1].forEach((side) => {
    const tine = new THREE.Mesh(tineGeo, assets.tongueMat);
    tine.rotation.z = -Math.PI / 2;
    tine.rotation.y = side * 0.42;
    tine.position.set(0.098, 0, side * 0.01);
    tongueGroup.add(tine);
  });
  headGroup.add(tongueGroup);

  group.add(headGroup);

  const rig: ReticulatedPythonRig = {
    bodyGeo,
    headGroup,
    tongue: tongueGroup,
    rings: RINGS,
    radialCols: RADIAL_COLS,
    totalLength: TOTAL_LEN,
    ringS,
    ringBaseX,
    ringRadius,
    shapeRight,
    shapeUp,
    spineX: new Float32Array(RINGS),
    spineZ: new Float32Array(RINGS),
    tanX: new Float32Array(RINGS),
    tanZ: new Float32Array(RINGS),
  };

  parts.pythonRig = rig;
  // Initialize realistic coiled serpentine rest pose immediately on frame 0
  updateReticulatedPythonPose(rig, 0.35, 1.0);
}

export function createAnimalModel(type: AnimalModelType): { group: THREE.Group; parts: AnimatedActorParts } {
  const group = new THREE.Group();
  const parts: AnimatedActorParts = { kind: type };

  if (type === 'harimau') {
    createSumatranTigerModel(group, parts);
  } else if (type === 'rusa') {
    const coatMat = m('deer_coat', () => new THREE.MeshStandardMaterial({ color: 0xb67b4b, roughness: 0.78, metalness: 0.02 }));
    const bellyMat = m('deer_belly', () => new THREE.MeshStandardMaterial({ color: 0xf1e3c8, roughness: 0.72, metalness: 0.02 }));
    const antlerMat = m('deer_antler', () => new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.45, metalness: 0.08 }));

    const torso = new THREE.Mesh(g('deer_torso', () => new THREE.CapsuleGeometry(0.32, 0.78, 4, 8)), coatMat);
    torso.rotation.z = Math.PI / 2;
    torso.position.y = 0.98;
    torso.castShadow = true;
    group.add(torso);
    parts.body = torso;

    const neck = new THREE.Mesh(g('deer_neck', () => new THREE.CylinderGeometry(0.14, 0.2, 0.62, 6)), coatMat);
    neck.position.set(0.54, 1.32, 0);
    neck.rotation.z = -0.35;
    group.add(neck);

    const headGrp = new THREE.Group();
    headGrp.position.set(0.72, 1.62, 0);
    const head = new THREE.Mesh(g('deer_head', () => new THREE.CapsuleGeometry(0.15, 0.24, 4, 6)), coatMat);
    head.rotation.z = Math.PI / 2;
    headGrp.add(head);

    const earGeo = g('deer_ear', () => new THREE.ConeGeometry(0.06, 0.2, 4));
    const antlerGeo = g('deer_antler_geo', () => new THREE.CylinderGeometry(0.02, 0.03, 0.44, 4));
    [-0.1, 0.1].forEach((z) => {
      const ear = new THREE.Mesh(earGeo, bellyMat);
      ear.position.set(-0.1, 0.16, z * 1.4);
      ear.rotation.x = z * 3;
      headGrp.add(ear);

      const antler = new THREE.Mesh(antlerGeo, antlerMat);
      antler.position.set(-0.04, 0.3, z);
      antler.rotation.x = z * 2.8;
      headGrp.add(antler);

      const eye = makeEye(0.04);
      eye.position.set(0.12, 0.04, z * 1.1);
      headGrp.add(eye);
    });
    group.add(headGrp);
    parts.head = headGrp;

    const legGeo = g('deer_leg', () => new THREE.CylinderGeometry(0.055, 0.04, 0.85, 5));
    parts.legs = [
      [0.36, 0.16],
      [0.36, -0.16],
      [-0.36, 0.16],
      [-0.36, -0.16],
    ].map(([lx, lz]) => {
      const p = new THREE.Group();
      p.position.set(lx, 0.82, lz);
      const l = new THREE.Mesh(legGeo, coatMat);
      l.position.y = -0.4;
      p.add(l);
      group.add(p);
      return p;
    });

    const tail = new THREE.Mesh(g('deer_tail', () => new THREE.ConeGeometry(0.09, 0.25, 5)), bellyMat);
    tail.position.set(-0.62, 1.06, 0);
    tail.rotation.z = 0.7;
    group.add(tail);
    parts.tail = tail;
  } else if (type === 'tikus') {
    const furMat = m('rat_fur', () => new THREE.MeshStandardMaterial({ color: 0x8d877f, roughness: 0.82, metalness: 0.02 }));
    const earInnerMat = m('rat_pink', () => new THREE.MeshStandardMaterial({ color: 0xf4a9a8, roughness: 0.45, metalness: 0.04 }));
    const tailMat = m('rat_tail_mat', () => new THREE.MeshStandardMaterial({ color: 0xd69f9e, roughness: 0.5, metalness: 0.05 }));

    const body = new THREE.Mesh(g('rat_body', () => new THREE.SphereGeometry(0.26, 7, 6)), furMat);
    body.scale.set(1.35, 0.92, 0.95);
    body.position.y = 0.25;
    group.add(body);
    parts.body = body;

    const snout = new THREE.Mesh(g('rat_snout', () => new THREE.ConeGeometry(0.14, 0.28, 6)), furMat);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(0.4, 0.24, 0);
    group.add(snout);

    const earGeo = g('rat_ear', () => new THREE.CylinderGeometry(0.11, 0.11, 0.035, 7));
    [-0.14, 0.14].forEach((z) => {
      const ear = new THREE.Mesh(earGeo, earInnerMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(0.22, 0.44, z);
      group.add(ear);
      const eye = makeEye(0.035);
      eye.position.set(0.36, 0.3, z * 0.68);
      group.add(eye);
    });

    const tailGeo = g('rat_tail_straight', () => {
      const c = new THREE.LineCurve3(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.78, -0.05, 0),
      );
      return new THREE.TubeGeometry(c, 5, 0.024, 5, false);
    });
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.position.set(-0.3, 0.16, 0);
    group.add(tail);
    parts.tail = tail;

    const pawGeo = g('rat_paw', () => new THREE.SphereGeometry(0.055, 5, 4));
    parts.legs = [
      [0.16, 0.12],
      [0.16, -0.12],
      [-0.16, 0.12],
      [-0.16, -0.12],
    ].map(([lx, lz]) => {
      const p = new THREE.Mesh(pawGeo, tailMat);
      p.position.set(lx, 0.055, lz);
      group.add(p);
      return p;
    });
  } else if (type === 'ular') {
    createReticulatedPython(group, parts);
  } else if (type === 'elang') {
    const rig = createDesertEagleModel(group);
    parts.desertEagleRig = rig;
    parts.body = rig.bodyGroup;
    parts.head = rig.headPivot;
    parts.tail = rig.tailPivot;
    parts.leftWing = rig.leftWingInner;
    parts.rightWing = rig.rightWingInner;
  } else if (type === 'katak') {
    const skinMat = m('frog_skin', () => new THREE.MeshStandardMaterial({ color: 0x3da34d, roughness: 0.28, metalness: 0.08 }));
    const bellyMat = m('frog_belly', () => new THREE.MeshStandardMaterial({ color: 0xd9f99d, roughness: 0.45, metalness: 0.02 }));

    const body = new THREE.Mesh(g('frog_body', () => new THREE.SphereGeometry(0.26, 7, 6)), skinMat);
    body.scale.set(1.25, 0.8, 1.05);
    body.position.y = 0.22;
    group.add(body);
    parts.body = body;

    const throat = new THREE.Mesh(g('frog_throat', () => new THREE.SphereGeometry(0.14, 6, 5)), bellyMat);
    throat.position.set(0.24, 0.18, 0);
    group.add(throat);

    const eyeBumpGeo = g('frog_eyebump', () => new THREE.SphereGeometry(0.085, 6, 5));
    [-0.12, 0.12].forEach((z) => {
      const eyeBump = new THREE.Mesh(eyeBumpGeo, skinMat);
      eyeBump.position.set(0.18, 0.4, z);
      group.add(eyeBump);
      const eye = makeEye(0.048);
      eye.position.set(0.24, 0.43, z * 1.05);
      group.add(eye);
    });

    const legGeo = g('frog_leg', () => new THREE.CapsuleGeometry(0.06, 0.18, 3, 5));
    parts.legs = [
      [-0.16, 0.24],
      [-0.16, -0.24],
      [0.18, 0.18],
      [0.18, -0.18],
    ].map(([lx, lz]) => {
      const l = new THREE.Mesh(legGeo, skinMat);
      l.position.set(lx, 0.12, lz);
      l.rotation.z = 0.6;
      group.add(l);
      return l;
    });
  } else if (type === 'ikan_kecil') {
    // High-detail sculpted tropical reef fish (clownfish/reef-fish PBR scales, dorsal/anal/pectoral fins & crescent tail)
    const fishBodyMat = m('fish_reef_pbr', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, '#ea580c');
      grad.addColorStop(0.45, '#f97316');
      grad.addColorStop(0.82, '#fb923c');
      grad.addColorStop(1.0, '#ffedd5');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 128);

      // Authentic black-rimmed ivory clownfish bands
      const bands = [
        { x: 64, w: 22 },
        { x: 142, w: 26 },
        { x: 214, w: 14 },
      ];
      bands.forEach((b) => {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(b.x - 4, 0, b.w + 8, 128);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(b.x, 0, b.w, 128);
      });

      // Subtle iridescent fish scale shimmer
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      for (let row = 0; row < 12; row++) {
        for (let col = 0; col < 24; col++) {
          ctx.beginPath();
          ctx.arc(col * 11 + (row % 2) * 5, row * 11, 5.5, 0, Math.PI);
          ctx.stroke();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.24,
        metalness: 0.16,
        clearcoat: 0.72,
        clearcoatRoughness: 0.16,
      });
    });

    const finMat = m('fish_fin_translucent', () =>
      new THREE.MeshPhysicalMaterial({
        color: 0xfb923c,
        roughness: 0.3,
        metalness: 0.08,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
      }),
    );

    const bodyRoot = new THREE.Group();
    bodyRoot.position.y = 0.36;

    const bodyGeo = g('fish_fusiform_geo', () => {
      const geo = new THREE.SphereGeometry(0.28, 16, 12);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        // Hydrodynamic fusiform reef-fish silhouette (+X nose, -X tapering peduncle)
        const nx = x / 0.28;
        const taper = nx < 0 ? 1.0 - Math.abs(nx) * 0.56 : 1.0 - nx * 0.28;
        pos.setXYZ(i, x * 1.62, y * (0.98 * taper + 0.12), z * (0.56 * taper + 0.06));
      }
      geo.computeVertexNormals();
      return geo;
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, fishBodyMat);
    bodyMesh.castShadow = true;
    bodyRoot.add(bodyMesh);

    // Sculpted dorsal fin & ventral anal fin
    const dorsalGeo = g('fish_dorsal_fin', () => {
      const s = new THREE.Shape();
      s.moveTo(0.18, 0.18);
      s.quadraticCurveTo(0.02, 0.39, -0.24, 0.25);
      s.lineTo(-0.26, 0.11);
      s.closePath();
      return new THREE.ShapeGeometry(s);
    });
    const dorsal = new THREE.Mesh(dorsalGeo, finMat);
    bodyRoot.add(dorsal);

    const analGeo = g('fish_anal_fin', () => {
      const s = new THREE.Shape();
      s.moveTo(-0.04, -0.17);
      s.quadraticCurveTo(-0.18, -0.32, -0.28, -0.14);
      s.closePath();
      return new THREE.ShapeGeometry(s);
    });
    bodyRoot.add(new THREE.Mesh(analGeo, finMat));

    // Articulated fluttering pectoral fins
    const pecGeo = g('fish_pec_fin', () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.quadraticCurveTo(-0.14, 0.08, -0.22, -0.02);
      s.quadraticCurveTo(-0.12, -0.1, 0, -0.04);
      s.closePath();
      return new THREE.ShapeGeometry(s);
    });
    const leftPec = new THREE.Group();
    leftPec.position.set(0.08, -0.03, 0.13);
    const lpMesh = new THREE.Mesh(pecGeo, finMat);
    lpMesh.rotation.y = 0.55;
    leftPec.add(lpMesh);
    bodyRoot.add(leftPec);

    const rightPec = new THREE.Group();
    rightPec.position.set(0.08, -0.03, -0.13);
    const rpMesh = new THREE.Mesh(pecGeo, finMat);
    rpMesh.rotation.y = -0.55;
    rightPec.add(rpMesh);
    bodyRoot.add(rightPec);
    parts.leftWing = leftPec;
    parts.rightWing = rightPec;

    // Articulated crescent caudal tail fin pivoted cleanly at tail peduncle
    const tailGrp = new THREE.Group();
    tailGrp.position.set(-0.38, 0, 0);
    const tailGeo = g('fish_crescent_tail', () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.045);
      s.quadraticCurveTo(-0.16, 0.24, -0.3, 0.22);
      s.quadraticCurveTo(-0.2, 0.0, -0.3, -0.22);
      s.quadraticCurveTo(-0.16, -0.24, 0, -0.045);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: false });
    });
    const tailMesh = new THREE.Mesh(tailGeo, finMat);
    tailMesh.position.z = -0.008;
    tailGrp.add(tailMesh);
    bodyRoot.add(tailGrp);
    parts.tail = tailGrp;

    [-0.105, 0.105].forEach((z) => {
      const eye = makeEye(0.038);
      eye.position.set(0.30, 0.055, z);
      bodyRoot.add(eye);
    });

    group.add(bodyRoot);
    parts.body = bodyRoot;
  } else if (type === 'penyu') {
    // Anatomically sculpted Green Sea Turtle (Chelonia mydas) with hexagonal carapace scutes & swept hydrofoil flippers
    const shellMat = m('turtle_shell_pbr', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#25563f';
      ctx.fillRect(0, 0, 256, 256);
      // Organic radiating olive-amber keratin scute plates
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          const cx = (col + (row % 2) * 0.5) * 52;
          const cy = row * 52;
          const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 26);
          grad.addColorStop(0, '#6e8c45');
          grad.addColorStop(0.6, '#2d5c42');
          grad.addColorStop(1, '#163226');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, 24, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.34,
        metalness: 0.06,
        clearcoat: 0.55,
        clearcoatRoughness: 0.25,
      });
    });
    const rimMat = m('turtle_rim', () =>
      new THREE.MeshStandardMaterial({ color: 0x9ec598, roughness: 0.52, metalness: 0.04 }),
    );
    const skinMat = m('turtle_skin', () =>
      new THREE.MeshStandardMaterial({ color: 0x458b68, roughness: 0.58, metalness: 0.04 }),
    );

    const shell = new THREE.Mesh(
      g('turtle_shell_geo', () => new THREE.SphereGeometry(0.6, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)),
      shellMat,
    );
    shell.scale.set(1.28, 0.64, 1.02);
    shell.position.y = 0.28;
    shell.castShadow = true;
    group.add(shell);
    parts.body = shell;

    // Smooth underside plastron + marginal carapace rim
    const plastron = new THREE.Mesh(
      g('turtle_plastron_geo', () => new THREE.SphereGeometry(0.58, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)),
      rimMat,
    );
    plastron.scale.set(1.24, 0.26, 0.98);
    plastron.position.y = 0.28;
    group.add(plastron);

    const headGrp = new THREE.Group();
    headGrp.position.set(0.74, 0.34, 0);
    const neck = new THREE.Mesh(g('turtle_neck', () => new THREE.CylinderGeometry(0.11, 0.14, 0.26, 8)), skinMat);
    neck.rotation.z = -Math.PI / 2;
    neck.position.x = 0.08;
    headGrp.add(neck);
    const cranium = new THREE.Mesh(g('turtle_head', () => new THREE.SphereGeometry(0.19, 12, 10)), skinMat);
    cranium.scale.set(1.22, 0.88, 0.92);
    cranium.position.set(0.24, 0.02, 0);
    headGrp.add(cranium);
    [-0.12, 0.12].forEach((ez) => {
      const eye = makeEye(0.038);
      eye.position.set(0.32, 0.06, ez);
      headGrp.add(eye);
    });
    group.add(headGrp);
    parts.head = headGrp;

    // Sculpted hydrofoil tapered flipper geometry
    const flipperGeo = g('turtle_hydrofoil_flipper', () => {
      const s = new THREE.Shape();
      s.moveTo(0.14, 0.0);
      s.quadraticCurveTo(0.2, 0.42, -0.02, 0.88);
      s.quadraticCurveTo(-0.18, 0.62, -0.14, 0.0);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.018,
        bevelThickness: 0.018,
      });
      geo.rotateX(Math.PI / 2);
      return geo;
    });

    const makeFlipper = (x: number, z: number, scaleLen: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.26, z);
      const mesh = new THREE.Mesh(flipperGeo, skinMat);
      mesh.castShadow = true;
      if (z < 0) {
        mesh.scale.set(scaleLen, 1, -scaleLen);
      } else {
        mesh.scale.set(scaleLen, 1, scaleLen);
      }
      mesh.rotation.y = Math.sign(z) * -0.22;
      pivot.add(mesh);
      group.add(pivot);
      return pivot;
    };

    parts.leftWing = makeFlipper(0.36, 0.46, 1.05);
    parts.rightWing = makeFlipper(0.36, -0.46, 1.05);
    makeFlipper(-0.48, 0.34, 0.56);
    makeFlipper(-0.48, -0.34, 0.56);
  } else if (type === 'hiu') {
    // Sleek Hydrodynamic Blacktip Reef Shark with counter-shaded PBR skin, gill slits, swept fins & crescent tail
    const sharkSkinMat = m('shark_pbr_skin', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      // Natural ocean counter-shading: slate-steel blue-grey dorsum transitioning cleanly to pale silver belly
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, '#364d61');
      grad.addColorStop(0.42, '#4a647a');
      grad.addColorStop(0.62, '#9eb2c2');
      grad.addColorStop(0.75, '#dce5ec');
      grad.addColorStop(1.0, '#eef3f7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 128);

      // Subtle 5 gill slits on flanks
      ctx.strokeStyle = 'rgba(22, 34, 46, 0.55)';
      ctx.lineWidth = 2.2;
      for (let gIdx = 0; gIdx < 5; gIdx++) {
        const gx = 164 + gIdx * 6.5;
        ctx.beginPath();
        ctx.moveTo(gx, 46);
        ctx.lineTo(gx - 2, 74);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.28,
        metalness: 0.14,
        clearcoat: 0.58,
        clearcoatRoughness: 0.22,
      });
    });

    const finDarkMat = m('shark_fin_dark', () =>
      new THREE.MeshPhysicalMaterial({
        color: 0x364d61,
        roughness: 0.32,
        metalness: 0.12,
        clearcoat: 0.45,
      }),
    );

    const sharkRoot = new THREE.Group();
    sharkRoot.position.y = 0.56;

    // Continuous streamlined fusiform shark torso (+X pointed snout -> -X tapering caudal peduncle)
    const sharkBodyGeo = g('shark_hydro_body', () => {
      const geo = new THREE.SphereGeometry(0.45, 20, 14);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const nx = x / 0.45; // -1..+1
        let rScale = 1.0;
        let yOff = 0;
        if (nx > 0) {
          // Pointed hydrodynamic snout with slightly flattened underside
          rScale = Math.pow(Math.max(0.02, 1.0 - nx * 0.88), 0.72);
          yOff = nx * 0.04;
        } else {
          // Smooth slender posterior muscular taper into tail stalk
          const tBack = -nx;
          rScale = Math.pow(Math.max(0.18, 1.0 - tBack * 0.82), 0.85);
        }
        pos.setXYZ(i, x * 3.15, y * rScale * 0.88 + yOff, z * rScale * 0.84);
      }
      geo.computeVertexNormals();
      return geo;
    });
    const torso = new THREE.Mesh(sharkBodyGeo, sharkSkinMat);
    torso.castShadow = true;
    sharkRoot.add(torso);

    // Swept iconic dorsal fin (sculpted ExtrudeGeometry)
    const dorsalGeo = g('shark_dorsal_extrude', () => {
      const s = new THREE.Shape();
      s.moveTo(0.32, 0.24);
      s.quadraticCurveTo(0.08, 0.62, -0.18, 0.94);
      s.quadraticCurveTo(-0.14, 0.52, -0.34, 0.22);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.015, bevelThickness: 0.015 });
      geo.translate(0, 0, -0.0225);
      return geo;
    });
    const dorsal = new THREE.Mesh(dorsalGeo, finDarkMat);
    dorsal.position.set(0.08, 0.02, 0);
    dorsal.castShadow = true;
    sharkRoot.add(dorsal);

    // Small second dorsal fin near tail
    const dorsal2 = new THREE.Mesh(dorsalGeo, finDarkMat);
    dorsal2.scale.setScalar(0.34);
    dorsal2.position.set(-0.82, 0.04, 0);
    sharkRoot.add(dorsal2);

    // Swept hydrofoil pectoral fins
    const pecFinGeo = g('shark_pec_extrude', () => {
      const s = new THREE.Shape();
      s.moveTo(0.24, 0.0);
      s.quadraticCurveTo(0.04, 0.45, -0.26, 0.86);
      s.quadraticCurveTo(-0.24, 0.36, -0.22, 0.0);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.036, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.012, bevelThickness: 0.012 });
      geo.rotateX(Math.PI / 2);
      return geo;
    });
    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(pecFinGeo, finDarkMat);
      fin.position.set(0.26, -0.14, side * 0.28);
      fin.scale.set(1.0, 1.0, side);
      fin.rotation.x = side * 0.22;
      fin.castShadow = true;
      sharkRoot.add(fin);

      const eye = makeEye(0.046);
      eye.position.set(0.92, 0.05, side * 0.22);
      sharkRoot.add(eye);
    });

    // Articulated asymmetrical heterocercal crescent shark tail
    const tailGrp = new THREE.Group();
    tailGrp.position.set(-1.26, 0.0, 0);
    const caudalGeo = g('shark_caudal_extrude', () => {
      const s = new THREE.Shape();
      s.moveTo(0.04, 0.11);
      s.quadraticCurveTo(-0.26, 0.44, -0.62, 0.68);
      s.quadraticCurveTo(-0.34, 0.22, -0.24, -0.02);
      s.quadraticCurveTo(-0.34, -0.22, -0.46, -0.42);
      s.quadraticCurveTo(-0.18, -0.22, 0.04, -0.1);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.038, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.012, bevelThickness: 0.012 });
      geo.translate(0, 0, -0.019);
      return geo;
    });
    const caudalMesh = new THREE.Mesh(caudalGeo, finDarkMat);
    caudalMesh.castShadow = true;
    tailGrp.add(caudalMesh);
    sharkRoot.add(tailGrp);
    parts.tail = tailGrp;

    group.add(sharkRoot);
    parts.body = sharkRoot;
  } else if (type === 'kepiting') {
    const shellMat = m('crab_shell', () =>
      new THREE.MeshPhysicalMaterial({
        color: 0xc9493b,
        roughness: 0.34,
        metalness: 0.1,
        clearcoat: 0.45,
        clearcoatRoughness: 0.28,
      }),
    );
    const legMat = m('crab_leg', () =>
      new THREE.MeshStandardMaterial({ color: 0xa6382b, roughness: 0.52, metalness: 0.08 }),
    );

    const shell = new THREE.Mesh(g('crab_shell_geo', () => new THREE.SphereGeometry(0.32, 12, 8)), shellMat);
    shell.scale.set(1.12, 0.48, 1.46);
    shell.position.y = 0.23;
    shell.castShadow = true;
    group.add(shell);
    parts.body = shell;

    // Raised crab eye stalks
    [-0.14, 0.14].forEach((ez) => {
      const eye = makeEye(0.036);
      eye.position.set(0.32, 0.36, ez);
      group.add(eye);
    });

    const clawGeo = g('crab_claw', () => new THREE.SphereGeometry(0.14, 8, 6));
    [-0.38, 0.38].forEach((z) => {
      const claw = new THREE.Mesh(clawGeo, shellMat);
      claw.scale.set(1.38, 0.82, 0.82);
      claw.position.set(0.42, 0.34, z);
      claw.castShadow = true;
      group.add(claw);
    });

    const legGeo = g('crab_leg_geo', () => new THREE.CylinderGeometry(0.032, 0.022, 0.42, 6));
    parts.legs = [];
    for (let i = -1; i <= 1; i++) {
      [-1, 1].forEach((s) => {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(i * 0.14, 0.12, s * 0.48);
        leg.rotation.x = s * 0.85;
        group.add(leg);
        parts.legs!.push(leg);
      });
    }
  } else if (type === 'kambing') {
    const rig = createMountainGoatModel(group);
    parts.goatRig = rig;
    parts.body = rig.bodyGroup;
    parts.head = rig.headPivot;
    parts.tail = rig.tailPivot;
  } else if (type === 'rubah') {
    const furMat = m('fox_fur', () => new THREE.MeshStandardMaterial({ color: 0xd95d24, roughness: 0.76, metalness: 0.02 }));
    const whiteMat = m('fox_white', () => new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, metalness: 0.02 }));
    const darkMat = m('fox_dark', () => new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.05 }));

    const torso = new THREE.Mesh(g('fox_torso', () => new THREE.CapsuleGeometry(0.26, 0.66, 4, 7)), furMat);
    torso.rotation.z = Math.PI / 2;
    torso.position.y = 0.64;
    group.add(torso);
    parts.body = torso;

    const headGrp = new THREE.Group();
    headGrp.position.set(0.58, 0.88, 0);
    headGrp.add(new THREE.Mesh(g('fox_skull', () => new THREE.SphereGeometry(0.23, 7, 6)), furMat));
    const snout = new THREE.Mesh(g('fox_snout', () => new THREE.ConeGeometry(0.11, 0.3, 6)), whiteMat);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(0.28, -0.04, 0);
    headGrp.add(snout);

    const earGeo = g('fox_ear', () => new THREE.ConeGeometry(0.09, 0.22, 4));
    [-0.12, 0.12].forEach((z) => {
      const ear = new THREE.Mesh(earGeo, darkMat);
      ear.position.set(-0.04, 0.24, z);
      headGrp.add(ear);
      const eye = makeEye(0.036);
      eye.position.set(0.17, 0.05, z * 0.8);
      headGrp.add(eye);
    });
    group.add(headGrp);
    parts.head = headGrp;

    const tailGrp = new THREE.Group();
    tailGrp.position.set(-0.55, 0.68, 0);
    const tailBase = new THREE.Mesh(g('fox_tail_b', () => new THREE.CapsuleGeometry(0.13, 0.42, 4, 6)), furMat);
    tailBase.rotation.z = Math.PI / 2 - 0.35;
    tailBase.position.set(-0.24, 0.08, 0);
    tailGrp.add(tailBase);
    const tailTip = new THREE.Mesh(g('fox_tail_t', () => new THREE.SphereGeometry(0.13, 6, 5)), whiteMat);
    tailTip.position.set(-0.5, 0.16, 0);
    tailGrp.add(tailTip);
    group.add(tailGrp);
    parts.tail = tailGrp;

    const legGeo = g('fox_leg', () => new THREE.CylinderGeometry(0.055, 0.045, 0.56, 5));
    parts.legs = [
      [0.3, 0.14],
      [0.3, -0.14],
      [-0.3, 0.14],
      [-0.3, -0.14],
    ].map(([lx, lz]) => {
      const p = new THREE.Group();
      p.position.set(lx, 0.54, lz);
      const l = new THREE.Mesh(legGeo, darkMat);
      l.position.y = -0.26;
      p.add(l);
      group.add(p);
      return p;
    });
  } else if (type === 'unta') {
    const rig = createCamelModel(group);
    parts.camelRig = rig;
    parts.body = rig.torsoGroup;
    parts.head = rig.headPivot;
    parts.tail = rig.tailPivot;
  } else if (type === 'kalajengking') {
    const rig = createScorpionModel(group);
    parts.scorpionRig = rig;
    parts.body = rig.bodyGroup;
    parts.tail = rig.tailSegs[0];
  } else if (type === 'tikus_kanguru') {
    const rig = createKangarooRatModel(group);
    parts.kangarooRatRig = rig;
    parts.body = rig.bodyGroup;
    parts.head = rig.headPivot;
    parts.tail = rig.tailPivot;
  } else if (type === 'serangga_gurun') {
    const rig = createDesertInsectModel(group);
    parts.desertInsectRig = rig;
    parts.body = rig.bodyGroup;
  } else if (type === 'kelinci_gurun') {
    const rig = createJackrabbitModel(group);
    parts.jackrabbitRig = rig;
    parts.body = rig.bodyGroup;
    parts.head = rig.headPivot;
  } else if (type === 'kadal_gurun') {
    const rig = createDesertLizardModel(group);
    parts.desertLizardRig = rig;
    parts.body = rig.bodyGroup;
    parts.head = rig.headPivot;
  } else if (type === 'rubah_fennec') {
    const rig = createFennecFoxModel(group);
    parts.fennecFoxRig = rig;
    parts.body = rig.bodyGroup;
    parts.head = rig.headPivot;
    parts.tail = rig.tailPivot;
  } else if (type === 'ular_derik') {
    const rig = createRattlesnakeModel(group);
    parts.rattlesnakeRig = rig;
    parts.head = rig.headGroup;
    parts.tail = rig.rattleGroup;
  } else if (type === 'koyote') {
    const rig = createCoyoteModel(group);
    parts.coyoteRig = rig;
    parts.body = rig.bodyGroup;
    parts.head = rig.headPivot;
    parts.tail = rig.tailPivot;
  } else {
    // Belalang fallback
    const chitinMat = m('scorp_chitin', () => new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.24, metalness: 0.28 }));
    const stingMat = m('scorp_sting', () => new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.18 }));

    const body = new THREE.Mesh(g('scorp_body', () => new THREE.CapsuleGeometry(0.18, 0.48, 4, 6)), chitinMat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.24;
    group.add(body);
    parts.body = body;

    const tailGeo = g('scorp_tail', () => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.34, 0.24, 0),
        new THREE.Vector3(-0.62, 0.42, 0),
        new THREE.Vector3(-0.52, 0.78, 0),
        new THREE.Vector3(-0.22, 0.88, 0),
      ]);
      return new THREE.TubeGeometry(c, 6, 0.065, 5, false);
    });
    const tail = new THREE.Mesh(tailGeo, chitinMat);
    group.add(tail);
    const stinger = new THREE.Mesh(g('scorp_stinger', () => new THREE.ConeGeometry(0.055, 0.18, 5)), stingMat);
    stinger.position.set(-0.14, 0.85, 0);
    stinger.rotation.z = -1.7;
    group.add(stinger);
    parts.tail = tail;

    const pincerGeo = g('scorp_pincer', () => new THREE.CapsuleGeometry(0.075, 0.24, 3, 5));
    [-0.25, 0.25].forEach((z) => {
      const pincer = new THREE.Mesh(pincerGeo, stingMat);
      pincer.rotation.z = Math.PI / 2;
      pincer.rotation.y = Math.sign(z) * 0.45;
      pincer.position.set(0.44, 0.28, z);
      group.add(pincer);
    });

    const legGeo = g('scorp_leg', () => new THREE.CylinderGeometry(0.024, 0.02, 0.36, 4));
    parts.legs = [];
    for (let i = -1; i <= 1; i += 2) {
      [-1, 1].forEach((s) => {
        const leg = new THREE.Mesh(legGeo, chitinMat);
        leg.position.set(i * 0.16, 0.14, s * 0.28);
        leg.rotation.x = s * 0.85;
        group.add(leg);
        parts.legs!.push(leg);
      });
    }
  }

  return { group, parts };
}

export function animateAnimalParts(
  parts: AnimatedActorParts,
  t: number,
  speedMult = 1,
  poseHint?: WildlifePoseHint,
): void {
  if (parts.tigerRig) {
    animateSumatranTigerRig(parts.tigerRig, t, speedMult, poseHint);
    return;
  }
  if (parts.desertEagleRig) {
    animateDesertEagleRig(parts.desertEagleRig, t, speedMult, poseHint?.eagleHint);
    return;
  }
  if (parts.camelRig) {
    animateCamelRig(parts.camelRig, t, speedMult, poseHint?.walkWeight ?? 1);
    return;
  }
  if (parts.scorpionRig) {
    animateScorpionRig(parts.scorpionRig, t, speedMult, poseHint?.walkWeight ?? 1);
    return;
  }
  if (parts.goatRig) {
    animateMountainGoatRig(parts.goatRig, t, speedMult, poseHint?.walkWeight ?? 1, poseHint);
    return;
  }
  if (parts.kangarooRatRig) {
    animateKangarooRatRig(parts.kangarooRatRig, t, speedMult, poseHint);
    return;
  }
  if (parts.desertInsectRig) {
    animateDesertInsectRig(parts.desertInsectRig, t, speedMult);
    return;
  }
  if (parts.jackrabbitRig) {
    animateJackrabbitRig(parts.jackrabbitRig, t, speedMult, poseHint);
    return;
  }
  if (parts.desertLizardRig) {
    animateDesertLizardRig(parts.desertLizardRig, t, speedMult);
    return;
  }
  if (parts.fennecFoxRig) {
    animateFennecFoxRig(parts.fennecFoxRig, t, speedMult, poseHint);
    return;
  }
  if (parts.rattlesnakeRig) {
    animateRattlesnakeRig(parts.rattlesnakeRig, t, speedMult, poseHint);
    return;
  }
  if (parts.coyoteRig) {
    animateCoyoteRig(parts.coyoteRig, t, speedMult, poseHint);
    return;
  }

  const s = poseHint?.gaitPhase !== undefined ? poseHint.gaitPhase : t * 4.5 * speedMult;

  if (poseHint && (parts.kind === 'harimau' || parts.kind === 'rusa' || parts.kind === 'rubah')) {
    const walkW = poseHint.walkWeight ?? 0;
    const runW = poseHint.runWeight ?? 0;
    const stalkW = poseHint.stalkWeight ?? 0;
    const grazeW = poseHint.grazeWeight ?? 0;
    const restW = poseHint.restWeight ?? 0;
    const pounceW = poseHint.pounceWeight ?? 0;
    const feedW = poseHint.feedWeight ?? 0;
    const collapsedW = poseHint.collapsedWeight ?? 0;
    const locoAmp = walkW * 0.34 + stalkW * 0.24 + runW * 0.66;

    if (parts.legs && parts.legs.length >= 4) {
      // Natural quadruped phase coordination: 4-beat walk/stalk vs bounding run vs tucked rest / pounce / collapsed
      const offsets = runW > 0.45 ? [0, 0.5, Math.PI, Math.PI + 0.5] : [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5];
      for (let i = 0; i < 4; i++) {
        const restFold = restW * (i < 2 ? -0.65 : 0.6);
        const grazeSpread = grazeW * (i === 0 ? -0.14 : i === 1 ? 0.1 : 0);
        const pounceReach = pounceW * (i < 2 ? -0.78 : 0.58);
        const feedBrace = feedW * (i < 2 ? -0.22 : 0.18);
        const collapsedLimp = collapsedW * (i < 2 ? -0.35 + (i === 0 ? 0.12 : -0.1) : 0.28 + Math.sin(t * 1.1 + i) * 0.03);
        parts.legs[i].rotation.z =
          Math.sin(s + offsets[i]) * locoAmp + restFold + grazeSpread + pounceReach + feedBrace + collapsedLimp;
      }
    }

    if (parts.body) {
      const baseBodyY = parts.kind === 'harimau' ? 0.92 : parts.kind === 'rubah' ? 0.64 : 0.98;
      const bob = Math.sin(s * 2) * (runW * 0.08 + walkW * 0.025 + stalkW * 0.015);
      const drop =
        restW * (parts.kind === 'harimau' ? -0.34 : -0.08) -
        stalkW * (parts.kind === 'rubah' ? 0.14 : 0.12) +
        pounceW * (parts.kind === 'rubah' ? 0.22 : 0) -
        grazeW * 0.05 -
        feedW * (parts.kind === 'rubah' ? 0.16 : 0.26) -
        collapsedW * 0.56;
      parts.body.position.y = baseBodyY + bob + drop;
      parts.body.rotation.x = collapsedW * 1.38;
    }

    if (parts.head) {
      const baseHeadY = parts.kind === 'harimau' ? 1.12 : parts.kind === 'rubah' ? 0.88 : 1.62;
      const baseHeadX = parts.kind === 'harimau' ? 0.82 : parts.kind === 'rubah' ? 0.58 : 0.72;
      const feedTug = feedW * (Math.sin(t * 4.8) * 0.08 + Math.sin(t * 1.5) * 0.05);
      const headDrop =
        parts.kind === 'rusa'
          ? -grazeW * 0.78 - restW * 0.1 - collapsedW * 1.05
          : parts.kind === 'rubah'
            ? -stalkW * 0.18 + pounceW * 0.16 - feedW * 0.44 + feedTug
            : -restW * 0.28 - stalkW * 0.18 - feedW * 0.58 + feedTug;
      const nibble = grazeW * Math.sin(t * 5.2) * 0.06;
      parts.head.position.y = baseHeadY + headDrop + nibble;
      parts.head.position.x = baseHeadX + (parts.kind === 'rusa' ? grazeW * 0.18 : feedW * 0.14);
      parts.head.rotation.y = (poseHint.headYaw ?? Math.sin(t * 1.2) * 0.18) * (1 - runW * 0.7 - collapsedW * 0.9);
      parts.head.rotation.z =
        parts.kind === 'rusa'
          ? -grazeW * 0.55 + nibble - collapsedW * 0.45
          : stalkW * 0.12 - feedW * 0.46 + feedTug;
    }

    if (parts.tail) {
      const tailFreq = runW > 0.4 ? 6.5 : feedW > 0.4 ? 2.6 : 2.2;
      const tailAmp = collapsedW > 0.4 ? 0.02 : runW > 0.4 ? 0.34 : 0.2;
      parts.tail.rotation.y = Math.sin(t * tailFreq) * tailAmp;
    }
    return;
  }

  if (parts.legs && parts.legs.length > 0) {
    parts.legs.forEach((leg, i) => {
      const phase = i % 2 === 0 ? 0 : Math.PI;
      if (parts.kind === 'kepiting' || parts.kind === 'kalajengking') {
        leg.rotation.z = Math.sin(s * 1.8 + i) * 0.25;
      } else if (parts.kind === 'tikus') {
        leg.position.y = 0.055 + Math.abs(Math.sin(s * 2.4 + phase)) * 0.05;
      } else {
        leg.rotation.z = Math.sin(s + phase) * 0.38;
      }
    });
  }

  if (parts.leftWing && parts.rightWing) {
    if (parts.kind === 'penyu') {
      // Authentic sea-turtle figure-8 gliding hydrofoil wingbeats (downstroke power + feathered recovery)
      const stroke = t * 2.15 * speedMult;
      const flap = Math.sin(stroke) * 0.46;
      const feather = Math.cos(stroke) * 0.28;
      parts.leftWing.rotation.set(flap, Math.sin(stroke) * 0.16, feather);
      parts.rightWing.rotation.set(-flap, -Math.sin(stroke) * 0.16, feather);
    } else if (parts.kind === 'ikan_kecil') {
      // Quick stabilizing pectoral fin flutter
      const flutter = Math.sin(t * 9.2 * speedMult) * 0.34;
      parts.leftWing.rotation.y = flutter;
      parts.rightWing.rotation.y = -flutter;
    } else {
      const flapSpeed = parts.kind === 'elang' ? 5.2 : 2.6;
      const flapAmp = parts.kind === 'elang' ? 0.55 : 0.28;
      const angle = Math.sin(t * flapSpeed * speedMult) * flapAmp;
      parts.leftWing.rotation.x = angle;
      parts.rightWing.rotation.x = -angle;
    }
  }

  if (parts.tail) {
    if (parts.kind === 'hiu') {
      // Powerful smooth shark caudal sweep coupled with subtle counter-yaw along torso
      const sharkPhase = t * 4.4 * speedMult;
      parts.tail.rotation.y = Math.sin(sharkPhase) * 0.34;
      if (parts.body) {
        parts.body.rotation.y = -Math.sin(sharkPhase - 0.55) * 0.075;
        parts.body.rotation.x = Math.sin(sharkPhase * 0.5) * 0.04;
      }
    } else if (parts.kind === 'ikan_kecil') {
      // Agile sinuous tropical reef-fish tail & body undulation
      const fishPhase = t * 8.4 * speedMult;
      parts.tail.rotation.y = Math.sin(fishPhase) * 0.44;
      if (parts.body) {
        parts.body.rotation.y = -Math.sin(fishPhase - 0.65) * 0.11;
      }
    } else if (parts.kind !== 'kalajengking') {
      parts.tail.rotation.y = Math.sin(t * 3.5 * speedMult) * 0.22;
    }
  }

  if (parts.pythonRig) {
    updateReticulatedPythonPose(parts.pythonRig, t, speedMult);
  }

  if (parts.segments && parts.segments.length > 0) {
    parts.segments.forEach((seg, idx) => {
      seg.position.z = Math.sin(t * 5.2 * speedMult - idx * 0.72) * 0.22;
    });
  }

  if (parts.head) {
    parts.head.rotation.y = Math.sin(t * 1.4) * 0.16;
  }
}
