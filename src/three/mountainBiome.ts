import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DisturbanceMode, SelectedEntity, TimeOfDay } from '../types/ecosystem';
import {
  groundHeightAt,
  mountainRiverCenterX,
  mountainRiverHalfWidth,
  mountainRiverSurfaceY,
} from './terrain';

export interface MountainObstacleRef {
  x: number;
  z: number;
  radius: number;
}

export interface MountainSkyUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uZenithColor: { value: THREE.Color };
  uMidSkyColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  uCloudCoverage: { value: number };
}

export interface MountainRiverUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSkyColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uTurbidity: { value: number };
}

export interface MountainWindUniforms {
  uWindTime: { value: number };
  uWindStrength: { value: number };
}

export interface MountainBiomeRig {
  group: THREE.Group;
  riverWaterMesh: THREE.Mesh;
  riverUniforms: MountainRiverUniforms;
  skyUniforms: MountainSkyUniforms;
  windUniforms: MountainWindUniforms;
  valleyMistGroup: THREE.Group;
  airMotes: THREE.Points;
  moteBasePos: Float32Array;
  moteSeeds: Float32Array;
  fernMesh: THREE.InstancedMesh;
  understoryMesh: THREE.InstancedMesh;
}

function makeRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Fast deterministic 2D value noise & ridged FBM for geological mountain & boulder sculpting
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function ridgedFbm2D(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1.0;
  let weight = 1.0;
  for (let i = 0; i < octaves; i++) {
    const n = noise2D(x * freq, z * freq);
    let ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    ridge = ridge * ridge * weight;
    weight = THREE.MathUtils.clamp(ridge * 1.8, 0.15, 1.0);
    sum += ridge * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

// Shared cached procedural PBR textures (kept warm in VRAM across biome switches)
let cachedMtnRockMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedMtnBarkMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedMtnCliffMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedMtnMistTex: THREE.CanvasTexture | null = null;

function getMountainRockTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (cachedMtnRockMaps) return cachedMtnRockMaps;
  if (typeof document === 'undefined') return null;

  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');
  if (!ctx || !bCtx) return null;

  const rand = makeRand(42917);
  ctx.fillStyle = '#6f7370';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Layered granite / slate mineral mottling (grey, warm ochre-brown, dark basalt, soft lichen)
  const rockTones = ['#7c807c', '#5b5e5c', '#857d71', '#4c504f', '#6e6c63', '#566151', '#8b8e89'];
  for (let i = 0; i < 85; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 58;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, rockTones[i % rockTones.length]);
    grad.addColorStop(1, 'rgba(110, 114, 110, 0)');
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bGrad = bCtx.createRadialGradient(x, y, 2, x, y, r);
    bGrad.addColorStop(0, i % 2 === 0 ? '#b6b6b6' : '#4a4a4a');
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.globalAlpha = 0.45;
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Rock fractures, mineral cracks, & geological striations
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  for (let c = 0; c < 44; c++) {
    let x = rand() * size;
    let y = rand() * size;
    let ang = (rand() - 0.5) * 1.1;
    const segs = 4 + Math.floor(rand() * 5);
    ctx.strokeStyle = c % 3 === 0 ? 'rgba(38, 40, 38, 0.42)' : 'rgba(56, 54, 48, 0.32)';
    ctx.lineWidth = 1.0 + rand() * 2.0;
    bCtx.strokeStyle = 'rgba(26, 26, 26, 0.65)';
    bCtx.lineWidth = 1.5 + rand() * 2.2;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let s = 0; s < segs; s++) {
      const len = 14 + rand() * 26;
      ang += (rand() - 0.5) * 0.75;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Subtle clinging velvety alpine moss patches
  const mossTones = ['#42632e', '#517636', '#365226', '#5e8140'];
  for (let i = 0; i < 36; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 10 + rand() * 28;
    const ry = 7 + rand() * 22;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = mossTones[i % mossTones.length];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine granular mineral grit
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(210, 212, 204, 0.2)' : 'rgba(36, 38, 36, 0.24)';
    ctx.fillRect(x, y, 1.5, 1.5);
    bCtx.fillStyle = bright ? 'rgba(218,218,218,0.34)' : 'rgba(38,38,38,0.34)';
    bCtx.fillRect(x, y, 1.5, 1.5);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.userData.shared = true;

  cachedMtnRockMaps = { map, bumpMap };
  return cachedMtnRockMaps;
}

function getMountainBarkTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (cachedMtnBarkMaps) return cachedMtnBarkMaps;
  if (typeof document === 'undefined') return null;

  const w = 256;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const ctx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext('2d');
  if (!ctx || !bCtx) return null;

  const rand = makeRand(19477);
  ctx.fillStyle = '#4e3e30';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, w, h);

  // Vertical rough conifer / montane oak bark plates & deep fissures
  for (let i = 0; i < 68; i++) {
    const x = (i / 68) * w + (rand() - 0.5) * 4;
    const isFissure = i % 3 === 0;
    ctx.strokeStyle = isFissure
      ? 'rgba(32, 24, 18, 0.72)'
      : i % 2 === 0
        ? 'rgba(98, 82, 65, 0.48)'
        : 'rgba(72, 58, 45, 0.5)';
    ctx.lineWidth = isFissure ? 2.2 + rand() * 2.4 : 3.5 + rand() * 4.5;
    bCtx.strokeStyle = isFissure ? 'rgba(26, 26, 26, 0.85)' : 'rgba(205, 205, 205, 0.58)';
    bCtx.lineWidth = ctx.lineWidth;

    ctx.beginPath();
    bCtx.beginPath();
    let cx = x;
    ctx.moveTo(cx, 0);
    bCtx.moveTo(cx, 0);
    for (let y = 24; y <= h; y += 24) {
      cx += (rand() - 0.5) * 4.5;
      ctx.lineTo(cx, y);
      bCtx.lineTo(cx, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Natural mossy & pale lichen flecks clinging to humid mountain bark
  for (let i = 0; i < 42; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(66, 98, 46, 0.34)' : 'rgba(130, 142, 118, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rand() * 10, 7 + rand() * 18, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.5, 2.5);
  map.anisotropy = maxAnisotropy;
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.5, 2.5);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.userData.shared = true;

  cachedMtnBarkMaps = { map, bumpMap };
  return cachedMtnBarkMaps;
}

function getMountainCliffTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (cachedMtnCliffMaps) return cachedMtnCliffMaps;
  if (typeof document === 'undefined') return null;

  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');
  if (!ctx || !bCtx) return null;

  const rand = makeRand(88211);
  ctx.fillStyle = '#757a7d';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Diagonal geological rock strata & alpine cliff bedding planes
  const strataColors = ['#63686c', '#828687', '#787166', '#54595e', '#8c8980', '#5e6b58'];
  for (let i = 0; i < 60; i++) {
    const yBase = (i / 60) * size;
    ctx.strokeStyle = strataColors[i % strataColors.length];
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 6 + rand() * 14;
    bCtx.strokeStyle = i % 2 === 0 ? '#b2b2b2' : '#4a4a4a';
    bCtx.globalAlpha = 0.4;
    bCtx.lineWidth = 5 + rand() * 11;
    ctx.beginPath();
    bCtx.beginPath();
    for (let x = 0; x <= size; x += 32) {
      const dy = Math.sin((x / size) * Math.PI * 2 + i * 0.6) * 14 + (x / size) * 28;
      if (x === 0) {
        ctx.moveTo(x, (yBase + dy) % size);
        bCtx.moveTo(x, (yBase + dy) % size);
      } else {
        ctx.lineTo(x, yBase + dy);
        bCtx.lineTo(x, yBase + dy);
      }
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Vertical water-erosion chutes & dark cliff cracks
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  for (let i = 0; i < 42; i++) {
    let x = rand() * size;
    ctx.strokeStyle = 'rgba(38, 42, 46, 0.38)';
    ctx.lineWidth = 1.5 + rand() * 3.0;
    bCtx.strokeStyle = 'rgba(28, 28, 28, 0.62)';
    bCtx.lineWidth = 2.0 + rand() * 3.0;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, 0);
    bCtx.moveTo(x, 0);
    for (let y = 32; y <= size; y += 32) {
      x += (rand() - 0.5) * 12;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Fine alpine rock texture grain
  for (let i = 0; i < 5000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const light = rand() > 0.48;
    ctx.fillStyle = light ? 'rgba(218, 222, 224, 0.16)' : 'rgba(34, 38, 42, 0.2)';
    ctx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = light ? 'rgba(210,210,210,0.28)' : 'rgba(42,42,42,0.28)';
    bCtx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 2);
  map.anisotropy = maxAnisotropy;
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 2);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.userData.shared = true;

  cachedMtnCliffMaps = { map, bumpMap };
  return cachedMtnCliffMaps;
}

function getMistSheetTexture(): THREE.CanvasTexture | null {
  if (cachedMtnMistTex) return cachedMtnMistTex;
  if (typeof document === 'undefined') return null;

  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  const rand = makeRand(55109);
  for (let i = 0; i < 16; i++) {
    const cx = w * (0.18 + rand() * 0.64);
    const cy = h * (0.32 + rand() * 0.36);
    const rx = w * (0.18 + rand() * 0.22);
    const ry = h * (0.18 + rand() * 0.24);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    grad.addColorStop(0, 'rgba(232, 243, 252, 0.28)');
    grad.addColorStop(0.55, 'rgba(218, 234, 248, 0.14)');
    grad.addColorStop(1, 'rgba(218, 234, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedMtnMistTex = tex;
  return tex;
}

/**
 * Generates an organic angular boulder BufferGeometry with mineral & velvety moss vertex coloring
 * and darkened wet mineral base for waterside boulders (never smooth spheres!).
 */
function createIrregularMossRockGeometry(
  seed: number,
  detail: number,
  mossBias = 0.62,
  wetBase = true,
): THREE.BufferGeometry {
  const rand = makeRand(seed);
  const baseGeo = new THREE.IcosahedronGeometry(1, detail);
  const pos = baseGeo.attributes.position as THREE.BufferAttribute;

  // Create 5 random angular fracture planes to carve realistic chiseled alpine granite facets
  const planes: Array<{ nx: number; ny: number; nz: number; cut: number }> = [];
  for (let p = 0; p < 5; p++) {
    const v = new THREE.Vector3(rand() - 0.5, (rand() - 0.35) * 0.9, rand() - 0.5).normalize();
    planes.push({ nx: v.x, ny: v.y, nz: v.z, cut: 0.68 + rand() * 0.28 });
  }

  const sx = 0.85 + rand() * 0.45;
  const sy = 0.62 + rand() * 0.34;
  const sz = 0.85 + rand() * 0.45;
  const ox = rand() * 19.0;
  const oz = rand() * 19.0;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Multi-frequency geological crag deformation
    const n1 = ridgedFbm2D(x * 1.45 + ox, z * 1.45 + y * 1.2 + oz, 3);
    const n2 = Math.sin(x * 3.8 + y * 2.9 + seed) * Math.cos(z * 3.4 - y * 2.1);
    const disp = 0.78 + n1 * 0.34 + n2 * 0.075;
    x *= disp * sx;
    y *= disp * sy;
    z *= disp * sz;

    // Apply fracture flattening for sharp natural rock ledges
    for (let p = 0; p < planes.length; p++) {
      const pl = planes[p];
      const d = x * pl.nx + y * pl.ny + z * pl.nz;
      if (d > pl.cut) {
        const push = (d - pl.cut) * 0.58;
        x -= pl.nx * push;
        y -= pl.ny * push;
        z -= pl.nz * push;
      }
    }

    // Slightly flatten bottom so boulders nest naturally into soil & riverbeds
    if (y < -0.35) {
      y = -0.35 + (y + 0.35) * 0.38;
    }

    pos.setXYZ(i, x, y, z);
  }

  baseGeo.computeVertexNormals();
  const norm = baseGeo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm.getY(i);

    const grain = noise2D(x * 2.8 + ox, z * 2.8 + oz);
    // Natural granite / slate-grey with warm brownish mineral tints
    let r = THREE.MathUtils.lerp(0.68, 0.94, grain);
    let g = THREE.MathUtils.lerp(0.69, 0.92, grain);
    let b = THREE.MathUtils.lerp(0.66, 0.87, grain);

    // Velvety emerald/olive moss cap clinging organically to upward & humid rock facets
    const mossNoise = noise2D(x * 2.2 - oz, z * 2.2 + ox);
    const mossStrength = THREE.MathUtils.clamp(
      (ny - (0.58 - mossBias * 0.42)) * 2.4 * (0.45 + mossNoise * 0.85),
      0,
      1,
    );
    if (mossStrength > 0.02) {
      const mossR = THREE.MathUtils.lerp(0.32, 0.48, mossNoise);
      const mossG = THREE.MathUtils.lerp(0.56, 0.78, mossNoise);
      const mossB = THREE.MathUtils.lerp(0.24, 0.36, mossNoise);
      r = THREE.MathUtils.lerp(r, mossR, mossStrength * 0.85);
      g = THREE.MathUtils.lerp(g, mossG, mossStrength * 0.85);
      b = THREE.MathUtils.lerp(b, mossB, mossStrength * 0.85);
    }

    // Darken wet mineral base near waterline & crevice undersides
    const baseDark = wetBase ? THREE.MathUtils.clamp(1 - (y + 0.35) / 0.55, 0, 1) * 0.46 : 0;
    const underAO = THREE.MathUtils.clamp((-ny) * 0.32, 0, 0.28);
    const mult = 1 - Math.max(baseDark, underAO);

    col.setRGB(
      THREE.MathUtils.clamp(r * mult, 0.16, 1.05),
      THREE.MathUtils.clamp(g * mult, 0.2, 1.05),
      THREE.MathUtils.clamp(b * mult, 0.16, 1.0),
    );
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  baseGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return baseGeo;
}

/**
 * Builds a genuine botanical 3D fern rosette BufferGeometry with gracefully arching central rachis
 * stems and pairs of tapered, angled pinnae (leaflets) arranged along each frond!
 * Vertex colors store organic base-to-tip shading; anchor is y = 0 for clean wind sway.
 */
function createRealisticFernRosetteGeometry(lowPower: boolean): THREE.BufferGeometry {
  const frondCount = lowPower ? 8 : 11;
  const pinnaPairs = lowPower ? 8 : 11;

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    ca: [number, number, number],
    cb: [number, number, number],
    cc: [number, number, number],
  ) => {
    const baseIdx = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    colors.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
  };

  const rand = makeRand(31129);
  for (let f = 0; f < frondCount; f++) {
    const az = (f / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.34;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    // Perpendicular right vector in XZ plane
    const rx = -sinA;
    const rz = cosA;

    // Inner younger upright fronds + outer longer arching mature fronds
    const isInner = f % 3 === 0;
    const frondLen = isInner ? 0.56 + rand() * 0.24 : 0.78 + rand() * 0.42;
    const archHeight = isInner ? 0.46 + rand() * 0.16 : 0.32 + rand() * 0.2;
    const tipDroop = isInner ? 0.08 : 0.18 + rand() * 0.12;
    const maxPinnaSpan = (0.14 + rand() * 0.07) * (frondLen / 0.9);
    const frondTwist = (rand() - 0.5) * 0.25;

    const sampleRachis = (t: number): [number, number, number] => {
      const dist = t * frondLen;
      const y = Math.sin(t * Math.PI * 0.78) * archHeight - t * t * tipDroop + 0.03;
      const sideSway = Math.sin(t * Math.PI) * frondTwist * 0.12;
      return [cosA * dist + rx * sideSway, Math.max(0.015, y), sinA * dist + rz * sideSway];
    };

    // Build slender visible central rachis ribbon along the frond spine
    const rachisSteps = pinnaPairs;
    for (let s = 0; s < rachisSteps; s++) {
      const t0 = s / rachisSteps;
      const t1 = (s + 1) / rachisSteps;
      const p0 = sampleRachis(t0);
      const p1 = sampleRachis(t1);
      const w0 = 0.012 * (1 - t0 * 0.72);
      const w1 = 0.012 * (1 - t1 * 0.72);
      const c0: [number, number, number] = [0.22 + t0 * 0.14, 0.42 + t0 * 0.22, 0.15 + t0 * 0.06];
      const c1: [number, number, number] = [0.22 + t1 * 0.14, 0.42 + t1 * 0.22, 0.15 + t1 * 0.06];
      pushTri(
        p0[0] - rx * w0, p0[1], p0[2] - rz * w0,
        p0[0] + rx * w0, p0[1], p0[2] + rz * w0,
        p1[0] + rx * w1, p1[1], p1[2] + rz * w1,
        c0, c0, c1,
      );
      pushTri(
        p0[0] - rx * w0, p0[1], p0[2] - rz * w0,
        p1[0] + rx * w1, p1[1], p1[2] + rz * w1,
        p1[0] - rx * w1, p1[1], p1[2] - rz * w1,
        c0, c1, c1,
      );
    }

    // Opposite pairs of tapered pinnae (leaflets) arranged naturally along the rachis
    for (let p = 1; p <= pinnaPairs; p++) {
      const t = 0.12 + (p / (pinnaPairs + 0.5)) * 0.84;
      const tFwd = Math.min(1, t + 0.055);
      const base = sampleRachis(t);
      const baseFwd = sampleRachis(tFwd);

      // Classic botanical fern envelope: widest near lower-middle (t ~ 0.32), tapering cleanly to tip
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const pinnaLen = maxPinnaSpan * (0.26 + env * 0.92);
      const pinnaHalfW = 0.022 + env * 0.024;
      const midDrop = -0.012 - t * 0.025;
      const cupLift = 0.016 + (1 - t) * 0.02;

      const baseCol: [number, number, number] = [
        0.25 + t * 0.12,
        0.48 + t * 0.22,
        0.16 + t * 0.07,
      ];
      const tipCol: [number, number, number] = [
        0.38 + t * 0.18,
        0.68 + t * 0.24,
        0.22 + t * 0.08,
      ];

      for (const side of [-1, 1]) {
        // Angle pinnae slightly forward along the frond & slightly cupped upward
        const fwdShift = pinnaLen * 0.32;
        const midX = base[0] + rx * side * (pinnaLen * 0.52) + cosA * (fwdShift * 0.45);
        const midY = base[1] + cupLift;
        const midZ = base[2] + rz * side * (pinnaLen * 0.52) + sinA * (fwdShift * 0.45);

        const tipX = base[0] + rx * side * pinnaLen + cosA * fwdShift;
        const tipY = base[1] + midDrop;
        const tipZ = base[2] + rz * side * pinnaLen + sinA * fwdShift;

        // Diamond-tapered 2-triangle leaflet (gives realistic serrated fern silhouette!)
        const bx0 = base[0] - cosA * (pinnaHalfW * 0.35);
        const bz0 = base[2] - sinA * (pinnaHalfW * 0.35);
        const bx1 = baseFwd[0] + cosA * (pinnaHalfW * 0.25);
        const bz1 = baseFwd[2] + sinA * (pinnaHalfW * 0.25);

        pushTri(
          bx0, base[1], bz0,
          midX + cosA * pinnaHalfW * 0.5, midY, midZ + sinA * pinnaHalfW * 0.5,
          tipX, tipY, tipZ,
          baseCol, baseCol, tipCol,
        );
        pushTri(
          bx0, base[1], bz0,
          tipX, tipY, tipZ,
          bx1, baseFwd[1], bz1,
          baseCol, tipCol, baseCol,
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds an organic irregular foliage cluster mesh (deformed icosahedron with natural shaded underside
 * & sunlit crown vertex colors — never smooth plastic spheres or toy cones).
 */
function createOrganicFoliageClusterGeo(
  seed: number,
  radiusX: number,
  radiusY: number,
  radiusZ: number,
  detail: number,
  darkHex: number,
  brightHex: number,
): THREE.BufferGeometry {
  const rand = makeRand(seed);
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const darkCol = new THREE.Color(darkHex);
  const brightCol = new THREE.Color(brightHex);
  const tmpCol = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);

  const ph1 = rand() * 12;
  const ph2 = rand() * 12;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const lobe =
      0.82 +
      0.24 * Math.sin(vx * 3.1 + ph1) * Math.cos(vz * 2.9 + ph2) +
      0.14 * Math.cos(vy * 3.6 - vx * 2.4);
    const droop = vy < 0 ? 0.85 : 1.0;
    pos.setXYZ(i, vx * radiusX * lobe, vy * radiusY * lobe * droop, vz * radiusZ * lobe);

    const sunT = THREE.MathUtils.clamp((vy + 0.85) * 0.55 + (lobe - 0.85) * 0.45, 0, 1);
    tmpCol.copy(darkCol).lerp(brightCol, sunT);
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exported hero mountain forest tree builder (used by EcosystemEngine for clickable Pegunungan producers).
 * Generates 3 diverse, organic archetypes with curved rough-bark trunks, root flares, visible woody branches,
 * and layered asymmetrical alpine conifer or gnarled montane hardwood crowns — never toy cones or clones!
 */
export function createMountainHeroTree(
  variantIndex: number,
  maxAnisotropy: number,
  lowPower = false,
): THREE.Group {
  const group = new THREE.Group();
  const rand = makeRand(7100 + variantIndex * 313);
  const barkMaps = getMountainBarkTextures(maxAnisotropy);
  const archetype = variantIndex % 3; // 0: Tall Alpine Pine/Spruce, 1: Gnarled Montane Hardwood, 2: Mid-age Mountain Conifer

  const barkTint = archetype === 1 ? 0x8f877b : archetype === 0 ? 0x857566 : 0x918171;
  const barkMat = new THREE.MeshStandardMaterial({
    color: barkTint,
    map: barkMaps?.map ?? null,
    bumpMap: lowPower ? null : barkMaps?.bumpMap ?? null,
    bumpScale: 0.24,
    roughness: 0.92,
    metalness: 0.02,
  });

  const height =
    archetype === 0
      ? 6.4 + rand() * 2.4
      : archetype === 1
        ? 5.2 + rand() * 1.8
        : 4.3 + rand() * 1.5;
  const baseRadius = archetype === 0 ? 0.26 + rand() * 0.07 : archetype === 1 ? 0.3 + rand() * 0.08 : 0.19 + rand() * 0.05;

  // Gently crooked organic curved trunk using CatmullRomCurve3 + variable-radius extrusion via TubeGeometry
  const leanX = (rand() - 0.5) * (archetype === 1 ? 0.95 : 0.55);
  const leanZ = (rand() - 0.5) * (archetype === 1 ? 0.95 : 0.55);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.25, 0),
    new THREE.Vector3(leanX * 0.32, height * 0.26, leanZ * 0.28),
    new THREE.Vector3(leanX * 0.72 + (rand() - 0.5) * 0.25, height * 0.58, leanZ * 0.65 + (rand() - 0.5) * 0.25),
    new THREE.Vector3(leanX, height * (archetype === 1 ? 0.74 : 0.96), leanZ),
  ]);

  const segs = lowPower ? 8 : 12;
  const radSegs = lowPower ? 6 : 8;
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, segs, baseRadius, radSegs, false);
  const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const pt = new THREE.Vector3();
  for (let i = 0; i < tPos.count; i++) {
    const ringIdx = Math.floor(i / (radSegs + 1));
    const t = THREE.MathUtils.clamp(ringIdx / segs, 0, 1);
    trunkCurve.getPointAt(t, center);
    pt.fromBufferAttribute(tPos, i).sub(center);
    // Root flare at bottom + natural taper toward crown tip
    const flare = t < 0.16 ? 1.0 + Math.pow((0.16 - t) / 0.16, 1.8) * 0.62 : 1.0;
    const taper = THREE.MathUtils.lerp(1.0, archetype === 1 ? 0.36 : 0.12, t) * flare;
    pt.multiplyScalar(taper).add(center);
    tPos.setXYZ(i, pt.x, pt.y, pt.z);
  }
  trunkGeo.computeVertexNormals();
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = !lowPower;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // Exposed gnarled surface root buttresses gripping the damp mountain soil
  const rootCount = lowPower ? 3 : 4;
  for (let r = 0; r < rootCount; r++) {
    const ra = (r / rootCount) * Math.PI * 2 + rand() * 0.55;
    const rLen = 0.65 + rand() * 0.55;
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ra) * baseRadius * 0.5, 0.32 + rand() * 0.18, Math.sin(ra) * baseRadius * 0.5),
      new THREE.Vector3(Math.cos(ra) * (rLen * 0.52), 0.08, Math.sin(ra) * (rLen * 0.52)),
      new THREE.Vector3(Math.cos(ra) * rLen, -0.22, Math.sin(ra) * rLen),
    ]);
    const rootGeo = new THREE.TubeGeometry(rCurve, 5, baseRadius * 0.32, 5, false);
    const rootMesh = new THREE.Mesh(rootGeo, barkMat);
    rootMesh.receiveShadow = true;
    group.add(rootMesh);
  }

  const foliageDetail = lowPower ? 1 : 2;
  const foliageGeos: THREE.BufferGeometry[] = [];

  if (archetype === 0 || archetype === 2) {
    // Tall Alpine Pine / Mountain Spruce: irregular tiered feathered boughs & visible woody limbs
    const darkNeedle = archetype === 0 ? 0x1e3824 : 0x24422a;
    const brightNeedle = archetype === 0 ? 0x3b6338 : 0x4b7840;
    const tiers = archetype === 0 ? (lowPower ? 5 : 7) : lowPower ? 4 : 5;

    for (let tier = 0; tier < tiers; tier++) {
      const f = tier / Math.max(1, tiers - 1);
      const tSpine = THREE.MathUtils.lerp(0.32, 0.96, f);
      const spinePos = trunkCurve.getPointAt(tSpine);
      const tierRadius = THREE.MathUtils.lerp(archetype === 0 ? 1.85 : 1.35, 0.38, Math.pow(f, 0.85)) * (0.88 + rand() * 0.24);
      const boughCount = tier === tiers - 1 ? 1 : lowPower ? 3 : 4 + (tier % 2);

      for (let b = 0; b < boughCount; b++) {
        const ba = (b / boughCount) * Math.PI * 2 + tier * 1.17 + (rand() - 0.5) * 0.5;
        const reach = tier === tiers - 1 ? 0.05 : tierRadius * (0.58 + rand() * 0.36);
        const bx = spinePos.x + Math.cos(ba) * reach;
        const by = spinePos.y - (tier === tiers - 1 ? -0.18 : 0.14 + rand() * 0.18);
        const bz = spinePos.z + Math.sin(ba) * reach;

        // Visible woody conifer limb on lower tiers
        if (tier < 3 && b % 2 === 0) {
          const limbCurve = new THREE.CatmullRomCurve3([
            spinePos.clone(),
            new THREE.Vector3(spinePos.x + Math.cos(ba) * reach * 0.55, spinePos.y - 0.05, spinePos.z + Math.sin(ba) * reach * 0.55),
            new THREE.Vector3(bx, by - 0.04, bz),
          ]);
          const limbMesh = new THREE.Mesh(new THREE.TubeGeometry(limbCurve, 4, baseRadius * 0.22 * (1 - f * 0.5), 4, false), barkMat);
          group.add(limbMesh);
        }

        const rx = (tier === tiers - 1 ? 0.52 : 0.68 + (1 - f) * 0.62) * (0.85 + rand() * 0.3);
        const ry = (tier === tiers - 1 ? 0.68 : 0.32 + (1 - f) * 0.22) * (0.85 + rand() * 0.3);
        const rz = rx * (0.78 + rand() * 0.35);

        const cluster = createOrganicFoliageClusterGeo(
          variantIndex * 97 + tier * 17 + b * 7,
          rx,
          ry,
          rz,
          foliageDetail,
          darkNeedle,
          brightNeedle,
        );
        cluster.rotateY(ba);
        cluster.rotateZ((rand() - 0.5) * 0.22);
        cluster.translate(bx, by, bz);
        foliageGeos.push(cluster);
      }
    }
  } else {
    // Gnarled Montane Hardwood: branching crooked limbs + organic spreading multi-tone mossy canopy
    const darkLeaf = 0x264427;
    const brightLeaf = 0x52803e;
    const crownBase = trunkCurve.getPointAt(0.64);
    const branchCount = lowPower ? 3 : 4;

    for (let b = 0; b < branchCount; b++) {
      const ba = (b / branchCount) * Math.PI * 2 + rand() * 0.55;
      const spread = 1.35 + rand() * 0.75;
      const bTopY = crownBase.y + 1.25 + rand() * 1.1;
      const bEnd = new THREE.Vector3(
        crownBase.x + Math.cos(ba) * spread,
        bTopY,
        crownBase.z + Math.sin(ba) * spread,
      );
      const bMid = new THREE.Vector3(
        crownBase.x + Math.cos(ba) * spread * 0.52,
        crownBase.y + 0.68 + rand() * 0.35,
        crownBase.z + Math.sin(ba) * spread * 0.52,
      );
      const bCurve = new THREE.CatmullRomCurve3([crownBase.clone(), bMid, bEnd]);
      const branchMesh = new THREE.Mesh(
        new THREE.TubeGeometry(bCurve, 6, baseRadius * 0.34, 5, false),
        barkMat,
      );
      branchMesh.castShadow = !lowPower;
      group.add(branchMesh);

      // 2-3 layered leafy canopy billows per primary limb
      const subCount = lowPower ? 2 : 3;
      for (let s = 0; s < subCount; s++) {
        const sx = bEnd.x + (rand() - 0.5) * 1.05;
        const sy = bEnd.y + (rand() - 0.25) * 0.65;
        const sz = bEnd.z + (rand() - 0.5) * 1.05;
        const rad = 0.85 + rand() * 0.58;
        const cluster = createOrganicFoliageClusterGeo(
          variantIndex * 131 + b * 29 + s * 11,
          rad * 1.12,
          rad * 0.68,
          rad * (0.9 + rand() * 0.25),
          foliageDetail,
          darkLeaf,
          brightLeaf,
        );
        cluster.translate(sx, sy, sz);
        foliageGeos.push(cluster);
      }
    }

    // Upper central crown volume
    const topPos = trunkCurve.getPointAt(0.95);
    const crownCap = createOrganicFoliageClusterGeo(
      variantIndex * 193 + 5,
      1.35,
      0.86,
      1.22,
      foliageDetail,
      darkLeaf,
      brightLeaf,
    );
    crownCap.translate(topPos.x, topPos.y + 0.85, topPos.z);
    foliageGeos.push(crownCap);
  }

  const mergedFoliage = mergeGeometries(foliageGeos, false);
  foliageGeos.forEach((g) => g.dispose());
  if (mergedFoliage) {
    const foliageMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.01,
      envMapIntensity: 0.52,
    });
    const foliageMesh = new THREE.Mesh(mergedFoliage, foliageMat);
    foliageMesh.castShadow = !lowPower;
    foliageMesh.receiveShadow = true;
    group.add(foliageMesh);
  }

  return group;
}

/**
 * Builds a realistic layered alpine mountain massif arc using ridged geological FBM,
 * asymmetric craggy crests, steep rock chutes, cliff crevices, and slope-driven rock/moss/alpine coloring.
 */
function buildAlpineMountainRangeLayer(params: {
  radius: number;
  radialDepth: number;
  arcStart: number;
  arcEnd: number;
  peakHeightMin: number;
  peakHeightMax: number;
  seed: number;
  segsU: number;
  segsV: number;
  atmosphericTint: THREE.Color;
  atmosphericMix: number;
  cliffMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null;
  lowPower: boolean;
  vegetationWeight: number;
}): THREE.Mesh {
  const {
    radius,
    radialDepth,
    arcStart,
    arcEnd,
    peakHeightMin,
    peakHeightMax,
    seed,
    segsU,
    segsV,
    atmosphericTint,
    atmosphericMix,
    cliffMaps,
    lowPower,
    vegetationWeight,
  } = params;

  const cols = segsU + 1;
  const rows = segsV + 1;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const rand = makeRand(seed);
  // Pre-generate 6-8 asymmetric geological peaks along the arc (varied heights, widths, sharpness)
  const peakCount = 7;
  const peaks: Array<{ u: number; w: number; h: number; skew: number }> = [];
  for (let p = 0; p < peakCount; p++) {
    const uCenter = (p + 0.3 + rand() * 0.45) / peakCount;
    peaks.push({
      u: uCenter,
      w: 0.075 + rand() * 0.095,
      h: THREE.MathUtils.lerp(peakHeightMin, peakHeightMax, Math.pow(rand(), 0.72)),
      skew: 0.65 + rand() * 0.8,
    });
  }

  // First pass: sculpt positions
  for (let r = 0; r < rows; r++) {
    const v = r / segsV; // 0 = inner foot, 0.52 = main ridge crest, 1.0 = outer back skirt
    const ridgeProfile =
      v < 0.54
        ? Math.pow(Math.sin((v / 0.54) * (Math.PI * 0.5)), 1.32)
        : Math.pow(Math.cos(((v - 0.54) / 0.46) * (Math.PI * 0.5)), 1.25);

    for (let c = 0; c < cols; c++) {
      const u = c / segsU;
      const angle = THREE.MathUtils.lerp(arcStart, arcEnd, u);
      const edgeFade = Math.sin(THREE.MathUtils.clamp(u, 0, 1) * Math.PI);
      const endTaper = Math.pow(THREE.MathUtils.clamp(edgeFade * 2.4, 0, 1), 0.75);

      // Compute asymmetric multi-peak geological ridge silhouette
      let ridgeH = 0;
      for (let p = 0; p < peaks.length; p++) {
        const pk = peaks[p];
        const du = u - pk.u;
        const effW = du < 0 ? pk.w : pk.w * pk.skew;
        const d = Math.abs(du) / effW;
        if (d < 1.8) {
          const shape = Math.exp(-d * d * 1.45) * (1 - 0.22 * Math.min(1, d));
          ridgeH = Math.max(ridgeH, pk.h * shape);
        }
      }

      // Add craggy geological FBM ridges, steep gullies, & irregular rock faces
      const wx = Math.cos(angle) * (radius + v * radialDepth);
      const wz = Math.sin(angle) * (radius + v * radialDepth);
      const crag = ridgedFbm2D(wx * 0.042 + seed * 0.13, wz * 0.042 - seed * 0.09, 4);
      const detailCrag = ridgedFbm2D(wx * 0.12 - seed * 0.07, wz * 0.12 + seed * 0.11, 3);
      const gully = Math.abs(Math.sin(u * 29.0 + crag * 3.8 + seed)) * 0.22;

      const crestWarp = (crag - 0.35) * 10.5;
      const radActual = radius + v * radialDepth + crestWarp * Math.sin(v * Math.PI);
      const x = Math.cos(angle) * radActual;
      const z = Math.sin(angle) * radActual;

      const y =
        -2.2 +
        (ridgeH * (0.72 + crag * 0.44 - gully) + detailCrag * 3.6) *
          ridgeProfile *
          endTaper;

      const idx = r * cols + c;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u * 8.0;
      uvs[idx * 2 + 1] = v * 2.5;
    }
  }

  for (let r = 0; r < segsV; r++) {
    for (let c = 0; c < segsU; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Second pass: geological vertex coloring (slate rock, ochre strata, crevices, clinging slope moss/forest, atmospheric perspective)
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const col = new THREE.Color();
  const rockSlate = new THREE.Color(0x6e767d);
  const rockWarm = new THREE.Color(0x7c7265);
  const rockDark = new THREE.Color(0x464d52);
  const slopeForest = new THREE.Color(0x3a5838);
  const slopeMoss = new THREE.Color(0x4e6c42);

  for (let i = 0; i < vertCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ny = norm.getY(i);

    const nStrata = noise2D(x * 0.055 + y * 0.14, z * 0.055 - seed);
    const nPatch = noise2D(x * 0.085 - seed, z * 0.085 + y * 0.04);

    // Base granite & brownish-grey strata rock
    col.copy(rockSlate).lerp(rockWarm, nStrata * 0.58);
    // Darken steep fractured overhangs & deep rock gullies
    const steepness = 1 - THREE.MathUtils.clamp(ny, 0, 1);
    col.lerp(rockDark, THREE.MathUtils.clamp(steepness * 0.65, 0, 0.55));

    // Clinging alpine forest & moss on gentler lower & mid mountain slopes
    const elevFactor = THREE.MathUtils.clamp(1 - (y - 4.0) / (peakHeightMax * 0.72), 0, 1);
    const vegMask =
      THREE.MathUtils.clamp((ny - 0.36) * 2.2, 0, 1) *
      elevFactor *
      vegetationWeight *
      (0.45 + nPatch * 0.75);
    if (vegMask > 0.02) {
      const vCol = nPatch > 0.52 ? slopeMoss : slopeForest;
      col.lerp(vCol, THREE.MathUtils.clamp(vegMask, 0, 0.82));
    }

    // Cool pale weathered high granite crests on uppermost ridges
    const highRock = THREE.MathUtils.clamp((y - peakHeightMax * 0.65) / (peakHeightMax * 0.38), 0, 0.42);
    col.lerp(new THREE.Color(0x9aa4ac), highRock);

    // Subtle atmospheric haze tint for distant layers
    if (atmosphericMix > 0) {
      col.lerp(atmosphericTint, atmosphericMix);
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: atmosphericMix < 0.45 ? cliffMaps?.map ?? null : null,
    bumpMap: !lowPower && atmosphericMix < 0.45 ? cliffMaps?.bumpMap ?? null : null,
    bumpScale: 0.42,
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = atmosphericMix < 0.25;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Builds the meandering translucent mountain river ribbon geometry with baked depth, rapids speed,
 * and boulder wake foam attributes so water visibly accelerates & foams around every river rock!
 */
function createMountainRiverGeometry(
  riverBoulders: Array<{ x: number; z: number; r: number }>,
  lowPower: boolean,
): THREE.BufferGeometry {
  const zMin = -48;
  const zMax = 44;
  const lenSegs = lowPower ? 88 : 140;
  const widthSegs = lowPower ? 14 : 20;

  const cols = widthSegs + 1;
  const rows = lenSegs + 1;
  const count = cols * rows;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  // aRiverData: x = depth01 (0 bank .. 1 mid-channel), y = boulderFoam01, z = rapidsFactor01
  const riverData = new Float32Array(count * 3);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const vNorm = r / lenSegs;
    const z = THREE.MathUtils.lerp(zMin, zMax, vNorm);
    const cx = mountainRiverCenterX(z);
    const hw = mountainRiverHalfWidth(z);
    const surfY = mountainRiverSurfaceY(z);
    const widthExtend = hw + 0.55; // tucked slightly into mossy banks so zero gap ever appears

    // Faster rapids in narrower channel sections
    const narrowBoost = THREE.MathUtils.clamp((2.8 - hw) / 1.0, 0, 1);

    for (let c = 0; c < cols; c++) {
      const u = c / widthSegs; // 0 = west bank, 1 = east bank
      const localX = (u * 2 - 1) * widthExtend;
      const wx = cx + localX;

      const absFrac = Math.abs(localX) / Math.max(0.5, hw);
      const depth01 = THREE.MathUtils.clamp(1 - absFrac * absFrac * 0.92, 0, 1);

      // Compute proximity & downstream frothy wake trail behind every mid-stream & shoreline boulder
      let foam = 0;
      let rapids = narrowBoost * 0.65;
      for (let b = 0; b < riverBoulders.length; b++) {
        const rb = riverBoulders[b];
        const dx = wx - rb.x;
        const dz = z - rb.z; // positive dz = downstream (+z flows from -48 toward +44!)
        const dist = Math.hypot(dx, dz);
        const collar = THREE.MathUtils.clamp(1 - (dist - rb.r * 0.55) / (rb.r * 0.95 + 0.72), 0, 1);
        foam = Math.max(foam, collar);

        // Elongated V-shaped whitewater wake trailing downstream (+z) from the boulder
        if (dz > -rb.r * 0.35 && dz < rb.r * 3.6 + 2.4) {
          const downT = THREE.MathUtils.clamp((dz + rb.r * 0.35) / (rb.r * 3.6 + 2.4), 0, 1);
          const wakeSpread = rb.r * (0.9 + downT * 0.95) + 0.35;
          const lat = Math.abs(dx) / wakeSpread;
          if (lat < 1.0) {
            const wakeStrength = (1 - downT) * (1 - lat * lat) * 0.92;
            foam = Math.max(foam, wakeStrength);
            rapids = Math.max(rapids, wakeStrength * 0.95);
          }
        }
      }

      const idx = r * cols + c;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = surfY;
      positions[idx * 3 + 2] = z;

      normals[idx * 3] = 0;
      normals[idx * 3 + 1] = 1;
      normals[idx * 3 + 2] = 0;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = z;

      riverData[idx * 3] = depth01;
      riverData[idx * 3 + 1] = THREE.MathUtils.clamp(foam, 0, 1);
      riverData[idx * 3 + 2] = THREE.MathUtils.clamp(rapids, 0, 1);
    }
  }

  for (let r = 0; r < lenSegs; r++) {
    for (let c = 0; c < widthSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aRiverData', new THREE.BufferAttribute(riverData, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds the complete Photorealistic Mountain Forest & River environment rig for `pegunungan`.
 */
export function buildMountainBiomeLayer(options: {
  maxAnisotropy: number;
  lowPower: boolean;
  staticObstacles: MountainObstacleRef[];
  rockEntity?: SelectedEntity;
  tagClickable?: (obj: THREE.Object3D, entity: SelectedEntity) => void;
}): MountainBiomeRig {
  const { maxAnisotropy, lowPower, staticObstacles, rockEntity, tagClickable } = options;
  const group = new THREE.Group();
  group.name = 'mountain_biome_layer';

  const rand = makeRand(202607);
  const rockMaps = getMountainRockTextures(maxAnisotropy);
  const cliffMaps = getMountainCliffTextures(maxAnisotropy);
  const barkMaps = getMountainBarkTextures(maxAnisotropy);
  const mistTex = getMistSheetTexture();

  // =========================================================================
  // 1. NATURAL ALPINE MORNING/DAY SKY DOME WITH SOFT DRIFTING CLOUDS
  // =========================================================================
  const skyUniforms: MountainSkyUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.52).normalize() },
    uZenithColor: { value: new THREE.Color(0x2c6ca6) },
    uMidSkyColor: { value: new THREE.Color(0x6eaee0) },
    uHorizonColor: { value: new THREE.Color(0xcce4f4) },
    uSunColor: { value: new THREE.Color(0xfff7e2) },
    uCloudCoverage: { value: 0.44 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uCloudCoverage;
      varying vec3 vWorldDir;

      float h21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
          mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float cloudFbm(vec2 p) {
        float sum = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          sum += vNoise(p) * amp;
          p = rot * p * 2.07 + vec2(13.1, 7.7);
          amp *= 0.48;
        }
        return sum;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);

        // Crisp photographic alpine sky gradient
        vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.34, elev));
        sky = mix(sky, uZenithColor, smoothstep(0.26, 0.88, elev));

        // Subtle solar glow & warm horizon scattering
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunColor * pow(sunDot, 10.0) * 0.22;
        sky += uSunColor * pow(sunDot, 140.0) * 0.55;

        // Soft wispy layered alpine clouds drifting slowly overhead
        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.24) * 1.15;
          vec2 driftA = vec2(uTime * 0.0085, uTime * 0.0032);
          vec2 driftB = vec2(-uTime * 0.0045, uTime * 0.0052);
          float cBase = cloudFbm(cloudUv + driftA);
          float cDetail = cloudFbm(cloudUv * 2.3 + driftB);
          float cDensity = smoothstep(0.58 - uCloudCoverage * 0.32, 0.86, cBase * 0.72 + cDetail * 0.32);
          // Fade softly near horizon so clouds blend cleanly behind distant mountain peaks
          float horizFade = smoothstep(0.04, 0.26, dir.y);
          float cloudAlpha = cDensity * horizFade * 0.78;
          vec3 cloudLit = mix(vec3(0.86, 0.91, 0.96), vec3(1.0, 0.99, 0.97), 0.55 + 0.45 * pow(sunDot, 2.0));
          vec3 cloudShade = mix(uMidSkyColor * 0.86, uHorizonColor * 0.92, 0.5);
          vec3 cloudCol = mix(cloudShade, cloudLit, smoothstep(0.32, 0.78, cBase));
          sky = mix(sky, cloudCol, cloudAlpha);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(176, 28, 18), skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  group.add(skyDome);

  // =========================================================================
  // 2. MULTI-LAYERED REALISTIC BACKGROUND MOUNTAINS & THIN VALLEY MIST
  // =========================================================================
  const mountainGroup = new THREE.Group();
  mountainGroup.name = 'alpine_mountain_layers';

  // Layer 1A: Near craggy foothill massif on West-Northwest flank
  mountainGroup.add(
    buildAlpineMountainRangeLayer({
      radius: 44,
      radialDepth: 24,
      arcStart: Math.PI * 0.72,
      arcEnd: Math.PI * 1.42,
      peakHeightMin: 14,
      peakHeightMax: 25,
      seed: 1011,
      segsU: lowPower ? 38 : 64,
      segsV: lowPower ? 10 : 16,
      atmosphericTint: new THREE.Color(0x9ab8cf),
      atmosphericMix: 0.08,
      cliffMaps,
      lowPower,
      vegetationWeight: 0.92,
    }),
  );

  // Layer 1B: Near craggy foothill massif on Northeast-East flank (leaving scenic river gorge pass at ~ -PI/2!)
  mountainGroup.add(
    buildAlpineMountainRangeLayer({
      radius: 45,
      radialDepth: 24,
      arcStart: -Math.PI * 0.42,
      arcEnd: Math.PI * 0.28,
      peakHeightMin: 13,
      peakHeightMax: 24,
      seed: 2047,
      segsU: lowPower ? 38 : 64,
      segsV: lowPower ? 10 : 16,
      atmosphericTint: new THREE.Color(0x9ab8cf),
      atmosphericMix: 0.08,
      cliffMaps,
      lowPower,
      vegetationWeight: 0.92,
    }),
  );

  // Layer 2: Dramatic Towering Midground Mountain Peaks directly behind the northern gorge & sweeping around
  mountainGroup.add(
    buildAlpineMountainRangeLayer({
      radius: 74,
      radialDepth: 34,
      arcStart: -Math.PI * 1.15,
      arcEnd: Math.PI * 0.18,
      peakHeightMin: 24,
      peakHeightMax: 44,
      seed: 3199,
      segsU: lowPower ? 48 : 84,
      segsV: lowPower ? 11 : 18,
      atmosphericTint: new THREE.Color(0x98b9d4),
      atmosphericMix: 0.28,
      cliffMaps,
      lowPower,
      vegetationWeight: 0.56,
    }),
  );

  // Layer 3: High Distant Alpine Horizon Range (soft blue-grey atmospheric perspective)
  mountainGroup.add(
    buildAlpineMountainRangeLayer({
      radius: 112,
      radialDepth: 42,
      arcStart: -Math.PI * 1.35,
      arcEnd: Math.PI * 0.35,
      peakHeightMin: 34,
      peakHeightMax: 58,
      seed: 4871,
      segsU: lowPower ? 44 : 72,
      segsV: lowPower ? 9 : 14,
      atmosphericTint: new THREE.Color(0xb2cee4),
      atmosphericMix: 0.56,
      cliffMaps: null,
      lowPower,
      vegetationWeight: 0.22,
    }),
  );

  // Subtle southern distant wooded foothills so rotating 360° stays enclosed in nature
  mountainGroup.add(
    buildAlpineMountainRangeLayer({
      radius: 82,
      radialDepth: 30,
      arcStart: Math.PI * 0.18,
      arcEnd: Math.PI * 0.84,
      peakHeightMin: 16,
      peakHeightMax: 29,
      seed: 6103,
      segsU: lowPower ? 28 : 48,
      segsV: lowPower ? 8 : 12,
      atmosphericTint: new THREE.Color(0xa6c4db),
      atmosphericMix: 0.36,
      cliffMaps,
      lowPower,
      vegetationWeight: 0.78,
    }),
  );
  group.add(mountainGroup);

  // Thin translucent valley mist ribbons nestled between mountain layers (never obscuring foreground!)
  const valleyMistGroup = new THREE.Group();
  valleyMistGroup.name = 'mountain_valley_mist';
  if (mistTex) {
    const mistSpecs = [
      { x: -16, y: 8.5, z: -54, w: 66, h: 17, rotY: 0.22, op: 0.26 },
      { x: 18, y: 10.5, z: -60, w: 72, h: 19, rotY: -0.25, op: 0.24 },
      { x: -2, y: 13.5, z: -86, w: 98, h: 24, rotY: 0.04, op: 0.28 },
      { x: -48, y: 11.0, z: -32, w: 64, h: 18, rotY: 0.85, op: 0.22 },
      { x: 50, y: 11.5, z: -30, w: 64, h: 18, rotY: -0.82, op: 0.22 },
      { x: -34, y: 16.5, z: -96, w: 94, h: 25, rotY: 0.36, op: 0.25 },
      { x: 36, y: 17.5, z: -94, w: 94, h: 25, rotY: -0.34, op: 0.25 },
    ];
    mistSpecs.forEach((ms, idx) => {
      const mMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: 0xd9ebf8,
        transparent: true,
        opacity: ms.op,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mPlane = new THREE.Mesh(new THREE.PlaneGeometry(ms.w, ms.h), mMat);
      mPlane.position.set(ms.x, ms.y, ms.z);
      mPlane.rotation.y = ms.rotY;
      mPlane.userData.baseX = ms.x;
      mPlane.userData.baseOp = ms.op;
      mPlane.userData.phase = idx * 1.15;
      valleyMistGroup.add(mPlane);
    });
  }
  group.add(valleyMistGroup);

  // =========================================================================
  // 3. HIGH-DETAIL MOSSY NATURAL ROCKS, BOULDERS & RIVERBED COBBLES
  // =========================================================================
  const rockMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: rockMaps?.map ?? null,
    bumpMap: lowPower ? null : rockMaps?.bumpMap ?? null,
    bumpScale: 0.28,
    roughness: 0.86,
    metalness: 0.03,
    envMapIntensity: 0.62,
  });

  const wetRockMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: rockMaps?.map ?? null,
    bumpMap: lowPower ? null : rockMaps?.bumpMap ?? null,
    bumpScale: 0.26,
    roughness: 0.42, // damp river-splashed stone sheen
    metalness: 0.04,
    envMapIntensity: 0.92,
  });

  // Pre-build 5 unique deformed irregular mossy boulder geometries for rich geological variety
  const rockDetail = lowPower ? 2 : 3;
  const rockGeos = [
    createIrregularMossRockGeometry(511, rockDetail, 0.78, true),
    createIrregularMossRockGeometry(927, rockDetail, 0.65, true),
    createIrregularMossRockGeometry(1433, rockDetail, 0.85, true),
    createIrregularMossRockGeometry(2119, rockDetail, 0.55, false),
    createIrregularMossRockGeometry(3041, rockDetail, 0.72, false),
  ];

  // Curated hero mid-stream & riverbank boulders (synced 1:1 with river shader whitewater foam!)
  const riverBoulders: Array<{ x: number; z: number; r: number }> = [];
  const riverRockAnchors: Array<{ z: number; bankOffsetFrac: number; scale: number; isHero?: boolean }> = [
    // Foreground left & right mossy hero rocks framing the sparkling river
    { z: 12.2, bankOffsetFrac: -0.92, scale: 1.55, isHero: true },
    { z: 10.6, bankOffsetFrac: 0.88, scale: 1.38, isHero: true },
    { z: 8.4, bankOffsetFrac: -0.24, scale: 0.95, isHero: true }, // mid-stream foam boulder!
    { z: 6.2, bankOffsetFrac: 1.04, scale: 1.65, isHero: true },
    { z: 4.1, bankOffsetFrac: -1.08, scale: 1.48, isHero: true },
    { z: 2.3, bankOffsetFrac: 0.28, scale: 1.08, isHero: true }, // mid-stream rapids rock!
    { z: -0.8, bankOffsetFrac: -0.95, scale: 1.52, isHero: true },
    { z: -2.9, bankOffsetFrac: -0.15, scale: 0.88 },
    { z: -4.4, bankOffsetFrac: 0.96, scale: 1.72, isHero: true },
    { z: -7.1, bankOffsetFrac: -1.02, scale: 1.58, isHero: true },
    { z: -9.4, bankOffsetFrac: 0.24, scale: 1.15, isHero: true }, // mid-stream rapids rock!
    { z: -12.6, bankOffsetFrac: -0.86, scale: 1.44 },
    { z: -15.2, bankOffsetFrac: 0.98, scale: 1.82 },
    { z: -18.5, bankOffsetFrac: -0.32, scale: 1.22 },
    { z: -22.0, bankOffsetFrac: -1.05, scale: 1.9 },
    { z: -25.4, bankOffsetFrac: 0.95, scale: 2.05 },
    { z: -30.0, bankOffsetFrac: 0.18, scale: 1.38 },
    { z: 15.6, bankOffsetFrac: -0.88, scale: 1.35 },
    { z: 16.8, bankOffsetFrac: 0.96, scale: 1.52 },
  ];

  // Store rock positions so ferns can hug mossy boulders organically!
  const fernAnchorSpots: Array<{ x: number; z: number; r: number }> = [];

  riverRockAnchors.forEach((spec, idx) => {
    const cx = mountainRiverCenterX(spec.z);
    const hw = mountainRiverHalfWidth(spec.z);
    const rx = cx + spec.bankOffsetFrac * hw;
    const rz = spec.z;
    const isInStream = Math.abs(spec.bankOffsetFrac) < 0.72;
    const surfY = mountainRiverSurfaceY(rz);
    const gY = groundHeightAt('pegunungan', rx, rz);
    const ry = isInStream ? surfY - 0.16 + spec.scale * 0.14 : gY - 0.08 + spec.scale * 0.12;

    const mesh = new THREE.Mesh(rockGeos[idx % 3], isInStream || Math.abs(spec.bankOffsetFrac) < 1.15 ? wetRockMat : rockMat);
    mesh.position.set(rx, ry, rz);
    mesh.scale.set(
      spec.scale * (0.9 + rand() * 0.26),
      spec.scale * (0.68 + rand() * 0.28),
      spec.scale * (0.88 + rand() * 0.28),
    );
    mesh.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
    mesh.castShadow = !lowPower;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (spec.isHero && rockEntity && tagClickable) {
      tagClickable(mesh, rockEntity);
    }

    riverBoulders.push({ x: rx, z: rz, r: spec.scale * 0.88 });
    if (!isInStream) {
      staticObstacles.push({ x: rx, z: rz, radius: spec.scale * 0.95 });
      fernAnchorSpots.push({ x: rx, z: rz, r: spec.scale * 0.95 });
    }

    // Companion smaller mossy rocks nestled beside hero bank boulders for natural geological clustering
    if (!isInStream && (idx % 2 === 0 || !lowPower)) {
      const ang = rand() * Math.PI * 2;
      const d = spec.scale * (0.85 + rand() * 0.45);
      const cx2 = rx + Math.cos(ang) * d;
      const cz2 = rz + Math.sin(ang) * d;
      const cScale = spec.scale * (0.36 + rand() * 0.25);
      const subMesh = new THREE.Mesh(rockGeos[(idx + 2) % rockGeos.length], wetRockMat);
      subMesh.position.set(cx2, groundHeightAt('pegunungan', cx2, cz2) + cScale * 0.06, cz2);
      subMesh.scale.set(cScale * 1.15, cScale * 0.65, cScale * 0.95);
      subMesh.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
      subMesh.receiveShadow = true;
      group.add(subMesh);
    }
  });

  // Forest-slope mossy boulders & rocky outcrops scattered organically across both valley flanks
  const slopeBoulderCount = lowPower ? 16 : 26;
  for (let i = 0; i < slopeBoulderCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bz = -24 + (i / slopeBoulderCount) * 42 + (rand() - 0.5) * 3.2;
    const rcx = mountainRiverCenterX(bz);
    const rhw = mountainRiverHalfWidth(bz);
    const bx = rcx + side * (rhw + 3.4 + rand() * 14.5);
    const by = groundHeightAt('pegunungan', bx, bz);
    const bScale = 0.75 + rand() * 1.45;
    const mesh = new THREE.Mesh(rockGeos[i % rockGeos.length], rockMat);
    mesh.position.set(bx, by + bScale * 0.06, bz);
    mesh.scale.set(bScale * (0.95 + rand() * 0.35), bScale * (0.6 + rand() * 0.32), bScale * (0.85 + rand() * 0.35));
    mesh.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
    mesh.castShadow = !lowPower;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (i < 6 && rockEntity && tagClickable) {
      tagClickable(mesh, rockEntity);
    }
    staticObstacles.push({ x: bx, z: bz, radius: bScale * 0.92 });
    fernAnchorSpots.push({ x: bx, z: bz, r: bScale * 0.95 });
  }

  // Instanced submerged riverbed cobbles & wet shoreline pebbles (clearly visible through clear water!)
  const cobbleCount = lowPower ? 120 : 240;
  const cobbleGeo = createIrregularMossRockGeometry(7781, 1, 0.22, true);
  const cobbleMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.03,
  });
  const cobbleMesh = new THREE.InstancedMesh(cobbleGeo, cobbleMat, cobbleCount);
  const dummy = new THREE.Object3D();
  const cCol = new THREE.Color();
  for (let i = 0; i < cobbleCount; i++) {
    const cz = -34 + rand() * 58;
    const cxCenter = mountainRiverCenterX(cz);
    const hw = mountainRiverHalfWidth(cz);
    const spread = (rand() * 2 - 1) * (hw + 1.35);
    const cx = cxCenter + spread;
    const cy = groundHeightAt('pegunungan', cx, cz);
    const s = 0.14 + Math.pow(rand(), 1.5) * 0.38;
    dummy.position.set(cx, cy + s * 0.12, cz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(s * (1.0 + rand() * 0.5), s * (0.42 + rand() * 0.28), s * (0.85 + rand() * 0.45));
    dummy.updateMatrix();
    cobbleMesh.setMatrixAt(i, dummy.matrix);

    const tone = 0.65 + rand() * 0.38;
    cCol.setRGB(tone * (0.95 + rand() * 0.12), tone * (0.97 + rand() * 0.08), tone * (0.94 + rand() * 0.08));
    cobbleMesh.setColorAt(i, cCol);
  }
  cobbleMesh.instanceMatrix.needsUpdate = true;
  if (cobbleMesh.instanceColor) cobbleMesh.instanceColor.needsUpdate = true;
  cobbleMesh.receiveShadow = true;
  cobbleMesh.frustumCulled = false;
  group.add(cobbleMesh);

  // =========================================================================
  // 4. MEANDERING TRANSLUCENT MOUNTAIN RIVER WITH ANIMATED RAPIDS & FOAM
  // =========================================================================
  const riverUniforms: MountainRiverUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.52).normalize() },
    uSkyColor: { value: new THREE.Color(0x6eaee0) },
    uHorizonColor: { value: new THREE.Color(0xcce4f4) },
    uSunColor: { value: new THREE.Color(0xfff6df) },
    uFogColor: { value: new THREE.Color(0xc6dfee) },
    uFogDensity: { value: 0.0052 },
    uTurbidity: { value: 0.0 },
  };

  const riverGeo = createMountainRiverGeometry(riverBoulders, lowPower);
  const riverMat = new THREE.ShaderMaterial({
    uniforms: riverUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 aRiverData;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vRiverData;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        vRiverData = aRiverData;
        vec3 pos = position;

        // Subtle physical surface wave heave in rapids & around boulders
        float flowPhase = uv.y * 1.45 - uTime * (2.6 + aRiverData.z * 1.4);
        float heave = sin(flowPhase + uv.x * 8.0) * 0.016 + cos(uv.y * 2.8 - uTime * 3.4 - uv.x * 6.0) * 0.01;
        pos.y += heave * (0.45 + aRiverData.y * 1.15 + aRiverData.z * 0.6);

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uTurbidity;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vRiverData;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float depth01 = vRiverData.x;
        float boulderFoam = vRiverData.y;
        float rapids = vRiverData.z;

        // Downstream flow moves from -z (mountains) toward +z (foreground)
        float flowSpeed = 1.65 + rapids * 0.95;
        vec2 pA = vec2(vWorldPos.x * 1.15, vWorldPos.z * 0.82 - uTime * flowSpeed);
        vec2 pB = vec2(vWorldPos.x * 2.15 + sin(vWorldPos.z * 0.5) * 0.4, vWorldPos.z * 1.55 - uTime * (flowSpeed * 1.38));
        vec2 pEddy = vec2(vWorldPos.x * 3.1 + sin(uTime * 1.2 + vWorldPos.z) * 0.25, vWorldPos.z * 2.6 - uTime * 2.4);

        float nA = wNoise(pA);
        float nB = wNoise(pB);
        float nC = wNoise(pEddy);

        // Compute organic perturbed water surface normal from flowing ripples
        float eps = 0.08;
        float hX = (wNoise(pA + vec2(eps, 0.0)) - nA) * 0.65 + (wNoise(pB + vec2(eps, 0.0)) - nB) * 0.45;
        float hZ = (wNoise(pA + vec2(0.0, eps)) - nA) * 0.65 + (wNoise(pB + vec2(0.0, eps)) - nB) * 0.45;
        float rippleStrength = 1.65 + rapids * 1.2 + boulderFoam * 1.4;
        vec3 N = normalize(vec3(-hX * rippleStrength, 1.0, -hZ * rippleStrength));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // Physically-inspired Fresnel sky + forest canopy reflection
        float NoV = max(dot(N, V), 0.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - NoV, 4.2);

        vec3 R = reflect(-V, N);
        float skyMix = smoothstep(-0.08, 0.58, R.y);
        // Subtle green forest-canopy reflection near riverbanks, crisp blue alpine sky toward center
        vec3 canopyRefl = mix(vec3(0.14, 0.26, 0.17), vec3(0.24, 0.38, 0.26), nA);
        vec3 skyRefl = mix(uHorizonColor * 0.95, uSkyColor * 1.08, skyMix);
        float canopyMask = smoothstep(0.15, 0.85, abs(vUv.x - 0.5) * 2.0) * 0.58;
        vec3 envRefl = mix(skyRefl, canopyRefl, canopyMask * (1.0 - skyMix * 0.5));

        // Crystal-clear mountain stream water body color: shallow pale turquoise-clear -> deeper alpine blue-teal
        vec3 shallowWater = vec3(0.26, 0.48, 0.46);
        vec3 deepWater = vec3(0.10, 0.30, 0.35);
        vec3 waterBody = mix(shallowWater, deepWater, smoothstep(0.08, 0.85, depth01));
        // Slight muddy tint during severe producer degradation disturbance
        waterBody = mix(waterBody, vec3(0.32, 0.29, 0.22), uTurbidity * 0.65);

        // Subtle bright underwater caustic ripple shimmer in shallow sunlit zones
        float caustic = smoothstep(0.54, 0.84, nB * 0.6 + nC * 0.4) * (1.0 - depth01 * 0.45);
        waterBody += vec3(0.14, 0.22, 0.20) * caustic * 0.55;

        // Combine water refraction tint and sky/canopy Fresnel reflection
        vec3 col = mix(waterBody, envRefl, clamp(fresnel * 0.82 + 0.12, 0.0, 0.88));

        // Crisp sparkling morning sun specular glints over moving ripples
        float specSharp = pow(max(dot(N, H), 0.0), 190.0) * 1.35;
        float specBroad = pow(max(dot(N, H), 0.0), 28.0) * 0.24;
        col += uSunColor * (specSharp + specBroad);

        // Organic whitewater rapids foam wrapping around boulders, trailing wakes, & shallow bank ripples
        float foamNoise = nB * 0.55 + nC * 0.45;
        float boulderWhite = smoothstep(0.22, 0.78, boulderFoam * (0.65 + foamNoise * 0.78));
        float rapidsStreak = smoothstep(0.58, 0.88, foamNoise + rapids * 0.35) * rapids * 0.55;
        float bankLace = smoothstep(0.16, 0.01, depth01) * smoothstep(0.46, 0.78, nC) * 0.45;
        float totalFoam = clamp(max(boulderWhite, max(rapidsStreak, bankLace)), 0.0, 0.94);

        vec3 foamColor = mix(vec3(0.84, 0.91, 0.94), vec3(0.98, 0.99, 1.0), smoothstep(0.3, 0.85, foamNoise));
        col = mix(col, foamColor, totalFoam);

        // Translucent shallow rocky margins -> richer mid-stream opacity -> opaque frothy foam
        float edgeFade = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
        float baseAlpha = mix(0.42, 0.84, smoothstep(0.05, 0.78, depth01));
        float alpha = clamp(max(baseAlpha, totalFoam * 0.92) + fresnel * 0.16, 0.0, 0.95) * edgeFade;

        // Exponential squared fog matching scene fog
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const riverWaterMesh = new THREE.Mesh(riverGeo, riverMat);
  riverWaterMesh.name = 'mountain_river_water';
  riverWaterMesh.renderOrder = 2;
  group.add(riverWaterMesh);

  // =========================================================================
  // 5. INSTANCED 3D REALISTIC FOREST FERNS (ARCHING RACHIS + TAPERED PINNAE)
  // =========================================================================
  const windUniforms: MountainWindUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };

  const fernGeo = createRealisticFernRosetteGeometry(lowPower);
  const fernMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.01,
    side: THREE.DoubleSide,
    envMapIntensity: 0.55,
  });

  // Gentle organic GPU wind sway on fern fronds (anchored at y = 0, out-of-phase across world XZ!)
  fernMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 instOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float tipWeight = clamp(position.y * 1.45 + length(position.xz) * 0.65, 0.0, 1.4);
        float phase = instOrigin.x * 0.42 + instOrigin.z * 0.37;
        float gust = sin(uWindTime * 1.45 + phase) * 0.65 + sin(uWindTime * 2.65 + phase * 1.9) * 0.35;
        transformed.x += gust * 0.048 * tipWeight * uWindStrength;
        transformed.z += cos(uWindTime * 1.2 + phase * 1.3) * 0.032 * tipWeight * uWindStrength;`,
      );
  };
  fernMat.customProgramCacheKey = () => 'mountain_fern_wind_v1';

  const fernCount = lowPower ? 105 : 195;
  const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
  const fernPalette = [
    new THREE.Color(0x88b96a), // fresh lush fern green
    new THREE.Color(0x6fa456), // rich emerald shade
    new THREE.Color(0x9ac674), // sunlit spring frond
    new THREE.Color(0x5b8a48), // deep humid forest green
    new THREE.Color(0x8ba35c), // olive alpine fern
    new THREE.Color(0x9a9f58), // subtle aged frond variation
  ];

  let placedFerns = 0;
  // Cluster 60% of ferns around mossy river boulders & slope rocks for authentic forest micro-ecology
  for (let i = 0; i < fernAnchorSpots.length && placedFerns < Math.floor(fernCount * 0.62); i++) {
    const anchor = fernAnchorSpots[i];
    const clusterN = lowPower ? 2 : 3 + (i % 2);
    for (let k = 0; k < clusterN && placedFerns < Math.floor(fernCount * 0.62); k++) {
      const ang = rand() * Math.PI * 2;
      const dist = anchor.r + 0.35 + rand() * 1.45;
      const fx = anchor.x + Math.cos(ang) * dist;
      const fz = anchor.z + Math.sin(ang) * dist;
      const rcx = mountainRiverCenterX(fz);
      const rhw = mountainRiverHalfWidth(fz);
      if (Math.abs(fx - rcx) < rhw + 0.15) continue;

      const fy = groundHeightAt('pegunungan', fx, fz);
      const s = 0.72 + rand() * 0.78;
      dummy.position.set(fx, fy - 0.03, fz);
      dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
      dummy.scale.set(s * (0.9 + rand() * 0.25), s * (0.85 + rand() * 0.32), s * (0.9 + rand() * 0.25));
      dummy.updateMatrix();
      fernMesh.setMatrixAt(placedFerns, dummy.matrix);
      fernMesh.setColorAt(placedFerns, fernPalette[Math.floor(rand() * fernPalette.length)]);
      placedFerns++;
    }
  }

  // Scatter remaining ferns organically along damp riverbanks, mossy hollows, & shaded forest clearings
  let safety = 0;
  while (placedFerns < fernCount && safety < fernCount * 6) {
    safety++;
    const fz = -24 + rand() * 44;
    const rcx = mountainRiverCenterX(fz);
    const rhw = mountainRiverHalfWidth(fz);
    const side = rand() > 0.5 ? 1 : -1;
    const bankDist = rhw + 0.55 + Math.pow(rand(), 1.35) * 14.5;
    const fx = rcx + side * bankDist;
    const fy = groundHeightAt('pegunungan', fx, fz);
    if (fy < mountainRiverSurfaceY(fz) + 0.05) continue;

    const s = 0.62 + rand() * 0.88;
    dummy.position.set(fx, fy - 0.03, fz);
    dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
    dummy.scale.set(s * (0.88 + rand() * 0.28), s * (0.82 + rand() * 0.35), s * (0.88 + rand() * 0.28));
    dummy.updateMatrix();
    fernMesh.setMatrixAt(placedFerns, dummy.matrix);
    fernMesh.setColorAt(placedFerns, fernPalette[Math.floor(rand() * fernPalette.length)]);
    placedFerns++;
  }
  fernMesh.count = placedFerns;
  fernMesh.instanceMatrix.needsUpdate = true;
  if (fernMesh.instanceColor) fernMesh.instanceColor.needsUpdate = true;
  fernMesh.castShadow = false;
  fernMesh.receiveShadow = true;
  fernMesh.frustumCulled = false;
  group.add(fernMesh);

  // =========================================================================
  // 6. DENSE BACKGROUND & VALLEY-WALL MOUNTAIN FOREST (INSTANCED FOR 60FPS)
  // =========================================================================
  const bgTreeCount = lowPower ? 64 : 112;
  const bgTrunkGeo = new THREE.CylinderGeometry(0.11, 0.29, 6.2, 6, 3);
  // Subtle organic trunk curve
  const bgTPos = bgTrunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bgTPos.count; i++) {
    const y = bgTPos.getY(i);
    bgTPos.setX(i, bgTPos.getX(i) + Math.sin((y + 3.1) * 0.55) * 0.14);
    bgTPos.setY(i, y + 3.0);
  }
  bgTrunkGeo.computeVertexNormals();

  const bgTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4c3d,
    map: barkMaps?.map ?? null,
    roughness: 0.93,
  });

  // Layered multi-tier irregular alpine conifer crown (merged 4 organic irregular clusters — never a single cone!)
  const bgCrownParts: THREE.BufferGeometry[] = [];
  const tierData = [
    { y: 2.9, rx: 1.95, ry: 0.85, rz: 1.85, seed: 801 },
    { y: 4.15, rx: 1.55, ry: 0.82, rz: 1.52, seed: 802 },
    { y: 5.3, rx: 1.15, ry: 0.78, rz: 1.12, seed: 803 },
    { y: 6.35, rx: 0.65, ry: 0.82, rz: 0.65, seed: 804 },
  ];
  tierData.forEach((td) => {
    const part = createOrganicFoliageClusterGeo(td.seed, td.rx, td.ry, td.rz, 1, 0x1e3824, 0x3e6839);
    part.translate((td.seed % 2 === 0 ? 1 : -1) * 0.08, td.y, 0);
    bgCrownParts.push(part);
  });
  const bgCrownGeo = mergeGeometries(bgCrownParts, false)!;
  bgCrownParts.forEach((g) => g.dispose());

  const bgCrownMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.01,
    envMapIntensity: 0.45,
  });
  // Gentle swaying tree tops in alpine mountain breeze
  bgCrownMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 tOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          tOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float hW = clamp((position.y - 2.2) * 0.22, 0.0, 1.0);
        float ph = tOrigin.x * 0.17 + tOrigin.z * 0.19;
        transformed.x += sin(uWindTime * 0.85 + ph) * 0.14 * hW * uWindStrength;
        transformed.z += cos(uWindTime * 0.72 + ph * 1.2) * 0.10 * hW * uWindStrength;`,
      );
  };
  bgCrownMat.customProgramCacheKey = () => 'mountain_bg_tree_wind_v1';

  const bgTrunks = new THREE.InstancedMesh(bgTrunkGeo, bgTrunkMat, bgTreeCount);
  const bgCrowns = new THREE.InstancedMesh(bgCrownGeo, bgCrownMat, bgTreeCount);

  const treeTintPalette = [
    new THREE.Color(0x95b88a),
    new THREE.Color(0x7ca27a),
    new THREE.Color(0xa6c496),
    new THREE.Color(0x6e916f),
    new THREE.Color(0x88a87e),
  ];

  let placedBgTrees = 0;
  let treeTry = 0;
  while (placedBgTrees < bgTreeCount && treeTry < bgTreeCount * 6) {
    treeTry++;
    const angle = rand() * Math.PI * 2;
    const dist = 17.5 + Math.pow(rand(), 0.78) * 24.5;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;

    // Keep the river gorge pass open so the meandering river & layered mountain peaks shine through!
    const rcx = mountainRiverCenterX(tz);
    const rhw = mountainRiverHalfWidth(tz);
    if (Math.abs(tx - rcx) < rhw + 2.8) continue;
    // Keep foreground camera sightline corridor open (camera around x=10.5, z=16.4)
    if (tz > 11 && tx > 3 && tx < 16) continue;

    const ty = groundHeightAt('pegunungan', tx, tz);
    const hScale = 0.82 + rand() * 0.76;
    const wScale = 0.8 + rand() * 0.45;
    dummy.position.set(tx, ty - 0.18, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    bgTrunks.setMatrixAt(placedBgTrees, dummy.matrix);
    bgCrowns.setMatrixAt(placedBgTrees, dummy.matrix);
    bgCrowns.setColorAt(placedBgTrees, treeTintPalette[Math.floor(rand() * treeTintPalette.length)]);
    placedBgTrees++;
  }
  bgTrunks.count = placedBgTrees;
  bgCrowns.count = placedBgTrees;
  bgTrunks.instanceMatrix.needsUpdate = true;
  bgCrowns.instanceMatrix.needsUpdate = true;
  if (bgCrowns.instanceColor) bgCrowns.instanceColor.needsUpdate = true;
  bgTrunks.frustumCulled = false;
  bgCrowns.frustumCulled = false;
  group.add(bgTrunks);
  group.add(bgCrowns);

  // =========================================================================
  // 7. DAMP FOREST FLOOR MICRO-DETAILS: MOSSY LOGS, UNDERSTORY SHRUBS, TWIGS
  // =========================================================================
  // 4 weathered moss-draped fallen logs near riverbanks & forest floor
  const logMat = new THREE.MeshStandardMaterial({
    color: 0x6b5c49,
    map: barkMaps?.map ?? null,
    bumpMap: lowPower ? null : barkMaps?.bumpMap ?? null,
    bumpScale: 0.25,
    roughness: 0.92,
  });
  const mossCapMat = new THREE.MeshStandardMaterial({
    color: 0x466b32,
    roughness: 0.94,
  });
  const logSpecs = [
    { x: -6.8, z: 7.4, len: 3.2, r: 0.24, rotY: 0.65 },
    { x: 6.4, z: -2.2, len: 2.8, r: 0.21, rotY: -0.92 },
    { x: -9.5, z: -8.6, len: 3.6, r: 0.26, rotY: 1.15 },
    { x: 9.2, z: 7.8, len: 2.6, r: 0.2, rotY: 0.35 },
  ];
  logSpecs.forEach((ls) => {
    const logGroup = new THREE.Group();
    const lGeo = new THREE.CylinderGeometry(ls.r * 0.78, ls.r * 1.12, ls.len, 8, 4);
    lGeo.rotateZ(Math.PI / 2);
    const lMesh = new THREE.Mesh(lGeo, logMat);
    lMesh.castShadow = !lowPower;
    lMesh.receiveShadow = true;
    logGroup.add(lMesh);

    // Velvety moss strip growing along top of fallen log
    const mStrip = new THREE.Mesh(new THREE.CapsuleGeometry(ls.r * 0.55, ls.len * 0.64, 4, 6), mossCapMat);
    mStrip.rotation.z = Math.PI / 2;
    mStrip.position.y = ls.r * 0.55;
    mStrip.scale.set(1, 0.45, 0.85);
    logGroup.add(mStrip);

    const ly = groundHeightAt('pegunungan', ls.x, ls.z);
    logGroup.position.set(ls.x, ly + ls.r * 0.58, ls.z);
    logGroup.rotation.y = ls.rotY;
    group.add(logGroup);
    staticObstacles.push({ x: ls.x, z: ls.z, radius: ls.len * 0.4 });
  });

  // Instanced short woodland shrubs & mossy forest grass tufts (with gentle GPU wind sway)
  const tuftParts: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 7; b++) {
    const ba = (b / 7) * Math.PI * 2 + (b % 2) * 0.3;
    const h = 0.26 + (b % 3) * 0.1;
    const blade = new THREE.ConeGeometry(0.042, h, 3, 2);
    blade.translate(0, h * 0.5, 0);
    blade.rotateZ(0.24 + (b % 3) * 0.12);
    blade.rotateY(ba);
    tuftParts.push(blade);
  }
  const tuftGeo = mergeGeometries(tuftParts, false)!;
  tuftParts.forEach((g) => g.dispose());
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
    metalness: 0.01,
  });
  tuftMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 uOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          uOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float tip = clamp(position.y * 2.2, 0.0, 1.0);
        float p = uOrigin.x * 0.55 + uOrigin.z * 0.45;
        transformed.x += sin(uWindTime * 1.9 + p) * 0.038 * tip * uWindStrength;`,
      );
  };
  tuftMat.customProgramCacheKey = () => 'mountain_understory_wind_v1';

  const understoryCount = lowPower ? 85 : 165;
  const understoryMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, understoryCount);
  const tuftPalette = [
    new THREE.Color(0x456b34),
    new THREE.Color(0x557d3d),
    new THREE.Color(0x3a5d2c),
    new THREE.Color(0x648742),
    new THREE.Color(0x5d7238),
  ];
  let placedTufts = 0;
  let tuftTry = 0;
  while (placedTufts < understoryCount && tuftTry < understoryCount * 5) {
    tuftTry++;
    const tz = -22 + rand() * 40;
    const rcx = mountainRiverCenterX(tz);
    const rhw = mountainRiverHalfWidth(tz);
    const side = rand() > 0.5 ? 1 : -1;
    const tx = rcx + side * (rhw + 0.6 + rand() * 15.5);
    const ty = groundHeightAt('pegunungan', tx, tz);
    if (ty < mountainRiverSurfaceY(tz) + 0.06) continue;
    const s = 0.72 + rand() * 0.85;
    dummy.position.set(tx, ty - 0.02, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.85 + rand() * 0.45), s);
    dummy.updateMatrix();
    understoryMesh.setMatrixAt(placedTufts, dummy.matrix);
    understoryMesh.setColorAt(placedTufts, tuftPalette[Math.floor(rand() * tuftPalette.length)]);
    placedTufts++;
  }
  understoryMesh.count = placedTufts;
  understoryMesh.instanceMatrix.needsUpdate = true;
  if (understoryMesh.instanceColor) understoryMesh.instanceColor.needsUpdate = true;
  understoryMesh.frustumCulled = false;
  group.add(understoryMesh);

  // Instanced scattered dried twigs & forest debris across damp earth
  const twigCount = lowPower ? 70 : 140;
  const twigGeo = new THREE.CylinderGeometry(0.012, 0.022, 0.48, 4);
  twigGeo.rotateZ(Math.PI / 2);
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x624d39, roughness: 0.95 });
  const twigMesh = new THREE.InstancedMesh(twigGeo, twigMat, twigCount);
  let placedTwigs = 0;
  for (let i = 0; i < twigCount * 3 && placedTwigs < twigCount; i++) {
    const tz = -18 + rand() * 34;
    const rcx = mountainRiverCenterX(tz);
    const rhw = mountainRiverHalfWidth(tz);
    const side = rand() > 0.5 ? 1 : -1;
    const tx = rcx + side * (rhw + 1.1 + rand() * 12.5);
    const ty = groundHeightAt('pegunungan', tx, tz);
    if (ty < mountainRiverSurfaceY(tz) + 0.1) continue;
    const s = 0.65 + rand() * 0.95;
    dummy.position.set(tx, ty + 0.015, tz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    twigMesh.setMatrixAt(placedTwigs, dummy.matrix);
    placedTwigs++;
  }
  twigMesh.count = placedTwigs;
  twigMesh.instanceMatrix.needsUpdate = true;
  twigMesh.frustumCulled = false;
  group.add(twigMesh);

  // =========================================================================
  // 8. SUBTLE SUNLIT MOUNTAIN AIR POLLEN / WATER SPRAY MOTES OVER RIVER
  // =========================================================================
  const moteCount = lowPower ? 55 : 110;
  const moteBasePos = new Float32Array(moteCount * 3);
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    const mz = -20 + rand() * 36;
    const mx = mountainRiverCenterX(mz) + (rand() - 0.5) * 16;
    const my = groundHeightAt('pegunungan', mx, mz) + 0.7 + rand() * 4.5;
    moteBasePos[i * 3] = mx;
    moteBasePos[i * 3 + 1] = my;
    moteBasePos[i * 3 + 2] = mz;
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = my;
    motePos[i * 3 + 2] = mz;
    moteSeeds[i] = rand() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xeef7ff,
    size: 0.11,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const airMotes = new THREE.Points(moteGeo, moteMat);
  airMotes.frustumCulled = false;
  group.add(airMotes);

  return {
    group,
    riverWaterMesh,
    riverUniforms,
    skyUniforms,
    windUniforms,
    valleyMistGroup,
    airMotes,
    moteBasePos,
    moteSeeds,
    fernMesh,
    understoryMesh,
  };
}

// Module-scope scratch colors (ZERO per-frame GC allocations)
const _mtnZenithTarget = new THREE.Color();
const _mtnMidTarget = new THREE.Color();
const _mtnHorizonTarget = new THREE.Color();
const _mtnSunTarget = new THREE.Color();

export function updateMountainBiome(
  rig: MountainBiomeRig,
  t: number,
  dt: number,
  sunDir: THREE.Vector3,
  timeOfDay: TimeOfDay,
  disturbance: DisturbanceMode,
  sceneFogColor: THREE.Color,
  sceneFogDensity: number,
): void {
  const stressed = disturbance === 'produsen_rusak';
  const damp = 1 - Math.exp(-3.0 * dt);

  // Sync sky dome & river shader lighting seamlessly with time-of-day & disturbance state
  if (stressed) {
    _mtnZenithTarget.setHex(0x63696f);
    _mtnMidTarget.setHex(0x8e9294);
    _mtnHorizonTarget.setHex(0xbab5aa);
    _mtnSunTarget.setHex(0xead9be);
  } else if (timeOfDay === 'sore') {
    _mtnZenithTarget.setHex(0x365b8c);
    _mtnMidTarget.setHex(0x839fc4);
    _mtnHorizonTarget.setHex(0xe8c7a3);
    _mtnSunTarget.setHex(0xffd7a3);
  } else if (timeOfDay === 'siang') {
    _mtnZenithTarget.setHex(0x2262a3);
    _mtnMidTarget.setHex(0x5fa4dc);
    _mtnHorizonTarget.setHex(0xc8e3f4);
    _mtnSunTarget.setHex(0xfffaf0);
  } else {
    // Crisp clear alpine morning sunlight (reference photography palette)
    _mtnZenithTarget.setHex(0x2b6ca8);
    _mtnMidTarget.setHex(0x6daee0);
    _mtnHorizonTarget.setHex(0xcce4f4);
    _mtnSunTarget.setHex(0xfff6e0);
  }

  rig.skyUniforms.uTime.value = t;
  rig.skyUniforms.uSunDir.value.copy(sunDir);
  rig.skyUniforms.uZenithColor.value.lerp(_mtnZenithTarget, damp);
  rig.skyUniforms.uMidSkyColor.value.lerp(_mtnMidTarget, damp);
  rig.skyUniforms.uHorizonColor.value.lerp(_mtnHorizonTarget, damp);
  rig.skyUniforms.uSunColor.value.lerp(_mtnSunTarget, damp);
  rig.skyUniforms.uCloudCoverage.value = THREE.MathUtils.damp(
    rig.skyUniforms.uCloudCoverage.value,
    stressed ? 0.72 : timeOfDay === 'pagi' ? 0.46 : 0.4,
    2.4,
    dt,
  );

  // Continuous natural river flow, reflections, & rapids foam animation
  rig.riverUniforms.uTime.value = t;
  rig.riverUniforms.uSunDir.value.copy(sunDir);
  rig.riverUniforms.uSkyColor.value.copy(rig.skyUniforms.uMidSkyColor.value);
  rig.riverUniforms.uHorizonColor.value.copy(rig.skyUniforms.uHorizonColor.value);
  rig.riverUniforms.uSunColor.value.copy(rig.skyUniforms.uSunColor.value);
  rig.riverUniforms.uFogColor.value.copy(sceneFogColor);
  rig.riverUniforms.uFogDensity.value = sceneFogDensity;
  rig.riverUniforms.uTurbidity.value = THREE.MathUtils.damp(
    rig.riverUniforms.uTurbidity.value,
    stressed ? 0.85 : 0.0,
    2.5,
    dt,
  );

  // Organic breeze swaying ferns, understory tufts, & distant mountain tree crowns
  rig.windUniforms.uWindTime.value = t;
  const gust = 0.85 + 0.35 * Math.sin(t * 0.32) * Math.cos(t * 0.19);
  rig.windUniforms.uWindStrength.value = stressed ? 0.55 : gust;

  // Subtle slow drift of thin valley mist layers between distant mountain ridges
  for (let i = 0; i < rig.valleyMistGroup.children.length; i++) {
    const plane = rig.valleyMistGroup.children[i] as THREE.Mesh;
    const baseX = (plane.userData.baseX as number) ?? 0;
    const baseOp = (plane.userData.baseOp as number) ?? 0.24;
    const phase = (plane.userData.phase as number) ?? 0;
    plane.position.x = baseX + Math.sin(t * 0.075 + phase) * 5.2;
    const mat = plane.material as THREE.MeshBasicMaterial;
    const targetOp = baseOp * (stressed ? 1.25 : timeOfDay === 'pagi' ? 1.05 : 0.82) * (0.85 + 0.15 * Math.sin(t * 0.2 + phase));
    mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOp, 2.0, dt);
  }

  // Lazy sunlit mountain air motes & river mist specks
  const posAttr = rig.airMotes.geometry.attributes.position as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const base = rig.moteBasePos;
  const seeds = rig.moteSeeds;
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    const i3 = i * 3;
    arr[i3] = base[i3] + Math.sin(t * 0.35 + s) * 0.65;
    arr[i3 + 1] = base[i3 + 1] + Math.sin(t * 0.52 + s * 1.4) * 0.28;
    arr[i3 + 2] = base[i3 + 2] + Math.cos(t * 0.28 + s * 0.9) * 0.55;
  }
  posAttr.needsUpdate = true;
}
