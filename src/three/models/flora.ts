import * as THREE from 'three';

/**
 * Shared-Geometry & Shared-Material Composite Procedural Flora & Props.
 * Reuses cached BufferGeometries & PBR Materials across all instances so
 * mobile & iPad GPUs compile minimal shaders and switch biomes instantaneously.
 */

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedMatCache = new Map<string, THREE.Material>();

function getGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = sharedGeoCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  created.userData.shared = true;
  sharedGeoCache.set(key, created);
  return created;
}

function getMat<T extends THREE.Material>(key: string, factory: () => T): T {
  const existing = sharedMatCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  created.userData.shared = true;
  sharedMatCache.set(key, created);
  return created;
}

export function createContactShadow(shadowTex: THREE.Texture, radius = 1.2): THREE.Mesh {
  const geo = getGeo('contact_shadow_plane', () => new THREE.PlaneGeometry(2, 2));
  const mat = getMat(
    'contact_shadow_mat',
    () =>
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.44,
      }),
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  mesh.scale.set(radius, radius, 1);
  return mesh;
}

export function createTropicalTree(scale = 1, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const barkMat = getMat('flora_bark', () => new THREE.MeshStandardMaterial({ color: 0x563926, roughness: 0.92, metalness: 0.02 }));
  const leafDark = getMat('flora_leaf_dark', () => new THREE.MeshStandardMaterial({ color: 0x1d5e31, roughness: 0.65, metalness: 0.04 }));
  const leafMid = getMat('flora_leaf_mid', () => new THREE.MeshStandardMaterial({ color: 0x2c7a3e, roughness: 0.58, metalness: 0.04 }));
  const leafBright = getMat('flora_leaf_bright', () => new THREE.MeshStandardMaterial({ color: 0x459a4a, roughness: 0.5, metalness: 0.05 }));
  const orchidMat = getMat('flora_orchid', () => new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.3, metalness: 0.08 }));

  const trunkGeo = getGeo('trop_trunk', () => {
    const pts = [
      new THREE.Vector2(0.55, 0),
      new THREE.Vector2(0.35, 0.8),
      new THREE.Vector2(0.26, 2.5),
      new THREE.Vector2(0.16, 4.7),
    ];
    return new THREE.LatheGeometry(pts, 7);
  });
  const branchGeo = getGeo('trop_branch', () => new THREE.CylinderGeometry(0.08, 0.14, 1.75, 5));
  const canopyGeo = getGeo('trop_canopy', () => new THREE.DodecahedronGeometry(1, 0));
  const orchidGeo = getGeo('trop_orchid', () => new THREE.OctahedronGeometry(0.18, 0));

  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  group.add(trunk);

  const b1 = new THREE.Mesh(branchGeo, barkMat);
  b1.position.set(0.52, 3.7, 0.22);
  b1.rotation.set(0.24, 0, -0.58);
  group.add(b1);

  const b2 = new THREE.Mesh(branchGeo, barkMat);
  b2.position.set(-0.52, 3.55, -0.28);
  b2.rotation.set(-0.28, 0, 0.6);
  group.add(b2);

  const canopySpecs: Array<[number, number, number, number, THREE.Material]> = [
    [0, 5.15, 0, 1.78, leafDark],
    [1.1, 4.5, 0.5, 1.28, leafMid],
    [-1.08, 4.35, -0.45, 1.32, leafMid],
    [0.32, 5.75, -0.4, 1.12, leafBright],
  ];
  canopySpecs.forEach(([x, y, z, r, mat], idx) => {
    const c = new THREE.Mesh(canopyGeo, mat);
    c.position.set(x, y, z);
    c.scale.set(r * 1.12, r * 0.72, r * 1.05);
    c.rotation.y = seed + idx * 1.1;
    c.castShadow = true;
    group.add(c);
  });

  const orchid = new THREE.Mesh(orchidGeo, orchidMat);
  orchid.position.set(0.3, 2.55, 0.15);
  group.add(orchid);

  group.scale.setScalar(scale);
  group.rotation.y = seed * 2.4;
  return group;
}

export function createPineTree(scale = 1, snowy = true, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const barkMat = getMat('pine_bark', () => new THREE.MeshStandardMaterial({ color: 0x4c3527, roughness: 0.92, metalness: 0.02 }));
  const needleDark = getMat('pine_dark', () => new THREE.MeshStandardMaterial({ color: 0x1d4b37, roughness: 0.75, metalness: 0.04 }));
  const needleMid = getMat('pine_mid', () => new THREE.MeshStandardMaterial({ color: 0x275f44, roughness: 0.7, metalness: 0.04 }));
  const snowMat = getMat('pine_snow', () => new THREE.MeshStandardMaterial({ color: 0xeff6ff, roughness: 0.35, metalness: 0.05 }));

  const trunk = new THREE.Mesh(
    getGeo('pine_trunk', () => new THREE.CylinderGeometry(0.12, 0.32, 2.0, 6)),
    barkMat,
  );
  trunk.position.y = 1.0;
  group.add(trunk);

  const coneGeo = getGeo('pine_cone', () => new THREE.ConeGeometry(1, 1.6, 6));
  const tiers = [
    { y: 2.1, r: 1.55, h: 1.15, mat: needleDark },
    { y: 3.25, r: 1.2, h: 1.05, mat: needleMid },
    { y: 4.25, r: 0.85, h: 0.92, mat: needleDark },
  ];
  tiers.forEach((t) => {
    const cone = new THREE.Mesh(coneGeo, t.mat);
    cone.position.y = t.y;
    cone.scale.set(t.r, t.h, t.r);
    cone.castShadow = true;
    group.add(cone);
  });

  if (snowy) {
    const snowCap = new THREE.Mesh(coneGeo, snowMat);
    snowCap.position.y = 4.95;
    snowCap.scale.set(0.45, 0.52, 0.45);
    group.add(snowCap);
  }

  group.scale.setScalar(scale);
  group.rotation.y = seed * 1.7;
  return group;
}

function buildRiceClumpGeometries(): {
  bladeGeo: THREE.BufferGeometry;
  panicleGeo: THREE.BufferGeometry;
  tuftGeo: THREE.BufferGeometry;
} {
  const bladeGeo = getGeo('rice_blades_v2_geo', () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const bladeCount = 22;
    const segs = 5;
    const baseCol = new THREE.Color(0x28541c);
    const midCol = new THREE.Color(0x4d8c2a);
    const tipCol = new THREE.Color(0x7db33a);
    const tmpCol = new THREE.Color();

    let vOff = 0;
    for (let b = 0; b < bladeCount; b++) {
      // Deterministic organic distribution across clump
      const frac = b / bladeCount;
      const angle = b * 2.39996 + Math.sin(b * 3.1) * 0.22;
      const ringR = 0.04 + (b % 4) * 0.048;
      const height = 0.72 + ((b * 37) % 10) * 0.055;
      const lean = 0.24 + ((b * 19) % 7) * 0.072;
      const droop = 0.14 + ((b * 23) % 5) * 0.045;
      const maxHalfW = 0.024 + (b % 3) * 0.006;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const perpX = -sinA;
      const perpZ = cosA;

      const shadeJitter = 0.9 + ((b * 13) % 7) * 0.032;

      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const radial = ringR + lean * Math.pow(u, 1.35);
        const y = 0.05 + height * u - droop * Math.pow(u, 2.5);
        const halfW = maxHalfW * (1 - Math.pow(u, 1.65)) * (u === 0 ? 0.85 : 1);

        const cx = cosA * radial;
        const cz = sinA * radial;

        // Tangent along blade for smooth upward-outward normal
        const dy = height - droop * 2.5 * Math.pow(u, 1.5);
        const dr = lean * 1.35 * Math.pow(Math.max(0.01, u), 0.35);
        const nLen = Math.hypot(dr, dy) || 1;
        const nx = (cosA * dy) / nLen;
        const ny = dr / nLen + 0.35;
        const nz = (sinA * dy) / nLen;
        const nNorm = Math.hypot(nx, ny, nz) || 1;

        if (u < 0.45) {
          tmpCol.copy(baseCol).lerp(midCol, u / 0.45);
        } else {
          tmpCol.copy(midCol).lerp(tipCol, (u - 0.45) / 0.55);
        }
        tmpCol.multiplyScalar(shadeJitter * (0.94 + frac * 0.1));

        // Left & right blade edge vertices
        positions.push(cx - perpX * halfW, y, cz - perpZ * halfW);
        normals.push(nx / nNorm, ny / nNorm, nz / nNorm);
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);

        positions.push(cx + perpX * halfW, y, cz + perpZ * halfW);
        normals.push(nx / nNorm, ny / nNorm, nz / nNorm);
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
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });

  const panicleGeo = getGeo('rice_panicles_v2_geo', () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const stalkCount = 7;
    const stemBaseCol = new THREE.Color(0x7c9734);
    const grainMidCol = new THREE.Color(0xc9b43b);
    const grainTipCol = new THREE.Color(0xebd262);
    const tmpCol = new THREE.Color();

    let vOff = 0;

    // Helper to append a slender 3-sided tapered prism/spikelet segment
    const pushSegment = (
      p0: THREE.Vector3,
      p1: THREE.Vector3,
      r0: number,
      r1: number,
      c0: THREE.Color,
      c1: THREE.Color,
    ) => {
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const len = dir.length();
      if (len < 0.0005) return;
      dir.divideScalar(len);
      const ref = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const t1 = new THREE.Vector3().crossVectors(dir, ref).normalize();
      const t2 = new THREE.Vector3().crossVectors(dir, t1).normalize();
      const sides = 3;
      const baseIdx = vOff;

      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const nx = t1.x * ca + t2.x * sa;
        const ny = t1.y * ca + t2.y * sa;
        const nz = t1.z * ca + t2.z * sa;

        positions.push(p0.x + nx * r0, p0.y + ny * r0, p0.z + nz * r0);
        normals.push(nx, ny, nz);
        colors.push(c0.r, c0.g, c0.b);

        positions.push(p1.x + nx * r1, p1.y + ny * r1, p1.z + nz * r1);
        normals.push(nx, ny, nz);
        colors.push(c1.r, c1.g, c1.b);
      }

      for (let i = 0; i < sides; i++) {
        const ni = (i + 1) % sides;
        const a0 = baseIdx + i * 2;
        const a1 = a0 + 1;
        const b0 = baseIdx + ni * 2;
        const b1 = b0 + 1;
        indices.push(a0, b0, a1, b0, b1, a1);
      }
      vOff += sides * 2;
    };

    const pPrev = new THREE.Vector3();
    const pCurr = new THREE.Vector3();
    const pSpike = new THREE.Vector3();
    const colA = new THREE.Color();
    const colB = new THREE.Color();

    for (let s = 0; s < stalkCount; s++) {
      const angle = (s / stalkCount) * Math.PI * 2 + 0.42 + Math.sin(s * 2.3) * 0.18;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const startR = 0.03 + (s % 2) * 0.04;
      const peakH = 0.96 + (s % 3) * 0.12;
      const reach = 0.44 + (s % 3) * 0.08;
      const droop = 0.34 + (s % 2) * 0.08;

      const pts = 7;
      for (let k = 0; k <= pts; k++) {
        const u = k / pts;
        const r = startR + reach * Math.pow(u, 1.35);
        const y = 0.12 + peakH * Math.sin(u * Math.PI * 0.68) - droop * Math.pow(Math.max(0, u - 0.55), 1.9);
        pCurr.set(cosA * r, y, sinA * r);

        if (k > 0) {
          const isGrainZone = u > 0.52;
          const rStart = isGrainZone ? 0.017 : 0.012;
          const rEnd = u > 0.88 ? 0.008 : isGrainZone ? 0.022 : 0.013;
          colA.copy(stemBaseCol).lerp(grainMidCol, THREE.MathUtils.clamp((u - 0.35) * 1.6, 0, 1));
          colB.copy(grainMidCol).lerp(grainTipCol, THREE.MathUtils.clamp((u - 0.55) * 2.0, 0, 1));
          pushSegment(pPrev, pCurr, rStart, rEnd, colA, colB);

          // Add organic drooping rice grain spikelets hanging along upper 45% of culm
          if (isGrainZone) {
            for (let g = 0; g < 2; g++) {
              const sideAngle = angle + (g === 0 ? 0.65 : -0.65);
              const grainLen = 0.095 + (1 - u) * 0.045;
              pSpike.set(
                pCurr.x + Math.cos(sideAngle) * grainLen * 0.65,
                pCurr.y - grainLen * 0.72,
                pCurr.z + Math.sin(sideAngle) * grainLen * 0.65,
              );
              tmpCol.copy(grainMidCol).lerp(grainTipCol, 0.5 + g * 0.35);
              pushSegment(pCurr, pSpike, 0.017, 0.004, colA, tmpCol);
            }
          }
        }
        pPrev.copy(pCurr);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });

  const tuftGeo = getGeo('rice_tuft_base_v2', () => {
    const g = new THREE.CylinderGeometry(0.14, 0.21, 0.16, 7, 1, false);
    g.translate(0, 0.06, 0);
    return g;
  });

  return { bladeGeo, panicleGeo, tuftGeo };
}

export function createRiceClump(scale = 1, goldenRatio = 0.5): THREE.Group {
  const group = new THREE.Group();
  const variantKey = goldenRatio > 0.64 ? 'gold' : goldenRatio < 0.42 ? 'young' : 'fresh';

  const bladeMat = getMat(`rice_blade_v2_${variantKey}`, () =>
    new THREE.MeshStandardMaterial({
      color: variantKey === 'gold' ? 0xdfe4a8 : variantKey === 'young' ? 0xcde8b5 : 0xdff0c4,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.01,
      side: THREE.DoubleSide,
    }),
  );
  const panicleMat = getMat(`rice_panicle_v2_${variantKey}`, () =>
    new THREE.MeshStandardMaterial({
      color: variantKey === 'gold' ? 0xfbe58c : variantKey === 'young' ? 0xd2e48c : 0xecdf8a,
      vertexColors: true,
      roughness: 0.64,
      metalness: 0.03,
    }),
  );
  const tuftMat = getMat('rice_tuft_mat_v2', () =>
    new THREE.MeshStandardMaterial({
      color: 0x355220,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const { bladeGeo, panicleGeo, tuftGeo } = buildRiceClumpGeometries();

  const tuft = new THREE.Mesh(tuftGeo, tuftMat);
  group.add(tuft);

  const blades = new THREE.Mesh(bladeGeo, bladeMat);
  blades.castShadow = true;
  blades.receiveShadow = true;
  group.add(blades);

  const panicles = new THREE.Mesh(panicleGeo, panicleMat);
  panicles.castShadow = true;
  group.add(panicles);

  const aoDisc = new THREE.Mesh(buildContactDiscGeo(), getGroundAoMat());
  aoDisc.position.y = 0.02;
  aoDisc.scale.setScalar(0.55);
  group.add(aoDisc);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Natural Indonesian Paddy / Waterside Pinnate Fern (Pakis Sawah):
 * 9 gracefully arched pinnate fronds with paired tapering pinnae leaflets and root-to-tip vertex color shading.
 */
export function createPaddyFern(scale = 1, seed = 0): THREE.Group {
  const group = new THREE.Group();

  const frondGeo = getGeo('paddy_fern_fronds_v1', () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const frondCount = 9;
    const pairCount = 9;
    const baseCol = new THREE.Color(0x1b461f);
    const midCol = new THREE.Color(0x36752b);
    const tipCol = new THREE.Color(0x5fa23b);
    const tmpCol = new THREE.Color();

    let vOff = 0;

    const addQuad = (
      a: THREE.Vector3,
      b: THREE.Vector3,
      c: THREE.Vector3,
      d: THREE.Vector3,
      colBase: THREE.Color,
      colOuter: THREE.Color,
    ) => {
      const e1 = new THREE.Vector3().subVectors(b, a);
      const e2 = new THREE.Vector3().subVectors(c, a);
      const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
      if (n.y < 0) n.negate();

      const pts = [a, b, c, d];
      const cols = [colBase, colOuter, colOuter, colBase];
      for (let i = 0; i < 4; i++) {
        positions.push(pts[i].x, pts[i].y, pts[i].z);
        normals.push(n.x, n.y, n.z);
        colors.push(cols[i].r, cols[i].g, cols[i].b);
      }
      indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    };

    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const aV = new THREE.Vector3();
    const bV = new THREE.Vector3();
    const cV = new THREE.Vector3();
    const dV = new THREE.Vector3();
    const colA = new THREE.Color();
    const colB = new THREE.Color();

    for (let f = 0; f < frondCount; f++) {
      const outer = f >= 3;
      const angle = outer
        ? ((f - 3) / (frondCount - 3)) * Math.PI * 2 + 0.25
        : (f / 3) * Math.PI * 2 + 0.8;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const perpX = -sinA;
      const perpZ = cosA;

      const frondLen = outer ? 0.92 + (f % 3) * 0.14 : 0.62 + (f % 2) * 0.1;
      const peakH = outer ? 0.44 + (f % 2) * 0.08 : 0.52 + (f % 2) * 0.07;
      const tipDroop = outer ? 0.22 : 0.1;

      const sampleRachis = (u: number, out: THREE.Vector3) => {
        const r = 0.04 + frondLen * u;
        const y = 0.05 + peakH * Math.sin(u * Math.PI * 0.78) - tipDroop * Math.pow(Math.max(0, u - 0.55), 1.8);
        out.set(cosA * r, Math.max(0.03, y), sinA * r);
      };

      // Slender central stem (rachis) ribbon
      for (let s = 0; s < pairCount; s++) {
        const u0 = s / pairCount;
        const u1 = (s + 1) / pairCount;
        sampleRachis(u0, p0);
        sampleRachis(u1, p1);
        const w = 0.011 * (1 - u0 * 0.6);
        aV.set(p0.x - perpX * w, p0.y, p0.z - perpZ * w);
        bV.set(p0.x + perpX * w, p0.y, p0.z + perpZ * w);
        cV.set(p1.x + perpX * w * 0.8, p1.y, p1.z + perpZ * w * 0.8);
        dV.set(p1.x - perpX * w * 0.8, p1.y, p1.z - perpZ * w * 0.8);
        colA.copy(baseCol).lerp(midCol, u0);
        colB.copy(baseCol).lerp(midCol, u1);
        addQuad(aV, bV, cV, dV, colA, colB);

        // Paired pinnae leaflets branching out on both sides of the rachis
        if (s >= 1) {
          const uMid = (u0 + u1) * 0.5;
          sampleRachis(uMid, p0);
          // Classic fern silhouette: widest near 35% of frond length, tapering smoothly to tip
          const envelope = Math.sin(Math.pow(uMid, 0.78) * Math.PI);
          const leafletLen = (0.09 + 0.17 * envelope) * (outer ? 1.0 : 0.82);
          const leafletHalfW = 0.022 + 0.018 * envelope;

          colA.copy(baseCol).lerp(midCol, uMid);
          tmpCol.copy(midCol).lerp(tipCol, THREE.MathUtils.clamp(uMid * 1.15, 0, 1));

          for (const side of [-1, 1]) {
            const lx = perpX * side * 0.86 + cosA * 0.5;
            const lz = perpZ * side * 0.86 + sinA * 0.5;
            const lDrop = -0.025 * envelope;

            aV.set(p0.x - cosA * leafletHalfW * 0.7, p0.y, p0.z - sinA * leafletHalfW * 0.7);
            dV.set(p0.x + cosA * leafletHalfW * 0.7, p0.y, p0.z + sinA * leafletHalfW * 0.7);
            bV.set(
              p0.x + lx * leafletLen - cosA * leafletHalfW * 0.22,
              p0.y + lDrop + 0.018,
              p0.z + lz * leafletLen - sinA * leafletHalfW * 0.22,
            );
            cV.set(
              p0.x + lx * leafletLen + cosA * leafletHalfW * 0.22,
              p0.y + lDrop,
              p0.z + lz * leafletLen + sinA * leafletHalfW * 0.22,
            );
            addQuad(aV, bV, cV, dV, colA, tmpCol);
          }
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  });

  const fernMat = getMat('paddy_fern_mat_v1', () =>
    new THREE.MeshStandardMaterial({
      color: 0xdff2d2,
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  const fronds = new THREE.Mesh(frondGeo, fernMat);
  fronds.castShadow = true;
  fronds.receiveShadow = true;
  group.add(fronds);

  const aoDisc = new THREE.Mesh(buildContactDiscGeo(), getGroundAoMat());
  aoDisc.position.y = 0.02;
  aoDisc.scale.setScalar(0.68);
  group.add(aoDisc);

  group.scale.setScalar(scale);
  group.rotation.y = seed * 2.13;
  return group;
}

let cachedSaguaroMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedJoshuaBarkMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;

function getSaguaroTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
  if (cachedSaguaroMaps) return cachedSaguaroMaps;
  if (typeof document === 'undefined') return null;

  const w = 256;
  const h = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const ctx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext('2d');
  if (!ctx || !bCtx) return null;

  ctx.fillStyle = '#476b42';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, w, h);

  // Vertical pleated saguaro ribs + subtle pale-cream spine areole rows along rib crests
  const ribs = 11;
  const ribW = w / ribs;
  for (let r = 0; r < ribs; r++) {
    const rx = r * ribW;
    const grad = ctx.createLinearGradient(rx, 0, rx + ribW, 0);
    grad.addColorStop(0.0, '#2a4729');
    grad.addColorStop(0.32, '#4a7143');
    grad.addColorStop(0.5, '#5b824f');
    grad.addColorStop(0.68, '#466c40');
    grad.addColorStop(1.0, '#284427');
    ctx.fillStyle = grad;
    ctx.fillRect(rx, 0, ribW + 0.5, h);

    const bGrad = bCtx.createLinearGradient(rx, 0, rx + ribW, 0);
    bGrad.addColorStop(0.0, '#2a2a2a');
    bGrad.addColorStop(0.5, '#dcdcdc');
    bGrad.addColorStop(1.0, '#2a2a2a');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(rx, 0, ribW + 0.5, h);

    // Subtle spine-cluster areoles running down each rib ridge
    const crestX = rx + ribW * 0.5;
    for (let y = 8; y < h; y += 16) {
      ctx.fillStyle = 'rgba(218, 206, 172, 0.72)';
      ctx.beginPath();
      ctx.arc(crestX, y, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Tiny radiating spine hairs
      ctx.strokeStyle = 'rgba(230, 222, 194, 0.45)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(crestX - 3.2, y - 1.4);
      ctx.lineTo(crestX + 3.2, y + 1.4);
      ctx.moveTo(crestX - 2.6, y + 1.8);
      ctx.lineTo(crestX + 2.6, y - 1.8);
      ctx.stroke();

      bCtx.fillStyle = '#ffffff';
      bCtx.beginPath();
      bCtx.arc(crestX, y, 1.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Natural woody tan desert sun-corking & dust near base of trunk (bottom 15% of UV)
  const baseGrad = ctx.createLinearGradient(0, h * 0.82, 0, h);
  baseGrad.addColorStop(0, 'rgba(130, 108, 76, 0)');
  baseGrad.addColorStop(1, 'rgba(128, 106, 74, 0.78)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, h * 0.82, w, h * 0.18);

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.userData.shared = true;

  cachedSaguaroMaps = { map, bumpMap };
  return cachedSaguaroMaps;
}

function getJoshuaBarkTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
  if (cachedJoshuaBarkMaps) return cachedJoshuaBarkMaps;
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

  ctx.fillStyle = '#6c5a47';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  let s = 91823;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Coarse fibrous gray-brown furrowed Joshua tree bark & matted dead-leaf plates
  const tones = ['#5a4939', '#7d6a54', '#4d3e30', '#8d7a62', '#645443'];
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bw = 3 + rand() * 8;
    const bh = 14 + rand() * 34;
    ctx.fillStyle = tones[i % tones.length];
    ctx.globalAlpha = 0.45 + rand() * 0.35;
    ctx.fillRect(x, y, bw, bh);

    bCtx.fillStyle = i % 2 === 0 ? '#bdbdbd' : '#3a3a3a';
    bCtx.globalAlpha = 0.5;
    bCtx.fillRect(x, y, bw, bh);
  }
  // Horizontal fibrous bark cracks
  ctx.globalAlpha = 0.42;
  bCtx.globalAlpha = 0.65;
  for (let i = 0; i < 120; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const len = 10 + rand() * 28;
    ctx.fillStyle = '#362b21';
    ctx.fillRect(x, y, len, 1.5);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(x, y, len, 2);
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 3);
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 3);
  bumpMap.userData.shared = true;

  cachedJoshuaBarkMaps = { map, bumpMap };
  return cachedJoshuaBarkMaps;
}

function buildContactDiscGeo(): THREE.BufferGeometry {
  return getGeo('flora_ground_ao_disc', () => {
    const g = new THREE.CircleGeometry(1, 14);
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

function getGroundAoMat(): THREE.MeshBasicMaterial {
  return getMat('flora_ground_ao_mat', () => {
    let map: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (ctx) {
        const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 32);
        grad.addColorStop(0, 'rgba(42, 28, 16, 0.46)');
        grad.addColorStop(0.55, 'rgba(42, 28, 16, 0.18)');
        grad.addColorStop(1, 'rgba(42, 28, 16, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 64, 64);
        map = new THREE.CanvasTexture(c);
        map.colorSpace = THREE.SRGBColorSpace;
        map.userData.shared = true;
      }
    }
    return new THREE.MeshBasicMaterial({
      map,
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  });
}

/**
 * Documentary semi-arid Saguaro Cactus (Carnegiea gigantea):
 * Deeply fluted 11-rib organic trunk with spine-areole texture, corked soil base,
 * subtle organic bend/swell, 1-4 asymmetrical curved arms, and crown blossoms.
 */
export function createCactus(scale = 1, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const maps = getSaguaroTextures();

  const cactusMat = getMat('cactus_saguaro_pbr_a', () =>
    new THREE.MeshStandardMaterial({
      color: 0xd4e2c6,
      map: maps?.map ?? null,
      bumpMap: maps?.bumpMap ?? null,
      bumpScale: 0.08,
      roughness: 0.84,
      metalness: 0.01,
      envMapIntensity: 0.45,
    }),
  );
  const cactusDeepMat = getMat('cactus_saguaro_pbr_b', () =>
    new THREE.MeshStandardMaterial({
      color: 0xbccfAE,
      map: maps?.map ?? null,
      bumpMap: maps?.bumpMap ?? null,
      bumpScale: 0.09,
      roughness: 0.86,
      metalness: 0.01,
      envMapIntensity: 0.45,
    }),
  );
  const bloomMat = getMat('cactus_bloom_pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0xf4e3a8, roughness: 0.62, metalness: 0.01 }),
  );
  const bloomCenterMat = getMat('cactus_bloom_center', () =>
    new THREE.MeshStandardMaterial({ color: 0xc97b22, roughness: 0.66, metalness: 0.01 }),
  );

  // Fluted 11-rib columnar saguaro trunk with subtle natural waviness & dome apex (anchored at y = 0)
  const mainGeo = getGeo('cactus_saguaro_trunk_v2', () => {
    const g = new THREE.CylinderGeometry(0.28, 0.35, 3.45, 22, 12, false);
    g.translate(0, 1.725, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const u = THREE.MathUtils.clamp(y / 3.45, 0, 1);
      // 11 deep vertical pleated ribs + organic columnar barrel swell + natural crown dome
      const rib = 1 + Math.cos(ang * 11) * 0.135;
      const swell = 1 + Math.sin(u * Math.PI * 0.92) * 0.14 - (u < 0.12 ? (0.12 - u) * 0.35 : 0);
      const dome = u > 0.89 ? Math.cos(((u - 0.89) / 0.11) * (Math.PI * 0.48)) : 1.0;
      const subtleBendX = Math.sin(u * Math.PI * 1.1) * 0.085;
      const subtleBendZ = Math.cos(u * Math.PI * 0.85) * 0.04 - 0.04;
      pos.setXYZ(i, x * rib * swell * dome + subtleBendX, y, z * rib * swell * dome + subtleBendZ);
    }
    g.computeVertexNormals();
    return g;
  });

  // Curved fluted saguaro arm curving naturally outward then steeply upward
  const armGeoA = getGeo('cactus_saguaro_arm_a', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.12, 0, 0),
      new THREE.Vector3(0.62, -0.06, 0.02),
      new THREE.Vector3(0.92, 0.32, 0.03),
      new THREE.Vector3(0.96, 1.38, 0.01),
    ]);
    const g = new THREE.TubeGeometry(curve, 14, 0.2, 14, false);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const centerPt = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / 15);
      const u = THREE.MathUtils.clamp(ringIdx / 14, 0, 1);
      curve.getPointAt(u, centerPt);
      const dx = pos.getX(i) - centerPt.x;
      const dy = pos.getY(i) - centerPt.y;
      const dz = pos.getZ(i) - centerPt.z;
      const ang = Math.atan2(dz, dy + dx * 0.25);
      const rib = 1 + Math.cos(ang * 9) * 0.12;
      const taper = u < 0.16 ? 0.68 + u * 2.0 : u > 0.88 ? Math.max(0.25, 1 - (u - 0.88) * 4.5) : 1.0 + Math.sin(u * Math.PI) * 0.08;
      pos.setXYZ(i, centerPt.x + dx * rib * taper, centerPt.y + dy * rib * taper, centerPt.z + dz * rib * taper);
    }
    g.computeVertexNormals();
    return g;
  });

  // Shorter tighter upward-curving secondary arm variant
  const armGeoB = getGeo('cactus_saguaro_arm_b', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1, 0, 0),
      new THREE.Vector3(0.46, 0.02, -0.02),
      new THREE.Vector3(0.68, 0.42, -0.02),
      new THREE.Vector3(0.7, 1.04, 0),
    ]);
    const g = new THREE.TubeGeometry(curve, 12, 0.175, 12, false);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const centerPt = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / 13);
      const u = THREE.MathUtils.clamp(ringIdx / 12, 0, 1);
      curve.getPointAt(u, centerPt);
      const dx = pos.getX(i) - centerPt.x;
      const dy = pos.getY(i) - centerPt.y;
      const dz = pos.getZ(i) - centerPt.z;
      const ang = Math.atan2(dz, dy + dx * 0.25);
      const rib = 1 + Math.cos(ang * 8) * 0.11;
      const taper = u < 0.16 ? 0.7 + u * 1.85 : u > 0.86 ? Math.max(0.28, 1 - (u - 0.86) * 4.2) : 1.0;
      pos.setXYZ(i, centerPt.x + dx * rib * taper, centerPt.y + dy * rib * taper, centerPt.z + dz * rib * taper);
    }
    g.computeVertexNormals();
    return g;
  });

  const capGeo = getGeo('cactus_saguaro_cap_v2', () => {
    const g = new THREE.SphereGeometry(0.24, 12, 8);
    g.scale(1, 0.72, 1);
    return g;
  });
  const armCapGeo = getGeo('cactus_saguaro_armcap_v2', () => {
    const g = new THREE.SphereGeometry(0.175, 10, 7);
    g.scale(1, 0.76, 1);
    return g;
  });
  const petalGeo = getGeo('cactus_petal_geo', () => {
    const g = new THREE.ConeGeometry(0.06, 0.13, 5);
    g.rotateX(Math.PI * 0.42);
    return g;
  });
  const budCoreGeo = getGeo('cactus_bud_core', () => new THREE.SphereGeometry(0.05, 7, 6));

  const mainHeightScale = 0.88 + (seed % 5) * 0.1;
  const matPrimary = seed % 2 === 0 ? cactusMat : cactusDeepMat;
  const main = new THREE.Mesh(mainGeo, matPrimary);
  main.scale.set(1, mainHeightScale, 1);
  main.castShadow = true;
  main.receiveShadow = true;
  group.add(main);

  const crownY = 3.42 * mainHeightScale;
  const crownCap = new THREE.Mesh(capGeo, matPrimary);
  crownCap.position.set(0.02, crownY - 0.08, -0.02);
  crownCap.castShadow = true;
  group.add(crownCap);

  // Varied 2 to 4 asymmetrical arms at natural desert heights and radial bearings
  const armCount = 2 + (seed % 3);
  for (let a = 0; a < armCount; a++) {
    const armPivot = new THREE.Group();
    const useShort = a >= 2 || (seed + a) % 3 === 0;
    const armY = (1.1 + a * 0.48 + ((seed + a) % 3) * 0.14) * mainHeightScale;
    const armYaw = a * 2.18 + (seed % 7) * 0.48;
    const armScale = 0.78 + ((seed + a * 2) % 4) * 0.1;
    armPivot.position.set(0.04, Math.min(armY, crownY - 0.85), 0);
    armPivot.rotation.y = armYaw;
    armPivot.scale.setScalar(armScale);

    const arm = new THREE.Mesh(useShort ? armGeoB : armGeoA, a % 2 === 0 ? cactusMat : cactusDeepMat);
    arm.castShadow = true;
    arm.receiveShadow = true;
    armPivot.add(arm);

    const armCap = new THREE.Mesh(armCapGeo, a % 2 === 0 ? cactusMat : cactusDeepMat);
    armCap.position.set(useShort ? 0.7 : 0.96, useShort ? 1.04 : 1.38, 0);
    armCap.scale.setScalar(useShort ? 0.88 : 1.0);
    armCap.castShadow = true;
    armPivot.add(armCap);
    group.add(armPivot);
  }

  // Subtle creamy saguaro crown blossom on selected mature specimens
  if (seed % 3 === 0) {
    const flower = new THREE.Group();
    flower.position.set(0.04, crownY + 0.04, -0.01);
    flower.add(new THREE.Mesh(budCoreGeo, bloomCenterMat));
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, bloomMat);
      petal.position.set(Math.cos(pa) * 0.055, 0.02, Math.sin(pa) * 0.055);
      petal.rotation.y = -pa + Math.PI / 2;
      flower.add(petal);
    }
    group.add(flower);
  }

  // Ground ambient occlusion contact skirt
  const aoDisc = new THREE.Mesh(buildContactDiscGeo(), getGroundAoMat());
  aoDisc.position.y = 0.03;
  aoDisc.scale.setScalar(0.95);
  group.add(aoDisc);

  group.scale.setScalar(scale);
  group.rotation.y = seed * 2.17;
  return group;
}

/**
 * Builds a single merged BufferGeometry for a dense spiky Joshua Tree bayonet-leaf rosette cluster.
 */
function getJoshuaRosetteGeos(): { liveGeo: THREE.BufferGeometry; drySkirtGeo: THREE.BufferGeometry } {
  const liveGeo = getGeo('joshua_rosette_live', () => {
    const positions: number[] = [];
    const indices: number[] = [];
    let vBase = 0;

    // 26 stiff tapered dagger-shaped yucca leaves radiating from a branch tip in 3 concentric tiers
    const tiers = [
      { count: 6, elev: 1.15, len: 0.44, width: 0.045, yOff: 0.06 },
      { count: 10, elev: 0.52, len: 0.54, width: 0.052, yOff: 0.02 },
      { count: 10, elev: -0.05, len: 0.5, width: 0.048, yOff: -0.04 },
    ];

    const tip = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();

    tiers.forEach((tier, tIdx) => {
      for (let i = 0; i < tier.count; i++) {
        const yaw = (i / tier.count) * Math.PI * 2 + tIdx * 0.42;
        const elev = tier.elev + ((i % 2) - 0.5) * 0.16;
        const cosE = Math.cos(elev);
        dir.set(Math.cos(yaw) * cosE, Math.sin(elev), Math.sin(yaw) * cosE).normalize();
        side.crossVectors(dir, up);
        if (side.lengthSq() < 0.001) side.set(1, 0, 0);
        side.normalize();

        const len = tier.len * (0.88 + (i % 3) * 0.11);
        const hw = tier.width * 0.5;
        const bx = dir.x * 0.05;
        const by = tier.yOff + dir.y * 0.05;
        const bz = dir.z * 0.05;

        mid.set(bx + dir.x * len * 0.52, by + dir.y * len * 0.52 + 0.03, bz + dir.z * len * 0.52);
        tip.set(bx + dir.x * len, by + dir.y * len, bz + dir.z * len);

        // 5-vertex faceted tapered dagger leaf (base L/R, mid L/R, sharp tip)
        positions.push(
          bx + side.x * hw, by + side.y * hw, bz + side.z * hw,
          bx - side.x * hw, by - side.y * hw, bz - side.z * hw,
          mid.x + side.x * hw * 0.62, mid.y + side.y * hw * 0.62, mid.z + side.z * hw * 0.62,
          mid.x - side.x * hw * 0.62, mid.y - side.y * hw * 0.62, mid.z - side.z * hw * 0.62,
          tip.x, tip.y, tip.z,
        );
        indices.push(
          vBase, vBase + 1, vBase + 2,
          vBase + 1, vBase + 3, vBase + 2,
          vBase + 2, vBase + 3, vBase + 4,
        );
        vBase += 5;
      }
    });

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  });

  // Dried tan-brown hanging thatch collar directly beneath each live green rosette (classic Joshua Tree silhouette!)
  const drySkirtGeo = getGeo('joshua_rosette_dry_skirt', () => {
    const positions: number[] = [];
    const indices: number[] = [];
    let vBase = 0;
    const count = 11;
    for (let i = 0; i < count; i++) {
      const yaw = (i / count) * Math.PI * 2 + 0.2;
      const cx = Math.cos(yaw);
      const cz = Math.sin(yaw);
      const sx = -cz * 0.048;
      const sz = cx * 0.048;
      const len = 0.34 + (i % 3) * 0.07;
      positions.push(
        cx * 0.07 + sx, -0.05, cz * 0.07 + sz,
        cx * 0.07 - sx, -0.05, cz * 0.07 - sz,
        cx * (0.19 + (i % 2) * 0.04), -0.06 - len, cz * (0.19 + (i % 2) * 0.04),
      );
      indices.push(vBase, vBase + 1, vBase + 2);
      vBase += 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  });

  return { liveGeo, drySkirtGeo };
}

function buildTaperedBranchGeo(key: string, points: THREE.Vector3[], baseR: number, tipR: number): THREE.BufferGeometry {
  return getGeo(key, () => {
    const curve = new THREE.CatmullRomCurve3(points);
    const segs = 12;
    const radSegs = 8;
    const g = new THREE.TubeGeometry(curve, segs, 1.0, radSegs, false);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const center = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / (radSegs + 1));
      const u = THREE.MathUtils.clamp(ring / segs, 0, 1);
      curve.getPointAt(u, center);
      const dx = pos.getX(i) - center.x;
      const dy = pos.getY(i) - center.y;
      const dz = pos.getZ(i) - center.z;
      const rootFlare = u < 0.14 ? 1 + (0.14 - u) * 2.2 : 1.0;
      const gnarled = 1 + Math.sin(u * Math.PI * 6 + i * 0.35) * 0.08;
      const r = THREE.MathUtils.lerp(baseR, tipR, u) * rootFlare * gnarled;
      pos.setXYZ(i, center.x + dx * r, center.y + dy * r, center.z + dz * r);
    }
    g.computeVertexNormals();
    return g;
  });
}

/**
 * Iconic Semi-Arid Joshua Tree (Yucca brevifolia):
 * Coarse fibrous gnarled trunk splitting into irregular crooked desert forks,
 * capped with spiky olive/sage bayonet rosette clusters and dried thatch leaf skirts.
 */
export function createJoshuaTree(scale = 1, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const barkMaps = getJoshuaBarkTextures();

  const barkMat = getMat('joshua_bark_pbr', () =>
    new THREE.MeshStandardMaterial({
      color: 0xc2b29b,
      map: barkMaps?.map ?? null,
      bumpMap: barkMaps?.bumpMap ?? null,
      bumpScale: 0.16,
      roughness: 0.94,
      metalness: 0.01,
      envMapIntensity: 0.4,
    }),
  );
  const oliveLeafMat = getMat('joshua_leaf_olive', () =>
    new THREE.MeshStandardMaterial({
      color: 0x5c6e3b,
      roughness: 0.82,
      metalness: 0.01,
      side: THREE.DoubleSide,
      envMapIntensity: 0.42,
    }),
  );
  const mutedGreenLeafMat = getMat('joshua_leaf_muted', () =>
    new THREE.MeshStandardMaterial({
      color: 0x6b7c47,
      roughness: 0.8,
      metalness: 0.01,
      side: THREE.DoubleSide,
      envMapIntensity: 0.42,
    }),
  );
  const drySkirtMat = getMat('joshua_dry_skirt_mat', () =>
    new THREE.MeshStandardMaterial({
      color: 0x9b825d,
      roughness: 0.94,
      metalness: 0.01,
      side: THREE.DoubleSide,
      envMapIntensity: 0.35,
    }),
  );

  const { liveGeo, drySkirtGeo } = getJoshuaRosetteGeos();
  const variant = Math.abs(seed) % 3;

  // Define 3 authentic gnarled multi-branch desert silhouettes (never tropical or symmetrical!)
  const branchSets: Array<Array<{ pts: THREE.Vector3[]; r0: number; r1: number; tipScale?: number }>> = [
    // Variant 0: Tall classic Mojave branching Joshua tree (5 spiny rosette tips)
    [
      { pts: [new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0.08, 1.05, 0.04), new THREE.Vector3(-0.05, 2.05, -0.03), new THREE.Vector3(0.14, 2.95, 0.06)], r0: 0.23, r1: 0.13 },
      { pts: [new THREE.Vector3(-0.02, 1.75, -0.02), new THREE.Vector3(0.68, 2.15, 0.25), new THREE.Vector3(1.12, 2.88, 0.36)], r0: 0.15, r1: 0.1, tipScale: 1.05 },
      { pts: [new THREE.Vector3(-0.04, 1.98, -0.02), new THREE.Vector3(-0.74, 2.38, -0.22), new THREE.Vector3(-1.08, 3.16, -0.18)], r0: 0.14, r1: 0.1, tipScale: 1.02 },
      { pts: [new THREE.Vector3(0.64, 2.14, 0.24), new THREE.Vector3(0.86, 2.55, -0.34), new THREE.Vector3(0.96, 3.24, -0.52)], r0: 0.11, r1: 0.085, tipScale: 0.9 },
      { pts: [new THREE.Vector3(0.08, 2.75, 0.05), new THREE.Vector3(-0.24, 3.45, 0.44), new THREE.Vector3(-0.22, 4.02, 0.56)], r0: 0.115, r1: 0.088, tipScale: 0.96 },
      { pts: [new THREE.Vector3(0.14, 2.92, 0.06), new THREE.Vector3(0.45, 3.58, 0.08), new THREE.Vector3(0.56, 4.22, 0.14)], r0: 0.115, r1: 0.085, tipScale: 1.0 },
    ],
    // Variant 1: Wide low-forking desert veteran Joshua tree (6 crowns)
    [
      { pts: [new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(-0.06, 0.82, 0.05), new THREE.Vector3(0.04, 1.58, -0.02)], r0: 0.25, r1: 0.16 },
      { pts: [new THREE.Vector3(0.02, 1.48, 0), new THREE.Vector3(0.82, 1.88, 0.12), new THREE.Vector3(1.24, 2.66, 0.24)], r0: 0.15, r1: 0.1, tipScale: 1.04 },
      { pts: [new THREE.Vector3(0.02, 1.48, 0), new THREE.Vector3(-0.68, 1.98, 0.46), new THREE.Vector3(-1.02, 2.78, 0.64)], r0: 0.15, r1: 0.1, tipScale: 0.98 },
      { pts: [new THREE.Vector3(0.03, 1.54, -0.02), new THREE.Vector3(-0.22, 2.28, -0.78), new THREE.Vector3(-0.34, 3.18, -0.96)], r0: 0.14, r1: 0.095, tipScale: 1.02 },
      { pts: [new THREE.Vector3(0.8, 1.86, 0.12), new THREE.Vector3(0.52, 2.68, -0.28), new THREE.Vector3(0.48, 3.52, -0.36)], r0: 0.115, r1: 0.085, tipScale: 0.95 },
      { pts: [new THREE.Vector3(-0.66, 1.96, 0.45), new THREE.Vector3(-0.36, 2.74, 0.18), new THREE.Vector3(-0.26, 3.44, 0.12)], r0: 0.11, r1: 0.085, tipScale: 0.92 },
    ],
    // Variant 2: Leaning wind-sculpted slender Joshua tree (4 crowns)
    [
      { pts: [new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0.16, 1.1, -0.05), new THREE.Vector3(0.32, 2.22, 0.08)], r0: 0.21, r1: 0.13 },
      { pts: [new THREE.Vector3(0.28, 2.08, 0.06), new THREE.Vector3(0.95, 2.62, 0.24), new THREE.Vector3(1.16, 3.42, 0.34)], r0: 0.13, r1: 0.09, tipScale: 1.02 },
      { pts: [new THREE.Vector3(0.28, 2.08, 0.06), new THREE.Vector3(-0.38, 2.64, -0.18), new THREE.Vector3(-0.62, 3.54, -0.22)], r0: 0.13, r1: 0.09, tipScale: 1.05 },
      { pts: [new THREE.Vector3(0.2, 1.56, 0.0), new THREE.Vector3(-0.46, 1.92, 0.54), new THREE.Vector3(-0.68, 2.66, 0.72)], r0: 0.12, r1: 0.085, tipScale: 0.9 },
      { pts: [new THREE.Vector3(0.32, 2.2, 0.08), new THREE.Vector3(0.26, 3.12, -0.12), new THREE.Vector3(0.32, 3.92, -0.06)], r0: 0.115, r1: 0.085, tipScale: 0.96 },
    ],
  ];

  const limbs = branchSets[variant];
  const leafMat = seed % 2 === 0 ? oliveLeafMat : mutedGreenLeafMat;
  const upAxis = new THREE.Vector3(0, 1, 0);
  const tipDir = new THREE.Vector3();

  limbs.forEach((limb, idx) => {
    const geo = buildTaperedBranchGeo(`joshua_v${variant}_b${idx}`, limb.pts, limb.r0, limb.r1);
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Every forked limb (idx > 0) terminates in a dense spiky rosette crown + dry tan skirt
    if (idx > 0) {
      const tipPos = limb.pts[limb.pts.length - 1];
      const prevPos = limb.pts[limb.pts.length - 2];
      tipDir.subVectors(tipPos, prevPos).normalize();

      const crown = new THREE.Group();
      crown.position.copy(tipPos);
      crown.quaternion.setFromUnitVectors(upAxis, tipDir);
      crown.rotateY(idx * 1.3 + seed * 0.7);
      crown.scale.setScalar(limb.tipScale ?? 1.0);

      const live = new THREE.Mesh(liveGeo, idx % 2 === 0 ? leafMat : oliveLeafMat);
      live.castShadow = true;
      live.receiveShadow = true;
      crown.add(live);

      const skirt = new THREE.Mesh(drySkirtGeo, drySkirtMat);
      crown.add(skirt);

      group.add(crown);
    }
  });

  // Ground ambient occlusion contact skirt
  const aoDisc = new THREE.Mesh(buildContactDiscGeo(), getGroundAoMat());
  aoDisc.position.y = 0.03;
  aoDisc.scale.setScalar(1.35);
  group.add(aoDisc);

  group.scale.setScalar(scale);
  group.rotation.y = seed * 1.93;
  return group;
}

/**
 * Builds shared sculpted fleshy Desert Agave rosette geometries (outer arching blades + inner upright heart).
 */
function getAgaveGeos(): { outerGeo: THREE.BufferGeometry; innerGeo: THREE.BufferGeometry } {
  const buildRingGeo = (
    key: string,
    rings: Array<{ count: number; pitch: number; len: number; width: number; curl: number; yOff: number }>,
  ): THREE.BufferGeometry =>
    getGeo(key, () => {
      const positions: number[] = [];
      const indices: number[] = [];
      let vCursor = 0;

      rings.forEach((ring, rIdx) => {
        for (let i = 0; i < ring.count; i++) {
          const yaw = (i / ring.count) * Math.PI * 2 + rIdx * 0.48;
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          const sideX = -sinY;
          const sideZ = cosY;
          const len = ring.len * (0.9 + ((i + rIdx) % 3) * 0.09);
          const hwBase = ring.width * 0.5;
          const pitch = ring.pitch + ((i % 2) - 0.5) * 0.1;

          // 4 cross-sections along a cupped, fleshy, arching agave leaf -> sharp tapered point
          const steps = [0.0, 0.36, 0.72, 1.0];
          const wMults = [0.78, 1.0, 0.56, 0.0];
          const thicks = [0.055, 0.042, 0.022, 0.0];

          const rowStarts: number[] = [];
          for (let s = 0; s < steps.length; s++) {
            const u = steps[s];
            const dist = u * len;
            const horiz = Math.cos(pitch) * dist;
            const vert = ring.yOff + Math.sin(pitch) * dist - ring.curl * u * u * len;
            const cx = cosY * horiz;
            const cz = sinY * horiz;

            rowStarts.push(vCursor);
            if (s === steps.length - 1) {
              // Sharp pointed terminal spine tip
              positions.push(cx, vert, cz);
              vCursor += 1;
            } else {
              const hw = hwBase * wMults[s];
              const cup = thicks[s];
              // Left margin, recessed center-top, right margin, fleshy keel underside
              positions.push(
                cx + sideX * hw, vert + cup * 0.45, cz + sideZ * hw,
                cx, vert - cup * 0.15, cz,
                cx - sideX * hw, vert + cup * 0.45, cz - sideZ * hw,
                cx, vert - cup, cz,
              );
              vCursor += 4;
            }
          }

          // Stitch cross-sections into solid thick 3D succulent blade
          for (let s = 0; s < 2; s++) {
            const a = rowStarts[s];
            const b = rowStarts[s + 1];
            // Upper cupped surface
            indices.push(a, b, a + 1, a + 1, b, b + 1);
            indices.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
            // Lower fleshy keeled surface
            indices.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
            indices.push(a + 3, b + 3, a, a, b + 3, b);
          }
          // Taper final ring to sharp tip
          const lastRing = rowStarts[2];
          const tipIdx = rowStarts[3];
          indices.push(
            lastRing, tipIdx, lastRing + 1,
            lastRing + 1, tipIdx, lastRing + 2,
            lastRing + 2, tipIdx, lastRing + 3,
            lastRing + 3, tipIdx, lastRing,
          );
        }
      });

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    });

  const outerGeo = buildRingGeo('agave_rosette_outer', [
    { count: 9, pitch: 0.34, len: 0.92, width: 0.22, curl: 0.2, yOff: 0.06 },
    { count: 8, pitch: 0.66, len: 0.84, width: 0.2, curl: 0.15, yOff: 0.09 },
  ]);
  const innerGeo = buildRingGeo('agave_rosette_inner', [
    { count: 6, pitch: 1.04, len: 0.66, width: 0.15, curl: 0.07, yOff: 0.1 },
    { count: 3, pitch: 1.38, len: 0.48, width: 0.1, curl: 0.02, yOff: 0.12 },
  ]);

  return { outerGeo, innerGeo };
}

/**
 * Desert Agave Rosette (Agave americana / deserti):
 * Thick fleshy lance-shaped blue-green & sage-green succulent blades radiating from center.
 */
export function createAgavePlant(scale = 1, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const { outerGeo, innerGeo } = getAgaveGeos();

  const outerMat = getMat(seed % 2 === 0 ? 'agave_blue_green' : 'agave_sage_green', () =>
    new THREE.MeshStandardMaterial({
      color: seed % 2 === 0 ? 0x5c7c73 : 0x677e62,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.48,
    }),
  );
  const innerMat = getMat('agave_heart_pale', () =>
    new THREE.MeshStandardMaterial({
      color: 0x7a9685,
      roughness: 0.68,
      metalness: 0.02,
      envMapIntensity: 0.48,
    }),
  );

  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.castShadow = true;
  outer.receiveShadow = true;
  group.add(outer);

  const inner = new THREE.Mesh(innerGeo, innerMat);
  inner.castShadow = true;
  inner.receiveShadow = true;
  group.add(inner);

  const aoDisc = new THREE.Mesh(buildContactDiscGeo(), getGroundAoMat());
  aoDisc.position.y = 0.025;
  aoDisc.scale.setScalar(0.88);
  group.add(aoDisc);

  group.scale.setScalar(scale);
  group.rotation.y = seed * 1.71;
  return group;
}

export function createOasisPalm(scale = 1, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = getMat('palm_trunk_pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0x7c5e3c, roughness: 0.92, metalness: 0.01 }),
  );
  const trunkRingMat = getMat('palm_ring_pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0x61472c, roughness: 0.94, metalness: 0.01 }),
  );
  const frondMatLight = getMat('palm_frond_light', () =>
    new THREE.MeshStandardMaterial({
      color: 0x4c823b,
      roughness: 0.74,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const frondMatDeep = getMat('palm_frond_deep', () =>
    new THREE.MeshStandardMaterial({
      color: 0x36662c,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const dateMat = getMat('palm_date_pbr', () =>
    new THREE.MeshStandardMaterial({ color: 0x8f4e1d, roughness: 0.62, metalness: 0.04 }),
  );

  // Curved tapered ringed oasis date-palm trunk
  const trunkGeo = getGeo('palm_trunk_ringed', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3(0.32, 1.35, 0.12),
      new THREE.Vector3(0.46, 2.85, 0.16),
      new THREE.Vector3(0.24, 4.45, 0.08),
    ]);
    const g = new THREE.TubeGeometry(curve, 18, 0.22, 10, false);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const centerPt = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / 11);
      const u = THREE.MathUtils.clamp(ringIdx / 18, 0, 1);
      curve.getPointAt(u, centerPt);
      const dx = pos.getX(i) - centerPt.x;
      const dy = pos.getY(i) - centerPt.y;
      const dz = pos.getZ(i) - centerPt.z;
      // Flared root collar at base, smooth taper upward + fibrous leaf-scar ridges
      const flare = u < 0.15 ? 1.48 - u * 3.1 : 1.0;
      const taper = THREE.MathUtils.lerp(1.12, 0.66, u) * flare;
      const scarRidge = 1 + Math.sin(u * Math.PI * 16) * 0.075;
      pos.setXYZ(
        i,
        centerPt.x + dx * taper * scarRidge,
        centerPt.y + dy * taper * scarRidge,
        centerPt.z + dz * taper * scarRidge,
      );
    }
    g.computeVertexNormals();
    return g;
  });

  // Arched feathered palm frond blade (sculpted drooping V-folded rachis + serrated leaflet silhouette)
  const frondBladeGeo = getGeo('palm_frond_feathered', () => {
    const segs = 9;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = u * 2.45;
      // Graceful arch rising then drooping naturally at tip
      const y = Math.sin(u * Math.PI * 0.86) * 0.56 - u * u * 0.58;
      // Leaflets widen smoothly then taper to a fine pointed frond tip with subtle feather serration
      const env = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const notch = i > 0 && i < segs ? (i % 2 === 0 ? 1.0 : 0.76) : 1.0;
      const hw = env * 0.44 * notch;
      const droop = hw * 0.42;

      positions.push(x, y - droop, -hw); // left leaflet tip
      positions.push(x, y + 0.03, 0); // raised central rachis rib
      positions.push(x, y - droop, hw); // right leaflet tip
    }

    for (let i = 0; i < segs; i++) {
      const r0 = i * 3;
      const r1 = (i + 1) * 3;
      indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
      indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  });

  const crownBulbGeo = getGeo('palm_crown_bulb', () => new THREE.SphereGeometry(0.24, 9, 7));
  const dateClusterGeo = getGeo('palm_date_cluster', () => {
    const g = new THREE.SphereGeometry(0.11, 7, 6);
    g.scale(0.95, 1.35, 0.95);
    return g;
  });

  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const crownTop = new THREE.Vector3(0.24, 4.42, 0.08);
  const crownBulb = new THREE.Mesh(crownBulbGeo, trunkRingMat);
  crownBulb.position.copy(crownTop);
  crownBulb.scale.set(1.0, 0.82, 1.0);
  group.add(crownBulb);

  // Date fruit clusters hanging beneath the palm crown
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + 0.4;
    const cluster = new THREE.Mesh(dateClusterGeo, dateMat);
    cluster.position.set(crownTop.x + Math.cos(a) * 0.22, crownTop.y - 0.24, crownTop.z + Math.sin(a) * 0.22);
    group.add(cluster);
  }

  // Lush 2-tier palm canopy (6 outer arching fronds + 4 upper sunlit young fronds)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + seed * 0.4;
    const frond = new THREE.Mesh(frondBladeGeo, i % 2 === 0 ? frondMatDeep : frondMatLight);
    frond.position.copy(crownTop);
    frond.rotation.set(0.08 * Math.sin(i * 1.7), a, -0.14 - (i % 2) * 0.09);
    const lenVar = 0.92 + ((i + seed) % 3) * 0.1;
    frond.scale.set(lenVar, 1, 0.95 + (i % 2) * 0.12);
    frond.castShadow = true;
    group.add(frond);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.45 + seed * 0.4;
    const frond = new THREE.Mesh(frondBladeGeo, frondMatLight);
    frond.position.set(crownTop.x, crownTop.y + 0.08, crownTop.z);
    frond.rotation.set(0, a, 0.28 + (i % 2) * 0.08);
    frond.scale.set(0.76, 0.95, 0.85);
    frond.castShadow = true;
    group.add(frond);
  }

  group.scale.setScalar(scale);
  group.rotation.y = seed * 1.9;
  return group;
}

let cachedCoralBumpTex: THREE.CanvasTexture | null = null;

function getCoralPolypBumpTexture(): THREE.CanvasTexture {
  if (cachedCoralBumpTex) return cachedCoralBumpTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const x = ((i * 73.1) % 1) * size;
    const y = ((i * 39.7) % 1) * size;
    const r = 2 + ((i * 19.3) % 5.5);
    ctx.fillStyle = i % 2 === 0 ? '#d8d8d8' : '#3a3a3a';
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedCoralBumpTex = tex;
  return tex;
}

export function createCoralCluster(scale = 1, colorHex = 0xf46078, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const polypBump = getCoralPolypBumpTexture();

  // Natural oceanic coral tone (avoiding artificial neon saturation)
  const coralColor = new THREE.Color(colorHex).lerp(new THREE.Color(0xc48c78), 0.22);
  const tipColor = coralColor.clone().lerp(new THREE.Color(0xf5e8d8), 0.55);

  const coralMat = getMat(`coral_pbr_${colorHex}`, () =>
    new THREE.MeshStandardMaterial({
      color: coralColor,
      bumpMap: polypBump,
      bumpScale: 0.08,
      roughness: 0.72,
      metalness: 0.03,
    }),
  );
  const tipMat = getMat(`coral_tip_${colorHex}`, () =>
    new THREE.MeshStandardMaterial({
      color: tipColor,
      bumpMap: polypBump,
      bumpScale: 0.05,
      roughness: 0.64,
      metalness: 0.03,
    }),
  );
  const baseMat = getMat('coral_base_mat', () =>
    new THREE.MeshStandardMaterial({
      color: 0x4e6268,
      bumpMap: polypBump,
      bumpScale: 0.14,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  // Encrusted calcareous reef limestone base rock
  const rockGeo = getGeo('coral_rock_geo', () => new THREE.IcosahedronGeometry(0.82, 1));
  const rock = new THREE.Mesh(rockGeo, baseMat);
  rock.scale.set(1.28, 0.46, 1.12);
  rock.position.y = 0.22;
  rock.castShadow = true;
  rock.receiveShadow = true;
  group.add(rock);

  const archetype = seed % 3;

  if (archetype === 0) {
    // 1. Staghorn Branching Coral (bifurcating antler-like coral colony with pale growing tips)
    const mainBranchGeo = getGeo('coral_stag_main', () => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.08, 0.28, 0),
        new THREE.Vector3(0.32, 0.78, 0.06),
        new THREE.Vector3(0.58, 1.32, -0.04),
        new THREE.Vector3(0.76, 1.62, 0.02),
      ]);
      return new THREE.TubeGeometry(c, 8, 0.082, 6, false);
    });
    const subBranchGeo = getGeo('coral_stag_sub', () => {
      const c = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0.32, 0.78, 0.06),
        new THREE.Vector3(0.52, 1.02, 0.28),
        new THREE.Vector3(0.68, 1.38, 0.36),
      );
      return new THREE.TubeGeometry(c, 6, 0.056, 5, false);
    });
    const tipGeo = getGeo('coral_stag_tip', () => new THREE.SphereGeometry(0.068, 6, 5));

    for (let i = 0; i < 6; i++) {
      const yaw = (i / 6) * Math.PI * 2 + seed * 0.7;
      const bScale = 0.78 + (i % 3) * 0.16;
      const limb = new THREE.Group();
      limb.rotation.y = yaw;
      limb.scale.setScalar(bScale);

      const mBranch = new THREE.Mesh(mainBranchGeo, coralMat);
      mBranch.castShadow = true;
      mBranch.receiveShadow = true;
      limb.add(mBranch);

      const sBranch = new THREE.Mesh(subBranchGeo, coralMat);
      sBranch.castShadow = true;
      limb.add(sBranch);

      const t1 = new THREE.Mesh(tipGeo, tipMat);
      t1.position.set(0.76, 1.63, 0.02);
      limb.add(t1);

      const t2 = new THREE.Mesh(tipGeo, tipMat);
      t2.scale.setScalar(0.8);
      t2.position.set(0.68, 1.39, 0.36);
      limb.add(t2);

      group.add(limb);
    }
  } else if (archetype === 1) {
    // 2. Terraced Table / Plate Coral (Acropora layered horizontal shelves)
    const stalkGeo = getGeo('coral_table_stalk', () => new THREE.CylinderGeometry(0.18, 0.28, 0.52, 8));
    const plateGeo = getGeo('coral_table_plate', () => {
      const g = new THREE.CylinderGeometry(0.88, 0.42, 0.14, 14, 2);
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const pz = pos.getZ(i);
        const ang = Math.atan2(pz, px);
        const rad = Math.hypot(px, pz);
        const ruffle = 1.0 + 0.14 * Math.sin(ang * 5.0) + 0.08 * Math.cos(ang * 8.0);
        const cup = rad * rad * 0.12;
        pos.setXYZ(i, px * ruffle, py + cup, pz * ruffle);
      }
      g.computeVertexNormals();
      return g;
    });

    const tiers = [
      { x: 0, y: 0.62, z: 0, s: 1.05, rot: seed },
      { x: 0.45, y: 0.92, z: 0.28, s: 0.74, rot: seed + 1.4 },
      { x: -0.42, y: 0.78, z: -0.32, s: 0.66, rot: seed + 2.6 },
    ];
    tiers.forEach((tier) => {
      const stalk = new THREE.Mesh(stalkGeo, baseMat);
      stalk.position.set(tier.x, tier.y - 0.22, tier.z);
      stalk.scale.setScalar(tier.s * 0.7);
      group.add(stalk);

      const plate = new THREE.Mesh(plateGeo, coralMat);
      plate.position.set(tier.x, tier.y, tier.z);
      plate.rotation.y = tier.rot;
      plate.scale.setScalar(tier.s);
      plate.castShadow = true;
      plate.receiveShadow = true;
      group.add(plate);
    });
  } else {
    // 3. Brain Coral Dome + Clustered Tubular Reef Sponges
    const brainGeo = getGeo('coral_brain_dome', () => new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62));
    const brain = new THREE.Mesh(brainGeo, coralMat);
    brain.scale.set(1.15, 0.85, 1.05);
    brain.position.set(-0.18, 0.34, 0.08);
    brain.castShadow = true;
    brain.receiveShadow = true;
    group.add(brain);

    const tubeGeo = getGeo('coral_sponge_tube', () => new THREE.CylinderGeometry(0.11, 0.14, 0.88, 9, 1, true));
    const rimGeo = getGeo('coral_sponge_rim', () => new THREE.TorusGeometry(0.105, 0.026, 6, 10));
    const tubeSpecs = [
      { x: 0.42, z: -0.15, h: 1.08, rx: 0.12, rz: -0.18 },
      { x: 0.56, z: 0.14, h: 0.84, rx: -0.14, rz: -0.22 },
      { x: 0.26, z: 0.34, h: 0.72, rx: 0.18, rz: -0.08 },
    ];
    tubeSpecs.forEach((ts) => {
      const tube = new THREE.Mesh(tubeGeo, tipMat);
      tube.position.set(ts.x, 0.28 + ts.h * 0.38, ts.z);
      tube.scale.set(1, ts.h, 1);
      tube.rotation.set(ts.rx, 0, ts.rz);
      tube.castShadow = true;
      group.add(tube);

      const rim = new THREE.Mesh(rimGeo, coralMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(ts.x - ts.rz * 0.36, 0.28 + ts.h * 0.82, ts.z + ts.rx * 0.36);
      group.add(rim);
    });
  }

  group.scale.setScalar(scale);
  group.rotation.y = seed * 1.1;
  return group;
}

export function createKelpCluster(scale = 1, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const stipeMat = getMat('kelp_stipe_mat', () =>
    new THREE.MeshStandardMaterial({ color: 0x165e40, roughness: 0.54, metalness: 0.04 }),
  );
  const bladeDark = getMat('kelp_dark', () =>
    new THREE.MeshStandardMaterial({
      color: 0x1d7550,
      roughness: 0.42,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const bladeBright = getMat('kelp_bright', () =>
    new THREE.MeshStandardMaterial({
      color: 0x2f9b6c,
      roughness: 0.36,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );
  const holdfastMat = getMat('kelp_holdfast', () =>
    new THREE.MeshStandardMaterial({ color: 0x3b4d46, roughness: 0.9, metalness: 0.02 }),
  );

  const strandGeo = getGeo('kelp_strand', () => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, 0, 0),
      new THREE.Vector3(0.24, 0.92, 0.14),
      new THREE.Vector3(0.12, 1.85, -0.16),
      new THREE.Vector3(0.32, 2.75, 0.12),
      new THREE.Vector3(0.22, 3.45, -0.06),
    ]);
    return new THREE.TubeGeometry(c, 12, 0.044, 6, false);
  });

  // Sculpted undulating organic kelp leaf ribbon
  const bladeGeo = getGeo('kelp_leaf_ribbon', () => {
    const g = new THREE.PlaneGeometry(0.28, 0.72, 2, 6);
    g.translate(0.14, 0.32, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const t = THREE.MathUtils.clamp(py / 0.72, 0, 1);
      const widthTaper = Math.sin(t * Math.PI) * 1.1;
      const ruffleZ = Math.sin(t * Math.PI * 3.0) * 0.065;
      pos.setXYZ(i, px * widthTaper + Math.sin(t * 2.5) * 0.06, py, ruffleZ);
    }
    g.computeVertexNormals();
    return g;
  });

  const bladderGeo = getGeo('kelp_bladder_geo', () => new THREE.SphereGeometry(0.048, 6, 5));
  const holdfastGeo = getGeo('kelp_holdfast_geo', () => new THREE.DodecahedronGeometry(0.36, 0));

  const holdfast = new THREE.Mesh(holdfastGeo, holdfastMat);
  holdfast.scale.set(1.2, 0.45, 1.15);
  holdfast.position.y = 0.1;
  group.add(holdfast);

  for (let i = 0; i < 4; i++) {
    const stalkGroup = new THREE.Group();
    const angle = (i / 4) * Math.PI * 2 + seed * 0.85;
    const hScale = 0.8 + (i % 3) * 0.18;
    stalkGroup.rotation.y = angle;
    stalkGroup.scale.set(1, hScale, 1);

    const strand = new THREE.Mesh(strandGeo, stipeMat);
    strand.castShadow = true;
    stalkGroup.add(strand);

    // Attach ruffled buoyant kelp blades & air bladders along the stipe
    for (let b = 0; b < 5; b++) {
      const frac = 0.2 + b * 0.17;
      const by = frac * 3.35;
      const bx = 0.14 + Math.sin(frac * Math.PI * 2) * 0.12;
      const blade = new THREE.Mesh(bladeGeo, (i + b) % 2 === 0 ? bladeDark : bladeBright);
      blade.position.set(bx, by, 0);
      blade.rotation.set(0.2, b * 1.65, -0.45 - (b % 2) * 0.25);
      blade.scale.setScalar(0.85 + (1 - frac) * 0.4);
      stalkGroup.add(blade);

      if (b % 2 === 0) {
        const bladder = new THREE.Mesh(bladderGeo, bladeBright);
        bladder.position.set(bx + 0.04, by + 0.02, 0);
        stalkGroup.add(bladder);
      }
    }
    group.add(stalkGroup);
  }

  group.scale.setScalar(scale);
  return group;
}

export function createMushroomCluster(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const stemMat = getMat('mush_stem', () => new THREE.MeshStandardMaterial({ color: 0xefe6d5, roughness: 0.78, metalness: 0.02 }));
  const capMat = getMat('mush_cap', () => new THREE.MeshStandardMaterial({ color: 0xd97736, roughness: 0.38, metalness: 0.06 }));

  const stemGeo = getGeo('mush_stem_geo', () => new THREE.CylinderGeometry(0.08, 0.13, 0.48, 6));
  const capGeo = getGeo('mush_cap_geo', () => {
    const capProfile = [
      new THREE.Vector2(0.01, 0.32),
      new THREE.Vector2(0.24, 0.28),
      new THREE.Vector2(0.42, 0.12),
      new THREE.Vector2(0.38, 0.0),
    ];
    return new THREE.LatheGeometry(capProfile, 8);
  });

  const offsets: Array<[number, number, number]> = [
    [0, 0, 1.0],
    [0.42, 0.22, 0.68],
  ];
  offsets.forEach(([ox, oz, s]) => {
    const m = new THREE.Group();
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 0.24;
    m.add(stem);

    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.44;
    m.add(cap);

    m.position.set(ox, 0, oz);
    m.scale.setScalar(s);
    group.add(m);
  });

  group.scale.setScalar(scale);
  return group;
}

export function createRockOutcrop(scale = 1, colorHex = 0x6f7579, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const mainMat = getMat(`rock_main_${colorHex}`, () => new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9, metalness: 0.04 }));
  const accentMat = getMat(`rock_accent_${colorHex}`, () =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex).offsetHSL(0, 0, -0.09),
      roughness: 0.65,
      metalness: 0.08,
    }),
  );
  const rockGeo = getGeo('rock_dodeca', () => new THREE.DodecahedronGeometry(1.0, 0));

  const main = new THREE.Mesh(rockGeo, mainMat);
  main.scale.set(1.3, 0.72, 1.0);
  main.position.y = 0.42;
  group.add(main);

  const side1 = new THREE.Mesh(rockGeo, accentMat);
  side1.scale.setScalar(0.62);
  side1.position.set(0.85, 0.28, 0.35);
  side1.rotation.set(0.3, seed, 0.4);
  group.add(side1);

  group.scale.setScalar(scale);
  group.rotation.y = seed * 1.5;
  return group;
}

export function createSunOrb(): THREE.Group {
  const group = new THREE.Group();
  const coreMat = getMat(
    'sun_core_mat',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xffe066,
        emissive: 0xffb703,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.1,
      }),
  );
  const haloMat = getMat(
    'sun_halo_mat',
    () =>
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
  );

  const core = new THREE.Mesh(getGeo('sun_core_geo', () => new THREE.SphereGeometry(1.5, 12, 10)), coreMat);
  group.add(core);
  const halo = new THREE.Mesh(getGeo('sun_halo_geo', () => new THREE.SphereGeometry(2.2, 10, 8)), haloMat);
  group.add(halo);
  return group;
}
