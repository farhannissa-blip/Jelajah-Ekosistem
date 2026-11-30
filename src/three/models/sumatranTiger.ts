import * as THREE from 'three';
import type { AnimatedActorParts, WildlifePoseHint } from './animals';

/**
 * High-Detail Procedural 3D Sumatran Tiger (Panthera tigris sumatrae)
 * ============================================================================
 * - Authentic Sumatran proportions: compact, muscular, agile tropical predator
 *   with broad shoulders, tucked feline waist, fuller cheek/neck ruff, and
 *   narrower, closer-spaced, asymmetric branching dark stripes.
 * - Procedural PBR fur textures (sRGB albedo + directional fur bump + matte
 *   roughness + subtle velvet sheen — zero plastic gloss, zero external files).
 * - Full articulated skeletal rig grounded flush at y = 0.0 with zero-GC
 *   procedural animation supporting walk, stalk/sniff, gallop, idle/observe,
 *   independent ear motion, flexible 5-segment tail, and sphinx resting pose.
 */

export interface ForelimbRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  paw: THREE.Group;
}

export interface HindlimbRig {
  hip: THREE.Group;
  knee: THREE.Group;
  hock: THREE.Group;
  paw: THREE.Group;
}

export interface SumatranTigerRig {
  pelvisRoot: THREE.Group;
  torsoMesh: THREE.Mesh;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  fl: ForelimbRig;
  fr: ForelimbRig;
  bl: HindlimbRig;
  br: HindlimbRig;
  tailSegs: THREE.Group[];
  phaseOffset: number;
}

interface TigerAssetCache {
  bodyMat: THREE.MeshPhysicalMaterial;
  headMat: THREE.MeshPhysicalMaterial;
  limbMat: THREE.MeshPhysicalMaterial;
  tailMat: THREE.MeshPhysicalMaterial;
  ruffMat: THREE.MeshPhysicalMaterial;
  earBackMat: THREE.MeshPhysicalMaterial;
  earInnerMat: THREE.MeshStandardMaterial;
  noseMat: THREE.MeshPhysicalMaterial;
  lipMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshPhysicalMaterial;
  whiskerMat: THREE.MeshStandardMaterial;
  pawPadMat: THREE.MeshStandardMaterial;
  geos: Record<string, THREE.BufferGeometry>;
}

let cachedAssets: TigerAssetCache | null = null;

// Ultra-fast deterministic integer hash & 2D smooth value noise (15x faster than Math.sin)
function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  return (
    noise2(x, y) * 0.54 +
    noise2(x * 2.03 + 17.1, y * 2.07 + 9.4) * 0.30 +
    noise2(x * 4.11 + 31.7, y * 4.05 + 23.2) * 0.16
  );
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates high-resolution Sumatran Tiger torso PBR maps (Albedo + Fur Bump + Roughness).
 * UV convention:
 *   u = 0 (rump) -> 1 (shoulders / neck)
 *   v = 0 & 1 (dorsal spine), v = 0.25 (right flank), v = 0.5 (ventral belly), v = 0.75 (left flank)
 * Left and right flanks use distinct organic phase warps so stripes are never mirror-symmetric.
 */
function createBodyCoatTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const W = 512;
  const H = 256;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = W;
  colCanvas.height = H;
  const cCtx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;

  const colImg = cCtx.createImageData(W, H);
  const bumpImg = bCtx.createImageData(W, H);
  const roughImg = rCtx.createImageData(W, H);

  const cd = colImg.data;
  const bd = bumpImg.data;
  const rd = roughImg.data;

  for (let py = 0; py < H; py++) {
    const v = py / (H - 1); // 0=spine, 0.25=right, 0.5=belly, 0.75=left, 1=spine
    const distFromBelly = Math.abs(v - 0.5) * 2.0; // 0 at ventral belly, 1 at dorsal spine
    const isLeftSide = v > 0.5;
    const sideSeed = isLeftSide ? 11.73 : 2.19;
    const sideFreq = isLeftSide ? 1.04 : 0.97;

    for (let px = 0; px < W; px++) {
      const u = px / (W - 1); // 0=rump, 1=front chest/shoulders

      // Subtle broad coat-tone variation (darker burnt sienna saddle, warmer ochre flanks, creamy belly)
      const nMacro = fbm2(u * 5.2 + 1.3, v * 4.1 + 0.7);
      const nFine = noise2(u * 115.0 + v * 12.0, v * 28.0);
      const hairGrain = noise2(u * 68.0, v * 195.0) * 0.65 + noise2(u * 140.0, v * 320.0) * 0.35;

      // Belly mask: broad creamy white underbelly & brisket tapering slightly at flanks
      const bellyEdgeWarp = (fbm2(u * 8.5 + sideSeed, v * 6.0) - 0.5) * 0.09;
      const chestCreamBoost = smoothstep(0.76, 0.98, u) * 0.14;
      const bellyMask = 1.0 - smoothstep(0.16 + chestCreamBoost + bellyEdgeWarp, 0.36 + chestCreamBoost + bellyEdgeWarp, distFromBelly);

      // Rich Sumatran burnt-orange dorsal saddle fading to golden-ochre flanks (never neon!)
      const dorsalDepth = smoothstep(0.58, 0.98, distFromBelly);
      const baseR = 196 - dorsalDepth * 26 + (nMacro - 0.5) * 20 + (hairGrain - 0.5) * 14;
      const baseG = 104 - dorsalDepth * 24 + (nMacro - 0.5) * 14 + (hairGrain - 0.5) * 10;
      const baseB = 34 - dorsalDepth * 12 + (nMacro - 0.5) * 8 + (hairGrain - 0.5) * 6;

      // Creamy-ivory ventral fur with subtle warm shading
      const creamR = 228 + (nMacro - 0.5) * 14 + (hairGrain - 0.5) * 10;
      const creamG = 216 + (nMacro - 0.5) * 14 + (hairGrain - 0.5) * 10;
      const creamB = 194 + (nMacro - 0.5) * 12 + (hairGrain - 0.5) * 9;

      let r = baseR * (1 - bellyMask) + creamR * bellyMask;
      let g = baseG * (1 - bellyMask) + creamG * bellyMask;
      let b = baseB * (1 - bellyMask) + creamB * bellyMask;

      // Authentic Sumatran Tiger Stripes:
      // Narrower, denser, closer-spaced, organically curved & frequently forking into double loops
      const anatomicalSweep = (1.0 - distFromBelly) * (0.14 - u * 0.09);
      const warp1 = (fbm2(u * 6.5 + sideSeed, distFromBelly * 5.0 + sideSeed * 0.4) - 0.5) * 0.14;
      const warp2 = (noise2(u * 18.0 + sideSeed, distFromBelly * 14.0) - 0.5) * 0.032;

      // Dense primary stripe phase (~16–18 stripes along torso — signature Sumatran density)
      const stripeCoord = (u + anatomicalSweep + warp1 + warp2) * 17.2 * sideFreq + sideSeed * 0.37;
      const primaryWave = Math.sin(stripeCoord * Math.PI * 2);

      // Characteristic Sumatran forked/split double-stripe modulation on mid-flanks
      const forkZone = smoothstep(0.28, 0.52, distFromBelly) * (1.0 - smoothstep(0.76, 0.94, distFromBelly));
      const forkSelector = fbm2(u * 9.0 + sideSeed * 1.3, distFromBelly * 4.5);
      const splitWave = Math.sin((stripeCoord * 2.0 + 0.45) * Math.PI * 2);
      const isForked = forkZone * smoothstep(0.46, 0.66, forkSelector);

      // Narrow crisp stripe core with soft fur-tuft edge modulation
      const furEdgeJitter = (hairGrain - 0.5) * 0.16 + (nFine - 0.5) * 0.12;
      const primaryStripe = smoothstep(0.54 + furEdgeJitter, 0.78 + furEdgeJitter, primaryWave);
      const doubleStripe = isForked * smoothstep(0.50 + furEdgeJitter, 0.76 + furEdgeJitter, splitWave) * smoothstep(-0.15, 0.45, primaryWave);

      // Secondary shorter intercalary half-stripes descending from dorsal spine
      const interWave = Math.sin((stripeCoord + 0.5) * Math.PI * 2);
      const interMask = smoothstep(0.56, 0.88, distFromBelly) * smoothstep(0.44, 0.68, fbm2(u * 11.5 + sideSeed * 2.1, 3.1));
      const interStripe = interMask * smoothstep(0.64 + furEdgeJitter, 0.86 + furEdgeJitter, interWave);

      // Small dark Sumatran flank-margin spots near the orange-to-cream transition
      const spotZone = smoothstep(0.18, 0.28, distFromBelly) * (1.0 - smoothstep(0.32, 0.44, distFromBelly));
      const spotNoise = noise2(u * 26.0 + sideSeed, distFromBelly * 24.0);
      const flankSpots = spotZone * smoothstep(0.66, 0.82, spotNoise) * 0.85;

      // Dorsal spine subtle dark midline bridge (interrupted organically)
      const spineMask = smoothstep(0.92, 0.995, distFromBelly) * smoothstep(0.35, 0.68, fbm2(u * 14.0, 1.7));

      // Fade stripes cleanly before the pure creamy belly center
      const stripeAllow = smoothstep(0.17, 0.33, distFromBelly) * (1.0 - chestCreamBoost * 1.4);
      const stripeRaw = Math.min(1.0, Math.max(primaryStripe, doubleStripe, interStripe, flankSpots) * stripeAllow + spineMask * 0.65);

      // Warm dark umber fringe right along stripe border -> authentic hair overlap!
      const stripeCore = smoothstep(0.28, 0.72, stripeRaw);
      const stripeFringe = smoothstep(0.06, 0.32, stripeRaw) * (1.0 - stripeCore);

      // Apply dark umber fringe first
      r = r * (1 - stripeFringe * 0.48) + 72 * (stripeFringe * 0.48);
      g = g * (1 - stripeFringe * 0.48) + 38 * (stripeFringe * 0.48);
      b = b * (1 - stripeFringe * 0.48) + 18 * (stripeFringe * 0.48);

      // Apply rich charcoal-black Sumatran stripe (subtle fur tone variation, never flat #000000)
      const darkR = 23 + hairGrain * 13;
      const darkG = 19 + hairGrain * 10;
      const darkB = 16 + hairGrain * 8;
      r = r * (1 - stripeCore) + darkR * stripeCore;
      g = g * (1 - stripeCore) + darkG * stripeCore;
      b = b * (1 - stripeCore) + darkB * stripeCore;

      const idx = (py * W + px) * 4;
      cd[idx] = Math.max(0, Math.min(255, r));
      cd[idx + 1] = Math.max(0, Math.min(255, g));
      cd[idx + 2] = Math.max(0, Math.min(255, b));
      cd[idx + 3] = 255;

      // Directional fur bump value (coarse tuft + fine hair shafts)
      const bumpVal = 112 + hairGrain * 92 + (nMacro - 0.5) * 34 - stripeCore * 14;
      const bv = Math.max(0, Math.min(255, bumpVal));
      bd[idx] = bv;
      bd[idx + 1] = bv;
      bd[idx + 2] = bv;
      bd[idx + 3] = 255;

      // Matte fur roughness (0.80..0.93 -> 204..238) so light stays soft and velvety
      const roughVal = 212 + (1.0 - hairGrain) * 24 + bellyMask * 8 - stripeCore * 6;
      const rv = Math.max(195, Math.min(246, roughVal));
      rd[idx] = rv;
      rd[idx + 1] = rv;
      rd[idx + 2] = rv;
      rd[idx + 3] = 255;
    }
  }

  cCtx.putImageData(colImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  // Overlay crisp directional hair-strand strokes on both color & bump maps for up-close fur realism
  cCtx.lineCap = 'round';
  bCtx.lineCap = 'round';
  for (let i = 0; i < 2200; i++) {
    const h1 = hash2(i * 17 + 11, 37);
    const h2 = hash2(i * 23 + 31, 91);
    const h3 = hash2(i * 37 + 53, 19);
    const x = h1 * W;
    const y = h2 * H;
    const v = y / H;
    const dirY = v < 0.5 ? 1.4 : -1.4; // hair sweeps gently down toward belly
    const len = 4.5 + h3 * 7.5;

    // Color fur micro-strand (subtle highlight or shadow)
    const bright = h3 > 0.5;
    cCtx.strokeStyle = bright ? 'rgba(248, 224, 186, 0.08)' : 'rgba(28, 16, 10, 0.085)';
    cCtx.lineWidth = 0.8 + h3 * 0.9;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x - len, y + dirY);
    cCtx.stroke();

    // Bump fur micro-strand
    bCtx.strokeStyle = bright ? 'rgba(245, 245, 245, 0.16)' : 'rgba(35, 35, 35, 0.16)';
    bCtx.lineWidth = 0.9 + h3 * 0.8;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x - len, y + dirY);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates authentic Sumatran Tiger head & facial markings texture (512x512).
 * UV: u=0 (back of cranium) -> u=1 (nose tip), v=0/1 (top forehead), v=0.25 (right cheek), v=0.5 (chin/under-muzzle), v=0.75 (left cheek).
 */
function createHeadCoatTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const W = 256;
  const H = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = W;
  cCanvas.height = H;
  const cCtx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = W;
  bCanvas.height = H;
  const bCtx = bCanvas.getContext('2d')!;

  const colImg = cCtx.createImageData(W, H);
  const bumpImg = bCtx.createImageData(W, H);
  const cd = colImg.data;
  const bd = bumpImg.data;

  for (let py = 0; py < H; py++) {
    const v = py / (H - 1);
    const distFromChin = Math.abs(v - 0.5) * 2.0; // 0=chin, 1=forehead crown
    const cheekDist = Math.min(Math.abs(v - 0.25), Math.abs(v - 0.75)); // 0=cheek midline
    const isLeft = v > 0.5;
    const asym = isLeft ? 0.018 : -0.014;

    for (let px = 0; px < W; px++) {
      const u = px / (W - 1); // 0=occiput, 0.55=eyes, 0.85=muzzle, 1.0=nose tip
      const hair = noise2(u * 95.0, v * 150.0) * 0.65 + noise2(u * 45.0, v * 65.0) * 0.35;
      const nSoft = fbm2(u * 8.0 + 3.1, v * 8.0 + 1.4);

      // Rich burnt-ochre tiger face coat
      let r = 192 - smoothstep(0.6, 0.98, distFromChin) * 18 + (nSoft - 0.5) * 18 + (hair - 0.5) * 14;
      let g = 102 - smoothstep(0.6, 0.98, distFromChin) * 16 + (nSoft - 0.5) * 12 + (hair - 0.5) * 10;
      let b = 34 + (nSoft - 0.5) * 8 + (hair - 0.5) * 6;

      // Creamy-white cheek ruff, lower jowl, chin, and upper muzzle sides
      const jowlCream = (1.0 - smoothstep(0.24, 0.48, distFromChin)) * smoothstep(0.05, 0.32, u);
      const sideMuzzleCream = smoothstep(0.68, 0.86, u) * (1.0 - smoothstep(0.42, 0.68, distFromChin));
      // Authentic bright white supraocular eye-brow spots right above each eye!
      const browSpotU = (u - 0.56) / 0.085;
      const browSpotV = (Math.min(Math.abs(v - 0.135), Math.abs(v - 0.865))) / 0.055;
      const browSpot = Math.exp(-(browSpotU * browSpotU + browSpotV * browSpotV) * 1.45);
      // Soft pale fur right underneath the eyes
      const underEyeU = (u - 0.60) / 0.10;
      const underEyeV = (Math.min(Math.abs(v - 0.21), Math.abs(v - 0.79))) / 0.048;
      const underEyeCream = Math.exp(-(underEyeU * underEyeU + underEyeV * underEyeV) * 1.6) * 0.75;

      const whiteBlend = Math.min(1.0, Math.max(jowlCream, sideMuzzleCream * 0.92, browSpot * 0.95, underEyeCream));
      const cR = 236 + (hair - 0.5) * 10;
      const cG = 228 + (hair - 0.5) * 10;
      const cB = 212 + (hair - 0.5) * 10;
      r = r * (1 - whiteBlend) + cR * whiteBlend;
      g = g * (1 - whiteBlend) + cG * whiteBlend;
      b = b * (1 - whiteBlend) + cB * whiteBlend;

      // Iconic Sumatran forehead "Wang" / crown markings (curved organic dark bars across crown)
      const crownMask = smoothstep(0.74, 0.92, distFromChin) * smoothstep(0.06, 0.24, u) * (1.0 - smoothstep(0.58, 0.74, u));
      const wangPhase = (u + asym + (1.0 - distFromChin) * 0.22 + (nSoft - 0.5) * 0.05) * 13.5;
      const wangBars = crownMask * smoothstep(0.52, 0.78, Math.sin(wangPhase * Math.PI * 2));
      // Central forehead vertical bridge connecting the crown bars
      const centerSpineLine = smoothstep(0.955, 0.992, distFromChin) * smoothstep(0.20, 0.34, u) * (1.0 - smoothstep(0.56, 0.68, u));

      // Sweeping dark cheek stripes curving back from near the eye/muzzle across the pale cheek ruff
      const cheekMask = smoothstep(0.16, 0.32, u) * (1.0 - smoothstep(0.62, 0.76, u)) * (1.0 - smoothstep(0.11, 0.20, cheekDist));
      const cheekCurve = Math.sin((distFromChin * 14.5 + u * 6.5 + asym * 8.0 + (nSoft - 0.5) * 1.1) * Math.PI);
      const cheekStripes = cheekMask * smoothstep(0.62, 0.85, cheekCurve);

      // Dark tear-duct / orbital liner framing the inner & lower eye contour
      const eyeRingU = (u - 0.60) / 0.085;
      const eyeRingV = Math.min(Math.abs(v - 0.165), Math.abs(v - 0.835)) / 0.036;
      const eyeLiner = Math.exp(-(eyeRingU * eyeRingU + eyeRingV * eyeRingV) * 2.2) * 0.85;

      // Fine dark muzzle bridge speckles & whisker-dot lines
      const bridgeMask = smoothstep(0.66, 0.88, u) * smoothstep(0.78, 0.95, distFromChin);
      const bridgeSpecks = bridgeMask * smoothstep(0.68, 0.86, noise2(u * 42.0, v * 38.0)) * 0.45;

      const stripeAmt = Math.min(1.0, Math.max(wangBars, centerSpineLine * 0.88, cheekStripes * 0.92, eyeLiner, bridgeSpecks));
      const dR = 24 + hair * 12;
      const dG = 19 + hair * 10;
      const dB = 16 + hair * 8;
      r = r * (1 - stripeAmt) + dR * stripeAmt;
      g = g * (1 - stripeAmt) + dG * stripeAmt;
      b = b * (1 - stripeAmt) + dB * stripeAmt;

      const idx = (py * W + px) * 4;
      cd[idx] = Math.max(0, Math.min(255, r));
      cd[idx + 1] = Math.max(0, Math.min(255, g));
      cd[idx + 2] = Math.max(0, Math.min(255, b));
      cd[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, 118 + hair * 84 - stripeAmt * 12));
      bd[idx] = bv;
      bd[idx + 1] = bv;
      bd[idx + 2] = bv;
      bd[idx + 3] = 255;
    }
  }

  cCtx.putImageData(colImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  // Subtle facial directional fur brush strokes radiating rearward from nose
  cCtx.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const h1 = hash2(i * 19 + 7, 72);
    const h2 = hash2(i * 29 + 13, 49);
    const h3 = hash2(i * 41 + 23, 18);
    const x = h1 * W;
    const y = h2 * H;
    cCtx.strokeStyle = h3 > 0.5 ? 'rgba(255, 236, 204, 0.08)' : 'rgba(24, 14, 9, 0.085)';
    cCtx.lineWidth = 0.7 + h3 * 0.65;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x - (3 + h3 * 4.5), y + (h2 < 0.5 ? 0.9 : -0.9));
    cCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/**
 * Generates banded anatomical limb coat & ringed tail coat with authentic solid charcoal tail tip.
 */
function createLimbAndTailTextures(): {
  limbMap: THREE.CanvasTexture;
  limbBump: THREE.CanvasTexture;
  tailMap: THREE.CanvasTexture;
} {
  // --- Limb Map (u: 0=top of segment -> 1=bottom toward paw, v: 0=front/outer -> 0.5=inner creamy side) ---
  const LW = 256;
  const LH = 128;
  const lCan = document.createElement('canvas');
  lCan.width = LW;
  lCan.height = LH;
  const lCtx = lCan.getContext('2d')!;
  const lbCan = document.createElement('canvas');
  lbCan.width = LW;
  lbCan.height = LH;
  const lbCtx = lbCan.getContext('2d')!;

  const lImg = lCtx.createImageData(LW, LH);
  const lbImg = lbCtx.createImageData(LW, LH);
  const ld = lImg.data;
  const lbd = lbImg.data;

  for (let py = 0; py < LH; py++) {
    const v = py / (LH - 1);
    const innerSide = 1.0 - Math.abs(v - 0.5) * 2.0; // 1 on inner leg, 0 on outer leg
    for (let px = 0; px < LW; px++) {
      const u = px / (LW - 1);
      const hair = noise2(u * 80.0, v * 110.0) * 0.65 + noise2(u * 35.0, v * 48.0) * 0.35;
      const nSoft = fbm2(u * 7.0 + 2.1, v * 5.0 + 0.8);

      // Warm tawny outer leg fading smoothly to creamy-white inner leg & lower ankle/paw
      const creamMix = Math.min(1.0, smoothstep(0.44, 0.78, innerSide) * 0.92 + smoothstep(0.76, 0.98, u) * 0.65);
      let r = (194 + (nSoft - 0.5) * 18 + (hair - 0.5) * 12) * (1 - creamMix) + (234 + (hair - 0.5) * 10) * creamMix;
      let g = (108 + (nSoft - 0.5) * 14 + (hair - 0.5) * 10) * (1 - creamMix) + (222 + (hair - 0.5) * 10) * creamMix;
      let b = (38 + (nSoft - 0.5) * 8 + (hair - 0.5) * 6) * (1 - creamMix) + (200 + (hair - 0.5) * 9) * creamMix;

      // Diagonal/horizontal narrow Sumatran leg bands (denser on upper/outer leg, fading toward paw)
      const bandCoord = (u * 5.8 + (nSoft - 0.5) * 0.38 + Math.sin(v * Math.PI * 2) * 0.14);
      const bandWave = Math.sin(bandCoord * Math.PI * 2);
      const bandAllow = (1.0 - smoothstep(0.52, 0.80, innerSide)) * (1.0 - smoothstep(0.72, 0.94, u));
      const bandMask = bandAllow * smoothstep(0.56 + (hair - 0.5) * 0.15, 0.80 + (hair - 0.5) * 0.15, bandWave);

      r = r * (1 - bandMask) + (24 + hair * 12) * bandMask;
      g = g * (1 - bandMask) + (20 + hair * 10) * bandMask;
      b = b * (1 - bandMask) + (17 + hair * 8) * bandMask;

      const idx = (py * LW + px) * 4;
      ld[idx] = Math.max(0, Math.min(255, r));
      ld[idx + 1] = Math.max(0, Math.min(255, g));
      ld[idx + 2] = Math.max(0, Math.min(255, b));
      ld[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, 118 + hair * 88));
      lbd[idx] = bv;
      lbd[idx + 1] = bv;
      lbd[idx + 2] = bv;
      lbd[idx + 3] = 255;
    }
  }
  lCtx.putImageData(lImg, 0, 0);
  lbCtx.putImageData(lbImg, 0, 0);

  const limbMap = new THREE.CanvasTexture(lCan);
  limbMap.colorSpace = THREE.SRGBColorSpace;
  limbMap.wrapS = THREE.ClampToEdgeWrapping;
  limbMap.wrapT = THREE.RepeatWrapping;
  limbMap.anisotropy = 4;

  const limbBump = new THREE.CanvasTexture(lbCan);
  limbBump.wrapS = THREE.ClampToEdgeWrapping;
  limbBump.wrapT = THREE.RepeatWrapping;
  limbBump.anisotropy = 4;

  // --- Ringed Sumatran Tail Map (u=0 base -> u=1 black tail tip) ---
  const TW = 256;
  const TH = 64;
  const tCan = document.createElement('canvas');
  tCan.width = TW;
  tCan.height = TH;
  const tCtx = tCan.getContext('2d')!;
  const tImg = tCtx.createImageData(TW, TH);
  const td = tImg.data;

  for (let py = 0; py < TH; py++) {
    const v = py / (TH - 1);
    const underTail = 1.0 - Math.abs(v - 0.5) * 2.0;
    for (let px = 0; px < TW; px++) {
      const u = px / (TW - 1);
      const hair = noise2(u * 90.0, v * 80.0);
      const warp = (fbm2(u * 9.0, v * 4.0) - 0.5) * 0.08;

      const creamUnder = smoothstep(0.55, 0.88, underTail) * (1.0 - smoothstep(0.55, 0.85, u)) * 0.55;
      let r = (196 - u * 18) * (1 - creamUnder) + 228 * creamUnder;
      let g = (112 - u * 16) * (1 - creamUnder) + 216 * creamUnder;
      let b = (42 - u * 10) * (1 - creamUnder) + 194 * creamUnder;

      // Iconic Sumatran banded tail (~9 dark rings) + solid black tip at u > 0.83
      const ringWave = Math.sin((u * 9.2 + warp) * Math.PI * 2);
      const ringMask = smoothstep(0.32 + (hair - 0.5) * 0.14, 0.62 + (hair - 0.5) * 0.14, ringWave);
      const blackTip = smoothstep(0.81 + (hair - 0.5) * 0.03, 0.87 + (hair - 0.5) * 0.03, u);
      const dark = Math.max(ringMask, blackTip);

      r = r * (1 - dark) + (22 + hair * 12) * dark;
      g = g * (1 - dark) + (18 + hair * 10) * dark;
      b = b * (1 - dark) + (16 + hair * 8) * dark;

      const idx = (py * TW + px) * 4;
      td[idx] = Math.max(0, Math.min(255, r));
      td[idx + 1] = Math.max(0, Math.min(255, g));
      td[idx + 2] = Math.max(0, Math.min(255, b));
      td[idx + 3] = 255;
    }
  }
  tCtx.putImageData(tImg, 0, 0);

  const tailMap = new THREE.CanvasTexture(tCan);
  tailMap.colorSpace = THREE.SRGBColorSpace;
  tailMap.wrapS = THREE.ClampToEdgeWrapping;
  tailMap.wrapT = THREE.RepeatWrapping;
  tailMap.anisotropy = 4;

  return { limbMap, limbBump, tailMap };
}

/**
 * Generates golden-amber feline iris with natural radial striations, dark limbal ring,
 * and crisp vertical-elliptical predator slit pupil.
 */
function createAmberEyeTexture(): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const cx = S * 0.5;
  const cy = S * 0.5;

  // Dark scleral rim
  ctx.fillStyle = '#14110f';
  ctx.fillRect(0, 0, S, S);

  // Golden-amber radial iris gradient
  const grad = ctx.createRadialGradient(cx, cy, S * 0.08, cx, cy, S * 0.44);
  grad.addColorStop(0.0, '#f4c54c');
  grad.addColorStop(0.38, '#e3a22b');
  grad.addColorStop(0.76, '#b86f16');
  grad.addColorStop(0.92, '#3d2511');
  grad.addColorStop(1.0, '#14110f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, S * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Radial organic iris fiber striations
  for (let i = 0; i < 110; i++) {
    const a = (i / 110) * Math.PI * 2;
    const n = hash2(i * 17 + 5, 33);
    ctx.strokeStyle = n > 0.5 ? 'rgba(255, 226, 130, 0.24)' : 'rgba(92, 46, 10, 0.28)';
    ctx.lineWidth = 1.2 + n * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * S * 0.14, cy + Math.sin(a) * S * 0.14);
    ctx.lineTo(cx + Math.cos(a) * S * (0.37 + n * 0.05), cy + Math.sin(a) * S * (0.37 + n * 0.05));
    ctx.stroke();
  }

  // Crisp vertical-elliptical feline slit pupil (calm forest-light dilation)
  ctx.fillStyle = '#070606';
  ctx.beginPath();
  ctx.ellipse(cx, cy, S * 0.115, S * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle inner catchlight glow hint (physical clearcoat adds live specular reflection on top)
  ctx.fillStyle = 'rgba(255, 250, 235, 0.72)';
  ctx.beginPath();
  ctx.ellipse(cx - S * 0.09, cy - S * 0.11, S * 0.042, S * 0.032, -0.4, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates dark charcoal outer ear texture featuring the iconic white Sumatran tiger
 * rear ear spot (ocellus / "false eye") used for cub communication in dense jungle!
 */
function createEarBackTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1613';
  ctx.fillRect(0, 0, S, S);

  // Warm burnt-ochre base rim where ear joins cranium
  const baseGrad = ctx.createLinearGradient(0, S, 0, S * 0.55);
  baseGrad.addColorStop(0, 'rgba(182, 98, 34, 0.85)');
  baseGrad.addColorStop(1, 'rgba(27, 22, 19, 0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, S, S);

  // Iconic bright creamy-white rear ear spot (ocellus)
  const spotGrad = ctx.createRadialGradient(S * 0.5, S * 0.48, S * 0.05, S * 0.5, S * 0.48, S * 0.25);
  spotGrad.addColorStop(0.0, '#f3ecde');
  spotGrad.addColorStop(0.68, '#ebe2cf');
  spotGrad.addColorStop(1.0, 'rgba(27, 22, 19, 0)');
  ctx.fillStyle = spotGrad;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.48, S * 0.26, S * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft creamy-ochre fur texture for the Sumatran cheek ruff & whisker pads
 * (includes authentic rows of small dark vibrissae follicle dots).
 */
function createWhiskerPadTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ebe3d3';
  ctx.fillRect(0, 0, S, S);

  // Soft warm fur tinting
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#e3d5be');
  g.addColorStop(0.5, '#f0e9db');
  g.addColorStop(1, '#dfd4be');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // 4 horizontal rows of fine dark tiger whisker-follicle dots
  ctx.fillStyle = 'rgba(26, 20, 17, 0.78)';
  for (let row = 0; row < 4; row++) {
    const ry = S * (0.28 + row * 0.14);
    for (let col = 0; col < 5; col++) {
      const rx = S * (0.20 + col * 0.145 + (row % 2) * 0.03);
      ctx.beginPath();
      ctx.ellipse(rx, ry, 3.0, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface LoftCrossSection {
  x: number;
  cy: number;
  ryTop: number;
  ryBot: number;
  rz: number;
  dorsalPinch?: number; // sharpens dorsal ridge slightly
  ventralFlat?: number; // subtly flattens belly/sole
  uOverride?: number;
}

/**
 * Builds an outward-normal-verified sculpted anatomical BufferGeometry along +X.
 * Cross section parameter theta ∈ [0, 2π]:
 *   theta = 0   -> top (+Y)
 *   theta = π/2 -> right (+Z)
 *   theta = π   -> bottom (-Y)
 *   theta = 3π/2 -> left (-Z)
 * UV: u = slice progress [0..1], v = theta / (2π).
 */
function buildHorizontalLoft(
  sections: LoftCrossSection[],
  radialSegs: number,
  capStart = true,
  capEnd = true,
): THREE.BufferGeometry {
  const rings = sections.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rings; i++) {
    const sec = sections[i];
    const u = sec.uOverride !== undefined ? sec.uOverride : i / Math.max(1, rings - 1);
    const dorsalPinch = sec.dorsalPinch ?? 0;
    const ventralFlat = sec.ventralFlat ?? 0;

    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let yLocal = cosT >= 0 ? cosT * sec.ryTop : cosT * sec.ryBot;
      if (dorsalPinch > 0 && cosT > 0.45) {
        yLocal += (cosT - 0.45) * dorsalPinch;
      }
      if (ventralFlat > 0 && cosT < -0.55) {
        yLocal -= (cosT + 0.55) * ventralFlat;
      }

      // Slight pear-shaped feline ribcage contour (broader mid-upper flanks, sleeker lower belly)
      const zScale = cosT < -0.15 ? 1.0 - (-cosT - 0.15) * 0.14 : 1.0;
      const zLocal = sinT * sec.rz * zScale;

      positions.push(sec.x, sec.cy + yLocal, zLocal);
      uvs.push(u, v);
    }
  }

  // Verified outward winding for +X progression & theta 0(+Y) -> π/2(+Z): (a, c, b) & (c, d, b)
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = i * cols + (j + 1);
      const d = (i + 1) * cols + (j + 1);
      indices.push(a, c, b);
      indices.push(c, d, b);
    }
  }

  // Smooth rounded end-caps
  if (capStart) {
    const first = sections[0];
    const centerIdx = positions.length / 3;
    positions.push(first.x - 0.015, first.cy, 0);
    uvs.push(0, 0.5);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(centerIdx, j, j + 1);
    }
  }

  if (capEnd) {
    const last = sections[rings - 1];
    const lastRingStart = (rings - 1) * cols;
    const centerIdx = positions.length / 3;
    positions.push(last.x + 0.015, last.cy, 0);
    uvs.push(1, 0.5);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(centerIdx, lastRingStart + j + 1, lastRingStart + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

interface LimbSection {
  y: number; // 0 at joint -> negative downward
  cx: number;
  rx: number; // front-back thickness
  rz: number; // left-right thickness
  uOverride?: number;
}

/**
 * Builds an outward-normal-verified sculpted muscular limb segment extending downward (-Y).
 * Cross-section: x = cx + cos(theta)*rx (+X front), z = sin(theta)*rz (+Z right).
 * UV: u = top-to-bottom [0..1], v = theta / (2π).
 */
function buildLimbLoft(sections: LimbSection[], radialSegs: number, flipInnerUV = false): THREE.BufferGeometry {
  const rings = sections.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rings; i++) {
    const sec = sections[i];
    const u = sec.uOverride !== undefined ? sec.uOverride : i / Math.max(1, rings - 1);
    for (let j = 0; j < cols; j++) {
      const vRaw = j / radialSegs;
      const theta = vRaw * Math.PI * 2;
      const x = sec.cx + Math.cos(theta) * sec.rx;
      const z = Math.sin(theta) * sec.rz;
      positions.push(x, sec.y, z);
      // Orient v=0.5 toward the inner side of the body (left vs right limb)
      const v = flipInnerUV ? (vRaw + 0.25) % 1.0 : (vRaw + 0.75) % 1.0;
      uvs.push(u, v);
    }
  }

  // Verified outward winding for -Y progression & x=cos(theta), z=sin(theta): (a, c, b) & (c, d, b)
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = i * cols + (j + 1);
      const d = (i + 1) * cols + (j + 1);
      indices.push(a, c, b);
      indices.push(c, d, b);
    }
  }

  // Top cap (+Y outward)
  const topCenter = positions.length / 3;
  positions.push(sections[0].cx, sections[0].y + 0.015, 0);
  uvs.push(0, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(topCenter, j + 1, j);
  }

  // Bottom cap (-Y outward)
  const botRing = (rings - 1) * cols;
  const botCenter = positions.length / 3;
  positions.push(sections[rings - 1].cx, sections[rings - 1].y - 0.012, 0);
  uvs.push(1, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(botCenter, botRing + j, botRing + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

/**
 * Builds sculpted anatomical Sumatran Tiger geometries and PBR materials once (cached & shared).
 */
function getTigerAssets(): TigerAssetCache {
  if (cachedAssets) return cachedAssets;

  const { map: bodyMap, bumpMap: bodyBump, roughnessMap: bodyRough } = createBodyCoatTextures();
  const { map: headMap, bumpMap: headBump } = createHeadCoatTextures();
  const { limbMap, limbBump, tailMap } = createLimbAndTailTextures();
  const eyeTex = createAmberEyeTexture();
  const earBackTex = createEarBackTexture();
  const whiskerPadTex = createWhiskerPadTexture();

  // Physically-based velvety fur materials (high roughness + subtle velvet sheen = zero plastic look!)
  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: bodyMap,
    bumpMap: bodyBump,
    bumpScale: 0.016,
    roughnessMap: bodyRough,
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.36,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0xe6b885),
  });
  bodyMat.userData.shared = true;

  const headMat = new THREE.MeshPhysicalMaterial({
    map: headMap,
    bumpMap: headBump,
    bumpScale: 0.012,
    roughness: 0.84,
    metalness: 0.02,
    sheen: 0.32,
    sheenRoughness: 0.80,
    sheenColor: new THREE.Color(0xe8c499),
  });
  headMat.userData.shared = true;

  const limbMat = new THREE.MeshPhysicalMaterial({
    map: limbMap,
    bumpMap: limbBump,
    bumpScale: 0.013,
    roughness: 0.86,
    metalness: 0.02,
    sheen: 0.30,
    sheenRoughness: 0.80,
    sheenColor: new THREE.Color(0xe4b888),
  });
  limbMat.userData.shared = true;

  const tailMat = new THREE.MeshPhysicalMaterial({
    map: tailMap,
    bumpMap: limbBump,
    bumpScale: 0.012,
    roughness: 0.86,
    metalness: 0.02,
    sheen: 0.28,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xdca874),
  });
  tailMat.userData.shared = true;

  const ruffMat = new THREE.MeshPhysicalMaterial({
    map: whiskerPadTex,
    bumpMap: headBump,
    bumpScale: 0.011,
    roughness: 0.88,
    metalness: 0.01,
    sheen: 0.42,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xf7efe0),
  });
  ruffMat.userData.shared = true;

  const earBackMat = new THREE.MeshPhysicalMaterial({
    map: earBackTex,
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.22,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color(0xcfbca6),
  });
  earBackMat.userData.shared = true;

  const earInnerMat = new THREE.MeshStandardMaterial({
    color: 0xd9c2a8,
    roughness: 0.90,
    metalness: 0.01,
  });
  earInnerMat.userData.shared = true;

  const noseMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c2c31,
    roughness: 0.38,
    metalness: 0.03,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  });
  noseMat.userData.shared = true;

  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x1b1514,
    roughness: 0.62,
    metalness: 0.04,
  });
  lipMat.userData.shared = true;

  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: eyeTex,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    emissive: new THREE.Color(0x2a1804),
    emissiveIntensity: 0.16,
  });
  eyeMat.userData.shared = true;

  const whiskerMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe4,
    roughness: 0.55,
    metalness: 0.02,
  });
  whiskerMat.userData.shared = true;

  const pawPadMat = new THREE.MeshStandardMaterial({
    color: 0x26201d,
    roughness: 0.82,
    metalness: 0.02,
  });
  pawPadMat.userData.shared = true;

  // --- Sculpted Anatomical Geometries ---
  const geos: Record<string, THREE.BufferGeometry> = {};

  // 1. Athletic Sumatran Tiger Torso (rump -0.68 -> muscular haunches -> tucked slender waist -> deep ribcage -> shoulder hump -> brisket +0.62)
  geos.torso = buildHorizontalLoft(
    [
      { x: -0.68, cy: 0.06, ryTop: 0.06, ryBot: 0.07, rz: 0.075 },
      { x: -0.61, cy: 0.065, ryTop: 0.125, ryBot: 0.125, rz: 0.14 },
      { x: -0.49, cy: 0.055, ryTop: 0.165, ryBot: 0.165, rz: 0.185, dorsalPinch: 0.01 },
      { x: -0.34, cy: 0.05, ryTop: 0.16, ryBot: 0.155, rz: 0.175 },
      { x: -0.18, cy: 0.062, ryTop: 0.135, ryBot: 0.128, rz: 0.155, ventralFlat: 0.01 }, // tucked feline waist
      { x: -0.02, cy: 0.052, ryTop: 0.148, ryBot: 0.162, rz: 0.168 },
      { x: 0.15, cy: 0.032, ryTop: 0.178, ryBot: 0.212, rz: 0.194, dorsalPinch: 0.014 }, // deep ribcage
      { x: 0.34, cy: 0.032, ryTop: 0.206, ryBot: 0.228, rz: 0.212, dorsalPinch: 0.022 }, // muscular shoulder hump / withers
      { x: 0.49, cy: 0.028, ryTop: 0.188, ryBot: 0.214, rz: 0.195, dorsalPinch: 0.012 }, // broad chest
      { x: 0.59, cy: 0.038, ryTop: 0.145, ryBot: 0.165, rz: 0.155 }, // brisket taper
      { x: 0.65, cy: 0.065, ryTop: 0.095, ryBot: 0.105, rz: 0.11 }, // neck root blend
    ],
    20,
    true,
    true,
  );

  // 2. Thick Muscular Sumatran Neck (local origin at chest-shoulder junction, extending forward & slightly upward)
  geos.neck = buildHorizontalLoft(
    [
      { x: -0.04, cy: -0.01, ryTop: 0.168, ryBot: 0.178, rz: 0.166, uOverride: 0.74 },
      { x: 0.06, cy: 0.018, ryTop: 0.156, ryBot: 0.162, rz: 0.154, uOverride: 0.82 },
      { x: 0.17, cy: 0.048, ryTop: 0.142, ryBot: 0.146, rz: 0.140, uOverride: 0.90 },
      { x: 0.27, cy: 0.072, ryTop: 0.126, ryBot: 0.122, rz: 0.128, uOverride: 0.97 },
    ],
    16,
    true,
    true,
  );

  // 3. Sculpted Sumatran Neck/Throat Ruff Plume (distinctive fuller tropical throat & chest mane)
  geos.throatRuff = buildHorizontalLoft(
    [
      { x: -0.02, cy: -0.11, ryTop: 0.06, ryBot: 0.075, rz: 0.115 },
      { x: 0.08, cy: -0.08, ryTop: 0.075, ryBot: 0.088, rz: 0.125 },
      { x: 0.19, cy: -0.035, ryTop: 0.068, ryBot: 0.075, rz: 0.115 },
      { x: 0.28, cy: 0.01, ryTop: 0.045, ryBot: 0.05, rz: 0.082 },
    ],
    12,
    true,
    true,
  );

  // 4. Sculpted Anatomical Tiger Cranium (occiput -0.15 -> broad cheekbones -> brow ridge -> sloped nasal bridge -> muzzle +0.24)
  geos.cranium = buildHorizontalLoft(
    [
      { x: -0.16, cy: 0.01, ryTop: 0.095, ryBot: 0.092, rz: 0.105 },
      { x: -0.09, cy: 0.015, ryTop: 0.132, ryBot: 0.122, rz: 0.144, dorsalPinch: 0.01 }, // back skull
      { x: -0.01, cy: 0.014, ryTop: 0.138, ryBot: 0.124, rz: 0.154, dorsalPinch: 0.008 }, // broad zygomatic cheeks
      { x: 0.075, cy: 0.004, ryTop: 0.126, ryBot: 0.108, rz: 0.136 }, // brow / orbital socket plane
      { x: 0.145, cy: -0.016, ryTop: 0.088, ryBot: 0.076, rz: 0.094 }, // mid nasal bridge
      { x: 0.205, cy: -0.028, ryTop: 0.068, ryBot: 0.056, rz: 0.076 }, // broad tiger muzzle
      { x: 0.242, cy: -0.034, ryTop: 0.044, ryBot: 0.038, rz: 0.056 }, // rostrum tip behind nose
    ],
    18,
    true,
    true,
  );

  // 5. Sculpted Tiger Lower Jaw / Mandible (hinged at jawPivot)
  geos.jaw = buildHorizontalLoft(
    [
      { x: -0.02, cy: 0.0, ryTop: 0.035, ryBot: 0.046, rz: 0.082 },
      { x: 0.07, cy: -0.008, ryTop: 0.032, ryBot: 0.042, rz: 0.068 },
      { x: 0.15, cy: -0.012, ryTop: 0.026, ryBot: 0.036, rz: 0.054 },
      { x: 0.195, cy: -0.010, ryTop: 0.018, ryBot: 0.024, rz: 0.042 },
    ],
    12,
    true,
    true,
  );

  // 6. Paired Whisker Pad Cushion (gives the iconic broad big-cat muzzle silhouette)
  geos.whiskerPad = new THREE.SphereGeometry(0.048, 12, 10);
  geos.whiskerPad.scale(1.18, 0.86, 0.92);
  geos.whiskerPad.userData.shared = true;

  // 7. Signature Sumatran Cheek Ruff Flare (swept back below ears & jawline)
  geos.cheekRuff = new THREE.SphereGeometry(0.088, 10, 8);
  geos.cheekRuff.scale(1.12, 0.82, 0.42);
  geos.cheekRuff.userData.shared = true;

  // 8. Anatomical Triangular-Rounded Tiger Nose (Rhinarium)
  geos.nose = new THREE.SphereGeometry(0.031, 10, 8);
  geos.nose.scale(0.88, 0.72, 1.24);
  geos.nose.userData.shared = true;

  geos.nostril = new THREE.SphereGeometry(0.0085, 6, 6);
  geos.nostril.scale(1.2, 0.72, 0.65);
  geos.nostril.userData.shared = true;

  // 9. Eye Globe + Subtle Upper Brow/Eyelid Hood
  geos.eye = new THREE.SphereGeometry(0.0265, 14, 12);
  geos.eye.userData.shared = true;

  geos.eyelid = new THREE.TorusGeometry(0.027, 0.0052, 6, 14, Math.PI * 1.18);
  geos.eyelid.userData.shared = true;

  // 10. Rounded Cupped Tiger Ear (Outer Dark Shell + Iconic White Rear Ocellus + Inner Furred Cavity)
  geos.earOuter = new THREE.SphereGeometry(0.054, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
  geos.earOuter.scale(0.55, 1.05, 0.96);
  geos.earOuter.userData.shared = true;

  geos.earSpot = new THREE.SphereGeometry(0.024, 10, 8);
  geos.earSpot.scale(0.35, 0.88, 1.02);
  geos.earSpot.userData.shared = true;

  geos.earInner = new THREE.SphereGeometry(0.042, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.54);
  geos.earInner.scale(0.42, 0.92, 0.84);
  geos.earInner.userData.shared = true;

  // 11. Delicate Tapered Curved White Whisker Filament (NOT thick plastic sticks!)
  const wCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02, -0.006, 0.072),
    new THREE.Vector3(-0.028, -0.028, 0.148),
  );
  geos.whisker = new THREE.TubeGeometry(wCurve, 5, 0.0014, 4, false);
  geos.whisker.userData.shared = true;

  // 12. Articulated Forelimb Segments (Upper Arm Humerus 0.33m + Forearm Radius 0.36m)
  const makeUpperArm = (flip: boolean) =>
    buildLimbLoft(
      [
        { y: 0.05, cx: 0.0, rx: 0.125, rz: 0.095, uOverride: 0.0 },
        { y: -0.04, cx: 0.012, rx: 0.118, rz: 0.088, uOverride: 0.22 }, // muscular deltoid/shoulder
        { y: -0.17, cx: 0.005, rx: 0.096, rz: 0.076, uOverride: 0.56 },
        { y: -0.33, cx: -0.006, rx: 0.078, rz: 0.066, uOverride: 0.95 }, // elbow
      ],
      14,
      flip,
    );
  geos.upperArmR = makeUpperArm(false);
  geos.upperArmL = makeUpperArm(true);

  const makeForearm = (flip: boolean) =>
    buildLimbLoft(
      [
        { y: 0.03, cx: 0.0, rx: 0.076, rz: 0.064, uOverride: 0.35 },
        { y: -0.10, cx: 0.004, rx: 0.069, rz: 0.059, uOverride: 0.58 }, // sturdy muscular forearm
        { y: -0.25, cx: 0.002, rx: 0.056, rz: 0.051, uOverride: 0.80 },
        { y: -0.36, cx: 0.008, rx: 0.052, rz: 0.050, uOverride: 0.98 }, // wrist/carpus
      ],
      12,
      flip,
    );
  geos.forearmR = makeForearm(false);
  geos.forearmL = makeForearm(true);

  // 13. Articulated Hindlimb Segments (Thigh 0.34m -> Lower Leg 0.31m -> Hock/Metatarsal 0.11m)
  const makeThigh = (flip: boolean) =>
    buildLimbLoft(
      [
        { y: 0.06, cx: -0.01, rx: 0.155, rz: 0.105, uOverride: 0.0 }, // powerful haunch/hip
        { y: -0.07, cx: 0.012, rx: 0.145, rz: 0.096, uOverride: 0.28 },
        { y: -0.20, cx: 0.014, rx: 0.116, rz: 0.082, uOverride: 0.62 },
        { y: -0.34, cx: 0.006, rx: 0.082, rz: 0.066, uOverride: 0.96 }, // knee/stifle
      ],
      14,
      flip,
    );
  geos.thighR = makeThigh(false);
  geos.thighL = makeThigh(true);

  const makeLowerLeg = (flip: boolean) =>
    buildLimbLoft(
      [
        { y: 0.03, cx: 0.0, rx: 0.082, rz: 0.064, uOverride: 0.32 },
        { y: -0.10, cx: -0.008, rx: 0.072, rz: 0.057, uOverride: 0.56 }, // muscular calf/gastrocnemius
        { y: -0.22, cx: -0.004, rx: 0.056, rz: 0.048, uOverride: 0.80 },
        { y: -0.31, cx: -0.006, rx: 0.052, rz: 0.046, uOverride: 0.96 }, // hock/ankle
      ],
      12,
      flip,
    );
  geos.lowerLegR = makeLowerLeg(false);
  geos.lowerLegL = makeLowerLeg(true);

  const makeHock = (flip: boolean) =>
    buildLimbLoft(
      [
        { y: 0.02, cx: -0.004, rx: 0.052, rz: 0.046, uOverride: 0.68 },
        { y: -0.06, cx: 0.004, rx: 0.046, rz: 0.044, uOverride: 0.84 },
        { y: -0.11, cx: 0.010, rx: 0.048, rz: 0.046, uOverride: 0.98 },
      ],
      10,
      flip,
    );
  geos.hockR = makeHock(false);
  geos.hockL = makeHock(true);

  // 14. Broad Sculpted Feline Paw (Metacarpal base + 4 sculpted toes, sole flush at y = -0.062 / -0.095)
  geos.pawBase = new THREE.SphereGeometry(0.056, 10, 8);
  geos.pawBase.scale(1.36, 0.62, 1.18);
  geos.pawBase.userData.shared = true;

  geos.toe = new THREE.SphereGeometry(0.022, 8, 6);
  geos.toe.scale(1.32, 0.86, 0.88);
  geos.toe.userData.shared = true;

  geos.pawSole = new THREE.CylinderGeometry(0.048, 0.054, 0.014, 10);
  geos.pawSole.scale(1.22, 1.0, 1.02);
  geos.pawSole.userData.shared = true;

  // 15. Articulated 5-Segment Tapered Banded Tail (segments slice u cleanly 0.0 -> 1.0 so black tip lands on Seg 4!)
  const tailRadii = [0.056, 0.048, 0.042, 0.036, 0.030, 0.021];
  const tailSegLen = 0.185;
  for (let i = 0; i < 5; i++) {
    const u0 = i / 5;
    const u1 = (i + 1) / 5;
    const r0 = tailRadii[i];
    const r1 = tailRadii[i + 1];
    geos[`tail_${i}`] = buildHorizontalLoft(
      [
        { x: -tailSegLen, cy: 0, ryTop: r1, ryBot: r1, rz: r1, uOverride: u1 },
        { x: -tailSegLen * 0.5, cy: 0, ryTop: (r0 + r1) * 0.5, ryBot: (r0 + r1) * 0.5, rz: (r0 + r1) * 0.5, uOverride: (u0 + u1) * 0.5 },
        { x: 0.015, cy: 0, ryTop: r0, ryBot: r0, rz: r0, uOverride: u0 },
      ],
      10,
      i === 4,
      i === 0,
    );
  }

  cachedAssets = {
    bodyMat,
    headMat,
    limbMat,
    tailMat,
    ruffMat,
    earBackMat,
    earInnerMat,
    noseMat,
    lipMat,
    eyeMat,
    whiskerMat,
    pawPadMat,
    geos,
  };
  return cachedAssets;
}

function buildPawMesh(assets: TigerAssetCache, soleOffsetY: number, isFront: boolean): THREE.Group {
  const pawGroup = new THREE.Group();
  const scale = isFront ? 1.06 : 0.96;

  // Main furry dorsal paw dome
  const base = new THREE.Mesh(assets.geos.pawBase, assets.limbMat);
  base.scale.setScalar(scale);
  base.position.set(0.026 * scale, soleOffsetY + 0.036 * scale, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  pawGroup.add(base);

  // Dark cushioned paw sole resting flush at y = soleOffsetY
  const sole = new THREE.Mesh(assets.geos.pawSole, assets.pawPadMat);
  sole.scale.setScalar(scale);
  sole.position.set(0.024 * scale, soleOffsetY + 0.008, 0);
  pawGroup.add(sole);

  // 4 proportional sculpted feline toes curving naturally forward
  const toeOffsets: Array<[number, number]> = [
    [0.068, -0.044],
    [0.082, -0.016],
    [0.082, 0.016],
    [0.068, 0.044],
  ];
  for (let i = 0; i < toeOffsets.length; i++) {
    const [tx, tz] = toeOffsets[i];
    const toe = new THREE.Mesh(assets.geos.toe, assets.ruffMat);
    toe.scale.setScalar(scale);
    toe.position.set(tx * scale, soleOffsetY + 0.020 * scale, tz * scale);
    toe.castShadow = true;
    pawGroup.add(toe);
  }

  return pawGroup;
}

/**
 * Constructs a complete, anatomically grounded 3D Sumatran Tiger and populates `parts`.
 * Local convention: Forward = +X, Up = +Y, Right = +Z, paw bottoms strictly at y = 0.0.
 */
export function createSumatranTigerModel(group: THREE.Group, parts: AnimatedActorParts): void {
  const assets = getTigerAssets();

  // Pelvis/body root sits at standing height y = 0.74 so all 4 paw soles touch y = 0.000
  const pelvisRoot = new THREE.Group();
  pelvisRoot.position.set(0, 0.74, 0);
  group.add(pelvisRoot);

  // --- Sculpted Muscular Torso ---
  const torsoMesh = new THREE.Mesh(assets.geos.torso, assets.bodyMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  pelvisRoot.add(torsoMesh);
  parts.body = torsoMesh;

  // --- Thick Muscular Sumatran Neck + Throat Ruff ---
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0.51, 0.08, 0);
  pelvisRoot.add(neckGroup);

  const neckMesh = new THREE.Mesh(assets.geos.neck, assets.bodyMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckGroup.add(neckMesh);

  const throatRuff = new THREE.Mesh(assets.geos.throatRuff, assets.ruffMat);
  throatRuff.castShadow = true;
  throatRuff.receiveShadow = true;
  neckGroup.add(throatRuff);

  // --- Anatomical Sculpted Sumatran Tiger Head ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0.28, 0.095, 0);
  neckGroup.add(headGroup);
  parts.head = headGroup;

  const cranium = new THREE.Mesh(assets.geos.cranium, assets.headMat);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headGroup.add(cranium);

  // Broad feline whisker-pad cushions (left & right upper muzzle)
  const padL = new THREE.Mesh(assets.geos.whiskerPad, assets.ruffMat);
  padL.position.set(0.198, -0.044, -0.046);
  padL.rotation.y = 0.22;
  padL.castShadow = true;
  headGroup.add(padL);

  const padR = new THREE.Mesh(assets.geos.whiskerPad, assets.ruffMat);
  padR.position.set(0.198, -0.044, 0.046);
  padR.rotation.y = -0.22;
  padR.castShadow = true;
  headGroup.add(padR);

  // Hinged Lower Jaw + Creamy Chin + Subtle Dark Lip Line
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0.03, -0.075, 0);
  headGroup.add(jawGroup);

  const jawMesh = new THREE.Mesh(assets.geos.jaw, assets.ruffMat);
  jawMesh.castShadow = true;
  jawMesh.receiveShadow = true;
  jawGroup.add(jawMesh);

  // Subtle calm dark lip line along muzzle seam
  const lipBar = new THREE.Mesh(assets.geos.nostril, assets.lipMat);
  lipBar.scale.set(4.2, 0.65, 5.2);
  lipBar.position.set(0.155, -0.068, 0);
  headGroup.add(lipBar);

  // Textured Dark Pinkish-Plum Nose (Rhinarium) + Recessed Nostrils
  const nose = new THREE.Mesh(assets.geos.nose, assets.noseMat);
  nose.position.set(0.246, -0.028, 0);
  nose.castShadow = true;
  headGroup.add(nose);

  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(assets.geos.nostril, assets.lipMat);
    nostril.position.set(0.264, -0.031, side * 0.018);
    nostril.rotation.y = side * -0.35;
    headGroup.add(nostril);
  }

  // Signature Sumatran Cheek Ruff Plumes (fuller layered cheek fur sweeping back below ears)
  for (const side of [-1, 1]) {
    const ruffUpper = new THREE.Mesh(assets.geos.cheekRuff, assets.ruffMat);
    ruffUpper.position.set(-0.02, -0.036, side * 0.136);
    ruffUpper.rotation.set(side * 0.18, side * -0.34, -0.24);
    ruffUpper.castShadow = true;
    headGroup.add(ruffUpper);

    const ruffLower = new THREE.Mesh(assets.geos.cheekRuff, assets.ruffMat);
    ruffLower.scale.set(0.84, 0.78, 0.85);
    ruffLower.position.set(-0.065, -0.068, side * 0.124);
    ruffLower.rotation.set(side * 0.28, side * -0.22, -0.38);
    ruffLower.castShadow = true;
    headGroup.add(ruffLower);
  }

  // Symmetrical Forward-Facing Golden-Amber Predator Eyes + Eyelid Rim
  // Three.js SphereGeometry places UV center (u=0.5, v=0.5) cleanly along +X (forward!)
  for (const side of [-1, 1]) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(0.126, 0.032, side * 0.072);
    // Angle predator gaze forward with subtle natural binocular spread (~14°)
    eyeSocket.rotation.y = -side * 0.24;
    eyeSocket.rotation.z = -0.04;

    const eyeball = new THREE.Mesh(assets.geos.eye, assets.eyeMat);
    eyeSocket.add(eyeball);

    const eyelid = new THREE.Mesh(assets.geos.eyelid, assets.lipMat);
    eyelid.rotation.y = Math.PI * 0.5;
    eyelid.position.x = 0.004;
    eyelid.rotation.x = 0.08;
    eyeSocket.add(eyelid);

    headGroup.add(eyeSocket);
  }

  // Fine Individual Curved White Whiskers (6 per cheek = 12 delicate filaments)
  const whiskerRows: Array<[number, number, number, number]> = [
    [0.214, -0.034, 0.058, 0.14],
    [0.206, -0.040, 0.062, 0.06],
    [0.196, -0.044, 0.064, -0.04],
    [0.210, -0.050, 0.058, -0.10],
    [0.198, -0.054, 0.060, -0.18],
    [0.186, -0.050, 0.062, -0.26],
  ];
  for (const side of [-1, 1]) {
    for (let i = 0; i < whiskerRows.length; i++) {
      const [wx, wy, wz, pitch] = whiskerRows[i];
      const whisker = new THREE.Mesh(assets.geos.whisker, assets.whiskerMat);
      whisker.position.set(wx, wy, side * wz);
      whisker.scale.set(0.88 + (i % 3) * 0.1, 1, side * (0.85 + (i % 2) * 0.18));
      whisker.rotation.set(pitch * 0.45, side * (-0.12 - i * 0.04), pitch * 0.25);
      headGroup.add(whisker);
    }
  }

  // Articulated Rounded Tiger Ears (dark back + iconic white ocellus + pale furred inner ear)
  const buildEar = (side: number): THREE.Group => {
    const earPivot = new THREE.Group();
    earPivot.position.set(-0.052, 0.118, side * 0.102);
    earPivot.rotation.set(side * 0.24, side * -0.34, -0.14);

    // Outer dark ear shell facing backward (-X)
    const outer = new THREE.Mesh(assets.geos.earOuter, assets.earBackMat);
    outer.rotation.z = Math.PI * 0.5;
    outer.position.set(0, 0.025, 0);
    outer.castShadow = true;
    earPivot.add(outer);

    // Crisp iconic Sumatran white rear ear spot (ocellus) centered cleanly on dark ear back
    const ocellus = new THREE.Mesh(assets.geos.earSpot, assets.ruffMat);
    ocellus.position.set(-0.025, 0.028, 0);
    earPivot.add(ocellus);

    // Inner pale furred ear cup facing forward (+X)
    const inner = new THREE.Mesh(assets.geos.earInner, assets.earInnerMat);
    inner.rotation.z = -Math.PI * 0.5;
    inner.position.set(0.012, 0.025, 0);
    earPivot.add(inner);

    headGroup.add(earPivot);
    return earPivot;
  };
  const leftEar = buildEar(-1);
  const rightEar = buildEar(1);

  // --- Articulated 3-Joint Forelimbs (Shoulder -> Elbow -> Paw at y = 0.0) ---
  const buildForelimb = (side: number): ForelimbRig => {
    const isLeft = side < 0;
    const shoulder = new THREE.Group();
    shoulder.position.set(0.39, 0.037, side * 0.176);
    pelvisRoot.add(shoulder);

    const upperMesh = new THREE.Mesh(isLeft ? assets.geos.upperArmL : assets.geos.upperArmR, assets.limbMat);
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    shoulder.add(upperMesh);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.33, 0);
    shoulder.add(elbow);

    const forearmMesh = new THREE.Mesh(isLeft ? assets.geos.forearmL : assets.geos.forearmR, assets.limbMat);
    forearmMesh.castShadow = true;
    forearmMesh.receiveShadow = true;
    elbow.add(forearmMesh);

    const paw = new THREE.Group();
    paw.position.set(0, -0.36, 0);
    elbow.add(paw);

    paw.add(buildPawMesh(assets, -0.095, true));
    return { shoulder, elbow, paw };
  };
  const fl = buildForelimb(-1);
  const fr = buildForelimb(1);

  // --- Articulated 4-Joint Angulated Hindlimbs (Hip -> Knee -> Hock -> Paw at y = 0.0) ---
  const buildHindlimb = (side: number): HindlimbRig => {
    const isLeft = side < 0;
    const hip = new THREE.Group();
    hip.position.set(-0.44, 0.038, side * 0.168);
    pelvisRoot.add(hip);

    const thighMesh = new THREE.Mesh(isLeft ? assets.geos.thighL : assets.geos.thighR, assets.limbMat);
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    hip.add(thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);
    hip.add(knee);

    const lowerMesh = new THREE.Mesh(isLeft ? assets.geos.lowerLegL : assets.geos.lowerLegR, assets.limbMat);
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    knee.add(lowerMesh);

    const hock = new THREE.Group();
    hock.position.set(0, -0.31, 0);
    knee.add(hock);

    const hockMesh = new THREE.Mesh(isLeft ? assets.geos.hockL : assets.geos.hockR, assets.limbMat);
    hockMesh.castShadow = true;
    hockMesh.receiveShadow = true;
    hock.add(hockMesh);

    const paw = new THREE.Group();
    paw.position.set(0, -0.11, 0);
    hock.add(paw);

    paw.add(buildPawMesh(assets, -0.062, false));
    return { hip, knee, hock, paw };
  };
  const bl = buildHindlimb(-1);
  const br = buildHindlimb(1);

  // --- Flexible 5-Segment Banded Articulated Tail ---
  const tailSegs: THREE.Group[] = [];
  let tailParent: THREE.Object3D = pelvisRoot;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    if (i === 0) {
      seg.position.set(-0.64, 0.085, 0);
    } else {
      seg.position.set(-0.185, 0, 0);
    }
    const segMesh = new THREE.Mesh(assets.geos[`tail_${i}`], assets.tailMat);
    segMesh.castShadow = true;
    segMesh.receiveShadow = true;
    seg.add(segMesh);
    tailParent.add(seg);
    tailParent = seg;
    tailSegs.push(seg);
  }
  parts.tail = tailSegs[0];
  parts.legs = [fl.shoulder, fr.shoulder, bl.hip, br.hip];

  const rig: SumatranTigerRig = {
    pelvisRoot,
    torsoMesh,
    neckGroup,
    headGroup,
    jawGroup,
    leftEar,
    rightEar,
    fl,
    fr,
    bl,
    br,
    tailSegs,
    phaseOffset: Math.random() * Math.PI * 2,
  };
  parts.tigerRig = rig;

  // Apply initial grounded neutral pose immediately so frame 0 is anatomically perfect
  animateSumatranTigerRig(rig, 0, 1, { idleWeight: 1, walkWeight: 0, runWeight: 0, stalkWeight: 0, restWeight: 0 });
}

// Neutral limb geometry lengths (must match buildForelimb & buildHindlimb)
const UPPER_ARM_LEN = 0.33;
const FOREARM_LEN = 0.36;
const FORE_PAW_H = 0.095;
const SHOULDER_LOCAL_Y = 0.037;

const THIGH_LEN = 0.34;
const LOWER_LEG_LEN = 0.31;
const HOCK_LEN = 0.11;
const HIND_PAW_H = 0.062;
const HIP_LOCAL_Y = 0.038;

/**
 * Zero-GC procedural feline rig animator supporting:
 * - Calm 4-beat predatory walk with natural paw lift & shoulder/hip roll
 * - Low crouched predatory stalk with subtle sniffing & focused head
 * - Athletic bounding gallop with flexible spine pitch & counterbalance tail
 * - Grounded idle observation with gentle breathing, scanning gaze, and ear twitches
 * - Anatomically grounded sphinx-like resting pose (belly & tucked limbs flush at y = 0)
 */
export function animateSumatranTigerRig(
  rig: SumatranTigerRig,
  t: number,
  speedMult = 1,
  poseHint?: WildlifePoseHint,
): void {
  // When called without poseHint (e.g. trophic pyramid), perform a calm graceful walk
  const walkW = poseHint ? (poseHint.walkWeight ?? 0) : 1.0;
  const runW = poseHint ? (poseHint.runWeight ?? 0) : 0.0;
  const stalkW = poseHint ? (poseHint.stalkWeight ?? 0) : 0.0;
  const restW = poseHint ? (poseHint.restWeight ?? 0) : 0.0;
  const idleW = poseHint
    ? (poseHint.idleWeight ?? Math.max(0, 1 - walkW - runW - stalkW - restW))
    : 0.0;

  const locoW = Math.min(1, walkW + stalkW + runW);
  const phase = poseHint?.gaitPhase !== undefined ? poseHint.gaitPhase : t * 4.2 * speedMult;
  const tt = t + rig.phaseOffset;

  // --- 1. Breathing & Living Torso Micro-Motion ---
  const breathRate = restW > 0.4 ? 1.45 : runW > 0.4 ? 4.8 : 2.1;
  const breathAmp = restW > 0.4 ? 0.024 : 0.016;
  const breath = Math.sin(tt * breathRate) * breathAmp;
  rig.torsoMesh.scale.set(1.0, 1.0 + breath, 1.0 + breath * 1.15);

  // --- 2. Compute Articulated 4-Limb Angles (Walk / Stalk / Gallop / Idle / Sphinx Rest) ---
  // 4-beat feline lateral walk sequence: FL(0) -> BR(0.5π) -> FR(π) -> BL(1.5π)
  // Bounding rotary gallop shifts front pair together and hind pair together
  const gallopMix = smoothstep(0.25, 0.72, runW);
  const phFL = phase;
  const phFR = phase + THREE.MathUtils.lerp(Math.PI, 0.48, gallopMix);
  const phBL = phase + THREE.MathUtils.lerp(Math.PI * 1.5, Math.PI, gallopMix);
  const phBR = phase + THREE.MathUtils.lerp(Math.PI * 0.5, Math.PI + 0.48, gallopMix);

  const swingAmpF = walkW * 0.34 + stalkW * 0.26 + runW * 0.64;
  const swingAmpH = walkW * 0.32 + stalkW * 0.25 + runW * 0.66;

  // Crouch flexion during stalking & smooth sphinx tuck during resting
  const stalkFlex = stalkW * 0.30;

  // Forelimb helper: returns lowest vertical drop below shoulder pivot so paws stay grounded
  const poseForelimb = (limb: ForelimbRig, ph: number, isLeft: boolean): number => {
    const swing = Math.sin(ph);
    const lift = Math.max(0, Math.cos(ph)); // peaks mid-swing while paw moves forward

    // Standing neutral: shoulder -0.22 (angles humerus slightly back), elbow +0.26 (vertical forearm)
    const standShoulder = -0.22 - stalkFlex * 0.95;
    const standElbow = 0.26 + stalkFlex * 1.75;

    // Sphinx resting pose: upper arm angles forward (+0.92), forearm lies flat forward along ground (+0.65)
    const restShoulder = 0.92 + (isLeft ? 0.04 : -0.04);
    const restElbow = 0.65 + (isLeft ? -0.04 : 0.04);

    const locoShoulder = swing * swingAmpF - lift * (walkW * 0.08 + runW * 0.16);
    const locoElbow = lift * (walkW * 0.38 + stalkW * 0.32 + runW * 0.62) - Math.max(0, -swing) * (runW * 0.22);

    const shAng = THREE.MathUtils.lerp(standShoulder + locoShoulder, restShoulder, restW);
    const elAng = THREE.MathUtils.lerp(standElbow + locoElbow, restElbow, restW);
    const worldFore = shAng + elAng;
    // Keep paw sole flat on ground during stance & rest, gently flexed during mid-air swing
    const pawTarget = -worldFore - lift * locoW * 0.28 * (1 - restW);

    limb.shoulder.rotation.z = shAng;
    limb.elbow.rotation.z = elAng;
    limb.paw.rotation.z = pawTarget;
    // Slight natural outward elbow flare when resting in sphinx posture
    limb.shoulder.rotation.x = restW * (isLeft ? -0.14 : 0.14);

    // Compute exact vertical reach below shoulder pivot
    return UPPER_ARM_LEN * Math.cos(shAng) + FOREARM_LEN * Math.cos(worldFore) + FORE_PAW_H;
  };

  const reachFL = poseForelimb(rig.fl, phFL, true);
  const reachFR = poseForelimb(rig.fr, phFR, false);

  // Hindlimb helper: authentic Z-angulated feline hip -> knee -> hock -> paw
  const poseHindlimb = (limb: HindlimbRig, ph: number, isLeft: boolean): number => {
    const swing = Math.sin(ph);
    const lift = Math.max(0, Math.cos(ph));

    // Standing neutral: hip +0.36 (knee forward), knee -0.74 (shin back), hock +0.46 (metatarsal vertical)
    const standHip = 0.36 + stalkFlex * 0.85;
    const standKnee = -0.74 - stalkFlex * 1.45;
    const standHock = 0.46 + stalkFlex * 0.75;

    // Sphinx resting pose: thigh tucks forward along flank (+1.38), shin folds back (-2.55), hock tucks forward (+2.35)
    const restHip = 1.38;
    const restKnee = -2.55;
    const restHock = 2.35;

    const locoHip = swing * swingAmpH + lift * (walkW * 0.12 + runW * 0.18);
    const locoKnee = -lift * (walkW * 0.36 + stalkW * 0.28 + runW * 0.56) + Math.max(0, -swing) * (runW * 0.26);
    const locoHock = lift * (walkW * 0.22 + runW * 0.34);

    const hipAng = THREE.MathUtils.lerp(standHip + locoHip, restHip, restW);
    const kneeAng = THREE.MathUtils.lerp(standKnee + locoKnee, restKnee, restW);
    const hockAng = THREE.MathUtils.lerp(standHock + locoHock, restHock, restW);

    const worldShin = hipAng + kneeAng;
    const worldHock = worldShin + hockAng;
    const pawTarget = -worldHock - lift * locoW * 0.22 * (1 - restW);

    limb.hip.rotation.z = hipAng;
    limb.knee.rotation.z = kneeAng;
    limb.hock.rotation.z = hockAng;
    limb.paw.rotation.z = pawTarget;
    // Slight natural outward haunch splay when lying down so hind legs fold cleanly beside torso
    limb.hip.rotation.x = restW * (isLeft ? -0.34 : 0.34);

    return (
      THIGH_LEN * Math.cos(hipAng) +
      LOWER_LEG_LEN * Math.cos(worldShin) +
      HOCK_LEN * Math.cos(worldHock) +
      HIND_PAW_H
    );
  };

  const reachBL = poseHindlimb(rig.bl, phBL, true);
  const reachBR = poseHindlimb(rig.br, phBR, false);

  // --- 3. Ground-Locked Pelvis Height, Stride Pitch & Shoulder Roll ---
  // Guarantee standing/walking/stalking stance paws stay strictly flush at y = 0.0 (zero floating/sinking!)
  const maxFrontReach = Math.max(reachFL, reachFR);
  const maxHindReach = Math.max(reachBL, reachBR);
  const groundedStandY = Math.max(maxFrontReach - SHOULDER_LOCAL_Y, maxHindReach - HIP_LOCAL_Y);
  const runSuspension = runW * Math.max(0, Math.sin(phase - 0.5)) * 0.095;
  const sphinxRestY = 0.268; // chest & tucked paws rest cleanly flush at y ≈ 0.01..0.04 on forest moss!

  rig.pelvisRoot.position.y = THREE.MathUtils.lerp(groundedStandY + runSuspension, sphinxRestY, restW);

  // Subtle feline stride pitch (gallop spine arching + stalk forward drop) & lateral shoulder/hip sway
  const gallopPitch = runW * Math.cos(phase) * 0.095;
  const walkPitch = walkW * Math.sin(phase * 2) * 0.018;
  const stalkPitch = -stalkW * 0.045;
  rig.pelvisRoot.rotation.z = (gallopPitch + walkPitch + stalkPitch) * (1 - restW) + restW * 0.03;

  const walkRoll = (walkW * 0.032 + stalkW * 0.022) * Math.sin(phase);
  rig.pelvisRoot.rotation.x = walkRoll * (1 - restW);
  rig.pelvisRoot.rotation.y = (walkW * 0.035 + stalkW * 0.028) * Math.cos(phase) * (1 - restW);

  // --- 4. Neck, Head Gaze, Sniffing & Calm Observation ---
  // Natural feline head scanning when idle, resting, or patrolling; locked steady forward when running/stalking
  const autoScanYaw =
    Math.sin(tt * 0.52) * 0.26 +
    Math.sin(tt * 1.18 + 1.4) * 0.10;
  const desiredHeadYaw =
    poseHint?.headYaw !== undefined
      ? THREE.MathUtils.clamp(poseHint.headYaw, -0.72, 0.72)
      : autoScanYaw;
  const headMobility = idleW * 1.0 + restW * 0.72 + walkW * 0.45 + stalkW * 0.22 + runW * 0.10;
  const activeYaw = desiredHeadYaw * headMobility;

  // Occasional subtle sniffing dip during slow stalking or patrolling
  const sniffWave = Math.max(0, Math.sin(tt * 0.65) - 0.58) / 0.42;
  const sniffPitch = sniffWave * (stalkW * 0.22 + walkW * 0.14) * (1 - runW - restW);

  // Neck carries ~42% of yaw, Head carries ~58% for organic cervical spine motion
  const neckBasePitch =
    idleW * 0.06 +
    walkW * -0.02 +
    stalkW * -0.24 + // low horizontal stalking silhouette
    runW * -0.14 +
    restW * 0.14;    // alert raised sphinx head
  const neckBob = -Math.sin(phase * 2) * (walkW * 0.025 + runW * 0.055);
  rig.neckGroup.rotation.z = neckBasePitch + neckBob - sniffPitch * 0.75;
  rig.neckGroup.rotation.y = activeYaw * 0.42;

  // Head counter-pitches to keep predator eyes level on the horizon!
  const headLevelCompensation = -neckBasePitch * 0.78 - rig.pelvisRoot.rotation.z * 0.65;
  const lookUpDown = Math.sin(tt * 0.37 + 0.8) * 0.06 * (idleW + restW * 0.8);
  rig.headGroup.rotation.z = headLevelCompensation + lookUpDown - sniffPitch * 0.35;
  rig.headGroup.rotation.y = activeYaw * 0.58;
  rig.headGroup.rotation.x = activeYaw * -0.08 + Math.sin(tt * 0.41) * 0.03 * (idleW + restW);

  // Subtle calm breathing jaw micro-motion (closed calm predator expression, never cartoon roaring)
  rig.jawGroup.rotation.z = -0.015 - Math.max(0, breath) * (runW > 0.35 ? 1.8 : 0.45);

  // --- 5. Independent Expressive Feline Ear Motion ---
  // Ears swivel forward when stalking/alert, flick independently while listening in the jungle
  const earTwitchL = Math.pow(Math.max(0, Math.sin(tt * 1.9 + 0.5)), 16) * 0.28;
  const earTwitchR = Math.pow(Math.max(0, Math.sin(tt * 1.47 + 2.7)), 16) * 0.28;
  const alertForward = stalkW * 0.16 + runW * -0.18; // slightly flattened back at high gallop

  rig.leftEar.rotation.y = 0.34 + alertForward - earTwitchL;
  rig.leftEar.rotation.z = -0.14 - earTwitchL * 0.45 - runW * 0.18;
  rig.rightEar.rotation.y = -0.34 - alertForward + earTwitchR;
  rig.rightEar.rotation.z = -0.14 - earTwitchR * 0.45 - runW * 0.18;

  // --- 6. Flexible 5-Segment Wave-Propagating Tail ---
  const tailFreq = runW > 0.35 ? 5.2 : stalkW > 0.35 ? 3.2 : 1.75;
  const tailYawAmp = runW * 0.16 + walkW * 0.12 + stalkW * 0.08 + idleW * 0.11 + restW * 0.07;

  // Base tail posture: graceful sweeping S-curve in walk/idle, low stealthy horizontal in stalk, curled to side when resting
  const basePitchProfile = [
    THREE.MathUtils.lerp(0.32, 0.52, restW) - stalkW * 0.16 - runW * 0.24,
    THREE.MathUtils.lerp(0.18, 0.24, restW) - stalkW * 0.12 - runW * 0.16,
    THREE.MathUtils.lerp(-0.14, -0.22, restW) + stalkW * 0.04,
    THREE.MathUtils.lerp(-0.24, -0.18, restW),
    THREE.MathUtils.lerp(-0.18, -0.06, restW),
  ];

  for (let i = 0; i < rig.tailSegs.length; i++) {
    const seg = rig.tailSegs[i];
    const lag = i * 0.68;
    const tipBoost = 1.0 + i * 0.28;
    const stalkTipTwitch = i >= 3 ? stalkW * Math.sin(tt * 5.8 - lag) * 0.22 : 0;
    const restCurl = restW * (0.28 + i * 0.10); // gentle curl along the ground while resting

    seg.rotation.y = Math.sin(tt * tailFreq - lag) * tailYawAmp * tipBoost + stalkTipTwitch + restCurl;
    seg.rotation.z = basePitchProfile[i] + Math.sin(tt * (tailFreq * 0.6) - lag) * 0.045 * tipBoost;
  }
}
