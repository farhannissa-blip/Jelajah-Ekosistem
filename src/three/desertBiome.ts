import * as THREE from 'three';
import { groundHeightAt } from './terrain';
import { createAgavePlant, createJoshuaTree } from './models/flora';

export interface DesertObstacleRef {
  x: number;
  z: number;
  radius: number;
}

export interface DesertSkyUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uZenithColor: { value: THREE.Color };
  uMidSkyColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  uCloudDensity: { value: number };
}

export interface DesertBiomeRig {
  group: THREE.Group;
  oasisWaterMesh: THREE.Mesh;
  waterBumpMap: THREE.CanvasTexture | null;
  scrubMesh: THREE.InstancedMesh;
  woodyShrubMesh: THREE.InstancedMesh;
  reedMesh: THREE.InstancedMesh;
  sandMotes: THREE.Points;
  moteBasePos: Float32Array;
  moteSeeds: Float32Array;
  skyUniforms: DesertSkyUniforms;
}

function makeRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let cachedSandstoneMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedLimestoneMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedCrackedEarthMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedOasisRippleMap: THREE.CanvasTexture | null = null;
let cachedRockAoTex: THREE.CanvasTexture | null = null;

function getSandstoneTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (cachedSandstoneMaps) return cachedSandstoneMaps;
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

  const rand = makeRand(6621);
  ctx.fillStyle = '#b18155';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal stratified sedimentary sandstone bands + erosion bedding seams
  const strataPalette = ['#c89e71', '#b48256', '#9a6842', '#d2ad82', '#8c5d3c', '#bc8e64', '#a88464'];
  let y = 0;
  while (y < size) {
    const bandH = 5 + rand() * 17;
    const tone = strataPalette[Math.floor(rand() * strataPalette.length)];
    ctx.fillStyle = tone;
    ctx.globalAlpha = 0.74;
    ctx.fillRect(0, y, size, bandH);

    // Subtle sedimentary crevice line
    ctx.fillStyle = '#4e321e';
    ctx.globalAlpha = 0.38;
    ctx.fillRect(0, y, size, 1.6);

    bCtx.fillStyle = rand() > 0.5 ? '#aeaeae' : '#525252';
    bCtx.globalAlpha = 0.58;
    bCtx.fillRect(0, y, size, bandH);
    bCtx.fillStyle = '#242424';
    bCtx.globalAlpha = 0.74;
    bCtx.fillRect(0, y, size, 2.2);

    y += bandH;
  }

  // Vertical weathering fractures & desert varnish streaks
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  for (let i = 0; i < 32; i++) {
    const fx = rand() * size;
    const fy = rand() * size;
    const fh = 18 + rand() * 76;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(64, 42, 26, 0.34)' : 'rgba(92, 66, 46, 0.26)';
    ctx.lineWidth = 1.1 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + (rand() - 0.5) * 10, fy + fh);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(28, 28, 28, 0.65)';
    bCtx.lineWidth = 1.7;
    bCtx.beginPath();
    bCtx.moveTo(fx, fy);
    bCtx.lineTo(fx + (rand() - 0.5) * 10, fy + fh);
    bCtx.stroke();
  }

  // Coarse gritty mineral texture
  for (let i = 0; i < 2800; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(232, 204, 166, 0.26)' : 'rgba(72, 46, 26, 0.25)';
    ctx.fillRect(gx, gy, 1.6, 1.6);
    bCtx.fillStyle = light ? 'rgba(218, 218, 218, 0.32)' : 'rgba(46, 46, 46, 0.32)';
    bCtx.fillRect(gx, gy, 1.6, 1.6);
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

  cachedSandstoneMaps = { map, bumpMap };
  return cachedSandstoneMaps;
}

function getLimestoneTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (cachedLimestoneMaps) return cachedLimestoneMaps;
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

  const rand = makeRand(8129);
  ctx.fillStyle = '#a49480';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, size, size);

  // Weathered warm-gray & desert limestone mottled patina
  const tones = ['#b5a590', '#968775', '#877867', '#c2b29c', '#7a6c5d', '#a99378'];
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 10 + rand() * 36;
    const ry = 6 + rand() * 20;
    ctx.fillStyle = tones[i % tones.length];
    ctx.globalAlpha = 0.28 + rand() * 0.22;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
    bCtx.globalAlpha = 0.28;
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx * 0.8, ry * 0.8, rand() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fracture cracks
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  for (let i = 0; i < 36; i++) {
    let fx = rand() * size;
    let fy = rand() * size;
    let ang = rand() * Math.PI * 2;
    ctx.strokeStyle = 'rgba(54, 45, 36, 0.36)';
    ctx.lineWidth = 1.0 + rand() * 1.3;
    bCtx.strokeStyle = 'rgba(25, 25, 25, 0.65)';
    bCtx.lineWidth = 1.6;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(fx, fy);
    bCtx.moveTo(fx, fy);
    for (let s = 0; s < 4; s++) {
      ang += (rand() - 0.5) * 1.1;
      fx += Math.cos(ang) * (10 + rand() * 14);
      fy += Math.sin(ang) * (10 + rand() * 14);
      ctx.lineTo(fx, fy);
      bCtx.lineTo(fx, fy);
    }
    ctx.stroke();
    bCtx.stroke();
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

  cachedLimestoneMaps = { map, bumpMap };
  return cachedLimestoneMaps;
}

/**
 * Generates an alpha-feathered procedural sun-baked polygonal cracked-earth mudflat patch texture.
 */
function getCrackedEarthTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (cachedCrackedEarthMaps) return cachedCrackedEarthMaps;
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

  const rand = makeRand(44921);
  // Generate organic Voronoi seed points for polygonal sun-baked clay plates
  const cellCount = 34;
  const pts: Array<{ x: number; y: number; tone: number }> = [];
  for (let i = 0; i < cellCount; i++) {
    pts.push({
      x: 18 + rand() * (size - 36),
      y: 18 + rand() * (size - 36),
      tone: (rand() - 0.5) * 16,
    });
  }

  const cImg = ctx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const cData = cImg.data;
  const bData = bImg.data;

  for (let y = 0; y < size; y++) {
    const dyC = (y - size * 0.5) / (size * 0.48);
    for (let x = 0; x < size; x++) {
      const dxC = (x - size * 0.5) / (size * 0.48);
      const rad = Math.hypot(dxC, dyC);
      const edgeWarp = 0.14 * Math.sin(Math.atan2(dyC, dxC) * 4.0 + 0.6) + 0.08 * Math.cos(Math.atan2(dyC, dxC) * 7.0);
      const alphaMask = THREE.MathUtils.clamp(1.0 - (rad + edgeWarp - 0.45) / 0.52, 0, 1);

      // Find nearest & second-nearest Voronoi cell center
      let d1 = 1e9;
      let d2 = 1e9;
      let bestTone = 0;
      for (let i = 0; i < cellCount; i++) {
        const dx = x - pts[i].x;
        const dy = y - pts[i].y;
        const d = Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          bestTone = pts[i].tone;
        } else if (d < d2) {
          d2 = d;
        }
      }

      const borderDist = d2 - d1;
      const crackT = THREE.MathUtils.clamp((borderDist - 1.1) / 3.4, 0, 1);
      // Slight curled clay lip highlight right beside each crack
      const lipBoost = borderDist > 2.4 && borderDist < 6.5 ? 10 : 0;
      const grit = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 8;

      const idx = (y * size + x) * 4;
      const baseR = 178 + bestTone + lipBoost + grit;
      const baseG = 144 + bestTone * 0.85 + lipBoost * 0.85 + grit * 0.8;
      const baseB = 104 + bestTone * 0.7 + lipBoost * 0.7 + grit * 0.6;

      // Dark brown fissure inside cracks, warm sun-baked clay plate across surface
      cData[idx] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(78, baseR, crackT), 0, 255);
      cData[idx + 1] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(54, baseG, crackT), 0, 255);
      cData[idx + 2] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(36, baseB, crackT), 0, 255);
      cData[idx + 3] = Math.round(alphaMask * alphaMask * 218);

      const bumpLum = Math.round(THREE.MathUtils.clamp(THREE.MathUtils.lerp(24, 185 + lipBoost * 2, crackT), 0, 255));
      bData[idx] = bumpLum;
      bData[idx + 1] = bumpLum;
      bData[idx + 2] = bumpLum;
      bData[idx + 3] = 255;
    }
  }

  ctx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.userData.shared = true;

  cachedCrackedEarthMaps = { map, bumpMap };
  return cachedCrackedEarthMaps;
}

function getOasisRippleBumpMap(): THREE.CanvasTexture | null {
  if (cachedOasisRippleMap) return cachedOasisRippleMap;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rand = makeRand(3017);
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 18 + rand() * 34;
    const ry = 8 + rand() * 16;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(220, 220, 220, 0.34)' : 'rgba(55, 55, 55, 0.32)';
    ctx.lineWidth = 2.2;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, 0.25, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 3.2);
  tex.userData.shared = true;
  cachedOasisRippleMap = tex;
  return tex;
}

function getRockContactAoTexture(): THREE.CanvasTexture | null {
  if (cachedRockAoTex) return cachedRockAoTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(38, 25, 14, 0.48)');
  g.addColorStop(0.58, 'rgba(38, 25, 14, 0.2)');
  g.addColorStop(1, 'rgba(38, 25, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedRockAoTex = tex;
  return tex;
}

/**
 * Procedural Desert Sky Dome with soft blue zenith, dusty warm horizon gradient,
 * subtle solar aureole, and slowly drifting high-altitude wispy desert clouds.
 */
function buildDesertSkyDome(): { mesh: THREE.Mesh; uniforms: DesertSkyUniforms } {
  const uniforms: DesertSkyUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.75, 0.5, 0.35).normalize() },
    uZenithColor: { value: new THREE.Color(0x4b83ba) },
    uMidSkyColor: { value: new THREE.Color(0x95bee0) },
    uHorizonColor: { value: new THREE.Color(0xe5d6bc) },
    uSunColor: { value: new THREE.Color(0xfff1cf) },
    uCloudDensity: { value: 0.44 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uCloudDensity;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2D(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth atmospheric sky gradient: dusty warm horizon -> pale desert mid-sky -> soft natural blue zenith
        vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenithColor, smoothstep(0.22, 0.82, h));

        // Soft warm desert horizon glow band
        float horizonGlow = pow(1.0 - h, 5.5);
        sky = mix(sky, uHorizonColor * 1.04, horizonGlow * 0.55);

        // Subtle solar scatter aureole around live sun direction
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunColor * pow(sunDot, 10.0) * 0.24;
        sky += uSunColor * pow(sunDot, 96.0) * 0.42;

        // High-altitude wispy desert cirrus & scattered soft clouds
        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 0.85;
          cloudUv += vec2(uTime * 0.0055, uTime * 0.0022);
          float c1 = fbmClouds(cloudUv * vec2(1.15, 0.72));
          float c2 = fbmClouds(cloudUv * 2.35 + vec2(3.1, -1.7));
          float wisp = smoothstep(0.49, 0.82, c1 * 0.72 + c2 * 0.34);
          float horizonFade = smoothstep(0.03, 0.24, dir.y) * smoothstep(0.98, 0.55, dir.y);
          float cloudAlpha = wisp * horizonFade * uCloudDensity;
          vec3 cloudCol = mix(vec3(0.96, 0.95, 0.93), uSunColor, 0.22 + pow(sunDot, 3.0) * 0.35);
          sky = mix(sky, cloudCol, cloudAlpha);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(116, 32, 18), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.name = 'desert_sky_dome';
  return { mesh, uniforms };
}

/**
 * Builds a panoramic 360° semi-arid background mountain range ring with rugged peaks,
 * stepped canyon ridges, and vertex-colored shadow crevices for documentary horizon depth.
 */
function buildDistantMountainRangeGeo(
  innerRadius: number,
  outerRadius: number,
  radialSegs: number,
  seed: number,
): THREE.BufferGeometry {
  const rings = 5;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tmpCol = new THREE.Color();

  for (let r = 0; r <= rings; r++) {
    const v = r / rings; // 0 = inner foot, 0.55 = rugged peak crest, 1 = outer back slope
    const radius = THREE.MathUtils.lerp(innerRadius, outerRadius, v);
    // Asymmetric mountain profile: broad talus skirt rising to crisp craggy ridge then falling behind
    const profile =
      v < 0.58
        ? Math.pow(v / 0.58, 1.25)
        : Math.max(0, 1.0 - Math.pow((v - 0.58) / 0.42, 1.15));

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const ang = u * Math.PI * 2;

      // Multi-harmonic natural arid mountain skyline (varied ranges, passes, & mesa shoulders)
      const rangeWave =
        0.55 +
        0.32 * Math.sin(ang * 3.0 + seed) +
        0.24 * Math.cos(ang * 5.0 - seed * 1.4) +
        0.18 * Math.sin(ang * 9.0 + seed * 0.7) +
        0.11 * Math.cos(ang * 15.0 - seed * 2.1);
      // Slight mountain pass openings so horizon feels expansive and natural
      const passDip = 0.72 + 0.28 * Math.sin(ang * 2.0 - 0.9);
      const maxH = (6.8 + Math.max(0, rangeWave) * 11.2) * passDip;

      // Stepped sedimentary strata erosion ribs on mountain flanks
      const ridgeCrease = Math.sin(ang * 22.0 + v * 7.5 + seed) * 0.42 * profile;
      const strataLedge = Math.sin(profile * Math.PI * 5.0) * 0.22 * profile;
      const y = -2.2 + maxH * profile + ridgeCrease + strataLedge;

      const radWarp = radius + Math.sin(ang * 8.0 + seed) * 2.6 * (1 - Math.abs(v - 0.5) * 1.6);
      const x = Math.cos(ang) * radWarp;
      const z = Math.sin(ang) * radWarp;
      positions.push(x, y, z);

      // Subtle atmospheric perspective + warm sandstone/dusty-mauve mountain ridge shading
      const elevT = THREE.MathUtils.clamp((y + 1.0) / 17.5, 0, 1);
      const crevice = 0.5 + 0.5 * Math.sin(ang * 22.0 + v * 7.5 + seed);
      // Blend warm dusty sandstone foot -> muted hazy warm-ochre/rose-gray distant ridge peaks
      const rCol = THREE.MathUtils.lerp(0.68, 0.77, elevT) * (0.86 + crevice * 0.2);
      const gCol = THREE.MathUtils.lerp(0.56, 0.67, elevT) * (0.86 + crevice * 0.18);
      const bCol = THREE.MathUtils.lerp(0.46, 0.6, elevT) * (0.88 + crevice * 0.16);
      tmpCol.setRGB(rCol, gCol, bCol);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an irregular stratified weathered desert mesa / sandstone escarpment with baked crevice AO.
 */
function buildStratifiedMesaGeo(
  baseRadius: number,
  topRadius: number,
  height: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(topRadius, baseRadius, height, 18, 9, false);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = THREE.MathUtils.clamp(y / height, 0, 1);
    const ang = Math.atan2(z, x);

    // Angular eroded sandstone facets, horizontal sedimentary shelves, & scree talus apron
    const angularFacet =
      1 +
      Math.sin(ang * 3 + seed * 1.7) * 0.18 +
      Math.cos(ang * 5 - seed * 2.3) * 0.1 +
      Math.sin(ang * 7 + u * 3.8 + seed) * 0.055;
    const strataWave = Math.sin(u * Math.PI * 6.0 + seed);
    const strataStep = 1 + strataWave * 0.075;
    const baseSkirt = u < 0.28 ? 1 + (0.28 - u) * 0.95 : 1.0;

    const rMult = angularFacet * strataStep * baseSkirt;
    let ny = y;
    if (u > 0.93) {
      ny += Math.sin(x * 0.85 + seed) * 0.18 + Math.cos(z * 1.05 - seed) * 0.14;
    }
    pos.setXYZ(i, x * rMult, ny, z * rMult);

    // Baked vertex AO: darker in horizontal strata recesses & base ground contact, warmer on sunlit ledges
    const baseAo = THREE.MathUtils.lerp(0.74, 1.0, THREE.MathUtils.clamp(u / 0.22, 0, 1));
    const strataAo = 0.91 + strataWave * 0.09;
    const vCol = baseAo * strataAo;
    colors[i * 3] = THREE.MathUtils.clamp(vCol * 1.02, 0.55, 1.08);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(vCol * 0.99, 0.52, 1.05);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(vCol * 0.95, 0.48, 1.02);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an angular wind-eroded stratified desert boulder (never cubes or smooth spheres)
 * with horizontal erosion ledges, fracture facets, and baked crevice ambient occlusion.
 */
function buildStratifiedBoulderGeo(radius: number, seed: number, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rNorm = Math.max(0.001, Math.hypot(x, y, z));
    const nx = x / rNorm;
    const ny = y / rNorm;
    const nz = z / rNorm;

    // Angular rock facets + stepped sedimentary strata + localized erosion fissure grooves
    const facet =
      Math.sin(nx * 3.4 + seed) * Math.cos(nz * 3.1 - seed * 0.7) * 0.18 +
      Math.cos(ny * 4.2 + nx * 2.5 + seed * 1.3) * 0.12;
    const strata = Math.sin(ny * 10.5 + seed * 0.5) * 0.055;
    const crack = Math.abs(Math.sin(nx * 5.2 - nz * 4.4 + seed)) < 0.09 ? -0.09 : 0.0;
    const warp = 0.86 + facet + strata + crack;

    // Flatten top slightly like weathered desert sandstone slab & flatten underside so it seats firmly
    const shapedY = y < 0 ? y * 0.62 : y > radius * 0.55 ? radius * 0.55 + (y - radius * 0.55) * 0.55 : y * 0.88;
    pos.setXYZ(i, x * warp * 1.22, shapedY * warp, z * warp * 0.94);

    // Baked vertex AO: darker in ground contact, undersides, & fracture grooves
    const heightAo = THREE.MathUtils.lerp(0.68, 1.05, THREE.MathUtils.clamp((ny + 0.6) / 1.4, 0, 1));
    const crackAo = crack < 0 ? 0.76 : 1.0;
    const strataShade = 0.94 + strata * 1.1;
    const shade = THREE.MathUtils.clamp(heightAo * crackAo * strataShade, 0.5, 1.08);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.985;
    colors[i * 3 + 2] = shade * 0.96;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an irregular multi-branched woody semi-arid desert scrub bush (creosote / sagebrush).
 * Never a spherical ball: crooked woody stems topped by asymmetric feathery foliage clusters.
 */
function buildOrganicDesertShrubGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let vCursor = 0;

  const rand = makeRand(55023);
  const tmpCol = new THREE.Color();

  // 9 crooked outward-reaching woody stems with irregular layered desert sage leaf tufts
  const branchCount = 9;
  for (let b = 0; b < branchCount; b++) {
    const yaw = (b / branchCount) * Math.PI * 2 + (rand() - 0.5) * 0.42;
    const len = 0.36 + rand() * 0.44;
    const elev = 0.32 + rand() * 0.62;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const px = -sinY;
    const pz = cosY;

    const tipX = cosY * Math.cos(elev) * len;
    const tipY = Math.sin(elev) * len + 0.05;
    const tipZ = sinY * Math.cos(elev) * len;

    // Tapered woody stem triangle strip (warm dusty twig brown)
    const sw = 0.022;
    positions.push(
      px * sw, 0, pz * sw,
      -px * sw, 0, -pz * sw,
      tipX, tipY, tipZ,
    );
    tmpCol.setRGB(0.58, 0.48, 0.38);
    for (let k = 0; k < 3; k++) colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    indices.push(vCursor, vCursor + 1, vCursor + 2);
    vCursor += 3;

    // 4 irregular angled foliage sprigs along the upper half of each branch
    for (let f = 0; f < 4; f++) {
      const frac = 0.48 + f * 0.17;
      const fx = tipX * frac + (rand() - 0.5) * 0.14;
      const fy = tipY * frac + (rand() - 0.5) * 0.09;
      const fz = tipZ * frac + (rand() - 0.5) * 0.14;

      const leafAng = yaw + (rand() - 0.5) * 2.2;
      const lx = Math.cos(leafAng);
      const lz = Math.sin(leafAng);
      const lpx = -lz;
      const lpz = lx;
      const lw = 0.1 + rand() * 0.09;
      const lh = 0.12 + rand() * 0.11;

      // Crossed irregular organic leaf diamond (gives volume from every angle without looking spherical)
      positions.push(
        fx - lpx * lw, fy - 0.02, fz - lpz * lw,
        fx + lpx * lw, fy - 0.02, fz + lpz * lw,
        fx + lx * 0.08, fy + lh, fz + lz * 0.08,
        fx - lx * 0.06, fy - lh * 0.45, fz - lz * 0.06,
      );
      // Darker interior AO at lower sprigs, lighter dusty olive/sage tips above
      const shade = 0.72 + frac * 0.34;
      tmpCol.setRGB(shade, shade * 1.02, shade * 0.92);
      for (let k = 0; k < 4; k++) colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      indices.push(
        vCursor, vCursor + 1, vCursor + 2,
        vCursor + 1, vCursor, vCursor + 3,
      );
      vCursor += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a lightweight multi-blade dry desert bunchgrass / reed tuft geometry anchored at y = 0.
 */
function buildDesertScrubTuftGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  const bladeCount = 9;
  let vCursor = 0;
  for (let b = 0; b < bladeCount; b++) {
    const ang = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.25;
    const len = 0.3 + (b % 4) * 0.11;
    const lean = 0.14 + (b % 3) * 0.09;
    const hw = 0.032;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const px = -sinA;
    const pz = cosA;

    positions.push(
      cosA * 0.025 + px * hw, 0.0, sinA * 0.025 + pz * hw,
      cosA * 0.025 - px * hw, 0.0, sinA * 0.025 - pz * hw,
      cosA * (0.04 + lean), len, sinA * (0.04 + lean),
    );
    indices.push(vCursor, vCursor + 1, vCursor + 2);
    vCursor += 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a small ribbed desert barrel cactus succulent for tucking near rock ledges.
 */
function buildBarrelSucculentGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.24, 14, 9);
  g.translate(0, 0.18, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rib = 1 + Math.cos(ang * 10) * 0.11;
    pos.setXYZ(i, x * rib, Math.max(0, y * 0.88), z * rib);
  }
  g.computeVertexNormals();
  return g;
}

export function buildDesertBiomeLayer(options: {
  maxAnisotropy: number;
  lowPower: boolean;
  staticObstacles: DesertObstacleRef[];
}): DesertBiomeRig {
  const { maxAnisotropy, lowPower, staticObstacles } = options;
  const group = new THREE.Group();
  group.name = 'desert_biome_layer';
  const rand = makeRand(202608);

  const sandstoneMaps = getSandstoneTextures(maxAnisotropy);
  const limestoneMaps = getLimestoneTextures(maxAnisotropy);
  const crackedEarthMaps = getCrackedEarthTextures(maxAnisotropy);
  const waterBumpMap = getOasisRippleBumpMap();
  const rockAoTex = getRockContactAoTexture();

  // 0. Procedural Semi-Arid Sky Dome (soft blue sky, horizon haze, solar glow, wispy drifting clouds)
  const skyDome = buildDesertSkyDome();
  group.add(skyDome.mesh);

  // Shared PBR desert rock materials (varied sandy sandstone, weathered ochre, desert limestone, warm gray)
  const mesaMatWarm = new THREE.MeshStandardMaterial({
    color: 0xd6b58f,
    map: sandstoneMaps?.map ?? null,
    bumpMap: lowPower ? null : sandstoneMaps?.bumpMap ?? null,
    bumpScale: 0.28,
    roughness: 0.93,
    metalness: 0.01,
    vertexColors: true,
    envMapIntensity: 0.45,
  });

  const mesaMatOchre = new THREE.MeshStandardMaterial({
    color: 0xc29067,
    map: sandstoneMaps?.map ?? null,
    bumpMap: lowPower ? null : sandstoneMaps?.bumpMap ?? null,
    bumpScale: 0.3,
    roughness: 0.92,
    metalness: 0.01,
    vertexColors: true,
    envMapIntensity: 0.45,
  });

  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0xc9bca6,
    map: limestoneMaps?.map ?? null,
    bumpMap: lowPower ? null : limestoneMaps?.bumpMap ?? null,
    bumpScale: 0.24,
    roughness: 0.92,
    metalness: 0.02,
    vertexColors: true,
    envMapIntensity: 0.44,
  });

  const warmGrayRockMat = new THREE.MeshStandardMaterial({
    color: 0xa99b8b,
    map: limestoneMaps?.map ?? null,
    bumpMap: lowPower ? null : limestoneMaps?.bumpMap ?? null,
    bumpScale: 0.22,
    roughness: 0.94,
    metalness: 0.02,
    vertexColors: true,
    envMapIntensity: 0.42,
  });

  const rockAoMat = new THREE.MeshBasicMaterial({
    map: rockAoTex,
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const rockAoGeo = new THREE.CircleGeometry(1, 14);
  rockAoGeo.rotateX(-Math.PI / 2);

  // 1. Panoramic Background Desert Mountain Range (360° arid mountain silhouette fading into horizon haze)
  const mountainGeo = buildDistantMountainRangeGeo(42, 66, lowPower ? 52 : 88, 2.35);
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0xdecbb3,
    roughness: 0.96,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.32,
  });
  const mountainRange = new THREE.Mesh(mountainGeo, mountainMat);
  mountainRange.receiveShadow = false;
  mountainRange.castShadow = false;
  mountainRange.name = 'desert_mountain_range';
  group.add(mountainRange);

  // 2. Background Stratified Sandstone Mesas, Eroded Buttes & Rocky Hills (r = 25..36m)
  const mesaSpecs: Array<{ x: number; z: number; rb: number; rt: number; h: number; matIdx: number }> = [
    { x: -26.5, z: -21.0, rb: 6.8, rt: 3.6, h: 8.2, matIdx: 1 },
    { x: -12.5, z: -29.5, rb: 7.4, rt: 4.5, h: 9.0, matIdx: 0 },
    { x: 4.5, z: -31.0, rb: 5.8, rt: 2.9, h: 6.4, matIdx: 2 },
    { x: 20.5, z: -25.5, rb: 6.4, rt: 3.5, h: 7.4, matIdx: 0 },
    { x: 31.5, z: -10.5, rb: 5.4, rt: 2.6, h: 5.6, matIdx: 1 },
    { x: 29.0, z: 13.5, rb: 5.6, rt: 2.9, h: 5.2, matIdx: 2 },
    { x: -30.5, z: 4.0, rb: 6.2, rt: 3.2, h: 6.8, matIdx: 0 },
    { x: -25.5, z: 20.5, rb: 5.0, rt: 2.4, h: 5.0, matIdx: 1 },
    { x: -6.5, z: 29.5, rb: 5.0, rt: 2.5, h: 4.2, matIdx: 2 },
    { x: 12.5, z: 29.0, rb: 4.6, rt: 2.1, h: 3.8, matIdx: 0 },
  ];
  const rockMats = [mesaMatWarm, mesaMatOchre, limestoneMat, warmGrayRockMat];

  mesaSpecs.forEach((ms, idx) => {
    const geo = buildStratifiedMesaGeo(ms.rb, ms.rt, ms.h, idx * 3.7 + 1.1);
    const mesh = new THREE.Mesh(geo, rockMats[ms.matIdx]);
    const gy = groundHeightAt('gurun', ms.x, ms.z);
    mesh.position.set(ms.x, gy - 0.85, ms.z);
    mesh.rotation.y = idx * 1.47;
    mesh.castShadow = !lowPower;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Secondary rocky talus shoulder outcrop at mesa foot for natural layered geology
    if (!lowPower || idx % 2 === 0) {
      const flankGeo = buildStratifiedBoulderGeo(ms.rb * 0.44, idx + 19, 1);
      const flank = new THREE.Mesh(flankGeo, rockMats[(ms.matIdx + 1) % rockMats.length]);
      const fa = idx * 2.1 + 0.8;
      const fx = ms.x + Math.cos(fa) * (ms.rb * 0.72);
      const fz = ms.z + Math.sin(fa) * (ms.rb * 0.72);
      flank.position.set(fx, groundHeightAt('gurun', fx, fz) + 0.15, fz);
      flank.scale.set(1.3, 0.78, 1.05);
      flank.rotation.y = fa;
      flank.receiveShadow = true;
      group.add(flank);
    }
  });

  // 3. Foreground & Midground Natural Stacked Sandstone / Limestone Rock Formations
  // Carefully positioned for documentary foreground framing (+X/+Z) & midground depth while keeping animal trails clear!
  const rockFormationSpots: Array<{ x: number; z: number; sc: number; matIdx: number; stacked?: boolean }> = [
    // Foreground documentary framing boulders (near camera approach, clear of camel path)
    { x: 11.4, z: 11.6, sc: 1.28, matIdx: 0, stacked: true },
    { x: 4.8, z: 13.8, sc: 1.12, matIdx: 2, stacked: true },
    { x: 14.8, z: 4.6, sc: 1.05, matIdx: 1, stacked: false },
    // Midground eroded rock outcrops & stacked formations
    { x: -12.6, z: -10.2, sc: 1.48, matIdx: 1, stacked: true },
    { x: 13.6, z: -9.8, sc: 1.38, matIdx: 0, stacked: true },
    { x: -14.2, z: 5.4, sc: 1.28, matIdx: 2, stacked: true },
    { x: -6.4, z: -13.0, sc: 1.22, matIdx: 3, stacked: true },
    { x: 4.6, z: -13.6, sc: 1.1, matIdx: 0, stacked: false },
    { x: -8.6, z: 11.2, sc: 1.18, matIdx: 2, stacked: true },
  ];

  const sharedBoulderA = buildStratifiedBoulderGeo(1.0, 11.4, lowPower ? 1 : 2);
  const sharedBoulderB = buildStratifiedBoulderGeo(0.76, 27.8, lowPower ? 1 : 2);
  const sharedBoulderC = buildStratifiedBoulderGeo(0.58, 43.2, 1);

  rockFormationSpots.forEach((spot, idx) => {
    const cluster = new THREE.Group();
    const gy = groundHeightAt('gurun', spot.x, spot.z);
    cluster.position.set(spot.x, gy - 0.14, spot.z);
    cluster.rotation.y = idx * 1.68 + 0.35;

    const mainMat = rockMats[spot.matIdx % rockMats.length];
    const sideMat = rockMats[(spot.matIdx + 2) % rockMats.length];

    // Broad grounded base boulder
    const mainRock = new THREE.Mesh(sharedBoulderA, mainMat);
    mainRock.scale.set(spot.sc * 1.32, spot.sc * 0.78, spot.sc * 1.02);
    mainRock.position.y = spot.sc * 0.36;
    mainRock.castShadow = true;
    mainRock.receiveShadow = true;
    cluster.add(mainRock);

    // Adjacent weathered angular flank rock
    const sideRock = new THREE.Mesh(sharedBoulderB, sideMat);
    sideRock.scale.set(spot.sc * 0.96, spot.sc * 0.62, spot.sc * 0.88);
    sideRock.position.set(spot.sc * 0.95, spot.sc * 0.24, spot.sc * 0.44);
    sideRock.rotation.set(0.14, idx * 0.9, -0.1);
    sideRock.castShadow = true;
    sideRock.receiveShadow = true;
    cluster.add(sideRock);

    // Eroded low sandstone shelf slab
    const lowSlab = new THREE.Mesh(sharedBoulderC, mainMat);
    lowSlab.scale.set(spot.sc * 1.05, spot.sc * 0.42, spot.sc * 0.92);
    lowSlab.position.set(-spot.sc * 0.88, spot.sc * 0.14, -spot.sc * 0.48);
    lowSlab.rotation.y = idx * 1.3;
    lowSlab.castShadow = !lowPower;
    lowSlab.receiveShadow = true;
    cluster.add(lowSlab);

    // Natural stacked cap boulder perched on selected hero formations
    if (spot.stacked) {
      const capRock = new THREE.Mesh(sharedBoulderC, sideMat);
      capRock.scale.set(spot.sc * 0.86, spot.sc * 0.54, spot.sc * 0.78);
      capRock.position.set(spot.sc * 0.16, spot.sc * 0.82, -spot.sc * 0.08);
      capRock.rotation.set(0.08, idx * 1.2 + 0.4, -0.07);
      capRock.castShadow = true;
      capRock.receiveShadow = true;
      cluster.add(capRock);
    }

    // Contact ambient occlusion grounding shadow beneath rock formation
    const ao = new THREE.Mesh(rockAoGeo, rockAoMat);
    ao.position.set(0.12 * spot.sc, 0.17, 0.06 * spot.sc);
    ao.scale.set(spot.sc * 2.15, spot.sc * 1.75, 1);
    cluster.add(ao);

    group.add(cluster);
    staticObstacles.push({ x: spot.x, z: spot.z, radius: 1.65 * spot.sc });
  });

  // 4. Sun-Baked Cracked-Earth Dry Wash Patches (foreground & midground alluvial basins)
  if (crackedEarthMaps) {
    const crackMat = new THREE.MeshStandardMaterial({
      map: crackedEarthMaps.map,
      bumpMap: lowPower ? null : crackedEarthMaps.bumpMap,
      bumpScale: 0.18,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      envMapIntensity: 0.35,
    });

    const crackSpots: Array<{ x: number; z: number; r: number; rot: number }> = [
      { x: 7.4, z: 10.6, r: 2.8, rot: 0.4 },
      { x: -6.8, z: 5.2, r: 3.1, rot: 1.2 },
      { x: -7.6, z: -3.2, r: 3.4, rot: 2.1 },
      { x: 6.2, z: -7.8, r: 2.9, rot: 0.8 },
      { x: 0.8, z: 10.8, r: 2.5, rot: 1.8 },
      { x: -2.4, z: -7.2, r: 2.6, rot: 2.6 },
    ];

    const upVec = new THREE.Vector3(0, 1, 0);
    const normVec = new THREE.Vector3();
    crackSpots.forEach((cp, idx) => {
      // Conformal segmented patch so it hugs uneven terrain contours without clipping
      const pGeo = new THREE.PlaneGeometry(cp.r * 2, cp.r * 2, 6, 6);
      pGeo.rotateX(-Math.PI / 2);
      const pPos = pGeo.attributes.position as THREE.BufferAttribute;
      const cosR = Math.cos(cp.rot);
      const sinR = Math.sin(cp.rot);
      for (let i = 0; i < pPos.count; i++) {
        const lx = pPos.getX(i);
        const lz = pPos.getZ(i);
        const wx = cp.x + lx * cosR - lz * sinR;
        const wz = cp.z + lx * sinR + lz * cosR;
        pPos.setXYZ(i, wx, groundHeightAt('gurun', wx, wz) + 0.032, wz);
      }
      pGeo.computeVertexNormals();
      const patch = new THREE.Mesh(pGeo, crackMat);
      patch.receiveShadow = true;
      patch.name = `desert_cracked_earth_${idx}`;
      group.add(patch);
      void upVec;
      void normVec;
    });
  }

  // 5. Documentary Semi-Arid Landscape Vegetation:
  // Iconic Joshua Trees & Sculpted Desert Agave framing foreground, midground, & outer foothills
  const joshuaSpots: Array<{ x: number; z: number; sc: number; seed: number }> = [
    { x: -10.8, z: -6.2, sc: 1.08, seed: 0 },
    { x: -16.8, z: -13.8, sc: 1.22, seed: 1 },
    { x: 15.8, z: -6.4, sc: 1.12, seed: 2 },
    { x: -15.6, z: 11.6, sc: 1.04, seed: 3 },
    { x: 16.4, z: 12.2, sc: 0.96, seed: 4 },
    { x: -2.2, z: -17.4, sc: 1.24, seed: 5 },
    { x: 10.2, z: -17.8, sc: 1.14, seed: 6 },
    { x: -18.8, z: -1.4, sc: 1.16, seed: 7 },
    { x: 0.8, z: 17.6, sc: 0.98, seed: 8 },
  ];
  joshuaSpots.forEach((js) => {
    const jt = createJoshuaTree(js.sc, js.seed);
    jt.position.set(js.x, groundHeightAt('gurun', js.x, js.z) - 0.04, js.z);
    group.add(jt);
    staticObstacles.push({ x: js.x, z: js.z, radius: 0.72 * js.sc });
  });

  // Foreground & Midground Sculpted Agave Rosettes nestled near boulders & dry wash rims
  const agaveSpots: Array<{ x: number; z: number; sc: number; seed: number }> = [
    // Prominent foreground agave specimens near camera framing boulders
    { x: 9.8, z: 10.6, sc: 1.18, seed: 1 },
    { x: 12.6, z: 10.1, sc: 0.86, seed: 2 },
    { x: 6.2, z: 12.9, sc: 1.05, seed: 3 },
    { x: 13.4, z: 5.8, sc: 0.96, seed: 4 },
    // Midground agave accents near rock outcrops & Joshua trees
    { x: -10.6, z: -8.8, sc: 1.12, seed: 5 },
    { x: -11.8, z: -4.8, sc: 0.88, seed: 6 },
    { x: 12.2, z: -8.6, sc: 1.08, seed: 7 },
    { x: -12.6, z: 4.4, sc: 1.04, seed: 8 },
    { x: -7.4, z: 10.2, sc: 0.95, seed: 9 },
    { x: -5.2, z: -11.6, sc: 0.92, seed: 10 },
    { x: 5.8, z: -12.4, sc: 0.88, seed: 11 },
  ];
  agaveSpots.forEach((ag) => {
    const plant = createAgavePlant(ag.sc, ag.seed);
    plant.position.set(ag.x, groundHeightAt('gurun', ag.x, ag.z) - 0.02, ag.z);
    group.add(plant);
  });

  // 6. Shimmering Natural Desert Oasis Pool at (3.2, 2.0) — 100% preserved & clickable!
  const oasisCenterX = 3.2;
  const oasisCenterZ = 2.0;
  const waterGeo = new THREE.CircleGeometry(3.85, 36);
  const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 1; i < wPos.count; i++) {
    const px = wPos.getX(i);
    const py = wPos.getY(i);
    const ang = Math.atan2(py, px);
    const shoreWarp = 1 + Math.sin(ang * 3 + 0.6) * 0.055 + Math.cos(ang * 5 - 0.9) * 0.032;
    wPos.setXY(i, px * shoreWarp, py * shoreWarp);
  }
  waterGeo.computeVertexNormals();

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1b8f88,
    emissive: 0x082f33,
    emissiveIntensity: 0.22,
    bumpMap: waterBumpMap,
    bumpScale: 0.045,
    roughness: 0.14,
    metalness: 0.14,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.12,
  });

  const oasisWaterMesh = new THREE.Mesh(waterGeo, waterMat);
  oasisWaterMesh.rotation.x = -Math.PI / 2;
  oasisWaterMesh.position.set(oasisCenterX, -0.22, oasisCenterZ);
  oasisWaterMesh.receiveShadow = true;
  oasisWaterMesh.name = 'desert_oasis_water';
  group.add(oasisWaterMesh);

  const bedGeo = new THREE.CircleGeometry(2.45, 24);
  const bedMat = new THREE.MeshBasicMaterial({
    color: 0x0f4c52,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.rotation.x = -Math.PI / 2;
  bedMesh.position.set(oasisCenterX, -0.44, oasisCenterZ);
  group.add(bedMesh);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Smooth damp shoreline pebbles ringing the oasis water edge
  const shoreStoneCount = lowPower ? 14 : 26;
  const shoreStoneGeo = buildStratifiedBoulderGeo(0.24, 5.2, 1);
  const shoreStoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.03,
    vertexColors: true,
  });
  const shoreStones = new THREE.InstancedMesh(shoreStoneGeo, shoreStoneMat, shoreStoneCount);
  for (let i = 0; i < shoreStoneCount; i++) {
    const a = (i / shoreStoneCount) * Math.PI * 2 + (rand() - 0.5) * 0.24;
    const rad = 3.65 + rand() * 0.95;
    const sx = oasisCenterX + Math.cos(a) * rad;
    const sz = oasisCenterZ + Math.sin(a) * rad;
    const sy = groundHeightAt('gurun', sx, sz);
    dummy.position.set(sx, sy + 0.02, sz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    const sc = 0.65 + rand() * 0.95;
    dummy.scale.set(sc * 1.25, sc * 0.52, sc);
    dummy.updateMatrix();
    shoreStones.setMatrixAt(i, dummy.matrix);
    tmpColor.setHSL(0.08 + (rand() - 0.5) * 0.02, 0.25, 0.44 + rand() * 0.14);
    shoreStones.setColorAt(i, tmpColor);
  }
  shoreStones.instanceMatrix.needsUpdate = true;
  if (shoreStones.instanceColor) shoreStones.instanceColor.needsUpdate = true;
  shoreStones.receiveShadow = true;
  shoreStones.computeBoundingSphere();
  group.add(shoreStones);

  // 7. Instanced Oasis Reeds / Sedges along damp oasis rim
  const reedCount = lowPower ? 26 : 44;
  const reedGeo = buildDesertScrubTuftGeo();
  const reedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  for (let i = 0; i < reedCount; i++) {
    const a = (i / reedCount) * Math.PI * 2 + (rand() - 0.5) * 0.2;
    const rad = 3.72 + rand() * 1.25;
    const rx = oasisCenterX + Math.cos(a) * rad;
    const rz = oasisCenterZ + Math.sin(a) * rad;
    const ry = groundHeightAt('gurun', rx, rz);
    dummy.position.set(rx, ry - 0.03, rz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 1.15 + rand() * 0.85;
    dummy.scale.set(sc, sc * (1.1 + rand() * 0.5), sc);
    dummy.updateMatrix();
    reedMesh.setMatrixAt(i, dummy.matrix);
    tmpColor.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.4 + rand() * 0.12, 0.32 + rand() * 0.12);
    reedMesh.setColorAt(i, tmpColor);
  }
  reedMesh.instanceMatrix.needsUpdate = true;
  if (reedMesh.instanceColor) reedMesh.instanceColor.needsUpdate = true;
  reedMesh.castShadow = !lowPower;
  reedMesh.computeBoundingSphere();
  group.add(reedMesh);

  // 8. Instanced Organic Woody Desert Scrub Bushes (creosote / sagebrush — olive, sandy-green, brown-green, muted yellow-green)
  const woodyShrubCount = lowPower ? 38 : 74;
  const woodyShrubGeo = buildOrganicDesertShrubGeo();
  const woodyShrubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.01,
    side: THREE.DoubleSide,
    vertexColors: true,
    envMapIntensity: 0.4,
  });
  const woodyShrubMesh = new THREE.InstancedMesh(woodyShrubGeo, woodyShrubMat, woodyShrubCount);
  let placedShrubs = 0;
  const shrubPalette = [0x6c7545, 0x7d8252, 0x766c44, 0x89844e, 0x5c6840, 0x827651];

  // First cluster natural sagebrush around foreground & midground rock formations (realistic moisture-trapping ecology!)
  for (let r = 0; r < rockFormationSpots.length && placedShrubs < woodyShrubCount; r++) {
    const spot = rockFormationSpots[r];
    const localCount = lowPower ? 2 : 3;
    for (let k = 0; k < localCount && placedShrubs < woodyShrubCount; k++) {
      const a = rand() * Math.PI * 2;
      const d = 1.65 * spot.sc + 0.35 + rand() * 1.25;
      const sx = spot.x + Math.cos(a) * d;
      const sz = spot.z + Math.sin(a) * d;
      if (Math.hypot(sx - oasisCenterX, sz - oasisCenterZ) < 4.7) continue;
      const sy = groundHeightAt('gurun', sx, sz);
      dummy.position.set(sx, sy - 0.03, sz);
      dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
      const sc = 0.72 + rand() * 0.78;
      dummy.scale.set(sc * (0.9 + rand() * 0.35), sc * (0.75 + rand() * 0.45), sc * (0.9 + rand() * 0.35));
      dummy.updateMatrix();
      woodyShrubMesh.setMatrixAt(placedShrubs, dummy.matrix);
      tmpColor.setHex(shrubPalette[Math.floor(rand() * shrubPalette.length)]);
      woodyShrubMesh.setColorAt(placedShrubs, tmpColor);
      placedShrubs++;
    }
  }
  // Then scatter sparse hardy semi-arid shrubs across midground & outer slopes (keeping open sandy animal trails!)
  for (let attempt = 0; attempt < woodyShrubCount * 4 && placedShrubs < woodyShrubCount; attempt++) {
    const a = rand() * Math.PI * 2;
    const dist = 6.2 + Math.sqrt(rand()) * 17.5;
    const sx = Math.cos(a) * dist;
    const sz = Math.sin(a) * dist;
    if (Math.hypot(sx - oasisCenterX, sz - oasisCenterZ) < 5.0) continue;
    const sy = groundHeightAt('gurun', sx, sz);
    dummy.position.set(sx, sy - 0.03, sz);
    dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
    const sc = 0.65 + rand() * 0.85;
    dummy.scale.set(sc * (0.85 + rand() * 0.4), sc * (0.7 + rand() * 0.45), sc * (0.85 + rand() * 0.4));
    dummy.updateMatrix();
    woodyShrubMesh.setMatrixAt(placedShrubs, dummy.matrix);
    tmpColor.setHex(shrubPalette[Math.floor(rand() * shrubPalette.length)]);
    woodyShrubMesh.setColorAt(placedShrubs, tmpColor);
    placedShrubs++;
  }
  woodyShrubMesh.count = placedShrubs;
  woodyShrubMesh.instanceMatrix.needsUpdate = true;
  if (woodyShrubMesh.instanceColor) woodyShrubMesh.instanceColor.needsUpdate = true;
  woodyShrubMesh.castShadow = !lowPower;
  woodyShrubMesh.receiveShadow = true;
  woodyShrubMesh.computeBoundingSphere();
  group.add(woodyShrubMesh);

  // 9. Instanced Small Barrel Succulents tucked beside boulders & gravel banks
  const barrelCount = lowPower ? 14 : 26;
  const barrelGeo = buildBarrelSucculentGeo();
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.01,
  });
  const barrelMesh = new THREE.InstancedMesh(barrelGeo, barrelMat, barrelCount);
  let placedBarrels = 0;
  for (let i = 0; i < barrelCount * 2 && placedBarrels < barrelCount; i++) {
    const spot = rockFormationSpots[i % rockFormationSpots.length];
    const a = rand() * Math.PI * 2;
    const d = 1.45 * spot.sc + 0.25 + rand() * 1.1;
    const bx = spot.x + Math.cos(a) * d;
    const bz = spot.z + Math.sin(a) * d;
    if (Math.hypot(bx - oasisCenterX, bz - oasisCenterZ) < 4.8) continue;
    const by = groundHeightAt('gurun', bx, bz);
    dummy.position.set(bx, by - 0.03, bz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.65 + rand() * 0.72;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.45), sc);
    dummy.updateMatrix();
    barrelMesh.setMatrixAt(placedBarrels, dummy.matrix);
    tmpColor.setHSL(0.28 + (rand() - 0.5) * 0.04, 0.32, 0.3 + rand() * 0.08);
    barrelMesh.setColorAt(placedBarrels, tmpColor);
    placedBarrels++;
  }
  barrelMesh.count = placedBarrels;
  barrelMesh.instanceMatrix.needsUpdate = true;
  if (barrelMesh.instanceColor) barrelMesh.instanceColor.needsUpdate = true;
  barrelMesh.castShadow = !lowPower;
  barrelMesh.receiveShadow = true;
  barrelMesh.computeBoundingSphere();
  group.add(barrelMesh);

  // 10. Instanced Scattered Desert Gravel, Cobbles & Foreground Scree Stones
  const pebbleCount = lowPower ? 115 : 240;
  const pebbleGeo = buildStratifiedBoulderGeo(0.16, 41.3, 1);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.93,
    metalness: 0.02,
    vertexColors: true,
  });
  const pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  let placedPebbles = 0;

  // Dense talus gravel scree apron around every foreground & midground rock formation
  for (let r = 0; r < rockFormationSpots.length && placedPebbles < pebbleCount; r++) {
    const spot = rockFormationSpots[r];
    const screeCount = lowPower ? 6 : 12;
    for (let k = 0; k < screeCount && placedPebbles < pebbleCount; k++) {
      const a = rand() * Math.PI * 2;
      const d = 1.2 * spot.sc + rand() * 2.2;
      const px = spot.x + Math.cos(a) * d;
      const pz = spot.z + Math.sin(a) * d;
      if (Math.hypot(px - oasisCenterX, pz - oasisCenterZ) < 4.5) continue;
      const py = groundHeightAt('gurun', px, pz);
      dummy.position.set(px, py - 0.015, pz);
      dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
      const sc = 0.42 + rand() * 1.35;
      dummy.scale.set(sc * (0.9 + rand() * 0.55), sc * (0.36 + rand() * 0.35), sc * (0.8 + rand() * 0.45));
      dummy.updateMatrix();
      pebbleMesh.setMatrixAt(placedPebbles, dummy.matrix);
      tmpColor.setHSL(0.08 + (rand() - 0.5) * 0.03, 0.24 + rand() * 0.16, 0.44 + rand() * 0.2);
      pebbleMesh.setColorAt(placedPebbles, tmpColor);
      placedPebbles++;
    }
  }
  // Natural scattered stones across washes & open terrain
  for (let attempt = 0; attempt < pebbleCount * 3 && placedPebbles < pebbleCount; attempt++) {
    const a = rand() * Math.PI * 2;
    const dist = 4.2 + Math.sqrt(rand()) * 18.8;
    const px = Math.cos(a) * dist;
    const pz = Math.sin(a) * dist;
    if (Math.hypot(px - oasisCenterX, pz - oasisCenterZ) < 4.5) continue;
    const py = groundHeightAt('gurun', px, pz);
    dummy.position.set(px, py - 0.015, pz);
    dummy.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
    const sc = 0.38 + rand() * 1.1;
    dummy.scale.set(sc * (0.9 + rand() * 0.5), sc * (0.38 + rand() * 0.35), sc * (0.8 + rand() * 0.4));
    dummy.updateMatrix();
    pebbleMesh.setMatrixAt(placedPebbles, dummy.matrix);
    tmpColor.setHSL(0.075 + (rand() - 0.5) * 0.025, 0.28 + rand() * 0.14, 0.46 + rand() * 0.18);
    pebbleMesh.setColorAt(placedPebbles, tmpColor);
    placedPebbles++;
  }
  pebbleMesh.count = placedPebbles;
  pebbleMesh.instanceMatrix.needsUpdate = true;
  if (pebbleMesh.instanceColor) pebbleMesh.instanceColor.needsUpdate = true;
  pebbleMesh.receiveShadow = true;
  pebbleMesh.computeBoundingSphere();
  group.add(pebbleMesh);

  // 11. Instanced Dry Desert Bunchgrass Tufts (sun-bleached golden straw & dusty olive sage)
  const scrubCount = lowPower ? 64 : 128;
  const scrubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const scrubMesh = new THREE.InstancedMesh(reedGeo, scrubMat, scrubCount);
  let placedScrub = 0;
  for (let attempt = 0; attempt < scrubCount * 3 && placedScrub < scrubCount; attempt++) {
    const a = rand() * Math.PI * 2;
    const dist = 4.6 + Math.sqrt(rand()) * 17.8;
    const gx = Math.cos(a) * dist;
    const gz = Math.sin(a) * dist;
    if (Math.hypot(gx - oasisCenterX, gz - oasisCenterZ) < 4.7) continue;

    const gy = groundHeightAt('gurun', gx, gz);
    dummy.position.set(gx, gy - 0.02, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.68 + rand() * 0.86;
    dummy.scale.set(sc, sc * (0.72 + rand() * 0.52), sc);
    dummy.updateMatrix();
    scrubMesh.setMatrixAt(placedScrub, dummy.matrix);

    const isDryStraw = rand() > 0.42;
    if (isDryStraw) {
      tmpColor.setHSL(0.11 + (rand() - 0.5) * 0.02, 0.36, 0.52 + rand() * 0.12);
    } else {
      tmpColor.setHSL(0.2 + (rand() - 0.5) * 0.04, 0.25, 0.37 + rand() * 0.1);
    }
    scrubMesh.setColorAt(placedScrub, tmpColor);
    placedScrub++;
  }
  scrubMesh.count = placedScrub;
  scrubMesh.instanceMatrix.needsUpdate = true;
  if (scrubMesh.instanceColor) scrubMesh.instanceColor.needsUpdate = true;
  scrubMesh.computeBoundingSphere();
  group.add(scrubMesh);

  // 12. Subtle Sunken Camel Trail Hoofprints along the dry desert patrol curve
  const trackCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(10.4, 0, 2.0),
      new THREE.Vector3(7.8, 0, 8.4),
      new THREE.Vector3(-2.2, 0, 8.0),
      new THREE.Vector3(-4.5, 0, 1.2),
      new THREE.Vector3(-1.2, 0, -5.0),
      new THREE.Vector3(8.4, 0, -4.0),
    ],
    true,
  );
  const trackCount = lowPower ? 24 : 38;
  const trackGeo = new THREE.CircleGeometry(0.16, 10);
  trackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshBasicMaterial({
    color: 0x8e663d,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const trackMesh = new THREE.InstancedMesh(trackGeo, trackMat, trackCount);
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const normVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  for (let i = 0; i < trackCount; i++) {
    const u = i / trackCount;
    trackCurve.getPointAt(u, tmpPt);
    trackCurve.getTangentAt(u, tmpTan);
    const side = i % 2 === 0 ? 0.24 : -0.24;
    const tx = tmpPt.x - tmpTan.z * side;
    const tz = tmpPt.z + tmpTan.x * side;
    const ty = groundHeightAt('gurun', tx, tz);

    const hX = groundHeightAt('gurun', tx + 0.35, tz) - groundHeightAt('gurun', tx - 0.35, tz);
    const hZ = groundHeightAt('gurun', tx, tz + 0.35) - groundHeightAt('gurun', tx, tz - 0.35);
    normVec.set(-hX, 0.7, -hZ).normalize();
    quat.setFromUnitVectors(upVec, normVec);

    dummy.position.set(tx, ty + 0.025, tz);
    dummy.quaternion.copy(quat);
    dummy.scale.set(1.15, 1, 0.92);
    dummy.updateMatrix();
    trackMesh.setMatrixAt(i, dummy.matrix);
  }
  trackMesh.instanceMatrix.needsUpdate = true;
  trackMesh.computeBoundingSphere();
  group.add(trackMesh);

  // 13. Subtle Wind-Drifting Fine Desert Atmospheric Dust Motes (controlled particle budget, never obscuring view)
  const moteCount = lowPower ? 40 : 72;
  const motePositions = new Float32Array(moteCount * 3);
  const moteBasePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);

  for (let i = 0; i < moteCount; i++) {
    const mx = (rand() - 0.5) * 44;
    const mz = (rand() - 0.5) * 44;
    const my = groundHeightAt('gurun', mx, mz) + 0.4 + rand() * 5.0;
    motePositions[i * 3] = mx;
    motePositions[i * 3 + 1] = my;
    motePositions[i * 3 + 2] = mz;
    moteBasePos[i * 3] = mx;
    moteBasePos[i * 3 + 1] = my;
    moteBasePos[i * 3 + 2] = mz;
    moteSeeds[i] = rand() * Math.PI * 2;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xf4e0ba,
    size: 0.12,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const sandMotes = new THREE.Points(moteGeo, moteMat);
  group.add(sandMotes);

  return {
    group,
    oasisWaterMesh,
    waterBumpMap,
    scrubMesh,
    woodyShrubMesh,
    reedMesh,
    sandMotes,
    moteBasePos,
    moteSeeds,
    skyUniforms: skyDome.uniforms,
  };
}

// Reusable scratch colors for zero-GC sky dome transitions
const _skyZenithTarget = new THREE.Color();
const _skyMidTarget = new THREE.Color();
const _skyHorizonTarget = new THREE.Color();
const _skySunTarget = new THREE.Color();

export function updateDesertBiome(
  rig: DesertBiomeRig,
  t: number,
  dt: number,
  sunDir?: THREE.Vector3,
  timeOfDay: 'pagi' | 'siang' | 'sore' = 'pagi',
  stressed = false,
): void {
  // 1. Update procedural desert sky dome (drifting clouds + synchronized sun & atmospheric horizon)
  rig.skyUniforms.uTime.value = t;
  if (sunDir) {
    rig.skyUniforms.uSunDir.value.copy(sunDir).normalize();
  }

  if (stressed) {
    _skyZenithTarget.setHex(0x8a755c);
    _skyMidTarget.setHex(0xb49672);
    _skyHorizonTarget.setHex(0xc4a47e);
    _skySunTarget.setHex(0xffe0b0);
  } else if (timeOfDay === 'siang') {
    _skyZenithTarget.setHex(0x3f7dc2);
    _skyMidTarget.setHex(0x8abce0);
    _skyHorizonTarget.setHex(0xe3d8c4);
    _skySunTarget.setHex(0xfff7e2);
  } else if (timeOfDay === 'sore') {
    _skyZenithTarget.setHex(0x3b5885);
    _skyMidTarget.setHex(0x9a8ea6);
    _skyHorizonTarget.setHex(0xe9ba88);
    _skySunTarget.setHex(0xffc982);
  } else {
    // Default documentary morning desert sky: soft natural blue -> pale sky -> warm dusty horizon
    _skyZenithTarget.setHex(0x4b84bc);
    _skyMidTarget.setHex(0x9ac1df);
    _skyHorizonTarget.setHex(0xe5d7be);
    _skySunTarget.setHex(0xfff2d2);
  }

  const skyLerp = 1 - Math.exp(-3.0 * dt);
  rig.skyUniforms.uZenithColor.value.lerp(_skyZenithTarget, skyLerp);
  rig.skyUniforms.uMidSkyColor.value.lerp(_skyMidTarget, skyLerp);
  rig.skyUniforms.uHorizonColor.value.lerp(_skyHorizonTarget, skyLerp);
  rig.skyUniforms.uSunColor.value.lerp(_skySunTarget, skyLerp);
  rig.skyUniforms.uCloudDensity.value = THREE.MathUtils.damp(
    rig.skyUniforms.uCloudDensity.value,
    stressed ? 0.62 : 0.46,
    2.5,
    dt,
  );

  // 2. Subtle wind-driven oasis water shimmer & ripple drift
  if (rig.waterBumpMap) {
    rig.waterBumpMap.offset.x = (rig.waterBumpMap.offset.x + dt * 0.032) % 1;
    rig.waterBumpMap.offset.y = (rig.waterBumpMap.offset.y + dt * 0.019) % 1;
  }
  rig.oasisWaterMesh.position.y = -0.22 + Math.sin(t * 1.35) * 0.012;

  // 3. Gentle desert breeze sway on bunchgrass, woody sagebrush, & oasis reeds (zero GC allocations)
  rig.scrubMesh.rotation.z = Math.sin(t * 1.4) * 0.011;
  rig.woodyShrubMesh.rotation.z = Math.sin(t * 1.1 + 0.8) * 0.006;
  rig.reedMesh.rotation.z = Math.sin(t * 1.7 + 0.5) * 0.016;

  // 4. Wind-swept drifting fine desert sand dust motes
  const posAttr = rig.sandMotes.geometry.attributes.position as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const base = rig.moteBasePos;
  const seeds = rig.moteSeeds;
  const count = seeds.length;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const s = seeds[i];
    let x = ((base[i3] + t * (0.85 + (i % 5) * 0.14) + 22) % 44) - 22;
    if (x < -22) x += 44;
    const z = base[i3 + 2] + Math.sin(t * 0.42 + s) * 1.05;
    const y = base[i3 + 1] + Math.sin(t * 0.85 + s * 1.7) * 0.22;
    arr[i3] = x;
    arr[i3 + 1] = y;
    arr[i3 + 2] = z;
  }
  posAttr.needsUpdate = true;
}
