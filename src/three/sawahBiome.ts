import * as THREE from 'three';
import { DisturbanceMode, TimeOfDay } from '../types/ecosystem';
import { createPaddyFern } from './models/flora';
import {
  getSawahTerraceSample,
  groundHeightAt,
  sawahStreamCenterZ,
  sawahStreamHalfWidth,
} from './terrain';

export interface SawahObstacleRef {
  x: number;
  z: number;
  radius: number;
}

export interface SawahSkyUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uZenithColor: { value: THREE.Color };
  uMidSkyColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  uCloudCoverage: { value: number };
}

export interface SawahWaterUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSkyColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
}

export interface SawahWindUniforms {
  uWindTime: { value: number };
  uWindStrength: { value: number };
}

export interface SawahBiomeRig {
  group: THREE.Group;
  streamWaterMesh: THREE.Mesh;
  terraceWaterMesh: THREE.Mesh;
  terraceWaterUniforms: SawahWaterUniforms;
  waterBumpMap: THREE.CanvasTexture | null;
  bankReedMesh: THREE.InstancedMesh;
  bgRiceBladeMesh: THREE.InstancedMesh;
  bgRicePanicleMesh: THREE.InstancedMesh;
  riceWindUniforms: SawahWindUniforms;
  valleyMistGroup: THREE.Group;
  morningMotes: THREE.Points;
  moteBasePos: Float32Array;
  moteSeeds: Float32Array;
  skyUniforms: SawahSkyUniforms;
}

function makeRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let cachedMossRockMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedStreamRippleMap: THREE.CanvasTexture | null = null;
let cachedStreamAlphaMap: THREE.CanvasTexture | null = null;
let cachedAoDiscTex: THREE.CanvasTexture | null = null;
let cachedMistRibbonTex: THREE.CanvasTexture | null = null;

function getMossyRiverRockTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (cachedMossRockMaps) return cachedMossRockMaps;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');
  if (!ctx || !bCtx) return null;

  const rand = makeRand(7331);
  ctx.fillStyle = '#6f7067';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, size, size);

  // Weathered tropical river basalt & volcanic mineral mottling
  const rockTones = ['#7d7c73', '#606159', '#8a8679', '#53564f', '#6d7063', '#4c5742'];
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 16 + rand() * 44;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, rockTones[i % rockTones.length]);
    grad.addColorStop(1, 'rgba(110, 112, 102, 0)');
    ctx.globalAlpha = 0.44;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bGrad = bCtx.createRadialGradient(x, y, 2, x, y, r);
    bGrad.addColorStop(0, i % 2 === 0 ? '#a8a8a8' : '#525252');
    bGrad.addColorStop(1, 'rgba(126,126,126,0)');
    bCtx.globalAlpha = 0.48;
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Soft mossy patches clinging to damp river stone
  const mossTones = ['#496e32', '#5b7f3a', '#3d5e2a', '#698a42'];
  for (let i = 0; i < 24; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 10 + rand() * 24;
    const ry = 8 + rand() * 18;
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = mossTones[i % mossTones.length];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const light = rand() > 0.52;
    ctx.fillStyle = light ? 'rgba(196, 194, 180, 0.2)' : 'rgba(38, 42, 34, 0.24)';
    ctx.fillRect(x, y, 1.6, 1.6);
    bCtx.fillStyle = light ? 'rgba(210,210,210,0.34)' : 'rgba(36,36,36,0.34)';
    bCtx.fillRect(x, y, 1.6, 1.6);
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

  cachedMossRockMaps = { map, bumpMap };
  return cachedMossRockMaps;
}

function getStreamRippleBumpMap(): THREE.CanvasTexture | null {
  if (cachedStreamRippleMap) return cachedStreamRippleMap;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = Math.sin(u * tau * 3.0 + v * tau * 2.0) * 0.34;
      const w2 = Math.cos(u * tau * 5.0 - v * tau * 4.0 + 0.9) * 0.24;
      const w3 = Math.sin(u * tau * 8.0 + v * tau * 7.0 + Math.sin(v * tau * 2.0) * 1.1) * 0.16;
      const w4 = Math.cos(v * tau * 11.0 - u * tau * 2.0) * 0.12;
      const val = Math.round(128 + (w1 + w2 + w3 + w4) * 108);
      const c = Math.max(0, Math.min(255, val));
      const idx = (y * size + x) * 4;
      d[idx] = c;
      d[idx + 1] = c;
      d[idx + 2] = c;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 2.4);
  tex.userData.shared = true;
  cachedStreamRippleMap = tex;
  return tex;
}

function getStreamEdgeAlphaMap(): THREE.CanvasTexture | null {
  if (cachedStreamAlphaMap) return cachedStreamAlphaMap;
  if (typeof document === 'undefined') return null;

  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#000000');
  grad.addColorStop(0.11, '#8c8c8c');
  grad.addColorStop(0.24, '#e6e6e6');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(0.76, '#e6e6e6');
  grad.addColorStop(0.89, '#8c8c8c');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.shared = true;
  cachedStreamAlphaMap = tex;
  return tex;
}

function getAoDiscTexture(): THREE.CanvasTexture | null {
  if (cachedAoDiscTex) return cachedAoDiscTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(26, 32, 18, 0.5)');
  g.addColorStop(0.58, 'rgba(26, 32, 18, 0.18)');
  g.addColorStop(1, 'rgba(26, 32, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedAoDiscTex = tex;
  return tex;
}

function getValleyMistTexture(): THREE.CanvasTexture | null {
  if (cachedMistRibbonTex) return cachedMistRibbonTex;
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  const rand = makeRand(40219);
  for (let i = 0; i < 24; i++) {
    const px = 26 + rand() * (w - 52);
    const py = 18 + rand() * (h - 36);
    const rx = 28 + rand() * 54;
    const ry = 10 + rand() * 18;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, rx);
    grad.addColorStop(0, 'rgba(232, 244, 248, 0.24)');
    grad.addColorStop(0.55, 'rgba(220, 236, 242, 0.1)');
    grad.addColorStop(1, 'rgba(220, 236, 242, 0)');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedMistRibbonTex = tex;
  return tex;
}

/**
 * 360° Clear Indonesian Morning Sky Dome with soft atmospheric depth,
 * natural zenith-to-horizon blue gradient, warm morning sun glow, & slow-drifting wispy white clouds.
 */
function buildSawahMorningSkyDome(): { mesh: THREE.Mesh; uniforms: SawahSkyUniforms } {
  const uniforms: SawahSkyUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.68, 0.52, 0.42).normalize() },
    uZenithColor: { value: new THREE.Color(0x286ec2) },
    uMidSkyColor: { value: new THREE.Color(0x74b4e6) },
    uHorizonColor: { value: new THREE.Color(0xdcebf2) },
    uSunColor: { value: new THREE.Color(0xfff5d8) },
    uCloudCoverage: { value: 0.46 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uCloudCoverage;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += amp * vnoise(p);
          p = rot * p * 2.06 + vec2(7.3, 13.1);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth natural clear-sky Rayleigh gradient
        vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.30, h));
        sky = mix(sky, uZenithColor, smoothstep(0.24, 0.86, h));

        // Subtle atmospheric horizon Mie scatter & warm morning sun halo
        vec3 sunDir = normalize(uSunDir);
        float sunCos = max(dot(dir, sunDir), 0.0);
        float sunMie = pow(sunCos, 8.0) * 0.24 + pow(sunCos, 68.0) * 0.42;
        float sunDisk = smoothstep(0.9965, 0.9992, sunCos) * 0.56;
        sky += uSunColor * (sunMie + sunDisk);

        // Soft organic drifting white morning clouds (cumulus puffs + high wispy cirrus)
        if (dir.y > 0.015) {
          vec2 cloudUv = dir.xz / (dir.y + 0.26);
          vec2 driftA = vec2(uTime * 0.010, uTime * 0.004);
          vec2 driftB = vec2(uTime * 0.0065, -uTime * 0.0028);

          float shape = fbm(cloudUv * 1.12 + driftA);
          float detail = fbm(cloudUv * 2.48 + driftB + vec2(4.2, -2.7));
          float puffs = shape * 0.70 + detail * 0.30;

          float threshold = mix(0.67, 0.49, uCloudCoverage);
          float cloudMask = smoothstep(threshold, threshold + 0.22, puffs);
          float wisp = smoothstep(0.60, 0.84, fbm(cloudUv * vec2(0.85, 1.95) + driftB * 1.35)) * 0.34;
          float totalCloud = clamp(cloudMask + wisp * (1.0 - cloudMask * 0.55), 0.0, 1.0);

          float elevFade = smoothstep(0.02, 0.18, dir.y) * (1.0 - smoothstep(0.76, 0.99, dir.y) * 0.22);
          totalCloud *= elevFade;

          float cloudShade = smoothstep(threshold, threshold + 0.27, shape);
          vec3 cloudShadowCol = mix(uHorizonColor, vec3(0.76, 0.85, 0.93), 0.50);
          vec3 cloudBrightCol = mix(vec3(0.99, 0.99, 0.98), uSunColor, 0.22 + pow(sunCos, 4.0) * 0.22);
          vec3 cloudCol = mix(cloudShadowCol, cloudBrightCol, 0.44 + 0.56 * cloudShade);

          sky = mix(sky, cloudCol, totalCloud * 0.84);
        }

        // Seamless lower-hemisphere blend with morning valley mist
        float belowFade = smoothstep(-0.08, 0.02, dir.y);
        vec3 groundMist = mix(uHorizonColor, vec3(0.68, 0.78, 0.76), 0.35);
        sky = mix(groundMist, sky, belowFade);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(126, 32, 18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * Builds calm, shallow flooded rice-paddy terrace water sheets strictly over 'water' sub-plots.
 * Reflects the morning sky, drifting clouds, and soft sunlight via Fresnel shader with subtle
 * brownish-green shallow paddy mud depth coloration and zero harsh mirror glare.
 */
function buildTerracedPaddyWaterMesh(lowPower: boolean): {
  mesh: THREE.Mesh;
  uniforms: SawahWaterUniforms;
} {
  const gx = lowPower ? 64 : 104;
  const gz = lowPower ? 58 : 92;
  const xMin = -25.0;
  const xMax = 25.0;
  const zMin = -27.5;
  const zMax = 12.5;

  const stride = gz + 1;
  const waterYGrid = new Float32Array((gx + 1) * (gz + 1));
  const edgeFadeGrid = new Float32Array((gx + 1) * (gz + 1));
  const tierGrid = new Int16Array((gx + 1) * (gz + 1));
  const validGrid = new Uint8Array((gx + 1) * (gz + 1));

  for (let ix = 0; ix <= gx; ix++) {
    const x = THREE.MathUtils.lerp(xMin, xMax, ix / gx);
    for (let iz = 0; iz <= gz; iz++) {
      const z = THREE.MathUtils.lerp(zMin, zMax, iz / gz);
      const idx = ix * stride + iz;
      const s = getSawahTerraceSample(x, z);
      tierGrid[idx] = s.tierIndex;

      if (s.waterLevel !== null && s.isStream < 0.08 && s.isBund < 0.42 && s.isRiser < 0.42) {
        validGrid[idx] = 1;
        waterYGrid[idx] = s.waterLevel;
        // Softly feather shallow water edge as it approaches pematang bund or riser embankment
        const bundClear = 1 - THREE.MathUtils.smoothstep(s.isBund, 0.08, 0.38);
        const riserClear = 1 - THREE.MathUtils.smoothstep(s.isRiser, 0.08, 0.38);
        edgeFadeGrid[idx] = Math.min(bundClear, riserClear);
      } else {
        validGrid[idx] = 0;
        waterYGrid[idx] = -99;
        edgeFadeGrid[idx] = 0;
      }
    }
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const fades: number[] = [];
  const indices: number[] = [];
  const vertMap = new Int32Array((gx + 1) * (gz + 1)).fill(-1);

  const getVertIndex = (ix: number, iz: number): number => {
    const idx = ix * stride + iz;
    if (vertMap[idx] >= 0) return vertMap[idx];
    const x = THREE.MathUtils.lerp(xMin, xMax, ix / gx);
    const z = THREE.MathUtils.lerp(zMin, zMax, iz / gz);
    const vIdx = positions.length / 3;
    positions.push(x, waterYGrid[idx], z);
    uvs.push(x * 0.14, z * 0.14);
    fades.push(edgeFadeGrid[idx]);
    vertMap[idx] = vIdx;
    return vIdx;
  };

  for (let ix = 0; ix < gx; ix++) {
    for (let iz = 0; iz < gz; iz++) {
      const a = ix * stride + iz;
      const b = a + 1;
      const c = (ix + 1) * stride + iz;
      const d = c + 1;
      // Only emit quads where all 4 corners belong to the SAME flooded terrace tier (no vertical waterfall tearing!)
      if (
        validGrid[a] &&
        validGrid[b] &&
        validGrid[c] &&
        validGrid[d] &&
        tierGrid[a] === tierGrid[b] &&
        tierGrid[a] === tierGrid[c] &&
        tierGrid[a] === tierGrid[d]
      ) {
        const va = getVertIndex(ix, iz);
        const vb = getVertIndex(ix, iz + 1);
        const vc = getVertIndex(ix + 1, iz);
        const vd = getVertIndex(ix + 1, iz + 1);
        indices.push(va, vb, vc, vb, vd, vc);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aEdgeFade', new THREE.Float32BufferAttribute(fades, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const uniforms: SawahWaterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.68, 0.52, 0.42).normalize() },
    uSkyColor: { value: new THREE.Color(0x64a6df) },
    uHorizonColor: { value: new THREE.Color(0xdbeaf2) },
    uSunColor: { value: new THREE.Color(0xfff5d8) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: /* glsl */ `
      attribute float aEdgeFade;
      varying vec3 vWorldPos;
      varying float vEdgeFade;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vEdgeFade = aEdgeFade;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;
      varying float vEdgeFade;

      void main() {
        // Gentle micro-breeze ripples across calm shallow paddy water
        vec2 p = vWorldPos.xz;
        float w1 = sin(p.x * 2.6 + p.y * 1.9 + uTime * 1.15);
        float w2 = cos(p.x * 4.1 - p.y * 3.4 - uTime * 0.85);
        float w3 = sin((p.x - p.y) * 5.8 + uTime * 1.45);
        vec3 n = normalize(vec3((w1 + w2 * 0.6) * 0.028, 1.0, (w2 - w3 * 0.5) * 0.028));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(n, viewDir), 0.0, 1.0);
        // Natural Schlick Fresnel (gentle sky reflection at grazing angles, translucent paddy mud straight down)
        float fresnel = 0.14 + 0.62 * pow(1.0 - ndotv, 3.2);

        // Subtle variation in shallow paddy water tint: warm greenish-brown mud & soft slate-blue sky reflection
        float patchVar = 0.5 + 0.5 * sin(p.x * 0.34 + cos(p.y * 0.29) * 1.4);
        vec3 shallowMudWater = mix(vec3(0.24, 0.30, 0.22), vec3(0.32, 0.34, 0.24), patchVar);

        // Soft reflected morning sky + passing cloud brightness modulation
        vec3 reflDir = reflect(-viewDir, n);
        float skyElev = clamp(reflDir.y, 0.0, 1.0);
        float cloudHint = smoothstep(0.25, 0.82,
          0.5 + 0.5 * sin(p.x * 0.16 + uTime * 0.08 + cos(p.y * 0.13) * 1.3) *
                      cos(p.y * 0.15 - uTime * 0.05)
        );
        vec3 reflectedSky = mix(uHorizonColor, uSkyColor, smoothstep(0.0, 0.55, skyElev));
        reflectedSky = mix(reflectedSky, vec3(0.96, 0.98, 0.99), cloudHint * 0.34);

        // Soft warm morning sun shimmer (controlled so water never looks like chrome/glass)
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 42.0) * 0.36;

        vec3 waterCol = mix(shallowMudWater, reflectedSky, clamp(fresnel * 0.86, 0.18, 0.78)) + uSunColor * spec;

        // Soft distance atmospheric haze match
        float camDist = length(cameraPosition - vWorldPos);
        float fogAmt = 1.0 - exp(-pow(camDist * 0.0062, 2.0));
        waterCol = mix(waterCol, uHorizonColor, clamp(fogAmt, 0.0, 0.75));

        float alpha = clamp(vEdgeFade * (0.64 + fresnel * 0.26), 0.0, 0.86);
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  mesh.name = 'sawah_terrace_water';
  return { mesh, uniforms };
}

/**
 * Conformal translucent blue-green paddy irrigation stream mesh strictly following
 * sawahStreamCenterZ(x) & sawahStreamHalfWidth(x) with natural depth coloration & feathered edges.
 */
function buildIrrigationStreamMesh(lowPower: boolean): {
  waterMesh: THREE.Mesh;
  bumpMap: THREE.CanvasTexture | null;
} {
  const segX = lowPower ? 44 : 68;
  const segZ = lowPower ? 10 : 16;
  const xMin = -27.5;
  const xMax = 27.5;
  const waterY = -0.26;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const shallowCol = new THREE.Color(0x528873);
  const midCol = new THREE.Color(0x317a7e);
  const deepCol = new THREE.Color(0x216370);
  const tmpCol = new THREE.Color();

  for (let ix = 0; ix <= segX; ix++) {
    const u = ix / segX;
    const x = THREE.MathUtils.lerp(xMin, xMax, u);
    const centerZ = sawahStreamCenterZ(x);
    const halfW = sawahStreamHalfWidth(x) + 0.55;

    for (let iz = 0; iz <= segZ; iz++) {
      const v = iz / segZ;
      const offsetFrac = v * 2 - 1;
      const z = centerZ + offsetFrac * halfW;

      const centerDepth = 1 - Math.min(1, Math.abs(offsetFrac));
      const flowShift = Math.sin(x * 0.28 + offsetFrac * 1.4) * 0.08;
      const depthT = THREE.MathUtils.clamp(Math.pow(centerDepth, 0.72) + flowShift, 0, 1);

      if (depthT < 0.45) {
        tmpCol.copy(shallowCol).lerp(midCol, depthT / 0.45);
      } else {
        tmpCol.copy(midCol).lerp(deepCol, (depthT - 0.45) / 0.55);
      }

      positions.push(x, waterY, z);
      uvs.push(u, v);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = segZ + 1;
  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * stride + iz;
      const b = a + 1;
      const c = (ix + 1) * stride + iz;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const bumpMap = getStreamRippleBumpMap();
  const alphaMap = getStreamEdgeAlphaMap();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xdff3f2,
    vertexColors: true,
    bumpMap,
    bumpScale: 0.045,
    alphaMap,
    transparent: true,
    opacity: 0.8,
    roughness: 0.16,
    metalness: 0.06,
    envMapIntensity: 0.98,
    depthWrite: false,
  });

  const waterMesh = new THREE.Mesh(geo, mat);
  waterMesh.receiveShadow = true;
  waterMesh.renderOrder = 1;
  return { waterMesh, bumpMap };
}

/**
 * Organic weathered Indonesian mossy river boulder geometry.
 */
function buildMossyRiverRockGeo(seed: number, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);

  const wetBaseCol = new THREE.Color(0x3a3e35);
  const midStoneCol = new THREE.Color(0x7c7b71);
  const mossyTopCol = new THREE.Color(0x527737);
  const tmpCol = new THREE.Color();

  const s1 = seed * 1.37;
  const s2 = seed * 2.19;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    const n1 = Math.sin(vx * 2.6 + s1) * Math.cos(vz * 2.4 - s2) * 0.17;
    const n2 = Math.cos(vy * 3.1 + vx * 1.9 + s2) * 0.11;
    const n3 = Math.sin((vx - vz) * 4.2 + s1) * 0.055;
    const scale = 1.0 + n1 + n2 + n3;

    vx *= scale * 1.18;
    vz *= scale * 1.04;
    vy *= scale * 0.68;

    if (vy < -0.22) {
      vy = -0.22 + (vy + 0.22) * 0.35;
    }

    pos.setXYZ(i, vx, vy, vz);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const vy = pos.getY(i);
    const ny = norm.getY(i);
    const vx = pos.getX(i);
    const vz = pos.getZ(i);

    const hT = THREE.MathUtils.clamp((vy + 0.38) / 1.05, 0, 1);
    tmpCol.copy(wetBaseCol).lerp(midStoneCol, hT);

    const mossNoise = 0.5 + 0.5 * Math.sin(vx * 3.8 + s2) * Math.cos(vz * 3.5 - s1);
    const mossAmount = THREE.MathUtils.smoothstep(ny, 0.36, 0.85) * (0.42 + 0.52 * mossNoise);
    tmpCol.lerp(mossyTopCol, mossAmount);

    cols[i * 3] = tmpCol.r;
    cols[i * 3 + 1] = tmpCol.g;
    cols[i * 3 + 2] = tmpCol.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

/**
 * Slender graceful arching multi-blade tuft geometry for realistic terraced rice clumps,
 * stream reeds, and pematang grasses (long slender curving blades, never green spheres/blobs!).
 */
function buildInstancedBladeTuftGeo(
  bladeCount: number,
  heightMin: number,
  heightMax: number,
  leanMax: number,
  halfWidth: number,
  baseHex: number,
  midHex: number,
  tipHex: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const segs = 4;
  const baseCol = new THREE.Color(baseHex);
  const midCol = new THREE.Color(midHex);
  const tipCol = new THREE.Color(tipHex);
  const tmpCol = new THREE.Color();

  let vOff = 0;
  for (let b = 0; b < bladeCount; b++) {
    const angle = b * 2.39996 + Math.sin(b * 2.1) * 0.25;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const perpX = -sinA;
    const perpZ = cosA;

    const ringR = 0.02 + (b % 3) * 0.036;
    const h = THREE.MathUtils.lerp(heightMin, heightMax, ((b * 31) % 11) / 10);
    const lean = leanMax * (0.48 + ((b * 17) % 7) / 10);
    const droop = lean * 0.48;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const radial = ringR + lean * Math.pow(u, 1.38);
      const y = 0.01 + h * u - droop * Math.pow(u, 2.35);
      const hw = halfWidth * (1 - Math.pow(u, 1.45));
      const cx = cosA * radial;
      const cz = sinA * radial;

      if (u < 0.45) {
        tmpCol.copy(baseCol).lerp(midCol, u / 0.45);
      } else {
        tmpCol.copy(midCol).lerp(tipCol, (u - 0.45) / 0.55);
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

/**
 * Lightweight drooping golden rice panicle stalks for mature/ripening paddy terraces.
 */
function buildInstancedPanicleGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const stalkCount = 5;
  const colStem = new THREE.Color(0x88a43b);
  const colGold = new THREE.Color(0xebd25c);
  const tmpCol = new THREE.Color();

  let vOff = 0;
  for (let s = 0; s < stalkCount; s++) {
    const angle = (s / stalkCount) * Math.PI * 2 + 0.5;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const perpX = -sinA;
    const perpZ = cosA;

    const h = 0.82 + (s % 3) * 0.1;
    const reach = 0.34 + (s % 2) * 0.08;
    const segs = 4;

    for (let k = 0; k <= segs; k++) {
      const u = k / segs;
      const r = 0.035 + reach * Math.pow(u, 1.32);
      const y = 0.12 + h * Math.sin(u * Math.PI * 0.68) - 0.25 * Math.pow(Math.max(0, u - 0.55), 1.8);
      const hw = u > 0.54 ? 0.032 * (1 - (u - 0.54) * 1.45) : 0.01;

      tmpCol.copy(colStem).lerp(colGold, THREE.MathUtils.smoothstep(u, 0.4, 0.85));
      positions.push(cosA * r - perpX * hw, y, sinA * r - perpZ * hw);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      positions.push(cosA * r + perpX * hw, y, sinA * r + perpZ * hw);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);

      if (k < segs) {
        const r0 = vOff + k * 2;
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

/**
 * Adds zero-CPU-overhead GPU wind-wave animation to instanced rice blade/panicle materials
 * so sweeping breezes ripple organically across the curved Indonesian terraces.
 */
function attachRiceWindShader(
  mat: THREE.MeshStandardMaterial,
  windUniforms: SawahWindUniforms,
  cacheKey: string,
): void {
  mat.onBeforeCompile = (shader) => {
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
        float bendH = pow(clamp(transformed.y * 1.05, 0.0, 1.25), 1.65);
        float gustA = sin(uWindTime * 1.45 + instOrigin.x * 0.24 + instOrigin.z * 0.19);
        float gustB = cos(uWindTime * 2.35 - instOrigin.x * 0.42 + instOrigin.z * 0.31) * 0.35;
        float sway = (gustA + gustB) * 0.085 * uWindStrength * bendH;
        transformed.x += sway;
        transformed.z += sway * 0.55;`,
      );
  };
  mat.customProgramCacheKey = () => cacheKey;
}

/**
 * Builds an authentic Indonesian Coconut Palm frond crown geometry (11 gracefully arching
 * serrated/feathered pinnate fronds drooping organically outward).
 */
function buildCoconutPalmCrownGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const frondCount = 11;
  const stemCol = new THREE.Color(0x4e7a2b);
  const midCol = new THREE.Color(0x3f782b);
  const tipCol = new THREE.Color(0x6b9e3d);
  const tmpCol = new THREE.Color();

  let vOff = 0;
  for (let f = 0; f < frondCount; f++) {
    const azim = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.16;
    const tierPitch = f % 3 === 0 ? 0.38 : f % 3 === 1 ? 0.14 : -0.14;
    const len = 2.45 + (f % 3) * 0.36;
    const droop = 1.25 + (f % 2) * 0.35;
    const cosA = Math.cos(azim);
    const sinA = Math.sin(azim);
    const perpX = -sinA;
    const perpZ = cosA;

    const segs = 7;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const r = 0.08 + len * u;
      const y = tierPitch * r + Math.sin(u * Math.PI * 0.72) * 0.55 - droop * Math.pow(u, 2.05);
      // Feathered coconut frond width profile (widest near middle, tapering cleanly to base and tip)
      const feather = Math.sin(u * Math.PI) * (0.34 + 0.09 * Math.sin(u * Math.PI * 5.0));
      const vDroop = feather * 0.26; // leaflets droop slightly downward into an inverted-V cross section!

      if (u < 0.4) tmpCol.copy(stemCol).lerp(midCol, u / 0.4);
      else tmpCol.copy(midCol).lerp(tipCol, (u - 0.4) / 0.6);

      const cx = cosA * r;
      const cz = sinA * r;
      // 3-vertex V-rib cross section (left leaflet tip, center rachis, right leaflet tip)
      positions.push(cx - perpX * feather, y - vDroop, cz - perpZ * feather);
      colors.push(tmpCol.r * 0.88, tmpCol.g * 0.92, tmpCol.b * 0.86);

      positions.push(cx, y + 0.03, cz);
      colors.push(tmpCol.r * 1.08, tmpCol.g * 1.08, tmpCol.b * 1.02);

      positions.push(cx + perpX * feather, y - vDroop, cz + perpZ * feather);
      colors.push(tmpCol.r * 0.88, tmpCol.g * 0.92, tmpCol.b * 0.86);

      if (s < segs) {
        const r0 = vOff + s * 3;
        const r1 = r0 + 3;
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
      }
    }
    vOff += (segs + 1) * 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an authentic Indonesian Banana Plant (Pohon Pisang) broad paddle-leaf cluster.
 */
function buildBananaPlantGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const leafCount = 8;
  const colStem = new THREE.Color(0x56822d);
  const colLeaf = new THREE.Color(0x4c912d);
  const colTip = new THREE.Color(0x7db33c);
  const tmpCol = new THREE.Color();

  let vOff = 0;
  for (let l = 0; l < leafCount; l++) {
    const azim = l * 2.39996 + 0.35;
    const cosA = Math.cos(azim);
    const sinA = Math.sin(azim);
    const perpX = -sinA;
    const perpZ = cosA;

    const baseY = 1.15 + (l % 3) * 0.28;
    const len = 1.45 + (l % 3) * 0.26;
    const rise = 0.85 + (l % 2) * 0.32;
    const segs = 5;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const r = 0.1 + len * u;
      const y = baseY + rise * Math.sin(u * Math.PI * 0.65) - 0.72 * Math.pow(u, 2.2);
      // Iconic broad banana paddle blade silhouette
      const hw = u < 0.18 ? 0.04 + u * 0.7 : Math.sin(Math.min(1, (u - 0.12) / 0.88) * Math.PI) * 0.34;
      const crease = hw * 0.16;

      tmpCol.copy(colStem).lerp(u < 0.5 ? colLeaf : colTip, u);

      const cx = cosA * r;
      const cz = sinA * r;
      positions.push(cx - perpX * hw, y + crease, cz - perpZ * hw);
      colors.push(tmpCol.r * 0.92, tmpCol.g * 0.96, tmpCol.b * 0.9);
      positions.push(cx, y - crease * 0.4, cz);
      colors.push(tmpCol.r * 1.12, tmpCol.g * 1.12, tmpCol.b * 1.0);
      positions.push(cx + perpX * hw, y + crease, cz + perpZ * hw);
      colors.push(tmpCol.r * 0.92, tmpCol.g * 0.96, tmpCol.b * 0.9);

      if (s < segs) {
        const r0 = vOff + s * 3;
        const r1 = r0 + 3;
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
      }
    }
    vOff += (segs + 1) * 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one realistic atmospheric mountain ridge ring layer (3 distinct depth layers:
 * near tropical green foothills, mid hazy teal-green volcanic ridges, & far atmospheric blue peaks).
 */
function buildMountainLayerRing(opts: {
  innerR: number;
  outerR: number;
  baseHeight: number;
  peakHeight: number;
  seed: number;
  lowColorHex: number;
  midColorHex: number;
  highColorHex: number;
  segR: number;
  northEmphasis: number;
}): THREE.Mesh {
  const {
    innerR,
    outerR,
    baseHeight,
    peakHeight,
    seed,
    lowColorHex,
    midColorHex,
    highColorHex,
    segR,
    northEmphasis,
  } = opts;
  const segH = 9;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const lowCol = new THREE.Color(lowColorHex);
  const midCol = new THREE.Color(midColorHex);
  const highCol = new THREE.Color(highColorHex);
  const tmpCol = new THREE.Color();

  for (let ir = 0; ir <= segR; ir++) {
    const theta = (ir / segR) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Tallest dramatic Indonesian mountain peaks behind the northern/northwest/northeast terasering (-sinT > 0)
    const dirWeight = 0.62 + northEmphasis * THREE.MathUtils.clamp(-sinT * 0.82 - cosT * 0.24, -0.35, 1.15);

    // Natural multi-octave irregular mountain ridge profile (organic volcanic saddles & broad crests — never geometric cones!)
    const ridgeNoise =
      0.56 +
      0.28 * Math.sin(theta * 2.0 + seed) +
      0.24 * Math.cos(theta * 3.0 - seed * 1.4) +
      0.16 * Math.sin(theta * 5.0 + seed * 2.1) +
      0.09 * Math.cos(theta * 9.0 - seed * 0.7) +
      0.05 * Math.sin(theta * 14.0 + seed * 1.8);
    // Broad natural volcanic massif peak toward north-northwest
    const volcanoMask = Math.exp(-Math.pow(Math.atan2(Math.sin(theta + 1.82), Math.cos(theta + 1.82)) / 0.52, 2));
    const ridgeH = (baseHeight + peakHeight * Math.max(0.18, ridgeNoise) + volcanoMask * peakHeight * 0.42) * dirWeight;

    for (let ih = 0; ih <= segH; ih++) {
      const v = ih / segH;
      const radius = THREE.MathUtils.lerp(innerR, outerR, v);
      // Asymmetric natural mountain slope profile (steeper sunlit inner face, broad crest around v=0.52)
      const profile = Math.sin(Math.pow(v, 0.78) * Math.PI);
      const spurFold =
        (Math.sin(theta * 8.0 + v * 4.5 + seed) * 0.55 + Math.cos(theta * 13.0 - v * 3.2) * 0.3) *
        peakHeight *
        0.085 *
        profile;
      const y = -0.8 + profile * ridgeH + spurFold;

      positions.push(cosT * radius, y, sinT * radius);

      // Natural aerial perspective + sunlit/shaded ridge-fold relief
      const foldShade = 0.92 + 0.08 * Math.sin(theta * 8.0 + v * 4.5 + seed);
      if (v < 0.36) {
        tmpCol.copy(lowCol).lerp(midCol, v / 0.36);
      } else {
        tmpCol.copy(midCol).lerp(highCol, (v - 0.36) / 0.64);
      }
      tmpCol.multiplyScalar(foldShade);
      // Soft hazy lift near highest peaks
      tmpCol.lerp(highCol, THREE.MathUtils.clamp(y / (peakHeight * 1.9 + 8), 0, 0.42));

      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = segH + 1;
  for (let ir = 0; ir < segR; ir++) {
    for (let ih = 0; ih < segH; ih++) {
      const a = ir * stride + ih;
      const b = a + 1;
      const c = (ir + 1) * stride + ih;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.98,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Realistic Indonesian Coconut Palm (graceful leaning ringed trunk + drooping feathered fronds + coconuts).
 */
function createCoconutPalm(
  trunkGeo: THREE.BufferGeometry,
  crownGeo: THREE.BufferGeometry,
  coconutGeo: THREE.BufferGeometry,
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  coconutMat: THREE.Material,
  scale: number,
  rotY: number,
  leanTilt: number,
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const crown = new THREE.Mesh(crownGeo, frondMat);
  crown.position.set(0.68, 6.25, 0);
  crown.castShadow = true;
  g.add(crown);

  // Small cluster of 3 tropical coconuts tucked neatly beneath the palm fronds
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(coconutGeo, coconutMat);
    nut.position.set(0.68 + Math.cos(a) * 0.2, 5.95, Math.sin(a) * 0.2);
    g.add(nut);
  }

  g.scale.setScalar(scale);
  g.rotation.set(leanTilt * 0.22, rotY, leanTilt * 0.35);
  return g;
}

/**
 * Realistic Indonesian Bamboo Grove (slender arching pale-green culms + airy feathery foliage sprays).
 */
function createBambooGrove(
  culmGeo: THREE.BufferGeometry,
  leafSprayGeo: THREE.BufferGeometry,
  culmMat: THREE.Material,
  leafMat: THREE.Material,
  scale: number,
  seed: number,
): THREE.Group {
  const g = new THREE.Group();
  const rand = makeRand(Math.floor(seed * 997) + 17);
  const culmCount = 6;
  for (let c = 0; c < culmCount; c++) {
    const a = (c / culmCount) * Math.PI * 2 + rand() * 0.4;
    const r = 0.14 + rand() * 0.34;
    const hScale = 0.78 + rand() * 0.46;

    const stem = new THREE.Mesh(culmGeo, culmMat);
    stem.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    stem.rotation.set((rand() - 0.5) * 0.12, a, 0.08 + rand() * 0.14);
    stem.scale.set(1, hScale, 1);
    g.add(stem);

    const spray = new THREE.Mesh(leafSprayGeo, leafMat);
    spray.position.set(Math.cos(a) * (r + 0.52 * hScale), 3.9 * hScale, Math.sin(a) * (r + 0.52 * hScale));
    spray.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    spray.scale.setScalar(0.8 + rand() * 0.38);
    g.add(spray);
  }
  g.scale.setScalar(scale);
  return g;
}

/**
 * Lush Layered Tropical Canopy Tree (multi-branched trunk + organic asymmetric multi-tone foliage puffs).
 */
function createTropicalCanopyTree(
  trunkGeo: THREE.BufferGeometry,
  canopyGeo: THREE.BufferGeometry,
  trunkMat: THREE.Material,
  foliageMatSun: THREE.Material,
  foliageMatMid: THREE.Material,
  foliageMatShade: THREE.Material,
  scale: number,
  seed: number,
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.65;
  trunk.castShadow = true;
  g.add(trunk);

  const puffs: Array<[number, number, number, number, number, number, number]> = [
    [0.0, 3.65, 0.0, 2.25, 1.38, 2.1, 1],
    [1.35, 3.15, 0.68, 1.55, 1.02, 1.48, 2],
    [-1.28, 3.05, -0.52, 1.62, 1.05, 1.5, 2],
    [0.32, 4.45, -0.28, 1.52, 0.96, 1.44, 0],
    [-0.65, 4.1, 0.85, 1.35, 0.92, 1.3, 0],
    [0.95, 3.9, -0.95, 1.28, 0.88, 1.25, 1],
  ];
  const mats = [foliageMatSun, foliageMatMid, foliageMatShade];
  for (let i = 0; i < puffs.length; i++) {
    const [px, py, pz, sx, sy, sz, matIdx] = puffs[i];
    const m = new THREE.Mesh(canopyGeo, mats[matIdx]);
    m.position.set(px, py, pz);
    m.scale.set(sx, sy, sz);
    m.rotation.set(0.1 * i, seed + i * 1.17, -0.08 * i);
    m.castShadow = i < 3;
    m.receiveShadow = true;
    g.add(m);
  }
  g.scale.setScalar(scale);
  g.rotation.y = seed * 1.9;
  return g;
}

export function buildSawahBiomeLayer(opts: {
  maxAnisotropy: number;
  lowPower: boolean;
  staticObstacles: SawahObstacleRef[];
}): SawahBiomeRig {
  const { maxAnisotropy, lowPower, staticObstacles } = opts;
  const group = new THREE.Group();
  const rand = makeRand(91823);

  // 1. 360° Clear Indonesian Morning Sky Dome with soft drifting cumulus & cirrus clouds
  const { mesh: skyDome, uniforms: skyUniforms } = buildSawahMorningSkyDome();
  group.add(skyDome);

  // 2. Calm Shallow Flooded Paddy Terrace Water Plots (sky-reflecting terraced mirrors!)
  const { mesh: terraceWaterMesh, uniforms: terraceWaterUniforms } = buildTerracedPaddyWaterMesh(lowPower);
  group.add(terraceWaterMesh);

  // 3. Translucent Flowing Valley Irrigation Stream with feathered muddy edges & ripples
  const { waterMesh: streamWaterMesh, bumpMap: waterBumpMap } = buildIrrigationStreamMesh(lowPower);
  group.add(streamWaterMesh);

  // 4. Weathered Mossy River Boulders framing the stream banks & earthen terrace corners
  const rockMaps = getMossyRiverRockTextures(maxAnisotropy);
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: rockMaps?.map ?? null,
    bumpMap: rockMaps?.bumpMap ?? null,
    bumpScale: 0.055,
    roughness: 0.88,
    metalness: 0.02,
  });

  const aoTex = getAoDiscTexture();
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const aoGeo = new THREE.CircleGeometry(1, 12);
  aoGeo.rotateX(-Math.PI / 2);

  const boulderSpecs: Array<{ x: number; side: number; edgeBias: number; sx: number; sy: number; sz: number }> = [
    { x: -13.2, side: -1, edgeBias: 0.95, sx: 1.05, sy: 0.82, sz: 0.92 },
    { x: -8.6, side: 1, edgeBias: 0.88, sx: 0.86, sy: 0.66, sz: 0.78 },
    { x: -4.2, side: -1, edgeBias: 0.85, sx: 1.15, sy: 0.86, sz: 1.02 },
    { x: -1.4, side: 1, edgeBias: 0.78, sx: 0.72, sy: 0.56, sz: 0.68 },
    { x: 3.1, side: -1, edgeBias: 0.92, sx: 1.24, sy: 0.92, sz: 1.08 },
    { x: 6.4, side: 1, edgeBias: 0.84, sx: 0.84, sy: 0.62, sz: 0.76 },
    { x: 10.6, side: -1, edgeBias: 0.9, sx: 1.08, sy: 0.82, sz: 0.96 },
    { x: 13.8, side: 1, edgeBias: 0.92, sx: 0.94, sy: 0.7, sz: 0.84 },
    { x: -10.8, side: 1, edgeBias: 1.35, sx: 0.76, sy: 0.56, sz: 0.72 },
    { x: 9.2, side: -1, edgeBias: 1.25, sx: 0.96, sy: 0.74, sz: 0.86 },
  ];

  const boulderGeos = [
    buildMossyRiverRockGeo(11, lowPower ? 1 : 2),
    buildMossyRiverRockGeo(29, lowPower ? 1 : 2),
    buildMossyRiverRockGeo(47, lowPower ? 1 : 2),
  ];

  boulderSpecs.forEach((b, idx) => {
    const cz = sawahStreamCenterZ(b.x);
    const hw = sawahStreamHalfWidth(b.x);
    let bz = cz + b.side * hw * b.edgeBias;
    if (b.side > 0 && bz > -1.35) bz = -1.35;
    const by = groundHeightAt('sawah', b.x, bz);

    const mesh = new THREE.Mesh(boulderGeos[idx % boulderGeos.length], boulderMat);
    mesh.position.set(b.x, by + b.sy * 0.24, bz);
    mesh.scale.set(b.sx, b.sy, b.sz);
    mesh.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const ao = new THREE.Mesh(aoGeo, aoMat);
    ao.position.set(b.x, by + 0.03, bz);
    ao.scale.set(b.sx * 1.3, 1, b.sz * 1.3);
    group.add(ao);

    staticObstacles.push({ x: b.x, z: bz, radius: Math.max(b.sx, b.sz) * 0.92 });

    const companionCount = lowPower ? 1 : 2;
    for (let c = 0; c < companionCount; c++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.max(b.sx, b.sz) * (0.78 + rand() * 0.35);
      const cx = b.x + Math.cos(ang) * dist;
      const cz2 = Math.min(-1.25, bz + Math.sin(ang) * dist);
      const cy = groundHeightAt('sawah', cx, cz2);
      const cs = 0.28 + rand() * 0.24;
      const sub = new THREE.Mesh(boulderGeos[(idx + c + 1) % boulderGeos.length], boulderMat);
      sub.position.set(cx, cy + cs * 0.18, cz2);
      sub.scale.set(cs * 1.15, cs * 0.65, cs);
      sub.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
      sub.receiveShadow = true;
      group.add(sub);
    }
  });

  // 5. Instanced Smooth Wet Stream Pebbles & Cobbles lining shallow water edges & riverbed
  const pebbleCount = lowPower ? 58 : 96;
  const pebbleGeo = new THREE.DodecahedronGeometry(0.14, 1);
  pebbleGeo.scale(1.22, 0.56, 0.96);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.04,
  });
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  pebbleInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const pebblePalette = [0x6e7068, 0x5c5c54, 0x7b7565, 0x4f5a46, 0x868478, 0x566448];

  for (let i = 0; i < pebbleCount; i++) {
    const px = -20.5 + rand() * 41.0;
    const cz = sawahStreamCenterZ(px);
    const hw = sawahStreamHalfWidth(px);
    const onBank = rand() > 0.34;
    const side = rand() > 0.5 ? 1 : -1;
    const pz = onBank
      ? cz + side * hw * (0.72 + rand() * 0.42)
      : cz + (rand() - 0.5) * hw * 1.45;
    const py = groundHeightAt('sawah', px, pz);
    const s = 0.55 + rand() * 1.25;

    dummy.position.set(px, py + 0.03 * s, pz);
    dummy.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
    dummy.scale.set(s * (0.9 + rand() * 0.4), s * (0.65 + rand() * 0.4), s * (0.85 + rand() * 0.35));
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);

    col.setHex(pebblePalette[i % pebblePalette.length]);
    col.offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.08);
    pebbleInst.setColorAt(i, col);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  group.add(pebbleInst);

  // 6. Lush Pinnate Indonesian Waterside Ferns (Pakis Sawah) tucked along humid stream banks & stones
  const fernCount = lowPower ? 10 : 16;
  for (let i = 0; i < fernCount; i++) {
    const fx = -15.5 + (i / (fernCount - 1)) * 31.0 + (rand() - 0.5) * 1.4;
    const cz = sawahStreamCenterZ(fx);
    const hw = sawahStreamHalfWidth(fx);
    const side = i % 2 === 0 ? -1 : 1;
    let fz = cz + side * (hw + 0.35 + rand() * 0.72);
    if (side > 0 && fz > -1.35) fz = -1.35 - rand() * 0.35;
    const fy = groundHeightAt('sawah', fx, fz);
    const fern = createPaddyFern(0.86 + rand() * 0.44, i + 3);
    fern.position.set(fx, fy - 0.02, fz);
    group.add(fern);
  }

  // 7. Instanced Stream-Bank Sedges & Reeds swaying softly along both banks
  const riceWindUniforms: SawahWindUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };

  const reedCount = lowPower ? 86 : 148;
  const reedGeo = buildInstancedBladeTuftGeo(10, 0.46, 0.9, 0.32, 0.021, 0x1e4a1f, 0x3b7d2c, 0x70a83c);
  const reedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  attachRiceWindShader(reedMat, riceWindUniforms, 'sawah_reed_wind_v1');
  const bankReedMesh = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  const reedPalette = [0xcbe5b0, 0xd8edc0, 0xbad99f, 0xe2eeaa, 0xc3dfa6];

  for (let i = 0; i < reedCount; i++) {
    const rx = -22.0 + rand() * 44.0;
    const cz = sawahStreamCenterZ(rx);
    const hw = sawahStreamHalfWidth(rx);
    const side = i % 2 === 0 ? -1 : 1;
    let rz = cz + side * (hw * (0.86 + rand() * 0.42) + 0.12);
    if (side > 0 && rz > -1.15) rz = -1.15 - rand() * 0.45;
    const ry = groundHeightAt('sawah', rx, rz);
    const s = 0.7 + rand() * 0.64;

    dummy.position.set(rx, ry - 0.03, rz);
    dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
    dummy.scale.set(s, s * (0.85 + rand() * 0.42), s);
    dummy.updateMatrix();
    bankReedMesh.setMatrixAt(i, dummy.matrix);

    col.setHex(reedPalette[i % reedPalette.length]);
    bankReedMesh.setColorAt(i, col);
  }
  bankReedMesh.instanceMatrix.needsUpdate = true;
  if (bankReedMesh.instanceColor) bankReedMesh.instanceColor.needsUpdate = true;
  group.add(bankReedMesh);

  // 8. ORGANIC CONTOUR-ROW INSTANCED TERRACED RICE PADDIES (Padi Sawah Terasering)
  // Farmer-planted curved rows strictly inside planted terrace beds, alternating fresh young emerald,
  // deep lush paddy green, and golden-green ripening terraces, leaving mirror-water plots & bunds clean!
  interface RiceSpot {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    rotY: number;
    variant: 'young' | 'lush' | 'ripening' | 'seedling';
  }
  const riceSpots: RiceSpot[] = [];
  const rowStepX = lowPower ? 1.52 : 1.06;
  const rowStepZ = lowPower ? 1.38 : 0.98;
  const maxRiceCount = lowPower ? 480 : 1080;

  for (let z = -25.5; z <= 14.5 && riceSpots.length < maxRiceCount; z += rowStepZ) {
    for (let x = -23.5; x <= 23.5 && riceSpots.length < maxRiceCount; x += rowStepX) {
      // Subtle organic jitter so contour rows look hand-planted by farmers, never mechanical grid dots
      const jx = x + (rand() - 0.5) * rowStepX * 0.34;
      const jz = z + (rand() - 0.5) * rowStepZ * 0.28;
      const distR = Math.hypot(jx, jz);
      if (distR > 26.8) continue;

      // Keep foreground default-camera sightline & central open animal observation pad readable
      if (jx > 8.5 && jz > 8.5 && Math.hypot(jx - 13.5, jz - 15.2) < 5.2) continue;

      const s = getSawahTerraceSample(jx, jz);
      if (s.isStream > 0.04) continue;
      if (s.isBund > 0.3 || s.isRiser > 0.3) continue;
      if (s.plotVariant === 'wet_soil') continue;

      if (s.plotVariant === 'water') {
        // Only rare sparse newly-transplanted young green seedlings peeking neatly in shallow paddy water
        if (rand() > 0.26) continue;
        riceSpots.push({
          x: jx,
          y: s.height - 0.02,
          z: jz,
          sx: 0.52 + rand() * 0.16,
          sy: 0.44 + rand() * 0.16,
          rotY: s.contourAngle + (rand() - 0.5) * 0.5,
          variant: 'seedling',
        });
        continue;
      }

      // Slightly sparser in foreground south arena so tikus, katak, & ular stand out cleanly between rows!
      if (jz > -0.5 && jz < 11.5 && Math.abs(jx) < 10.5 && rand() > 0.58) continue;

      if (s.plotVariant === 'young_paddy') {
        riceSpots.push({
          x: jx,
          y: s.height - 0.02,
          z: jz,
          sx: 0.72 + rand() * 0.22,
          sy: 0.62 + rand() * 0.22,
          rotY: s.contourAngle + (rand() - 0.5) * 0.45,
          variant: 'young',
        });
      } else if (s.plotVariant === 'ripening_paddy') {
        riceSpots.push({
          x: jx,
          y: s.height - 0.02,
          z: jz,
          sx: 0.88 + rand() * 0.28,
          sy: 0.92 + rand() * 0.28,
          rotY: s.contourAngle + (rand() - 0.5) * 0.45,
          variant: 'ripening',
        });
      } else {
        riceSpots.push({
          x: jx,
          y: s.height - 0.02,
          z: jz,
          sx: 0.82 + rand() * 0.28,
          sy: 0.82 + rand() * 0.32,
          rotY: s.contourAngle + (rand() - 0.5) * 0.45,
          variant: 'lush',
        });
      }
    }
  }

  const bgBladeGeo = buildInstancedBladeTuftGeo(13, 0.56, 1.04, 0.36, 0.021, 0x224d18, 0x458626, 0x7ab436);
  const bgBladeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  attachRiceWindShader(bgBladeMat, riceWindUniforms, 'sawah_rice_blade_wind_v2');

  const bgPanicleGeo = buildInstancedPanicleGeo();
  const bgPanicleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.66,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  attachRiceWindShader(bgPanicleMat, riceWindUniforms, 'sawah_rice_panicle_wind_v2');

  const bgCount = Math.max(1, riceSpots.length);
  const bgRiceBladeMesh = new THREE.InstancedMesh(bgBladeGeo, bgBladeMat, bgCount);
  bgRiceBladeMesh.receiveShadow = true;

  const panicleIndices: number[] = [];
  for (let i = 0; i < riceSpots.length; i++) {
    const v = riceSpots[i].variant;
    if (v === 'ripening' || (v === 'lush' && i % 3 === 0)) {
      panicleIndices.push(i);
    }
  }
  const bgRicePanicleMesh = new THREE.InstancedMesh(bgPanicleGeo, bgPanicleMat, Math.max(1, panicleIndices.length));

  const bladeTint = new THREE.Color();
  const panicleTint = new THREE.Color();
  let pCursor = 0;

  for (let i = 0; i < riceSpots.length; i++) {
    const sp = riceSpots[i];
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.rotation.set(0, sp.rotY, 0);
    dummy.scale.set(sp.sx, sp.sy, sp.sx);
    dummy.updateMatrix();
    bgRiceBladeMesh.setMatrixAt(i, dummy.matrix);

    if (sp.variant === 'seedling') {
      bladeTint.setHex(0xb8ee8a);
    } else if (sp.variant === 'young') {
      bladeTint.setHex(0xc9f29b);
    } else if (sp.variant === 'ripening') {
      bladeTint.setHex(0xe5e69a);
    } else {
      bladeTint.setHex(0xbfdf9f);
    }
    bladeTint.offsetHSL((rand() - 0.5) * 0.018, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.07);
    bgRiceBladeMesh.setColorAt(i, bladeTint);

    if (sp.variant === 'ripening' || (sp.variant === 'lush' && i % 3 === 0)) {
      bgRicePanicleMesh.setMatrixAt(pCursor, dummy.matrix);
      panicleTint.setHex(sp.variant === 'ripening' ? 0xfce17a : 0xd2e48c);
      panicleTint.offsetHSL((rand() - 0.5) * 0.015, 0, (rand() - 0.5) * 0.06);
      bgRicePanicleMesh.setColorAt(pCursor, panicleTint);
      pCursor++;
    }
  }
  bgRiceBladeMesh.instanceMatrix.needsUpdate = true;
  if (bgRiceBladeMesh.instanceColor) bgRiceBladeMesh.instanceColor.needsUpdate = true;
  bgRicePanicleMesh.count = pCursor;
  bgRicePanicleMesh.instanceMatrix.needsUpdate = true;
  if (bgRicePanicleMesh.instanceColor) bgRicePanicleMesh.instanceColor.needsUpdate = true;
  group.add(bgRiceBladeMesh);
  group.add(bgRicePanicleMesh);

  // 9. INSTANCED PEMATANG BUND GRASS TUFTS, MOSSY EDGE VEGETATION & WILDFLOWERS
  // Strictly hugs the curved 3D earthen pematang rims & grassy terrace risers!
  const bundGrassSpots: Array<{ x: number; y: number; z: number; s: number; isRiser: boolean }> = [];
  const targetBundGrass = lowPower ? 140 : 280;
  for (let attempt = 0; attempt < targetBundGrass * 9 && bundGrassSpots.length < targetBundGrass; attempt++) {
    const gx = -23.0 + rand() * 46.0;
    const gz = -24.5 + rand() * 38.5;
    if (Math.hypot(gx, gz) > 26.5) continue;
    const s = getSawahTerraceSample(gx, gz);
    if (s.isStream > 0.08) continue;
    if (s.isBund < 0.38 && s.isRiser < 0.42) continue;
    bundGrassSpots.push({
      x: gx,
      y: s.height,
      z: gz,
      s: 0.65 + rand() * 0.72,
      isRiser: s.isRiser > s.isBund,
    });
  }

  const grassGeo = buildInstancedBladeTuftGeo(7, 0.16, 0.34, 0.15, 0.017, 0x29541d, 0x4b852b, 0x7cb03e);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachRiceWindShader(grassMat, riceWindUniforms, 'sawah_bund_grass_wind_v1');
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, Math.max(1, bundGrassSpots.length));

  const flowerCount = lowPower ? 36 : 68;
  const flowerGeo = new THREE.OctahedronGeometry(0.052, 0);
  flowerGeo.scale(1.15, 0.55, 1.15);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.64,
    metalness: 0.02,
  });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const flowerPalette = [0xfffbeb, 0xfef08a, 0xfde047, 0xfef3c7, 0xfbcfe8];

  let placedFlowers = 0;
  for (let i = 0; i < bundGrassSpots.length; i++) {
    const sp = bundGrassSpots[i];
    dummy.position.set(sp.x, sp.y - 0.02, sp.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sp.s, sp.s * (sp.isRiser ? 1.1 : 0.85), sp.s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);

    col.setHex(sp.isRiser ? 0xbbe09e : i % 3 === 0 ? 0xd9ecaa : 0xc9e5ae);
    grassInst.setColorAt(i, col);

    if (placedFlowers < flowerCount && !sp.isRiser && i % 3 === 0) {
      dummy.position.set(sp.x + (rand() - 0.5) * 0.22, sp.y + 0.19 * sp.s, sp.z + (rand() - 0.5) * 0.22);
      dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      dummy.scale.setScalar(0.8 + rand() * 0.62);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(placedFlowers, dummy.matrix);
      col.setHex(flowerPalette[placedFlowers % flowerPalette.length]);
      flowerInst.setColorAt(placedFlowers, col);
      placedFlowers++;
    }
  }
  grassInst.count = bundGrassSpots.length;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  flowerInst.count = placedFlowers;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  group.add(grassInst);
  group.add(flowerInst);

  // 10. INDONESIAN TROPICAL VEGETATION (Coconut Palms, Banana Clumps, Bamboo Groves, & Lush Canopy Trees)
  // Shared lightweight geometries & materials for crisp draw-call efficiency across desktop & mobile
  const palmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.14, 2.0, 0.04),
    new THREE.Vector3(0.42, 4.15, -0.02),
    new THREE.Vector3(0.68, 6.25, 0),
  ]);
  const palmTrunkGeo = new THREE.TubeGeometry(palmCurve, 9, 0.16, 7, false);
  const palmCrownGeo = buildCoconutPalmCrownGeo();
  const coconutGeo = new THREE.SphereGeometry(0.13, 6, 5);
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x735b44, roughness: 0.92, metalness: 0.0 });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    color: 0xdff0ca,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const coconutMat = new THREE.MeshStandardMaterial({ color: 0x5c4223, roughness: 0.85, metalness: 0.02 });

  const bananaStemGeo = new THREE.CylinderGeometry(0.11, 0.18, 1.55, 6);
  const bananaLeafGeo = buildBananaPlantGeo();
  const bananaStemMat = new THREE.MeshStandardMaterial({ color: 0x5d7a36, roughness: 0.84, metalness: 0.0 });
  const bananaLeafMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4c8,
    vertexColors: true,
    roughness: 0.64,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const bambooCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.12, 1.6, 0),
    new THREE.Vector3(0.32, 3.1, 0),
    new THREE.Vector3(0.62, 4.4, 0),
  ]);
  const bambooCulmGeo = new THREE.TubeGeometry(bambooCurve, 7, 0.055, 5, false);
  const bambooLeafSprayGeo = buildInstancedBladeTuftGeo(9, 0.35, 0.72, 0.95, 0.065, 0x386e28, 0x579236, 0x82b84a);
  const bambooCulmMat = new THREE.MeshStandardMaterial({ color: 0x789844, roughness: 0.68, metalness: 0.02 });
  const bambooLeafMat = new THREE.MeshStandardMaterial({
    color: 0xdaf0bc,
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const canopyTrunkGeo = new THREE.CylinderGeometry(0.2, 0.38, 3.3, 6);
  const canopyPuffGeo = new THREE.IcosahedronGeometry(1.0, 1);
  const canopyTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.92, metalness: 0.0 });
  const canopySunMat = new THREE.MeshStandardMaterial({ color: 0x5b923b, roughness: 0.8, metalness: 0.0 });
  const canopyMidMat = new THREE.MeshStandardMaterial({ color: 0x417431, roughness: 0.84, metalness: 0.0 });
  const canopyShadeMat = new THREE.MeshStandardMaterial({ color: 0x2c5626, roughness: 0.88, metalness: 0.0 });

  // Curated scenic Coconut Palms perched organically along upper terraces, ridge flanks & valley edges
  // (framed like Tegallalang/Jatiluwih without ever blocking foreground camera or animal loops!)
  const heroPalmSpots: Array<[number, number, number]> = [
    [-16.5, -13.5, 1.15],
    [-12.2, -19.8, 1.28],
    [-4.5, -23.5, 1.22],
    [5.8, -22.8, 1.32],
    [13.4, -17.2, 1.18],
    [18.8, -9.8, 1.08],
    [-20.5, -3.5, 1.14],
    [-17.8, 8.8, 1.05],
    [20.2, 5.2, 1.12],
    [-1.2, -26.5, 1.35],
    [16.5, -23.2, 1.25],
    [-19.2, -19.5, 1.22],
  ];
  heroPalmSpots.forEach(([px, pz, ps], idx) => {
    if (lowPower && idx % 3 === 2) return;
    const py = groundHeightAt('sawah', px, pz);
    const palm = createCoconutPalm(
      palmTrunkGeo,
      palmCrownGeo,
      coconutGeo,
      palmTrunkMat,
      palmFrondMat,
      coconutMat,
      ps * (0.94 + rand() * 0.16),
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.4,
    );
    palm.position.set(px, py - 0.12, pz);
    group.add(palm);
  });

  // Tropical Banana Clumps nestled near damp stream corners & humid terrace flanks
  const bananaSpots: Array<[number, number, number]> = [
    [-15.2, -7.8, 1.05],
    [-11.8, -9.2, 0.92],
    [14.8, -8.5, 1.08],
    [17.2, -4.6, 0.96],
    [-16.8, 3.2, 1.02],
    [16.2, 9.5, 0.95],
    [-7.8, -16.8, 1.0],
    [9.4, -18.2, 1.04],
  ];
  bananaSpots.forEach(([bx, bz, bs], idx) => {
    if (lowPower && idx % 2 === 1) return;
    const by = groundHeightAt('sawah', bx, bz);
    const clump = new THREE.Group();
    const subCount = 2;
    for (let s = 0; s < subCount; s++) {
      const sub = new THREE.Group();
      const stem = new THREE.Mesh(bananaStemGeo, bananaStemMat);
      stem.position.y = 0.72;
      sub.add(stem);
      const leaves = new THREE.Mesh(bananaLeafGeo, bananaLeafMat);
      sub.add(leaves);
      sub.position.set(s * 0.65 - 0.3, 0, (s - 0.5) * 0.45);
      sub.rotation.y = rand() * Math.PI * 2;
      sub.scale.setScalar(s === 0 ? 1.0 : 0.78);
      clump.add(sub);
    }
    clump.position.set(bx, by - 0.08, bz);
    clump.scale.setScalar(bs);
    group.add(clump);
  });

  // Indonesian Bamboo Groves framing valley edges & stream bends
  const bambooSpots: Array<[number, number, number]> = [
    [-19.5, -10.5, 1.12],
    [19.8, -12.5, 1.18],
    [-16.2, -22.2, 1.24],
    [10.8, -24.5, 1.2],
    [-21.2, 6.5, 1.08],
  ];
  bambooSpots.forEach(([bx, bz, bs], idx) => {
    if (lowPower && idx % 2 === 1) return;
    const by = groundHeightAt('sawah', bx, bz);
    const grove = createBambooGrove(bambooCulmGeo, bambooLeafSprayGeo, bambooCulmMat, bambooLeafMat, bs, idx + 2.3);
    grove.position.set(bx, by - 0.1, bz);
    group.add(grove);
  });

  // Outer 360° Tropical Countryside Treeline (palms + lush multi-tone canopy trees dotting foothills)
  const outerTreeTotal = lowPower ? 24 : 38;
  for (let i = 0; i < outerTreeTotal; i++) {
    const angle = (i / outerTreeTotal) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    // Keep foreground camera arrival sector (southeast ~ +0.84 rad) unobstructed
    const camAngleDiff = Math.abs(Math.atan2(Math.sin(angle - 0.84), Math.cos(angle - 0.84)));
    if (camAngleDiff < 0.34) continue;

    const dist = 25.5 + (i % 4) * 3.8 + rand() * 3.2;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const ty = groundHeightAt('sawah', tx, tz);

    if (i % 3 === 0) {
      const palm = createCoconutPalm(
        palmTrunkGeo,
        palmCrownGeo,
        coconutGeo,
        palmTrunkMat,
        palmFrondMat,
        coconutMat,
        1.02 + rand() * 0.45,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.36,
      );
      palm.position.set(tx, ty - 0.18, tz);
      group.add(palm);
    } else {
      const tree = createTropicalCanopyTree(
        canopyTrunkGeo,
        canopyPuffGeo,
        canopyTrunkMat,
        canopySunMat,
        canopyMidMat,
        canopyShadeMat,
        1.05 + rand() * 0.62,
        i * 1.73,
      );
      tree.position.set(tx, ty - 0.18, tz);
      group.add(tree);
    }
  }

  // 11. 3-LAYER ATMOSPHERIC MISTY TROPICAL MOUNTAINS (Near Foothills -> Mid Ridges -> Far Blue Peaks)
  const nearHills = buildMountainLayerRing({
    innerR: 36,
    outerR: 60,
    baseHeight: 3.4,
    peakHeight: 5.4,
    seed: 0.7,
    lowColorHex: 0x3b622f,
    midColorHex: 0x4f7842,
    highColorHex: 0x6f9478,
    segR: lowPower ? 48 : 76,
    northEmphasis: 0.48,
  });
  group.add(nearHills);

  const midMountains = buildMountainLayerRing({
    innerR: 56,
    outerR: 88,
    baseHeight: 6.2,
    peakHeight: 11.5,
    seed: 2.4,
    lowColorHex: 0x52786c,
    midColorHex: 0x6d9398,
    highColorHex: 0x99b8c2,
    segR: lowPower ? 52 : 84,
    northEmphasis: 0.62,
  });
  group.add(midMountains);

  const farMountains = buildMountainLayerRing({
    innerR: 82,
    outerR: 116,
    baseHeight: 9.5,
    peakHeight: 16.5,
    seed: 4.9,
    lowColorHex: 0x82a7b8,
    midColorHex: 0xa2c1d1,
    highColorHex: 0xc8dde8,
    segR: lowPower ? 48 : 72,
    northEmphasis: 0.72,
  });
  group.add(farMountains);

  // Soft translucent morning valley mist ribbons hugging the foot of the hills
  const valleyMistGroup = new THREE.Group();
  const mistTex = getValleyMistTexture();
  if (mistTex) {
    const mistMat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: 0xeaf4f8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mistRibbonCount = lowPower ? 6 : 10;
    const mistPlaneGeo = new THREE.PlaneGeometry(34, 7.5);
    for (let m = 0; m < mistRibbonCount; m++) {
      const ang = -Math.PI * 0.92 + (m / (mistRibbonCount - 1)) * Math.PI * 1.15;
      const rad = 38 + (m % 3) * 11.5;
      const ribbon = new THREE.Mesh(mistPlaneGeo, mistMat);
      ribbon.position.set(Math.cos(ang) * rad, 3.2 + (m % 3) * 1.65, Math.sin(ang) * rad);
      ribbon.lookAt(0, ribbon.position.y, 0);
      valleyMistGroup.add(ribbon);
    }
  }
  group.add(valleyMistGroup);

  // 12. Subtle Morning Dew / Sunlit Air Motes drifting gently above the rice terraces
  const moteCount = lowPower ? 28 : 54;
  const moteBasePos = new Float32Array(moteCount * 3);
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);

  for (let i = 0; i < moteCount; i++) {
    const mx = (rand() - 0.5) * 32;
    const mz = (rand() - 0.5) * 30 - 3;
    const my = groundHeightAt('sawah', mx, mz) + 0.65 + rand() * 3.4;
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
    color: 0xfff8dc,
    size: lowPower ? 0.08 : 0.07,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const morningMotes = new THREE.Points(moteGeo, moteMat);
  group.add(morningMotes);

  return {
    group,
    streamWaterMesh,
    terraceWaterMesh,
    terraceWaterUniforms,
    waterBumpMap,
    bankReedMesh,
    bgRiceBladeMesh,
    bgRicePanicleMesh,
    riceWindUniforms,
    valleyMistGroup,
    morningMotes,
    moteBasePos,
    moteSeeds,
    skyUniforms,
  };
}

// Reusable scratch colors for zero-GC per-frame sky & water synchronization
const _sawahZenithTarget = new THREE.Color();
const _sawahMidTarget = new THREE.Color();
const _sawahHorizonTarget = new THREE.Color();
const _sawahSunTarget = new THREE.Color();
const _sawahTargetColor = new THREE.Color();

export function updateSawahBiome(
  rig: SawahBiomeRig,
  t: number,
  dt: number,
  sunDir: THREE.Vector3,
  timeOfDay: TimeOfDay,
  disturbance: DisturbanceMode,
): void {
  const stressed = disturbance === 'produsen_rusak';
  const noConsumer1 = disturbance === 'konsumen_hilang';
  const noPredator1 = disturbance === 'predator_menengah_turun';

  const u = rig.skyUniforms;
  u.uTime.value = t;
  u.uSunDir.value.copy(sunDir);

  if (stressed) {
    _sawahZenithTarget.setHex(0x7e7665);
    _sawahMidTarget.setHex(0xaa9c84);
    _sawahHorizonTarget.setHex(0xd4c2a2);
    _sawahSunTarget.setHex(0xf6d8a8);
  } else if (timeOfDay === 'sore') {
    _sawahZenithTarget.setHex(0x2e64a8);
    _sawahMidTarget.setHex(0x7caad4);
    _sawahHorizonTarget.setHex(0xecd1ad);
    _sawahSunTarget.setHex(0xffd291);
  } else if (timeOfDay === 'siang') {
    _sawahZenithTarget.setHex(0x2269c0);
    _sawahMidTarget.setHex(0x69b0e4);
    _sawahHorizonTarget.setHex(0xd8eaf4);
    _sawahSunTarget.setHex(0xfff9e6);
  } else {
    // Crisp, bright Indonesian morning countryside sky (pagi)
    _sawahZenithTarget.setHex(0x286ec2);
    _sawahMidTarget.setHex(0x74b4e6);
    _sawahHorizonTarget.setHex(0xdcebf2);
    _sawahSunTarget.setHex(0xfff5d8);
  }

  const alpha = 1 - Math.exp(-3.0 * dt);
  u.uZenithColor.value.lerp(_sawahZenithTarget, alpha);
  u.uMidSkyColor.value.lerp(_sawahMidTarget, alpha);
  u.uHorizonColor.value.lerp(_sawahHorizonTarget, alpha);
  u.uSunColor.value.lerp(_sawahSunTarget, alpha);
  u.uCloudCoverage.value = THREE.MathUtils.damp(
    u.uCloudCoverage.value,
    stressed ? 0.56 : timeOfDay === 'siang' ? 0.38 : 0.46,
    2.5,
    dt,
  );

  // Sync reflective flooded paddy terrace water with live sky, sun, & drought state
  const wu = rig.terraceWaterUniforms;
  wu.uTime.value = t;
  wu.uSunDir.value.copy(sunDir);
  wu.uSkyColor.value.copy(u.uMidSkyColor.value);
  wu.uHorizonColor.value.copy(u.uHorizonColor.value);
  wu.uSunColor.value.copy(u.uSunColor.value);
  rig.terraceWaterMesh.position.y = THREE.MathUtils.damp(
    rig.terraceWaterMesh.position.y,
    stressed ? -0.14 : 0,
    2.0,
    dt,
  );
  rig.terraceWaterMesh.visible = rig.terraceWaterMesh.position.y > -0.12;

  // Slow continuous irrigation stream ripple flow
  if (rig.waterBumpMap) {
    rig.waterBumpMap.offset.x = (t * (stressed ? 0.015 : 0.055)) % 1;
    rig.waterBumpMap.offset.y = Math.sin(t * 0.24) * 0.08;
  }
  const targetWaterY = (stressed ? -0.32 : 0) + Math.sin(t * 1.15) * 0.008;
  rig.streamWaterMesh.position.y = THREE.MathUtils.damp(rig.streamWaterMesh.position.y, targetWaterY, 2.2, dt);

  // GPU wind wave rippling organically across all terraced rice clumps & pematang grasses
  rig.riceWindUniforms.uWindTime.value = t;
  rig.riceWindUniforms.uWindStrength.value = THREE.MathUtils.damp(
    rig.riceWindUniforms.uWindStrength.value,
    stressed ? 0.35 : noConsumer1 ? 1.35 : 1.0,
    2.2,
    dt,
  );

  // Terraced rice & stream-bank reeds respond dynamically to ecological balance modes
  const targetBgScaleY = stressed ? 0.16 : noConsumer1 ? 1.28 : noPredator1 ? 0.42 : 1.0;
  const nextBgY = THREE.MathUtils.damp(rig.bgRiceBladeMesh.scale.y, targetBgScaleY, noPredator1 ? 3.8 : 2.4, dt);
  rig.bgRiceBladeMesh.scale.set(1, nextBgY, 1);
  rig.bgRicePanicleMesh.scale.set(1, nextBgY, 1);

  // Smoothly shift terraced rice foliage from lush green to parched brown-gold during rat plague (gagal panen) or drought
  const bgBladeMat = rig.bgRiceBladeMesh.material as THREE.MeshStandardMaterial;
  const bgPanicleMat = rig.bgRicePanicleMesh.material as THREE.MeshStandardMaterial;
  const targetBladeHex = stressed ? 0x9c824e : noPredator1 ? 0xb58e49 : 0xffffff;
  const targetPanicleHex = stressed ? 0x8f7443 : noPredator1 ? 0x9e7a3b : 0xffffff;
  const colAlpha = 1 - Math.exp(-(noPredator1 ? 3.6 : 2.6) * dt);
  _sawahTargetColor.setHex(targetBladeHex);
  bgBladeMat.color.lerp(_sawahTargetColor, colAlpha);
  _sawahTargetColor.setHex(targetPanicleHex);
  bgPanicleMat.color.lerp(_sawahTargetColor, colAlpha);

  rig.bankReedMesh.scale.set(
    1,
    THREE.MathUtils.damp(rig.bankReedMesh.scale.y, stressed ? 0.25 : noConsumer1 ? 1.24 : 1.0, 2.4, dt),
    1,
  );

  // Gentle drift of morning valley mist along mountain foothills
  rig.valleyMistGroup.rotation.y = Math.sin(t * 0.035) * 0.04;

  // Lazy morning air motes drifting softly in the breeze
  const posAttr = rig.morningMotes.geometry.attributes.position as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const base = rig.moteBasePos;
  const seeds = rig.moteSeeds;
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    const i3 = i * 3;
    arr[i3] = base[i3] + Math.sin(t * 0.35 + s) * 0.65;
    arr[i3 + 1] = base[i3 + 1] + Math.sin(t * 0.55 + s * 1.7) * 0.28;
    arr[i3 + 2] = base[i3 + 2] + Math.cos(t * 0.3 + s * 1.2) * 0.55;
  }
  posAttr.needsUpdate = true;
}
