import * as THREE from 'three';
import { SceneId } from '../types/ecosystem';

/**
 * Lightweight, cached procedural CanvasTexture generators (256x256).
 * Cached per sceneId so switching biomes on phones & iPads is instant (< 5ms).
 */

const groundTextureCache = new Map<
  SceneId,
  { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }
>();

let cachedContactShadow: THREE.CanvasTexture | null = null;

export function createGroundTextures(
  sceneId: SceneId,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const existing = groundTextureCache.get(sceneId);
  if (existing) return existing;

  const size =
    sceneId === 'hutan' ||
    sceneId === 'laut' ||
    sceneId === 'gurun' ||
    sceneId === 'sawah' ||
    sceneId === 'pegunungan'
      ? 512
      : 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (sceneId === 'hutan') {
    // Physically accurate PBR sRGB forest floor albedo (rich moist loam & moss — never crushed to black under ACESFilmic)
    ctx.fillStyle = '#534330';
    ctx.fillRect(0, 0, size, size);

    // Organic moist soil, rich emerald/olive forest moss patches, and clay highlights
    const earthColors = [
      '#463827', // moist humus
      '#5d4b35', // warm forest loam
      '#6b573e', // sunlit sandy loam
      '#4d6e3a', // vibrant damp forest moss
      '#5c7d42', // olive canopy moss
      '#3e5c30', // shaded deep moss
      '#69533a', // warm clay earth
    ];
    for (let i = 0; i < 1550; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 4 + Math.random() * 22;
      ctx.fillStyle = earthColors[i % earthColors.length];
      ctx.globalAlpha = 0.28 + Math.random() * 0.24;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = i % 2 === 0 ? '#b4b4b4' : '#585858';
      bCtx.globalAlpha = 0.26;
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Scattered dried fallen leaves & organic forest litter
    const dryLeaves = ['#825d36', '#9a6f40', '#6d4e2d', '#a9804c', '#63783b'];
    for (let i = 0; i < 520; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rx = 2.5 + Math.random() * 5.8;
      const ry = 1.3 + Math.random() * 3.0;
      const rot = Math.random() * Math.PI;
      ctx.fillStyle = dryLeaves[i % dryLeaves.length];
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#c8c8c8';
      bCtx.globalAlpha = 0.24;
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx * 0.8, ry * 0.8, rot, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Tiny weathered forest twigs & pebbles
    ctx.strokeStyle = '#685139';
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 130; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 6 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2;
      ctx.lineWidth = 1 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  } else if (sceneId === 'laut') {
    // High-detail tropical calcareous coral sand seabed with natural current-carved ripples & shell fragments
    ctx.fillStyle = '#c4b898';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, size, size);

    // Soft multi-frequency ocean current sand ripples (seamless vertical & horizontal tiling)
    for (let y = 0; y < size; y += 3) {
      const wavePhase = (y / size) * Math.PI * 16;
      const ridge = 0.5 + 0.5 * Math.sin(wavePhase);
      ctx.strokeStyle = ridge > 0.52 ? 'rgba(232, 224, 198, 0.34)' : 'rgba(132, 126, 102, 0.24)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const dy = Math.sin((x / size) * Math.PI * 4 + y * 0.035) * 6 + Math.cos((x / size) * Math.PI * 8) * 2.2;
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();

      const bumpLum = Math.round(74 + ridge * 132);
      bCtx.strokeStyle = `rgb(${bumpLum},${bumpLum},${bumpLum})`;
      bCtx.lineWidth = 4;
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const dy = Math.sin((x / size) * Math.PI * 4 + y * 0.035) * 6 + Math.cos((x / size) * Math.PI * 8) * 2.2;
        if (x === 0) bCtx.moveTo(x, y + dy);
        else bCtx.lineTo(x, y + dy);
      }
      bCtx.stroke();
    }

    // Fine organic coral sand speckles, calcareous grit, and subtle marine sediment patches
    const sandTones = ['#d8ceb2', '#b3a683', '#9d9577', '#e3dac2', '#8e9684', '#c9be9e'];
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1.2 + Math.random() * 5.2;
      ctx.fillStyle = sandTones[i % sandTones.length];
      ctx.globalAlpha = 0.28 + Math.random() * 0.28;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      if (i % 3 === 0) {
        bCtx.fillStyle = i % 2 === 0 ? '#bcbcbc' : '#585858';
        bCtx.globalAlpha = 0.24;
        bCtx.beginPath();
        bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
        bCtx.fill();
      }
    }

    // Scattered tiny crushed white coral pebbles & shell fragments
    for (let i = 0; i < 240; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rx = 1.6 + Math.random() * 3.4;
      const ry = 1.0 + Math.random() * 2.1;
      const rot = Math.random() * Math.PI;
      ctx.fillStyle = i % 3 === 0 ? '#efe8d5' : i % 3 === 1 ? '#cbb79c' : '#857d6a';
      ctx.globalAlpha = 0.62;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#dadada';
      bCtx.globalAlpha = 0.35;
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (sceneId === 'sawah') {
    // Realistic organic wet Indonesian paddy soil: damp loam, dark mud streaks, sun-warmed clay, & soft green moss
    // (No repeating circles — uses directional soil brushstrokes, organic mud furrows, & fine granular humus!)
    ctx.fillStyle = '#5a4932';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#7e7e7e';
    bCtx.fillRect(0, 0, size, size);

    let sSeed = 77341;
    const sRand = () => {
      sSeed = (sSeed * 1664525 + 1013904223) >>> 0;
      return sSeed / 4294967296;
    };

    // 1. Broad seamless organic soil & damp mud washes (wet dark brown, soft loam, warm clay, subtle mossy green)
    const soilWashes = ['#463825', '#68543a', '#53432c', '#746044', '#4e5d31', '#5a6b36', '#4a3c29'];
    for (let i = 0; i < 110; i++) {
      const px = sRand() * size;
      const py = sRand() * size;
      const rx = 28 + sRand() * 82;
      const ry = 12 + sRand() * 38;
      const rot = (sRand() - 0.5) * 0.9;
      ctx.fillStyle = soilWashes[i % soilWashes.length];
      ctx.globalAlpha = 0.14 + sRand() * 0.14;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.beginPath();
          ctx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (i % 2 === 0) {
        bCtx.fillStyle = i % 4 === 0 ? '#989898' : '#646464';
        bCtx.globalAlpha = 0.14;
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            bCtx.beginPath();
            bCtx.ellipse(px + ox, py + oy, rx * 0.8, ry * 0.8, rot, 0, Math.PI * 2);
            bCtx.fill();
          }
        }
      }
    }

    // 2. Subtle organic plowed-mud & water-flow soil striations (horizontal undulating streaks)
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
    for (let r = 0; r < 26; r++) {
      const baseY = (r / 26) * size + (sRand() - 0.5) * 8;
      const amp = 3.5 + sRand() * 5.0;
      const freq = r % 2 === 0 ? 1 : 2;
      ctx.strokeStyle = r % 3 === 0 ? 'rgba(66, 51, 33, 0.22)' : 'rgba(116, 97, 68, 0.18)';
      ctx.lineWidth = 3 + sRand() * 5;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const dy = Math.sin((x / size) * Math.PI * 2 * freq + r * 1.1) * amp;
        if (x === 0) ctx.moveTo(x, baseY + dy);
        else ctx.lineTo(x, baseY + dy);
      }
      ctx.stroke();

      bCtx.strokeStyle = r % 2 === 0 ? 'rgba(168, 168, 168, 0.26)' : 'rgba(72, 72, 72, 0.26)';
      bCtx.lineWidth = 3.5;
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const dy = Math.sin((x / size) * Math.PI * 2 * freq + r * 1.1) * amp;
        if (x === 0) bCtx.moveTo(x, baseY + dy);
        else bCtx.lineTo(x, baseY + dy);
      }
      bCtx.stroke();
    }

    // 3. Fine organic humus grit, damp soil crumbs, and velvety moss flecks (never big dots!)
    const gritTones = ['#3d3020', '#51412b', '#6d583d', '#826b4c', '#4d6530', '#637c3b'];
    for (let i = 0; i < 9200; i++) {
      const gx = sRand() * size;
      const gy = sRand() * size;
      const gw = 0.8 + sRand() * 1.8;
      const gh = 0.7 + sRand() * 1.5;
      const tIdx = Math.floor(sRand() * gritTones.length);
      ctx.fillStyle = gritTones[tIdx];
      ctx.globalAlpha = tIdx >= 4 ? 0.26 : 0.36;
      ctx.fillRect(gx, gy, gw, gh);

      if (i % 2 === 0) {
        bCtx.fillStyle = tIdx % 2 === 0 ? '#b2b2b2' : '#585858';
        bCtx.globalAlpha = 0.24;
        bCtx.fillRect(gx, gy, gw, gh);
      }
    }

    // 4. Tiny organic straw/root fibers & weathered soil twigs embedded in paddy loam
    for (let i = 0; i < 220; i++) {
      const fx = sRand() * size;
      const fy = sRand() * size;
      const len = 5 + sRand() * 13;
      const ang = sRand() * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(138, 118, 72, 0.38)' : 'rgba(66, 52, 34, 0.36)';
      ctx.lineWidth = 0.8 + sRand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }
  } else if (sceneId === 'pegunungan') {
    // Photorealistic damp mountain forest floor: rich humus loam, velvety moss carpets, fallen pine needles,
    // dried mountain leaves, slate-grey grit, & fine organic soil bump relief (seamless tiling)
    ctx.fillStyle = '#4c4234';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#7c7c7c';
    bCtx.fillRect(0, 0, size, size);

    let mSeed = 918273;
    const mRand = () => {
      mSeed = (mSeed * 1664525 + 1013904223) >>> 0;
      return mSeed / 4294967296;
    };

    // 1. Broad seamless washes of damp forest humus, velvety moss patches, & cool slate-grey mountain earth
    const floorWashes = [
      '#3c3327', // rich dark humus
      '#584a39', // warm pine-forest loam
      '#3c592e', // deep damp forest moss
      '#4d6e38', // fresh velvety moss
      '#555c56', // cool rocky slate earth
      '#334a28', // shaded conifer moss
      '#645440', // sunlit dry humus
    ];
    for (let i = 0; i < 120; i++) {
      const px = mRand() * size;
      const py = mRand() * size;
      const rx = 24 + mRand() * 68;
      const ry = 16 + mRand() * 48;
      const rot = mRand() * Math.PI;
      ctx.fillStyle = floorWashes[i % floorWashes.length];
      ctx.globalAlpha = 0.16 + mRand() * 0.16;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.beginPath();
          ctx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (i % 2 === 0) {
        bCtx.fillStyle = i % 4 === 0 ? '#a4a4a4' : '#585858';
        bCtx.globalAlpha = 0.16;
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            bCtx.beginPath();
            bCtx.ellipse(px + ox, py + oy, rx * 0.78, ry * 0.78, rot, 0, Math.PI * 2);
            bCtx.fill();
          }
        }
      }
    }

    // 2. Fine granular damp mountain soil crumbs, mossy flecks, & mineral gravel specks
    const gritPalette = ['#31291f', '#463a2c', '#5e4f3c', '#3b572d', '#54733d', '#6e726e', '#7b684e'];
    for (let i = 0; i < 9500; i++) {
      const gx = mRand() * size;
      const gy = mRand() * size;
      const gw = 0.8 + mRand() * 1.9;
      const gh = 0.7 + mRand() * 1.6;
      const tIdx = Math.floor(mRand() * gritPalette.length);
      ctx.fillStyle = gritPalette[tIdx];
      ctx.globalAlpha = tIdx === 3 || tIdx === 4 ? 0.3 : 0.38;
      ctx.fillRect(gx, gy, gw, gh);

      if (i % 2 === 0) {
        bCtx.fillStyle = tIdx >= 5 ? '#c6c6c6' : '#525252';
        bCtx.globalAlpha = 0.28;
        bCtx.fillRect(gx, gy, gw, gh);
      }
    }

    // 3. Scattered dried forest leaves & weathered mountain humus litter
    const leafTones = ['#785634', '#8e673e', '#614326', '#9b7448', '#5c6b36'];
    for (let i = 0; i < 420; i++) {
      const lx = mRand() * size;
      const ly = mRand() * size;
      const rx = 2.2 + mRand() * 5.0;
      const ry = 1.2 + mRand() * 2.6;
      const rot = mRand() * Math.PI;
      ctx.fillStyle = leafTones[i % leafTones.length];
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(lx, ly, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#c8c8c8';
      bCtx.globalAlpha = 0.25;
      bCtx.beginPath();
      bCtx.ellipse(lx, ly, rx * 0.85, ry * 0.85, rot, 0, Math.PI * 2);
      bCtx.fill();
    }

    // 4. Fine fallen pine needles & miniature weathered twigs
    for (let i = 0; i < 480; i++) {
      const nx = mRand() * size;
      const ny = mRand() * size;
      const len = 4 + mRand() * 11;
      const ang = mRand() * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(130, 96, 56, 0.44)' : i % 3 === 1 ? 'rgba(84, 64, 42, 0.42)' : 'rgba(72, 92, 48, 0.34)';
      ctx.lineWidth = 0.7 + mRand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(nx + Math.cos(ang) * len, ny + Math.sin(ang) * len);
      ctx.stroke();
    }

    // 5. Embedded small mountain slate & granite gravel pebbles
    for (let i = 0; i < 160; i++) {
      const px = mRand() * size;
      const py = mRand() * size;
      const pr = 1.4 + mRand() * 3.0;
      ctx.fillStyle = i % 3 === 0 ? '#797d7a' : i % 3 === 1 ? '#5f635e' : '#8b897e';
      ctx.globalAlpha = 0.56;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.25, pr * 0.85, mRand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#e0e0e0';
      bCtx.globalAlpha = 0.52;
      bCtx.beginPath();
      bCtx.arc(px, py, pr, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (sceneId === 'gurun') {
    // Semi-arid desert surface albedo: golden-brown sand, warm ochre, desert tan, dry earth, & fine grit
    ctx.fillStyle = '#cba574';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#7e7e7e';
    bCtx.fillRect(0, 0, size, size);

    // Deterministic PRNG for seamless organic desert surface layering
    let seed = 314159;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // 1. Macro soil-type blending patches (sandy beige, warm ochre, desert tan, dry earth, sandy rock)
    const patchTones = ['#d8b989', '#b88d5a', '#c9a272', '#a87e52', '#cbb088', '#9f7b56'];
    for (let i = 0; i < 88; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rx = 26 + rand() * 76;
      const ry = 18 + rand() * 54;
      const rot = (rand() - 0.5) * 1.1;
      ctx.fillStyle = patchTones[i % patchTones.length];
      ctx.globalAlpha = 0.13 + rand() * 0.14;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.beginPath();
          ctx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (i % 2 === 0) {
        bCtx.fillStyle = i % 4 === 0 ? '#969696' : '#686868';
        bCtx.globalAlpha = 0.14;
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            bCtx.beginPath();
            bCtx.ellipse(px + ox, py + oy, rx * 0.75, ry * 0.75, rot, 0, Math.PI * 2);
            bCtx.fill();
          }
        }
      }
    }

    // 2. Subtle organic wind-carved sand ripples (varied spacing, meandering arcs, and soft localized fade)
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
    const rippleRows = 32;
    for (let r = 0; r < rippleRows; r++) {
      const baseY = (r / rippleRows) * size;
      const spacingWarp = Math.sin((r / rippleRows) * Math.PI * 4 + 0.7) * 4.4;
      const y0 = baseY + spacingWarp;
      const crestAmp = 3.0 + Math.sin(r * 1.9 + 0.4) * 2.1;
      const freq = r % 3 === 0 ? 2 : 1;
      // Modulate ripple strength so patches transition organically between rippled sand & compacted dry earth
      const rippleFade = 0.55 + 0.45 * Math.sin(r * 0.65 + 1.1);

      // Sunlit golden ripple crest
      ctx.strokeStyle =
        r % 2 === 0
          ? `rgba(238, 214, 174, ${(0.3 * rippleFade).toFixed(3)})`
          : `rgba(226, 198, 156, ${(0.24 * rippleFade).toFixed(3)})`;
      ctx.lineWidth = 2.2 + (r % 3) * 0.7;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const u = (x / size) * Math.PI * 2;
        const dy = Math.sin(u * freq + r * 0.85) * crestAmp + Math.sin(u * 3 - r * 0.6) * 1.5;
        if (x === 0) ctx.moveTo(x, y0 + dy);
        else ctx.lineTo(x, y0 + dy);
      }
      ctx.stroke();

      // Leeward warm-ochre shadow trough
      ctx.strokeStyle = `rgba(134, 92, 52, ${(0.24 * rippleFade).toFixed(3)})`;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const u = (x / size) * Math.PI * 2;
        const dy = Math.sin(u * freq + r * 0.85) * crestAmp + Math.sin(u * 3 - r * 0.6) * 1.5 + 3.1;
        if (x === 0) ctx.moveTo(x, y0 + dy);
        else ctx.lineTo(x, y0 + dy);
      }
      ctx.stroke();

      // Synchronized grayscale bump relief (sharp grazing-angle light response)
      bCtx.strokeStyle = `rgba(226, 226, 226, ${(0.62 * rippleFade).toFixed(3)})`;
      bCtx.lineWidth = 3.2;
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const u = (x / size) * Math.PI * 2;
        const dy = Math.sin(u * freq + r * 0.85) * crestAmp + Math.sin(u * 3 - r * 0.6) * 1.5;
        if (x === 0) bCtx.moveTo(x, y0 + dy);
        else bCtx.lineTo(x, y0 + dy);
      }
      bCtx.stroke();

      bCtx.strokeStyle = `rgba(52, 52, 52, ${(0.56 * rippleFade).toFixed(3)})`;
      bCtx.lineWidth = 2.6;
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const u = (x / size) * Math.PI * 2;
        const dy = Math.sin(u * freq + r * 0.85) * crestAmp + Math.sin(u * 3 - r * 0.6) * 1.5 + 3.3;
        if (x === 0) bCtx.moveTo(x, y0 + dy);
        else bCtx.lineTo(x, y0 + dy);
      }
      bCtx.stroke();
    }

    // 3. Localized fine dry-earth erosion veins & subtle soil crust cracks (in non-uniform pockets)
    for (let c = 0; c < 46; c++) {
      let cx = rand() * size;
      let cy = rand() * size;
      const segs = 3 + Math.floor(rand() * 4);
      let ang = rand() * Math.PI * 2;
      ctx.strokeStyle = 'rgba(104, 72, 44, 0.24)';
      ctx.lineWidth = 0.9 + rand() * 0.9;
      bCtx.strokeStyle = 'rgba(38, 38, 38, 0.42)';
      bCtx.lineWidth = 1.2 + rand() * 0.8;

      ctx.beginPath();
      bCtx.beginPath();
      ctx.moveTo(cx, cy);
      bCtx.moveTo(cx, cy);
      for (let s = 0; s < segs; s++) {
        const stepLen = 8 + rand() * 14;
        ang += (rand() - 0.5) * 1.25;
        cx += Math.cos(ang) * stepLen;
        cy += Math.sin(ang) * stepLen;
        ctx.lineTo(cx, cy);
        bCtx.lineTo(cx, cy);
      }
      ctx.stroke();
      bCtx.stroke();
    }

    // 4. Fine granular quartz, warm tan, ochre, & dark basalt mineral sand grains
    const grainPalette = ['#eedbb8', '#dfc08d', '#be915b', '#a07243', '#7d5736', '#614834'];
    for (let i = 0; i < 11000; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gr = 0.6 + rand() * 1.2;
      const toneIdx = Math.floor(rand() * grainPalette.length);
      ctx.fillStyle = grainPalette[toneIdx];
      ctx.globalAlpha = toneIdx >= 4 ? 0.34 : 0.42;
      ctx.fillRect(gx, gy, gr, gr);

      if (i % 2 === 0) {
        bCtx.fillStyle = toneIdx < 2 ? '#c8c8c8' : '#525252';
        bCtx.globalAlpha = 0.3;
        bCtx.fillRect(gx, gy, gr, gr);
      }
    }

    // 5. Embedded desert gravel grit & small weathered limestone/sandstone pebbles
    for (let i = 0; i < 190; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const pr = 1.2 + rand() * 2.6;
      const pick = rand();
      ctx.fillStyle = pick > 0.66 ? '#9a7e60' : pick > 0.33 ? '#7f5e3e' : '#b79772';
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.3, pr * 0.85, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#dcdcdc';
      bCtx.globalAlpha = 0.54;
      bCtx.beginPath();
      bCtx.arc(px, py, pr, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else {
    ctx.fillStyle = '#192421';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  const repeat = sceneId === 'gurun' ? 11 : sceneId === 'pegunungan' ? 10 : 8;
  map.repeat.set(repeat, repeat);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeat, repeat);
  bumpMap.anisotropy = maxAnisotropy;

  const bundle = { map, bumpMap };
  groundTextureCache.set(sceneId, bundle);
  return bundle;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadow) return cachedContactShadow;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.2)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedContactShadow = tex;
  return tex;
}

export function createPyramidLabelTexture(
  title: string,
  energy: string,
  accentHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 120;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 384, 120);
  ctx.fillStyle = 'rgba(10, 18, 16, 0.84)';
  ctx.beginPath();
  ctx.roundRect(10, 10, 364, 100, 18);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 192, 46);

  ctx.fillStyle = accentHex;
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.fillText(energy, 192, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
