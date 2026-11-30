import * as THREE from 'three';

function markShared<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(res: T): T {
  res.userData.shared = true;
  return res;
}

function makeSeededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a smooth multi-station lofted anatomical mesh along +X (length), Y (vertical), Z (width).
 * Each station: { x, yc, ry, rz, topPinch? } where topPinch shapes the dorsal ridge (e.g. keel/hump/carapace).
 */
function buildLoftedBody(
  stations: Array<{ x: number; yc: number; ry: number; rz: number; topPow?: number; botFlat?: number }>,
  radialSegs = 16,
): THREE.BufferGeometry {
  const rings = stations.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const minX = stations[0].x;
  const maxX = stations[rings - 1].x;
  const spanX = Math.max(0.0001, maxX - minX);

  for (let i = 0; i < rings; i++) {
    const st = stations[i];
    const u = (st.x - minX) / spanX;
    const topPow = st.topPow ?? 1.0;
    const botFlat = st.botFlat ?? 1.0;
    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      let yOff: number;
      if (sinT >= 0) {
        yOff = Math.pow(sinT, topPow) * st.ry;
      } else {
        yOff = -Math.pow(-sinT, botFlat) * st.ry;
      }
      const zOff = cosT * st.rz;
      positions.push(st.x, st.yc + yOff, zOff);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return markShared(geo);
}

/**
 * Builds a variable-radius curved organic tube along a CatmullRomCurve3 (used for camel S-neck, eagle beak, etc.).
 */
function buildTaperedCurveMesh(
  curve: THREE.CatmullRomCurve3,
  radiusFn: (u: number) => { ry: number; rz: number },
  tubularSegs = 16,
  radialSegs = 12,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const upOrtho = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    curve.getPointAt(u, pt);
    const tangent = frames.tangents[i];
    side.crossVectors(tangent, upRef);
    if (side.lengthSq() < 0.0001) side.set(0, 0, 1);
    else side.normalize();
    upOrtho.crossVectors(side, tangent).normalize();

    const { ry, rz } = radiusFn(u);
    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const px = pt.x + side.x * cosT * rz + upOrtho.x * sinT * ry;
      const py = pt.y + side.y * cosT * rz + upOrtho.y * sinT * ry;
      const pz = pt.z + side.z * cosT * rz + upOrtho.z * sinT * ry;
      positions.push(px, py, pz);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return markShared(geo);
}

/**
 * Builds a single sculpted aerodynamic feather blade extending along +X (length) and ±Z (width) with gentle camber.
 */
function buildFeatherGeo(length: number, width: number, camber = 0.04, archY = 0.02): THREE.BufferGeometry {
  const stations = [
    { u: 0.0, w: 0.16, y: 0.0 },
    { u: 0.2, w: 0.78, y: archY * 0.45 },
    { u: 0.55, w: 1.0, y: archY },
    { u: 0.84, w: 0.72, y: archY * 0.82 },
    { u: 1.0, w: 0.06, y: archY * 0.35 },
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const x = st.u * length;
    const hw = st.w * width * 0.5;
    // Left edge, raised quill center, right edge
    positions.push(x, st.y - camber * 0.35, -hw);
    uvs.push(st.u, 0);
    positions.push(x, st.y + camber, 0);
    uvs.push(st.u, 0.5);
    positions.push(x, st.y - camber * 0.35, hw);
    uvs.push(st.u, 1);
  }

  for (let i = 0; i < stations.length - 1; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return markShared(geo);
}

// ============================================================================
// CACHED PROCEDURAL PBR TEXTURES FOR DESERT CREATURES
// ============================================================================

interface DesertCreatureTexPair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

let cachedEagleTex: DesertCreatureTexPair | null = null;
let cachedCamelTex: DesertCreatureTexPair | null = null;
let cachedScorpionTex: DesertCreatureTexPair | null = null;
let cachedRaptorEyeTex: THREE.CanvasTexture | null = null;
let cachedCamelEyeTex: THREE.CanvasTexture | null = null;

function createCanvasPair(w: number, h: number): {
  cCanvas: HTMLCanvasElement;
  cCtx: CanvasRenderingContext2D;
  bCanvas: HTMLCanvasElement;
  bCtx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d');
  const bCanvas = document.createElement('canvas');
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext('2d');
  if (!cCtx || !bCtx) return null;
  return { cCanvas, cCtx, bCanvas, bCtx };
}

function finalizePair(cCanvas: HTMLCanvasElement, bCanvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): DesertCreatureTexPair {
  const map = markShared(new THREE.CanvasTexture(cCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const bumpMap = markShared(new THREE.CanvasTexture(bCanvas));
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.anisotropy = 4;
  return { map, bumpMap };
}

function getEaglePlumageTextures(): DesertCreatureTexPair | null {
  if (cachedEagleTex) return cachedEagleTex;
  const pair = createCanvasPair(512, 256);
  if (!pair) return null;
  const { cCanvas, cCtx, bCanvas, bCtx } = pair;
  const rand = makeSeededRand(8113);

  // Rich chestnut-umber dorsal to warm golden-buff plumage gradient
  const grad = cCtx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#5a3a22');
  grad.addColorStop(0.42, '#6c4829');
  grad.addColorStop(0.75, '#472c18');
  grad.addColorStop(1, '#311d10');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 512, 256);

  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, 512, 256);

  // Layered overlapping scalloped raptor feathers with pale golden-ochre edges & dark rachis shafts
  const rows = 14;
  const cols = 22;
  const rowH = 256 / rows;
  const colW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + (r % 2) * 0.5) * colW;
      const cy = r * rowH;
      const shade = rand();
      const fill =
        shade < 0.28
          ? '#4b2f1a'
          : shade < 0.62
            ? '#644024'
            : shade < 0.85
              ? '#7c5330'
              : '#9a6e3e';
      cCtx.fillStyle = fill;
      cCtx.beginPath();
      cCtx.ellipse(cx, cy + rowH * 0.45, colW * 0.56, rowH * 0.62, 0, 0, Math.PI * 2);
      cCtx.fill();

      // Golden-buff feather rim highlight
      cCtx.strokeStyle = 'rgba(218, 178, 120, 0.32)';
      cCtx.lineWidth = 1.2;
      cCtx.beginPath();
      cCtx.arc(cx, cy + rowH * 0.45, colW * 0.46, 0.2, Math.PI - 0.2);
      cCtx.stroke();

      // Feather shaft & barb bump detail
      bCtx.fillStyle = '#9a9a9a';
      bCtx.beginPath();
      bCtx.ellipse(cx, cy + rowH * 0.45, colW * 0.48, rowH * 0.55, 0, 0, Math.PI * 2);
      bCtx.fill();

      cCtx.strokeStyle = 'rgba(34, 20, 10, 0.45)';
      cCtx.lineWidth = 0.9;
      cCtx.beginPath();
      cCtx.moveTo(cx, cy - rowH * 0.1);
      cCtx.lineTo(cx, cy + rowH * 0.95);
      cCtx.stroke();

      bCtx.strokeStyle = '#d8d8d8';
      bCtx.lineWidth = 1.0;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy - rowH * 0.05);
      bCtx.lineTo(cx, cy + rowH * 0.9);
      bCtx.stroke();
    }
  }

  cachedEagleTex = finalizePair(cCanvas, bCanvas, 1, 1);
  return cachedEagleTex;
}

function getCamelCoatTextures(): DesertCreatureTexPair | null {
  if (cachedCamelTex) return cachedCamelTex;
  const pair = createCanvasPair(512, 256);
  if (!pair) return null;
  const { cCanvas, cCtx, bCanvas, bCtx } = pair;
  const rand = makeSeededRand(4219);

  // Warm natural desert camel wool coat: sunlit sandy-beige dorsal fading to pale cream underbelly
  const grad = cCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#c69e6a');
  grad.addColorStop(0.28, '#d4af7a');
  grad.addColorStop(0.55, '#c89e68');
  grad.addColorStop(0.82, '#dfc498');
  grad.addColorStop(1.0, '#d6b685');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 512, 256);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 256);

  // Soft mottled natural coat patches (sun-bleached shoulders, darker weathered wool)
  for (let i = 0; i < 140; i++) {
    const x = rand() * 512;
    const y = rand() * 256;
    const rx = 12 + rand() * 34;
    const ry = 8 + rand() * 24;
    cCtx.fillStyle =
      rand() > 0.5
        ? `rgba(155, 112, 65, ${0.06 + rand() * 0.1})`
        : `rgba(240, 220, 184, ${0.08 + rand() * 0.12})`;
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Fine directional camel hair fibers & matte wool tuft micro-relief
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 256;
    const len = 3 + rand() * 7;
    const ang = (rand() - 0.5) * 0.42;
    const light = rand() > 0.48;
    cCtx.strokeStyle = light ? 'rgba(244, 228, 198, 0.24)' : 'rgba(130, 92, 52, 0.22)';
    cCtx.lineWidth = 0.8 + rand() * 0.7;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    cCtx.stroke();

    bCtx.strokeStyle = light ? 'rgba(210, 210, 210, 0.35)' : 'rgba(65, 65, 65, 0.35)';
    bCtx.lineWidth = 1.0;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
  }

  cachedCamelTex = finalizePair(cCanvas, bCanvas, 1, 1);
  return cachedCamelTex;
}

function getScorpionChitinTextures(): DesertCreatureTexPair | null {
  if (cachedScorpionTex) return cachedScorpionTex;
  const pair = createCanvasPair(256, 256);
  if (!pair) return null;
  const { cCanvas, cCtx, bCanvas, bCtx } = pair;
  const rand = makeSeededRand(9907);

  // Authentic desert scorpion sandy-ochre & weathered umber chitin carapace
  const grad = cCtx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#9a6b39');
  grad.addColorStop(0.5, '#7e5226');
  grad.addColorStop(1, '#5c3818');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 256, 256);

  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, 256, 256);

  // Chitin mottling & dorsal keel shading
  for (let i = 0; i < 85; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 6 + rand() * 22;
    cCtx.fillStyle =
      rand() > 0.45
        ? `rgba(60, 34, 14, ${0.12 + rand() * 0.16})`
        : `rgba(186, 140, 82, ${0.12 + rand() * 0.14})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Fine arthropod cuticle granulation (micro-tubercles)
  for (let i = 0; i < 1400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.6 + rand() * 1.4;
    const bright = rand() > 0.5;
    cCtx.fillStyle = bright ? 'rgba(214, 172, 112, 0.24)' : 'rgba(42, 24, 10, 0.28)';
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = bright ? 'rgba(225, 225, 225, 0.42)' : 'rgba(50, 50, 50, 0.4)';
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  cachedScorpionTex = finalizePair(cCanvas, bCanvas, 1, 1);
  return cachedScorpionTex;
}

function getRaptorEyeTexture(): THREE.CanvasTexture | null {
  if (cachedRaptorEyeTex) return cachedRaptorEyeTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  g.addColorStop(0.0, '#100d0a');
  g.addColorStop(0.38, '#16110c');
  g.addColorStop(0.45, '#e8a928');
  g.addColorStop(0.8, '#c97f14');
  g.addColorStop(1.0, '#3a220c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(24, 24, 3.8, 0, Math.PI * 2);
  ctx.fill();
  cachedRaptorEyeTex = markShared(new THREE.CanvasTexture(c));
  cachedRaptorEyeTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRaptorEyeTex;
}

function getCamelEyeTexture(): THREE.CanvasTexture | null {
  if (cachedCamelEyeTex) return cachedCamelEyeTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 8, 32, 32, 30);
  g.addColorStop(0.0, '#0e0a08');
  g.addColorStop(0.48, '#281a10');
  g.addColorStop(0.84, '#47301e');
  g.addColorStop(1.0, '#1c120b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(255,248,236,0.55)';
  ctx.beginPath();
  ctx.arc(25, 24, 3.2, 0, Math.PI * 2);
  ctx.fill();
  cachedCamelEyeTex = markShared(new THREE.CanvasTexture(c));
  cachedCamelEyeTex.colorSpace = THREE.SRGBColorSpace;
  return cachedCamelEyeTex;
}

// ============================================================================
// 1. DESERT EAGLE (Elang Gurun) — Sculpted Anatomical Raptor + 2-Stage Wings
// ============================================================================

export interface EagleFlightHint {
  swoopWeight?: number;   // 0 = thermal soar, 1 = tucked stooping dive
  flapBoost?: number;     // > 0 forces active strong wingbeats (e.g. climbing with prey)
  talonExtend?: number;   // 0 = tucked rearward in flight, 1 = swung forward & down clutching prey
  headPitch?: number;     // downward raptor lock-on angle
  perchedWeight?: number; // 0 = airborne, 1 = standing upright on ground/carcass with wings folded
  feedWeight?: number;    // 0 = upright alert, 1 = bowing forward pecking & tearing at leftover prey
}

export interface DesertEagleRig {
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftWingInner: THREE.Group;
  leftWingOuter: THREE.Group;
  rightWingInner: THREE.Group;
  rightWingOuter: THREE.Group;
  tailPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
}

interface EagleSharedAssets {
  bodyGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  browGeo: THREE.BufferGeometry;
  upperBeakGeo: THREE.BufferGeometry;
  lowerBeakGeo: THREE.BufferGeometry;
  cereGeo: THREE.BufferGeometry;
  eyeGeo: THREE.BufferGeometry;
  innerWingGeo: THREE.BufferGeometry;
  covertFeatherGeo: THREE.BufferGeometry;
  primaryFeatherGeo: THREE.BufferGeometry;
  tailFeatherGeo: THREE.BufferGeometry;
  thighGeo: THREE.BufferGeometry;
  tarsusGeo: THREE.BufferGeometry;
  talonGeo: THREE.BufferGeometry;
  bodyMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  darkFeatherMat: THREE.MeshStandardMaterial;
  tailFeatherMat: THREE.MeshStandardMaterial;
  beakMat: THREE.MeshStandardMaterial;
  cereFootMat: THREE.MeshStandardMaterial;
  talonMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
}

let cachedEagleAssets: EagleSharedAssets | null = null;

function getEagleAssets(): EagleSharedAssets {
  if (cachedEagleAssets) return cachedEagleAssets;
  const tex = getEaglePlumageTextures();
  const eyeTex = getRaptorEyeTexture();

  // Aerodynamic raptor torso with prominent chest keel & tapered tail base (+X forward)
  const bodyGeo = buildLoftedBody(
    [
      { x: -0.46, yc: 0.02, ry: 0.04, rz: 0.055 },
      { x: -0.28, yc: 0.0, ry: 0.125, rz: 0.145, topPow: 0.9, botFlat: 0.95 },
      { x: 0.0, yc: -0.015, ry: 0.2, rz: 0.215, topPow: 0.85, botFlat: 1.05 },
      { x: 0.24, yc: -0.005, ry: 0.215, rz: 0.21, topPow: 0.9, botFlat: 1.15 },
      { x: 0.42, yc: 0.035, ry: 0.145, rz: 0.145 },
      { x: 0.54, yc: 0.065, ry: 0.085, rz: 0.085 },
    ],
    16,
  );

  const neckGeo = buildLoftedBody(
    [
      { x: -0.06, yc: 0.0, ry: 0.115, rz: 0.115 },
      { x: 0.08, yc: 0.025, ry: 0.105, rz: 0.102 },
      { x: 0.18, yc: 0.045, ry: 0.092, rz: 0.088 },
    ],
    12,
  );

  // Sculpted raptor cranium: slightly flattened crown, tapered face
  const headGeo = buildLoftedBody(
    [
      { x: -0.08, yc: 0.0, ry: 0.09, rz: 0.085 },
      { x: 0.03, yc: 0.015, ry: 0.102, rz: 0.095, topPow: 0.78 },
      { x: 0.13, yc: 0.005, ry: 0.082, rz: 0.075, topPow: 0.82 },
      { x: 0.21, yc: -0.015, ry: 0.045, rz: 0.046 },
    ],
    14,
  );

  // Prominent supraocular brow ridge
  const browGeo = markShared(new THREE.BoxGeometry(0.11, 0.022, 0.032));

  // Curved hooked upper raptor beak via tapered curve
  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.01, 0),
    new THREE.Vector3(0.09, 0.015, 0),
    new THREE.Vector3(0.165, -0.018, 0),
    new THREE.Vector3(0.195, -0.078, 0),
  ]);
  const upperBeakGeo = buildTaperedCurveMesh(
    beakCurve,
    (u) => ({
      ry: THREE.MathUtils.lerp(0.042, 0.006, Math.pow(u, 1.15)),
      rz: THREE.MathUtils.lerp(0.034, 0.004, Math.pow(u, 1.2)),
    }),
    10,
    8,
  );

  const lowerBeakGeo = markShared(new THREE.ConeGeometry(0.024, 0.115, 7));
  lowerBeakGeo.rotateZ(-Math.PI / 2 - 0.12);

  const cereGeo = markShared(new THREE.SphereGeometry(0.044, 10, 8));
  cereGeo.scale(1.15, 0.88, 0.96);

  const eyeGeo = markShared(new THREE.SphereGeometry(0.027, 10, 8));

  // Sculpted cambered inner wing airfoil extending along +Z (mirrored for left wing)
  const wingStations = [
    { z: 0.0, chord: 0.56, thick: 0.058, xShift: 0.04, y: 0.0 },
    { z: 0.32, chord: 0.58, thick: 0.052, xShift: 0.08, y: 0.045 },
    { z: 0.68, chord: 0.52, thick: 0.04, xShift: 0.07, y: 0.065 },
    { z: 0.96, chord: 0.42, thick: 0.026, xShift: 0.02, y: 0.04 },
  ];
  const wPos: number[] = [];
  const wUvs: number[] = [];
  const wIdx: number[] = [];
  const profN = 10;
  for (let i = 0; i < wingStations.length; i++) {
    const s = wingStations[i];
    const u = i / (wingStations.length - 1);
    for (let j = 0; j <= profN; j++) {
      const v = j / profN;
      const ang = v * Math.PI * 2;
      // Airfoil cross-section: rounded leading edge (+X), sharp trailing edge (-X)
      const cx = Math.cos(ang);
      const sx = Math.sin(ang);
      const localX = s.xShift + (cx * 0.5) * s.chord;
      const camberY = Math.max(0, 1 - cx * cx) * 0.032;
      const localY = s.y + camberY + sx * s.thick * (cx > 0 ? 1.0 : 0.65);
      wPos.push(localX, localY, s.z);
      wUvs.push(u, v);
    }
  }
  const wCols = profN + 1;
  for (let i = 0; i < wingStations.length - 1; i++) {
    for (let j = 0; j < profN; j++) {
      const a = i * wCols + j;
      const b = (i + 1) * wCols + j;
      const c = (i + 1) * wCols + (j + 1);
      const d = i * wCols + (j + 1);
      wIdx.push(a, d, b, b, d, c);
    }
  }
  const innerWingGeo = new THREE.BufferGeometry();
  innerWingGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  innerWingGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUvs, 2));
  innerWingGeo.setIndex(wIdx);
  innerWingGeo.computeVertexNormals();
  markShared(innerWingGeo);

  const covertFeatherGeo = buildFeatherGeo(0.42, 0.13, 0.018, 0.015);
  const primaryFeatherGeo = buildFeatherGeo(0.86, 0.125, 0.016, 0.048);
  const tailFeatherGeo = buildFeatherGeo(0.58, 0.12, 0.014, 0.01);

  const thighGeo = markShared(new THREE.ConeGeometry(0.085, 0.24, 8));
  thighGeo.rotateX(Math.PI);
  const tarsusGeo = markShared(new THREE.CylinderGeometry(0.022, 0.018, 0.17, 7));
  const talonGeo = markShared(new THREE.ConeGeometry(0.013, 0.075, 6));

  const bodyMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex?.map ?? null,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.04,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );

  // Golden-ochre crown & nape hackles (authentic desert golden/steppe eagle coloration)
  const headMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xc29558,
      map: tex?.map ?? null,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.028,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );

  const darkFeatherMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x352214,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  const tailFeatherMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x5c3c22,
      map: tex?.map ?? null,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.025,
      roughness: 0.84,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  const beakMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x3d3630,
      roughness: 0.5,
      metalness: 0.06,
    }),
  );

  const cereFootMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xd9a738,
      roughness: 0.65,
      metalness: 0.03,
    }),
  );

  const talonMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x1e1915,
      roughness: 0.42,
      metalness: 0.1,
    }),
  );

  const eyeMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: eyeTex,
      roughness: 0.2,
      metalness: 0.05,
    }),
  );

  cachedEagleAssets = {
    bodyGeo,
    neckGeo,
    headGeo,
    browGeo,
    upperBeakGeo,
    lowerBeakGeo,
    cereGeo,
    eyeGeo,
    innerWingGeo,
    covertFeatherGeo,
    primaryFeatherGeo,
    tailFeatherGeo,
    thighGeo,
    tarsusGeo,
    talonGeo,
    bodyMat,
    headMat,
    darkFeatherMat,
    tailFeatherMat,
    beakMat,
    cereFootMat,
    talonMat,
    eyeMat,
  };
  return cachedEagleAssets;
}

function buildEagleWingSide(assets: EagleSharedAssets, sideSign: 1 | -1): {
  inner: THREE.Group;
  outer: THREE.Group;
} {
  const inner = new THREE.Group();
  inner.position.set(0.14, 0.08, sideSign * 0.14);

  const wingMesh = new THREE.Mesh(assets.innerWingGeo, assets.bodyMat);
  if (sideSign < 0) {
    wingMesh.scale.z = -1;
  }
  wingMesh.castShadow = true;
  inner.add(wingMesh);

  // Layered trailing secondary flight feathers along inner wing
  for (let f = 0; f < 5; f++) {
    const sec = new THREE.Mesh(assets.covertFeatherGeo, assets.darkFeatherMat);
    sec.position.set(-0.08 + f * 0.015, 0.015 + f * 0.008, sideSign * (0.14 + f * 0.18));
    sec.rotation.y = Math.PI + sideSign * (0.18 + f * 0.04);
    sec.rotation.z = -0.05;
    sec.castShadow = true;
    inner.add(sec);
  }

  // Articulated outer wrist pivot with 6 separated primary flight feathers (iconic eagle finger-tips!)
  const outer = new THREE.Group();
  outer.position.set(0.04, 0.042, sideSign * 0.92);
  inner.add(outer);

  const primaryCount = 6;
  for (let p = 0; p < primaryCount; p++) {
    const frac = p / (primaryCount - 1); // 0 = leading finger tip, 1 = inner primary
    const feather = new THREE.Mesh(assets.primaryFeatherGeo, assets.darkFeatherMat);
    const lenScale = 1.06 - frac * 0.24;
    feather.scale.set(lenScale, 1, 0.92 + frac * 0.18);
    // Fan outward along ±Z and sweep gently back along -X
    const sweepAngle = sideSign * (Math.PI * 0.5 - 0.12 - frac * 0.56);
    feather.rotation.y = -sweepAngle;
    // Slight upward aero tip curl on leading primaries
    feather.rotation.z = 0.09 - frac * 0.07;
    feather.position.set(0.08 - frac * 0.22, 0.005 * (1 - frac), sideSign * (0.01 + frac * 0.03));
    feather.castShadow = true;
    outer.add(feather);
  }

  return { inner, outer };
}

export function createDesertEagleModel(group: THREE.Group): DesertEagleRig {
  const assets = getEagleAssets();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const torso = new THREE.Mesh(assets.bodyGeo, assets.bodyMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Neck + sculpted head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0.46, 0.06, 0);
  bodyGroup.add(headPivot);

  const neck = new THREE.Mesh(assets.neckGeo, assets.headMat);
  neck.castShadow = true;
  headPivot.add(neck);

  const skull = new THREE.Mesh(assets.headGeo, assets.headMat);
  skull.position.set(0.18, 0.045, 0);
  skull.castShadow = true;
  headPivot.add(skull);

  // Supraocular brow ridges + golden-amber raptor eyes
  for (const s of [-1, 1] as const) {
    const brow = new THREE.Mesh(assets.browGeo, assets.headMat);
    brow.position.set(0.28, 0.095, s * 0.064);
    brow.rotation.y = -s * 0.22;
    brow.rotation.x = s * 0.16;
    headPivot.add(brow);

    const eye = new THREE.Mesh(assets.eyeGeo, assets.eyeMat);
    eye.position.set(0.275, 0.068, s * 0.07);
    eye.rotation.y = s * Math.PI * 0.5 - s * 0.28;
    headPivot.add(eye);
  }

  // Yellow cere + curved hooked dark upper beak + lower mandible
  const cere = new THREE.Mesh(assets.cereGeo, assets.cereFootMat);
  cere.position.set(0.37, 0.045, 0);
  headPivot.add(cere);

  const upperBeak = new THREE.Mesh(assets.upperBeakGeo, assets.beakMat);
  upperBeak.position.set(0.375, 0.042, 0);
  upperBeak.castShadow = true;
  headPivot.add(upperBeak);

  const lowerBeak = new THREE.Mesh(assets.lowerBeakGeo, assets.beakMat);
  lowerBeak.position.set(0.42, 0.012, 0);
  headPivot.add(lowerBeak);

  // Articulated 2-stage left & right wings
  const rightWing = buildEagleWingSide(assets, 1);
  const leftWing = buildEagleWingSide(assets, -1);
  bodyGroup.add(rightWing.inner);
  bodyGroup.add(leftWing.inner);

  // Fanned 7-feather tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.4, 0.02, 0);
  bodyGroup.add(tailPivot);

  for (let i = -3; i <= 3; i++) {
    const tf = new THREE.Mesh(assets.tailFeatherGeo, assets.tailFeatherMat);
    tf.rotation.y = Math.PI + i * 0.145;
    tf.position.set(-0.02, -Math.abs(i) * 0.006, i * 0.018);
    tf.scale.set(1 - Math.abs(i) * 0.04, 1, 1);
    tf.castShadow = true;
    tailPivot.add(tf);
  }

  // Tucked feathered thighs + yellow tarsus + curved talons (visible from underneath when soaring & extending during strike!)
  let leftLegPivot!: THREE.Group;
  let rightLegPivot!: THREE.Group;
  for (const s of [-1, 1] as const) {
    const legGrp = new THREE.Group();
    legGrp.position.set(-0.12, -0.14, s * 0.095);
    legGrp.rotation.z = -0.82; // Tucked rearward cleanly in flight
    bodyGroup.add(legGrp);
    if (s < 0) leftLegPivot = legGrp;
    else rightLegPivot = legGrp;

    const thigh = new THREE.Mesh(assets.thighGeo, assets.bodyMat);
    thigh.position.set(0, -0.04, 0);
    legGrp.add(thigh);

    const tarsus = new THREE.Mesh(assets.tarsusGeo, assets.cereFootMat);
    tarsus.position.set(0.02, -0.17, 0);
    tarsus.rotation.z = 0.28;
    legGrp.add(tarsus);

    // 3 forward toes + 1 hallux rear talon
    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(assets.talonGeo, assets.talonMat);
      toe.position.set(0.055, -0.255, t * 0.022);
      toe.rotation.z = Math.PI + 0.55;
      toe.rotation.x = t * 0.25;
      legGrp.add(toe);
    }
    const hallux = new THREE.Mesh(assets.talonGeo, assets.talonMat);
    hallux.position.set(0.005, -0.25, 0);
    hallux.rotation.z = Math.PI - 0.65;
    legGrp.add(hallux);
  }

  return {
    bodyGroup,
    headPivot,
    leftWingInner: leftWing.inner,
    leftWingOuter: leftWing.outer,
    rightWingInner: rightWing.inner,
    rightWingOuter: rightWing.outer,
    tailPivot,
    leftLegPivot,
    rightLegPivot,
  };
}

export function animateDesertEagleRig(
  rig: DesertEagleRig,
  t: number,
  speedMult = 1,
  hint?: EagleFlightHint,
): void {
  const swoop = hint?.swoopWeight ?? 0;
  const flapBoost = hint?.flapBoost ?? 0;
  const talonExtend = hint?.talonExtend ?? 0;
  const perched = THREE.MathUtils.clamp(hint?.perchedWeight ?? 0, 0, 1);
  const feed = THREE.MathUtils.clamp(hint?.feedWeight ?? 0, 0, 1);
  const airW = 1 - perched;

  // Natural thermal soaring cycle: ~5.5s serene dihedral glide followed by ~3.2s strong rhythmic wingbeats
  const cycle = (t * 0.55) % 8.7;
  let flapWeight = 0;
  if (cycle > 5.2 && cycle < 8.4) {
    const u = (cycle - 5.2) / 3.2;
    flapWeight = Math.sin(u * Math.PI);
  }
  // Override with strong wingbeats when climbing with prey, or tucked swept glide when diving; silence when perched!
  flapWeight = THREE.MathUtils.clamp(flapWeight * (1 - swoop * 0.85) + flapBoost, 0, 1.35) * airW;

  const flapPhase = t * (5.4 + flapBoost * 1.4) * speedMult;
  const beatInner = Math.sin(flapPhase) * 0.44 * flapWeight;
  // Outer wrist lags behind inner arm by ~0.75 rad for organic avian wing articulation
  const beatOuter = Math.sin(flapPhase - 0.78) * 0.42 * flapWeight;

  // Dihedral soaring hold + subtle thermal wingtip flex; tucked angled sweep during predatory stoop
  const glideDihedral = (0.08 + Math.sin(t * 1.1) * 0.035 + swoop * 0.24) * airW;
  const glideTipFlex = (0.06 + Math.sin(t * 1.65) * 0.03 - swoop * 0.42) * airW;
  const wingSweepY = swoop * 0.44 * airW;

  // Folded raptor wings when standing on ground beside carcass + subtle protective wing-mantle balance twitch
  const mantlePulse = feed * Math.max(0, Math.sin(t * 2.8)) * 0.16;
  const perchedSweepY = perched * (1.16 - mantlePulse);
  const perchedDroopX = perched * (0.28 - mantlePulse * 0.35);
  const perchedOuterSweepY = perched * (0.34 - mantlePulse * 0.25);

  // Right wing (+Z): positive X rotation tilts wing downward; negative Y sweeps wing back along -X
  rig.rightWingInner.rotation.x = -(glideDihedral + beatInner) + perchedDroopX;
  rig.rightWingInner.rotation.y = -(wingSweepY + perchedSweepY);
  rig.rightWingOuter.rotation.x = -(glideTipFlex + beatOuter) + perched * 0.12;
  rig.rightWingOuter.rotation.y = -(wingSweepY * 0.65 + perchedOuterSweepY);

  // Left wing (-Z): mirror symmetry
  rig.leftWingInner.rotation.x = glideDihedral + beatInner - perchedDroopX;
  rig.leftWingInner.rotation.y = wingSweepY + perchedSweepY;
  rig.leftWingOuter.rotation.x = glideTipFlex + beatOuter - perched * 0.12;
  rig.leftWingOuter.rotation.y = wingSweepY * 0.65 + perchedOuterSweepY;

  // Sharp raptor pecking & upward tearing cadence when scavenging leftover carcass
  const peckWave = Math.sin(t * 5.2);
  const peckDip = feed * (0.52 + Math.max(0, peckWave) * 0.34);
  const tearJerk = feed * Math.max(0, -peckWave) * 0.14;

  // Body subtle lift reaction in flight vs upright grounded stance bowing forward to peck
  rig.bodyGroup.position.y = -beatInner * 0.14 * airW - peckDip * 0.14;
  rig.bodyGroup.rotation.z = -beatInner * 0.07 * airW + perched * 0.34 - peckDip * 0.72 + tearJerk;

  // Tail stabilizes pitch in flight & lowers cleanly as counterbalance when standing on ground
  rig.tailPivot.rotation.z = (0.05 + beatInner * 0.16 - talonExtend * 0.22) * airW - perched * 0.24 + peckDip * 0.22;
  const tailSpread = 1.0 + ((1 - flapWeight * 0.5) * 0.14 + talonExtend * 0.22) * airW - perched * 0.16;
  rig.tailPivot.scale.z = tailSpread;

  // Articulated feathered legs & curved yellow talons: tucked in flight -> forward on strike -> planted vertically when perched!
  const airLegZ = THREE.MathUtils.lerp(-0.82, 0.36, talonExtend);
  const perchedLegZ = 0.06 + peckDip * 0.32; // Counter-rotates against body bow so talons stay planted!
  const legSway = Math.sin(t * 6.5) * 0.04 * talonExtend * airW;
  rig.leftLegPivot.rotation.z = THREE.MathUtils.lerp(airLegZ, perchedLegZ, perched) + legSway;
  rig.rightLegPivot.rotation.z = THREE.MathUtils.lerp(airLegZ, perchedLegZ, perched) - legSway;

  // Alert raptor head scanning downward in flight, or darting down & tugging upward when eating carcass
  const scanScale = 1 - Math.min(1, swoop + talonExtend * 0.7 + feed * 0.85);
  rig.headPivot.rotation.y =
    (Math.sin(t * 0.72) * 0.24 + Math.sin(t * 1.9) * 0.06) * scanScale +
    feed * Math.sin(t * 2.6) * 0.22;
  const baseHeadZ =
    (hint?.headPitch !== undefined ? hint.headPitch : -0.1 + Math.sin(t * 0.48) * 0.06) - swoop * 0.22;
  rig.headPivot.rotation.z = baseHeadZ * airW + perched * (-0.18 - peckDip * 0.78 + tearJerk * 1.1);
}

// ============================================================================
// 2. DESERT CAMEL (Unta Berpunuk Satu / Dromedary) — Anatomical Multi-Segment
// ============================================================================

interface CamelLegRig {
  upper: THREE.Group;
  lower: THREE.Group;
  ankle: THREE.Group;
  isFront: boolean;
  isLeft: boolean;
}

export interface CamelRig {
  torsoGroup: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  earL: THREE.Mesh;
  earR: THREE.Mesh;
  legs: CamelLegRig[];
}

interface CamelSharedAssets {
  torsoGeo: THREE.BufferGeometry;
  humpCrestGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  maneGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  muzzleGeo: THREE.BufferGeometry;
  lipGeo: THREE.BufferGeometry;
  nostrilGeo: THREE.BufferGeometry;
  eyelidGeo: THREE.BufferGeometry;
  eyeGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  frontUpperGeo: THREE.BufferGeometry;
  hindUpperGeo: THREE.BufferGeometry;
  kneeGeo: THREE.BufferGeometry;
  cannonGeo: THREE.BufferGeometry;
  footPadGeo: THREE.BufferGeometry;
  toeNailGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  tailTuftGeo: THREE.BufferGeometry;
  coatMat: THREE.MeshStandardMaterial;
  maneWoolMat: THREE.MeshStandardMaterial;
  muzzleMat: THREE.MeshStandardMaterial;
  darkDetailMat: THREE.MeshStandardMaterial;
  padMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
}

let cachedCamelAssets: CamelSharedAssets | null = null;

function getCamelAssets(): CamelSharedAssets {
  if (cachedCamelAssets) return cachedCamelAssets;
  const tex = getCamelCoatTextures();
  const eyeTex = getCamelEyeTexture();

  // Seamless anatomical dromedary torso + integrated muscular chest, ribcage, organic single hump, & tucked flank
  // Torso group sits at y = 1.18 so legs descend cleanly to y = 0.000
  const torsoGeo = buildLoftedBody(
    [
      { x: -0.92, yc: 0.08, ry: 0.08, rz: 0.09 },
      { x: -0.78, yc: 0.05, ry: 0.25, rz: 0.26, topPow: 0.9, botFlat: 0.95 },
      { x: -0.52, yc: 0.06, ry: 0.36, rz: 0.35, topPow: 0.92, botFlat: 1.0 },
      { x: -0.22, yc: 0.16, ry: 0.56, rz: 0.41, topPow: 1.18, botFlat: 0.9 },
      { x: 0.04, yc: 0.23, ry: 0.67, rz: 0.43, topPow: 1.28, botFlat: 0.88 },
      { x: 0.28, yc: 0.16, ry: 0.58, rz: 0.42, topPow: 1.15, botFlat: 0.92 },
      { x: 0.56, yc: 0.04, ry: 0.44, rz: 0.37, topPow: 0.95, botFlat: 1.05 },
      { x: 0.78, yc: -0.02, ry: 0.32, rz: 0.28, topPow: 0.95, botFlat: 1.1 },
      { x: 0.9, yc: 0.0, ry: 0.14, rz: 0.14 },
    ],
    18,
  );

  // Subtle wool ridge crowning the hump
  const humpCrestGeo = buildLoftedBody(
    [
      { x: -0.24, yc: 0.0, ry: 0.04, rz: 0.08 },
      { x: 0.02, yc: 0.05, ry: 0.11, rz: 0.15, topPow: 1.1 },
      { x: 0.24, yc: 0.0, ry: 0.04, rz: 0.08 },
    ],
    10,
  );

  // Graceful S-curved camel neck starting from chest front (0,0,0) -> dips low -> rises cleanly to head
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.04, 0),
    new THREE.Vector3(0.24, -0.14, 0),
    new THREE.Vector3(0.56, 0.02, 0),
    new THREE.Vector3(0.74, 0.44, 0),
    new THREE.Vector3(0.84, 0.74, 0),
  ]);
  const neckGeo = buildTaperedCurveMesh(
    neckCurve,
    (u) => ({
      ry: THREE.MathUtils.lerp(0.25, 0.135, Math.pow(u, 0.75)),
      rz: THREE.MathUtils.lerp(0.18, 0.105, Math.pow(u, 0.8)),
    }),
    16,
    12,
  );

  // Soft underside throat wool tuft along lower dip of neck
  const maneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, -0.15, 0),
    new THREE.Vector3(0.32, -0.27, 0),
    new THREE.Vector3(0.58, -0.12, 0),
  ]);
  const maneGeo = buildTaperedCurveMesh(
    maneCurve,
    (u) => {
      const s = Math.sin(u * Math.PI);
      return { ry: 0.03 + s * 0.075, rz: 0.025 + s * 0.055 };
    },
    10,
    8,
  );

  // Sculpted elongated camel cranium & facial bridge
  const headGeo = buildLoftedBody(
    [
      { x: -0.12, yc: 0.0, ry: 0.125, rz: 0.115 },
      { x: 0.04, yc: 0.03, ry: 0.145, rz: 0.132, topPow: 0.82 },
      { x: 0.2, yc: 0.005, ry: 0.112, rz: 0.098, topPow: 0.88 },
      { x: 0.36, yc: -0.025, ry: 0.094, rz: 0.088 },
      { x: 0.46, yc: -0.038, ry: 0.062, rz: 0.068 },
    ],
    14,
  );

  // Flared expressive camel muzzle & split upper lip
  const muzzleGeo = markShared(new THREE.SphereGeometry(0.082, 12, 10));
  muzzleGeo.scale(1.25, 0.86, 0.96);

  const lipGeo = markShared(new THREE.SphereGeometry(0.048, 10, 8));
  lipGeo.scale(1.15, 0.52, 0.85);

  const nostrilGeo = markShared(new THREE.SphereGeometry(0.017, 7, 6));
  nostrilGeo.scale(1.8, 0.55, 0.65);

  const eyelidGeo = markShared(new THREE.BoxGeometry(0.072, 0.022, 0.042));
  const eyeGeo = markShared(new THREE.SphereGeometry(0.026, 10, 8));

  const earGeo = markShared(new THREE.SphereGeometry(0.052, 9, 8));
  earGeo.scale(0.65, 1.18, 0.48);

  // Multi-segment camel leg geometries (exact vertical sums to hit y = 0.000!)
  // Upper leg pivot at y = 1.18 -> lower pivot at local y = -0.56 -> ankle at local y = -0.50 -> foot bottom at -0.12 => 1.18 - 0.56 - 0.50 - 0.12 = 0.000!
  const frontUpperGeo = markShared(new THREE.CylinderGeometry(0.115, 0.072, 0.6, 10));
  frontUpperGeo.translate(0, -0.28, 0);

  const hindUpperGeo = markShared(new THREE.CylinderGeometry(0.145, 0.074, 0.62, 10));
  hindUpperGeo.translate(0, -0.28, 0);

  const kneeGeo = markShared(new THREE.SphereGeometry(0.078, 10, 8));
  kneeGeo.scale(1.12, 1.05, 0.92);

  const cannonGeo = markShared(new THREE.CylinderGeometry(0.058, 0.046, 0.52, 9));
  cannonGeo.translate(0, -0.25, 0);

  // Wide padded desert camel foot (splayed cushion pad that rests strictly flush on y = 0)
  const footPadGeo = markShared(new THREE.CylinderGeometry(0.068, 0.115, 0.12, 12));
  footPadGeo.scale(1.18, 1.0, 1.04);
  footPadGeo.translate(0.02, -0.06, 0); // Bottom is at local y = -0.12!

  const toeNailGeo = markShared(new THREE.SphereGeometry(0.026, 7, 6));
  toeNailGeo.scale(1.4, 0.55, 0.72);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.08, -0.22, 0),
    new THREE.Vector3(-0.05, -0.46, 0),
  ]);
  const tailGeo = buildTaperedCurveMesh(
    tailCurve,
    (u) => ({ ry: THREE.MathUtils.lerp(0.036, 0.018, u), rz: THREE.MathUtils.lerp(0.036, 0.018, u) }),
    8,
    7,
  );
  const tailTuftGeo = markShared(new THREE.ConeGeometry(0.048, 0.18, 8));

  const coatMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex?.map ?? null,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.045,
      roughness: 0.91,
      metalness: 0.01,
    }),
  );

  const maneWoolMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x8e673e,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.055,
      roughness: 0.95,
      metalness: 0.01,
    }),
  );

  const muzzleMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xc5a276,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.025,
      roughness: 0.88,
      metalness: 0.01,
    }),
  );

  const darkDetailMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x3b291c,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );

  const padMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x6b533b,
      roughness: 0.92,
      metalness: 0.01,
    }),
  );

  const eyeMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: eyeTex,
      roughness: 0.22,
      metalness: 0.04,
    }),
  );

  cachedCamelAssets = {
    torsoGeo,
    humpCrestGeo,
    neckGeo,
    maneGeo,
    headGeo,
    muzzleGeo,
    lipGeo,
    nostrilGeo,
    eyelidGeo,
    eyeGeo,
    earGeo,
    frontUpperGeo,
    hindUpperGeo,
    kneeGeo,
    cannonGeo,
    footPadGeo,
    toeNailGeo,
    tailGeo,
    tailTuftGeo,
    coatMat,
    maneWoolMat,
    muzzleMat,
    darkDetailMat,
    padMat,
    eyeMat,
  };
  return cachedCamelAssets;
}

export function createCamelModel(group: THREE.Group): CamelRig {
  const assets = getCamelAssets();

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.18, 0);
  group.add(torsoGroup);

  const torso = new THREE.Mesh(assets.torsoGeo, assets.coatMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  torsoGroup.add(torso);

  const humpCrest = new THREE.Mesh(assets.humpCrestGeo, assets.maneWoolMat);
  humpCrest.position.set(0.03, 0.85, 0);
  humpCrest.castShadow = true;
  torsoGroup.add(humpCrest);

  // Curved S-shaped neck
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0.76, 0.02, 0);
  torsoGroup.add(neckPivot);

  const neck = new THREE.Mesh(assets.neckGeo, assets.coatMat);
  neck.castShadow = true;
  neck.receiveShadow = true;
  neckPivot.add(neck);

  const mane = new THREE.Mesh(assets.maneGeo, assets.maneWoolMat);
  mane.castShadow = true;
  neckPivot.add(mane);

  // Sculpted camel head
  const headPivot = new THREE.Group();
  headPivot.position.set(0.84, 0.74, 0);
  neckPivot.add(headPivot);

  const skull = new THREE.Mesh(assets.headGeo, assets.coatMat);
  skull.castShadow = true;
  headPivot.add(skull);

  const muzzle = new THREE.Mesh(assets.muzzleGeo, assets.muzzleMat);
  muzzle.position.set(0.41, -0.04, 0);
  muzzle.castShadow = true;
  headPivot.add(muzzle);

  // Expressive lower jaw & lip seam
  const lowerLip = new THREE.Mesh(assets.lipGeo, assets.muzzleMat);
  lowerLip.position.set(0.39, -0.095, 0);
  headPivot.add(lowerLip);

  for (const s of [-1, 1] as const) {
    // Hooded protective desert brow ridge + calm dark eye
    const lid = new THREE.Mesh(assets.eyelidGeo, assets.coatMat);
    lid.position.set(0.13, 0.092, s * 0.108);
    lid.rotation.x = s * 0.15;
    headPivot.add(lid);

    const eye = new THREE.Mesh(assets.eyeGeo, assets.eyeMat);
    eye.position.set(0.135, 0.062, s * 0.112);
    eye.rotation.y = s * Math.PI * 0.5;
    headPivot.add(eye);

    // Slit desert nostril
    const nostril = new THREE.Mesh(assets.nostrilGeo, assets.darkDetailMat);
    nostril.position.set(0.455, -0.015, s * 0.048);
    nostril.rotation.y = s * 0.35;
    headPivot.add(nostril);
  }

  const earL = new THREE.Mesh(assets.earGeo, assets.coatMat);
  earL.position.set(-0.04, 0.145, -0.105);
  earL.rotation.set(-0.45, -0.25, 0.18);
  headPivot.add(earL);

  const earR = new THREE.Mesh(assets.earGeo, assets.coatMat);
  earR.position.set(-0.04, 0.145, 0.105);
  earR.rotation.set(0.45, 0.25, 0.18);
  headPivot.add(earR);

  // Articulated tufted camel tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.84, 0.06, 0);
  torsoGroup.add(tailPivot);

  const tail = new THREE.Mesh(assets.tailGeo, assets.coatMat);
  tail.castShadow = true;
  tailPivot.add(tail);

  const tuft = new THREE.Mesh(assets.tailTuftGeo, assets.maneWoolMat);
  tuft.position.set(-0.05, -0.53, 0);
  tuft.rotation.x = Math.PI;
  tailPivot.add(tuft);

  // 4 Articulated multi-segment legs anchored strictly to y = 0.000
  const legSpecs: Array<{ x: number; z: number; isFront: boolean; isLeft: boolean }> = [
    { x: 0.56, z: -0.25, isFront: true, isLeft: true },
    { x: 0.56, z: 0.25, isFront: true, isLeft: false },
    { x: -0.58, z: -0.24, isFront: false, isLeft: true },
    { x: -0.58, z: 0.24, isFront: false, isLeft: false },
  ];

  const legs: CamelLegRig[] = [];
  for (const spec of legSpecs) {
    const upper = new THREE.Group();
    upper.position.set(spec.x, 1.18, spec.z);
    group.add(upper);

    const upperMesh = new THREE.Mesh(
      spec.isFront ? assets.frontUpperGeo : assets.hindUpperGeo,
      assets.coatMat,
    );
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.56, 0);
    upper.add(lower);

    const knee = new THREE.Mesh(assets.kneeGeo, spec.isFront ? assets.padMat : assets.coatMat);
    knee.castShadow = true;
    lower.add(knee);

    const cannon = new THREE.Mesh(assets.cannonGeo, assets.coatMat);
    cannon.castShadow = true;
    lower.add(cannon);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.5, 0);
    lower.add(ankle);

    const pad = new THREE.Mesh(assets.footPadGeo, assets.padMat);
    pad.castShadow = true;
    pad.receiveShadow = true;
    ankle.add(pad);

    // Subtle 2-toed front nail caps on padded foot
    for (const ts of [-1, 1] as const) {
      const nail = new THREE.Mesh(assets.toeNailGeo, assets.darkDetailMat);
      nail.position.set(0.11, -0.095, ts * 0.042);
      ankle.add(nail);
    }

    legs.push({ upper, lower, ankle, isFront: spec.isFront, isLeft: spec.isLeft });
  }

  return {
    torsoGroup,
    neckPivot,
    headPivot,
    tailPivot,
    earL,
    earR,
    legs,
  };
}

export function animateCamelRig(rig: CamelRig, t: number, speedMult = 1, moveWeight = 1): void {
  const w = THREE.MathUtils.clamp(moveWeight, 0, 1);
  // Natural unhurried camel pacing cadence (ipsilateral left pair vs right pair!)
  const stridePhase = t * 3.0 * speedMult;

  for (let i = 0; i < rig.legs.length; i++) {
    const leg = rig.legs[i];
    // Camel pacing gait: Left legs move together (with slight hind lead), Right legs opposite (PI)
    const sideOffset = leg.isLeft ? 0 : Math.PI;
    const hindLead = leg.isFront ? 0 : 0.28;
    const phase = stridePhase + sideOffset + hindLead;
    const swing = Math.sin(phase);
    const lift = Math.max(0, Math.cos(phase));

    // Upper leg swing forward/back (+Z rotation swings leg forward along +X)
    const upperAngle = swing * 0.32 * w + (leg.isFront ? 0.02 : -0.05);
    // Knee/hock bends cleanly during swing phase; stays straight during weight-bearing stance
    const kneeFlex = leg.isFront ? -lift * 0.44 * w : lift * 0.36 * w + 0.08;
    // Counter-rotate ankle so padded desert foot stays horizontal near the sand
    const ankleCounter = -(upperAngle + kneeFlex) * 0.72;

    leg.upper.rotation.z = upperAngle;
    leg.lower.rotation.z = kneeFlex;
    leg.ankle.rotation.z = ankleCounter;
  }

  // Authentic camel lateral sway from pacing gait + gentle breathing when idle
  const paceSway = Math.sin(stridePhase) * 0.042 * w;
  const strideBob = Math.abs(Math.cos(stridePhase)) * 0.042 * w;
  const idleBreath = Math.sin(t * 1.45) * 0.012 * (1 - w * 0.6);

  rig.torsoGroup.position.y = 1.18 + strideBob + idleBreath;
  rig.torsoGroup.rotation.x = paceSway;
  rig.torsoGroup.rotation.z = Math.sin(stridePhase * 2) * 0.022 * w;

  // Neck counter-nods gracefully during walk; looks around calmly when paused
  const idleLook = Math.sin(t * 0.55) * 0.34 * (1 - w * 0.72) + Math.sin(t * 1.15) * 0.08;
  rig.neckPivot.rotation.z = -Math.sin(stridePhase * 2 - 0.5) * 0.065 * w + Math.sin(t * 0.6) * 0.04;
  rig.neckPivot.rotation.y = idleLook * 0.52;

  rig.headPivot.rotation.z = Math.sin(stridePhase * 2 - 0.2) * 0.055 * w - 0.04;
  rig.headPivot.rotation.y = idleLook * 0.68;

  // Subtle ear twitch & tail swish
  const earTwitch = Math.pow(Math.max(0, Math.sin(t * 1.7 + 0.4)), 8) * 0.22;
  rig.earL.rotation.x = -0.45 - earTwitch;
  rig.earR.rotation.x = 0.45 + earTwitch * 0.6;

  rig.tailPivot.rotation.x = Math.sin(t * 2.4) * (0.14 + 0.1 * w);
  rig.tailPivot.rotation.z = Math.sin(t * 1.3) * 0.06;
}

// ============================================================================
// 3. DESERT SCORPION (Kalajengking Gurun) — 8 Segmented Legs + Arched Metasoma
// ============================================================================

export interface ScorpionRig {
  bodyGroup: THREE.Group;
  tailSegs: THREE.Group[];
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftPincerJaw: THREE.Group;
  rightPincerJaw: THREE.Group;
  legs: Array<{ root: THREE.Group; isLeft: boolean; pairIdx: number }>;
}

interface ScorpionSharedAssets {
  carapaceGeo: THREE.BufferGeometry;
  tergiteGeo: THREE.BufferGeometry;
  tailSegGeo: THREE.BufferGeometry;
  telsonGeo: THREE.BufferGeometry;
  stingerGeo: THREE.BufferGeometry;
  armFemurGeo: THREE.BufferGeometry;
  armPatellaGeo: THREE.BufferGeometry;
  chelaHandGeo: THREE.BufferGeometry;
  pincerFingerGeo: THREE.BufferGeometry;
  legFemurGeo: THREE.BufferGeometry;
  legTibiaGeo: THREE.BufferGeometry;
  legTarsusGeo: THREE.BufferGeometry;
  eyeDotGeo: THREE.BufferGeometry;
  cheliceraGeo: THREE.BufferGeometry;
  chitinMat: THREE.MeshStandardMaterial;
  chitinDarkMat: THREE.MeshStandardMaterial;
  legChitinMat: THREE.MeshStandardMaterial;
  stingerMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
}

let cachedScorpionAssets: ScorpionSharedAssets | null = null;

function getScorpionAssets(): ScorpionSharedAssets {
  if (cachedScorpionAssets) return cachedScorpionAssets;
  const tex = getScorpionChitinTextures();

  // Flattened shield-like prosoma (cephalothorax) carapace
  const carapaceGeo = buildLoftedBody(
    [
      { x: -0.14, yc: 0.0, ry: 0.075, rz: 0.21, topPow: 0.72, botFlat: 0.55 },
      { x: 0.04, yc: 0.008, ry: 0.082, rz: 0.2, topPow: 0.7, botFlat: 0.55 },
      { x: 0.2, yc: 0.0, ry: 0.062, rz: 0.145, topPow: 0.75, botFlat: 0.55 },
      { x: 0.26, yc: -0.01, ry: 0.03, rz: 0.085 },
    ],
    14,
  );

  // Overlapping abdominal tergite plate (scaled per segment 1..7)
  const tergiteGeo = buildLoftedBody(
    [
      { x: -0.065, yc: 0.0, ry: 0.068, rz: 0.195, topPow: 0.72, botFlat: 0.55 },
      { x: 0.0, yc: 0.012, ry: 0.085, rz: 0.225, topPow: 0.68, botFlat: 0.55 },
      { x: 0.065, yc: 0.0, ry: 0.068, rz: 0.195, topPow: 0.72, botFlat: 0.55 },
    ],
    12,
  );

  // Ridged metasoma tail segment extending along +Y (chained in local pivot frames)
  const tailSegGeo = markShared(new THREE.CylinderGeometry(0.052, 0.064, 0.175, 8));
  tailSegGeo.scale(1.05, 1.0, 0.88);
  tailSegGeo.translate(0, 0.082, 0);

  // Bulbous venom vesicle (telson)
  const telsonGeo = markShared(new THREE.SphereGeometry(0.068, 12, 10));
  telsonGeo.scale(1.32, 0.92, 0.88);

  // Curved sharp aculeus stinger
  const stingerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.0, 0),
    new THREE.Vector3(0.14, 0.025, 0),
    new THREE.Vector3(0.21, -0.035, 0),
    new THREE.Vector3(0.23, -0.105, 0),
  ]);
  const stingerGeo = buildTaperedCurveMesh(
    stingerCurve,
    (u) => ({
      ry: THREE.MathUtils.lerp(0.026, 0.004, Math.pow(u, 0.9)),
      rz: THREE.MathUtils.lerp(0.024, 0.004, Math.pow(u, 0.9)),
    }),
    10,
    7,
  );

  // Pedipalp arm segments (femur, patella, swollen chela hand, curved pincer finger)
  const armFemurGeo = markShared(new THREE.CylinderGeometry(0.038, 0.044, 0.24, 8));
  armFemurGeo.rotateZ(-Math.PI / 2);
  armFemurGeo.translate(0.12, 0, 0);

  const armPatellaGeo = markShared(new THREE.CylinderGeometry(0.042, 0.04, 0.2, 8));
  armPatellaGeo.rotateZ(-Math.PI / 2);
  armPatellaGeo.translate(0.1, 0, 0);

  const chelaHandGeo = markShared(new THREE.SphereGeometry(0.082, 12, 9));
  chelaHandGeo.scale(1.42, 0.72, 0.94);

  const fingerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.11, 0.0, 0.025),
    new THREE.Vector3(0.22, -0.01, -0.015),
    new THREE.Vector3(0.27, -0.02, -0.065),
  ]);
  const pincerFingerGeo = buildTaperedCurveMesh(
    fingerCurve,
    (u) => ({
      ry: THREE.MathUtils.lerp(0.026, 0.006, Math.pow(u, 0.85)),
      rz: THREE.MathUtils.lerp(0.026, 0.006, Math.pow(u, 0.85)),
    }),
    9,
    7,
  );

  // Segmented arthropod leg (extends outward along +Z in local frame; mirrored for -Z side)
  // Body sits at y = 0.16; femur rises slightly outward, tibia angles down, tarsus touches y = 0.000!
  const legFemurGeo = markShared(new THREE.CylinderGeometry(0.018, 0.024, 0.19, 6));
  legFemurGeo.rotateX(Math.PI / 2);
  legFemurGeo.translate(0, 0, 0.095);

  const legTibiaGeo = markShared(new THREE.CylinderGeometry(0.014, 0.018, 0.2, 6));
  legTibiaGeo.rotateX(Math.PI / 2);
  legTibiaGeo.translate(0, 0, 0.1);

  const legTarsusGeo = markShared(new THREE.CylinderGeometry(0.007, 0.013, 0.14, 6));
  legTarsusGeo.rotateX(Math.PI / 2);
  legTarsusGeo.translate(0, 0, 0.07);

  const eyeDotGeo = markShared(new THREE.SphereGeometry(0.015, 7, 6));
  const cheliceraGeo = markShared(new THREE.SphereGeometry(0.032, 7, 6));
  cheliceraGeo.scale(1.3, 0.8, 0.85);

  const chitinMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex?.map ?? null,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.04,
      roughness: 0.56,
      metalness: 0.06,
    }),
  );

  const chitinDarkMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x5c391a,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.035,
      roughness: 0.52,
      metalness: 0.08,
    }),
  );

  const legChitinMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xb6864c,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: 0.025,
      roughness: 0.62,
      metalness: 0.05,
    }),
  );

  const stingerMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x26160c,
      roughness: 0.36,
      metalness: 0.12,
    }),
  );

  const eyeMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x110c09,
      roughness: 0.18,
      metalness: 0.15,
    }),
  );

  cachedScorpionAssets = {
    carapaceGeo,
    tergiteGeo,
    tailSegGeo,
    telsonGeo,
    stingerGeo,
    armFemurGeo,
    armPatellaGeo,
    chelaHandGeo,
    pincerFingerGeo,
    legFemurGeo,
    legTibiaGeo,
    legTarsusGeo,
    eyeDotGeo,
    cheliceraGeo,
    chitinMat,
    chitinDarkMat,
    legChitinMat,
    stingerMat,
    eyeMat,
  };
  return cachedScorpionAssets;
}

export function createScorpionModel(group: THREE.Group): ScorpionRig {
  const assets = getScorpionAssets();

  // Body sits at y = 0.228 so all 8 segmented tarsus tips rest strictly flush at y = 0.000
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.228, 0);
  group.add(bodyGroup);

  // Prosoma carapace (+X front)
  const carapace = new THREE.Mesh(assets.carapaceGeo, assets.chitinDarkMat);
  carapace.position.set(0.24, 0.008, 0);
  carapace.castShadow = true;
  carapace.receiveShadow = true;
  bodyGroup.add(carapace);

  // Median ocular tubercle (2 dark median eyes) + paired front chelicerae
  for (const s of [-1, 1] as const) {
    const medEye = new THREE.Mesh(assets.eyeDotGeo, assets.eyeMat);
    medEye.position.set(0.3, 0.088, s * 0.032);
    bodyGroup.add(medEye);

    const latEye = new THREE.Mesh(assets.eyeDotGeo, assets.eyeMat);
    latEye.scale.setScalar(0.65);
    latEye.position.set(0.43, 0.052, s * 0.105);
    bodyGroup.add(latEye);

    const chel = new THREE.Mesh(assets.cheliceraGeo, assets.chitinDarkMat);
    chel.position.set(0.49, -0.01, s * 0.042);
    bodyGroup.add(chel);
  }

  // 7 overlapping mesosoma abdominal tergite plates tapering smoothly toward metasoma
  const tergiteSpecs = [
    { x: 0.07, sz: 0.96, sy: 0.95 },
    { x: -0.02, sz: 1.04, sy: 1.02 },
    { x: -0.11, sz: 1.06, sy: 1.04 },
    { x: -0.2, sz: 1.0, sy: 1.0 },
    { x: -0.29, sz: 0.88, sy: 0.92 },
    { x: -0.37, sz: 0.72, sy: 0.82 },
    { x: -0.44, sz: 0.54, sy: 0.72 },
  ];
  for (let i = 0; i < tergiteSpecs.length; i++) {
    const sp = tergiteSpecs[i];
    const plate = new THREE.Mesh(assets.tergiteGeo, i % 2 === 0 ? assets.chitinMat : assets.chitinDarkMat);
    plate.position.set(sp.x, 0.005, 0);
    plate.scale.set(1.0, sp.sy, sp.sz);
    plate.castShadow = true;
    plate.receiveShadow = true;
    bodyGroup.add(plate);
  }

  // 5-segment gracefully arched metasoma tail curving forward over back + bulbous telson + curved stinger
  const tailSegs: THREE.Group[] = [];
  let parentTail: THREE.Object3D = bodyGroup;
  const segBends = [0.46, 0.56, 0.58, 0.54, 0.48];
  const segScales = [1.0, 0.92, 0.84, 0.78, 0.72];

  for (let s = 0; s < 5; s++) {
    const segPivot = new THREE.Group();
    if (s === 0) {
      segPivot.position.set(-0.48, 0.02, 0);
      // Point rear-upward first, then curl progressively forward (+X) via negative Z rotations
      segPivot.rotation.z = 0.65;
    } else {
      segPivot.position.set(0, 0.155 * segScales[s - 1], 0);
      segPivot.rotation.z = -segBends[s];
    }
    const segMesh = new THREE.Mesh(assets.tailSegGeo, s % 2 === 0 ? assets.chitinMat : assets.chitinDarkMat);
    segMesh.scale.setScalar(segScales[s]);
    segMesh.castShadow = true;
    segPivot.add(segMesh);

    parentTail.add(segPivot);
    tailSegs.push(segPivot);
    parentTail = segPivot;
  }

  // Telson venom bulb + dark curved aculeus stinger at tip of segment 5
  const telsonPivot = new THREE.Group();
  telsonPivot.position.set(0, 0.145 * segScales[4], 0);
  telsonPivot.rotation.z = -0.78;
  parentTail.add(telsonPivot);

  const telsonBulb = new THREE.Mesh(assets.telsonGeo, assets.chitinMat);
  telsonBulb.castShadow = true;
  telsonPivot.add(telsonBulb);

  const stinger = new THREE.Mesh(assets.stingerGeo, assets.stingerMat);
  stinger.position.set(0.03, 0.005, 0);
  stinger.castShadow = true;
  telsonPivot.add(stinger);

  // 2 Articulated multi-segment pedipalps (arms + swollen chelae + movable pincer jaws)
  const buildPedipalp = (sideSign: 1 | -1) => {
    const armRoot = new THREE.Group();
    armRoot.position.set(0.36, 0.0, sideSign * 0.14);
    armRoot.rotation.y = -sideSign * 0.72;
    bodyGroup.add(armRoot);

    const femur = new THREE.Mesh(assets.armFemurGeo, assets.chitinMat);
    femur.castShadow = true;
    armRoot.add(femur);

    const elbow = new THREE.Group();
    elbow.position.set(0.23, 0, 0);
    elbow.rotation.y = sideSign * 0.85;
    armRoot.add(elbow);

    const patella = new THREE.Mesh(assets.armPatellaGeo, assets.chitinDarkMat);
    patella.castShadow = true;
    elbow.add(patella);

    const handPivot = new THREE.Group();
    handPivot.position.set(0.24, 0.01, 0);
    handPivot.rotation.y = sideSign * 0.25;
    elbow.add(handPivot);

    const hand = new THREE.Mesh(assets.chelaHandGeo, assets.chitinMat);
    hand.castShadow = true;
    handPivot.add(hand);

    // Outer fixed pincer finger
    const fixedFinger = new THREE.Mesh(assets.pincerFingerGeo, assets.chitinDarkMat);
    fixedFinger.position.set(0.08, 0.0, sideSign * 0.032);
    fixedFinger.scale.z = sideSign;
    fixedFinger.castShadow = true;
    handPivot.add(fixedFinger);

    // Inner movable pincer jaw
    const movableJaw = new THREE.Group();
    movableJaw.position.set(0.08, -0.005, -sideSign * 0.025);
    handPivot.add(movableJaw);

    const movableFinger = new THREE.Mesh(assets.pincerFingerGeo, assets.chitinDarkMat);
    movableFinger.scale.set(0.92, 0.92, -sideSign);
    movableFinger.castShadow = true;
    movableJaw.add(movableFinger);

    return { armRoot, movableJaw };
  };

  const rightPalp = buildPedipalp(1);
  const leftPalp = buildPedipalp(-1);

  // 8 Segmented arthropod legs (4 pairs on left & right) cleanly angled onto y = 0.000
  const legs: Array<{ root: THREE.Group; isLeft: boolean; pairIdx: number }> = [];
  const pairSpecs = [
    { x: 0.22, yaw: 0.42, scale: 0.92 },
    { x: 0.08, yaw: 0.14, scale: 1.0 },
    { x: -0.07, yaw: -0.16, scale: 1.06 },
    { x: -0.22, yaw: -0.45, scale: 1.12 },
  ];

  for (let p = 0; p < pairSpecs.length; p++) {
    const ps = pairSpecs[p];
    for (const sideSign of [-1, 1] as const) {
      const root = new THREE.Group();
      root.position.set(ps.x, -0.01, sideSign * 0.17);
      root.rotation.y = sideSign * ps.yaw;
      bodyGroup.add(root);

      // Femur rises slightly up & outward
      const femurPivot = new THREE.Group();
      femurPivot.rotation.x = -sideSign * 0.28; // tilts +Z upward when sideSign=1
      root.add(femurPivot);

      const femur = new THREE.Mesh(assets.legFemurGeo, assets.legChitinMat);
      femur.scale.set(1, 1, sideSign * ps.scale);
      femur.castShadow = true;
      femurPivot.add(femur);

      // Knee -> Tibia angles sharply downward toward sand
      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, 0, sideSign * 0.185 * ps.scale);
      kneePivot.rotation.x = sideSign * 1.18;
      femurPivot.add(kneePivot);

      const tibia = new THREE.Mesh(assets.legTibiaGeo, assets.legChitinMat);
      tibia.scale.set(1, 1, sideSign * ps.scale);
      tibia.castShadow = true;
      kneePivot.add(tibia);

      // Tarsus foot segment touches y = 0.000 cleanly
      const tarsusPivot = new THREE.Group();
      tarsusPivot.position.set(0, 0, sideSign * 0.19 * ps.scale);
      tarsusPivot.rotation.x = -sideSign * 0.22;
      kneePivot.add(tarsusPivot);

      const tarsus = new THREE.Mesh(assets.legTarsusGeo, assets.chitinDarkMat);
      tarsus.scale.set(1, 1, sideSign * ps.scale);
      tarsusPivot.add(tarsus);

      legs.push({ root, isLeft: sideSign < 0, pairIdx: p });
    }
  }

  return {
    bodyGroup,
    tailSegs,
    leftArm: leftPalp.armRoot,
    rightArm: rightPalp.armRoot,
    leftPincerJaw: leftPalp.movableJaw,
    rightPincerJaw: rightPalp.movableJaw,
    legs,
  };
}

export function animateScorpionRig(rig: ScorpionRig, t: number, speedMult = 1, moveWeight = 1): void {
  const w = THREE.MathUtils.clamp(moveWeight, 0, 1);
  const scuttlePhase = t * 9.2 * speedMult;

  // Authentic alternating arthropod wave gait across 8 legs (4 pairs)
  for (let i = 0; i < rig.legs.length; i++) {
    const leg = rig.legs[i];
    const sideShift = leg.isLeft ? 0 : Math.PI;
    const phase = scuttlePhase + leg.pairIdx * 1.45 + sideShift;
    const baseYaw = (leg.isLeft ? -1 : 1) * (0.42 - leg.pairIdx * 0.29);
    leg.root.rotation.y = baseYaw + Math.sin(phase) * 0.24 * w;
    // Slight leg lift during recovery stroke
    leg.root.rotation.x = (leg.isLeft ? 1 : -1) * Math.max(0, Math.cos(phase)) * 0.18 * w;
  }

  // Low predatory body hover & micro-sway
  rig.bodyGroup.position.y = 0.228 + Math.sin(scuttlePhase * 2) * 0.008 * w;
  rig.bodyGroup.rotation.x = Math.sin(scuttlePhase) * 0.03 * w;

  // Alert overhead metasoma tail balance sway
  const tailSway = Math.sin(t * 2.1) * 0.055;
  const tailFlex = Math.sin(t * 1.45) * 0.045;
  if (rig.tailSegs.length >= 5) {
    rig.tailSegs[0].rotation.z = 0.65 + tailFlex;
    rig.tailSegs[0].rotation.y = tailSway;
    rig.tailSegs[2].rotation.z = -0.58 - tailFlex * 0.65;
    rig.tailSegs[4].rotation.z = -0.48 - tailFlex * 0.8;
  }

  // Subtle pedipalp readiness & pincer pinch micro-motion
  const armBob = Math.sin(t * 2.6) * 0.06;
  rig.rightArm.rotation.y = -0.72 + armBob;
  rig.leftArm.rotation.y = 0.72 - armBob;

  const pinch = (Math.sin(t * 3.1) * 0.5 + 0.5) * 0.16;
  rig.rightPincerJaw.rotation.y = -pinch;
  rig.leftPincerJaw.rotation.y = pinch;
}
