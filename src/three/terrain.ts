import * as THREE from 'three';
import { SceneId } from '../types/ecosystem';

/**
 * Signed perpendicular offset from the winding Sumatran rainforest river centerline:
 * - negative (<= -2.6): North/Far bank (Tiger territory)
 * - |val| < 2.6: Rainforest water channel / pond
 * - positive (>= +2.6): South/Near bank (Deer herd territory)
 */
export const RAINFOREST_WATER_BASE_Y = -0.22;

export function rainforestWaterSurfaceY(t: number): number {
  return RAINFOREST_WATER_BASE_Y + Math.sin(t * 1.15) * 0.014;
}

export function rainforestRiverSignedSide(x: number, z: number): number {
  return z + x * 0.35 - Math.sin(x * 0.2) * 1.8;
}

/**
 * Gently meandering Indonesian rice-paddy irrigation stream centerline & half-width.
 * Strictly north of z = -1.2 so terrestrial actors (tikus & ular at z >= -0.9) stay on dry ground.
 */
export function sawahStreamCenterZ(x: number): number {
  return -5.85 + Math.sin(x * 0.14) * 1.15 + Math.cos(x * 0.08 + 0.6) * 0.4;
}

export function sawahStreamHalfWidth(x: number): number {
  return 2.55 + Math.sin(x * 0.2 + 0.7) * 0.35;
}

/**
 * Meandering clear mountain river centerline, natural variable width, and gentle downstream surface grade.
 * Shared single source of truth across terrain.ts, mountainBiome.ts, and EcosystemEngine.ts wildlife trails.
 */
export function mountainRiverCenterX(z: number): number {
  return Math.sin(z * 0.095 - 0.35) * 3.1 + Math.sin(z * 0.045 + 0.8) * 1.4 - 0.6;
}

export function mountainRiverHalfWidth(z: number): number {
  return 2.55 + Math.sin(z * 0.17 + 0.9) * 0.55 + Math.cos(z * 0.31 - 0.4) * 0.28;
}

export function mountainRiverSurfaceY(z: number): number {
  const cz = THREE.MathUtils.clamp(z, -52, 52);
  return -0.22 + Math.max(0, -cz - 4) * 0.028 - Math.max(0, cz - 4) * 0.012;
}

export type SawahPlotVariant = 'water' | 'young_paddy' | 'lush_paddy' | 'ripening_paddy' | 'wet_soil';

export interface SawahTerraceSample {
  height: number;
  tierIndex: number;
  tierFrac: number;
  isBund: number;
  isRiser: number;
  isStream: number;
  waterLevel: number | null;
  plotVariant: SawahPlotVariant;
  contourAngle: number;
}

/**
 * Computes organic curved Indonesian rice-terrace (terasering) topography at any (x, z).
 * Produces:
 * - Sweeping organic hillside contours (never rigid blocks or repeating circles)
 * - Flat-bedded stepped paddy tiers with smooth sloped grassy embankments (risers)
 * - Raised, rounded 3D earthen bunds (pematang) along every terrace rim
 * - Meandering clear irrigation stream channel in the valley floor
 * - Diverse plot types: shallow flooded reflective water terraces, lush planted terraces,
 *   young bright-green terraces, ripening golden-green terraces, & moist tilled loam
 */
export function getSawahTerraceSample(x: number, z: number): SawahTerraceSample {
  const r = Math.hypot(x, z);
  const streamZ = sawahStreamCenterZ(x);
  const streamHW = sawahStreamHalfWidth(x);
  const distToStream = Math.abs(z - streamZ);

  // Smooth organic warp so every terrace contour curves naturally like real Bali/Java hillside terasering
  const warpS =
    Math.sin(x * 0.115 + 0.4) * 1.45 +
    Math.cos(x * 0.062 - 0.8) * 1.05 +
    Math.sin(x * 0.21 + z * 0.05) * 0.35;
  const warpN =
    Math.sin(x * 0.095 - 0.5) * 1.95 +
    Math.cos(x * 0.055 + 0.9) * 1.25 +
    Math.sin((x + z) * 0.13) * 0.42;

  // Approximate local tangent along the curved contour (for planting rice rows parallel to each terrace!)
  const dWarpDx =
    z >= streamZ
      ? Math.cos(x * 0.115 + 0.4) * 1.45 * 0.115 - Math.sin(x * 0.062 - 0.8) * 1.05 * 0.062
      : Math.cos(x * 0.095 - 0.5) * 1.95 * 0.095 - Math.sin(x * 0.055 + 0.9) * 1.25 * 0.055;
  let contourAngle = Math.atan2(-dWarpDx, 1);

  // Gentle organic soil micro-relief (never flat plastic, never wavy cloth)
  const microSoil =
    Math.sin(x * 0.28 + z * 0.21) * 0.024 +
    Math.cos(x * 0.53 - z * 0.41) * 0.014;

  // Helper evaluating one organic terrace step profile from continuous tier coordinate u >= 0
  // - frac in [0.00 .. 0.16]: raised rounded earthen bund (pematang) along terrace outer lip
  // - frac in [0.16 .. 0.78]: flat cultivated paddy bed (slight natural hollow for water/mud)
  // - frac in [0.78 .. 1.00]: smooth sloped grassy/earthen riser ascending to next tier
  const evalTerraceCoord = (
    uRaw: number,
    stepHeight: number,
    bundHeight: number,
    baseHeight: number,
  ): { y: number; tier: number; frac: number; bund: number; riser: number; bedY: number } => {
    const u = Math.max(0, uRaw);
    const tier = Math.floor(u);
    const frac = u - tier;

    // Smooth S-curve riser transition (0.78 -> 1.00)
    const riserT = THREE.MathUtils.smoothstep(frac, 0.76, 1.0);
    const tierBaseY = baseHeight + tier * stepHeight;

    // Rounded organic earthen pematang bund along the front rim (peaks smoothly around frac = 0.08)
    const bundWidth = 0.16 + 0.025 * Math.sin(x * 0.34 + tier * 2.1);
    let bund = 0;
    if (frac < bundWidth) {
      const bt = frac / bundWidth;
      bund = Math.sin(bt * Math.PI);
      bund = bund * bund * (3 - 2 * bund); // smooth rounded dome top
    } else if (frac > 0.94) {
      // Gentle shoulder blending top of riser smoothly into the next tier's pematang
      const bt = (frac - 0.94) / 0.06;
      bund = bt * 0.35;
    }

    // Natural subtle variation in bund height so pematang looks hand-built by farmers
    const bundVar = 0.82 + 0.32 * (0.5 + 0.5 * Math.sin(x * 0.29 + tier * 1.7 + z * 0.12));
    // Slight shallow basin dip (-0.035m) inside flat paddy bed so shallow paddy water nests naturally inside bunds
    const basinDip =
      frac > bundWidth && frac < 0.78
        ? -0.042 * Math.sin(((frac - bundWidth) / (0.78 - bundWidth)) * Math.PI)
        : 0;

    const riserWeight = frac > 0.76 ? Math.sin(((frac - 0.76) / 0.24) * Math.PI) : 0;
    const y = tierBaseY + riserT * stepHeight + bund * bundHeight * bundVar + basinDip;
    return { y, tier, frac, bund, riser: riserWeight, bedY: tierBaseY };
  };

  // Determine whether point is in the northern ascending amphitheater or southern foreground terraces
  const northStartZ = streamZ - streamHW - 0.85;
  const southStartZ = streamZ + streamHW + 0.85;

  let height = 0.06;
  let tierIndex = 0;
  let tierFrac = 0.5;
  let isBund = 0;
  let isRiser = 0;
  let waterLevel: number | null = null;
  let plotVariant: SawahPlotVariant = 'lush_paddy';

  // Curved cross-bund dividers (sub-plot pematang dividing long curved terraces into authentic irregular Indonesian petak sawah)
  const computeSubPlotBund = (tier: number, xCoord: number, frac: number): { subBund: number; subIdx: number } => {
    const plotLen = 7.4 + ((Math.abs(tier) * 3) % 4) * 1.35;
    const xShifted = xCoord + tier * 3.1 + Math.sin(z * 0.18 + tier) * 1.25;
    const subU = xShifted / plotLen;
    const subIdx = Math.floor(subU);
    const subF = subU - subIdx;
    // Distance from plot divider seam (0 or 1)
    const seamDist = Math.min(subF, 1 - subF) * plotLen;
    const onBed = THREE.MathUtils.smoothstep(frac, 0.1, 0.2) * (1 - THREE.MathUtils.smoothstep(frac, 0.72, 0.84));
    const subBund = seamDist < 0.52 ? Math.pow(Math.cos((seamDist / 0.52) * (Math.PI / 2)), 1.4) * onBed : 0;
    return { subBund, subIdx };
  };

  if (z < northStartZ) {
    // NORTHERN ASCENDING AMPHITHEATER OF TERASERING (iconic dramatic multi-tier Bali/Java rice terraces!)
    // Curves gracefully around the north, northwest, and northeast valley walls
    const northDist = northStartZ - z;
    // Slight bowl curvature wrapping the hillside around the valley (+x^2 term lifts east & west wings organically)
    const bowlCurve = Math.pow(Math.abs(x) * 0.055, 1.65) * 2.1;
    const curvedDist = Math.max(0, northDist + bowlCurve + warpN * 0.65);

    // Update contour tangent to include amphitheater curve
    const dBowlDx = Math.sign(x) * 1.65 * Math.pow(Math.abs(x) * 0.055, 0.65) * 0.055 * 2.1;
    contourAngle = Math.atan2(dBowlDx + dWarpDx * 0.65, 1);

    // Variable terrace width (~3.4m near valley floor, widening naturally higher up)
    const uNorth = curvedDist / 3.45;
    const maxNorthTerraces = 7.2;
    const clampedU = Math.min(uNorth, maxNorthTerraces);
    const res = evalTerraceCoord(clampedU, 0.62, 0.16, 0.18);

    const { subBund, subIdx } = computeSubPlotBund(-(res.tier + 1), x, res.frac);
    const beyondTerraces = Math.max(0, uNorth - maxNorthTerraces);
    const upperHill = beyondTerraces > 0 ? beyondTerraces * 0.78 + Math.sin(x * 0.11 + z * 0.09) * 0.32 : 0;

    height = res.y + subBund * 0.12 + microSoil + upperHill;
    tierIndex = -(res.tier + 1);
    tierFrac = res.frac;
    isBund = Math.min(1, Math.max(res.bund, subBund));
    isRiser = res.riser;

    // Assign realistic alternating plot types per sub-plot (combination of mirror-water plots, lush green, young bright green, ripening golden-green, & damp tilled soil!)
    if (res.tier <= 6) {
      const hash = (((res.tier + 11) * 37 + (subIdx + 53) * 17) % 10 + 10) % 10;
      if (hash === 0 || hash === 4 || (res.tier === 1 && subIdx === 0) || (res.tier === 2 && subIdx === -1)) {
        plotVariant = 'water';
        // Calm shallow flooded water sits 3.5cm above flat paddy bed, tucked safely below the 16cm pematang bunds
        waterLevel = res.bedY + 0.032;
      } else if (hash === 1 || hash === 6) {
        plotVariant = 'young_paddy';
      } else if (hash === 2 || hash === 7) {
        plotVariant = 'ripening_paddy';
      } else if (hash === 9) {
        plotVariant = 'wet_soil';
      } else {
        plotVariant = 'lush_paddy';
      }
    } else {
      plotVariant = 'lush_paddy';
    }
  } else if (z > southStartZ) {
    // SOUTHERN PLAYABLE FOREGROUND & MIDGROUND TERRACES (gentle walkable steps for tikus, katak, & ular!)
    const southDist = z - southStartZ;
    const bowlCurveS = Math.pow(Math.abs(x) * 0.042, 1.55) * 1.1;
    const curvedDistS = Math.max(0, southDist + bowlCurveS + warpS * 0.55);

    const uSouth = curvedDistS / 4.85;
    const maxSouthTerraces = 4.2;
    const clampedU = Math.min(uSouth, maxSouthTerraces);
    // Gentle 0.34m steps in playable foreground so animals glide smoothly across bunds & terraces
    const res = evalTerraceCoord(clampedU, 0.34, 0.13, 0.14);

    const { subBund, subIdx } = computeSubPlotBund(res.tier + 1, x, res.frac);
    const beyondSouth = Math.max(0, uSouth - maxSouthTerraces);
    const southHill = beyondSouth > 0 ? beyondSouth * 0.55 + Math.cos(x * 0.1 - z * 0.08) * 0.24 : 0;

    height = res.y + subBund * 0.1 + microSoil + southHill;
    tierIndex = res.tier + 1;
    tierFrac = res.frac;
    isBund = Math.min(1, Math.max(res.bund, subBund));
    isRiser = res.riser;

    const hash = (((res.tier + 23) * 29 + (subIdx + 41) * 19) % 10 + 10) % 10;
    // Place one scenic shallow flooded paddy plot in the foreground-west/east (outside main center dry animal lane)
    if (res.tier === 0 && (subIdx === -1 || subIdx === 1) && z > -0.2 && z < 4.4) {
      plotVariant = 'water';
      waterLevel = res.bedY + 0.028;
    } else if (res.tier === 1 && subIdx === 1 && Math.abs(x) > 3.2) {
      plotVariant = 'water';
      waterLevel = res.bedY + 0.028;
    } else if (hash === 1 || hash === 5) {
      plotVariant = 'young_paddy';
    } else if (hash === 2 || hash === 7) {
      plotVariant = 'ripening_paddy';
    } else if (hash === 8) {
      plotVariant = 'wet_soil';
    } else {
      plotVariant = 'lush_paddy';
    }
  } else {
    // VALLEY FLOOR / IRRIGATION STREAM CORRIDOR
    height = 0.14 + microSoil;
    tierIndex = 0;
    tierFrac = 0.5;
    plotVariant = 'wet_soil';
  }

  // Smooth irrigation stream channel carving (water surface sits cleanly at y = -0.26)
  let isStream = 0;
  if (distToStream < streamHW + 1.05) {
    const tStr = distToStream / (streamHW + 1.05);
    const carve = Math.pow(Math.cos(tStr * (Math.PI / 2)), 1.35);
    isStream = THREE.MathUtils.clamp(1 - distToStream / (streamHW + 0.35), 0, 1);
    height = THREE.MathUtils.lerp(height, 0.12, carve * 0.72) - 0.88 * carve;
    if (distToStream < streamHW + 0.45) {
      waterLevel = null;
      isBund = 0;
      isRiser = 0;
    }
  }

  // Gentle organic outer rural foothills rising gracefully around the 360° countryside perimeter (r > 25)
  if (r > 25.0) {
    const outerRise =
      Math.pow((r - 25.0) * 0.135, 1.3) *
      (1.15 + 0.45 * Math.sin(Math.atan2(z, x) * 3.0 + 0.85) + 0.28 * Math.cos(x * 0.11 - z * 0.09));
    height += outerRise;
    if (r > 28.0) waterLevel = null;
  }

  return {
    height,
    tierIndex,
    tierFrac,
    isBund,
    isRiser,
    isStream,
    waterLevel,
    plotVariant,
    contourAngle,
  };
}

/**
 * Continuous mathematical terrain heightfield per biome so every plant, rock,
 * and moving animal sits strictly flush on the ground (never floating).
 */
export function groundHeightAt(sceneId: SceneId, x: number, z: number): number {
  const r = Math.hypot(x, z);

  if (sceneId === 'hutan') {
    const gentleHills = Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.75 + Math.sin((x + z) * 0.08) * 0.45;
    const microRelief = Math.sin(x * 0.58 + z * 0.34) * Math.cos(z * 0.52 - x * 0.25) * 0.075;
    const riverDist = Math.abs(rainforestRiverSignedSide(x, z));
    const outerRise = Math.max(0, (r - 17) * 0.18);
    if (riverDist < 2.6) {
      // Smooth shallow riverbed basin (~0.30m - 0.42m water depth under waterY = -0.22)
      // so wading tigers genuinely submerge their paws & lower shins into the shallow pond!
      const channelProfile = Math.cos((riverDist / 2.6) * (Math.PI / 2));
      const smoothBank = channelProfile * channelProfile * (3 - 2 * channelProfile);
      const bankH = gentleHills + microRelief + outerRise;
      const bedY = -0.62 + microRelief * 0.45 + Math.sin(x * 0.24 - z * 0.18) * 0.04;
      return THREE.MathUtils.lerp(bankH, bedY, smoothBank * 0.92) - channelProfile * 0.12;
    }
    return gentleHills + microRelief + outerRise;
  }

  if (sceneId === 'laut') {
    // Natural multi-depth reef bathymetry: sunlit shallow reef terrace, rippled mid-water sand channel, & deep canyon drop-off
    const sandDunes =
      Math.sin(x * 0.17 + z * 0.06) * 0.52 +
      Math.cos(z * 0.15 - x * 0.05) * 0.44 +
      Math.sin((x + z) * 0.42) * 0.11;
    // Gentle shallow coral plateau toward (-x, +z) and deeper benthic basin toward (+x, -z)
    const shelfSlope = THREE.MathUtils.clamp((-x * 0.045 + z * 0.038), -1.45, 1.15);
    const canyonDrop = Math.max(0, (r - 19) * 0.12) * Math.sin(Math.atan2(z, x) * 2.0 + 0.6);
    const outerRim = Math.max(0, (r - 22) * 0.15);
    return -1.75 + sandDunes + shelfSlope - Math.max(0, canyonDrop) + outerRim;
  }

  if (sceneId === 'sawah') {
    return getSawahTerraceSample(x, z).height;
  }

  if (sceneId === 'pegunungan') {
    const rcx = mountainRiverCenterX(z);
    const rhw = mountainRiverHalfWidth(z);
    const waterY = mountainRiverSurfaceY(z);
    const dxRiver = x - rcx;
    const distFromRiver = Math.abs(dxRiver);

    // Gentle valley elevation rising naturally uphill toward the northern mountain pass (-z)
    const valleyGrade = Math.max(0, -z - 4) * 0.028 - Math.max(0, z - 4) * 0.012;

    // Natural organic mountain forest floor relief: asymmetric knolls, mossy mounds, shallow gullies (never uniform waves)
    const warpX = x + Math.sin(z * 0.09 + 0.6) * 2.1;
    const warpZ = z + Math.cos(x * 0.08 - 0.5) * 1.9;
    const forestUndulation =
      Math.sin(warpX * 0.14 + warpZ * 0.09) * 0.42 +
      Math.cos(warpZ * 0.16 - warpX * 0.11 + 0.7) * 0.34 +
      Math.sin((warpX - warpZ) * 0.27) * 0.14 +
      Math.cos(x * 0.52 + z * 0.46) * 0.05;

    // Valley flanks rise smoothly away from the meandering stream (asymmetric left/right mountain slopes)
    const flankDist = Math.max(0, distFromRiver - (rhw + 1.8));
    const sideAsym = dxRiver < 0 ? 1.14 : 0.96;
    const valleyWalls =
      Math.pow(flankDist * 0.105, 1.48) *
      (1.35 * sideAsym + 0.32 * Math.sin(z * 0.11 + (dxRiver < 0 ? 0.5 : 2.1)));

    // Rising foothills beyond playable valley (r > 19.5), carving an open gorge corridor along the river to the north
    const riverPassMask = THREE.MathUtils.clamp((distFromRiver - (rhw + 3.2)) / 6.5, 0.12, 1.0);
    const northSlope =
      z < -16
        ? Math.pow((-16 - z) * 0.095, 1.48) * 3.4 * riverPassMask
        : 0;
    const rimFoothills =
      r > 20
        ? Math.pow((r - 20) * 0.115, 1.42) *
          (1.2 + 0.48 * Math.sin(Math.atan2(z, x) * 4.0 + 0.8) + 0.28 * Math.cos(Math.atan2(z, x) * 7.0)) *
          (z < -10 ? riverPassMask : THREE.MathUtils.clamp((distFromRiver - (rhw + 2.4)) / 5.0, 0.2, 1.0))
        : 0;

    // Dry forest floor height around the valley
    const rawLandY = 0.52 + valleyGrade + forestUndulation + valleyWalls + northSlope + rimFoothills;

    // Carve natural meandering river channel with rounded mossy embankments & uneven rocky riverbed
    const bankOuter = rhw + 2.35;
    if (distFromRiver < bankOuter) {
      const bankT = THREE.MathUtils.clamp((distFromRiver - rhw * 0.65) / (bankOuter - rhw * 0.65), 0, 1);
      const smoothBank = bankT * bankT * (3 - 2 * bankT);
      const bedRoughness =
        Math.sin(x * 0.95 + z * 0.72) * 0.065 + Math.cos(x * 1.6 - z * 1.3) * 0.035;
      const bedDepth = 0.58 + 0.16 * Math.cos((distFromRiver / Math.max(0.5, rhw)) * (Math.PI * 0.5));
      const bedY = waterY - bedDepth + bedRoughness;
      return THREE.MathUtils.lerp(bedY, rawLandY, smoothBank);
    }

    return rawLandY;
  }

  if (sceneId === 'gurun') {
    // Semi-arid desert topography: low asymmetrical wind-sculpted sand dunes, subtle dry erosion washes,
    // uneven rocky knolls, small depressions, and gentle rolling outer desert hills
    const warp = Math.sin(z * 0.068 - x * 0.042) * 2.4 + Math.cos(x * 0.055 + z * 0.05) * 1.1;
    const p1 = (x + warp) * 0.125 + z * 0.062;
    const primaryDune = (Math.sin(p1) + 0.24 * Math.sin(2 * p1 + 0.55)) * 0.84;
    const ridgeAccent = (0.5 - Math.abs(Math.sin(x * 0.088 - z * 0.108 + Math.cos(x * 0.058) * 0.85))) * 0.72;
    const secondarySwell =
      Math.cos(z * 0.138 - x * 0.052 + 0.8) * 0.38 +
      Math.sin(x * 0.25 + z * 0.22) * 0.14 +
      Math.cos(x * 0.44 - z * 0.36) * 0.055;

    // Natural dry erosion gully / arroyo wash meandering gently across the foreground-west flat
    const gullyCenter = Math.sin(z * 0.14 + 0.5) * 2.4 - 6.8;
    const gullyDist = Math.abs(x - gullyCenter);
    const gullyCarve = gullyDist < 3.4 ? -0.26 * Math.cos((gullyDist / 3.4) * (Math.PI / 2)) : 0;

    // Compacted cracked-earth & gravel wash basins (flatter than dune crests so terrain feels naturally varied)
    const basinA = Math.hypot(x + 7.2, z + 3.4);
    const basinB = Math.hypot(x - 6.5, z - 8.2);
    const flatBlendA = THREE.MathUtils.clamp((basinA - 2.0) / 5.2, 0.32, 1.0);
    const flatBlendB = THREE.MathUtils.clamp((basinB - 1.8) / 4.8, 0.42, 1.0);
    const flatBlend = Math.min(flatBlendA, flatBlendB);

    // Broad rolling semi-arid foothills & outer ridges beyond playable zone (r > 19.5)
    const outerDune =
      r > 19.5
        ? Math.pow((r - 19.5) * 0.145, 1.35) *
          (1.25 +
            0.55 * Math.sin(Math.atan2(z, x) * 3.0 + r * 0.09) +
            0.35 * Math.cos(Math.atan2(z, x) * 5.0 - 0.8))
        : 0;

    const rawDunes = (primaryDune + ridgeAccent + secondarySwell) * flatBlend + gullyCarve + outerDune;

    // Natural oasis depression at (3.2, 2.0): smooth sandy shoreline & clear pool bed
    const oasisDist = Math.hypot(x - 3.2, z - 2.0);
    if (oasisDist < 6.2) {
      const rimT = THREE.MathUtils.clamp((oasisDist - 3.4) / 2.8, 0, 1);
      const smoothRim = rimT * rimT * (3 - 2 * rimT);
      const bowl = oasisDist < 4.5 ? -0.78 * Math.cos((oasisDist / 4.5) * (Math.PI / 2)) : 0;
      return rawDunes * smoothRim + bowl + (1 - smoothRim) * 0.06;
    }
    return rawDunes;
  }

  return 0;
}

export function buildTerrainMesh(
  sceneId: SceneId,
  map: THREE.CanvasTexture,
  bumpMap: THREE.CanvasTexture,
  lowPower = false,
): THREE.Mesh {
  const size =
    sceneId === 'gurun' || sceneId === 'sawah' || sceneId === 'pegunungan'
      ? 136
      : sceneId === 'hutan' || sceneId === 'laut'
        ? 118
        : 90;
  // Balanced triangle budget for mobile/iPad & crisp organic contours on desktop HD
  // Sawah & Pegunungan use higher vertex density so terraced risers & meandering riverbanks look crisp & sculpted!
  const segments =
    sceneId === 'piramida'
      ? 8
      : sceneId === 'gurun'
        ? lowPower
          ? 48
          : 84
        : sceneId === 'sawah'
          ? lowPower
            ? 68
            : 118
          : sceneId === 'pegunungan'
            ? lowPower
              ? 58
              : 96
            : sceneId === 'hutan' || sceneId === 'laut'
              ? lowPower
                ? 44
                : 68
              : lowPower
                ? 38
                : 56;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const useVertexTint =
    sceneId === 'hutan' ||
    sceneId === 'laut' ||
    sceneId === 'gurun' ||
    sceneId === 'sawah' ||
    sceneId === 'pegunungan';
  const colors = useVertexTint ? new Float32Array(pos.count * 3) : null;
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(sceneId, x, z);
    pos.setY(i, y);

    if (colors && sceneId === 'hutan') {
      const riverDist = Math.abs(z + x * 0.35 - Math.sin(x * 0.2) * 1.8);
      // Organic dappled canopy shade vs sunlit clearings & lush mossy riverbanks
      const dapple =
        0.5 +
        0.5 *
          (Math.sin(x * 0.28 + 0.7) * Math.cos(z * 0.24 - 0.4) * 0.65 +
            Math.sin((x - z) * 0.16) * 0.35);
      const bankMoss = THREE.MathUtils.clamp(1 - Math.abs(riverDist - 2.7) / 2.8, 0, 1);
      const riverbedShade = riverDist < 2.1 ? 0.72 : 1.0;

      // Blend between cool shaded moss-loam, lush emerald riverbank moss, and warm sunlit forest floor
      const rVal = (0.76 + dapple * 0.34 - bankMoss * 0.1) * riverbedShade;
      const gVal = (0.82 + dapple * 0.3 + bankMoss * 0.14) * riverbedShade;
      const bVal = (0.72 + dapple * 0.22 - bankMoss * 0.08) * riverbedShade;
      tmpCol.setRGB(
        THREE.MathUtils.clamp(rVal, 0.52, 1.18),
        THREE.MathUtils.clamp(gVal, 0.58, 1.18),
        THREE.MathUtils.clamp(bVal, 0.48, 1.05),
      );
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    } else if (colors && sceneId === 'laut') {
      // Natural bathymetric seabed shading: sunlit warm coral sand on high terraces, deeper cool marine sediment in basins
      const elevT = THREE.MathUtils.clamp((y + 3.6) / 4.2, 0, 1);
      const rippleAO = 0.92 + 0.08 * Math.sin(x * 0.45 + z * 0.35);
      const rVal = THREE.MathUtils.lerp(0.56, 1.04, elevT) * rippleAO;
      const gVal = THREE.MathUtils.lerp(0.74, 1.05, elevT) * rippleAO;
      const bVal = THREE.MathUtils.lerp(0.84, 1.02, elevT) * rippleAO;
      tmpCol.setRGB(
        THREE.MathUtils.clamp(rVal, 0.45, 1.12),
        THREE.MathUtils.clamp(gVal, 0.62, 1.12),
        THREE.MathUtils.clamp(bVal, 0.72, 1.12),
      );
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    } else if (colors && sceneId === 'gurun') {
      // Multi-zone semi-arid soil gradation:
      // sunlit golden-beige sand crests, warm ochre slopes, darker dry-earth erosion washes,
      // pale dusty sandy-limestone gravel flats, & damp dark shoreline ringing the oasis
      const hDx = groundHeightAt('gurun', x + 0.75, z) - groundHeightAt('gurun', x - 0.75, z);
      const hDz = groundHeightAt('gurun', x, z + 0.75) - groundHeightAt('gurun', x, z - 0.75);
      const slope = Math.hypot(hDx, hDz);
      const sunFace = THREE.MathUtils.clamp((hDx * 0.72 + hDz * 0.48) * 0.68, -0.34, 0.34);
      const crestLift = THREE.MathUtils.clamp((y + 0.65) / 2.9, 0, 1);

      const oasisDist = Math.hypot(x - 3.2, z - 2.0);
      const wetRim = THREE.MathUtils.clamp(1 - Math.max(0, oasisDist - 3.55) / 1.55, 0, 1);

      // Dry-earth & stony-alluvial wash modulation (breaks visual monotony naturally)
      const soilNoise =
        0.5 +
        0.5 *
          (Math.sin(x * 0.14 + z * 0.09 + 0.4) * 0.55 +
            Math.cos(x * 0.08 - z * 0.17 + 1.1) * 0.45);
      const gullyCenter = Math.sin(z * 0.14 + 0.5) * 2.4 - 6.8;
      const gullyWeight = THREE.MathUtils.clamp(1 - Math.abs(x - gullyCenter) / 3.8, 0, 1);
      const rockyFlat = THREE.MathUtils.clamp(1 - Math.hypot(x + 7.2, z + 3.4) / 6.8, 0, 1);
      const dryClayFlat = THREE.MathUtils.clamp(1 - Math.hypot(x - 6.5, z - 8.2) / 5.6, 0, 1);
      const slopeRock = THREE.MathUtils.clamp((slope - 0.22) * 1.4, 0, 0.35);

      let rVal = THREE.MathUtils.lerp(0.84, 1.06, crestLift) + sunFace * 0.14;
      let gVal = THREE.MathUtils.lerp(0.76, 1.02, crestLift) + sunFace * 0.12;
      let bVal = THREE.MathUtils.lerp(0.64, 0.92, crestLift) + sunFace * 0.08;

      // Dry-earth brownish-ochre wash & clay basins
      const dryEarthMix = Math.max(gullyWeight * 0.75, dryClayFlat * 0.65) + (1 - soilNoise) * 0.18;
      rVal -= dryEarthMix * 0.11;
      gVal -= dryEarthMix * 0.12;
      bVal -= dryEarthMix * 0.11;

      // Pale sandy-limestone dusty gravel flat
      rVal = THREE.MathUtils.lerp(rVal, 0.92, rockyFlat * 0.35 + slopeRock * 0.35);
      gVal = THREE.MathUtils.lerp(gVal, 0.86, rockyFlat * 0.35 + slopeRock * 0.35);
      bVal = THREE.MathUtils.lerp(bVal, 0.76, rockyFlat * 0.35 + slopeRock * 0.35);

      // Subtle contact darkening around oasis damp sand
      const wetMult = 1 - wetRim * 0.35;
      rVal *= wetMult;
      gVal *= wetMult * (1 - wetRim * 0.03);
      bVal *= wetMult * (1 - wetRim * 0.05);

      tmpCol.setRGB(
        THREE.MathUtils.clamp(rVal, 0.48, 1.12),
        THREE.MathUtils.clamp(gVal, 0.42, 1.07),
        THREE.MathUtils.clamp(bVal, 0.35, 1.0),
      );
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    } else if (colors && sceneId === 'sawah') {
      // Realistic Indonesian terraced paddy vertex shading with baked crevice AO:
      // distinct differentiation between wet flooded mud basins, planted paddy loam,
      // grassy/mossy earthen pematang bunds, sloped verdant terrace risers, & lush countryside hills
      const sample = getSawahTerraceSample(x, z);
      const distR = Math.hypot(x, z);
      const outerMeadow = THREE.MathUtils.clamp((distR - 23.0) / 14.0, 0, 1);

      const soilPatch =
        0.5 +
        0.5 *
          (Math.sin(x * 0.21 + z * 0.15 + 0.6) * 0.55 +
            Math.cos(x * 0.13 - z * 0.23 + 1.4) * 0.45);
      const grassNoise =
        0.5 +
        0.5 *
          (Math.sin(x * 0.42 - z * 0.34 + 0.8) * 0.6 +
            Math.cos(x * 0.27 + z * 0.38) * 0.4);

      // Base moist cultivated paddy soil (rich dark wet mud to warm tilled brown loam)
      let rVal = THREE.MathUtils.lerp(0.68, 0.96, soilPatch);
      let gVal = THREE.MathUtils.lerp(0.65, 0.91, soilPatch);
      let bVal = THREE.MathUtils.lerp(0.54, 0.76, soilPatch);

      if (sample.plotVariant === 'water' && sample.isBund < 0.35 && sample.isRiser < 0.35) {
        // Dark wet submerged paddy mud beneath shallow mirror water
        rVal *= 0.62;
        gVal *= 0.66;
        bVal *= 0.62;
      } else if (sample.plotVariant === 'young_paddy') {
        // Fresh damp soil with subtle mossy green undertone under young shoots
        rVal = THREE.MathUtils.lerp(rVal, 0.62, 0.32);
        gVal = THREE.MathUtils.lerp(gVal, 0.88, 0.38);
        bVal = THREE.MathUtils.lerp(bVal, 0.46, 0.32);
      } else if (sample.plotVariant === 'lush_paddy') {
        // Rich shaded humid paddy earth beneath lush rice canopy
        rVal = THREE.MathUtils.lerp(rVal, 0.54, 0.38);
        gVal = THREE.MathUtils.lerp(gVal, 0.82, 0.44);
        bVal = THREE.MathUtils.lerp(bVal, 0.42, 0.36);
      } else if (sample.plotVariant === 'ripening_paddy') {
        // Slightly drier warm golden-loam beneath ripening paddy
        rVal = THREE.MathUtils.lerp(rVal, 0.86, 0.32);
        gVal = THREE.MathUtils.lerp(gVal, 0.92, 0.35);
        bVal = THREE.MathUtils.lerp(bVal, 0.54, 0.32);
      }

      // Raised rounded earthen pematang bunds: blend warm footpath clay top + velvety mossy green edges!
      if (sample.isBund > 0.02) {
        const bundClay = sample.isBund * (0.45 + 0.35 * (1 - grassNoise));
        const bundGrass = sample.isBund * (0.42 + 0.48 * grassNoise);
        rVal = THREE.MathUtils.lerp(rVal, 0.92, bundClay * 0.55);
        gVal = THREE.MathUtils.lerp(gVal, 0.84, bundClay * 0.55);
        bVal = THREE.MathUtils.lerp(bVal, 0.66, bundClay * 0.55);

        rVal = THREE.MathUtils.lerp(rVal, 0.56, bundGrass * 0.62);
        gVal = THREE.MathUtils.lerp(gVal, 0.95, bundGrass * 0.68);
        bVal = THREE.MathUtils.lerp(bVal, 0.42, bundGrass * 0.62);
      }

      // Sloped terrace embankment walls (risers): lush tropical grass & moss draping down the step face!
      if (sample.isRiser > 0.02) {
        const riserGrass = sample.isRiser * (0.68 + 0.25 * grassNoise);
        rVal = THREE.MathUtils.lerp(rVal, 0.46, riserGrass);
        gVal = THREE.MathUtils.lerp(gVal, 0.86, riserGrass);
        bVal = THREE.MathUtils.lerp(bVal, 0.36, riserGrass);
      }

      // Baked Ambient Occlusion crevice darkening at the base of every terrace embankment & bund foot!
      const baseCrevice =
        (sample.tierFrac > 0.72 && sample.tierFrac < 0.86 ? Math.sin(((sample.tierFrac - 0.72) / 0.14) * Math.PI) : 0) *
        0.22;
      const bundFootAO =
        (sample.tierFrac > 0.14 && sample.tierFrac < 0.24 ? Math.sin(((sample.tierFrac - 0.14) / 0.1) * Math.PI) : 0) *
        0.13;
      const aoMult = 1 - Math.max(baseCrevice, bundFootAO);
      rVal *= aoMult;
      gVal *= aoMult;
      bVal *= aoMult;

      // Darken wet stream-edge mud & submerged river silt
      if (sample.isStream > 0.01) {
        const wetDark = 1 - sample.isStream * 0.42;
        rVal *= wetDark;
        gVal *= wetDark * (1 + sample.isStream * 0.06);
        bVal *= wetDark * (1 + sample.isStream * 0.09);
      }

      // Lush grassy green countryside foothills beyond the terraced arena
      rVal = THREE.MathUtils.lerp(rVal, 0.52, outerMeadow * 0.78);
      gVal = THREE.MathUtils.lerp(gVal, 0.92, outerMeadow * 0.78);
      bVal = THREE.MathUtils.lerp(bVal, 0.44, outerMeadow * 0.78);

      tmpCol.setRGB(
        THREE.MathUtils.clamp(rVal, 0.28, 1.08),
        THREE.MathUtils.clamp(gVal, 0.34, 1.1),
        THREE.MathUtils.clamp(bVal, 0.24, 0.94),
      );
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    } else if (colors && sceneId === 'pegunungan') {
      // Photorealistic damp mountain forest floor vertex shading:
      // dark wet slate riverbed, velvety moss riverbanks, rich pine-needle humus & leaf-litter clearings,
      // cool grey-brown alpine rock exposures on steep valley slopes, and natural crevice AO
      const rcx = mountainRiverCenterX(z);
      const rhw = mountainRiverHalfWidth(z);
      const waterY = mountainRiverSurfaceY(z);
      const distFromRiver = Math.abs(x - rcx);

      const hDx = groundHeightAt('pegunungan', x + 0.75, z) - groundHeightAt('pegunungan', x - 0.75, z);
      const hDz = groundHeightAt('pegunungan', x, z + 0.75) - groundHeightAt('pegunungan', x, z - 0.75);
      const slope = Math.hypot(hDx, hDz);

      const mossNoise =
        0.5 +
        0.5 *
          (Math.sin(x * 0.26 + z * 0.19 + 0.5) * 0.55 +
            Math.cos(x * 0.15 - z * 0.28 + 1.2) * 0.45);
      const dapple =
        0.5 +
        0.5 *
          (Math.sin(x * 0.34 - z * 0.22) * 0.6 + Math.cos(x * 0.19 + z * 0.31 + 0.8) * 0.4);

      // Rich organic mountain forest floor (damp humus loam + moss + dappled sunlight)
      let rVal = THREE.MathUtils.lerp(0.68, 0.96, dapple);
      let gVal = THREE.MathUtils.lerp(0.76, 1.04, dapple);
      let bVal = THREE.MathUtils.lerp(0.58, 0.84, dapple);

      // Lush damp moss carpets near humid banks & mossy pockets
      const bankMoss = THREE.MathUtils.clamp(1 - Math.abs(distFromRiver - (rhw + 1.35)) / 3.4, 0, 1);
      const mossMix = THREE.MathUtils.clamp(bankMoss * 0.78 + mossNoise * 0.42, 0, 1);
      rVal = THREE.MathUtils.lerp(rVal, 0.54, mossMix * 0.58);
      gVal = THREE.MathUtils.lerp(gVal, 0.96, mossMix * 0.62);
      bVal = THREE.MathUtils.lerp(bVal, 0.46, mossMix * 0.56);

      // Warm pine-needle & fallen leaf-litter pockets under trees
      const litterPatch = THREE.MathUtils.clamp((1 - mossNoise) * (1 - bankMoss * 0.7), 0, 1);
      rVal = THREE.MathUtils.lerp(rVal, 0.92, litterPatch * 0.38);
      gVal = THREE.MathUtils.lerp(gVal, 0.78, litterPatch * 0.38);
      bVal = THREE.MathUtils.lerp(bVal, 0.56, litterPatch * 0.38);

      // Exposed grey-brown alpine rock on steep valley slopes & high rocky foothills
      const rockExpose = THREE.MathUtils.clamp((slope - 0.32) * 1.45 + Math.max(0, y - 3.6) * 0.14, 0, 0.85);
      rVal = THREE.MathUtils.lerp(rVal, 0.76, rockExpose);
      gVal = THREE.MathUtils.lerp(gVal, 0.78, rockExpose);
      bVal = THREE.MathUtils.lerp(bVal, 0.77, rockExpose);

      // Darkened damp soil & cool wet river stones near waterline & submerged riverbed
      const heightAboveWater = y - waterY;
      const wetEdge = THREE.MathUtils.clamp(1 - (heightAboveWater + 0.05) / 0.55, 0, 1);
      const submerge = THREE.MathUtils.clamp((waterY - y) / 0.52, 0, 1);
      const wetDark = 1 - wetEdge * 0.34 - submerge * 0.16;
      rVal *= wetDark * (1 - submerge * 0.14);
      gVal *= wetDark * (1 - submerge * 0.03);
      bVal *= wetDark * (1 + submerge * 0.06);

      tmpCol.setRGB(
        THREE.MathUtils.clamp(rVal, 0.24, 1.08),
        THREE.MathUtils.clamp(gVal, 0.29, 1.1),
        THREE.MathUtils.clamp(bVal, 0.24, 1.02),
      );
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
  }
  if (colors) {
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap: lowPower ? null : bumpMap,
    bumpScale:
      sceneId === 'piramida'
        ? 0.05
        : sceneId === 'hutan'
          ? 0.28
          : sceneId === 'laut'
            ? 0.32
            : sceneId === 'gurun'
              ? 0.36
              : sceneId === 'sawah'
                ? 0.24
                : sceneId === 'pegunungan'
                  ? 0.32
                  : 0.22,
    roughness:
      sceneId === 'piramida'
        ? 0.62
        : sceneId === 'hutan'
          ? 0.8
          : sceneId === 'laut'
            ? 0.84
            : sceneId === 'gurun'
              ? 0.93
              : sceneId === 'sawah'
                ? 0.86
                : sceneId === 'pegunungan'
                  ? 0.87
                  : 0.88,
    metalness: sceneId === 'piramida' ? 0.15 : sceneId === 'gurun' ? 0.01 : 0.03,
    vertexColors: useVertexTint,
    envMapIntensity:
      sceneId === 'hutan'
        ? 0.75
        : sceneId === 'laut'
          ? 0.68
          : sceneId === 'gurun'
            ? 0.46
            : sceneId === 'sawah'
              ? 0.58
              : sceneId === 'pegunungan'
                ? 0.66
                : 1.0,
  });

  // Lightweight world-space macro breakup & wind-ripple tonal modulation for gurun so texture tiling is never visible
  if (sceneId === 'gurun') {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vDesertWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vDesertWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vDesertWorldPos;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float macroA = sin(vDesertWorldPos.x * 0.19 + sin(vDesertWorldPos.z * 0.13) * 1.4) * cos(vDesertWorldPos.z * 0.17 - vDesertWorldPos.x * 0.08);
          float macroB = sin(vDesertWorldPos.x * 0.52 - vDesertWorldPos.z * 0.44) * cos(vDesertWorldPos.z * 0.39 + vDesertWorldPos.x * 0.27);
          // Multi-directional subtle wind-ripple relief shimmer in open sandy zones
          float rippleAngle = sin(vDesertWorldPos.x * 0.11 + vDesertWorldPos.z * 0.09) * 0.8;
          float rCoord = vDesertWorldPos.x * cos(rippleAngle) + vDesertWorldPos.z * sin(rippleAngle);
          float windRipple = sin(rCoord * 6.2 + sin(vDesertWorldPos.z * 0.85) * 1.3) * 0.032;
          float dryMask = smoothstep(-0.35, 0.55, macroA);
          vec3 warmOchreTint = vec3(1.04, 0.99, 0.92);
          vec3 dryEarthTint = vec3(0.91, 0.85, 0.78);
          diffuseColor.rgb *= mix(dryEarthTint, warmOchreTint, dryMask);
          diffuseColor.rgb *= (1.0 + macroB * 0.045 + windRipple * dryMask);`,
        );
    };
    mat.customProgramCacheKey = () => 'gurun_terrain_breakup_v1';
  } else if (sceneId === 'sawah') {
    // World-space macro organic wet-loam / moss / damp-mud breakup + PBR roughness variation
    // so terraced paddy soil never tiles and wet mud vs grassy earthen bunds react naturally to sunlight
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vSawahWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vSawahWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vSawahWorldPos;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float sMacroA = sin(vSawahWorldPos.x * 0.21 + cos(vSawahWorldPos.z * 0.17) * 1.4) * cos(vSawahWorldPos.z * 0.19 - vSawahWorldPos.x * 0.12);
          float sMacroB = sin(vSawahWorldPos.x * 0.72 - vSawahWorldPos.z * 0.61) * cos(vSawahWorldPos.z * 0.54 + vSawahWorldPos.x * 0.39);
          float sFine = sin(vSawahWorldPos.x * 2.4 + vSawahWorldPos.z * 1.9) * cos(vSawahWorldPos.z * 2.2 - vSawahWorldPos.x * 1.6);
          float dampMask = smoothstep(-0.28, 0.62, sMacroA);
          vec3 dampMudTint = vec3(0.84, 0.81, 0.73);
          vec3 mossyLoamTint = vec3(0.97, 1.04, 0.88);
          diffuseColor.rgb *= mix(dampMudTint, mossyLoamTint, dampMask);
          diffuseColor.rgb *= (1.0 + sMacroB * 0.048 + sFine * 0.022);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float wetPatch = smoothstep(0.15, -0.55, sin(vSawahWorldPos.x * 0.27 + cos(vSawahWorldPos.z * 0.23) * 1.2));
          roughnessFactor = clamp(roughnessFactor - wetPatch * 0.18, 0.62, 0.95);`,
        );
    };
    mat.customProgramCacheKey = () => 'sawah_terrain_breakup_v2';
  } else if (sceneId === 'pegunungan') {
    // World-space organic forest-floor breakup + wet riverbank sheen modulation for Pegunungan
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vMtnWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vMtnWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vMtnWorldPos;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float mMacroA = sin(vMtnWorldPos.x * 0.19 + cos(vMtnWorldPos.z * 0.15) * 1.45) * cos(vMtnWorldPos.z * 0.17 - vMtnWorldPos.x * 0.11);
          float mMacroB = sin(vMtnWorldPos.x * 0.68 - vMtnWorldPos.z * 0.57) * cos(vMtnWorldPos.z * 0.49 + vMtnWorldPos.x * 0.41);
          float mFine = sin(vMtnWorldPos.x * 2.6 + vMtnWorldPos.z * 2.1) * cos(vMtnWorldPos.z * 2.3 - vMtnWorldPos.x * 1.8);
          float mossPatch = smoothstep(-0.32, 0.58, mMacroA);
          vec3 humusTint = vec3(0.89, 0.84, 0.76);
          vec3 mossTint = vec3(0.92, 1.05, 0.88);
          diffuseColor.rgb *= mix(humusTint, mossTint, mossPatch);
          diffuseColor.rgb *= (1.0 + mMacroB * 0.055 + mFine * 0.025);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float rCenterX = sin(vMtnWorldPos.z * 0.095 - 0.35) * 3.1 + sin(vMtnWorldPos.z * 0.045 + 0.8) * 1.4 - 0.6;
          float rHalfW = 2.55 + sin(vMtnWorldPos.z * 0.17 + 0.9) * 0.55 + cos(vMtnWorldPos.z * 0.31 - 0.4) * 0.28;
          float riverWetMask = smoothstep(rHalfW + 1.55, rHalfW - 0.2, abs(vMtnWorldPos.x - rCenterX));
          float dampNoise = smoothstep(-0.1, 0.6, sin(vMtnWorldPos.x * 0.35 + vMtnWorldPos.z * 0.28));
          roughnessFactor = clamp(roughnessFactor - riverWetMask * 0.34 - dampNoise * 0.08, 0.44, 0.94);`,
        );
    };
    mat.customProgramCacheKey = () => 'pegunungan_terrain_breakup_v1';
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = `terrain_${sceneId}`;
  return mesh;
}

export function buildWaterLayer(sceneId: SceneId): THREE.Mesh | null {
  if (sceneId === 'hutan') {
    // Hutan uses the upgraded animated rainforest river inside SumatranRainforestRig
    return null;
  }

  if (sceneId === 'laut') {
    // Laut uses the upgraded animated Snell's Window ocean surface inside UnderwaterOceanRig
    return null;
  }

  if (sceneId === 'sawah') {
    // Sawah uses the upgraded translucent rippling irrigation stream inside SawahBiomeRig
    return null;
  }

  if (sceneId === 'gurun') {
    // Gurun uses the upgraded shimmering oasis pool with wet shoreline & reeds inside DesertBiomeRig
    return null;
  }

  return null;
}
