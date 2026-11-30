import * as THREE from 'three';
import { groundHeightAt } from './terrain';

/**
 * Photorealistic 3D Underwater Tropical Ocean Environment (`laut` biome).
 * Features:
 * - Animated Snell's Window & rippling ocean surface viewed from below
 * - Volumetric 3D Fresnel-attenuated sun rays (god rays) with caustic shimmer
 * - Real-time animated underwater caustics PBR shader injection (onBeforeCompile)
 * - Depth-driven color absorption, visibility fog, & lighting zones (shallow -> mid -> deep -> abyssal)
 * - Sculpted encrusted reef canyon rocks, coral shelves, & GPU current-swaying seagrass/kelp beds
 * - 3-layer drifting marine snow & plankton + shimmering rising air bubble streams
 * - Instanced schools of tropical reef fish swimming organically around the reefs
 */

export interface UnderwaterDepthProfile {
  depthFactor: number; // 0 = shallow sunlit reef, 0.35 = mid-water, 0.72 = deep, 1.0 = abyssal seabed
  skyHex: number;
  fogDensity: number;
  keyHex: number;
  keyIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  ambientIntensity: number;
  rimHex: number;
  rimIntensity: number;
  exposure: number;
}

export interface UnderwaterCausticsUniforms {
  uTime: { value: number };
  uCausticStrength: { value: number };
  uDepthFactor: { value: number };
  uSunDir: { value: THREE.Vector3 };
}

interface BubbleInstance {
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseZ: number;
  speed: number;
  radius: number;
  phase: number;
  wobbleAmp: number;
  floorY: number;
  ceilingY: number;
}

interface ReefFishBoid {
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  speed: number;
  phase: number;
  verticalAmp: number;
  scale: number;
  bankSign: number;
}

interface MarineSnowLayer {
  points: THREE.Points;
  driftSpeedX: number;
  driftSpeedY: number;
  driftSpeedZ: number;
  basePositions: Float32Array;
  phases: Float32Array;
  material: THREE.PointsMaterial;
  baseOpacity: number;
}

export interface UnderwaterOceanRig {
  group: THREE.Group;
  surfaceMat: THREE.ShaderMaterial;
  godRayMat: THREE.ShaderMaterial;
  seagrassMat: THREE.MeshStandardMaterial;
  seagrassUniforms: { uTime: { value: number }; uDepthFactor: { value: number } };
  causticsUniforms: UnderwaterCausticsUniforms;
  snowLayers: MarineSnowLayer[];
  bubbleMesh: THREE.InstancedMesh;
  bubbles: BubbleInstance[];
  schoolFishMesh: THREE.InstancedMesh;
  schoolFish: ReefFishBoid[];
  abyssalGlowPoints: THREE.Points;
  abyssalGlowMat: THREE.PointsMaterial;
  surfaceY: number;
}

const SURFACE_Y = 12.2;

// Shared scratch objects (zero GC allocations per frame)
const _dummy = new THREE.Object3D();
const _cShallowSky = new THREE.Color(0x1384a8);
const _cMidSky = new THREE.Color(0x074b70);
const _cDeepSky = new THREE.Color(0x03223b);
const _cAbyssSky = new THREE.Color(0x01101f);

const _cShallowKey = new THREE.Color(0xd2fbff);
const _cMidKey = new THREE.Color(0x7ad6f7);
const _cDeepKey = new THREE.Color(0x3289b8);
const _cAbyssKey = new THREE.Color(0x144568);

const _cShallowHemiSky = new THREE.Color(0x52d1f0);
const _cMidHemiSky = new THREE.Color(0x1f8ab5);
const _cDeepHemiSky = new THREE.Color(0x0c4369);
const _cAbyssHemiSky = new THREE.Color(0x041d36);

const _cShallowHemiGnd = new THREE.Color(0x2d6870);
const _cMidHemiGnd = new THREE.Color(0x0c344a);
const _cDeepHemiGnd = new THREE.Color(0x051a2b);
const _cAbyssHemiGnd = new THREE.Color(0x020b14);

const _tmpColorA = new THREE.Color();
const _tmpColorB = new THREE.Color();
const _tmpColorC = new THREE.Color();
const _tmpColorD = new THREE.Color();

let cachedSoftParticleTex: THREE.CanvasTexture | null = null;
let cachedReefRockTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedSeagrassTex: THREE.CanvasTexture | null = null;

function seededNoise(seed: number): number {
  const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getSoftParticleTexture(): THREE.CanvasTexture {
  if (cachedSoftParticleTex) return cachedSoftParticleTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(235, 252, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(186, 238, 252, 0.72)');
  grad.addColorStop(0.75, 'rgba(120, 204, 232, 0.22)');
  grad.addColorStop(1.0, 'rgba(120, 204, 232, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSoftParticleTex = tex;
  return tex;
}

function getReefRockTextures(maxAnisotropy: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedReefRockTex) return cachedReefRockTex;
  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  // Porous marine limestone base with natural calcareous beige-slate-teal patina
  ctx.fillStyle = '#4c5f66';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rockPalette = [
    '#3e5057', // wet limestone crevice
    '#5c6f74', // pale reef rock
    '#6d796f', // calcareous crust
    '#436154', // marine algae film
    '#7b5b67', // encrusting pink coralline algae
    '#5c6252', // olive reef moss
  ];

  for (let i = 0; i < 1400; i++) {
    const x = seededNoise(i * 1.13) * size;
    const y = seededNoise(i * 2.41) * size;
    const r = 3 + seededNoise(i * 3.77) * 20;
    ctx.fillStyle = rockPalette[i % rockPalette.length];
    ctx.globalAlpha = 0.22 + seededNoise(i * 4.19) * 0.28;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Porous coral-rock pitting in bump map
    bCtx.fillStyle = i % 3 === 0 ? '#3d3d3d' : i % 3 === 1 ? '#c6c6c6' : '#969696';
    bCtx.globalAlpha = 0.34;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.6, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fine porous pits
  for (let i = 0; i < 650; i++) {
    const x = seededNoise(i * 5.7 + 91) * size;
    const y = seededNoise(i * 6.3 + 47) * size;
    const r = 1.2 + seededNoise(i * 7.1) * 3.2;
    ctx.fillStyle = '#27353b';
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = '#262626';
    bCtx.globalAlpha = 0.55;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAnisotropy;

  cachedReefRockTex = { map, bumpMap };
  return cachedReefRockTex;
}

function getSeagrassBladeTexture(): THREE.CanvasTexture {
  if (cachedSeagrassTex) return cachedSeagrassTex;
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Draw 3 layered overlapping natural seagrass/kelp ribbons with alpha cutout
  const blades = [
    { cx: 40, bend: -14, width: 22, topY: 16, col0: '#134d3a', col1: '#2f8c66' },
    { cx: 66, bend: 8, width: 24, topY: 6, col0: '#165b42', col1: '#3fa373' },
    { cx: 90, bend: 16, width: 20, topY: 28, col0: '#18543d', col1: '#359469' },
  ];

  blades.forEach((b) => {
    const grad = ctx.createLinearGradient(0, h, 0, b.topY);
    grad.addColorStop(0, b.col0);
    grad.addColorStop(0.65, b.col1);
    grad.addColorStop(1, '#58be88');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(b.cx - b.width * 0.45, h);
    ctx.quadraticCurveTo(b.cx + b.bend * 0.4 - b.width * 0.48, h * 0.55, b.cx + b.bend, b.topY);
    ctx.quadraticCurveTo(b.cx + b.bend * 0.4 + b.width * 0.48, h * 0.55, b.cx + b.width * 0.45, h);
    ctx.closePath();
    ctx.fill();

    // Subtle central midrib vein
    ctx.strokeStyle = 'rgba(130, 224, 170, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.cx, h);
    ctx.quadraticCurveTo(b.cx + b.bend * 0.45, h * 0.55, b.cx + b.bend, b.topY + 4);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSeagrassTex = tex;
  return tex;
}

/**
 * Injects real-time multi-layer Voronoi/interference underwater caustics + depth-based red light absorption
 * directly into any MeshStandardMaterial (seabed terrain, reef boulders) while keeping full PBR shadows & fog.
 */
export function applyUnderwaterCausticsToMaterial(
  mat: THREE.MeshStandardMaterial,
  uniforms: UnderwaterCausticsUniforms,
  causticIntensityScale = 1.0,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCausticTime = uniforms.uTime;
    shader.uniforms.uCausticStrength = uniforms.uCausticStrength;
    shader.uniforms.uOceanDepthFactor = uniforms.uDepthFactor;
    shader.uniforms.uCausticScale = { value: causticIntensityScale };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vOceanWorldPos;
        varying vec3 vOceanWorldNormal;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 oceanWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          oceanWp = instanceMatrix * oceanWp;
        #endif
        oceanWp = modelMatrix * oceanWp;
        vOceanWorldPos = oceanWp.xyz;
        vec3 oceanWn = objectNormal;
        #ifdef USE_INSTANCING
          oceanWn = mat3(instanceMatrix) * oceanWn;
        #endif
        vOceanWorldNormal = normalize(mat3(modelMatrix) * oceanWn);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uCausticTime;
        uniform float uCausticStrength;
        uniform float uOceanDepthFactor;
        uniform float uCausticScale;
        varying vec3 vOceanWorldPos;
        varying vec3 vOceanWorldNormal;

        // Smooth organic dual-layer water refraction caustic web (fast & crisp on mobile/desktop)
        float oceanCausticPattern(vec2 p, float t) {
          vec2 uv1 = p * 0.36 + vec2(t * 0.16, t * 0.11);
          vec2 uv2 = p * 0.44 - vec2(t * 0.13, -t * 0.17);
          float w1 = sin(uv1.x * 3.1 + sin(uv1.y * 2.7 + t * 0.7)) * cos(uv1.y * 3.3 + cos(uv1.x * 2.4 - t * 0.6));
          float w2 = sin(uv2.x * 3.6 - cos(uv2.y * 3.1 + t * 0.85)) * cos(uv2.y * 2.9 + sin(uv2.x * 3.5 + t * 0.55));
          float webA = pow(clamp(1.0 - abs(w1 + w2 * 0.65), 0.0, 1.0), 4.2);

          vec2 uv3 = p * 0.72 + vec2(-t * 0.21, t * 0.19);
          float w3 = sin(uv3.x * 2.8 + cos(uv3.y * 3.2 - t * 0.9)) * sin(uv3.y * 2.9 - sin(uv3.x * 2.6 + t * 0.75));
          float webB = pow(clamp(1.0 - abs(w3), 0.0, 1.0), 5.0);
          return clamp(webA * 0.78 + webB * 0.48, 0.0, 1.35);
        }`,
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Physical underwater depth absorption (red wavelengths absorb fastest below water surface)
        float waterColumnDepth = clamp((11.5 - vOceanWorldPos.y) / 17.0, 0.0, 1.0);
        float redAbsorb = mix(1.0, 0.46, smoothstep(0.15, 0.95, waterColumnDepth + uOceanDepthFactor * 0.25));
        float greenAbsorb = mix(1.0, 0.84, smoothstep(0.35, 1.0, waterColumnDepth + uOceanDepthFactor * 0.25));
        gl_FragColor.rgb *= vec3(redAbsorb, greenAbsorb, 1.0);

        // Live animated sunlit caustics projected onto upward-facing seabed, sand, & coral rocks
        float upFacing = smoothstep(0.12, 0.85, vOceanWorldNormal.y);
        float depthFade = (1.0 - smoothstep(0.45, 0.98, waterColumnDepth)) * (1.0 - uOceanDepthFactor * 0.62);
        float radialFade = 1.0 - smoothstep(19.0, 44.0, length(vOceanWorldPos.xz));
        float caustic = oceanCausticPattern(vOceanWorldPos.xz + vOceanWorldPos.y * 0.18, uCausticTime);
        vec3 causticTint = mix(vec3(0.42, 0.95, 1.0), vec3(0.14, 0.56, 0.85), waterColumnDepth);
        gl_FragColor.rgb += causticTint * caustic * upFacing * depthFade * radialFade * uCausticStrength * uCausticScale * 0.44;

        #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `underwater_caustics_${causticIntensityScale.toFixed(2)}`;
  mat.needsUpdate = true;
}

/**
 * Computes continuous physically inspired underwater lighting, color absorption, and visibility fog
 * across all 4 ocean depth zones (Shallow -> Mid-Water -> Deep -> Abyssal Seabed).
 */
export function computeUnderwaterDepthProfile(
  cameraY: number,
  cameraX: number,
  cameraZ: number,
  stressed: boolean,
  timeOfDay: 'pagi' | 'siang' | 'sore',
): UnderwaterDepthProfile {
  const localFloorY = groundHeightAt('laut', cameraX, cameraZ);
  // Camera height above seabed AND absolute depth below ocean surface (SURFACE_Y = 12.2)
  const depthBelowSurface = THREE.MathUtils.clamp((SURFACE_Y - cameraY) / 14.5, 0, 1);
  // Also factor in local bathymetry (shallow terrace vs deep benthic drop-off)
  const seabedDrop = THREE.MathUtils.clamp((-0.5 - localFloorY) / 4.2, 0, 1);
  // Combined smooth depth factor [0..1]:
  // ~0.12 near upper sunlit surface, ~0.35 in standard reef orbit, ~0.72 near deep canyon, ~1.0 at abyssal trench
  const depthFactor = THREE.MathUtils.clamp(depthBelowSurface * 0.78 + seabedDrop * 0.30, 0, 1);

  // Piece-wise 4-zone color interpolation (Shallow -> Mid -> Deep -> Abyss)
  const blend4 = (out: THREE.Color, c0: THREE.Color, c1: THREE.Color, c2: THREE.Color, c3: THREE.Color, t: number) => {
    if (t < 0.35) {
      out.copy(c0).lerp(c1, t / 0.35);
    } else if (t < 0.72) {
      out.copy(c1).lerp(c2, (t - 0.35) / 0.37);
    } else {
      out.copy(c2).lerp(c3, (t - 0.72) / 0.28);
    }
    return out;
  };

  blend4(_tmpColorA, _cShallowSky, _cMidSky, _cDeepSky, _cAbyssSky, depthFactor);
  blend4(_tmpColorB, _cShallowKey, _cMidKey, _cDeepKey, _cAbyssKey, depthFactor);
  blend4(_tmpColorC, _cShallowHemiSky, _cMidHemiSky, _cDeepHemiSky, _cAbyssHemiSky, depthFactor);
  blend4(_tmpColorD, _cShallowHemiGnd, _cMidHemiGnd, _cDeepHemiGnd, _cAbyssHemiGnd, depthFactor);

  // Subtle time-of-day modulation (bright noon penetration vs softer morning/golden-hour teal)
  const timeSunMult = timeOfDay === 'siang' ? 1.12 : timeOfDay === 'pagi' ? 1.0 : 0.86;
  if (timeOfDay === 'sore') {
    _tmpColorA.multiplyScalar(0.86);
    _tmpColorB.offsetHSL(-0.02, 0.05, -0.05);
  }

  // Murky turquoise-olive turbidity when ecosystem disturbance stresses coral reefs
  if (stressed) {
    _tmpColorA.lerp(new THREE.Color(0x1f3a3c), 0.45);
    _tmpColorB.lerp(new THREE.Color(0x6d9996), 0.35);
  }

  const baseFogDensity =
    depthFactor < 0.35
      ? THREE.MathUtils.lerp(0.0155, 0.0225, depthFactor / 0.35)
      : depthFactor < 0.72
        ? THREE.MathUtils.lerp(0.0225, 0.0315, (depthFactor - 0.35) / 0.37)
        : THREE.MathUtils.lerp(0.0315, 0.041, (depthFactor - 0.72) / 0.28);

  return {
    depthFactor,
    skyHex: _tmpColorA.getHex(),
    fogDensity: stressed ? baseFogDensity + 0.0065 : baseFogDensity,
    keyHex: _tmpColorB.getHex(),
    keyIntensity: THREE.MathUtils.lerp(2.15, 0.42, Math.pow(depthFactor, 0.88)) * timeSunMult,
    hemiSkyHex: _tmpColorC.getHex(),
    hemiGroundHex: _tmpColorD.getHex(),
    hemiIntensity: THREE.MathUtils.lerp(1.12, 0.34, depthFactor) * (stressed ? 0.85 : 1.0),
    ambientIntensity: THREE.MathUtils.lerp(0.24, 0.12, depthFactor),
    rimHex: depthFactor > 0.65 ? 0x1e5c8a : 0x56c8f5,
    rimIntensity: THREE.MathUtils.lerp(0.62, 0.22, depthFactor),
    exposure: THREE.MathUtils.lerp(1.06, 0.86, depthFactor),
  };
}

/**
 * Builds the complete layered 3D underwater ocean environment attached to `activeWorldGroup`.
 */
export function buildUnderwaterOceanLayer(options: {
  maxAnisotropy: number;
  lowPower: boolean;
  causticsUniforms: UnderwaterCausticsUniforms;
  staticObstacles: Array<{ x: number; z: number; radius: number }>;
}): UnderwaterOceanRig {
  const { maxAnisotropy, lowPower, causticsUniforms, staticObstacles } = options;
  const group = new THREE.Group();
  group.name = 'underwater_ocean_environment';

  // ---------------------------------------------------------------------------
  // 1. ANIMATED OCEAN SURFACE UNDERSIDE (Snell's Window + Shimmering Waves)
  // ---------------------------------------------------------------------------
  const surfaceGeo = new THREE.PlaneGeometry(110, 110, lowPower ? 24 : 44, lowPower ? 24 : 44);
  surfaceGeo.rotateX(Math.PI / 2); // Faces downward toward underwater diver!
  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDepthFactor: { value: 0.35 },
      uSunDir: { value: new THREE.Vector3(0.38, 0.86, 0.32).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;
      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 0.24 + uTime * 1.15) * cos(pos.z * 0.21 - uTime * 0.88) * 0.42;
        float w2 = sin((pos.x * 0.45 - pos.z * 0.38) + uTime * 1.65) * 0.22;
        float w3 = cos((pos.x * 0.78 + pos.z * 0.72) - uTime * 2.2) * 0.09;
        pos.y += w1 + w2 + w3;
        vWaveH = w1 + w2 + w3;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uDepthFactor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec3 viewVec = normalize(vWorldPos - cameraPosition);
        // Snell's window cone overhead (critical angle ~48.6 deg in water)
        float upDot = clamp(viewVec.y, 0.0, 1.0);
        float snellWindow = smoothstep(0.32, 0.82, upDot);
        float sunCore = pow(max(0.0, dot(viewVec, normalize(uSunDir))), 14.0);
        float sunHalo = pow(max(0.0, dot(viewVec, normalize(uSunDir))), 3.5);

        // Sparkling wave ripple facets on underside of water
        vec2 p = vWorldPos.xz * 0.32;
        float r1 = sin(p.x * 2.4 + uTime * 1.3 + sin(p.y * 2.1 - uTime * 0.9));
        float r2 = cos(p.y * 2.8 - uTime * 1.1 + cos(p.x * 2.3 + uTime * 1.2));
        float ripple = smoothstep(0.1, 0.95, (r1 * r2) * 0.5 + 0.5);
        float sparkle = pow(ripple, 5.0) * (0.45 + snellWindow * 0.9);

        vec3 deepReflect = vec3(0.02, 0.16, 0.28);
        vec3 shallowTurquoise = vec3(0.14, 0.68, 0.84);
        vec3 sunGlow = vec3(0.84, 0.99, 1.0);

        vec3 col = mix(deepReflect, shallowTurquoise, snellWindow * (0.85 - uDepthFactor * 0.42));
        col += vec3(0.24, 0.82, 0.92) * ripple * 0.26 * (1.0 - uDepthFactor * 0.45);
        col += sunGlow * (sunCore * 1.15 + sunHalo * 0.36 + sparkle * 0.55) * (1.0 - uDepthFactor * 0.55);

        float distFade = 1.0 - smoothstep(22.0, 52.0, length(vWorldPos.xz));
        float alpha = clamp((0.36 + snellWindow * 0.38 + sunCore * 0.22) * distFade, 0.0, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.position.y = SURFACE_Y;
  surfaceMesh.renderOrder = 3;
  group.add(surfaceMesh);

  // ---------------------------------------------------------------------------
  // 2. VOLUMETRIC UNDERWATER GOD RAYS (3D Fresnel-Faded Sunbeams)
  // ---------------------------------------------------------------------------
  const godRayMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDepthFactor: { value: 0.35 },
      uRayColor: { value: new THREE.Color(0x6ee7ff) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uDepthFactor;
      uniform vec3 uRayColor;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Smooth cylindrical Fresnel falloff so beam edges are completely volumetric and feather-soft
        float edgeSoft = pow(abs(dot(normalize(vWorldNormal), viewDir)), 1.75);
        // Fade gently at water surface and softly dissolve near seabed
        float topFade = smoothstep(1.0, 0.72, vUv.y);
        float bottomFade = smoothstep(0.0, 0.55, vUv.y);
        float verticalGrad = topFade * bottomFade * (0.45 + 0.55 * vUv.y);

        // Moving shimmer bands refracted by overhead waves
        float shimmer1 = 0.68 + 0.32 * sin(vUv.x * 18.84 + uTime * 0.85 + vWorldPos.x * 0.25);
        float shimmer2 = 0.75 + 0.25 * cos(vUv.x * 12.56 - uTime * 0.62 + vUv.y * 5.0);
        float depthAtten = clamp(1.08 - uDepthFactor * 0.82, 0.14, 1.08);

        float alpha = edgeSoft * verticalGrad * shimmer1 * shimmer2 * depthAtten * 0.145;
        vec3 col = mix(vec3(0.18, 0.72, 0.94), uRayColor, vUv.y);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const rayCount = lowPower ? 10 : 16;
  const rayBaseGeo = new THREE.CylinderGeometry(0.45, 2.35, 15.6, 14, 1, true);
  rayBaseGeo.userData.shared = false;
  for (let i = 0; i < rayCount; i++) {
    const angle = (i / rayCount) * Math.PI * 2 + (i % 3) * 0.24;
    const radius = 2.4 + seededNoise(i * 3.17) * 14.5;
    const rx = Math.cos(angle) * radius;
    const rz = Math.sin(angle) * radius;
    const shaft = new THREE.Mesh(rayBaseGeo, godRayMat);
    const widthScale = 0.72 + seededNoise(i * 4.91) * 0.85;
    shaft.scale.set(widthScale, 1.0, widthScale);
    shaft.position.set(rx, 4.9, rz);
    // Subtle sun-refraction slant matching keyLight direction
    shaft.rotation.set(0.14 + (seededNoise(i * 2.1) - 0.5) * 0.06, angle, -0.22 + (seededNoise(i * 1.7) - 0.5) * 0.06);
    shaft.renderOrder = 4;
    group.add(shaft);
  }

  // ---------------------------------------------------------------------------
  // 3. SCULPTED REEF LIMESTONE BOULDERS, CANYON WALLS & ENCRUSTED SHELVES
  // ---------------------------------------------------------------------------
  const rockTex = getReefRockTextures(maxAnisotropy);
  const reefRockMat = new THREE.MeshStandardMaterial({
    map: rockTex.map,
    bumpMap: rockTex.bumpMap,
    bumpScale: 0.26,
    roughness: 0.88,
    metalness: 0.04,
    vertexColors: true,
    envMapIntensity: 0.65,
  });
  applyUnderwaterCausticsToMaterial(reefRockMat, causticsUniforms, 0.92);

  // Create sculpted organic limestone rock geometry with bottom-crevice ambient occlusion vertex shading
  const makeReefBoulderGeo = (seed: number, radius: number, detail: number): THREE.BufferGeometry => {
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const disp =
        1.0 +
        0.22 * Math.sin(x * 1.7 + seed) * Math.cos(z * 1.5 - seed * 0.7) +
        0.13 * Math.sin(y * 2.6 + x * 1.9 + seed * 1.3);
      x *= disp * 1.18;
      z *= disp * 1.08;
      // Gently terrace the top for natural reef shelves and flatten the buried base
      y = y < 0 ? y * 0.58 * disp : y * 0.84 * disp;
      pos.setXYZ(i, x, y, z);

      // Ambient occlusion gradient: darker crevices at bottom, sun-washed calcareous top
      const ao = THREE.MathUtils.clamp(0.56 + (y / Math.max(0.2, radius) + 0.65) * 0.42, 0.44, 1.08);
      colors[i * 3] = ao * 0.96;
      colors[i * 3 + 1] = ao * 1.0;
      colors[i * 3 + 2] = ao * 1.03;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  };

  const boulderVariants = [
    makeReefBoulderGeo(1.2, 1.35, lowPower ? 1 : 2),
    makeReefBoulderGeo(3.7, 1.65, lowPower ? 1 : 2),
    makeReefBoulderGeo(6.4, 1.15, lowPower ? 1 : 2),
  ];

  // Midground sculpted coral-reef rock outcrops
  const reefRockCount = lowPower ? 10 : 16;
  for (let i = 0; i < reefRockCount; i++) {
    const angle = (i / reefRockCount) * Math.PI * 2 + 0.32;
    const dist = 6.8 + seededNoise(i * 7.31) * 12.2;
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const ry = groundHeightAt('laut', rx, rz);
    const scale = 0.72 + seededNoise(i * 2.93) * 1.15;
    const boulder = new THREE.Mesh(boulderVariants[i % boulderVariants.length], reefRockMat);
    boulder.position.set(rx, ry + 0.22 * scale, rz);
    boulder.scale.set(scale * (0.9 + seededNoise(i * 4.1) * 0.45), scale * 0.78, scale);
    boulder.rotation.set((seededNoise(i * 8.1) - 0.5) * 0.2, seededNoise(i * 5.3) * Math.PI * 2, (seededNoise(i * 6.7) - 0.5) * 0.2);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    group.add(boulder);
    staticObstacles.push({ x: rx, z: rz, radius: 1.05 * scale });
  }

  // Deep underwater perimeter reef ridge & canyon walls (creates authentic deep-ocean horizon depth)
  const ridgeCount = lowPower ? 12 : 18;
  for (let i = 0; i < ridgeCount; i++) {
    const angle = (i / ridgeCount) * Math.PI * 2 + 0.14;
    const dist = 23.0 + (i % 3) * 4.2;
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const ry = groundHeightAt('laut', rx, rz);
    const scale = 2.4 + seededNoise(i * 9.17) * 2.2;
    const crag = new THREE.Mesh(boulderVariants[(i + 1) % boulderVariants.length], reefRockMat);
    crag.position.set(rx, ry + 0.65 * scale * 0.45, rz);
    crag.scale.set(scale * 1.25, scale * (0.95 + (i % 3) * 0.35), scale * 1.1);
    crag.rotation.y = angle + seededNoise(i * 3.3);
    crag.receiveShadow = true;
    group.add(crag);
  }

  // ---------------------------------------------------------------------------
  // 4. GPU CURRENT-SWAYING SEAGRASS & KELP MEADOWS (InstancedMesh + Vertex Shader)
  // ---------------------------------------------------------------------------
  const seagrassUniforms = {
    uTime: { value: 0 },
    uDepthFactor: { value: 0.35 },
  };
  const seagrassTex = getSeagrassBladeTexture();
  const seagrassMat = new THREE.MeshStandardMaterial({
    map: seagrassTex,
    alphaTest: 0.38,
    roughness: 0.58,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  seagrassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTime = seagrassUniforms.uTime;
    shader.uniforms.uOceanDepthFactor = seagrassUniforms.uDepthFactor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSwayTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          instOrigin = instanceMatrix * instOrigin;
        #endif
        float heightFrac = clamp(position.y / 1.85, 0.0, 1.0);
        float bendFactor = heightFrac * heightFrac;
        float surgePhase = uSwayTime * 1.45 + instOrigin.x * 0.24 + instOrigin.z * 0.21;
        float flutter = sin(uSwayTime * 2.9 + instOrigin.x * 0.7 + heightFrac * 4.0) * 0.08;
        transformed.x += (sin(surgePhase) * 0.36 + flutter) * bendFactor;
        transformed.z += (cos(surgePhase * 0.78) * 0.22) * bendFactor;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uOceanDepthFactor;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Subtle translucent backlit teal-green underwater leaf glow
        gl_FragColor.rgb += vec3(0.02, 0.11, 0.09) * (1.0 - uOceanDepthFactor * 0.65);
        #include <dithering_fragment>`,
      );
  };
  seagrassMat.customProgramCacheKey = () => 'underwater_seagrass_sway_v1';

  // Crossed 2-plane segmented frond tuft so blades bend smoothly along height
  const buildSeagrassTuftGeo = (): THREE.BufferGeometry => {
    const p1 = new THREE.PlaneGeometry(0.95, 1.85, 1, 5);
    p1.translate(0, 0.925, 0);
    const p2 = new THREE.PlaneGeometry(0.95, 1.85, 1, 5);
    p2.rotateY(Math.PI * 0.5);
    p2.translate(0, 0.925, 0);

    const pos1 = p1.attributes.position as THREE.BufferAttribute;
    const pos2 = p2.attributes.position as THREE.BufferAttribute;
    const uv1 = p1.attributes.uv as THREE.BufferAttribute;
    const uv2 = p2.attributes.uv as THREE.BufferAttribute;
    const norm1 = p1.attributes.normal as THREE.BufferAttribute;
    const norm2 = p2.attributes.normal as THREE.BufferAttribute;

    const totalVerts = pos1.count + pos2.count;
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    positions.set(pos1.array as Float32Array, 0);
    positions.set(pos2.array as Float32Array, pos1.count * 3);
    normals.set(norm1.array as Float32Array, 0);
    normals.set(norm2.array as Float32Array, norm1.count * 3);
    uvs.set(uv1.array as Float32Array, 0);
    uvs.set(uv2.array as Float32Array, uv1.count * 2);

    const idx1 = p1.index!.array;
    const idx2 = p2.index!.array;
    const indices = new Uint16Array(idx1.length + idx2.length);
    indices.set(idx1, 0);
    for (let i = 0; i < idx2.length; i++) {
      indices[idx1.length + i] = idx2[i] + pos1.count;
    }

    p1.dispose();
    p2.dispose();

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    return merged;
  };

  const grassCount = lowPower ? 140 : 280;
  const seagrassGeo = buildSeagrassTuftGeo();
  const seagrassMesh = new THREE.InstancedMesh(seagrassGeo, seagrassMat, grassCount);
  seagrassMesh.receiveShadow = true;
  const tintCol = new THREE.Color();

  for (let i = 0; i < grassCount; i++) {
    const clusterId = Math.floor(i / 7);
    const clusterAngle = clusterId * 2.39996;
    const clusterRad = 3.2 + Math.sqrt((clusterId + 1) / (grassCount / 7)) * 16.5;
    const gx = Math.cos(clusterAngle) * clusterRad + (seededNoise(i * 3.1) - 0.5) * 3.6;
    const gz = Math.sin(clusterAngle) * clusterRad + (seededNoise(i * 5.7) - 0.5) * 3.6;
    const gy = groundHeightAt('laut', gx, gz);

    const sx = 0.65 + seededNoise(i * 2.3) * 0.78;
    const sy = 0.55 + seededNoise(i * 4.7) * 1.25;
    _dummy.position.set(gx, gy - 0.05, gz);
    _dummy.rotation.set(
      (seededNoise(i * 6.1) - 0.5) * 0.16,
      seededNoise(i * 7.9) * Math.PI * 2,
      (seededNoise(i * 8.3) - 0.5) * 0.16,
    );
    _dummy.scale.set(sx, sy, sx);
    _dummy.updateMatrix();
    seagrassMesh.setMatrixAt(i, _dummy.matrix);

    // Subtle organic seagrass hue variation (deep emerald, olive kelp, sunlit sea-green)
    tintCol.setHSL(0.41 + (seededNoise(i * 9.7) - 0.5) * 0.07, 0.45 + seededNoise(i * 1.9) * 0.22, 0.72 + seededNoise(i * 2.7) * 0.28);
    seagrassMesh.setColorAt(i, tintCol);
  }
  seagrassMesh.instanceMatrix.needsUpdate = true;
  if (seagrassMesh.instanceColor) seagrassMesh.instanceColor.needsUpdate = true;
  seagrassMesh.computeBoundingSphere();
  group.add(seagrassMesh);

  // ---------------------------------------------------------------------------
  // 5. MULTI-LAYER DRIFTING MARINE SNOW & PLANKTON + DEEP BIOLUMINESCENCE
  // ---------------------------------------------------------------------------
  const particleTex = getSoftParticleTexture();
  const snowSpecs = [
    { count: lowPower ? 140 : 280, size: 0.11, opacity: 0.52, color: 0xbcefff, speedX: 0.28, speedY: -0.05, speedZ: 0.14 },
    { count: lowPower ? 90 : 180, size: 0.19, opacity: 0.36, color: 0xdff8ff, speedX: 0.18, speedY: 0.04, speedZ: -0.11 },
    { count: lowPower ? 70 : 130, size: 0.075, opacity: 0.64, color: 0x89e2f8, speedX: -0.14, speedY: 0.02, speedZ: 0.19 },
  ];

  const snowLayers: MarineSnowLayer[] = snowSpecs.map((spec, layerIdx) => {
    const positions = new Float32Array(spec.count * 3);
    const basePositions = new Float32Array(spec.count * 3);
    const phases = new Float32Array(spec.count);
    for (let i = 0; i < spec.count; i++) {
      const x = (seededNoise(i * 1.9 + layerIdx * 100) - 0.5) * 44;
      const y = -2.8 + seededNoise(i * 3.1 + layerIdx * 200) * 14.0;
      const z = (seededNoise(i * 5.3 + layerIdx * 300) - 0.5) * 44;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
      phases[i] = seededNoise(i * 7.7 + layerIdx * 50) * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: particleTex,
      color: spec.color,
      size: spec.size,
      transparent: true,
      opacity: spec.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    group.add(points);

    return {
      points,
      driftSpeedX: spec.speedX,
      driftSpeedY: spec.speedY,
      driftSpeedZ: spec.speedZ,
      basePositions,
      phases,
      material: mat,
      baseOpacity: spec.opacity,
    };
  });

  // Subtle deep-sea bioluminescent micro-specks that softly emerge only in deep/abyssal depths
  const bioCount = lowPower ? 55 : 100;
  const bioPos = new Float32Array(bioCount * 3);
  for (let i = 0; i < bioCount; i++) {
    bioPos[i * 3] = (seededNoise(i * 2.1 + 77) - 0.5) * 38;
    bioPos[i * 3 + 1] = -3.4 + seededNoise(i * 4.3 + 99) * 7.5;
    bioPos[i * 3 + 2] = (seededNoise(i * 6.5 + 131) - 0.5) * 38;
  }
  const bioGeo = new THREE.BufferGeometry();
  bioGeo.setAttribute('position', new THREE.BufferAttribute(bioPos, 3));
  const abyssalGlowMat = new THREE.PointsMaterial({
    map: particleTex,
    color: 0x38f9d7,
    size: 0.16,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const abyssalGlowPoints = new THREE.Points(bioGeo, abyssalGlowMat);
  abyssalGlowPoints.frustumCulled = false;
  group.add(abyssalGlowPoints);

  // ---------------------------------------------------------------------------
  // 6. RISING TRANSLUCENT AIR BUBBLES (InstancedMesh, Helical Ascent)
  // ---------------------------------------------------------------------------
  const bubbleCount = lowPower ? 85 : 165;
  const bubbleGeo = new THREE.SphereGeometry(1, 10, 8);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff9ff,
    emissive: 0x1d7a9c,
    emissiveIntensity: 0.25,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const bubbleMesh = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
  bubbleMesh.frustumCulled = false;
  bubbleMesh.renderOrder = 5;

  // Place natural bubble stream vents near coral & reef rock clusters plus scattered free bubbles
  const ventCenters = [
    [-4.8, 3.6],
    [5.2, -2.9],
    [-2.1, -6.4],
    [7.5, 5.1],
    [-7.8, -3.2],
    [1.8, 7.6],
    [9.4, -7.8],
  ];

  const bubbles: BubbleInstance[] = [];
  for (let i = 0; i < bubbleCount; i++) {
    const inVent = i < bubbleCount * 0.65;
    let bx: number;
    let bz: number;
    if (inVent) {
      const v = ventCenters[i % ventCenters.length];
      bx = v[0] + (seededNoise(i * 3.9) - 0.5) * 1.1;
      bz = v[1] + (seededNoise(i * 5.1) - 0.5) * 1.1;
    } else {
      bx = (seededNoise(i * 2.7) - 0.5) * 32;
      bz = (seededNoise(i * 6.3) - 0.5) * 32;
    }
    const floorY = groundHeightAt('laut', bx, bz) + 0.15;
    const ceilingY = SURFACE_Y - 0.35;
    const startY = floorY + seededNoise(i * 8.1) * (ceilingY - floorY);
    bubbles.push({
      x: bx,
      y: startY,
      z: bz,
      baseX: bx,
      baseZ: bz,
      speed: 0.65 + seededNoise(i * 4.4) * 1.15,
      radius: 0.032 + seededNoise(i * 9.2) * 0.072,
      phase: seededNoise(i * 11.3) * Math.PI * 2,
      wobbleAmp: 0.08 + seededNoise(i * 7.5) * 0.18,
      floorY,
      ceilingY,
    });
  }
  group.add(bubbleMesh);

  // ---------------------------------------------------------------------------
  // 7. BACKGROUND TROPICAL REEF FISH SCHOOLS (1 Draw Call InstancedMesh)
  // ---------------------------------------------------------------------------
  const buildSmallReefFishGeo = (): THREE.BufferGeometry => {
    // Sleek sculpted diamond-fusiform body + forked caudal tail (+X forward)
    const shape = new THREE.Shape();
    shape.moveTo(0.32, 0.0);
    shape.quadraticCurveTo(0.16, 0.16, -0.06, 0.14);
    shape.quadraticCurveTo(-0.22, 0.08, -0.32, 0.035);
    shape.lineTo(-0.46, 0.15);
    shape.lineTo(-0.38, 0.0);
    shape.lineTo(-0.46, -0.15);
    shape.lineTo(-0.32, -0.035);
    shape.quadraticCurveTo(-0.18, -0.13, 0.08, -0.12);
    shape.quadraticCurveTo(0.24, -0.08, 0.32, 0.0);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.035,
    });
    geo.center();
    return geo;
  };

  const schoolCount = lowPower ? 38 : 68;
  const schoolFishGeo = buildSmallReefFishGeo();
  const schoolFishMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const schoolFishMesh = new THREE.InstancedMesh(schoolFishGeo, schoolFishMat, schoolCount);
  schoolFishMesh.frustumCulled = false;

  const schoolCenters = [
    { x: -4.2, z: 2.5, y: 2.8, rx: 4.5, rz: 3.4, palette: [0x38bdf8, 0x22d3ee, 0x7dd3fc] },
    { x: 5.5, z: -3.2, y: 4.4, rx: 5.2, rz: 4.0, palette: [0xfbbf24, 0xf59e0b, 0xfde047] },
    { x: 0.5, z: 5.8, y: 6.2, rx: 6.4, rz: 4.2, palette: [0x60a5fa, 0x38bdf8, 0xc084fc] },
    { x: -6.5, z: -5.4, y: 1.8, rx: 3.8, rz: 3.2, palette: [0xfb7185, 0xf97316, 0xfdba74] },
  ];

  const schoolFish: ReefFishBoid[] = [];
  const fishColor = new THREE.Color();
  for (let i = 0; i < schoolCount; i++) {
    const sc = schoolCenters[i % schoolCenters.length];
    const spread = 1.6;
    schoolFish.push({
      centerX: sc.x + (seededNoise(i * 2.3) - 0.5) * spread,
      centerZ: sc.z + (seededNoise(i * 4.1) - 0.5) * spread,
      radiusX: sc.rx * (0.78 + seededNoise(i * 3.7) * 0.44),
      radiusZ: sc.rz * (0.78 + seededNoise(i * 5.9) * 0.44),
      baseY: sc.y + (seededNoise(i * 6.7) - 0.5) * 1.4,
      speed: (0.28 + seededNoise(i * 8.3) * 0.16) * (i % 2 === 0 ? 1 : -1),
      phase: seededNoise(i * 1.7) * Math.PI * 2,
      verticalAmp: 0.25 + seededNoise(i * 9.1) * 0.35,
      scale: 0.42 + seededNoise(i * 7.3) * 0.38,
      bankSign: i % 2 === 0 ? 1 : -1,
    });
    fishColor.setHex(sc.palette[i % sc.palette.length]);
    schoolFishMesh.setColorAt(i, fishColor);
  }
  if (schoolFishMesh.instanceColor) schoolFishMesh.instanceColor.needsUpdate = true;
  group.add(schoolFishMesh);

  return {
    group,
    surfaceMat,
    godRayMat,
    seagrassMat,
    seagrassUniforms,
    causticsUniforms,
    snowLayers,
    bubbleMesh,
    bubbles,
    schoolFishMesh,
    schoolFish,
    abyssalGlowPoints,
    abyssalGlowMat,
    surfaceY: SURFACE_Y,
  };
}

/**
 * Per-frame zero-allocation animation for the underwater ocean environment:
 * ripples surface, drifts marine snow at layered speeds, rises air bubbles helically,
 * swims tropical fish schools with body wiggle, and syncs caustics & depth absorption.
 */
export function updateUnderwaterOcean(
  rig: UnderwaterOceanRig,
  t: number,
  dt: number,
  depthFactor: number,
  sunDir: THREE.Vector3,
  stressed: boolean,
): void {
  // 1. Sync shaders (surface Snell's window, volumetric god rays, seabed caustics, seagrass surge)
  rig.surfaceMat.uniforms.uTime.value = t;
  rig.surfaceMat.uniforms.uDepthFactor.value = depthFactor;
  rig.surfaceMat.uniforms.uSunDir.value.copy(sunDir);

  rig.godRayMat.uniforms.uTime.value = t;
  rig.godRayMat.uniforms.uDepthFactor.value = depthFactor;
  rig.godRayMat.uniforms.uRayColor.value.setHex(stressed ? 0x6ba6a8 : depthFactor > 0.6 ? 0x38a3d8 : 0x7ef2ff);

  rig.causticsUniforms.uTime.value = t;
  rig.causticsUniforms.uDepthFactor.value = depthFactor;
  rig.causticsUniforms.uCausticStrength.value = stressed ? 0.45 : 1.05;
  rig.causticsUniforms.uSunDir.value.copy(sunDir);

  rig.seagrassUniforms.uTime.value = t;
  rig.seagrassUniforms.uDepthFactor.value = depthFactor;

  // 2. Multi-layer marine snow & plankton drift at distinct ocean current velocities
  for (let l = 0; l < rig.snowLayers.length; l++) {
    const layer = rig.snowLayers[l];
    const posAttr = layer.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const base = layer.basePositions;
    const phases = layer.phases;
    const count = phases.length;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const ph = phases[i];
      // Seamless wrapping drift across 44m water volume
      let x = base[i3] + t * layer.driftSpeedX + Math.sin(t * 0.45 + ph) * 0.65;
      let y = base[i3 + 1] + t * layer.driftSpeedY + Math.cos(t * 0.52 + ph) * 0.32;
      let z = base[i3 + 2] + t * layer.driftSpeedZ + Math.cos(t * 0.38 + ph * 1.3) * 0.55;

      x = ((((x + 22) % 44) + 44) % 44) - 22;
      z = ((((z + 22) % 44) + 44) % 44) - 22;
      y = ((((y + 3.0) % 14.5) + 14.5) % 14.5) - 3.0;

      arr[i3] = x;
      arr[i3 + 1] = y;
      arr[i3 + 2] = z;
    }
    posAttr.needsUpdate = true;

    // Marine snow catches light more noticeably in mid-depth water, softens in abyssal darkness
    const depthVis = depthFactor < 0.5 ? 0.88 + depthFactor * 0.45 : 1.1 - (depthFactor - 0.5) * 0.72;
    layer.material.opacity = THREE.MathUtils.clamp(layer.baseOpacity * depthVis, 0.14, 0.78);
  }

  // Deep-zone bioluminescent plankton softly glows in deep/abyssal zones
  rig.abyssalGlowPoints.rotation.y = t * 0.015;
  rig.abyssalGlowMat.opacity = THREE.MathUtils.smoothstep(depthFactor, 0.45, 0.92) * (0.38 + 0.16 * Math.sin(t * 1.6));

  // 3. Rising air bubbles with organic helical wobble & slight pressure expansion
  const bubbles = rig.bubbles;
  for (let i = 0; i < bubbles.length; i++) {
    const b = bubbles[i];
    b.y += b.speed * dt;
    if (b.y > b.ceilingY) {
      b.y = b.floorY;
    }
    const riseFrac = THREE.MathUtils.clamp((b.y - b.floorY) / Math.max(1, b.ceilingY - b.floorY), 0, 1);
    const wobbleX = Math.sin(t * 2.4 + b.phase + b.y * 0.9) * b.wobbleAmp;
    const wobbleZ = Math.cos(t * 2.1 + b.phase * 1.3 + b.y * 0.8) * b.wobbleAmp;
    const scale = b.radius * (0.85 + riseFrac * 0.55);

    _dummy.position.set(b.baseX + wobbleX, b.y, b.baseZ + wobbleZ);
    _dummy.rotation.set(0, 0, 0);
    // Subtle oblate squashing as bubbles rise through water
    _dummy.scale.set(scale * 1.08, scale * 0.9, scale * 1.08);
    _dummy.updateMatrix();
    rig.bubbleMesh.setMatrixAt(i, _dummy.matrix);
  }
  rig.bubbleMesh.instanceMatrix.needsUpdate = true;

  // 4. Natural schooling reef fish with fluid sinusoidal swimming & tail-body wiggle
  const school = rig.schoolFish;
  for (let i = 0; i < school.length; i++) {
    const f = school[i];
    const ang = t * f.speed + f.phase;
    const x = f.centerX + Math.cos(ang) * f.radiusX;
    const z = f.centerZ + Math.sin(ang) * f.radiusZ;
    const floorClearY = groundHeightAt('laut', x, z) + 0.75;
    const y = Math.max(floorClearY, f.baseY + Math.sin(t * 1.35 + f.phase) * f.verticalAmp);

    // Velocity tangent for natural forward heading
    const vx = -Math.sin(ang) * f.radiusX * f.speed;
    const vz = Math.cos(ang) * f.radiusZ * f.speed;
    const vy = Math.cos(t * 1.35 + f.phase) * f.verticalAmp * 1.35;
    const heading = Math.atan2(-vz, vx);
    const pitch = THREE.MathUtils.clamp(vy * 0.25, -0.28, 0.28);
    // Subtle rapid swimming tail-body yaw oscillation
    const wiggle = Math.sin(t * 8.5 + f.phase * 3.0) * 0.14;

    _dummy.position.set(x, y, z);
    _dummy.rotation.set(f.bankSign * 0.14, heading + wiggle, pitch);
    _dummy.scale.setScalar(f.scale);
    _dummy.updateMatrix();
    rig.schoolFishMesh.setMatrixAt(i, _dummy.matrix);
  }
  rig.schoolFishMesh.instanceMatrix.needsUpdate = true;
}
