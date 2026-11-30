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
 * Multi-station lofted anatomical mesh along +X (length), Y (vertical), Z (width).
 * Cross-section angle theta:
 *   v = 0.00 -> +Z side, v = 0.25 -> +Y dorsal top, v = 0.50 -> -Z side, v = 0.75 -> -Y ventral belly.
 */
function buildLoftedAnatomicalBody(
  stations: Array<{
    x: number;
    yc: number;
    ryTop: number;
    ryBot: number;
    rz: number;
    topPow?: number;
    botPow?: number;
    shoulderPinch?: number;
  }>,
  radialSegs = 24,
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
    const botPow = st.botPow ?? 1.0;
    const pinch = st.shoulderPinch ?? 0;

    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let yOff: number;
      if (sinT >= 0) {
        yOff = Math.pow(sinT, topPow) * st.ryTop;
      } else {
        yOff = -Math.pow(-sinT, botPow) * st.ryBot;
      }

      // Subtle anatomical narrowing toward spine / slight widening on lower ribs
      const zScale = 1 - pinch * Math.max(0, sinT);
      const zOff = cosT * st.rz * zScale;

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
 * Variable-radius organic curved mesh along a CatmullRomCurve3 (neck, beard locks, upturned tail, limbs).
 */
function buildOrganicCurveTube(
  curve: THREE.CatmullRomCurve3,
  radiusFn: (u: number, theta: number) => { ry: number; rz: number },
  tubularSegs = 20,
  radialSegs = 16,
  capEnds = true,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);
  const side = new THREE.Vector3();
  const upOrtho = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    curve.getPointAt(u, pt);
    const tangent = frames.tangents[i];
    const ref = Math.abs(tangent.dot(upRef)) > 0.94 ? altRef : upRef;
    side.crossVectors(tangent, ref).normalize();
    upOrtho.crossVectors(side, tangent).normalize();

    const endShrink =
      capEnds && (i === 0 || i === tubularSegs) ? 0.04 : 1.0;

    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const { ry, rz } = radiusFn(u, theta);
      const px = pt.x + side.x * cosT * rz * endShrink + upOrtho.x * sinT * ry * endShrink;
      const py = pt.y + side.y * cosT * rz * endShrink + upOrtho.y * sinT * ry * endShrink;
      const pz = pt.z + side.z * cosT * rz * endShrink + upOrtho.z * sinT * ry * endShrink;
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
 * Builds a vertical tapered limb segment from y = 0 down to y = -length with gentle anatomical contour.
 */
function buildSculptedLimbSeg(
  stations: Array<{ y: number; xc: number; zc: number; rx: number; rz: number }>,
  radialSegs = 14,
): THREE.BufferGeometry {
  const rings = stations.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const yTop = stations[0].y;
  const yBot = stations[rings - 1].y;
  const spanY = Math.max(0.0001, Math.abs(yTop - yBot));

  for (let i = 0; i < rings; i++) {
    const st = stations[i];
    const v = Math.abs(st.y - yTop) / spanY;
    for (let j = 0; j < cols; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const px = st.xc + Math.cos(theta) * st.rx;
      const pz = st.zc + Math.sin(theta) * st.rz;
      positions.push(px, st.y, pz);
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
 * Builds a sculpted concave lanceolate goat ear (outer white furry shell + inner pinkish auricle dish).
 */
function buildGoatEarGeo(side: -1 | 1, isInner: boolean): THREE.BufferGeometry {
  // Extends outward along side * Z, gently arched upward (+Y) and slightly forward (+X)
  const lenSegs = 10;
  const widthSegs = 6;
  const length = isInner ? 0.165 : 0.195;
  const maxWidth = isInner ? 0.044 : 0.056;
  const depthOffset = isInner ? 0.007 : 0;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lenSegs; i++) {
    const u = i / lenSegs;
    // Leaf profile: narrow base -> widest at 0.36 -> gently pointed rounded tip
    const widthFactor = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const halfW = Math.max(0.004, widthFactor * maxWidth);
    const zPos = side * (u * length + (isInner ? 0.012 : 0));
    const yArch = Math.sin(u * Math.PI * 0.78) * 0.022 + u * 0.022;
    const xSweep = Math.sin(u * Math.PI * 0.65) * 0.016;

    for (let j = 0; j <= widthSegs; j++) {
      const wNorm = (j / widthSegs) * 2 - 1; // -1 (bottom/back edge) .. +1 (top/front edge)
      // Cup concavity facing forward (+X)
      const cup = (1 - wNorm * wNorm) * (isInner ? -0.012 : -0.019) * widthFactor;
      const thickness = isInner ? 0 : Math.abs(wNorm) < 0.85 ? -0.004 : 0;

      const px = xSweep + cup + depthOffset + thickness;
      const py = yArch + wNorm * halfW * 0.82;
      const pz = zPos;

      positions.push(px, py, pz);
      uvs.push(u, j / widthSegs);
    }
  }

  const cols = widthSegs + 1;
  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < widthSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      if (side > 0) {
        indices.push(a, b, d, b, c, d);
      } else {
        indices.push(a, d, b, b, d, c);
      }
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
 * Builds an authentic swept-back, gently diverging, annular-ridged scimitar mountain goat horn.
 */
function buildRidgedGoatHornGeo(side: -1 | 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.012, 0.098, side * 0.034),
    new THREE.Vector3(-0.068, 0.225, side * 0.054),
    new THREE.Vector3(-0.188, 0.305, side * 0.090),
    new THREE.Vector3(-0.328, 0.295, side * 0.122),
    new THREE.Vector3(-0.445, 0.222, side * 0.138),
  ]);

  return buildOrganicCurveTube(
    curve,
    (u, theta) => {
      // Thick oval base tapering gracefully to a sharp keratin tip
      const baseR = 0.044 * Math.pow(1 - u, 0.82) + 0.005 * (1 - u);
      // Real 3D transverse growth ridges (strongest on basal & middle 75%, smoother tip)
      const ridgeAmp = (1 - u * 0.65) * 0.095;
      const ridgeWave = Math.sin(u * Math.PI * 26);
      const ridge = 1 + ridgeAmp * ridgeWave;
      // Subtle frontal keel ridge (characteristic of alpine & domestic goat horns)
      const keel = 1 + Math.max(0, Math.sin(theta)) * 0.12 * (1 - u * 0.5);
      return {
        ry: baseR * 1.18 * ridge * keel,
        rz: baseR * 0.82 * ridge,
      };
    },
    44,
    14,
    true,
  );
}

/**
 * Builds one beveled half of a split cloven hoof toe (two placed side-by-side form a real cloven hoof).
 */
function buildClovenToeGeo(side: -1 | 1): THREE.BufferGeometry {
  const stations = [
    { y: 0.058, xc: -0.004, zc: side * 0.016, rx: 0.029, rz: 0.015 },
    { y: 0.036, xc: 0.006, zc: side * 0.018, rx: 0.034, rz: 0.017 },
    { y: 0.014, xc: 0.016, zc: side * 0.019, rx: 0.038, rz: 0.018 },
    { y: 0.001, xc: 0.020, zc: side * 0.019, rx: 0.040, rz: 0.017 },
    { y: 0.000, xc: 0.016, zc: side * 0.018, rx: 0.012, rz: 0.006 }, // closed flat sole
  ];
  return buildSculptedLimbSeg(stations, 10);
}

// ============================================================================
// CACHED PROCEDURAL PBR TEXTURES & MATERIALS FOR MOUNTAIN GOAT
// ============================================================================

interface GoatMaterials {
  coatMat: THREE.MeshPhysicalMaterial;
  lowerLegMat: THREE.MeshPhysicalMaterial;
  hornMat: THREE.MeshStandardMaterial;
  hoofMat: THREE.MeshStandardMaterial;
  muzzleMat: THREE.MeshStandardMaterial;
  nostrilMat: THREE.MeshStandardMaterial;
  innerEarMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshPhysicalMaterial;
  eyelidMat: THREE.MeshStandardMaterial;
}

let cachedGoatMats: GoatMaterials | null = null;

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

function getGoatMaterials(): GoatMaterials {
  if (cachedGoatMats) return cachedGoatMats;

  // 1. White-ivory / warm-cream coat with soft taupe underbelly shading + fine wool fur strokes
  let coatMap: THREE.CanvasTexture | null = null;
  let coatBump: THREE.CanvasTexture | null = null;
  const coatPair = createCanvasPair(512, 256);
  if (coatPair) {
    const { cCanvas, cCtx, bCanvas, bCtx } = coatPair;
    const rand = makeSeededRand(9421);

    // Vertical UV v maps cross-section angle:
    // v = 0.0 (+Z side), v = 0.25 (+Y dorsal top), v = 0.50 (-Z side), v = 0.75 (-Y ventral belly)
    const vGrad = cCtx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, '#eae6dd'); // right flank
    vGrad.addColorStop(0.24, '#f6f4ef'); // bright ivory dorsal spine
    vGrad.addColorStop(0.50, '#eae6dd'); // left flank
    vGrad.addColorStop(0.75, '#c5bbb0'); // soft warm taupe-greige underbelly shading
    vGrad.addColorStop(1.0, '#eae6dd');
    cCtx.fillStyle = vGrad;
    cCtx.fillRect(0, 0, 512, 256);

    // Subtle longitudinal body AO / shoulder & flank variation
    const hGrad = cCtx.createLinearGradient(0, 0, 512, 0);
    hGrad.addColorStop(0.0, 'rgba(182, 170, 155, 0.16)');
    hGrad.addColorStop(0.22, 'rgba(255, 253, 248, 0.08)');
    hGrad.addColorStop(0.52, 'rgba(210, 200, 188, 0.08)');
    hGrad.addColorStop(0.84, 'rgba(255, 253, 248, 0.12)');
    hGrad.addColorStop(1.0, 'rgba(185, 173, 160, 0.14)');
    cCtx.fillStyle = hGrad;
    cCtx.fillRect(0, 0, 512, 256);

    bCtx.fillStyle = '#7e7e7e';
    bCtx.fillRect(0, 0, 512, 256);

    // Layered soft directional fur tufts & wool locks
    for (let i = 0; i < 3600; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const len = 7 + rand() * 14;
      const tilt = (rand() - 0.5) * 3.5;
      const bright = rand();

      cCtx.strokeStyle =
        bright > 0.58
          ? 'rgba(255, 254, 250, 0.28)'
          : bright > 0.25
            ? 'rgba(218, 210, 198, 0.22)'
            : 'rgba(176, 166, 152, 0.18)';
      cCtx.lineWidth = 0.8 + rand() * 1.1;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x - len, y + tilt);
      cCtx.stroke();

      const bVal = bright > 0.5 ? 168 : 96;
      bCtx.strokeStyle = `rgba(${bVal},${bVal},${bVal},0.34)`;
      bCtx.lineWidth = 0.9 + rand() * 0.9;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x - len, y + tilt);
      bCtx.stroke();
    }

    coatMap = markShared(new THREE.CanvasTexture(cCanvas));
    coatMap.colorSpace = THREE.SRGBColorSpace;
    coatMap.wrapS = THREE.RepeatWrapping;
    coatMap.wrapT = THREE.RepeatWrapping;
    coatMap.anisotropy = 4;

    coatBump = markShared(new THREE.CanvasTexture(bCanvas));
    coatBump.wrapS = THREE.RepeatWrapping;
    coatBump.wrapT = THREE.RepeatWrapping;
    coatBump.anisotropy = 4;
  }

  // 2. Lower leg ivory -> warm taupe-tan gradient near pastern/fetlock
  let legMap: THREE.CanvasTexture | null = null;
  let legBump: THREE.CanvasTexture | null = null;
  const legPair = createCanvasPair(256, 256);
  if (legPair) {
    const { cCanvas, cCtx, bCanvas, bCtx } = legPair;
    const rand = makeSeededRand(9437);

    const grad = cCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#ede9e0');
    grad.addColorStop(0.42, '#e2dacd');
    grad.addColorStop(0.76, '#cbbca8');
    grad.addColorStop(1.0, '#ae9b85');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, 256, 256);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1200; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const len = 6 + rand() * 10;
      cCtx.strokeStyle = rand() > 0.5 ? 'rgba(255,252,245,0.22)' : 'rgba(148,132,114,0.20)';
      cCtx.lineWidth = 0.8 + rand() * 0.7;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + (rand() - 0.5) * 2, y + len);
      cCtx.stroke();

      const bv = rand() > 0.5 ? 160 : 100;
      bCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.32)`;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x, y + len);
      bCtx.stroke();
    }

    legMap = markShared(new THREE.CanvasTexture(cCanvas));
    legMap.colorSpace = THREE.SRGBColorSpace;
    legMap.wrapS = THREE.RepeatWrapping;
    legMap.wrapT = THREE.ClampToEdgeWrapping;
    legMap.anisotropy = 4;

    legBump = markShared(new THREE.CanvasTexture(bCanvas));
    legBump.wrapS = THREE.RepeatWrapping;
    legBump.wrapT = THREE.ClampToEdgeWrapping;
    legBump.anisotropy = 4;
  }

  // 3. Keratin ridged brown horn texture (u = 0 base -> u = 1 dark tip)
  let hornMap: THREE.CanvasTexture | null = null;
  let hornBump: THREE.CanvasTexture | null = null;
  const hornPair = createCanvasPair(512, 128);
  if (hornPair) {
    const { cCanvas, cCtx, bCanvas, bCtx } = hornPair;
    const rand = makeSeededRand(9463);

    const grad = cCtx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0.0, '#6a4f36');
    grad.addColorStop(0.18, '#8a6946');
    grad.addColorStop(0.58, '#775637');
    grad.addColorStop(0.84, '#4c3420');
    grad.addColorStop(1.0, '#2a1c12');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, 512, 128);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 128);

    // Transverse annular growth rings
    for (let r = 0; r < 28; r++) {
      const rx = (r / 28) * 440 + 8;
      const strength = 1 - r / 34;
      cCtx.fillStyle = `rgba(38, 24, 14, ${(0.34 * strength).toFixed(2)})`;
      cCtx.fillRect(rx, 0, 4.5, 128);
      cCtx.fillStyle = `rgba(196, 166, 126, ${(0.22 * strength).toFixed(2)})`;
      cCtx.fillRect(rx + 4.5, 0, 5, 128);

      bCtx.fillStyle = `rgba(42, 42, 42, ${(0.65 * strength).toFixed(2)})`;
      bCtx.fillRect(rx, 0, 4.5, 128);
      bCtx.fillStyle = `rgba(218, 218, 218, ${(0.6 * strength).toFixed(2)})`;
      bCtx.fillRect(rx + 4.5, 0, 5.5, 128);
    }

    // Fine longitudinal keratin grain
    for (let i = 0; i < 240; i++) {
      const y = rand() * 128;
      cCtx.strokeStyle = rand() > 0.5 ? 'rgba(220,192,154,0.12)' : 'rgba(30,18,10,0.14)';
      cCtx.lineWidth = 0.8 + rand() * 0.8;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(512, y + (rand() - 0.5) * 4);
      cCtx.stroke();
    }

    hornMap = markShared(new THREE.CanvasTexture(cCanvas));
    hornMap.colorSpace = THREE.SRGBColorSpace;
    hornMap.wrapS = THREE.ClampToEdgeWrapping;
    hornMap.wrapT = THREE.RepeatWrapping;
    hornMap.anisotropy = 4;

    hornBump = markShared(new THREE.CanvasTexture(bCanvas));
    hornBump.wrapS = THREE.ClampToEdgeWrapping;
    hornBump.wrapT = THREE.RepeatWrapping;
    hornBump.anisotropy = 4;
  }

  // 4. Authentic golden-amber goat eye with horizontal rectangular pupil
  let eyeMap: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const ec = document.createElement('canvas');
    ec.width = 128;
    ec.height = 128;
    const ctx = ec.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#2d2219';
      ctx.fillRect(0, 0, 128, 128);

      const iris = ctx.createRadialGradient(64, 64, 14, 64, 64, 54);
      iris.addColorStop(0, '#d6a452');
      iris.addColorStop(0.55, '#b68336');
      iris.addColorStop(0.86, '#6e491c');
      iris.addColorStop(1, '#26190f');
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();

      // Horizontal rectangular rounded goat pupil
      ctx.fillStyle = '#0c0907';
      ctx.beginPath();
      ctx.roundRect(30, 52, 68, 24, 10);
      ctx.fill();

      // Subtle glossy highlight
      ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
      ctx.beginPath();
      ctx.arc(48, 48, 6, 0, Math.PI * 2);
      ctx.fill();

      eyeMap = markShared(new THREE.CanvasTexture(ec));
      eyeMap.colorSpace = THREE.SRGBColorSpace;
    }
  }

  cachedGoatMats = {
    coatMat: markShared(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        ...(coatMap ? { map: coatMap } : {}),
        ...(coatBump ? { bumpMap: coatBump } : {}),
        bumpScale: 0.015,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.32,
        sheenRoughness: 0.82,
        sheenColor: new THREE.Color(0xfffaf0),
      }),
    ),
    lowerLegMat: markShared(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        ...(legMap ? { map: legMap } : {}),
        ...(legBump ? { bumpMap: legBump } : {}),
        bumpScale: 0.012,
        roughness: 0.86,
        metalness: 0.0,
        sheen: 0.24,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color(0xf7efe4),
      }),
    ),
    hornMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(hornMap ? { map: hornMap } : {}),
        ...(hornBump ? { bumpMap: hornBump } : {}),
        bumpScale: 0.026,
        roughness: 0.48,
        metalness: 0.04,
      }),
    ),
    hoofMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0x35281f,
        roughness: 0.36,
        metalness: 0.06,
      }),
    ),
    muzzleMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0x9b8e84,
        roughness: 0.72,
        metalness: 0.02,
      }),
    ),
    nostrilMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0x261d18,
        roughness: 0.62,
        metalness: 0.02,
      }),
    ),
    innerEarMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xd4b7aa,
        roughness: 0.82,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    ),
    eyeMat: markShared(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        ...(eyeMap ? { map: eyeMap } : {}),
        roughness: 0.06,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      }),
    ),
    eyelidMat: markShared(
      new THREE.MeshStandardMaterial({
        color: 0x5c4e46,
        roughness: 0.78,
        metalness: 0.0,
      }),
    ),
  };

  return cachedGoatMats;
}

// ============================================================================
// CACHED SCULPTED GEOMETRIES
// ============================================================================

interface GoatGeometries {
  torso: THREE.BufferGeometry;
  shoulderPad: THREE.BufferGeometry;
  haunchPad: THREE.BufferGeometry;
  chestRuff: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  jaw: THREE.BufferGeometry;
  muzzleTip: THREE.BufferGeometry;
  nostril: THREE.BufferGeometry;
  beardMain: THREE.BufferGeometry;
  beardSide: THREE.BufferGeometry;
  hornL: THREE.BufferGeometry;
  hornR: THREE.BufferGeometry;
  earOuterL: THREE.BufferGeometry;
  earOuterR: THREE.BufferGeometry;
  earInnerL: THREE.BufferGeometry;
  earInnerR: THREE.BufferGeometry;
  eye: THREE.BufferGeometry;
  eyelidRing: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  frontUpper: THREE.BufferGeometry;
  frontLower: THREE.BufferGeometry;
  hindUpper: THREE.BufferGeometry;
  hindLower: THREE.BufferGeometry;
  jointSphere: THREE.BufferGeometry;
  toeL: THREE.BufferGeometry;
  toeR: THREE.BufferGeometry;
  dewclaw: THREE.BufferGeometry;
}

let cachedGoatGeos: GoatGeometries | null = null;

function getGoatGeometries(): GoatGeometries {
  if (cachedGoatGeos) return cachedGoatGeos;

  // 1. Seamless sculpted torso: rump (-0.59) -> loin/flank -> barrel ribcage -> withers -> deep brisket (+0.57)
  const torso = buildLoftedAnatomicalBody(
    [
      { x: -0.59, yc: 0.80, ryTop: 0.045, ryBot: 0.050, rz: 0.055, topPow: 1.0, botPow: 1.0 },
      { x: -0.54, yc: 0.82, ryTop: 0.135, ryBot: 0.140, rz: 0.145, topPow: 0.96, botPow: 0.95 },
      { x: -0.45, yc: 0.84, ryTop: 0.185, ryBot: 0.195, rz: 0.196, topPow: 0.94, botPow: 0.92 },
      { x: -0.35, yc: 0.835, ryTop: 0.198, ryBot: 0.205, rz: 0.206, topPow: 0.95, botPow: 0.94 },
      { x: -0.24, yc: 0.820, ryTop: 0.194, ryBot: 0.212, rz: 0.204, topPow: 0.98, botPow: 0.96 }, // subtle flank tuck
      { x: -0.10, yc: 0.805, ryTop: 0.202, ryBot: 0.242, rz: 0.225, topPow: 0.96, botPow: 0.94 }, // full belly / ribcage
      { x: 0.06, yc: 0.805, ryTop: 0.208, ryBot: 0.248, rz: 0.232, topPow: 0.95, botPow: 0.92 },
      { x: 0.22, yc: 0.818, ryTop: 0.222, ryBot: 0.245, rz: 0.228, topPow: 0.92, botPow: 0.92, shoulderPinch: 0.06 },
      { x: 0.35, yc: 0.836, ryTop: 0.228, ryBot: 0.242, rz: 0.218, topPow: 0.88, botPow: 0.90, shoulderPinch: 0.10 }, // strong withers
      { x: 0.46, yc: 0.822, ryTop: 0.185, ryBot: 0.224, rz: 0.192, topPow: 0.92, botPow: 0.90, shoulderPinch: 0.08 },
      { x: 0.535, yc: 0.790, ryTop: 0.122, ryBot: 0.165, rz: 0.142, topPow: 0.96, botPow: 0.92 }, // front brisket
      { x: 0.575, yc: 0.775, ryTop: 0.042, ryBot: 0.055, rz: 0.052, topPow: 1.0, botPow: 1.0 },
    ],
    26,
  );

  // Sculpted shoulder & muscular thigh blending volumes
  const shoulderPad = markShared(new THREE.SphereGeometry(0.155, 14, 12));
  shoulderPad.scale(1.05, 1.28, 0.62);

  const haunchPad = markShared(new THREE.SphereGeometry(0.175, 14, 12));
  haunchPad.scale(1.08, 1.24, 0.68);

  // Soft white brisket/chest ruff between front shoulders
  const chestRuff = buildOrganicCurveTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.46, 0.74, 0),
      new THREE.Vector3(0.52, 0.66, 0),
      new THREE.Vector3(0.50, 0.58, 0),
    ]),
    (u) => {
      const r = 0.095 * Math.sin(u * Math.PI * 0.82 + 0.22);
      return { ry: r * 0.95, rz: r * 1.12 };
    },
    10,
    12,
    true,
  );

  // 2. Sturdy arched muscular neck rising from chest/withers to poll
  const neck = buildOrganicCurveTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.07, -0.07, 0),
      new THREE.Vector3(0.02, 0.03, 0),
      new THREE.Vector3(0.11, 0.135, 0),
      new THREE.Vector3(0.185, 0.235, 0),
    ]),
    (u) => {
      // Wide muscular base tapering cleanly to throatlatch
      const ry = THREE.MathUtils.lerp(0.175, 0.102, Math.pow(u, 0.85));
      const rz = THREE.MathUtils.lerp(0.150, 0.088, Math.pow(u, 0.85));
      return { ry, rz };
    },
    16,
    18,
    false,
  );

  // 3. Wedge-shaped sculpted goat cranium & tapered muzzle (local head space, snout points +X)
  const head = buildLoftedAnatomicalBody(
    [
      { x: -0.115, yc: 0.020, ryTop: 0.042, ryBot: 0.045, rz: 0.048 },
      { x: -0.078, yc: 0.025, ryTop: 0.094, ryBot: 0.084, rz: 0.094 },
      { x: -0.018, yc: 0.026, ryTop: 0.112, ryBot: 0.092, rz: 0.108, topPow: 0.92 }, // poll / horn boss
      { x: 0.042, yc: 0.018, ryTop: 0.104, ryBot: 0.086, rz: 0.104, topPow: 0.94 }, // forehead & orbits
      { x: 0.105, yc: 0.002, ryTop: 0.080, ryBot: 0.074, rz: 0.082, topPow: 0.98 }, // upper nasal bridge
      { x: 0.175, yc: -0.018, ryTop: 0.062, ryBot: 0.058, rz: 0.064 }, // mid snout
      { x: 0.245, yc: -0.036, ryTop: 0.048, ryBot: 0.046, rz: 0.052 }, // upper muzzle
      { x: 0.295, yc: -0.046, ryTop: 0.038, ryBot: 0.036, rz: 0.043 }, // soft rounded snout tip
      { x: 0.318, yc: -0.050, ryTop: 0.018, ryBot: 0.016, rz: 0.020 },
    ],
    20,
  );

  // Lower mandible / chin contour
  const jaw = buildLoftedAnatomicalBody(
    [
      { x: -0.02, yc: -0.052, ryTop: 0.034, ryBot: 0.036, rz: 0.062 },
      { x: 0.08, yc: -0.058, ryTop: 0.030, ryBot: 0.034, rz: 0.052 },
      { x: 0.18, yc: -0.064, ryTop: 0.026, ryBot: 0.028, rz: 0.040 },
      { x: 0.265, yc: -0.068, ryTop: 0.020, ryBot: 0.022, rz: 0.030 },
      { x: 0.295, yc: -0.066, ryTop: 0.010, ryBot: 0.010, rz: 0.014 },
    ],
    14,
  );

  // Soft slightly darker nose/muzzle pad
  const muzzleTip = markShared(new THREE.SphereGeometry(0.044, 14, 12));
  muzzleTip.scale(0.82, 0.88, 1.02);

  const nostril = markShared(new THREE.SphereGeometry(0.011, 8, 6));
  nostril.scale(0.7, 1.25, 0.55);

  // 4. Shaggy tapered chin beard (1 primary + 2 soft flanking locks)
  const beardMain = buildOrganicCurveTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.225, -0.072, 0),
      new THREE.Vector3(0.228, -0.132, 0),
      new THREE.Vector3(0.214, -0.195, 0),
      new THREE.Vector3(0.192, -0.238, 0),
    ]),
    (u) => {
      const r = 0.038 * Math.pow(1 - u, 0.72) + 0.004;
      return { ry: r * 1.15, rz: r * 0.86 };
    },
    12,
    10,
    true,
  );

  const beardSide = buildOrganicCurveTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.205, -0.070, 0),
      new THREE.Vector3(0.200, -0.125, 0),
      new THREE.Vector3(0.182, -0.175, 0),
    ]),
    (u) => {
      const r = 0.026 * Math.pow(1 - u, 0.78) + 0.003;
      return { ry: r, rz: r * 0.85 };
    },
    10,
    8,
    true,
  );

  // 5. Swept-back ridged scimitar horns & concave leaf ears
  const hornL = buildRidgedGoatHornGeo(1);
  const hornR = buildRidgedGoatHornGeo(-1);

  const earOuterL = buildGoatEarGeo(1, false);
  const earOuterR = buildGoatEarGeo(-1, false);
  const earInnerL = buildGoatEarGeo(1, true);
  const earInnerR = buildGoatEarGeo(-1, true);

  const eye = markShared(new THREE.SphereGeometry(0.027, 14, 12));
  const eyelidRing = markShared(new THREE.TorusGeometry(0.0285, 0.0055, 8, 16));

  // 6. Short iconic upturned white goat tail curving upward above rump
  const tail = buildOrganicCurveTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, -0.01, 0),
      new THREE.Vector3(-0.04, 0.018, 0),
      new THREE.Vector3(-0.105, 0.088, 0),
      new THREE.Vector3(-0.135, 0.175, 0),
      new THREE.Vector3(-0.125, 0.215, 0),
    ]),
    (u) => {
      const r = 0.056 * Math.sin(u * Math.PI * 0.76 + 0.28) * (1 - u * 0.45) + 0.006;
      return { ry: r * 1.05, rz: r * 0.92 };
    },
    14,
    12,
    true,
  );

  // 7. Articulated 2-segment Front & Hind legs + Cloven Hooves (grounded exactly to y = 0.0)
  // Front leg: shoulder pivot at y = 0.72 -> knee at y = -0.31 -> hoof sole at y = -0.41 (0.72 - 0.31 - 0.41 = 0.00)
  const frontUpper = buildSculptedLimbSeg(
    [
      { y: 0.04, xc: 0.00, zc: 0, rx: 0.102, rz: 0.086 },
      { y: -0.06, xc: 0.005, zc: 0, rx: 0.092, rz: 0.076 },
      { y: -0.18, xc: 0.002, zc: 0, rx: 0.068, rz: 0.060 },
      { y: -0.31, xc: 0.00, zc: 0, rx: 0.054, rz: 0.050 }, // carpal knee
    ],
    14,
  );

  const frontLower = buildSculptedLimbSeg(
    [
      { y: 0.015, xc: 0.00, zc: 0, rx: 0.050, rz: 0.046 },
      { y: -0.08, xc: -0.004, zc: 0, rx: 0.041, rz: 0.039 },
      { y: -0.22, xc: -0.006, zc: 0, rx: 0.037, rz: 0.036 },
      { y: -0.30, xc: -0.002, zc: 0, rx: 0.043, rz: 0.040 }, // fetlock
      { y: -0.36, xc: 0.014, zc: 0, rx: 0.036, rz: 0.034 }, // forward-angled pastern
    ],
    12,
  );

  // Hind leg: hip pivot at y = 0.75 -> muscular thigh angling back to hock at (-0.072, -0.32) -> hoof sole at -0.43 (0.75 - 0.32 - 0.43 = 0.00)
  const hindUpper = buildSculptedLimbSeg(
    [
      { y: 0.05, xc: 0.01, zc: 0, rx: 0.138, rz: 0.104 },
      { y: -0.07, xc: 0.015, zc: 0, rx: 0.124, rz: 0.094 }, // stifle / broad haunch
      { y: -0.19, xc: -0.022, zc: 0, rx: 0.088, rz: 0.070 }, // gaskin
      { y: -0.32, xc: -0.072, zc: 0, rx: 0.060, rz: 0.048 }, // angulated hock point
    ],
    14,
  );

  const hindLower = buildSculptedLimbSeg(
    [
      { y: 0.02, xc: -0.006, zc: 0, rx: 0.054, rz: 0.045 }, // calcaneus hock cap
      { y: -0.08, xc: 0.006, zc: 0, rx: 0.043, rz: 0.039 },
      { y: -0.23, xc: 0.026, zc: 0, rx: 0.038, rz: 0.036 }, // forward-sloping cannon
      { y: -0.315, xc: 0.030, zc: 0, rx: 0.044, rz: 0.040 }, // fetlock
      { y: -0.38, xc: 0.044, zc: 0, rx: 0.037, rz: 0.034 }, // angled pastern
    ],
    12,
  );

  const jointSphere = markShared(new THREE.SphereGeometry(0.050, 10, 8));
  const toeL = buildClovenToeGeo(1);
  const toeR = buildClovenToeGeo(-1);
  const dewclaw = markShared(new THREE.ConeGeometry(0.011, 0.028, 6));
  dewclaw.rotateX(Math.PI);

  cachedGoatGeos = {
    torso,
    shoulderPad,
    haunchPad,
    chestRuff,
    neck,
    head,
    jaw,
    muzzleTip,
    nostril,
    beardMain,
    beardSide,
    hornL,
    hornR,
    earOuterL,
    earOuterR,
    earInnerL,
    earInnerR,
    eye,
    eyelidRing,
    tail,
    frontUpper,
    frontLower,
    hindUpper,
    hindLower,
    jointSphere,
    toeL,
    toeR,
    dewclaw,
  };

  return cachedGoatGeos;
}

// ============================================================================
// ARTICULATED MOUNTAIN GOAT RIG & ANIMATION
// ============================================================================

export interface GoatLegRig {
  upper: THREE.Group;
  lower: THREE.Group;
  isFront: boolean;
  side: -1 | 1;
}

export interface MountainGoatRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  earLeft: THREE.Group;
  earRight: THREE.Group;
  tailPivot: THREE.Group;
  legs: GoatLegRig[]; // [FL, FR, BL, BR]
}

function buildClovenHoofGroup(geos: GoatGeometries, mats: GoatMaterials, xOff: number, ySole: number): THREE.Group {
  const hoofGrp = new THREE.Group();
  hoofGrp.position.set(xOff, ySole, 0);

  const leftToe = new THREE.Mesh(geos.toeL, mats.hoofMat);
  const rightToe = new THREE.Mesh(geos.toeR, mats.hoofMat);
  leftToe.castShadow = true;
  rightToe.castShadow = true;
  hoofGrp.add(leftToe, rightToe);

  // Pair of small authentic rear dewclaws just behind the fetlock
  [-0.015, 0.015].forEach((dz) => {
    const dc = new THREE.Mesh(geos.dewclaw, mats.hoofMat);
    dc.position.set(-0.032, 0.082, dz);
    dc.rotation.z = -0.32;
    hoofGrp.add(dc);
  });

  return hoofGrp;
}

export function createMountainGoatModel(parentGroup: THREE.Group): MountainGoatRig {
  const geos = getGoatGeometries();
  const mats = getGoatMaterials();

  const bodyGroup = new THREE.Group();
  parentGroup.add(bodyGroup);

  // 1. Primary sculpted torso + shoulder/haunch anatomical volume blending
  const torsoMesh = new THREE.Mesh(geos.torso, mats.coatMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  [-1, 1].forEach((side) => {
    const sh = new THREE.Mesh(geos.shoulderPad, mats.coatMat);
    sh.position.set(0.32, 0.78, side * 0.145);
    sh.castShadow = true;
    bodyGroup.add(sh);

    const ha = new THREE.Mesh(geos.haunchPad, mats.coatMat);
    ha.position.set(-0.37, 0.79, side * 0.140);
    ha.castShadow = true;
    bodyGroup.add(ha);
  });

  const chestRuff = new THREE.Mesh(geos.chestRuff, mats.coatMat);
  chestRuff.castShadow = true;
  bodyGroup.add(chestRuff);

  // 2. Short iconic upturned white goat tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.54, 0.90, 0);
  const tailMesh = new THREE.Mesh(geos.tail, mats.coatMat);
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);
  bodyGroup.add(tailPivot);

  // 3. Muscular arched neck + articulated sculpted head
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0.41, 0.875, 0);
  const neckMesh = new THREE.Mesh(geos.neck, mats.coatMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckPivot.add(neckMesh);
  bodyGroup.add(neckPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0.185, 0.235, 0);
  // Natural calm downward goat head tilt (~26 deg)
  headPivot.rotation.z = -0.34;
  neckPivot.add(headPivot);

  const headMesh = new THREE.Mesh(geos.head, mats.coatMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  const jawMesh = new THREE.Mesh(geos.jaw, mats.coatMat);
  jawMesh.castShadow = true;
  headPivot.add(jawMesh);

  // Warm dusty-taupe muzzle pad & dark slit nostrils
  const muzzleMesh = new THREE.Mesh(geos.muzzleTip, mats.muzzleMat);
  muzzleMesh.position.set(0.292, -0.052, 0);
  headPivot.add(muzzleMesh);

  [-1, 1].forEach((side) => {
    const nost = new THREE.Mesh(geos.nostril, mats.nostrilMat);
    nost.position.set(0.318, -0.044, side * 0.020);
    nost.rotation.set(side * 0.25, side * 0.42, -0.25);
    headPivot.add(nost);
  });

  // Shaggy white chin beard (3 layered organic fur locks)
  const beardMain = new THREE.Mesh(geos.beardMain, mats.coatMat);
  beardMain.castShadow = true;
  headPivot.add(beardMain);

  [-1, 1].forEach((side) => {
    const bSide = new THREE.Mesh(geos.beardSide, mats.coatMat);
    bSide.position.set(0, 0, side * 0.022);
    bSide.rotation.x = side * 0.10;
    headPivot.add(bSide);
  });

  // Swept-back annular-ridged brown keratin horns
  const hornLeft = new THREE.Mesh(geos.hornL, mats.hornMat);
  const hornRight = new THREE.Mesh(geos.hornR, mats.hornMat);
  hornLeft.castShadow = true;
  hornRight.castShadow = true;
  headPivot.add(hornLeft, hornRight);

  // Alert outward-pointing lanceolate ears (ivory furry outer + dusty-rose inner dish)
  const earLeft = new THREE.Group();
  earLeft.position.set(-0.052, 0.074, 0.086);
  earLeft.rotation.set(0.08, 0.20, 0.05);
  earLeft.add(new THREE.Mesh(geos.earOuterL, mats.coatMat));
  earLeft.add(new THREE.Mesh(geos.earInnerL, mats.innerEarMat));
  headPivot.add(earLeft);

  const earRight = new THREE.Group();
  earRight.position.set(-0.052, 0.074, -0.086);
  earRight.rotation.set(-0.08, -0.20, 0.05);
  earRight.add(new THREE.Mesh(geos.earOuterR, mats.coatMat));
  earRight.add(new THREE.Mesh(geos.earInnerR, mats.innerEarMat));
  headPivot.add(earRight);

  // Lateral golden-amber eyes with horizontal goat pupil & eyelid rims
  [-1, 1].forEach((side) => {
    const eyeMesh = new THREE.Mesh(geos.eye, mats.eyeMat);
    eyeMesh.position.set(0.068, 0.042, side * 0.088);
    // SphereGeometry UV center (u=0.5, v=0.5) faces +X; rotate to aim outward along ±Z & slightly forward
    eyeMesh.rotation.y = side > 0 ? -Math.PI / 2 + 0.42 : Math.PI / 2 - 0.42;
    headPivot.add(eyeMesh);

    const lid = new THREE.Mesh(geos.eyelidRing, mats.eyelidMat);
    lid.position.set(0.066, 0.043, side * 0.090);
    lid.rotation.y = side > 0 ? 0.42 : -0.42;
    lid.scale.set(1.12, 0.92, 1);
    headPivot.add(lid);
  });

  // 4. Articulated 4 legs (FL, FR, BL, BR) with knee/hock pivots & cloven hooves at y = 0.0
  const legs: GoatLegRig[] = [];

  // Front Left (+Z) & Front Right (-Z)
  ([1, -1] as const).forEach((side) => {
    const upper = new THREE.Group();
    upper.position.set(0.34, 0.72, side * 0.138);
    const upperMesh = new THREE.Mesh(geos.frontUpper, mats.coatMat);
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    const kneeCap = new THREE.Mesh(geos.jointSphere, mats.coatMat);
    kneeCap.position.set(0, -0.31, 0);
    kneeCap.scale.set(1.02, 1.0, 0.94);
    upper.add(kneeCap);

    const lower = new THREE.Group();
    lower.position.set(0, -0.31, 0);
    const lowerMesh = new THREE.Mesh(geos.frontLower, mats.lowerLegMat);
    lowerMesh.castShadow = true;
    lower.add(lowerMesh);

    // Hoof sole at local y = -0.41 -> world y = 0.72 - 0.31 - 0.41 = 0.00
    lower.add(buildClovenHoofGroup(geos, mats, 0.015, -0.41));
    upper.add(lower);

    parentGroup.add(upper);
    legs.push({ upper, lower, isFront: true, side });
  });

  // Hind Left (+Z) & Hind Right (-Z)
  ([1, -1] as const).forEach((side) => {
    const upper = new THREE.Group();
    upper.position.set(-0.36, 0.75, side * 0.142);
    const upperMesh = new THREE.Mesh(geos.hindUpper, mats.coatMat);
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    const hockCap = new THREE.Mesh(geos.jointSphere, mats.coatMat);
    hockCap.position.set(-0.072, -0.32, 0);
    hockCap.scale.set(1.12, 1.04, 0.88);
    upper.add(hockCap);

    const lower = new THREE.Group();
    lower.position.set(-0.072, -0.32, 0);
    const lowerMesh = new THREE.Mesh(geos.hindLower, mats.lowerLegMat);
    lowerMesh.castShadow = true;
    lower.add(lowerMesh);

    // Hoof sole at local y = -0.43 -> world y = 0.75 - 0.32 - 0.43 = 0.00
    lower.add(buildClovenHoofGroup(geos, mats, 0.044, -0.43));
    upper.add(lower);

    parentGroup.add(upper);
    legs.push({ upper, lower, isFront: false, side });
  });

  return {
    root: parentGroup,
    bodyGroup,
    neckPivot,
    headPivot,
    earLeft,
    earRight,
    tailPivot,
    legs,
  };
}

export interface MountainGoatPoseHint {
  walkWeight?: number;
  runWeight?: number;
  grazeWeight?: number;
  collapsedWeight?: number;
  headYaw?: number;
}

/**
 * Natural mountain goat locomotion:
 * - Authentic 4-beat quadruped walk / agile alpine trot & gallop with knee & hock flexion
 * - Realistic grazing head-dip, alert scanning, ear twitches, tail wag, and collapsed pose.
 */
export function animateMountainGoatRig(
  rig: MountainGoatRig,
  t: number,
  speedMult = 1,
  walkWeight = 1,
  poseHint?: MountainGoatPoseHint,
): void {
  const runW = THREE.MathUtils.clamp(poseHint?.runWeight ?? 0, 0, 1);
  const grazeW = THREE.MathUtils.clamp(poseHint?.grazeWeight ?? 0, 0, 1);
  const collapsedW = THREE.MathUtils.clamp(poseHint?.collapsedWeight ?? 0, 0, 1);
  const w = THREE.MathUtils.clamp(
    poseHint ? Math.max(poseHint.walkWeight ?? 0, runW) : walkWeight,
    0,
    1,
  ) * (1 - collapsedW);

  const clampedSpeed = THREE.MathUtils.clamp(speedMult, 0.25, 2.4);
  const isGallop = runW > 0.45 || clampedSpeed > 1.28;
  const stridePhase = t * (isGallop ? 6.4 : 4.4) * clampedSpeed;

  // 4-beat natural walk phases (FL, FR, BL, BR) vs agile alpine bounding gallop
  const phases = isGallop
    ? [0, 0.45, Math.PI, Math.PI + 0.45]
    : [0, Math.PI, Math.PI * 1.48, Math.PI * 0.48];
  const amp = (isGallop ? 0.56 : 0.31) * w;

  for (let i = 0; i < rig.legs.length; i++) {
    const leg = rig.legs[i];
    const ph = stridePhase + phases[i];
    const swing = Math.sin(ph);
    const lift = Math.max(0, Math.cos(ph));

    const collapseFold = collapsedW * (leg.isFront ? -0.45 : 0.35);
    const grazeStance = grazeW * (leg.isFront ? (leg.side > 0 ? -0.14 : 0.1) : 0);
    leg.upper.rotation.z = swing * amp + collapseFold + grazeStance;

    if (leg.isFront) {
      leg.lower.rotation.z = -lift * (isGallop ? 0.64 : 0.36) * w - collapsedW * 0.72;
    } else {
      leg.lower.rotation.z =
        lift * (isGallop ? 0.46 : 0.26) * w - Math.max(0, -swing) * 0.12 * w + collapsedW * 0.42;
    }
  }

  // Subtle vertical gait bob, body pitch, grazing dip, and collapsed roll onto side
  const bob = Math.abs(Math.sin(stridePhase)) * (isGallop ? 0.085 : 0.022) * w;
  const breath = Math.sin(t * 2.3) * 0.012 * (1 - collapsedW * 0.6);
  rig.bodyGroup.position.y = bob - collapsedW * 0.42;
  rig.bodyGroup.rotation.z = Math.sin(stridePhase * 2) * (isGallop ? 0.075 : 0.018) * w - grazeW * 0.06;
  rig.bodyGroup.rotation.x = collapsedW * 1.32;
  rig.bodyGroup.scale.set(1, 1 + breath * 0.5, 1 + breath);

  // Natural head carriage, deep moss-grazing bend & nibbling, or alert scanning
  const nibble = grazeW * Math.sin(t * 5.8) * 0.075;
  rig.neckPivot.rotation.z =
    Math.sin(stridePhase * 2 - 0.4) * 0.045 * w +
    Math.sin(t * 0.85) * 0.035 * (1 - grazeW) -
    grazeW * 0.92 +
    nibble -
    collapsedW * 0.35;
  rig.headPivot.rotation.z =
    -0.34 + Math.sin(stridePhase * 2 + 0.3) * 0.04 * w + grazeW * 0.22 + nibble * 0.8;
  rig.headPivot.rotation.y =
    (poseHint?.headYaw ?? Math.sin(t * 1.15) * 0.16) * (1 - runW * 0.7 - collapsedW * 0.9);

  // Periodic alert goat ear flicks
  const earTwitch = Math.pow(Math.max(0, Math.sin(t * 1.9 + 0.7)), 14) * 0.24;
  rig.earLeft.rotation.z = 0.05 + earTwitch + Math.sin(t * 2.4) * 0.03;
  rig.earRight.rotation.z = 0.05 - earTwitch * 0.6 - Math.sin(t * 2.4) * 0.03;

  // Lively short upturned goat tail wag
  rig.tailPivot.rotation.y = Math.sin(t * 4.2 * Math.max(0.7, clampedSpeed)) * 0.22 * (1 - collapsedW);
  rig.tailPivot.rotation.z = Math.sin(stridePhase * 2) * 0.08 * w;
}
