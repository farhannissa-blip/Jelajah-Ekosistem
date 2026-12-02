import * as THREE from 'three';
import { SelectedEntity } from '../types/ecosystem';
import { groundHeightAt, RAINFOREST_WATER_BASE_Y, rainforestWaterSurfaceY } from './terrain';

/**
 * Photorealistic PBR Sumatran Rainforest Environment Builder & Animator.
 *
 * Visual architecture:
 * - Physically calibrated sRGB botanical textures (mossy bark, multi-leaflet dipterocarp sprays,
 *   pinnate sword ferns, waxy broadleaf Alocasia, tropical forest grass tufts, mossy volcanic basalt,
 *   dappled canopy floor light pools, flowing river ripples, and luminous humid mist).
 * - Two-sided PBR Foliage Shader Extension (`onBeforeCompile`) providing backlit chlorophyll
 *   subsurface translucency, soft canopy-bounce shadow fill (zero black silhouettes!), and
 *   root-anchored wind sway directly in vertex space.
 * - Lightweight 3D Volumetric Shader Sun Rays (Fresnel-faded open tapered cones with internal
 *   canopy-gap light striations) synchronized to directional sunlight + matching dappled floor light pools.
 */

export interface RainforestMistLayer {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  baseY: number;
  speedX: number;
  speedZ: number;
  phase: number;
  baseOpacity: number;
}

export interface RainforestSunbeam {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  baseX: number;
  baseY: number;
  baseZ: number;
  length: number;
  baseOpacity: number;
  phase: number;
}

export interface RainforestFloorLightPatch {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  baseOpacity: number;
  phase: number;
}

export interface RainforestLiana {
  mesh: THREE.Mesh;
  phase: number;
  amp: number;
}

export interface RainforestBird {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radius: number;
  altitude: number;
  angle: number;
  speed: number;
  flapSpeed: number;
  phase: number;
}

export interface ClimbableTreeBranch {
  startU: number;
  curve: THREE.CatmullRomCurve3;
  radius: number;
}

export interface ClimbableTreeTarget {
  x: number;
  y: number;
  z: number;
  height: number;
  baseRadius: number;
  trunkCurve: THREE.CatmullRomCurve3;
  branches: ClimbableTreeBranch[];
}

export interface SumatranRainforestRig {
  group: THREE.Group;
  mistLayers: RainforestMistLayer[];
  sunbeams: RainforestSunbeam[];
  floorLightPatches: RainforestFloorLightPatch[];
  lianas: RainforestLiana[];
  birds: RainforestBird[];
  waterMesh: THREE.Mesh | null;
  waterNormalTex: THREE.CanvasTexture | null;
  waterColorTex: THREE.CanvasTexture | null;
}

interface BotanicalTextureSet {
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  canopyLeafMap: THREE.CanvasTexture;
  fernFrondMap: THREE.CanvasTexture;
  broadleafMap: THREE.CanvasTexture;
  grassTuftMap: THREE.CanvasTexture;
  mossRockMap: THREE.CanvasTexture;
  mossRockBump: THREE.CanvasTexture;
  mistMap: THREE.CanvasTexture;
  dappleLightMap: THREE.CanvasTexture;
  waterColorMap: THREE.CanvasTexture;
  waterBumpMap: THREE.CanvasTexture;
}

// Shared reactive uniforms for all Sumatran rainforest foliage materials (zero per-frame allocations)
const foliageSharedUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.62, 0.72, 0.32).normalize() },
  uSunColor: { value: new THREE.Color(0xfff1c7) },
};

const _upAxis = new THREE.Vector3(0, 1, 0);
const _beamQuat = new THREE.Quaternion();
const _sunColorTmp = new THREE.Color();
const _warmSunLift = new THREE.Color(0xfff4cc);

let cachedBotanicalSet: BotanicalTextureSet | null = null;

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Picks a high-luminance natural rainforest hue tint for `InstancedMesh.setColorAt`.
 * Because Three.js multiplies `texture * instanceColor`, keeping lightness high (0.76 - 0.98)
 * preserves rich leaf texture detail and avoids crushing foliage into black silhouettes.
 */
function pickNaturalFoliageTint(
  rand: () => number,
  target: THREE.Color,
  sunlitBoost = 0,
): THREE.Color {
  const paletteRoll = rand();
  let h: number;
  let s: number;
  let l: number;

  if (paletteRoll < 0.22) {
    // Deep forest green (readable, rich, never black)
    h = 0.31 + (rand() - 0.5) * 0.025;
    s = 0.26 + rand() * 0.1;
    l = 0.76 + rand() * 0.08;
  } else if (paletteRoll < 0.45) {
    // Emerald tropical green
    h = 0.35 + (rand() - 0.5) * 0.03;
    s = 0.28 + rand() * 0.1;
    l = 0.8 + rand() * 0.09;
  } else if (paletteRoll < 0.68) {
    // Olive rainforest green
    h = 0.24 + (rand() - 0.5) * 0.025;
    s = 0.26 + rand() * 0.1;
    l = 0.83 + rand() * 0.09;
  } else if (paletteRoll < 0.86) {
    // Natural fern / medium tropical green
    h = 0.28 + (rand() - 0.5) * 0.025;
    s = 0.3 + rand() * 0.1;
    l = 0.86 + rand() * 0.08;
  } else {
    // Warm sunlit yellow-green highlight
    h = 0.21 + (rand() - 0.5) * 0.02;
    s = 0.34 + rand() * 0.1;
    l = 0.91 + rand() * 0.07;
  }

  return target.setHSL(h, s, Math.min(0.99, l + sunlitBoost));
}

/**
 * Biases flat leaf/frond card vertex normals softly upward so grazing angles and
 * DoubleSide backfaces never drop to black under directional sunlight.
 */
function softenFoliageNormals(geo: THREE.BufferGeometry, upBias = 0.5): void {
  geo.computeVertexNormals();
  const nAttr = geo.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < nAttr.count; i++) {
    n.fromBufferAttribute(nAttr, i);
    n.lerp(_upAxis, upBias).normalize();
    nAttr.setXYZ(i, n.x, n.y, n.z);
  }
  nAttr.needsUpdate = true;
}

/**
 * Extends MeshStandardMaterial with lightweight physically-inspired rainforest leaf shading:
 * - Root-anchored wind flutter (keeps roots glued to the ground while fronds breathe gently)
 * - Backlit chlorophyll subsurface translucency when sunlight shines through leaves
 * - Soft shaded-side canopy bounce fill so foliage NEVER turns into black silhouettes in shadow
 * Full compatibility with shadows, ACESFilmic tone mapping, FogExp2, and InstancedMesh!
 */
function enhanceFoliageMaterial(
  mat: THREE.MeshStandardMaterial,
  windAmp = 0.045,
  sssStrength = 0.48,
): THREE.MeshStandardMaterial {
  const key = `sumatra_foliage_${windAmp.toFixed(3)}_${sssStrength.toFixed(2)}`;
  mat.customProgramCacheKey = () => key;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = foliageSharedUniforms.uTime;
    shader.uniforms.uSunDir = foliageSharedUniforms.uSunDir;
    shader.uniforms.uSunColor = foliageSharedUniforms.uSunColor;
    shader.uniforms.uWindAmp = { value: windAmp };
    shader.uniforms.uSssStrength = { value: sssStrength };

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uWindAmp;
      varying vec3 vFoliageWorldPos;
      varying float vFoliageUvY;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vFoliageUvY = uv.y;
      if (uWindAmp > 0.0001) {
        vec3 windSeed = position;
        #ifdef USE_INSTANCING
          windSeed += instanceMatrix[3].xyz;
        #endif
        float swayWeight = smoothstep(0.05, 1.0, uv.y);
        transformed.x += sin(uTime * 1.35 + windSeed.x * 0.42 + windSeed.z * 0.36) * uWindAmp * swayWeight;
        transformed.z += cos(uTime * 1.08 + windSeed.z * 0.48 + windSeed.x * 0.28) * (uWindAmp * 0.65) * swayWeight;
      }
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      vec4 foliageWp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        foliageWp = instanceMatrix * foliageWp;
      #endif
      vFoliageWorldPos = (modelMatrix * foliageWp).xyz;
      `,
    );

    shader.fragmentShader =
      `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSssStrength;
      varying vec3 vFoliageWorldPos;
      varying float vFoliageUvY;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      vec3 fViewDir = normalize(cameraPosition - vFoliageWorldPos);
      // Warm backlit chlorophyll translucency when viewing leaves against sun rays
      float sssBack = pow(clamp(dot(fViewDir, -uSunDir), 0.0, 1.0), 2.2);
      float sssWrap = 0.32 + 0.68 * sssBack;
      float tipGlow = mix(0.68, 1.18, clamp(vFoliageUvY, 0.0, 1.0));
      vec3 chlorophyllGlow = diffuseColor.rgb * uSunColor * vec3(0.95, 1.06, 0.72) * sssWrap * uSssStrength * tipGlow;
      // Subtle forest-canopy light bounce keeps shaded leaves readable & deep green without glowing bright
      vec3 canopyShadeLift = diffuseColor.rgb * vec3(0.11, 0.16, 0.10);
      totalEmissiveRadiance += chlorophyllGlow * 0.26 + canopyShadeLift * 0.42;
      `,
    );
  };

  mat.needsUpdate = true;
  return mat;
}

/**
 * Creates a lightweight 3D volumetric sun-ray ShaderMaterial with smooth Fresnel edge falloff,
 * soft vertical fading, and subtle streaming canopy-gap light shafts (zero laser hard edges).
 */
function createVolumetricSunbeamMaterial(
  baseOpacity: number,
  phase: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: foliageSharedUniforms.uTime,
      uSunColor: { value: new THREE.Color(0xfff0be) },
      uOpacity: { value: baseOpacity },
      uPhase: { value: phase },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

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
      uniform vec3 uSunColor;
      uniform float uOpacity;
      uniform float uPhase;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Smooth radial falloff toward cylinder silhouette so the beam never has hard edges
        float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
        float radialFade = pow(clamp(ndotv, 0.0, 1.0), 1.75);

        // Gradual fade at upper canopy entry and soft dissolution near the forest floor
        float topFade = smoothstep(1.0, 0.68, vUv.y);
        float bottomFade = smoothstep(0.0, 0.30, vUv.y);
        float verticalFade = topFade * bottomFade;

        // Subtle animated streaming sub-rays (sunlight filtering through leaves)
        float rayStreaks = 0.62
          + 0.23 * sin(vUv.x * 18.84955 + uPhase + uTime * 0.12)
          + 0.15 * sin(vUv.x * 37.6991 - uTime * 0.08 + vUv.y * 2.4);

        // Very gentle drifting humid mist density modulation
        float mistWisp = 0.88 + 0.12 * sin(vUv.y * 10.0 - uTime * 0.32 + uPhase);

        // Distance attenuation so rays blend gracefully into forest depth
        float camDist = length(cameraPosition - vWorldPos);
        float nearFade = smoothstep(1.8, 5.5, camDist);

        float alpha = radialFade * verticalFade * rayStreaks * mistWisp * nearFade * uOpacity;
        vec3 tint = mix(uSunColor * vec3(0.90, 0.99, 0.84), uSunColor, vUv.y);
        gl_FragColor = vec4(tint * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function getBotanicalTextures(maxAnisotropy: number): BotanicalTextureSet {
  if (cachedBotanicalSet) return cachedBotanicalSet;

  // 1. Rough Mossy Rainforest Tree Bark (512x512 albedo + bump — physically accurate sRGB value)
  const barkC = document.createElement('canvas');
  barkC.width = 512;
  barkC.height = 512;
  const bCtx = barkC.getContext('2d')!;
  const barkBC = document.createElement('canvas');
  barkBC.width = 512;
  barkBC.height = 512;
  const bbCtx = barkBC.getContext('2d')!;

  bCtx.fillStyle = '#5c4734';
  bCtx.fillRect(0, 0, 512, 512);
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, 512, 512);

  const rand = seededRand(4109);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 2 + rand() * 8;
    const h = 38 + rand() * 140;
    const tone = rand();
    bCtx.fillStyle =
      tone < 0.28
        ? '#413123'
        : tone < 0.62
          ? '#6a533d'
          : tone < 0.88
            ? '#7c6249'
            : '#524030';
    bCtx.globalAlpha = 0.48 + rand() * 0.34;
    bCtx.fillRect(x, y, w, h);

    bbCtx.fillStyle = tone < 0.35 ? '#3c3c3c' : '#cccccc';
    bbCtx.globalAlpha = 0.36;
    bbCtx.fillRect(x, y, w, h);
  }
  // Damp lichen & clinging emerald/olive rainforest moss streaks
  for (let i = 0; i < 190; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rx = 5 + rand() * 20;
    const ry = 12 + rand() * 36;
    bCtx.fillStyle = rand() > 0.35 ? '#4c7538' : '#638f47';
    bCtx.globalAlpha = 0.3 + rand() * 0.34;
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    bCtx.fill();
  }
  bCtx.globalAlpha = 1;
  bbCtx.globalAlpha = 1;

  const barkMap = new THREE.CanvasTexture(barkC);
  barkMap.colorSpace = THREE.SRGBColorSpace;
  barkMap.wrapS = barkMap.wrapT = THREE.RepeatWrapping;
  barkMap.repeat.set(2, 4);
  barkMap.anisotropy = maxAnisotropy;

  const barkBump = new THREE.CanvasTexture(barkBC);
  barkBump.wrapS = barkBump.wrapT = THREE.RepeatWrapping;
  barkBump.repeat.set(2, 4);
  barkBump.anisotropy = maxAnisotropy;

  // Helper: Draw a rich botanical leaf with soft gradient, midrib & lateral veins
  const drawLeaf = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    len: number,
    wid: number,
    angle: number,
    baseColor: string,
    tipColor: string,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const g = ctx.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, baseColor);
    g.addColorStop(1, tipColor);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(wid, -len * 0.28, wid * 0.86, -len * 0.78, 0, -len);
    ctx.bezierCurveTo(-wid * 0.86, -len * 0.78, -wid, -len * 0.28, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Luminous botanical midrib vein
    ctx.strokeStyle = 'rgba(210, 236, 152, 0.52)';
    ctx.lineWidth = Math.max(1.2, wid * 0.085);
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.06);
    ctx.lineTo(0, -len * 0.9);
    ctx.stroke();
    ctx.restore();
  };

  // 2. Botanical Multi-Leaf Rainforest Canopy Spray (512x512 RGBA, physically luminous sRGB)
  const leafC = document.createElement('canvas');
  leafC.width = 512;
  leafC.height = 512;
  const lCtx = leafC.getContext('2d')!;
  lCtx.clearRect(0, 0, 512, 512);

  lCtx.strokeStyle = '#5c4b32';
  lCtx.lineWidth = 4.5;
  lCtx.beginPath();
  lCtx.moveTo(256, 470);
  lCtx.quadraticCurveTo(248, 280, 256, 95);
  lCtx.stroke();

  const canopyPairs: Array<[string, string]> = [
    ['#4a7a36', '#6da14c'],
    ['#52863b', '#7cb356'],
    ['#5c8d3f', '#89be5e'],
    ['#3f7031', '#629445'],
    ['#619344', '#94c563'],
    ['#4c7f3a', '#74a851'],
  ];

  for (let i = 0; i < 68; i++) {
    const a = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.64) * 184;
    const lx = 256 + Math.cos(a) * dist;
    const ly = 256 + Math.sin(a) * dist;
    const len = 58 + rand() * 64;
    const wid = 17 + rand() * 20;
    const leafAngle = a + Math.PI / 2 + (rand() - 0.5) * 0.9;
    const [cBase, cTip] = canopyPairs[i % canopyPairs.length];
    drawLeaf(lCtx, lx, ly, len, wid, leafAngle, cBase, cTip);
  }
  const canopyLeafMap = new THREE.CanvasTexture(leafC);
  canopyLeafMap.colorSpace = THREE.SRGBColorSpace;
  canopyLeafMap.anisotropy = maxAnisotropy;

  // 3. Pinnate Sumatran Sword Fern Frond (256x256 RGBA — crisp visible pinnae & bright rachis)
  const fernC = document.createElement('canvas');
  fernC.width = 256;
  fernC.height = 256;
  const fCtx = fernC.getContext('2d')!;
  fCtx.clearRect(0, 0, 256, 256);

  fCtx.strokeStyle = '#6d9b47';
  fCtx.lineWidth = 4.5;
  fCtx.beginPath();
  fCtx.moveTo(128, 252);
  fCtx.lineTo(128, 12);
  fCtx.stroke();

  const pairs = 15;
  for (let p = 0; p < pairs; p++) {
    const t = p / (pairs - 1);
    const y = 232 - t * 206;
    const envelope = Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.86 + 0.18;
    const pinnaLen = (74 + (p % 2) * 8) * envelope;
    const pinnaWid = 10.5 * (0.68 + 0.34 * envelope);
    const baseCol = p % 2 === 0 ? '#518739' : '#5e9642';
    const tipCol = p % 2 === 0 ? '#7bb453' : '#8ec460';
    drawLeaf(fCtx, 128, y, pinnaLen, pinnaWid, 1.15 - t * 0.25, baseCol, tipCol);
    drawLeaf(fCtx, 128, y, pinnaLen, pinnaWid, -1.15 + t * 0.25, baseCol, tipCol);
  }
  drawLeaf(fCtx, 128, 36, 34, 9, 0, '#69a248', '#98cb67');

  const fernFrondMap = new THREE.CanvasTexture(fernC);
  fernFrondMap.colorSpace = THREE.SRGBColorSpace;
  fernFrondMap.anisotropy = maxAnisotropy;

  // 4. Broadleaf Tropical Alocasia / Elephant-Ear Leaf (256x256 RGBA — luminous emerald & pale veins)
  const broadC = document.createElement('canvas');
  broadC.width = 256;
  broadC.height = 256;
  const brCtx = broadC.getContext('2d')!;
  brCtx.clearRect(0, 0, 256, 256);

  const grad = brCtx.createLinearGradient(128, 240, 128, 14);
  grad.addColorStop(0, '#447835');
  grad.addColorStop(0.55, '#5d9645');
  grad.addColorStop(1, '#7cb657');
  brCtx.fillStyle = grad;
  brCtx.beginPath();
  brCtx.moveTo(128, 232);
  brCtx.bezierCurveTo(215, 224, 240, 138, 198, 66);
  brCtx.bezierCurveTo(174, 28, 148, 18, 128, 10);
  brCtx.bezierCurveTo(108, 18, 82, 28, 58, 66);
  brCtx.bezierCurveTo(16, 138, 41, 224, 128, 232);
  brCtx.closePath();
  brCtx.fill();

  // Prominent pale-jade tropical leaf ribs
  brCtx.strokeStyle = 'rgba(208, 236, 166, 0.65)';
  brCtx.lineWidth = 3.5;
  brCtx.beginPath();
  brCtx.moveTo(128, 230);
  brCtx.lineTo(128, 18);
  brCtx.stroke();
  brCtx.lineWidth = 2.2;
  for (let v = 0; v < 6; v++) {
    const vy = 205 - v * 30;
    const reach = 74 - v * 8;
    brCtx.beginPath();
    brCtx.moveTo(128, vy);
    brCtx.quadraticCurveTo(128 + reach * 0.55, vy - 12, 128 + reach, vy - 34);
    brCtx.moveTo(128, vy);
    brCtx.quadraticCurveTo(128 - reach * 0.55, vy - 12, 128 - reach, vy - 34);
    brCtx.stroke();
  }
  const broadleafMap = new THREE.CanvasTexture(broadC);
  broadleafMap.colorSpace = THREE.SRGBColorSpace;
  broadleafMap.anisotropy = maxAnisotropy;

  // 5. Lush Tropical Forest Grass & Sedge Tuft (256x256 RGBA)
  const grassC = document.createElement('canvas');
  grassC.width = 256;
  grassC.height = 256;
  const gCtx = grassC.getContext('2d')!;
  gCtx.clearRect(0, 0, 256, 256);

  const bladeCount = 13;
  for (let b = 0; b < bladeCount; b++) {
    const t = b / (bladeCount - 1);
    const startX = 48 + t * 160 + (rand() - 0.5) * 14;
    const bend = (t - 0.5) * 125 + (rand() - 0.5) * 28;
    const tipY = 26 + rand() * 88;
    const halfW = 6 + rand() * 4.5;

    const bg = gCtx.createLinearGradient(startX, 254, startX + bend, tipY);
    bg.addColorStop(0, '#447231');
    bg.addColorStop(0.55, '#629a44');
    bg.addColorStop(1, '#8cc25c');
    gCtx.fillStyle = bg;
    gCtx.beginPath();
    gCtx.moveTo(startX - halfW, 256);
    gCtx.quadraticCurveTo(startX + bend * 0.35 - halfW * 0.45, (256 + tipY) * 0.5, startX + bend, tipY);
    gCtx.quadraticCurveTo(startX + bend * 0.35 + halfW * 0.45, (256 + tipY) * 0.5, startX + halfW, 256);
    gCtx.closePath();
    gCtx.fill();
  }
  const grassTuftMap = new THREE.CanvasTexture(grassC);
  grassTuftMap.colorSpace = THREE.SRGBColorSpace;
  grassTuftMap.anisotropy = maxAnisotropy;

  // 6. Mossy Volcanic River Basalt Texture (256x256 albedo + bump — clear stone & emerald moss)
  const rockC = document.createElement('canvas');
  rockC.width = 256;
  rockC.height = 256;
  const rCtx = rockC.getContext('2d')!;
  const rockBC = document.createElement('canvas');
  rockBC.width = 256;
  rockBC.height = 256;
  const rbCtx = rockBC.getContext('2d')!;

  rCtx.fillStyle = '#5c605a';
  rCtx.fillRect(0, 0, 256, 256);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 340; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rad = 4 + rand() * 17;
    const isMoss = y < 145 && rand() < 0.48;
    rCtx.fillStyle = isMoss
      ? rand() > 0.5
        ? '#4e7838'
        : '#659046'
      : rand() > 0.5
        ? '#72776f'
        : '#494d48';
    rCtx.globalAlpha = isMoss ? 0.56 : 0.42;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();

    rbCtx.fillStyle = rand() > 0.5 ? '#c4c4c4' : '#4a4a4a';
    rbCtx.globalAlpha = 0.28;
    rbCtx.beginPath();
    rbCtx.arc(x, y, rad * 0.8, 0, Math.PI * 2);
    rbCtx.fill();
  }
  rCtx.globalAlpha = 1;
  rbCtx.globalAlpha = 1;

  const mossRockMap = new THREE.CanvasTexture(rockC);
  mossRockMap.colorSpace = THREE.SRGBColorSpace;
  mossRockMap.wrapS = mossRockMap.wrapT = THREE.RepeatWrapping;
  mossRockMap.anisotropy = maxAnisotropy;

  const mossRockBump = new THREE.CanvasTexture(rockBC);
  mossRockBump.wrapS = mossRockBump.wrapT = THREE.RepeatWrapping;

  // 7. Soft Sunlit Humid Mist Cloud Texture (256x256)
  const mistC = document.createElement('canvas');
  mistC.width = 256;
  mistC.height = 256;
  const mCtx = mistC.getContext('2d')!;
  const mGrad = mCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
  mGrad.addColorStop(0, 'rgba(235, 246, 232, 0.72)');
  mGrad.addColorStop(0.45, 'rgba(218, 238, 222, 0.34)');
  mGrad.addColorStop(1, 'rgba(205, 228, 215, 0)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 256, 256);
  const mistMap = new THREE.CanvasTexture(mistC);
  mistMap.colorSpace = THREE.SRGBColorSpace;

  // 8. Dappled Sunlit Forest Floor Light Pool Texture (256x256)
  const dappleC = document.createElement('canvas');
  dappleC.width = 256;
  dappleC.height = 256;
  const dCtx = dappleC.getContext('2d')!;
  dCtx.clearRect(0, 0, 256, 256);

  const dGrad = dCtx.createRadialGradient(128, 128, 8, 128, 128, 120);
  dGrad.addColorStop(0, 'rgba(255, 242, 194, 0.85)');
  dGrad.addColorStop(0.55, 'rgba(240, 234, 178, 0.42)');
  dGrad.addColorStop(1, 'rgba(220, 225, 165, 0)');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 256, 256);

  // Subtle irregular organic sunlit flecks inside the pool
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 72;
    const rx = 12 + rand() * 26;
    const ry = 8 + rand() * 18;
    dCtx.fillStyle = 'rgba(255, 248, 206, 0.28)';
    dCtx.beginPath();
    dCtx.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    dCtx.fill();
  }
  const dappleLightMap = new THREE.CanvasTexture(dappleC);
  dappleLightMap.colorSpace = THREE.SRGBColorSpace;

  // 9. Flowing Rainforest River Ripple Texture (256x256 albedo + bump)
  const wColC = document.createElement('canvas');
  wColC.width = 256;
  wColC.height = 256;
  const wcCtx = wColC.getContext('2d')!;
  const wBumpC = document.createElement('canvas');
  wBumpC.width = 256;
  wBumpC.height = 256;
  const wbCtx = wBumpC.getContext('2d')!;

  wcCtx.fillStyle = '#2a5a50';
  wcCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 140; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 18 + rand() * 44;
    const w = 2 + rand() * 5;
    wcCtx.fillStyle = rand() > 0.45 ? 'rgba(98, 162, 140, 0.38)' : 'rgba(28, 62, 54, 0.40)';
    wcCtx.beginPath();
    wcCtx.ellipse(x, y, len, w, 0.25, 0, Math.PI * 2);
    wcCtx.fill();

    wbCtx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.48)' : 'rgba(55,55,55,0.48)';
    wbCtx.beginPath();
    wbCtx.ellipse(x, y, len * 0.85, w * 0.85, 0.25, 0, Math.PI * 2);
    wbCtx.fill();
  }

  const waterColorMap = new THREE.CanvasTexture(wColC);
  waterColorMap.colorSpace = THREE.SRGBColorSpace;
  waterColorMap.wrapS = waterColorMap.wrapT = THREE.RepeatWrapping;
  waterColorMap.repeat.set(9, 9);
  waterColorMap.anisotropy = maxAnisotropy;

  const waterBumpMap = new THREE.CanvasTexture(wBumpC);
  waterBumpMap.wrapS = waterBumpMap.wrapT = THREE.RepeatWrapping;
  waterBumpMap.repeat.set(10, 10);

  cachedBotanicalSet = {
    barkMap,
    barkBump,
    canopyLeafMap,
    fernFrondMap,
    broadleafMap,
    grassTuftMap,
    mossRockMap,
    mossRockBump,
    mistMap,
    dappleLightMap,
    waterColorMap,
    waterBumpMap,
  };
  return cachedBotanicalSet;
}

/**
 * Builds a single natural, asymmetrical Sumatran rainforest tree with flared buttress roots,
 * curved mossy trunk, uneven primary branches, and layered sunlit botanical leaf-spray crowns.
 */
export function createSumatranHeroTree(
  seed: number,
  maxAnisotropy: number,
  lowPower = false,
): THREE.Group {
  const tex = getBotanicalTextures(maxAnisotropy);
  const rand = seededRand(1000 + seed * 97);
  const group = new THREE.Group();

  const height = 7.4 + rand() * 5.0;
  const baseRadius = 0.28 + (height / 12.4) * 0.28;
  const leanX = (rand() - 0.5) * 1.1;
  const leanZ = (rand() - 0.5) * 1.1;

  const barkMat = new THREE.MeshStandardMaterial({
    map: tex.barkMap,
    bumpMap: lowPower ? null : tex.barkBump,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.72,
    color: new THREE.Color().setHSL(0.08 + (rand() - 0.5) * 0.03, 0.18, 0.84 + rand() * 0.14),
  });

  // 1. Curved organic main trunk (tapered TubeGeometry)
  const trunkPts = [
    new THREE.Vector3(0, -0.35, 0),
    new THREE.Vector3(leanX * 0.2, height * 0.28, leanZ * 0.2),
    new THREE.Vector3(
      leanX * 0.65 + (rand() - 0.5) * 0.4,
      height * 0.62,
      leanZ * 0.65 + (rand() - 0.5) * 0.4,
    ),
    new THREE.Vector3(leanX, height * 0.92, leanZ),
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const segs = lowPower ? 7 : 10;
  const radSegs = lowPower ? 6 : 8;
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, segs, baseRadius, radSegs, false);

  const posAttr = trunkGeo.attributes.position as THREE.BufferAttribute;
  const tmpP = new THREE.Vector3();
  const centerP = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    tmpP.fromBufferAttribute(posAttr, i);
    const u = THREE.MathUtils.clamp((tmpP.y + 0.35) / (height * 0.95), 0, 1);
    trunkCurve.getPointAt(u, centerP);
    const taper = u < 0.15 ? 1.42 - u * 2.8 : Math.max(0.28, 1.0 - (u - 0.15) * 0.78);
    tmpP.sub(centerP).multiplyScalar(taper).add(centerP);
    posAttr.setXYZ(i, tmpP.x, tmpP.y, tmpP.z);
  }
  trunkGeo.computeVertexNormals();

  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // 2. Flared Sumatran Buttress Roots (akar banir) gripping the forest soil
  const buttressCount = lowPower ? 3 : 4 + (seed % 2);
  for (let b = 0; b < buttressCount; b++) {
    const ang = (b / buttressCount) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const reach = baseRadius * (2.6 + rand() * 1.9);
    const rootH = 1.15 + rand() * 1.1;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * baseRadius * 0.55, rootH, Math.sin(ang) * baseRadius * 0.55),
      new THREE.Vector3(Math.cos(ang) * reach * 0.55, rootH * 0.35, Math.sin(ang) * reach * 0.55),
      new THREE.Vector3(Math.cos(ang) * reach, -0.25, Math.sin(ang) * reach),
    ]);
    const rootGeo = new THREE.TubeGeometry(rootCurve, 5, baseRadius * 0.34, 5, false);
    const rootMesh = new THREE.Mesh(rootGeo, barkMat);
    rootMesh.castShadow = !lowPower;
    rootMesh.receiveShadow = true;
    group.add(rootMesh);
  }

  // 3. Asymmetrical Primary Branches
  const branchCount = lowPower ? 3 : 4 + (seed % 3);
  const branchTips: THREE.Vector3[] = [new THREE.Vector3(leanX, height * 0.96, leanZ)];
  const climbBranches: ClimbableTreeBranch[] = [];

  for (let br = 0; br < branchCount; br++) {
    const startU = 0.55 + (br / branchCount) * 0.34;
    const startPt = trunkCurve.getPointAt(startU);
    const bAng = (br / branchCount) * Math.PI * 2 + rand() * 1.1;
    const bSpread = 1.8 + rand() * 2.4;
    const bLift = 0.9 + rand() * 1.7;
    const midPt = new THREE.Vector3(
      startPt.x + Math.cos(bAng) * bSpread * 0.55,
      startPt.y + bLift * 0.62,
      startPt.z + Math.sin(bAng) * bSpread * 0.55,
    );
    const endPt = new THREE.Vector3(
      startPt.x + Math.cos(bAng) * bSpread,
      startPt.y + bLift,
      startPt.z + Math.sin(bAng) * bSpread,
    );
    branchTips.push(endPt);

    const bCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
    const bRadius = baseRadius * 0.24;
    climbBranches.push({ startU, curve: bCurve, radius: bRadius });
    const bGeo = new THREE.TubeGeometry(bCurve, 4, bRadius, 5, false);
    const bMesh = new THREE.Mesh(bGeo, barkMat);
    bMesh.castShadow = !lowPower;
    group.add(bMesh);
  }

  // Expose local-space trunk & branch curves for environment-aware python climbing & wrapping
  const climbData: ClimbableTreeTarget = {
    x: 0,
    y: 0,
    z: 0,
    height,
    baseRadius,
    trunkCurve,
    branches: climbBranches,
  };
  group.userData.climbableTree = climbData;

  // 4. Layered Botanical Canopy Crowns with PBR Translucency & Upward-Biased Normals (ZERO black silhouettes!)
  const canopyMat = enhanceFoliageMaterial(
    new THREE.MeshStandardMaterial({
      map: tex.canopyLeafMap,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.64,
      metalness: 0.01,
      envMapIntensity: 0.85,
    }),
    0.04,
    0.58,
  );

  const cardGeo = new THREE.PlaneGeometry(1, 1, 2, 2);
  const cardPos = cardGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cardPos.count; i++) {
    const cx = cardPos.getX(i);
    const cy = cardPos.getY(i);
    cardPos.setZ(i, -(cx * cx + cy * cy) * 0.24);
  }
  softenFoliageNormals(cardGeo, 0.55);

  const spraysPerTip = lowPower ? 4 : 6;
  const totalSprays = branchTips.length * spraysPerTip;
  const canopyInstanced = new THREE.InstancedMesh(cardGeo, canopyMat, totalSprays);
  canopyInstanced.castShadow = !lowPower;
  canopyInstanced.receiveShadow = false; // prevents harsh self-shadow blackening on double-sided leaf cards!

  const dummy = new THREE.Object3D();
  const leafColor = new THREE.Color();
  let idx = 0;

  branchTips.forEach((tip, tipIdx) => {
    const isApex = tipIdx === 0;
    const crownRadius = (isApex ? 2.55 : 1.8) * (0.86 + rand() * 0.34);

    for (let s = 0; s < spraysPerTip; s++) {
      const a = (s / spraysPerTip) * Math.PI * 2 + rand() * 0.9;
      const elev = (rand() - 0.32) * 1.15;
      const offsetR = (0.25 + rand() * 0.72) * crownRadius * 0.55;

      dummy.position.set(
        tip.x + Math.cos(a) * offsetR,
        tip.y + elev * 0.85 + (isApex ? 0.35 : 0.1),
        tip.z + Math.sin(a) * offsetR,
      );
      dummy.rotation.set(
        -0.45 + (rand() - 0.5) * 0.85,
        a + rand() * Math.PI,
        (rand() - 0.5) * 0.7,
      );
      const cardScale = crownRadius * (1.08 + rand() * 0.52);
      dummy.scale.set(cardScale, cardScale * (0.86 + rand() * 0.24), cardScale);
      dummy.updateMatrix();
      canopyInstanced.setMatrixAt(idx, dummy.matrix);

      pickNaturalFoliageTint(rand, leafColor, isApex ? 0.06 : 0.0);
      canopyInstanced.setColorAt(idx, leafColor);
      idx++;
    }
  });

  canopyInstanced.instanceMatrix.needsUpdate = true;
  if (canopyInstanced.instanceColor) canopyInstanced.instanceColor.needsUpdate = true;
  canopyInstanced.computeBoundingSphere();
  group.add(canopyInstanced);

  // Expose unique bark + canopy materials so camera-to-animal sightline occlusion can softly fade intervening trees
  group.userData.fadeMaterials = [barkMat, canopyMat];
  group.userData.treeFade = 1.0;

  return group;
}

/**
 * Builds the full layered Sumatran Rainforest atmosphere, understory ferns/grass/broadleaves,
 * background jungle wall, mossy river boulders, flowing river, 3D volumetric shader sun rays,
 * sunlit dappled floor pools, drifting mist, and distant canopy birds.
 */
export function buildSumatranRainforestLayer(options: {
  maxAnisotropy: number;
  lowPower: boolean;
  blockedSamples: Array<{ x: number; z: number; minClear: number }>;
  staticObstacles: Array<{ x: number; z: number; radius: number }>;
  tagClickable: (obj: THREE.Object3D, entity: SelectedEntity) => void;
}): SumatranRainforestRig {
  const { maxAnisotropy, lowPower, blockedSamples, staticObstacles, tagClickable } = options;
  const tex = getBotanicalTextures(maxAnisotropy);
  const rand = seededRand(8821);
  const group = new THREE.Group();
  group.name = 'sumatran_rainforest_env';

  const mistLayers: RainforestMistLayer[] = [];
  const sunbeams: RainforestSunbeam[] = [];
  const floorLightPatches: RainforestFloorLightPatch[] = [];
  const lianas: RainforestLiana[] = [];
  const birds: RainforestBird[] = [];

  const isOnAnimalTrail = (x: number, z: number, extraMargin = 0): boolean => {
    for (let i = 0; i < blockedSamples.length; i++) {
      const s = blockedSamples[i];
      if (Math.hypot(x - s.x, z - s.z) < s.minClear + extraMargin) return true;
    }
    return false;
  };

  const riverDistAt = (x: number, z: number): number =>
    Math.abs(z + x * 0.35 - Math.sin(x * 0.2) * 1.8);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // =========================================================================
  // 1. DEEP BACKGROUND JUNGLE WALL (InstancedMesh LOD: radius 19.6m - 44m)
  // =========================================================================
  const bgTreeCount = lowPower ? 58 : 104;
  const bgTrunkGeo = new THREE.CylinderGeometry(0.24, 0.56, 12.5, 6);
  bgTrunkGeo.translate(0, 6.0, 0);
  const bgTrunkMat = new THREE.MeshStandardMaterial({
    map: tex.barkMap,
    roughness: 0.9,
    metalness: 0.02,
    color: 0x9b8672,
  });
  const bgTrunks = new THREE.InstancedMesh(bgTrunkGeo, bgTrunkMat, bgTreeCount);
  bgTrunks.receiveShadow = false;
  bgTrunks.castShadow = false;

  const bgCrownGeo = new THREE.PlaneGeometry(5.6, 4.8);
  softenFoliageNormals(bgCrownGeo, 0.65);
  const bgCrownMat = enhanceFoliageMaterial(
    new THREE.MeshStandardMaterial({
      map: tex.canopyLeafMap,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.01,
      envMapIntensity: 0.8,
    }),
    0.025,
    0.5,
  );
  const crownsPerBgTree = lowPower ? 3 : 4;
  const bgCrowns = new THREE.InstancedMesh(bgCrownGeo, bgCrownMat, bgTreeCount * crownsPerBgTree);
  bgCrowns.castShadow = false;
  bgCrowns.receiveShadow = false;

  let crownIdx = 0;
  for (let i = 0; i < bgTreeCount; i++) {
    const angle = (i / bgTreeCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    // Place outer jungle wall beyond orbit camera maxDistance (23m) so zooming out never puts trunks in front of the lens
    const dist = 23.5 + Math.pow(rand(), 0.78) * 23.5;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = groundHeightAt('hutan', x, z);
    const hScale = 0.85 + rand() * 0.95;
    const wScale = 0.78 + rand() * 0.62;

    dummy.position.set(x, y - 0.4, z);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    bgTrunks.setMatrixAt(i, dummy.matrix);

    const topY = y + 10.6 * hScale;
    for (let c = 0; c < crownsPerBgTree; c++) {
      const ca = (c / crownsPerBgTree) * Math.PI * 2 + rand() * 0.7;
      dummy.position.set(
        x + Math.cos(ca) * (1.2 + rand() * 1.4),
        topY + (rand() - 0.45) * 2.8,
        z + Math.sin(ca) * (1.2 + rand() * 1.4),
      );
      dummy.rotation.set(-0.35 + (rand() - 0.5) * 0.6, ca + rand() * 1.5, (rand() - 0.5) * 0.5);
      const cs = (0.92 + rand() * 0.85) * hScale;
      dummy.scale.set(cs, cs * 0.92, cs);
      dummy.updateMatrix();
      bgCrowns.setMatrixAt(crownIdx, dummy.matrix);

      pickNaturalFoliageTint(rand, tint, 0.02);
      bgCrowns.setColorAt(crownIdx, tint);
      crownIdx++;
    }
  }
  bgTrunks.instanceMatrix.needsUpdate = true;
  bgCrowns.instanceMatrix.needsUpdate = true;
  if (bgCrowns.instanceColor) bgCrowns.instanceColor.needsUpdate = true;
  bgTrunks.computeBoundingSphere();
  bgCrowns.computeBoundingSphere();
  group.add(bgTrunks, bgCrowns);

  // =========================================================================
  // 2. YOUNG UNDERSTORY SAPLINGS & SUB-CANOPY TREES
  // =========================================================================
  const saplingCount = lowPower ? 14 : 22;
  const saplingTrunkGeo = new THREE.CylinderGeometry(0.05, 0.11, 3.4, 5);
  saplingTrunkGeo.translate(0, 1.7, 0);
  const saplingTrunks = new THREE.InstancedMesh(saplingTrunkGeo, bgTrunkMat, saplingCount);
  const saplingLeafGeo = new THREE.PlaneGeometry(2.3, 2.1);
  softenFoliageNormals(saplingLeafGeo, 0.6);
  const saplingLeaves = new THREE.InstancedMesh(saplingLeafGeo, bgCrownMat, saplingCount * 3);

  let sPlaced = 0;
  let slIdx = 0;
  for (let attempt = 0; attempt < saplingCount * 5 && sPlaced < saplingCount; attempt++) {
    const a = rand() * Math.PI * 2;
    // Frame the perimeter beyond the central wildlife riverbanks so low saplings never block animal viewing
    const rad = 12.2 + rand() * 9.8;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = groundHeightAt('hutan', x, z);
    if (y < 0.05 || isOnAnimalTrail(x, z, -0.2)) continue;

    const sc = 0.72 + rand() * 0.7;
    dummy.position.set(x, y - 0.1, z);
    dummy.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI * 2, (rand() - 0.5) * 0.16);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    saplingTrunks.setMatrixAt(sPlaced, dummy.matrix);

    for (let l = 0; l < 3; l++) {
      const la = (l / 3) * Math.PI * 2 + rand();
      dummy.position.set(
        x + Math.cos(la) * 0.45 * sc,
        y + (2.7 + l * 0.35) * sc,
        z + Math.sin(la) * 0.45 * sc,
      );
      dummy.rotation.set(-0.55 + (rand() - 0.5) * 0.4, la, (rand() - 0.5) * 0.3);
      dummy.scale.setScalar(sc * (0.88 + rand() * 0.4));
      dummy.updateMatrix();
      saplingLeaves.setMatrixAt(slIdx, dummy.matrix);
      pickNaturalFoliageTint(rand, tint, 0.03);
      saplingLeaves.setColorAt(slIdx, tint);
      slIdx++;
    }
    sPlaced++;
  }
  saplingTrunks.count = sPlaced;
  saplingLeaves.count = slIdx;
  saplingTrunks.instanceMatrix.needsUpdate = true;
  saplingLeaves.instanceMatrix.needsUpdate = true;
  if (saplingLeaves.instanceColor) saplingLeaves.instanceColor.needsUpdate = true;
  saplingTrunks.computeBoundingSphere();
  saplingLeaves.computeBoundingSphere();
  group.add(saplingTrunks, saplingLeaves);

  // =========================================================================
  // 3. FOREST FLOOR VEGETATION: LUSH SWORD FERNS (Pakis Hutan & Paku Besar)
  // =========================================================================
  const fernClumps = lowPower ? 58 : 108;
  const frondsPerClump = 6;
  const fernGeo = new THREE.PlaneGeometry(1.02, 1.44, 2, 4);
  fernGeo.translate(0, 0.7, 0);
  // Gracefully arch fern fronds outward with gentle central crease for 3D volume
  const fPos = fernGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const fx = fPos.getX(i);
    const fy = fPos.getY(i);
    const arch = Math.pow(Math.max(0, fy) / 1.44, 1.75) * 0.68;
    const cup = -Math.abs(fx) * 0.12;
    fPos.setZ(i, arch + cup);
  }
  softenFoliageNormals(fernGeo, 0.62);

  const fernMat = enhanceFoliageMaterial(
    new THREE.MeshStandardMaterial({
      map: tex.fernFrondMap,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.58,
      metalness: 0.02,
      envMapIntensity: 0.9,
    }),
    0.055,
    0.62,
  );

  const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernClumps * frondsPerClump);
  fernMesh.receiveShadow = false; // avoids dark self-shadow blotches while PBR & SSS provide rich depth
  fernMesh.castShadow = false;

  let fernIdx = 0;
  for (let attempt = 0; attempt < fernClumps * 4 && fernIdx < fernClumps * frondsPerClump; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = 1.8 + Math.pow(rand(), 0.72) * 19.8;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = groundHeightAt('hutan', x, z);
    if (y < -0.14 || isOnAnimalTrail(x, z, -0.95)) continue;

    const clumpScale = 0.68 + rand() * 1.05;
    for (let f = 0; f < frondsPerClump; f++) {
      const fa = (f / frondsPerClump) * Math.PI * 2 + (rand() - 0.5) * 0.42;
      dummy.position.set(x, y - 0.04, z);
      dummy.rotation.set(0.28 + rand() * 0.42, fa, (rand() - 0.5) * 0.22);
      const s = clumpScale * (0.78 + rand() * 0.38);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      fernMesh.setMatrixAt(fernIdx, dummy.matrix);
      pickNaturalFoliageTint(rand, tint, 0.04);
      fernMesh.setColorAt(fernIdx, tint);
      fernIdx++;
    }
  }
  fernMesh.count = fernIdx;
  fernMesh.instanceMatrix.needsUpdate = true;
  if (fernMesh.instanceColor) fernMesh.instanceColor.needsUpdate = true;
  fernMesh.computeBoundingSphere();

  tagClickable(fernMesh, {
    id: 'hutan_pakis',
    title: 'Pakis & Paku Hutan Sumatera',
    subtitle: 'Vegetasi Lantai Hutan Lembap · Produsen Bawah',
    roleLabel: 'Produsen Lapisan Bawah',
    category: 'produsen',
    energyText: 'Menangkap cahaya teduh di bawah kanopi',
    diet: 'Fotosintesis dengan cahaya rendah & kelembapan tinggi',
    eatenBy: 'Rusa, serangga herbivora, dan siput hutan',
    description:
      'Pakis hutan dan paku-pakuan tumbuh subur di lantai hutan Sumatera yang lembap, menjaga kelembapan tanah serta menjadi tempat berlindung satwa kecil.',
    ipaFact: 'Tumbuhan paku berkembang biak menggunakan spora yang berada di bagian bawah daunnya.',
  });
  group.add(fernMesh);

  // =========================================================================
  // 4. BROADLEAF TROPICAL PLANTS (Talas Hutan / Alocasia / Daun Lebar)
  // =========================================================================
  const broadClumps = lowPower ? 36 : 66;
  const leavesPerBroad = 4;
  const broadGeo = new THREE.PlaneGeometry(1.18, 1.48, 2, 2);
  broadGeo.translate(0, 0.74, 0);
  const brPos = broadGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < brPos.count; i++) {
    const bx = brPos.getX(i);
    const by = brPos.getY(i);
    brPos.setZ(i, Math.pow(Math.max(0, by) / 1.48, 1.5) * 0.4 - Math.abs(bx) * 0.14);
  }
  softenFoliageNormals(broadGeo, 0.58);

  const broadMat = enhanceFoliageMaterial(
    new THREE.MeshStandardMaterial({
      map: tex.broadleafMap,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.38, // waxy tropical leaves catch crisp humid specular highlights
      metalness: 0.02,
      envMapIntensity: 0.95,
    }),
    0.04,
    0.54,
  );

  const broadMesh = new THREE.InstancedMesh(broadGeo, broadMat, broadClumps * leavesPerBroad);
  broadMesh.receiveShadow = false;
  let brIdx = 0;
  for (let attempt = 0; attempt < broadClumps * 4 && brIdx < broadClumps * leavesPerBroad; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = 2.4 + rand() * 17.8;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = groundHeightAt('hutan', x, z);
    if (y < -0.16 || isOnAnimalTrail(x, z, -0.9)) continue;

    const sc = 0.72 + rand() * 0.88;
    for (let l = 0; l < leavesPerBroad; l++) {
      const la = (l / leavesPerBroad) * Math.PI * 2 + rand() * 0.6;
      dummy.position.set(x, y - 0.04, z);
      dummy.rotation.set(0.42 + rand() * 0.34, la, (rand() - 0.5) * 0.24);
      dummy.scale.setScalar(sc * (0.85 + rand() * 0.3));
      dummy.updateMatrix();
      broadMesh.setMatrixAt(brIdx, dummy.matrix);
      pickNaturalFoliageTint(rand, tint, 0.02);
      broadMesh.setColorAt(brIdx, tint);
      brIdx++;
    }
  }
  broadMesh.count = brIdx;
  broadMesh.instanceMatrix.needsUpdate = true;
  if (broadMesh.instanceColor) broadMesh.instanceColor.needsUpdate = true;
  broadMesh.computeBoundingSphere();
  group.add(broadMesh);

  // =========================================================================
  // 4B. TROPICAL FOREST GRASS & SEDGE TUFTS (Rumput Hutan Lembap)
  // =========================================================================
  const grassClumps = lowPower ? 95 : 190;
  const bladesPerClump = 3;
  const grassGeo = new THREE.PlaneGeometry(0.86, 0.72, 1, 2);
  grassGeo.translate(0, 0.34, 0);
  const gPos = grassGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gPos.count; i++) {
    const gy = gPos.getY(i);
    gPos.setZ(i, Math.pow(Math.max(0, gy) / 0.72, 1.6) * 0.16);
  }
  softenFoliageNormals(grassGeo, 0.72);

  const grassMat = enhanceFoliageMaterial(
    new THREE.MeshStandardMaterial({
      map: tex.grassTuftMap,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.6,
      metalness: 0.01,
      envMapIntensity: 0.85,
    }),
    0.065,
    0.6,
  );

  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassClumps * bladesPerClump);
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = false;

  let grIdx = 0;
  for (let attempt = 0; attempt < grassClumps * 3 && grIdx < grassClumps * bladesPerClump; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = 1.6 + Math.pow(rand(), 0.75) * 19.2;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = groundHeightAt('hutan', x, z);
    if (y < -0.1) continue;

    const sc = 0.62 + rand() * 0.92;
    for (let b = 0; b < bladesPerClump; b++) {
      const ba = (b / bladesPerClump) * Math.PI + rand() * 0.45;
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set((rand() - 0.5) * 0.2, ba, (rand() - 0.5) * 0.18);
      dummy.scale.set(sc * (0.85 + rand() * 0.35), sc * (0.78 + rand() * 0.45), sc);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(grIdx, dummy.matrix);
      pickNaturalFoliageTint(rand, tint, 0.05);
      grassMesh.setColorAt(grIdx, tint);
      grIdx++;
    }
  }
  grassMesh.count = grIdx;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  group.add(grassMesh);

  // =========================================================================
  // 5. MOSSY VOLCANIC RIVER BOULDERS & EXPOSED FOREST STONES
  // =========================================================================
  const boulderCount = lowPower ? 36 : 64;
  const boulderGeo = new THREE.IcosahedronGeometry(0.68, 2);
  const bPos = boulderGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const noise = 1 + Math.sin(vx * 4.5 + vz * 3.1) * 0.16 + Math.cos(vy * 5.2 - vx * 2.7) * 0.12;
    bPos.setXYZ(i, vx * noise, vy * noise * 0.68, vz * noise);
  }
  boulderGeo.computeVertexNormals();

  const boulderMat = new THREE.MeshStandardMaterial({
    map: tex.mossRockMap,
    bumpMap: lowPower ? null : tex.mossRockBump,
    bumpScale: 0.16,
    roughness: 0.74, // slightly damp volcanic stone catches soft highlights
    metalness: 0.04,
    envMapIntensity: 0.85,
  });

  const boulderMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
  boulderMesh.castShadow = !lowPower;
  boulderMesh.receiveShadow = true;

  let bPlaced = 0;
  for (let attempt = 0; attempt < 220 && bPlaced < Math.floor(boulderCount * 0.65); attempt++) {
    const x = -17 + rand() * 34;
    const riverZCenter = -x * 0.35 + Math.sin(x * 0.2) * 1.8;
    const bankSide = rand() > 0.5 ? 1 : -1;
    const z = riverZCenter + bankSide * (0.85 + rand() * 2.35);
    if (Math.hypot(x, z) > 19.5 || isOnAnimalTrail(x, z, -0.4)) continue;

    const y = groundHeightAt('hutan', x, z);
    const sx = 0.55 + rand() * 1.55;
    const sy = 0.45 + rand() * 0.95;
    const sz = 0.55 + rand() * 1.45;
    dummy.position.set(x, y - sy * 0.18, z);
    dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    boulderMesh.setMatrixAt(bPlaced, dummy.matrix);
    tint.setHSL(0.24 + (rand() - 0.5) * 0.05, 0.14, 0.8 + rand() * 0.18);
    boulderMesh.setColorAt(bPlaced, tint);

    if (sx > 1.15 && y > 0.05) {
      staticObstacles.push({ x, z, radius: Math.max(sx, sz) * 0.58 });
    }
    bPlaced++;
  }

  for (let attempt = 0; attempt < 160 && bPlaced < boulderCount; attempt++) {
    const a = rand() * Math.PI * 2;
    const rad = 4.5 + rand() * 14.5;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    if (isOnAnimalTrail(x, z, -0.35)) continue;
    const y = groundHeightAt('hutan', x, z);
    const sx = 0.4 + rand() * 1.1;
    const sy = 0.35 + rand() * 0.72;
    const sz = 0.4 + rand() * 1.0;
    dummy.position.set(x, y - sy * 0.15, z);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    boulderMesh.setMatrixAt(bPlaced, dummy.matrix);
    tint.setHSL(0.25, 0.12, 0.82 + rand() * 0.16);
    boulderMesh.setColorAt(bPlaced, tint);
    bPlaced++;
  }
  boulderMesh.count = bPlaced;
  boulderMesh.instanceMatrix.needsUpdate = true;
  if (boulderMesh.instanceColor) boulderMesh.instanceColor.needsUpdate = true;
  boulderMesh.computeBoundingSphere();

  tagClickable(boulderMesh, {
    id: 'hutan_batu_lumut',
    title: 'Batu Sungai Berlumut & Humus',
    subtitle: 'Komponen Abiotik & Mikrohabitat Lembap',
    roleLabel: 'Komponen Abiotik + Lumut',
    category: 'abiotik',
    description:
      'Batu vulkanik di sepanjang sungai hutan Sumatera diselimuti lumut hijau lembap yang menyerap air hujan, menahan erosi tepian sungai, dan menjadi rumah serangga serta katak.',
    ipaFact: 'Lumut adalah tumbuhan perintis yang mampu tumbuh di atas batu lembap tanpa akar sejati.',
  });
  group.add(boulderMesh);

  // =========================================================================
  // 6. FALLEN DRY LEAVES, TWIGS & DAMP MUD PUDDLES ON FOREST FLOOR
  // =========================================================================
  const litterCount = lowPower ? 95 : 190;
  const litterGeo = new THREE.PlaneGeometry(0.26, 0.16);
  litterGeo.rotateX(-Math.PI / 2);
  const litterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72, // damp fallen leaves catch gentle forest light
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const litterMesh = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
  litterMesh.receiveShadow = true;

  let litIdx = 0;
  for (let i = 0; i < litterCount; i++) {
    const a = rand() * Math.PI * 2;
    const rad = 1.5 + rand() * 17.5;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = groundHeightAt('hutan', x, z);
    if (y < 0.0) continue;

    dummy.position.set(x, y + 0.025, z);
    dummy.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI * 2, (rand() - 0.5) * 0.16);
    const sc = 0.7 + rand() * 1.4;
    dummy.scale.set(sc, 1, sc * (0.7 + rand() * 0.6));
    dummy.updateMatrix();
    litterMesh.setMatrixAt(litIdx, dummy.matrix);

    const hue = 0.06 + rand() * 0.06;
    const sat = 0.36 + rand() * 0.22;
    const light = 0.32 + rand() * 0.22;
    tint.setHSL(hue, sat, light);
    litterMesh.setColorAt(litIdx, tint);
    litIdx++;
  }
  litterMesh.count = litIdx;
  litterMesh.instanceMatrix.needsUpdate = true;
  if (litterMesh.instanceColor) litterMesh.instanceColor.needsUpdate = true;
  litterMesh.computeBoundingSphere();
  group.add(litterMesh);

  // Small reflective damp rain puddles in shady hollows
  const puddleGeo = new THREE.CircleGeometry(1, 14);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x3b594f,
    roughness: 0.08,
    metalness: 0.22,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const puddleSpots: Array<[number, number, number]> = [
    [3.8, 12.2, 0.95],
    [11.4, 1.5, 0.85],
    [-2.4, 14.8, 1.05],
    [8.4, -4.4, 0.78],
  ];
  puddleSpots.forEach(([px, pz, pr]) => {
    const py = groundHeightAt('hutan', px, pz);
    if (py < 0.05) return;
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.position.set(px, py + 0.03, pz);
    puddle.scale.set(pr, 1, pr * 0.72);
    puddle.rotation.y = rand() * Math.PI;
    group.add(puddle);
  });

  // =========================================================================
  // 7. HANGING RAINFOREST LIANAS (Tanaman Merambat Menggantung)
  // =========================================================================
  const lianaCount = lowPower ? 7 : 13;
  const lianaMat = new THREE.MeshStandardMaterial({
    color: 0x56753d,
    roughness: 0.78,
    metalness: 0.02,
  });

  for (let i = 0; i < lianaCount; i++) {
    const a = (i / lianaCount) * Math.PI * 2 + 0.4;
    const rad = 12.5 + (i % 3) * 3.8;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = groundHeightAt('hutan', x, z);
    const topY = y + 8.5 + rand() * 3.2;
    const hangLen = 4.2 + rand() * 3.8;
    const swayDir = (rand() - 0.5) * 1.4;

    const lCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(swayDir * 0.55, -hangLen * 0.42, (rand() - 0.5) * 0.8),
      new THREE.Vector3(swayDir, -hangLen * 0.78, (rand() - 0.5) * 0.9),
      new THREE.Vector3(swayDir * 0.85, -hangLen, (rand() - 0.5) * 0.6),
    ]);
    const lGeo = new THREE.TubeGeometry(lCurve, 8, 0.032 + rand() * 0.02, 4, false);
    const lMesh = new THREE.Mesh(lGeo, lianaMat);
    lMesh.position.set(x, topY, z);
    group.add(lMesh);
    lianas.push({ mesh: lMesh, phase: i * 1.37, amp: 0.022 + rand() * 0.018 });
  }

  // =========================================================================
  // 8. NATURAL WINDING RAINFOREST RIVER (Sungai Hutan Mengalir)
  // =========================================================================
  const waterGeo = new THREE.PlaneGeometry(52, 52, lowPower ? 14 : 24, lowPower ? 14 : 24);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x3b7b6e,
    map: tex.waterColorMap,
    bumpMap: lowPower ? null : tex.waterBumpMap,
    bumpScale: 0.09,
    roughness: 0.12,
    metalness: 0.18,
    envMapIntensity: 1.5,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = RAINFOREST_WATER_BASE_Y;
  waterMesh.renderOrder = 2;
  waterMesh.receiveShadow = true;
  waterMesh.name = 'hutan_sungai';

  tagClickable(waterMesh, {
    id: 'hutan_sungai_alami',
    title: 'Sungai Hutan Hujan Sumatera',
    subtitle: 'Komponen Abiotik · Sumber Air & Kelembapan',
    roleLabel: 'Aliran Air Alami',
    category: 'abiotik',
    description:
      'Aliran sungai jernih di celah hutan tropis menjaga kelembapan udara, menjadi sumber minum satwa liar, dan mengalirkan mineral hara ke seluruh lembah hutan.',
    ipaFact: 'Akar pohon-pohon besar di sekitar sungai hutan berfungsi seperti spons raksasa yang mencegah banjir dan kekeringan.',
  });
  group.add(waterMesh);

  // =========================================================================
  // 9. VOLUMETRIC 3D SHADER SUN RAYS PIERCING THE FOREST CANOPY + FLOOR POOLS
  // =========================================================================
  // [impactX, impactZ, topRadius, bottomRadius, length, baseOpacity]
  const beamConfigs: Array<[number, number, number, number, number, number]> = [
    [6.8, 5.4, 0.95, 2.8, 17.5, 0.18],
    [10.2, 1.8, 1.05, 3.1, 18.0, 0.17],
    [2.4, 8.8, 0.85, 2.5, 16.5, 0.15],
    [-1.8, 3.6, 0.95, 2.9, 17.8, 0.16],
    [8.6, -3.2, 0.9, 2.6, 17.0, 0.14],
    [1.8, 13.0, 0.8, 2.3, 16.0, 0.14],
    [-5.8, 8.2, 1.0, 3.0, 18.0, 0.15],
    [12.6, 7.6, 0.85, 2.5, 16.5, 0.15],
    [4.4, -1.2, 0.9, 2.7, 17.5, 0.16],
    [-4.2, -3.6, 1.0, 2.9, 18.0, 0.13],
  ];
  const activeBeamCount = lowPower ? 6 : beamConfigs.length;

  const patchGeo = new THREE.PlaneGeometry(1, 1);
  patchGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < activeBeamCount; i++) {
    const [bx, bz, topR, botR, len, baseOp] = beamConfigs[i];
    const by = Math.max(-0.18, groundHeightAt('hutan', bx, bz));

    // Open tapered 3D volumetric cone anchored at its bottom (y = 0 -> y = len)
    const coneGeo = new THREE.CylinderGeometry(topR, botR, len, lowPower ? 12 : 18, 1, true);
    coneGeo.translate(0, len * 0.5, 0);

    const beamMat = createVolumetricSunbeamMaterial(baseOp, i * 1.47);
    const beamMesh = new THREE.Mesh(coneGeo, beamMat);
    beamMesh.position.set(bx, by - 0.15, bz);
    beamMesh.renderOrder = 3;
    group.add(beamMesh);

    sunbeams.push({
      mesh: beamMesh,
      mat: beamMat,
      baseX: bx,
      baseY: by - 0.15,
      baseZ: bz,
      length: len,
      baseOpacity: baseOp,
      phase: i * 1.35,
    });

    // Sunlit dappled floor light pool where the ray strikes the forest ground / river
    const patchOp = 0.16 + (i % 3) * 0.03;
    const patchMat = new THREE.MeshBasicMaterial({
      map: tex.dappleLightMap,
      color: 0xffe49c,
      transparent: true,
      opacity: patchOp,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const patchMesh = new THREE.Mesh(patchGeo, patchMat);
    patchMesh.position.set(bx, by + 0.045, bz);
    const patchSize = botR * 2.15;
    patchMesh.scale.set(patchSize, 1, patchSize * 1.15);
    patchMesh.rotation.y = i * 0.85;
    // Gently align floor light pool to local ground slope
    const slopeX = groundHeightAt('hutan', bx + 0.8, bz) - groundHeightAt('hutan', bx - 0.8, bz);
    const slopeZ = groundHeightAt('hutan', bx, bz + 0.8) - groundHeightAt('hutan', bx, bz - 0.8);
    patchMesh.rotation.z = THREE.MathUtils.clamp(Math.atan2(slopeX, 1.6), -0.35, 0.35);
    patchMesh.rotation.x = THREE.MathUtils.clamp(-Math.atan2(slopeZ, 1.6), -0.35, 0.35);
    group.add(patchMesh);

    floorLightPatches.push({
      mesh: patchMesh,
      mat: patchMat,
      baseOpacity: patchOp,
      phase: i * 1.35,
    });
  }

  // =========================================================================
  // 10. DRIFTING LOW HUMID MIST LAYERS (Kabut Tipis Hutan Hujan)
  // =========================================================================
  const mistCount = lowPower ? 7 : 12;
  const mistGeo = new THREE.PlaneGeometry(13, 13);
  mistGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < mistCount; i++) {
    const a = (i / mistCount) * Math.PI * 2;
    const dist = i < 4 ? 3.5 + i * 2.6 : 12.5 + (i % 4) * 4.5;
    const mx = Math.cos(a) * dist;
    const mz = Math.sin(a) * dist;
    const my =
      groundHeightAt('hutan', mx, mz) +
      (riverDistAt(mx, mz) < 3.5 ? 0.65 : 1.45 + (i % 3) * 0.65);
    const baseOp = 0.052 + (i % 3) * 0.016;
    const mMat = new THREE.MeshBasicMaterial({
      map: tex.mistMap,
      color: 0xb9d1c0,
      transparent: true,
      opacity: baseOp,
      depthWrite: false,
    });
    const mMesh = new THREE.Mesh(mistGeo, mMat);
    mMesh.position.set(mx, my, mz);
    mMesh.scale.setScalar(0.85 + (i % 3) * 0.38);
    group.add(mMesh);

    mistLayers.push({
      mesh: mMesh,
      baseX: mx,
      baseZ: mz,
      baseY: my,
      speedX: 0.14 + (i % 3) * 0.06,
      speedZ: 0.09 + ((i + 1) % 3) * 0.05,
      phase: i * 1.15,
      baseOpacity: baseOp,
    });
  }

  // =========================================================================
  // 11. DISTANT GLIDING TROPICAL FOREST BIRDS
  // =========================================================================
  const birdCount = lowPower ? 3 : 5;
  const birdMat = new THREE.MeshStandardMaterial({
    color: 0x2c362e,
    roughness: 0.65,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const bodyGeo = new THREE.ConeGeometry(0.08, 0.42, 5);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.PlaneGeometry(0.46, 0.18);
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0.23, 0, 0);

  for (let i = 0; i < birdCount; i++) {
    const bGroup = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, birdMat);
    const leftWing = new THREE.Mesh(wingGeo, birdMat);
    const rightWing = new THREE.Mesh(wingGeo, birdMat);
    rightWing.scale.x = -1;
    bGroup.add(body, leftWing, rightWing);
    bGroup.scale.setScalar(0.85 + (i % 3) * 0.22);
    group.add(bGroup);

    birds.push({
      group: bGroup,
      leftWing,
      rightWing,
      centerX: (i - 2) * 3.5,
      centerZ: -4 + (i % 3) * 3.5,
      radius: 13 + i * 3.2,
      altitude: 11.5 + (i % 3) * 2.6,
      angle: i * 1.35,
      speed: 0.16 + (i % 3) * 0.045,
      flapSpeed: 5.5 + (i % 3) * 1.1,
      phase: i * 2.1,
    });
  }

  return {
    group,
    mistLayers,
    sunbeams,
    floorLightPatches,
    lianas,
    birds,
    waterMesh,
    waterNormalTex: tex.waterBumpMap,
    waterColorTex: tex.waterColorMap,
  };
}

/**
 * Per-frame zero-GC animation for the Sumatran Rainforest environment:
 * updates shared foliage wind/SSS uniforms, aligns 3D volumetric sun rays to the live sun vector,
 * modulates sunlit dappled floor pools, scrolls river ripples, drifts mist, and glides canopy birds.
 */
export function updateSumatranRainforest(
  rig: SumatranRainforestRig,
  t: number,
  dt: number,
  cloudLightFactor: number,
  sunDirection?: THREE.Vector3,
  sunColor?: THREE.Color,
): void {
  // 0. Sync shared foliage shader uniforms (wind sway + backlit leaf translucency)
  foliageSharedUniforms.uTime.value = t;
  if (sunDirection) {
    foliageSharedUniforms.uSunDir.value.copy(sunDirection).normalize();
  }
  if (sunColor) {
    foliageSharedUniforms.uSunColor.value.copy(sunColor);
    _sunColorTmp.copy(sunColor).lerp(_warmSunLift, 0.35);
  } else {
    _sunColorTmp.setHex(0xfff0be);
  }

  // 1. Flowing rainforest stream texture scroll + subtle surface breathing
  if (rig.waterColorTex) {
    rig.waterColorTex.offset.x = (rig.waterColorTex.offset.x + dt * 0.075) % 1;
    rig.waterColorTex.offset.y = (rig.waterColorTex.offset.y - dt * 0.035 + 1) % 1;
  }
  if (rig.waterNormalTex) {
    rig.waterNormalTex.offset.x = (rig.waterNormalTex.offset.x + dt * 0.11) % 1;
    rig.waterNormalTex.offset.y = (rig.waterNormalTex.offset.y - dt * 0.05 + 1) % 1;
  }
  if (rig.waterMesh) {
    rig.waterMesh.position.y = rainforestWaterSurfaceY(t);
  }

  // 2. Align volumetric 3D sun rays strictly with live directional sunlight + gentle cloud shimmer
  _beamQuat.setFromUnitVectors(_upAxis, foliageSharedUniforms.uSunDir.value);
  for (let i = 0; i < rig.sunbeams.length; i++) {
    const b = rig.sunbeams[i];
    b.mesh.quaternion.slerp(_beamQuat, Math.min(1, dt * 4.0));
    const shimmer = 0.82 + 0.18 * Math.sin(t * 0.42 + b.phase);
    b.mat.uniforms.uOpacity.value = b.baseOpacity * shimmer * cloudLightFactor;
    b.mat.uniforms.uSunColor.value.copy(_sunColorTmp);
  }

  // 3. Synchronize dappled sunlit floor light pools with the overhead sun rays
  for (let i = 0; i < rig.floorLightPatches.length; i++) {
    const p = rig.floorLightPatches[i];
    const shimmer = 0.82 + 0.18 * Math.sin(t * 0.42 + p.phase);
    p.mat.opacity = p.baseOpacity * shimmer * cloudLightFactor;
    p.mat.color.copy(_sunColorTmp);
  }

  // 4. Drifting humid mist layers
  for (let i = 0; i < rig.mistLayers.length; i++) {
    const m = rig.mistLayers[i];
    m.mesh.position.x = m.baseX + Math.sin(t * m.speedX + m.phase) * 2.8;
    m.mesh.position.z = m.baseZ + Math.cos(t * m.speedZ + m.phase) * 2.4;
    m.mesh.position.y = m.baseY + Math.sin(t * 0.35 + m.phase) * 0.22;
    m.mesh.rotation.y = t * 0.025 + m.phase;
  }

  // 5. Hanging lianas swaying subtly in forest breeze
  for (let i = 0; i < rig.lianas.length; i++) {
    const l = rig.lianas[i];
    l.mesh.rotation.z = Math.sin(t * 0.85 + l.phase) * l.amp;
    l.mesh.rotation.x = Math.cos(t * 0.65 + l.phase) * (l.amp * 0.65);
  }

  // 6. Distant tropical birds gliding & intermittently flapping high above the canopy
  for (let i = 0; i < rig.birds.length; i++) {
    const bird = rig.birds[i];
    bird.angle += dt * bird.speed;
    const x = bird.centerX + Math.cos(bird.angle) * bird.radius;
    const z = bird.centerZ + Math.sin(bird.angle) * bird.radius;
    const y = bird.altitude + Math.sin(t * 0.6 + bird.phase) * 0.9;
    bird.group.position.set(x, y, z);

    const nextX = bird.centerX + Math.cos(bird.angle + 0.05) * bird.radius;
    const nextZ = bird.centerZ + Math.sin(bird.angle + 0.05) * bird.radius;
    bird.group.rotation.y = Math.atan2(nextX - x, nextZ - z);

    const glideMask = Math.max(0, Math.sin(t * 0.7 + bird.phase));
    const flap = Math.sin(t * bird.flapSpeed + bird.phase) * 0.58 * (0.25 + 0.75 * glideMask);
    bird.leftWing.rotation.z = flap;
    bird.rightWing.rotation.z = -flap;
  }
}
