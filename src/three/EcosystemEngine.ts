import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BIOMES } from '../data/ecosystemData';
import {
  AnimalModelType,
  BiomeId,
  DisturbanceMode,
  SceneId,
  SelectedEntity,
  SpeciesData,
  TimeOfDay,
  TrophicRole,
} from '../types/ecosystem';
import { animateAnimalParts, AnimatedActorParts, createAnimalModel } from './models/animals';
import {
  createAgavePlant,
  createCactus,
  createContactShadow,
  createCoralCluster,
  createJoshuaTree,
  createKelpCluster,
  createMushroomCluster,
  createOasisPalm,
  createPineTree,
  createRiceClump,
  createRockOutcrop,
  createSunOrb,
} from './models/flora';
import { customAssetStore, FloraSlotId } from './customAssets';
import {
  buildInteractiveFoodPyramid,
  PyramidSceneRig,
  updateInteractiveFoodPyramid,
} from './pyramidBuilder';
import {
  buildSumatranRainforestLayer,
  ClimbableTreeTarget,
  createSumatranHeroTree,
  SumatranRainforestRig,
  updateSumatranRainforest,
} from './sumatranRainforest';
import {
  buildDesertBiomeLayer,
  DesertBiomeRig,
  updateDesertBiome,
} from './desertBiome';
import {
  buildSawahBiomeLayer,
  SawahBiomeRig,
  updateSawahBiome,
} from './sawahBiome';
import {
  buildMountainBiomeLayer,
  createMountainHeroTree,
  MountainBiomeRig,
  updateMountainBiome,
} from './mountainBiome';
import {
  buildNoConsumerEffects,
  NoConsumerEffectsRig,
  updateNoConsumerEffects,
} from './noConsumerEffects';
import {
  buildTerrainMesh,
  buildWaterLayer,
  getSawahTerraceSample,
  groundHeightAt,
  mountainRiverCenterX,
  mountainRiverHalfWidth,
  sawahStreamCenterZ,
  sawahStreamHalfWidth,
} from './terrain';
import { createContactShadowTexture, createGroundTextures } from './textures';
import {
  applyUnderwaterCausticsToMaterial,
  buildUnderwaterOceanLayer,
  computeUnderwaterDepthProfile,
  UnderwaterCausticsUniforms,
  UnderwaterOceanRig,
  updateUnderwaterOcean,
} from './underwaterOcean';
import { RainforestWildlifeSystem } from './wildlifeAI';
import { SawahFoodChainSystem, SawahProducerRef } from './sawahFoodChainAI';
import {
  DesertFoodChainSystem,
  FoodChainProducerRef,
  MountainFoodChainSystem,
  OceanFoodChainSystem,
} from './ecosystemFoodChainAI';

export type CameraMode = 'orbit' | 'fp';

/**
 * Software WebGL detection via renderer string probe (never user agent).
 */
function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Detects phones, iPads, and touch tablets so Mode Ringan activates automatically.
 */
export function detectMobileOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Tablet|Mobile/i.test(ua);
  // Modern iPadOS reports MacIntel with multi-touch support
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return coarse || isMobileUa || isIpadOs || window.innerWidth < 1024;
}

interface StaticObstacle {
  x: number;
  z: number;
  radius: number;
}

interface BiomeActorInstance {
  group: THREE.Group;
  parts?: AnimatedActorParts;
  modelType: AnimalModelType;
  role: TrophicRole;
  species: SpeciesData;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  wobbleAmp: number;
  wobbleFreq: number;
  altitude: number;
  isUnderwater: boolean;
  baseScale: number;
  currentScale: number;
  active: boolean;
  patrolCurve?: THREE.CatmullRomCurve3;
  patrolLength?: number;
  patrolProgress?: number;
  patrolSpeed?: number;
  posX: number;
  posZ: number;
  headingY: number;
  bodyRadius: number;
  walkSpeedMps: number;
  runSpeedMps: number;
  steerBias: number;
  mixer?: THREE.AnimationMixer;
  action?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  actions?: Record<string, THREE.AnimationAction>;
  isRunning: boolean;
  runBlend: number;
  gaitTimer: number;
  chaseRole?: 'runner' | 'chaser' | 'grazer';
  chaseSlot?: number;
  laneOffset: number;
  currentPitch: number;
  currentBank: number;
  moveWeight: number;
  isPaused: boolean;
  hopTimer: number;
  hopsRemaining: number;
  defendPose: boolean;
  defendBlend: number;
}

interface ProducerProp {
  group: THREE.Group;
  baseScale: number;
  index: number;
  total: number;
  swayPhase: number;
}

interface EnergyParticle {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  offset: number;
  speed: number;
  segmentIndex: number;
  baseScale: number;
}

// Verified 100%-dry sunlit forest trails in Hutan Tropis (min terrain height > +0.26m, water at -0.22m)
const HUTAN_CHASE_LOOP: Array<[number, number]> = [
  [6.2, 13.8],
  [14.2, 11.8],
  [18.8, 5.4],
  [18.5, -4.2],
  [13.4, -9.8],
  [9.4, -3.2],
  [7.8, 5.2],
];

const HUTAN_MEADOW_LOOP: Array<[number, number]> = [
  [-9.5, 17.5],
  [0.5, 16.5],
  [9.8, 15.8],
  [11.4, 20.5],
  [0.8, 21.4],
  [-8.8, 20.8],
];

// Module-scope scratch math & color objects (ZERO GC allocations inside requestAnimationFrame)
const _scratchVec3 = new THREE.Vector3();
const _scratchNextVec3 = new THREE.Vector3();
const _scratchTanVec3 = new THREE.Vector3();
const _navFwdVec = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3(21, 12, 21);
const _targetCamLook = new THREE.Vector3(0, 1.4, 0);
const _fogColorTarget = new THREE.Color();
const _skyColorTarget = new THREE.Color();
const _keyColorTarget = new THREE.Color();
const _hemiSkyTarget = new THREE.Color();
const _hemiGndTarget = new THREE.Color();
const _tintMorningSky = new THREE.Color(0x9bd3c8);
const _tintMorningKey = new THREE.Color(0xffdfa8);
const _tintNoonSky = new THREE.Color(0x9ed4f0);
const _tintEveningSky = new THREE.Color(0x7c3f2c);
const _tintEveningKey = new THREE.Color(0xff9248);
const _tintNoConsumerLand = new THREE.Color(0x9cb38a);
const _tintNoConsumerOcean = new THREE.Color(0x1b4d3e);
const _occHuntFocus = new THREE.Vector3();
const _occSelectedPos = new THREE.Vector3();
const _occCamFwd = new THREE.Vector3();
const _desertPoseHint = { walkWeight: 1 };
const _labelProjVec = new THREE.Vector3();
const _labelBox = new THREE.Box3();
const _highlightColor = new THREE.Color();
const _rimColorTarget = new THREE.Color();
const _rimPosTarget = new THREE.Vector3();
const _riceTintTarget = new THREE.Color();
const _focusDirVec = new THREE.Vector3();
const _tintSawahPest = new THREE.Color(0xcab68c);

interface HighlightedMeshEntry {
  mesh: THREE.Mesh;
  originalMaterial: THREE.Material | THREE.Material[];
  clonedMaterials: THREE.MeshStandardMaterial[];
  baseEmissiveHex: number[];
  baseEmissiveIntensity: number[];
}

export class EcosystemEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private lowPowerMode: boolean;
  private maxAnisotropy: number;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private tabHidden = false;

  // Lighting rig
  private ambientLight: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  // Scene state
  private currentSceneId: SceneId = 'hutan';
  private disturbance: DisturbanceMode = 'seimbang';
  private timeOfDay: TimeOfDay = 'pagi';
  private showEnergyFlow = false;
  private pyramidExplodeTarget = 0;
  private pyramidExplodeCurrent = { value: 0 };

  private camTransitionActive = false;
  private cameraMode: CameraMode = 'orbit';
  private fpPos = new THREE.Vector3(12.2, 2.2, 12.6);
  private fpYaw = 0.65;
  private fpPitch = -0.05;
  private fpDragging = false;
  private fpLastDrag = { x: 0, y: 0 };
  private fpKeys = { fwd: false, back: false, left: false, right: false };
  private fpTouchMove = { fwd: 0, strafe: 0 };

  // Scene contents
  private activeWorldGroup = new THREE.Group();
  private actors: BiomeActorInstance[] = [];
  private staticObstacles: StaticObstacle[] = [];
  private producers: ProducerProp[] = [];
  private decomposerProps: Array<{ group: THREE.Group; baseScale: number; phase: number }> = [];
  private energyParticles: EnergyParticle[] = [];
  private clickables: THREE.Object3D[] = [];
  private mixers: THREE.AnimationMixer[] = [];
  private pyramidRig: PyramidSceneRig | null = null;
  private rainforestRig: SumatranRainforestRig | null = null;
  private rainforestWildlife: RainforestWildlifeSystem | null = null;
  private climbableTrees: ClimbableTreeTarget[] = [];
  private desertRig: DesertBiomeRig | null = null;
  private sawahRig: SawahBiomeRig | null = null;
  private mountainRig: MountainBiomeRig | null = null;
  private sawahFoodChain: SawahFoodChainSystem | null = null;
  private oceanFoodChain: OceanFoodChainSystem | null = null;
  private mountainFoodChain: MountainFoodChainSystem | null = null;
  private desertFoodChain: DesertFoodChainSystem | null = null;
  private noConsumerRig: NoConsumerEffectsRig | null = null;
  private underwaterRig: UnderwaterOceanRig | null = null;
  private underwaterCausticsUniforms: UnderwaterCausticsUniforms | null = null;
  private currentUnderwaterDepth = 0.35;
  private onUnderwaterDepthChange: ((depth01: number) => void) | null = null;
  private sunOrb: THREE.Group | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private ambientDust: THREE.Points | null = null;
  private contactShadowTex: THREE.CanvasTexture;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private selectionRing: THREE.Mesh;
  private selectedTargetObj: THREE.Object3D | null = null;
  private selectedLabelEl: HTMLElement | null = null;
  private selectedLabelHeightOffset = 1.25;
  private highlightEntries: HighlightedMeshEntry[] = [];
  private highlightGlowCurrent = 0;
  private highlightTintHex = 0x34d399;
  private sawahRiceBaseColors = new WeakMap<THREE.MeshStandardMaterial, number>();
  private sawahSeenRiceMats = new Set<THREE.MeshStandardMaterial>();
  private unsubscribeAssets: (() => void) | null = null;

  // Raycasting
  private desertGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private desertTapPoint = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private onSelectEntity: (entity: SelectedEntity | null) => void;
  private onWebGLContextLost?: () => void;

  // Bound listeners
  private boundResize: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerCancel: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;
  private boundVisibilityChange: () => void;

  constructor(
    container: HTMLElement,
    onSelectEntity: (entity: SelectedEntity | null) => void,
    onWebGLContextLost?: () => void,
    initialLowPower?: boolean,
  ) {
    this.container = container;
    this.onSelectEntity = onSelectEntity;
    this.onWebGLContextLost = onWebGLContextLost;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.lowPowerMode = initialLowPower ?? detectMobileOrTablet();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.lowPowerMode,
      powerPreference: this.lowPowerMode ? 'low-power' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.applyRendererQualitySettings();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.maxAnisotropy = this.lowPowerMode ? 2 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    // Prevent browser scroll/zoom bounce when dragging on phones & iPads
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x1f362c, 0.018);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x1f362c);

    // Studio RoomEnvironment via PMREMGenerator for natural indirect reflections (non-plastic shading)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.2, 300);
    this.camera.position.set(21, 12, 21);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.85;
    this.controls.screenSpacePanning = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 5.0;
    this.controls.maxDistance = 48;
    this.controls.target.set(0, 1.4, 0);
    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });

    // Three-Point Lighting + RoomEnvironment IBL (Key Directional + Sky/Ground Hemisphere + Opposing Rim Light)
    this.ambientLight = new THREE.AmbientLight(0xc2ddc7, 0.14);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x9bc4b4, 0x2b3e24, 0.82);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffeac0, 1.9);
    this.keyLight.position.set(20, 24, 10);
    this.keyLight.castShadow = !this.isSoftwareGl && !this.lowPowerMode;
    const shadowRes = this.lowPowerMode ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.radius = 4.0;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 105;
    const d = 32;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.028;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9cd3ff, 0.62);
    this.rimLight.position.set(-18, 12.5, -14);
    this.scene.add(this.rimLight);

    this.contactShadowTex = createContactShadowTexture();

    const ringGeo = new THREE.RingGeometry(0.9, 1.15, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.scene.add(this.activeWorldGroup);

    // Bind events
    this.boundResize = this.handleResize.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerCancel = () => {
      this.fpDragging = false;
    };
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.onWebGLContextLost?.();
    };
    this.boundContextRestored = () => {
      this.loadScene(this.currentSceneId);
    };
    this.boundVisibilityChange = () => {
      this.tabHidden = document.hidden;
      if (!this.tabHidden && !this.disposed) {
        this.clock.getDelta(); // reset delta spike after returning to tab
      }
    };

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.addEventListener('pointercancel', this.boundPointerCancel);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.loadScene('hutan');
    this.unsubscribeAssets = customAssetStore.subscribe(() => {
      if (!this.disposed) {
        this.loadScene(this.currentSceneId, true);
      }
    });
    void customAssetStore.preloadConfiguredCodeAssets();
    this.startLoop();
  }

  private applyRendererQualitySettings(): void {
    // On phones/iPads (Retina DPR 2-3), capping at 1.0 cuts GPU fragment work by 4x-9x!
    const targetDpr =
      this.isSoftwareGl || this.lowPowerMode
        ? 1
        : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(targetDpr);

    const shadowsOn = !this.isSoftwareGl && !this.lowPowerMode;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.keyLight) {
      this.keyLight.castShadow = shadowsOn;
    }
  }

  public setLowPowerMode(enabled: boolean): void {
    if (this.lowPowerMode === enabled) return;
    this.lowPowerMode = enabled;
    this.applyRendererQualitySettings();
    this.loadScene(this.currentSceneId);
  }

  public setScene(sceneId: SceneId): void {
    if (sceneId === this.currentSceneId) return;
    this.loadScene(sceneId);
  }

  public setUnderwaterDepthListener(listener: ((depth01: number) => void) | null): void {
    this.onUnderwaterDepthChange = listener;
  }

  public setDisturbance(mode: DisturbanceMode): void {
    this.disturbance = mode;
    if (this.currentSceneId !== 'piramida') {
      this.applyDisturbancePopulations();
    }
  }

  public setTimeOfDay(time: TimeOfDay): void {
    this.timeOfDay = time;
  }

  public setShowEnergyFlow(show: boolean): void {
    this.showEnergyFlow = show;
  }

  public setPyramidExplode(amount: number): void {
    this.pyramidExplodeTarget = THREE.MathUtils.clamp(amount, 0, 1);
  }

  public setSelectedLabelElement(el: HTMLElement | null): void {
    this.selectedLabelEl = el;
    if (el && !this.selectedTargetObj) {
      el.style.opacity = '0';
    }
  }

  public clearSelection(): void {
    this.clearSelectionHighlight();
    this.selectedTargetObj = null;
    this.selectionRing.visible = false;
    if (this.selectedLabelEl) {
      this.selectedLabelEl.style.opacity = '0';
    }
  }

  private clearSelectionHighlight(): void {
    for (let i = 0; i < this.highlightEntries.length; i++) {
      const entry = this.highlightEntries[i];
      entry.mesh.material = entry.originalMaterial;
      for (let m = 0; m < entry.clonedMaterials.length; m++) {
        entry.clonedMaterials[m].dispose();
      }
    }
    this.highlightEntries = [];
    this.highlightGlowCurrent = 0;
  }

  private applySelectionHighlight(rootObj: THREE.Object3D, category?: string): void {
    this.clearSelectionHighlight();
    this.highlightTintHex =
      category === 'piramida' || category === 'abiotik'
        ? 0xf59e0b
        : category === 'konsumen3' || category === 'konsumen2'
          ? 0xf97316
          : 0x34d399;

    const visited = new Set<THREE.Mesh>();
    rootObj.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      if (visited.has(mesh)) return;
      visited.add(mesh);

      const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const hasStandard = rawMats.some(
        (m) => m && ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial),
      );
      if (!hasStandard) return;

      const originalMaterial = mesh.material;
      const clonedMaterials: THREE.MeshStandardMaterial[] = [];
      const baseEmissiveHex: number[] = [];
      const baseEmissiveIntensity: number[] = [];

      const nextMats = rawMats.map((m) => {
        if (m && ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial)) {
          const clone = (m as THREE.MeshStandardMaterial).clone();
          clone.userData = { ...(m.userData || {}), shared: false, __highlightClone: true };
          clonedMaterials.push(clone);
          baseEmissiveHex.push(clone.emissive.getHex());
          baseEmissiveIntensity.push(clone.emissiveIntensity ?? 0);
          return clone;
        }
        return m;
      });

      mesh.material = Array.isArray(originalMaterial) ? nextMats : nextMats[0];
      this.highlightEntries.push({
        mesh,
        originalMaterial,
        clonedMaterials,
        baseEmissiveHex,
        baseEmissiveIntensity,
      });
    });

    // Compute head/top anchor height once per selection (zero per-frame Box3 overhead)
    rootObj.updateWorldMatrix(true, true);
    rootObj.getWorldPosition(_scratchVec3);
    _labelBox.setFromObject(rootObj);
    if (!_labelBox.isEmpty()) {
      const topDelta = _labelBox.max.y - _scratchVec3.y;
      this.selectedLabelHeightOffset = THREE.MathUtils.clamp(topDelta + 0.35, 0.75, 4.2);
    } else {
      this.selectedLabelHeightOffset = 1.25;
    }
  }

  private focusCameraOnObject(rootObj: THREE.Object3D): void {
    if (this.cameraMode !== 'orbit') return;
    rootObj.getWorldPosition(_scratchVec3);
    const focusY = _scratchVec3.y + Math.min(1.1, this.selectedLabelHeightOffset * 0.48);

    // Keep current camera azimuth/elevation direction while gliding smoothly to a comfortable viewing distance
    _focusDirVec.subVectors(this.camera.position, this.controls.target);
    const currentDist = _focusDirVec.length();
    if (currentDist < 0.01) {
      _focusDirVec.set(1, 0.55, 1).normalize();
    } else {
      _focusDirVec.divideScalar(currentDist);
    }
    const desiredDist =
      this.currentSceneId === 'piramida'
        ? THREE.MathUtils.clamp(currentDist, 12.5, 18.0)
        : THREE.MathUtils.clamp(currentDist, 7.6, 13.8);

    let nextCamX = _scratchVec3.x + _focusDirVec.x * desiredDist;
    let nextCamY = focusY + Math.max(0.28, _focusDirVec.y) * desiredDist;
    let nextCamZ = _scratchVec3.z + _focusDirVec.z * desiredDist;

    if (this.currentSceneId !== 'piramida') {
      const minCamY = groundHeightAt(this.currentSceneId, nextCamX, nextCamZ) + 1.35;
      nextCamY = Math.max(nextCamY, minCamY);
    }
    this.moveCameraTo([nextCamX, nextCamY, nextCamZ], [_scratchVec3.x, focusY, _scratchVec3.z]);
  }

  private updateSelectionVisuals(t: number, dt: number): void {
    // 1. Smoothly ramp and breathe emissive highlight glow on selected 3D model
    if (this.highlightEntries.length > 0) {
      const targetGlow = 0.28 + Math.sin(t * 3.4) * 0.07;
      this.highlightGlowCurrent = THREE.MathUtils.damp(this.highlightGlowCurrent, targetGlow, 7.5, dt);
      _highlightColor.setHex(this.highlightTintHex);
      for (let i = 0; i < this.highlightEntries.length; i++) {
        const entry = this.highlightEntries[i];
        for (let m = 0; m < entry.clonedMaterials.length; m++) {
          const mat = entry.clonedMaterials[m];
          mat.emissive.setHex(entry.baseEmissiveHex[m]).lerp(_highlightColor, 0.85);
          mat.emissiveIntensity = entry.baseEmissiveIntensity[m] + this.highlightGlowCurrent;
        }
      }
    }

    // 2. Ground selection ring & 60fps 3D-to-screen animal name callout tracking
    if (!this.selectedTargetObj || !this.selectedTargetObj.visible) {
      if (this.selectedLabelEl) {
        this.selectedLabelEl.style.opacity = '0';
      }
      return;
    }

    this.selectedTargetObj.getWorldPosition(_scratchVec3);
    if (this.selectionRing.visible) {
      const ringPulse = 1.0 + Math.sin(t * 3.2) * 0.06;
      this.selectionRing.position.set(
        _scratchVec3.x,
        Math.max(0.08, _scratchVec3.y + 0.08 + Math.sin(t * 2.4) * 0.025),
        _scratchVec3.z,
      );
      this.selectionRing.scale.setScalar(ringPulse);
      this.selectionRing.rotation.z = t * 0.7;
    }

    if (this.selectedLabelEl) {
      _labelProjVec.set(
        _scratchVec3.x,
        _scratchVec3.y + this.selectedLabelHeightOffset,
        _scratchVec3.z,
      );
      _labelProjVec.project(this.camera);

      if (_labelProjVec.z > 1 || _labelProjVec.z < -1) {
        this.selectedLabelEl.style.opacity = '0';
      } else {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const rawX = (_labelProjVec.x * 0.5 + 0.5) * rect.width;
        const rawY = (-_labelProjVec.y * 0.5 + 0.5) * rect.height;
        const clampedX = THREE.MathUtils.clamp(rawX, 96, Math.max(96, rect.width - 96));
        const clampedY = THREE.MathUtils.clamp(rawY, 72, Math.max(72, rect.height - 96));
        this.selectedLabelEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
        this.selectedLabelEl.style.opacity = '1';
      }
    }
  }

  public setCameraMode(mode: CameraMode): void {
    const resolved: CameraMode = this.currentSceneId === 'piramida' ? 'orbit' : mode;
    if (this.cameraMode === resolved) return;
    this.cameraMode = resolved;
    this.fpDragging = false;
    this.fpKeys = { fwd: false, back: false, left: false, right: false };
    this.fpTouchMove = { fwd: 0, strafe: 0 };
    this.camTransitionActive = false;

    if (resolved === 'fp') {
      this.controls.enabled = false;
      this.initFirstPersonPose();
    } else {
      this.camera.rotation.order = 'XYZ';
      this.controls.enabled = true;
      this.resetCamera();
    }
  }

  public setFpMoveInput(fwd: number, strafe: number): void {
    this.fpTouchMove.fwd = fwd;
    this.fpTouchMove.strafe = strafe;
    if (fwd !== 0 || strafe !== 0) {
      this.camTransitionActive = false;
    }
  }

  private initFirstPersonPose(): void {
    const isHutan = this.currentSceneId === 'hutan';
    const startX = isHutan ? 15.2 : 14.2;
    const startZ = isHutan ? 15.6 : 14.2;
    const groundY = groundHeightAt(this.currentSceneId, startX, startZ);
    this.fpPos.set(startX, groundY + 1.68, startZ);

    const lookX = isHutan ? 4.2 : 0;
    const lookY = isHutan ? 2.4 : 1.8;
    const lookZ = isHutan ? 1.8 : 0;
    const dx = lookX - this.fpPos.x;
    const dy = lookY - this.fpPos.y;
    const dz = lookZ - this.fpPos.z;
    this.fpYaw = Math.atan2(-dx, -dz);
    this.fpPitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.65, 0.65);

    this.camera.position.copy(this.fpPos);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.fpPitch, this.fpYaw, 0);
  }

  public moveCameraTo(pos: [number, number, number], target: [number, number, number]): void {
    if (this.cameraMode === 'fp') {
      this.cameraMode = 'orbit';
      this.camera.rotation.order = 'XYZ';
      this.controls.enabled = true;
    }
    _targetCamPos.set(pos[0], pos[1], pos[2]);
    _targetCamLook.set(target[0], target[1], target[2]);
    this.camTransitionActive = true;
  }

  public resetCamera(): void {
    if (this.cameraMode === 'fp' && this.currentSceneId !== 'piramida') {
      this.initFirstPersonPose();
      return;
    }
    if (this.currentSceneId === 'piramida') {
      this.moveCameraTo([14.5, 9.2, 15.5], [0, 4.0, 0]);
    } else if (this.currentSceneId === 'hutan') {
      // Wide clear elevated rainforest panorama framing both banks, winding river, & spread-out wildlife
      this.moveCameraTo([16.5, 7.6, 18.8], [0.4, 1.35, 0.4]);
    } else if (this.currentSceneId === 'laut') {
      // Wide clear underwater panorama overlooking broad coral reefs, kelp forests, sharks, turtles, & schools of fish
      this.moveCameraTo([17.2, 6.2, 17.8], [0, 1.2, 0]);
    } else if (this.currentSceneId === 'sawah') {
      // Panoramic Indonesian terraced-paddy vista overlooking wide foreground & midground terraces, irrigation stream, & wildlife
      this.moveCameraTo([16.8, 9.2, 19.2], [0, 1.35, -1.8]);
    } else if (this.currentSceneId === 'pegunungan') {
      // Expansive alpine valley vista framing wide mossy banks, meandering clear mountain river, wildlife, & layered peaks
      this.moveCameraTo([13.5, 7.4, 21.0], [-0.6, 2.1, -3.5]);
    } else {
      // Broad desert vista spanning sweeping sand dunes, oasis, cacti, & widely dispersed desert fauna
      this.moveCameraTo([21.5, 12.2, 21.5], [0, 1.4, 0]);
    }
  }

  private clearActiveWorld(): void {
    this.clearSelectionHighlight();
    this.selectedTargetObj = null;
    this.selectionRing.visible = false;
    if (this.selectedLabelEl) {
      this.selectedLabelEl.style.opacity = '0';
    }
    this.actors = [];
    this.staticObstacles = [];
    this.producers = [];
    this.decomposerProps = [];
    this.energyParticles = [];
    this.clickables = [];
    this.mixers.forEach((mx) => mx.stopAllAction());
    this.mixers = [];
    this.pyramidRig = null;
    this.rainforestRig = null;
    this.rainforestWildlife = null;
    this.sawahFoodChain = null;
    this.oceanFoodChain = null;
    this.mountainFoodChain = null;
    this.desertFoodChain = null;
    this.climbableTrees = [];
    this.desertRig = null;
    this.sawahRig = null;
    this.mountainRig = null;
    this.noConsumerRig = null;
    this.underwaterRig = null;
    this.underwaterCausticsUniforms = null;
    this.sunOrb = null;
    this.waterMesh = null;
    this.ambientDust = null;

    // Dispose only scene-unique geometries/materials; keep shared pooled resources warm in VRAM!
    this.activeWorldGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints || (obj as THREE.LineSegments).isLineSegments) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.userData?.shared) {
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m || m.userData?.shared) return;
          m.dispose();
        });
      }
    });
    while (this.activeWorldGroup.children.length > 0) {
      this.activeWorldGroup.remove(this.activeWorldGroup.children[0]);
    }
  }

  private tagClickable(obj: THREE.Object3D, entity: SelectedEntity): void {
    obj.traverse((child) => {
      child.userData.entity = entity;
      child.userData.rootObject = obj;
    });
    this.clickables.push(obj);
  }

  private loadScene(sceneId: SceneId, preserveCamera = false): void {
    this.clearActiveWorld();
    this.currentSceneId = sceneId;

    const { map: proceduralMap, bumpMap } = createGroundTextures(sceneId, this.maxAnisotropy);
    const customTex = sceneId !== 'piramida' ? customAssetStore.getGroundTexture(sceneId) : null;
    const terrainMap = (customTex || proceduralMap) as THREE.CanvasTexture;
    const terrain = buildTerrainMesh(sceneId, terrainMap, bumpMap, this.lowPowerMode);
    if (sceneId === 'laut') {
      this.underwaterCausticsUniforms = {
        uTime: { value: 0 },
        uCausticStrength: { value: 1.05 },
        uDepthFactor: { value: 0.35 },
        uSunDir: { value: new THREE.Vector3(0.38, 0.86, 0.32).normalize() },
      };
      applyUnderwaterCausticsToMaterial(
        terrain.material as THREE.MeshStandardMaterial,
        this.underwaterCausticsUniforms,
        1.1,
      );
    }
    this.activeWorldGroup.add(terrain);

    this.controls.minDistance =
      sceneId === 'sawah' ? 2.6 : sceneId === 'hutan' ? 3.8 : sceneId === 'laut' ? 3.6 : 5.5;
    this.controls.maxDistance = sceneId === 'hutan' ? 34.0 : sceneId === 'laut' ? 42.0 : 48.0;

    if (sceneId === 'piramida') {
      if (this.cameraMode === 'fp') {
        this.cameraMode = 'orbit';
        this.camera.rotation.order = 'XYZ';
        this.controls.enabled = true;
      }
      this.pyramidRig = buildInteractiveFoodPyramid(
        this.maxAnisotropy,
        this.isSoftwareGl || this.lowPowerMode,
      );
      this.activeWorldGroup.add(this.pyramidRig.root);
      this.clickables.push(...this.pyramidRig.clickables);
      this.mixers.push(...this.pyramidRig.mixers);
      if (!preserveCamera) {
        this.moveCameraTo([14.5, 9.2, 15.5], [0, 4.0, 0]);
      }
      return;
    }

    this.buildBiomeScene(sceneId);
    this.applyDisturbancePopulations();
    if (!preserveCamera) {
      if (this.cameraMode === 'fp') {
        this.initFirstPersonPose();
      } else if (sceneId === 'hutan') {
        this.moveCameraTo([16.5, 7.6, 18.8], [0.4, 1.35, 0.4]);
      } else if (sceneId === 'laut') {
        this.moveCameraTo([17.2, 6.2, 17.8], [0, 1.2, 0]);
      } else if (sceneId === 'sawah') {
        this.moveCameraTo([16.8, 9.2, 19.2], [0, 1.35, -1.8]);
      } else if (sceneId === 'pegunungan') {
        this.moveCameraTo([13.5, 7.4, 21.0], [-0.6, 2.1, -3.5]);
      } else {
        this.moveCameraTo([21.5, 12.2, 21.5], [0, 1.4, 0]);
      }
    }
  }

  private buildBiomeScene(biomeId: BiomeId): void {
    const biome = BIOMES[biomeId];

    const water = buildWaterLayer(biomeId);
    if (water) {
      this.waterMesh = water;
      this.activeWorldGroup.add(water);
      const waterAbiotic = biome.abiotic[1];
      this.tagClickable(water, {
        id: waterAbiotic.id,
        title: waterAbiotic.name,
        subtitle: waterAbiotic.role,
        roleLabel: 'Komponen Abiotik',
        category: 'abiotik',
        description: waterAbiotic.detail,
      });
    }

    const sun = createSunOrb();
    sun.position.set(16, 15, -14);
    this.sunOrb = sun;
    const sunAbiotic = biome.abiotic[0];
    this.tagClickable(sun, {
      id: sunAbiotic.id,
      title: sunAbiotic.name,
      subtitle: sunAbiotic.role,
      roleLabel: 'Komponen Abiotik · Sumber Energi',
      category: 'abiotik',
      energyText: 'Sumber Energi Cahaya untuk Fotosintesis',
      description: sunAbiotic.detail,
    });
    this.activeWorldGroup.add(sun);

    // 1. Primary Producers (balanced count for lush visuals + crisp mobile FPS)
    const prodSpecies = biome.species.find((s) => s.role === 'produsen')!;
    const prodEntity: SelectedEntity = {
      id: prodSpecies.id,
      title: prodSpecies.name,
      subtitle: prodSpecies.latinOrGroup,
      roleLabel: prodSpecies.roleLabel,
      category: 'produsen',
      energyText: `${prodSpecies.energyKcal.toLocaleString('id-ID')} kkal (100%)`,
      diet: prodSpecies.diet,
      eatenBy: prodSpecies.eatenBy,
      description: prodSpecies.description,
      ipaFact: prodSpecies.ipaFact,
    };

    // Pre-sample dry forest trails in Hutan so trees frame the clearing instead of blocking the chase lane
    const hutanClearSamples: Array<{ x: number; z: number; minClear: number }> = [];
    if (biomeId === 'hutan') {
      const chaseCurve = new THREE.CatmullRomCurve3(
        HUTAN_CHASE_LOOP.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz)),
        true,
        'catmullrom',
        0.5,
      );
      for (let s = 0; s < 48; s++) {
        chaseCurve.getPointAt(s / 48, _scratchVec3);
        hutanClearSamples.push({ x: _scratchVec3.x, z: _scratchVec3.z, minClear: 2.55 });
      }
      const meadowCurve = new THREE.CatmullRomCurve3(
        HUTAN_MEADOW_LOOP.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz)),
        true,
        'catmullrom',
        0.5,
      );
      for (let s = 0; s < 36; s++) {
        meadowCurve.getPointAt(s / 36, _scratchVec3);
        hutanClearSamples.push({ x: _scratchVec3.x, z: _scratchVec3.z, minClear: 2.25 });
      }
    }

    const isBlockedHutanTreeSpot = (tx: number, tz: number): boolean => {
      const r = Math.hypot(tx, tz);
      // Keep the entire broad central wildlife valley & riverbanks clear so spread-out animals remain unobstructed
      if (r < 13.5 || r > 24.5) return true;
      if (groundHeightAt('hutan', tx, tz) < -0.02) return true;
      // Keep foreground default-camera viewing corridor completely free of blocking tree trunks
      const camX = 16.5;
      const camZ = 18.8;
      const segLenSq = camX * camX + camZ * camZ;
      const tProj = THREE.MathUtils.clamp((tx * camX + tz * camZ) / segLenSq, 0, 1);
      const perpDist = Math.hypot(tx - camX * tProj, tz - camZ * tProj);
      if (perpDist < 5.0) return true;
      for (let s = 0; s < hutanClearSamples.length; s++) {
        const sample = hutanClearSamples[s];
        if (Math.hypot(tx - sample.x, tz - sample.z) < sample.minClear) return true;
      }
      return false;
    };

    const prodTotal = this.lowPowerMode ? 16 : 22;
    for (let i = 0; i < prodTotal; i++) {
      const goldenAngle = i * 2.39996;
      const rad = biomeId === 'sawah' ? 2.6 + (i % 5) * 3.1 : 4.8 + Math.sqrt(i / prodTotal) * 18.2;
      const cols = this.lowPowerMode ? 4 : 5;
      let x = biomeId === 'sawah' ? ((i % cols) - (cols - 1) / 2) * 5.6 + Math.sin(i * 1.9) * 1.15 : Math.cos(goldenAngle) * rad;
      let z = biomeId === 'sawah' ? 0.4 + Math.floor(i / cols) * 3.85 + Math.cos(i * 2.3) * 0.85 : Math.sin(goldenAngle) * rad;

      let sawahContourAngle = i * 1.73 + Math.sin(i * 3.1) * 0.4;
      if (biomeId === 'sawah') {
        // Place clickable hero rice clumps cleanly inside planted terrace beds (skipping stream, water plots, wet soil & bund crests)
        if (i % 4 === 3) {
          z = sawahStreamCenterZ(x) - sawahStreamHalfWidth(x) - 2.35 - (i % 3) * 3.45;
        } else {
          const southSafeZ = sawahStreamCenterZ(x) + sawahStreamHalfWidth(x) + 1.35;
          if (z < southSafeZ) z = southSafeZ + (i % 3) * 1.35;
        }
        let sample = getSawahTerraceSample(x, z);
        const isGoodRiceBed = (s: ReturnType<typeof getSawahTerraceSample>) =>
          s.isStream < 0.08 &&
          s.isBund < 0.25 &&
          s.isRiser < 0.28 &&
          s.plotVariant !== 'water' &&
          s.plotVariant !== 'wet_soil';
        if (!isGoodRiceBed(sample)) {
          for (let attempt = 1; attempt <= 12; attempt++) {
            const ang = goldenAngle + attempt * 0.62;
            const dist = 0.85 + attempt * 0.55;
            const cx = x + Math.cos(ang) * dist;
            const cz = z + Math.sin(ang) * dist;
            const cand = getSawahTerraceSample(cx, cz);
            if (isGoodRiceBed(cand)) {
              x = cx;
              z = cz;
              sample = cand;
              break;
            }
          }
        }
        sawahContourAngle = sample.contourAngle + Math.sin(i * 3.1) * 0.28;
      }

      if (biomeId === 'hutan' && isBlockedHutanTreeSpot(x, z)) {
        // Relocate obstructed valley/corridor trees onto lush scenic perimeter framing spots around the clearings
        let placed = false;
        for (let attempt = 0; attempt < 14; attempt++) {
          const ringAngle = goldenAngle + attempt * 0.54;
          const ringRad = 14.8 + ((i + attempt) % 5) * 1.95;
          const cx = Math.cos(ringAngle) * ringRad;
          const cz = Math.sin(ringAngle) * ringRad;
          if (!isBlockedHutanTreeSpot(cx, cz)) {
            x = cx;
            z = cz;
            placed = true;
            break;
          }
        }
        if (!placed) continue;
      }

      if (biomeId === 'pegunungan') {
        // Keep hero mountain forest trees cleanly outside the meandering river channel & opening camera sightline
        const isBadMtnTree = (tx: number, tz: number): boolean => {
          const rcx = mountainRiverCenterX(tz);
          const rhw = mountainRiverHalfWidth(tz);
          if (Math.abs(tx - rcx) < rhw + 2.35) return true;
          if (tz > 9.5 && tx > 2.0 && tx < 15.5) return true;
          return false;
        };
        if (isBadMtnTree(x, z)) {
          let placed = false;
          for (let attempt = 0; attempt < 16; attempt++) {
            const side = (i + attempt) % 2 === 0 ? -1 : 1;
            const cz = -16.5 + ((i * 2.1 + attempt * 1.7) % 30);
            const rcx = mountainRiverCenterX(cz);
            const rhw = mountainRiverHalfWidth(cz);
            const cx = rcx + side * (rhw + 3.0 + ((i + attempt) % 5) * 2.15);
            if (!isBadMtnTree(cx, cz)) {
              x = cx;
              z = cz;
              placed = true;
              break;
            }
          }
          if (!placed) continue;
        }
      }

      const y = groundHeightAt(biomeId, x, z);

      if (biomeId === 'gurun' && Math.hypot(x - 3.2, z - 2.0) < 5.0) continue;

      let plant: THREE.Group;
      const scale = 0.9 + (i % 4) * 0.14;
      const floraSlot: FloraSlotId =
        biomeId === 'hutan'
          ? 'flora_hutan'
          : biomeId === 'sawah'
            ? 'flora_sawah'
            : biomeId === 'pegunungan'
              ? 'flora_pegunungan'
              : biomeId === 'gurun'
                ? 'flora_gurun'
                : i % 2 === 0
                  ? 'flora_laut_alga'
                  : 'flora_laut_karang';

      const customFlora = customAssetStore.instantiateModel(floraSlot);
      if (customFlora) {
        if (customFlora.mixer) this.mixers.push(customFlora.mixer);
        plant = customFlora.group;
        plant.scale.setScalar(scale);
        plant.rotation.y = i * 1.4;
      } else if (biomeId === 'hutan') {
        plant = createSumatranHeroTree(i, this.maxAnisotropy, this.lowPowerMode);
      } else if (biomeId === 'laut') {
        const coralColors = [0xf46078, 0xf59e0b, 0xec4899, 0x38bdf8, 0xa855f7];
        plant = i % 2 === 0 ? createKelpCluster(scale * 1.15, i) : createCoralCluster(scale, coralColors[i % coralColors.length], i);
      } else if (biomeId === 'sawah') {
        plant = createRiceClump(scale * 1.18, 0.36 + (i % 4) * 0.14);
        plant.rotation.y = sawahContourAngle;
      } else if (biomeId === 'pegunungan') {
        plant = createMountainHeroTree(i, this.maxAnisotropy, this.lowPowerMode);
      } else {
        if (i < 4) {
          plant = createOasisPalm(scale * (0.9 + (i % 3) * 0.11), i);
          const oa = (i / 4) * Math.PI * 2 + 0.55;
          const oRad = 4.35 + (i % 2) * 0.42;
          const ox = 3.2 + Math.cos(oa) * oRad;
          const oz = 2.0 + Math.sin(oa) * oRad;
          plant.position.set(ox, groundHeightAt(biomeId, ox, oz) - 0.04, oz);
          this.tagClickable(plant, prodEntity);
          this.activeWorldGroup.add(plant);
          this.producers.push({ group: plant, baseScale: 1, index: i, total: prodTotal, swayPhase: i * 0.7 });
          this.staticObstacles.push({ x: ox, z: oz, radius: 0.65 * scale });
          continue;
        } else if (i % 5 === 0) {
          plant = createJoshuaTree(scale * 0.96, i + 12);
        } else if (i % 5 === 3) {
          plant = createAgavePlant(scale * 1.04, i + 20);
        } else {
          plant = createCactus(scale * 0.95, i);
        }
      }

      plant.position.set(x, y, z);
      this.tagClickable(plant, prodEntity);
      this.activeWorldGroup.add(plant);
      this.producers.push({
        group: plant,
        baseScale: customFlora ? scale : 1,
        index: i,
        total: prodTotal,
        swayPhase: i * 0.7,
      });

      // Realistic trunk colliders (canopies are high above ground) so animals glide naturally past trees
      if (biomeId === 'hutan') {
        this.staticObstacles.push({ x, z, radius: 0.72 * scale });
        const climbMeta = plant.userData.climbableTree as ClimbableTreeTarget | undefined;
        if (climbMeta) {
          climbMeta.x = x;
          climbMeta.y = y;
          climbMeta.z = z;
          this.climbableTrees.push(climbMeta);
        } else {
          // Fallback vertical trunk curve for custom uploaded GLB trees
          const hFallback = 6.2 * scale;
          const rFallback = 0.34 * scale;
          this.climbableTrees.push({
            x,
            y,
            z,
            height: hFallback,
            baseRadius: rFallback,
            trunkCurve: new THREE.CatmullRomCurve3([
              new THREE.Vector3(0, -0.2, 0),
              new THREE.Vector3(0, hFallback * 0.45, 0),
              new THREE.Vector3(0, hFallback * 0.9, 0),
            ]),
            branches: [],
          });
        }
      } else if (biomeId === 'pegunungan') {
        this.staticObstacles.push({ x, z, radius: 0.62 * scale });
      } else if (biomeId === 'gurun') {
        this.staticObstacles.push({ x, z, radius: 0.58 * scale });
      } else if (biomeId === 'laut' && i % 2 === 1) {
        this.staticObstacles.push({ x, z, radius: 0.78 * scale });
      }
    }

    // Layered Sumatran Rainforest Environment (deep jungle wall, ferns, broadleaves, mossy river boulders, flowing stream, sunbeams, mist, birds)
    if (biomeId === 'hutan') {
      this.rainforestRig = buildSumatranRainforestLayer({
        maxAnisotropy: this.maxAnisotropy,
        lowPower: this.lowPowerMode,
        blockedSamples: hutanClearSamples,
        staticObstacles: this.staticObstacles,
        tagClickable: this.tagClickable.bind(this),
      });
      this.activeWorldGroup.add(this.rainforestRig.group);
    } else if (biomeId === 'laut') {
      // Photorealistic 3D Underwater Ocean Environment (Snell's window surface, volumetric god rays, caustics, seagrass meadows, reef boulders, marine snow, air bubbles, & schooling reef fish)
      const causticsUniforms: UnderwaterCausticsUniforms = this.underwaterCausticsUniforms ?? {
        uTime: { value: 0 },
        uCausticStrength: { value: 1.05 },
        uDepthFactor: { value: 0.35 },
        uSunDir: { value: new THREE.Vector3(0.38, 0.86, 0.32).normalize() },
      };
      this.underwaterCausticsUniforms = causticsUniforms;
      this.underwaterRig = buildUnderwaterOceanLayer({
        maxAnisotropy: this.maxAnisotropy,
        lowPower: this.lowPowerMode,
        causticsUniforms,
        staticObstacles: this.staticObstacles,
      });
      this.activeWorldGroup.add(this.underwaterRig.group);
    } else if (biomeId === 'gurun') {
      // Rich Layered Desert Environment (stratified sandstone mesas, weathered boulders, shimmering oasis & reeds, pebbles, scrub, camel tracks, & wind dust)
      this.desertRig = buildDesertBiomeLayer({
        maxAnisotropy: this.maxAnisotropy,
        lowPower: this.lowPowerMode,
        staticObstacles: this.staticObstacles,
      });
      this.activeWorldGroup.add(this.desertRig.group);
      const waterAbiotic = biome.abiotic[1];
      this.tagClickable(this.desertRig.oasisWaterMesh, {
        id: waterAbiotic.id,
        title: waterAbiotic.name,
        subtitle: waterAbiotic.role,
        roleLabel: 'Komponen Abiotik',
        category: 'abiotik',
        description: waterAbiotic.detail,
      });
    } else if (biomeId === 'sawah') {
      // Realistic Indonesian Morning Rice-Paddy Environment (clear morning sky dome + clouds, translucent rippling irrigation stream, mossy river stones, pinnate ferns, reeds, background terraced rice, distant hills & countryside treeline)
      this.sawahRig = buildSawahBiomeLayer({
        maxAnisotropy: this.maxAnisotropy,
        lowPower: this.lowPowerMode,
        staticObstacles: this.staticObstacles,
      });
      this.activeWorldGroup.add(this.sawahRig.group);
      const waterAbiotic = biome.abiotic[1];
      const waterCard = {
        id: waterAbiotic.id,
        title: waterAbiotic.name,
        subtitle: waterAbiotic.role,
        roleLabel: 'Komponen Abiotik',
        category: 'abiotik' as const,
        description: waterAbiotic.detail,
      };
      this.tagClickable(this.sawahRig.streamWaterMesh, waterCard);
      this.tagClickable(this.sawahRig.terraceWaterMesh, waterCard);
    } else if (biomeId === 'pegunungan') {
      // Photorealistic Mountain Forest & Clear River Environment (alpine sky + clouds, 3-layer craggy peaks + valley mist,
      // meandering translucent rapids river with boulder foam, mossy boulders, riverbed cobbles, instanced 3D ferns, & dense valley forest)
      const rockAbiotic = biome.abiotic[1];
      const waterAbiotic = biome.abiotic[2];
      const rockCard: SelectedEntity = {
        id: rockAbiotic.id,
        title: rockAbiotic.name,
        subtitle: rockAbiotic.role,
        roleLabel: 'Komponen Abiotik',
        category: 'abiotik',
        description: rockAbiotic.detail,
      };
      const waterCard: SelectedEntity = {
        id: waterAbiotic.id,
        title: waterAbiotic.name,
        subtitle: waterAbiotic.role,
        roleLabel: 'Komponen Abiotik',
        category: 'abiotik',
        description: waterAbiotic.detail,
      };
      this.mountainRig = buildMountainBiomeLayer({
        maxAnisotropy: this.maxAnisotropy,
        lowPower: this.lowPowerMode,
        staticObstacles: this.staticObstacles,
        rockEntity: rockCard,
        tagClickable: this.tagClickable.bind(this),
      });
      this.activeWorldGroup.add(this.mountainRig.group);
      this.tagClickable(this.mountainRig.riverWaterMesh, waterCard);
    } else {
      // Natural Perimeter Scenery for other biomes
      const perimeterCount = this.lowPowerMode ? 10 : 14;
      for (let i = 0; i < perimeterCount; i++) {
        const a = (i / perimeterCount) * Math.PI * 2;
        const dist = 20.5 + (i % 3) * 3.5;
        const x = Math.cos(a) * dist;
        const z = Math.sin(a) * dist;
        const y = groundHeightAt(biomeId, x, z);
        const rockColor = 0x576158;
        const prop = createRockOutcrop(1.5 + (i % 3) * 0.65, rockColor, i);
        prop.position.set(x, y, z);
        this.activeWorldGroup.add(prop);
        this.staticObstacles.push({ x, z, radius: 1.75 });
      }
    }

    // Decomposer mushrooms
    const decompSpecies = biome.species.find((s) => s.role === 'pengurai')!;
    const decompEntity: SelectedEntity = {
      id: decompSpecies.id,
      title: decompSpecies.name,
      subtitle: decompSpecies.latinOrGroup,
      roleLabel: decompSpecies.roleLabel,
      category: 'pengurai',
      energyText: 'Pendaur Ulang Unsur Hara',
      diet: decompSpecies.diet,
      eatenBy: decompSpecies.eatenBy,
      description: decompSpecies.description,
      ipaFact: decompSpecies.ipaFact,
    };

    if (!decompSpecies.modelType || biomeId === 'sawah') {
      const mushCount = this.lowPowerMode ? 4 : 6;
      for (let i = 0; i < mushCount; i++) {
        const a = (i / mushCount) * Math.PI * 2 + 0.5;
        const rad = 5.5 + (i % 2) * 2.8;
        let mx = Math.cos(a) * rad;
        let mz = Math.sin(a) * rad;
        if (biomeId === 'sawah') {
          const cz = sawahStreamCenterZ(mx);
          const hw = sawahStreamHalfWidth(mx);
          if (Math.abs(mz - cz) < hw + 0.65) {
            mz = cz + (mz >= cz ? hw + 0.85 : -(hw + 0.85));
          }
        } else if (biomeId === 'pegunungan') {
          const rcx = mountainRiverCenterX(mz);
          const rhw = mountainRiverHalfWidth(mz);
          if (Math.abs(mx - rcx) < rhw + 1.25) {
            mx = rcx + (mx >= rcx ? rhw + 1.45 : -(rhw + 1.45));
          }
        }
        const mush = createMushroomCluster(0.95);
        mush.position.set(mx, groundHeightAt(biomeId, mx, mz), mz);
        this.tagClickable(mush, decompEntity);
        this.activeWorldGroup.add(mush);
        this.decomposerProps.push({ group: mush, baseScale: 0.95, phase: i * 1.15 });
      }
    }

    // Hidden-until-triggered 3D animations for "Tanpa Konsumen" (wild overgrowth, mushroom boom, falling litter/spores/algal bloom)
    this.noConsumerRig = buildNoConsumerEffects({
      biomeId,
      lowPower: this.lowPowerMode,
      decompEntity,
      tagClickable: this.tagClickable.bind(this),
    });
    this.activeWorldGroup.add(this.noConsumerRig.group);

    // 2. Spawn Animal Pools (full dramatic surge capacity preserved, using shared lightweight GPU buffers!)
    const animalSpecies = biome.species.filter((s) => s.modelType);
    const roleSpeciesCounts: Record<string, number> = {};
    animalSpecies.forEach((s) => {
      roleSpeciesCounts[s.role] = (roleSpeciesCounts[s.role] ?? 0) + 1;
    });

    animalSpecies.forEach((sp, spIdx) => {
      const modelType = sp.modelType as AnimalModelType;
      const isMultiSpeciesRole = (roleSpeciesCounts[sp.role] ?? 1) > 1;
      const maxPool = isMultiSpeciesRole
        ? sp.role === 'konsumen1' || sp.role === 'konsumen2'
          ? Math.max(sp.baseCount, Math.ceil(sp.baseCount * 2.2))
          : Math.max(sp.baseCount, 2)
        : sp.role === 'konsumen1'
          ? biomeId === 'hutan'
            ? 18
            : biomeId === 'laut'
              ? 16
              : biomeId === 'sawah'
                ? 15
                : 12
          : sp.role === 'konsumen2'
            ? 8
            : sp.role === 'konsumen3'
              ? 2
              : 4;

      const entity: SelectedEntity = {
        id: sp.id,
        title: sp.name,
        subtitle: sp.latinOrGroup,
        roleLabel: sp.roleLabel,
        category: sp.role,
        energyText: `${sp.energyKcal.toLocaleString('id-ID')} kkal`,
        diet: sp.diet,
        eatenBy: sp.eatenBy,
        description: sp.description,
        ipaFact: sp.ipaFact,
      };

      for (let i = 0; i < maxPool; i++) {
        const customAnimal = customAssetStore.instantiateModel(modelType, i);
        let group: THREE.Group;
        let parts: AnimatedActorParts | undefined;
        let actorMixer: THREE.AnimationMixer | undefined;
        let actorAction: THREE.AnimationAction | undefined;
        let actorRunAction: THREE.AnimationAction | undefined;
        let actorActions: Record<string, THREE.AnimationAction> | undefined;
        let customScaleMult = 1;
        if (customAnimal) {
          group = customAnimal.group;
          actorMixer = customAnimal.mixer;
          actorAction = customAnimal.action;
          actorRunAction = customAnimal.runAction;
          actorActions = customAnimal.actions;
          customScaleMult = customAnimal.scaleMultiplier;
          if (customAnimal.mixer) this.mixers.push(customAnimal.mixer);
        } else {
          const built = createAnimalModel(modelType);
          group = built.group;
          parts = built.parts;
        }
        const isFlying = modelType === 'elang';
        const isUnderwater = biomeId === 'laut' && modelType !== 'kepiting';

        if (!isFlying && !isUnderwater) {
          const shadowRad =
            modelType === 'tikus' || modelType === 'tikus_kanguru'
              ? 0.52
              : modelType === 'serangga_gurun'
                ? 0.36
                : modelType === 'katak'
                  ? 0.42
                  : modelType === 'kadal_gurun'
                    ? 0.58
                    : modelType === 'kelinci_gurun' || modelType === 'rubah_fennec'
                      ? 0.72
                      : modelType === 'ular_derik'
                        ? 0.78
                        : modelType === 'koyote'
                          ? 0.98
                          : modelType === 'unta'
                            ? 1.32
                            : modelType === 'kalajengking'
                              ? 0.62
                              : 0.95;
          group.add(createContactShadow(this.contactShadowTex, shadowRad));
        }

        // Give rainforest deer herds realistic family diversity (mature herd leaders, adult does, and younger juveniles/fawns)
        const deerHerdScales = [1.08, 0.94, 0.76, 1.05, 0.96, 0.74, 1.04, 0.92, 0.78, 0.98];
        const scaleVar =
          biomeId === 'hutan' && modelType === 'rusa'
            ? deerHerdScales[i % deerHerdScales.length]
            : 0.88 + (i % 4) * 0.08;
        const baseScale = customAnimal
          ? scaleVar
          : modelType === 'tikus'
            ? 1.15 * scaleVar
            : modelType === 'tikus_kanguru'
              ? 1.05 * scaleVar
              : modelType === 'serangga_gurun'
                ? 0.92 * scaleVar
                : modelType === 'kelinci_gurun'
                  ? 0.98 * scaleVar
                  : modelType === 'kadal_gurun'
                    ? 1.02 * scaleVar
                    : modelType === 'rubah_fennec'
                      ? 0.94 * scaleVar
                      : modelType === 'ular_derik'
                        ? 1.06 * scaleVar
                        : modelType === 'koyote'
                          ? 1.04 * scaleVar
                          : modelType === 'harimau' || modelType === 'hiu'
                            ? 1.12 * scaleVar
                            : modelType === 'elang'
                              ? 1.1 * scaleVar
                              : 0.95 * scaleVar;

        const orbitRadius =
          sp.role === 'konsumen1'
            ? 4.2 + (i % 7) * 2.65
            : sp.role === 'konsumen2'
              ? 6.4 + (i % 5) * 3.1
              : sp.role === 'konsumen3'
                ? 8.8 + i * 3.8
                : 6.2 + i * 2.4;

        const orbitAngle = (i / maxPool) * Math.PI * 2 + spIdx * 0.77 + sp.energyKcal * 0.01;
        const orbitSpeed =
          modelType === 'tikus' || modelType === 'tikus_kanguru'
            ? 0.55 + (i % 3) * 0.16
            : modelType === 'elang'
              ? 0.42 + i * 0.08
              : modelType === 'ikan_kecil'
                ? 0.48 + (i % 4) * 0.12
                : 0.22 + (i % 3) * 0.07;

        const altitude = isFlying
          ? 6.4 + i * 1.2
          : isUnderwater
            ? modelType === 'hiu'
              ? 4.6 + i * 0.8
              : modelType === 'penyu'
                ? 2.8 + (i % 3) * 0.7
                : 1.5 + (i % 4) * 0.65
            : 0;

        group.rotation.order = 'YXZ';
        group.scale.setScalar(0.001);
        this.tagClickable(group, entity);
        this.activeWorldGroup.add(group);

        // Route land animals along verified dry-land patrol loops so none walk through water ponds
        let patrolCurve: THREE.CatmullRomCurve3 | undefined;
        let patrolLength: number | undefined;
        let patrolProgress: number | undefined;
        let patrolSpeed: number | undefined;
        let chaseRole: 'runner' | 'chaser' | 'grazer' | undefined;
        let chaseSlot: number | undefined;
        let laneOffset = 0;

        if (biomeId === 'hutan' && (modelType === 'rusa' || modelType === 'harimau')) {
          if (modelType === 'harimau') {
            chaseRole = 'chaser';
            chaseSlot = i % 2;
            laneOffset = (i % 2 === 0 ? -0.25 : 0.25);
            patrolCurve = new THREE.CatmullRomCurve3(
              HUTAN_CHASE_LOOP.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz)),
              true,
              'catmullrom',
              0.5,
            );
            patrolLength = Math.max(8, patrolCurve.getLength());
            // Start cleanly 4.8m (~0.12 loop) directly behind paired running deer
            patrolProgress = (0.22 + chaseSlot * 0.5 - 0.12 - Math.floor(i / 2) * 0.14 + 2) % 1;
            patrolSpeed = 1 / patrolLength;
          } else if (i < 2) {
            // First 2 deer run smoothly along the open sunlit forest clearing pursued by tigers
            chaseRole = 'runner';
            chaseSlot = i;
            laneOffset = (i === 0 ? -0.2 : 0.2);
            patrolCurve = new THREE.CatmullRomCurve3(
              HUTAN_CHASE_LOOP.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz)),
              true,
              'catmullrom',
              0.5,
            );
            patrolLength = Math.max(8, patrolCurve.getLength());
            patrolProgress = (0.22 + i * 0.5) % 1;
            patrolSpeed = 1 / patrolLength;
          } else {
            // Remaining deer walk & graze calmly in a loose herd along the sunlit front meadow
            chaseRole = 'grazer';
            const meadowIdx = i - 2;
            laneOffset = ((meadowIdx % 3) - 1) * 0.55;
            patrolCurve = new THREE.CatmullRomCurve3(
              HUTAN_MEADOW_LOOP.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz)),
              true,
              'catmullrom',
              0.5,
            );
            patrolLength = Math.max(8, patrolCurve.getLength());
            patrolProgress = (0.08 + meadowIdx * 0.24) % 1;
            patrolSpeed = 1 / patrolLength;
          }
        } else {
          const dryPathLoops = this.getDryLandPatrolLoops(biomeId, modelType);
          if (dryPathLoops && dryPathLoops.length > 0) {
            const waypoints = dryPathLoops[(i + spIdx) % dryPathLoops.length];
            patrolCurve = new THREE.CatmullRomCurve3(
              waypoints.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz)),
              true,
              'catmullrom',
              0.5,
            );
            patrolLength = Math.max(8, patrolCurve.getLength());
            patrolProgress = ((i * 0.27) + spIdx * 0.19 + (sp.energyKcal % 17) * 0.037) % 1;
            patrolSpeed = 1 / patrolLength;
          }
        }

        const bodyRadius =
          modelType === 'unta'
            ? 1.25
            : modelType === 'harimau'
              ? 1.05
              : modelType === 'rusa' || modelType === 'koyote'
                ? 0.92
                : modelType === 'hiu' ||
                    modelType === 'penyu' ||
                    modelType === 'kambing' ||
                    modelType === 'rubah' ||
                    modelType === 'rubah_fennec'
                  ? 0.82
                  : modelType === 'ular' || modelType === 'ular_derik' || modelType === 'kelinci_gurun'
                    ? 0.62
                    : modelType === 'elang'
                      ? 1.0
                      : modelType === 'serangga_gurun'
                        ? 0.36
                        : 0.5;

        const visualScale = baseScale * customScaleMult;
        // Exact real-world ground speed (m/s) synced 1:1 to each species' stride
        const walkSpeedMps =
          modelType === 'rusa'
            ? 0.94 * visualScale // matches WalkBrisk 7 strides / 10s zero-slip
            : modelType === 'harimau'
              ? 2.15 * visualScale
              : modelType === 'tikus'
                ? 1.15 * visualScale
                : modelType === 'tikus_kanguru'
                  ? 1.45 * visualScale
                  : modelType === 'serangga_gurun'
                    ? 0.82 * visualScale
                    : modelType === 'kelinci_gurun'
                      ? 1.85 * visualScale
                      : modelType === 'kadal_gurun'
                        ? 1.22 * visualScale
                        : modelType === 'rubah_fennec'
                          ? 1.65 * visualScale
                          : modelType === 'ular_derik'
                            ? 1.08 * visualScale
                            : modelType === 'koyote'
                              ? 1.78 * visualScale
                              : modelType === 'unta'
                                ? 1.18 * visualScale
                                : modelType === 'kalajengking'
                                  ? 0.92 * visualScale
                                  : modelType === 'katak'
                                    ? 1.55 * visualScale
                                    : modelType === 'hiu'
                                      ? 1.95 * visualScale
                                      : modelType === 'ular'
                                        ? 1.15
                                        : modelType === 'elang'
                                          ? 3.4
                                          : modelType === 'ikan_kecil' || modelType === 'penyu'
                                            ? 1.75
                                            : modelType === 'kepiting'
                                              ? 0.95
                                              : 1.3;

        const runSpeedMps =
          modelType === 'rusa'
            ? 2.18 * visualScale
            : modelType === 'tikus'
              ? 2.05 * visualScale
              : modelType === 'hiu'
                ? 3.05 * visualScale
                : walkSpeedMps;

        // Initial world position & heading (cleanly aligned to trail tangent on Frame 1)
        let posX: number;
        let posZ: number;
        let headingY: number;
        if (patrolCurve && patrolProgress !== undefined) {
          patrolCurve.getPointAt(patrolProgress, _scratchVec3);
          patrolCurve.getTangentAt(patrolProgress, _scratchTanVec3);
          const tanLen = Math.hypot(_scratchTanVec3.x, _scratchTanVec3.z) || 1;
          const tx = _scratchTanVec3.x / tanLen;
          const tz = _scratchTanVec3.z / tanLen;
          // Perpendicular lateral lane offset
          posX = _scratchVec3.x - tz * laneOffset;
          posZ = _scratchVec3.z + tx * laneOffset;
          headingY = Math.atan2(-tz, tx);
        } else {
          posX = Math.cos(orbitAngle) * orbitRadius;
          posZ = Math.sin(orbitAngle) * orbitRadius;
          const nextA = orbitAngle + 0.05;
          headingY = Math.atan2(-(Math.sin(nextA) * orbitRadius - posZ), Math.cos(nextA) * orbitRadius - posX);
        }

        if (!isFlying) {
          for (let pass = 0; pass < 2; pass++) {
            for (let o = 0; o < this.staticObstacles.length; o++) {
              const obs = this.staticObstacles[o];
              const dx = posX - obs.x;
              const dz = posZ - obs.z;
              const dist = Math.hypot(dx, dz);
              const minD = bodyRadius + obs.radius + 0.25;
              if (dist < minD) {
                const inv = dist > 0.001 ? 1 / dist : 1;
                posX = obs.x + (dist > 0.001 ? dx * inv : 1) * minD;
                posZ = obs.z + (dist > 0.001 ? dz * inv : 0) * minD;
              }
            }
          }
        }

        // Chase runners start in full fluid gallop; meadow grazers start in calm brisk-walk with head glances
        const startRunning = modelType === 'rusa' && Boolean(actorRunAction) && chaseRole === 'runner';
        const startMousePaused = modelType === 'tikus' && Boolean(actorActions?.idle) && i % 4 === 2;
        const startFrogPaused = modelType === 'katak' && Boolean(actorActions?.jump && actorActions?.idle);
        const startDesertPaused =
          (modelType === 'unta' || modelType === 'kalajengking') &&
          Boolean(actorActions?.idle) &&
          i % 3 === 1;
        const startPaused = startMousePaused || startFrogPaused || startDesertPaused;

        if (startRunning && actorAction && actorRunAction) {
          actorAction.setEffectiveWeight(0);
          actorRunAction.setEffectiveWeight(1);
        } else if (startPaused && actorActions?.idle) {
          if (actorAction) actorAction.setEffectiveWeight(0);
          if (actorActions.jump) actorActions.jump.setEffectiveWeight(0);
          if (actorActions.walk) actorActions.walk.setEffectiveWeight(0);
          actorActions.idle.setEffectiveWeight(1);
        }

        this.actors.push({
          group,
          parts,
          modelType,
          role: sp.role,
          species: sp,
          orbitRadius,
          orbitAngle,
          orbitSpeed,
          wobbleAmp: 0.7 + (i % 3) * 0.45,
          wobbleFreq: 0.7 + (i % 4) * 0.22,
          altitude,
          isUnderwater,
          baseScale,
          currentScale: 0.001,
          active: false,
          patrolCurve,
          patrolLength,
          patrolProgress,
          patrolSpeed,
          posX,
          posZ,
          headingY,
          bodyRadius,
          walkSpeedMps,
          runSpeedMps,
          steerBias: i % 2 === 0 ? 1 : -1,
          mixer: actorMixer,
          action: actorAction,
          runAction: actorRunAction,
          actions: actorActions,
          isRunning: startRunning,
          runBlend: startRunning ? 1 : 0,
          gaitTimer: startRunning
            ? 4.5
            : modelType === 'tikus'
              ? 1.4 + (i % 5) * 0.95
              : modelType === 'katak'
                ? 0.6 + (i % 5) * 0.58
                : modelType === 'hiu'
                  ? 5.0 + (i % 3) * 2.4
                  : 5.5 + (i % 4) * 1.6,
          chaseRole,
          chaseSlot,
          laneOffset,
          currentPitch: 0,
          currentBank: 0,
          moveWeight: startPaused ? 0 : 1,
          isPaused: startPaused,
          hopTimer: 0,
          hopsRemaining: 0,
          defendPose: false,
          defendBlend: 0,
        });
      }
    });

    // Initialize dedicated natural wildlife AI engine for Sumatran Rainforest (tiger, deer, ground & tree-climbing python)
    if (biomeId === 'hutan') {
      this.rainforestWildlife = new RainforestWildlifeSystem(
        this.staticObstacles,
        this.climbableTrees,
        this.lowPowerMode,
      );
      this.activeWorldGroup.add(this.rainforestWildlife.fxGroup);
      const speciesIdx: Record<string, number> = {};
      for (let i = 0; i < this.actors.length; i++) {
        const actor = this.actors[i];
        if (actor.modelType === 'harimau' || actor.modelType === 'rusa' || actor.modelType === 'ular') {
          const idx = speciesIdx[actor.modelType] ?? 0;
          speciesIdx[actor.modelType] = idx + 1;
          this.rainforestWildlife.registerActor(actor, idx);
        }
      }
    }

    // Initialize dedicated Sawah food-chain AI engine (tikus eating padi, python hunting/coiling tikus, eagle swooping & catching python)
    if (biomeId === 'sawah') {
      const sawahProducers: SawahProducerRef[] = this.producers.map((p) => ({
        mesh: p.group,
        x: p.group.position.x,
        y: p.group.position.y,
        z: p.group.position.z,
        baseScale: p.baseScale,
        currentScale: p.baseScale,
        active: true,
        phase: p.swayPhase,
      }));
      this.sawahFoodChain = new SawahFoodChainSystem(sawahProducers);
      this.activeWorldGroup.add(this.sawahFoodChain.fxGroup);

      const speciesIdx: Record<string, number> = {};
      for (let i = 0; i < this.actors.length; i++) {
        const actor = this.actors[i];
        if (actor.modelType === 'tikus' || actor.modelType === 'ular' || actor.modelType === 'elang') {
          const idx = speciesIdx[actor.modelType] ?? 0;
          speciesIdx[actor.modelType] = idx + 1;
          this.sawahFoodChain.registerActor(actor, idx);
        }
      }
    }

    // Initialize dedicated Ocean food-chain AI (ikan_kecil eating kelp, hiu hunting ikan_kecil, penyu swimming, kepiting decomposing seabed carcasses)
    if (biomeId === 'laut') {
      const lautProducers: FoodChainProducerRef[] = this.producers.map((p) => ({
        group: p.group,
        x: p.group.position.x,
        y: p.group.position.y,
        z: p.group.position.z,
        index: p.index,
        baseScale: p.baseScale,
        swayPhase: p.swayPhase,
        kind: p.index % 2 === 0 ? 'kelp' : 'coral',
      }));
      this.oceanFoodChain = new OceanFoodChainSystem(lautProducers, this.lowPowerMode);
      this.activeWorldGroup.add(this.oceanFoodChain.fxGroup);

      const speciesIdx: Record<string, number> = {};
      for (let i = 0; i < this.actors.length; i++) {
        const actor = this.actors[i];
        if (
          actor.modelType === 'ikan_kecil' ||
          actor.modelType === 'hiu' ||
          actor.modelType === 'penyu' ||
          actor.modelType === 'kepiting'
        ) {
          const idx = speciesIdx[actor.modelType] ?? 0;
          speciesIdx[actor.modelType] = idx + 1;
          this.oceanFoodChain.registerActor(actor, idx);
        }
      }
    }

    // Initialize dedicated Mountain food-chain AI (rubah stalking, chasing, pouncing & feeding on kambing; elang alpine soaring)
    if (biomeId === 'pegunungan') {
      this.mountainFoodChain = new MountainFoodChainSystem(this.lowPowerMode);
      this.activeWorldGroup.add(this.mountainFoodChain.fxGroup);

      const speciesIdx: Record<string, number> = {};
      for (let i = 0; i < this.actors.length; i++) {
        const actor = this.actors[i];
        if (
          actor.modelType === 'kambing' ||
          actor.modelType === 'rubah' ||
          actor.modelType === 'elang'
        ) {
          const idx = speciesIdx[actor.modelType] ?? 0;
          speciesIdx[actor.modelType] = idx + 1;
          this.mountainFoodChain.registerActor(actor, idx);
        }
      }
    }

    // Initialize dedicated Desert food-chain AI (unta eating cactus; ular_derik & kalajengking hunting tikus_kanguru; kalajengking territorial duels; omnivore rubah_fennec leaving scraps; koyote hunting kelinci_gurun & tikus_kanguru; elang hunting kelinci_gurun, tikus_kanguru & scavenging rubah_fennec leftovers)
    if (biomeId === 'gurun') {
      const desertProducers: FoodChainProducerRef[] = this.producers.map((p) => ({
        group: p.group,
        x: p.group.position.x,
        y: p.group.position.y,
        z: p.group.position.z,
        index: p.index,
        baseScale: p.baseScale,
        swayPhase: p.swayPhase,
        kind: p.index >= 4 && p.index % 5 !== 0 && p.index % 5 !== 3 ? 'cactus' : 'other',
      }));
      this.desertFoodChain = new DesertFoodChainSystem(desertProducers, this.lowPowerMode);
      this.activeWorldGroup.add(this.desertFoodChain.fxGroup);

      const speciesIdx: Record<string, number> = {};
      for (let i = 0; i < this.actors.length; i++) {
        const actor = this.actors[i];
        if (
          actor.modelType === 'unta' ||
          actor.modelType === 'tikus_kanguru' ||
          actor.modelType === 'kelinci_gurun' ||
          actor.modelType === 'ular_derik' ||
          actor.modelType === 'kalajengking' ||
          actor.modelType === 'rubah_fennec' ||
          actor.modelType === 'koyote' ||
          actor.modelType === 'elang'
        ) {
          const idx = speciesIdx[actor.modelType] ?? 0;
          speciesIdx[actor.modelType] = idx + 1;
          this.desertFoodChain.registerActor(actor, idx);
        }
      }
    }

    // 3. Energy Flow Orbs
    const energyNodes = [
      new THREE.Vector3(14, 13.5, -12),
      new THREE.Vector3(5, groundHeightAt(biomeId, 5, -3) + 2.2, -3),
      new THREE.Vector3(-4.5, groundHeightAt(biomeId, -4.5, 3) + 1.8, 3),
      new THREE.Vector3(2.5, groundHeightAt(biomeId, 2.5, 6.5) + 2.0, 6.5),
      new THREE.Vector3(-3, biomeId === 'laut' ? 5.2 : 6.6, -4),
      new THREE.Vector3(5.5, groundHeightAt(biomeId, 5.5, 4) + 0.8, 4),
    ];

    const orbGeo = new THREE.SphereGeometry(0.18, 6, 5);
    const tierColors = [0xfde047, 0x34d399, 0xfacc15, 0xf97316, 0xef4444];
    for (let s = 0; s < energyNodes.length - 1; s++) {
      const start = energyNodes[s];
      const end = energyNodes[s + 1];
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 2.6;
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const mat = new THREE.MeshBasicMaterial({ color: tierColors[s] });

      const orbsPerSegment = Math.max(2, (this.lowPowerMode ? 4 : 5) - s);
      for (let k = 0; k < orbsPerSegment; k++) {
        const mesh = new THREE.Mesh(orbGeo, mat);
        const orbScale = Math.max(0.45, 1.15 - s * 0.16);
        mesh.scale.setScalar(orbScale);
        mesh.visible = this.showEnergyFlow;
        this.activeWorldGroup.add(mesh);
        this.energyParticles.push({
          mesh,
          curve,
          offset: k / orbsPerSegment,
          speed: 0.24,
          segmentIndex: s,
          baseScale: orbScale,
        });
      }
    }

    // 4. Atmospheric Floating Particles (laut & gurun use dedicated atmospheric particles in their biome rigs)
    if (biomeId !== 'laut' && biomeId !== 'gurun') {
      const pCount = this.lowPowerMode ? 42 : 84;
      const pPositions = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        pPositions[i * 3] = (Math.random() - 0.5) * 32;
        pPositions[i * 3 + 1] = 0.8 + Math.random() * 9.5;
        pPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
      const pColor = biomeId === 'pegunungan' ? 0xf8fafc : 0xd9f99d;
      const pMat = new THREE.PointsMaterial({
        color: pColor,
        size: 0.13,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      this.ambientDust = new THREE.Points(pGeo, pMat);
      this.activeWorldGroup.add(this.ambientDust);
    }
  }

  /**
   * Returns mathematically verified dry-ground waypoint loops per biome & terrestrial species
   * so land animals (rusa, ular, harimau, tikus, unta, kalajengking) never walk into water ponds.
   */
  private getDryLandPatrolLoops(
    biomeId: BiomeId,
    modelType: AnimalModelType,
  ): Array<Array<[number, number]>> | null {
    if (biomeId === 'hutan') {
      if (modelType === 'harimau') {
        return [
          [
            [8.2, 11.4],
            [14.8, 8.2],
            [17.6, 0.6],
            [15.2, -7.4],
            [10.2, -3.8],
            [8.4, 3.8],
            [6.4, 12.2],
          ],
          [
            [10.5, 15.2],
            [18.5, 10.4],
            [20.4, -2.2],
            [16.8, -11.6],
            [11.4, -7.2],
            [10.2, 3.4],
            [7.4, 14.5],
          ],
        ];
      }
      if (modelType === 'rusa') {
        return [
          [
            [6.2, 12.8],
            [13.4, 10.6],
            [16.4, 4.2],
            [13.2, -2.8],
            [8.8, 3.0],
            [7.2, 8.4],
          ],
          [
            [-10.5, 17.8],
            [0.8, 17.2],
            [10.2, 16.0],
            [12.4, 20.6],
            [2.0, 21.6],
            [-9.2, 21.4],
          ],
          [
            [11.4, -8.2],
            [18.2, -9.2],
            [20.4, -0.8],
            [18.0, 7.6],
            [12.4, 4.2],
            [11.6, -2.6],
          ],
          [
            [7.5, 9.8],
            [15.6, 14.2],
            [19.4, 8.0],
            [16.2, 1.5],
            [10.2, 4.8],
          ],
        ];
      }
      if (modelType === 'ular') {
        return [
          [
            [7.0, 11.2],
            [11.8, 8.8],
            [12.8, 2.6],
            [14.8, -3.8],
            [11.2, -4.4],
            [8.8, 2.0],
            [7.2, 7.4],
          ],
          [
            [2.4, 16.8],
            [10.4, 15.2],
            [16.8, 12.4],
            [13.8, 17.6],
            [6.2, 18.8],
          ],
          [
            [11.8, 0.8],
            [17.6, -2.2],
            [18.8, -8.4],
            [14.8, -9.6],
            [11.4, -3.6],
          ],
        ];
      }
    }

    if (biomeId === 'sawah' && (modelType === 'tikus' || modelType === 'ular')) {
      return [
        [
          [-15.5, 0.6],
          [0.0, -0.2],
          [15.2, 0.8],
          [16.8, 8.4],
          [1.6, 10.2],
          [-14.2, 8.0],
        ],
        [
          [-18.2, 4.8],
          [-4.2, 3.0],
          [11.4, 4.2],
          [18.4, 13.8],
          [3.2, 16.4],
          [-15.6, 14.6],
        ],
        [
          [-11.2, 10.4],
          [4.2, 9.2],
          [14.8, 16.2],
          [0.8, 18.6],
          [-13.4, 17.2],
        ],
      ];
    }

    if (biomeId === 'sawah' && modelType === 'katak') {
      // Frogs hop naturally along wide moist sawah bunds & shallow paddy-field margins
      return [
        [
          [-14.2, -0.4],
          [0.6, -0.8],
          [14.8, 0.0],
          [13.6, 6.8],
          [-1.2, 7.6],
          [-14.6, 5.8],
        ],
        [
          [-16.8, 3.2],
          [-3.2, 2.2],
          [10.8, 3.0],
          [16.4, 12.2],
          [2.4, 14.4],
          [-13.6, 11.8],
        ],
      ];
    }

    if (biomeId === 'gurun' && modelType !== 'elang') {
      // Strictly outside oasis water circle at (3.2, 2.0), radius 5.4 — expansive dry sand loops across all quadrants
      return [
        [
          [17.6, 3.2],
          [13.8, 14.4],
          [-4.2, 13.8],
          [-8.2, 2.0],
          [-2.4, -9.2],
          [14.4, -7.6],
        ],
        [
          [-17.8, -11.2],
          [-6.8, -13.6],
          [-4.8, 2.6],
          [-7.4, 16.4],
          [-18.8, 13.6],
          [-20.4, 1.0],
        ],
        [
          [19.4, 7.5],
          [14.8, 18.4],
          [-2.6, 19.2],
          [-14.6, 9.2],
          [-12.8, -9.8],
          [4.2, -14.8],
          [18.6, -7.8],
        ],
        [
          [14.2, -3.2],
          [20.6, 6.2],
          [16.8, 17.4],
          [5.6, 16.8],
          [-6.4, 19.6],
          [-16.2, 14.2],
          [-11.2, -4.4],
          [3.6, -11.8],
        ],
      ];
    }

    if (biomeId === 'pegunungan' && modelType !== 'elang') {
      // Expansive mossy mountain-forest trails on both West & East banks of the meandering mountain river
      return [
        // East bank scenic mossy ridge loop
        [
          [10.2, 17.4],
          [17.6, 11.8],
          [17.4, -1.2],
          [13.8, -14.2],
          [7.4, -17.8],
          [5.8, -5.8],
          [8.6, 6.8],
        ],
        // West bank lush fern-forest trail loop
        [
          [-6.4, 18.2],
          [-15.2, 14.2],
          [-19.2, 2.4],
          [-19.6, -12.6],
          [-13.4, -18.4],
          [-9.6, -5.8],
          [-7.4, 7.6],
        ],
        // Upper East hillside slope trail
        [
          [13.6, 15.6],
          [20.2, 7.2],
          [19.6, -7.8],
          [15.2, -18.6],
          [8.2, -11.4],
          [9.4, 2.8],
        ],
        // Upper West wooded slope trail
        [
          [-8.8, 15.2],
          [-17.4, 9.8],
          [-20.6, -4.0],
          [-17.6, -16.8],
          [-11.4, -9.8],
          [-8.8, 4.2],
        ],
      ];
    }

    return null;
  }

  private shouldAvoidWater(biomeId: BiomeId, modelType: AnimalModelType): boolean {
    if (biomeId === 'hutan') return modelType === 'harimau' || modelType === 'rusa' || modelType === 'ular';
    if (biomeId === 'sawah') return modelType === 'tikus' || modelType === 'ular';
    if (biomeId === 'gurun') return modelType !== 'elang';
    if (biomeId === 'pegunungan') return modelType !== 'elang';
    return false;
  }

  private isPointInWaterZone(
    biomeId: BiomeId,
    modelType: AnimalModelType,
    x: number,
    z: number,
  ): boolean {
    if (biomeId === 'hutan') {
      return groundHeightAt('hutan', x, z) < 0.1;
    }
    if (biomeId === 'sawah' && (modelType === 'tikus' || modelType === 'ular')) {
      return z < -0.9;
    }
    if (biomeId === 'gurun' && modelType !== 'elang') {
      const dx = x - 3.2;
      const dz = z - 2.0;
      return dx * dx + dz * dz < 5.1 * 5.1;
    }
    if (biomeId === 'pegunungan' && modelType !== 'elang') {
      const rcx = mountainRiverCenterX(z);
      const rhw = mountainRiverHalfWidth(z);
      return Math.abs(x - rcx) < rhw + 0.9;
    }
    return false;
  }

  private getDryGroundPushVector(
    biomeId: BiomeId,
    modelType: AnimalModelType,
    x: number,
    z: number,
  ): { x: number; z: number } {
    if (biomeId === 'hutan') {
      const gx = groundHeightAt('hutan', x + 0.6, z) - groundHeightAt('hutan', x - 0.6, z);
      const gz = groundHeightAt('hutan', x, z + 0.6) - groundHeightAt('hutan', x, z - 0.6);
      const len = Math.hypot(gx, gz);
      if (len > 0.001) return { x: gx / len, z: gz / len };
      return { x: 0.7, z: 0.7 };
    }
    if (biomeId === 'sawah' && (modelType === 'tikus' || modelType === 'ular')) {
      return { x: 0, z: 1 };
    }
    if (biomeId === 'gurun') {
      const dx = x - 3.2;
      const dz = z - 2.0;
      const len = Math.hypot(dx, dz);
      if (len > 0.001) return { x: dx / len, z: dz / len };
      return { x: -1, z: 0 };
    }
    if (biomeId === 'pegunungan') {
      const rcx = mountainRiverCenterX(z);
      return { x: x >= rcx ? 1 : -1, z: 0 };
    }
    return { x: 0, z: 0 };
  }

  private clampToDryGround(biomeId: BiomeId, actor: BiomeActorInstance): void {
    if (biomeId === 'hutan') {
      // Gently push uphill along terrain gradient if collision nudged animal onto the pond edge
      for (let step = 0; step < 3; step++) {
        if (groundHeightAt('hutan', actor.posX, actor.posZ) >= 0.08) break;
        const push = this.getDryGroundPushVector('hutan', actor.modelType, actor.posX, actor.posZ);
        actor.posX += push.x * 0.45;
        actor.posZ += push.z * 0.45;
      }
      return;
    }
    if (biomeId === 'sawah') {
      if (actor.posZ < -0.9) actor.posZ = -0.9;
      return;
    }
    if (biomeId === 'gurun') {
      const dx = actor.posX - 3.2;
      const dz = actor.posZ - 2.0;
      const minR = 5.1;
      const distSq = dx * dx + dz * dz;
      if (distSq < minR * minR) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 0.001 ? dx / dist : -1;
        const nz = dist > 0.001 ? dz / dist : 0;
        actor.posX = 3.2 + nx * minR;
        actor.posZ = 2.0 + nz * minR;
      }
      return;
    }
    if (biomeId === 'pegunungan') {
      const rcx = mountainRiverCenterX(actor.posZ);
      const minDist = mountainRiverHalfWidth(actor.posZ) + 0.95;
      const dx = actor.posX - rcx;
      if (Math.abs(dx) < minDist) {
        actor.posX = rcx + (dx >= 0 ? minDist : -minDist);
      }
    }
  }

  private applyDisturbancePopulations(): void {
    if (this.currentSceneId === 'piramida') return;
    const biome = BIOMES[this.currentSceneId];
    const scenario = biome.disturbances[this.disturbance];
    const counts = scenario.populationCounts;

    // Group actors by role -> speciesId so multi-species trophic roles (e.g. Gurun) distribute counts
    // proportionally across ALL species instead of hiding newly added species behind the first species!
    const roleGroups = new Map<string, Map<string, BiomeActorInstance[]>>();
    this.actors.forEach((actor) => {
      let spMap = roleGroups.get(actor.role);
      if (!spMap) {
        spMap = new Map<string, BiomeActorInstance[]>();
        roleGroups.set(actor.role, spMap);
      }
      let list = spMap.get(actor.species.id);
      if (!list) {
        list = [];
        spMap.set(actor.species.id, list);
      }
      list.push(actor);
    });

    roleGroups.forEach((spMap, role) => {
      const targetTotal =
        role === 'konsumen1'
          ? counts.konsumen1
          : role === 'konsumen2'
            ? counts.konsumen2
            : role === 'konsumen3'
              ? counts.konsumen3
              : Math.max(2, Math.round(4 * scenario.populationMultipliers.pengurai));

      const entries = Array.from(spMap.values());
      if (entries.length === 1) {
        entries[0].forEach((actor, idx) => {
          actor.active = idx < targetTotal;
        });
        return;
      }

      // Compute weighted allocation per species based on baseCount (with round-robin remainder fill)
      const totalBase = entries.reduce((sum, list) => sum + Math.max(1, list[0].species.baseCount), 0);
      const quotas = entries.map((list) => {
        if (targetTotal <= 0) return 0;
        const exact = (targetTotal * Math.max(1, list[0].species.baseCount)) / totalBase;
        return Math.min(list.length, Math.floor(exact));
      });

      let assigned = quotas.reduce((a, b) => a + b, 0);
      // Guarantee at least 1 individual for as many species as targetTotal permits, then fill remainder
      for (let round = 0; round < 6 && assigned < targetTotal; round++) {
        let progressed = false;
        for (let s = 0; s < entries.length && assigned < targetTotal; s++) {
          if (quotas[s] < entries[s].length) {
            quotas[s] += 1;
            assigned += 1;
            progressed = true;
          }
        }
        if (!progressed) break;
      }

      entries.forEach((list, s) => {
        const q = quotas[s];
        list.forEach((actor, idx) => {
          actor.active = idx < q;
        });
      });
    });
  }

  private updateLightingAndAtmosphere(t: number, dt: number): void {
    const id = this.currentSceneId;
    const stressed = id !== 'piramida' && this.disturbance === 'produsen_rusak';
    const noConsumer = id !== 'piramida' && this.disturbance === 'konsumen_hilang';
    const noPredator1 = id !== 'piramida' && this.disturbance === 'predator_menengah_turun';
    const cloudLightFactor =
      id === 'hutan' ? 0.92 + 0.08 * Math.sin(t * 0.22) * Math.cos(t * 0.13) : 1.0;

    let skyHex = 0x324d40;
    let fogDensity = 0.0165;
    let keyHex = 0xffeac0;
    let keyInt = 1.9 * cloudLightFactor;
    let hemiSky = 0x9bc4b4;
    let hemiGnd = 0x2b3e24;
    let hemiInt = 0.82;
    let ambientInt = 0.14;
    let rimHex = 0x9cd3ff;
    let rimInt = 0.6;
    let targetEnvInt = stressed ? 0.58 : 0.74;
    let targetExposure = 0.96;

    if (id === 'laut') {
      // Dynamic depth-driven ocean lighting, underwater color absorption, and visibility fog (shallow -> mid -> deep -> abyssal)
      const depthProfile = computeUnderwaterDepthProfile(
        this.camera.position.y,
        this.camera.position.x,
        this.camera.position.z,
        stressed,
        this.timeOfDay,
      );
      this.currentUnderwaterDepth = THREE.MathUtils.damp(
        this.currentUnderwaterDepth,
        depthProfile.depthFactor,
        3.5,
        dt,
      );
      if (this.onUnderwaterDepthChange) {
        this.onUnderwaterDepthChange(this.currentUnderwaterDepth);
      }

      // Subtle dappled surface-wave light shimmer penetrating the water column
      const waveShimmer = 0.94 + 0.06 * Math.sin(t * 1.15) * Math.cos(t * 0.72);
      skyHex = depthProfile.skyHex;
      fogDensity = depthProfile.fogDensity;
      keyHex = depthProfile.keyHex;
      keyInt = depthProfile.keyIntensity * waveShimmer;
      hemiSky = depthProfile.hemiSkyHex;
      hemiGnd = depthProfile.hemiGroundHex;
      hemiInt = depthProfile.hemiIntensity;
      ambientInt = depthProfile.ambientIntensity * 0.85;
      rimHex = depthProfile.rimHex;
      rimInt = Math.max(depthProfile.rimIntensity, 0.55);
      targetEnvInt = 0.52;
      targetExposure = depthProfile.exposure;

      // Overhead refracted sun angle in water
      _scratchNextVec3.set(
        this.timeOfDay === 'sore' ? -11 : 10,
        28,
        this.timeOfDay === 'siang' ? 6 : 11,
      );
      this.keyLight.position.lerp(_scratchNextVec3, 1 - Math.exp(-2.6 * dt));
    } else if (id === 'sawah') {
      // Fresh sunlit Indonesian countryside morning atmosphere synced with clear morning sky dome
      skyHex = stressed
        ? 0xcabca4
        : this.timeOfDay === 'sore'
          ? 0xecd1ad
          : this.timeOfDay === 'siang'
            ? 0xd6e8f2
            : 0xdbeaf0;
      fogDensity = stressed ? 0.0125 : noPredator1 ? 0.0065 : 0.0034;
      keyHex = 0xfff5dd;
      keyInt = 2.28;
      hemiSky = 0x9ed2f7;
      hemiGnd = 0x4b6830;
      hemiInt = 0.96;
      ambientInt = 0.13;
      rimHex = 0xc9e6ff;
      rimInt = 0.62;
      targetEnvInt = stressed ? 0.6 : 0.76;
      targetExposure = 1.04;
    } else if (id === 'pegunungan') {
      // Crisp photographic alpine morning/day atmosphere synced with clear blue mountain sky dome & valley mist
      skyHex = stressed
        ? 0xb6b0a6
        : this.timeOfDay === 'sore'
          ? 0xe6c8a6
          : this.timeOfDay === 'siang'
            ? 0xc8e3f4
            : 0xcce4f4;
      fogDensity = stressed ? 0.011 : 0.0034;
      keyHex = 0xfff6e4;
      keyInt = 2.28;
      hemiSky = 0x9cd0f8;
      hemiGnd = 0x3b4f34;
      hemiInt = 0.94;
      ambientInt = 0.13;
      rimHex = 0xc8e4ff;
      rimInt = 0.64;
      targetEnvInt = 0.76;
      targetExposure = 1.04;
    } else if (id === 'gurun') {
      // Documentary semi-arid desert atmosphere: horizon-matched pale warm haze (synced with sky dome),
      // crisp morning/afternoon sunlight with warm sand bounce & cool blue sky fill
      skyHex = stressed
        ? 0xc09e78
        : this.timeOfDay === 'sore'
          ? 0xe6be90
          : this.timeOfDay === 'siang'
            ? 0xe3d8c4
            : 0xe5d7be;
      fogDensity = stressed ? 0.0125 : 0.0044;
      keyHex = 0xfff3dc;
      keyInt = 2.3;
      hemiSky = 0xa9cce6;
      hemiGnd = 0xa68156;
      hemiInt = 0.96;
      ambientInt = 0.12;
      rimHex = 0xffebd0;
      rimInt = 0.6;
      targetEnvInt = 0.74;
      targetExposure = 1.02;
    } else if (id === 'piramida') {
      skyHex = 0x101c19;
      fogDensity = 0.012;
      keyHex = 0xfff3d6;
      keyInt = 2.08;
      hemiSky = 0xa7f3d0;
      hemiGnd = 0x182723;
      hemiInt = 0.92;
      ambientInt = 0.14;
      rimHex = 0x93c5fd;
      rimInt = 0.78;
      targetEnvInt = 0.95;
      targetExposure = 1.08;
    } else {
      // Clearer natural Sumatran rainforest atmosphere (deep lush canopy shade + crisp long-range sightlines)
      skyHex = stressed ? 0x4f4032 : 0x324d40;
      fogDensity = stressed ? 0.0155 : 0.0092;
      targetEnvInt = stressed ? 0.56 : 0.72;
    }

    _skyColorTarget.setHex(skyHex);
    _keyColorTarget.setHex(keyHex);
    _hemiSkyTarget.setHex(hemiSky);
    _hemiGndTarget.setHex(hemiGnd);

    if (id !== 'laut' && id !== 'piramida') {
      const hasSkyDome = id === 'gurun' || id === 'sawah' || id === 'pegunungan';
      if (this.timeOfDay === 'pagi') {
        if (!hasSkyDome) _skyColorTarget.lerp(_tintMorningSky, id === 'hutan' ? 0.12 : 0.2);
        _keyColorTarget.lerp(_tintMorningKey, hasSkyDome ? 0.16 : 0.3);
        _scratchNextVec3.set(
          id === 'gurun' ? 26 : id === 'sawah' || id === 'pegunungan' ? 24 : 22,
          id === 'gurun' ? 17 : id === 'sawah' || id === 'pegunungan' ? 20 : 22,
          id === 'gurun' || id === 'sawah' ? 13 : id === 'pegunungan' ? -14 : 10,
        );
      } else if (this.timeOfDay === 'siang') {
        if (!hasSkyDome) _skyColorTarget.lerp(_tintNoonSky, id === 'hutan' ? 0.14 : 0.22);
        keyInt *= id === 'hutan' ? 1.08 : hasSkyDome ? 1.06 : 1.12;
        _scratchNextVec3.set(hasSkyDome ? 13 : 11, hasSkyDome ? 29 : 31, 11);
      } else {
        if (!hasSkyDome) _skyColorTarget.lerp(_tintEveningSky, id === 'hutan' ? 0.24 : 0.35);
        _keyColorTarget.lerp(_tintEveningKey, hasSkyDome ? 0.32 : 0.52);
        keyInt *= 0.92;
        _scratchNextVec3.set(hasSkyDome ? -25 : -21, hasSkyDome ? 13 : 15, hasSkyDome ? 14 : 12);
      }
      this.keyLight.position.lerp(_scratchNextVec3, 1 - Math.exp(-3.0 * dt));
    }

    // Dynamic Three-Point Lighting: keep Rim Light positioned opposite the Key Light for crisp silhouette separation
    _rimPosTarget.set(-this.keyLight.position.x * 0.85, 11.8, -this.keyLight.position.z * 0.85);
    this.rimLight.position.lerp(_rimPosTarget, 1 - Math.exp(-2.8 * dt));

    _fogColorTarget.copy(_skyColorTarget);
    if (id === 'sawah' && noPredator1) {
      _fogColorTarget.lerp(_tintSawahPest, 0.32);
    } else if (noConsumer) {
      // Humid overgrown chlorophyll / algal-bloom mist contrast when consumers vanish
      if (id === 'laut') {
        _fogColorTarget.lerp(_tintNoConsumerOcean, 0.55);
        _skyColorTarget.lerp(_tintNoConsumerOcean, 0.55);
        fogDensity *= 1.48;
      } else {
        _fogColorTarget.lerp(_tintNoConsumerLand, 0.28);
        fogDensity *= 1.35;
      }
    }
    const dampAlpha = 1 - Math.exp(-3.2 * dt);
    (this.scene.background as THREE.Color).lerp(_skyColorTarget, dampAlpha);
    this.fog.color.lerp(_fogColorTarget, dampAlpha);
    this.fog.density = THREE.MathUtils.damp(this.fog.density, fogDensity, 3.2, dt);
    this.keyLight.color.lerp(_keyColorTarget, dampAlpha);
    this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, keyInt, 3.2, dt);
    this.hemiLight.color.lerp(_hemiSkyTarget, dampAlpha);
    this.hemiLight.groundColor.lerp(_hemiGndTarget, dampAlpha);
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, hemiInt, 3.2, dt);
    this.ambientLight.intensity = THREE.MathUtils.damp(this.ambientLight.intensity, ambientInt, 3.2, dt);
    this.rimLight.color.lerp(_rimColorTarget.setHex(rimHex), dampAlpha);
    this.rimLight.intensity = THREE.MathUtils.damp(this.rimLight.intensity, rimInt, 3.2, dt);
    this.scene.environmentIntensity = THREE.MathUtils.damp(
      this.scene.environmentIntensity ?? 0.72,
      targetEnvInt,
      3.0,
      dt,
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      targetExposure,
      3.2,
      dt,
    );

    if (this.sunOrb) {
      _scratchVec3.copy(this.keyLight.position).normalize().multiplyScalar(25);
      _scratchVec3.y += Math.sin(t * 1.1) * 0.35;
      this.sunOrb.position.lerp(_scratchVec3, dampAlpha);
      this.sunOrb.rotation.y += dt * 0.22;
      this.sunOrb.rotation.z = Math.sin(t * 0.65) * 0.06;
    }
  }

  private updateFirstPersonCamera(dt: number): void {
    const fwdInput = (this.fpKeys.fwd ? 1 : 0) - (this.fpKeys.back ? 1 : 0) + this.fpTouchMove.fwd;
    const strafeInput =
      (this.fpKeys.right ? 1 : 0) - (this.fpKeys.left ? 1 : 0) + this.fpTouchMove.strafe;

    if (fwdInput !== 0 || strafeInput !== 0) {
      const len = Math.hypot(fwdInput, strafeInput) || 1;
      const normFwd = fwdInput / Math.max(1, len);
      const normStrafe = strafeInput / Math.max(1, len);
      const walkSpeed = 5.6;

      const fwdX = -Math.sin(this.fpYaw);
      const fwdZ = -Math.cos(this.fpYaw);
      const rightX = Math.cos(this.fpYaw);
      const rightZ = -Math.sin(this.fpYaw);

      let nextX = this.fpPos.x + (fwdX * normFwd + rightX * normStrafe) * walkSpeed * dt;
      let nextZ = this.fpPos.z + (fwdZ * normFwd + rightZ * normStrafe) * walkSpeed * dt;

      // Slide cleanly around trees and boulders
      for (let i = 0; i < this.staticObstacles.length; i++) {
        const obs = this.staticObstacles[i];
        const dx = nextX - obs.x;
        const dz = nextZ - obs.z;
        const minDist = obs.radius + 0.65;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          nextX = obs.x + (dx / dist) * minDist;
          nextZ = obs.z + (dz / dist) * minDist;
        }
      }

      // Stay within broad explorable terrain radius & keep feet out of deep river channel
      const maxFpRadius =
        this.currentSceneId === 'hutan' || this.currentSceneId === 'laut' ? 24.5 : 27.5;
      const radial = Math.hypot(nextX, nextZ);
      if (radial > maxFpRadius) {
        nextX *= maxFpRadius / radial;
        nextZ *= maxFpRadius / radial;
      }

      const nextGroundY = groundHeightAt(this.currentSceneId, nextX, nextZ);
      if (this.currentSceneId !== 'hutan' || nextGroundY >= -0.05) {
        this.fpPos.x = nextX;
        this.fpPos.z = nextZ;
      }
    }

    if (this.currentSceneId === 'laut') {
      // In underwater Jelajah mode, glide freely in 3D water column (dive down to deep floor or swim up toward sunlit surface)
      const floorLimit = groundHeightAt('laut', this.fpPos.x, this.fpPos.z) + 0.9;
      if (fwdInput !== 0) {
        const swimVert = Math.sin(this.fpPitch) * fwdInput * 3.2 * dt;
        this.fpPos.y = THREE.MathUtils.clamp(this.fpPos.y + swimVert, floorLimit, 11.1);
      } else {
        this.fpPos.y = Math.max(this.fpPos.y, floorLimit);
      }
    } else {
      const targetEyeY = groundHeightAt(this.currentSceneId, this.fpPos.x, this.fpPos.z) + 1.68;
      this.fpPos.y = THREE.MathUtils.damp(this.fpPos.y, targetEyeY, 7.5, dt);
    }

    this.camera.position.copy(this.fpPos);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.fpPitch, this.fpYaw, 0);
  }

  /**
   * Smooth horizontal directional roaming in Orbit mode via on-screen arrow buttons or keyboard arrows/WASD.
   * Glides both camera and orbit target together across the expansive 3D biome while smoothly tracking terrain elevation.
   */
  private updateOrbitNavigation(dt: number): void {
    if (this.currentSceneId === 'piramida') return;
    const fwdInput = (this.fpKeys.fwd ? 1 : 0) - (this.fpKeys.back ? 1 : 0) + this.fpTouchMove.fwd;
    const strafeInput =
      (this.fpKeys.right ? 1 : 0) - (this.fpKeys.left ? 1 : 0) + this.fpTouchMove.strafe;

    if (fwdInput === 0 && strafeInput === 0) return;

    this.camTransitionActive = false;

    const len = Math.hypot(fwdInput, strafeInput) || 1;
    const normFwd = fwdInput / Math.max(1, len);
    const normStrafe = strafeInput / Math.max(1, len);

    // Compute camera-relative horizontal XZ forward & right basis (zero per-frame heap allocation)
    _navFwdVec.subVectors(this.controls.target, this.camera.position);
    const camDist = _navFwdVec.length();
    _navFwdVec.y = 0;
    const horizLen = _navFwdVec.length();
    if (horizLen > 0.001) {
      _navFwdVec.divideScalar(horizLen);
    } else {
      _navFwdVec.set(0, 0, -1);
    }
    const rightX = -_navFwdVec.z;
    const rightZ = _navFwdVec.x;

    // Scale roaming glide speed smoothly with zoom distance so wide overview pans swiftly & close-ups feel precise
    const panSpeed = THREE.MathUtils.clamp(camDist * 0.62, 6.5, 18.5);
    const moveX = (_navFwdVec.x * normFwd + rightX * normStrafe) * panSpeed * dt;
    const moveZ = (_navFwdVec.z * normFwd + rightZ * normStrafe) * panSpeed * dt;

    const prevTargetX = this.controls.target.x;
    const prevTargetZ = this.controls.target.z;
    let nextTargetX = prevTargetX + moveX;
    let nextTargetZ = prevTargetZ + moveZ;

    // Clamp cleanly within the biome's expansive scenic exploration radius
    const maxExploreRadius =
      this.currentSceneId === 'hutan' || this.currentSceneId === 'laut' ? 24.5 : 28.0;
    const targetRad = Math.hypot(nextTargetX, nextTargetZ);
    if (targetRad > maxExploreRadius) {
      const s = maxExploreRadius / targetRad;
      nextTargetX *= s;
      nextTargetZ *= s;
    }

    const appliedDx = nextTargetX - prevTargetX;
    const appliedDz = nextTargetZ - prevTargetZ;
    this.controls.target.x = nextTargetX;
    this.controls.target.z = nextTargetZ;
    this.camera.position.x += appliedDx;
    this.camera.position.z += appliedDz;

    // Smoothly track local ground/seabed elevation so hilly valleys, terraces, and dunes stay naturally framed
    const groundY = groundHeightAt(this.currentSceneId, nextTargetX, nextTargetZ);
    const desiredTargetY =
      this.currentSceneId === 'laut' ? Math.max(0.4, groundY + 2.4) : groundY + 1.35;
    const prevTargetY = this.controls.target.y;
    const nextTargetY = THREE.MathUtils.damp(prevTargetY, desiredTargetY, 5.2, dt);
    const deltaY = nextTargetY - prevTargetY;
    this.controls.target.y = nextTargetY;
    this.camera.position.y += deltaY;
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      // Save battery & CPU when tab is hidden on phones/iPads
      if (this.tabHidden) {
        this.frameId = window.setTimeout(tick, 250);
        return;
      }

      const dt = Math.min(this.clock.getDelta(), 0.06);
      const t = this.clock.getElapsedTime();

      this.updateLightingAndAtmosphere(t, dt);

      if (this.cameraMode === 'fp' && this.currentSceneId !== 'piramida') {
        this.updateFirstPersonCamera(dt);
      } else {
        this.updateOrbitNavigation(dt);

        if (this.camTransitionActive) {
          const k = 4.2;
          this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, k, dt);
          this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, k, dt);
          this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, k, dt);

          this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _targetCamLook.x, k, dt);
          this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _targetCamLook.y, k, dt);
          this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _targetCamLook.z, k, dt);

          if (
            this.camera.position.distanceTo(_targetCamPos) < 0.08 &&
            this.controls.target.distanceTo(_targetCamLook) < 0.08
          ) {
            this.camTransitionActive = false;
          }
        }

        this.controls.update();

        // Prevent orbit camera from dipping underneath hilly terrain
        if (this.currentSceneId !== 'piramida') {
          const minCamY =
            groundHeightAt(this.currentSceneId, this.camera.position.x, this.camera.position.z) + 0.95;
          if (this.camera.position.y < minCamY) {
            this.camera.position.y = minCamY;
          }
        }
      }

      // Update embedded GLB animations
      for (let i = 0; i < this.mixers.length; i++) {
        this.mixers[i].update(dt);
      }

      if (this.currentSceneId === 'piramida' && this.pyramidRig) {
        updateInteractiveFoodPyramid(
          this.pyramidRig,
          t,
          dt,
          this.pyramidExplodeTarget,
          this.showEnergyFlow,
          this.pyramidExplodeCurrent,
        );
      } else {
        this.updateBiomeAnimations(t, dt);
      }

      this.updateSelectionVisuals(t, dt);

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private updateBiomeAnimations(t: number, dt: number): void {
    const biomeId = this.currentSceneId as BiomeId;
    const scenario = BIOMES[biomeId].disturbances[this.disturbance];
    const prodMult = scenario.populationMultipliers.produsen;

    const noConsumers1 = this.disturbance === 'konsumen_hilang';
    const noProducers = this.disturbance === 'produsen_rusak';
    const noPredator1 = this.disturbance === 'predator_menengah_turun';
    const noPredator2 = this.disturbance === 'predator_puncak_hilang';
    const activeProdRatio = Math.max(0.28, prodMult);
    for (let i = 0; i < this.producers.length; i++) {
      const p = this.producers[i];
      const shouldStayFull = p.index / p.total < activeProdRatio;
      const overgrowthMult =
        biomeId === 'sawah' || biomeId === 'laut'
          ? 1.46 + Math.sin(t * 1.15 + p.swayPhase) * 0.045
          : 1.34 + Math.sin(t * 0.95 + p.swayPhase) * 0.03;
      const sawahRatDamage = biomeId === 'sawah' && noPredator1;
      const targetScale = noProducers
        ? p.baseScale * 0.14
        : noConsumers1
          ? p.baseScale * overgrowthMult
          : sawahRatDamage
            ? p.baseScale * (shouldStayFull ? 0.64 : 0.36)
            : shouldStayFull
              ? p.baseScale
              : p.baseScale * (noPredator1 ? 0.42 : 0.58);
      const nextS = THREE.MathUtils.damp(p.group.scale.x, targetScale, sawahRatDamage ? 3.8 : 2.6, dt);
      p.group.scale.setScalar(nextS);

      const wiltSign = i % 2 === 0 ? 1 : -1;
      const wiltTilt = noProducers
        ? 0.48 * wiltSign
        : sawahRatDamage
          ? (shouldStayFull ? 0.32 : 0.56) * wiltSign
          : !shouldStayFull
            ? 0.28 * wiltSign
            : 0;
      if (biomeId === 'sawah') {
        // Natural rolling morning breeze wave rippling across rice paddy clumps (heavier crowding sway when overgrown)
        const windPhase = t * 1.45 + p.group.position.x * 0.26 + p.group.position.z * 0.18 + p.swayPhase * 0.35;
        const ampBoost = noConsumers1 ? 1.45 : noProducers || sawahRatDamage ? 0.3 : 1.0;
        p.group.rotation.z = wiltTilt + (Math.sin(windPhase) * 0.052 + Math.sin(windPhase * 2.1) * 0.016) * ampBoost;
        p.group.rotation.x =
          (sawahRatDamage ? 0.22 * (i % 3 === 0 ? 1 : -1) : 0) + Math.cos(windPhase * 0.85) * 0.024 * ampBoost;
      } else {
        const swayAmp = (biomeId === 'hutan' || biomeId === 'pegunungan' ? 0.018 : 0.045) * (noConsumers1 ? 1.5 : noProducers ? 0.25 : 1.0);
        p.group.rotation.z = wiltTilt + Math.sin(t * 1.4 + p.swayPhase) * swayAmp;
      }
    }

    // Visually yellow & dry foreground rice clumps in sawah during rat plague (gagal panen) or drought, restoring cleanly on seimbang
    if (biomeId === 'sawah' && this.producers.length > 0) {
      const seenRiceMats = this.sawahSeenRiceMats;
      seenRiceMats.clear();
      const tintAlpha = 1 - Math.exp(-(noPredator1 ? 3.6 : 2.8) * dt);
      for (let i = 0; i < this.producers.length; i++) {
        const children = this.producers[i].group.children;
        for (let c = 0; c < children.length; c++) {
          const mesh = children[c] as THREE.Mesh;
          if (!mesh.isMesh) continue;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (!mat || !mat.isMeshStandardMaterial || mat.userData?.__highlightClone || seenRiceMats.has(mat)) continue;
          if (!this.sawahRiceBaseColors.has(mat)) {
            this.sawahRiceBaseColors.set(mat, mat.color.getHex());
          }
          seenRiceMats.add(mat);
          const baseHex = this.sawahRiceBaseColors.get(mat)!;
          if (noProducers) {
            _riceTintTarget.setHex(0x8e7648);
          } else if (noPredator1) {
            _riceTintTarget.setHex(0xa88644);
          } else {
            _riceTintTarget.setHex(baseHex);
          }
          mat.color.lerp(_riceTintTarget, tintAlpha);
        }
      }
    }

    // Swell existing decomposer mushrooms when organic litter surges under Tanpa Konsumen I
    for (let i = 0; i < this.decomposerProps.length; i++) {
      const d = this.decomposerProps[i];
      const targetMushS = noConsumers1
        ? d.baseScale * (1.72 + Math.sin(t * 2.1 + d.phase) * 0.08)
        : noProducers
          ? d.baseScale * 0.45
          : d.baseScale;
      const nextM = THREE.MathUtils.damp(d.group.scale.x, targetMushS, 2.8, dt);
      d.group.scale.setScalar(nextM);
    }

    if (this.noConsumerRig) {
      updateNoConsumerEffects(this.noConsumerRig, this.disturbance, t, dt);
    }

    const surgeSpeedBoost = noPredator1
      ? 1.52
      : noPredator2
        ? 1.42
        : noProducers
          ? 0.38
          : noConsumers1
            ? 0.44
            : 1.0;

    // Delegate Sumatran Rainforest wildlife (harimau, rusa, ular) to dedicated behavior-based AI & arboreal climbing engine
    const useRainforestAI = biomeId === 'hutan' && this.rainforestWildlife !== null;
    if (useRainforestAI) {
      this.rainforestWildlife!.update(t, dt, surgeSpeedBoost);
    }

    // Delegate Sawah food-chain wildlife (tikus eating padi, python preying on tikus, eagle catching python)
    const useSawahAI = biomeId === 'sawah' && this.sawahFoodChain !== null;
    if (useSawahAI) {
      this.sawahFoodChain!.update(t, dt, this.disturbance, surgeSpeedBoost);
    }

    // Delegate Ocean, Mountain, and Desert food-chain wildlife AI systems
    const useOceanAI = biomeId === 'laut' && this.oceanFoodChain !== null;
    if (useOceanAI) {
      this.oceanFoodChain!.update(t, dt, this.disturbance, surgeSpeedBoost);
    }

    const useMountainAI = biomeId === 'pegunungan' && this.mountainFoodChain !== null;
    if (useMountainAI) {
      this.mountainFoodChain!.update(t, dt, surgeSpeedBoost);
    }

    const useDesertAI = biomeId === 'gurun' && this.desertFoodChain !== null;
    if (useDesertAI) {
      this.desertFoodChain!.update(t, dt, this.disturbance, surgeSpeedBoost);
    }

    // Pre-scan active Hutan tigers & paired chase runners (zero per-frame heap allocations)
    let activeHutanTigers = 0;
    let runnerSlot0: BiomeActorInstance | null = null;
    let runnerSlot1: BiomeActorInstance | null = null;
    if (biomeId === 'hutan' && !useRainforestAI) {
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        if (!a.active && a.currentScale <= 0.02) continue;
        if (a.modelType === 'harimau' && a.active) activeHutanTigers++;
        if (a.modelType === 'rusa' && a.chaseRole === 'runner' && a.active) {
          if (a.chaseSlot === 0) runnerSlot0 = a;
          else if (a.chaseSlot === 1) runnerSlot1 = a;
        }
      }
    }

    const isHandledByRainforestAI = (actor: BiomeActorInstance): boolean =>
      (useRainforestAI &&
        (actor.modelType === 'harimau' || actor.modelType === 'rusa' || actor.modelType === 'ular')) ||
      (useSawahAI &&
        (actor.modelType === 'tikus' || actor.modelType === 'ular' || actor.modelType === 'elang')) ||
      (useOceanAI &&
        (actor.modelType === 'ikan_kecil' ||
          actor.modelType === 'hiu' ||
          actor.modelType === 'penyu' ||
          actor.modelType === 'kepiting')) ||
      (useMountainAI &&
        (actor.modelType === 'kambing' || actor.modelType === 'rubah' || actor.modelType === 'elang')) ||
      (useDesertAI &&
        (actor.modelType === 'unta' ||
          actor.modelType === 'tikus_kanguru' ||
          actor.modelType === 'kelinci_gurun' ||
          actor.modelType === 'ular_derik' ||
          actor.modelType === 'kalajengking' ||
          actor.modelType === 'rubah_fennec' ||
          actor.modelType === 'koyote' ||
          actor.modelType === 'elang'));

    // Pass 1: Update scales, fluid predator-prey pursuit, and natural quadruped steering
    for (let i = 0; i < this.actors.length; i++) {
      const actor = this.actors[i];
      if (isHandledByRainforestAI(actor)) continue;
      const wasVisible = actor.group.visible;
      const targetS = actor.active ? actor.baseScale : 0.0001;
      actor.currentScale = THREE.MathUtils.damp(actor.currentScale, targetS, 5.0, dt);
      actor.group.visible = actor.currentScale > 0.02;
      if (!actor.group.visible) continue;

      actor.group.scale.setScalar(actor.currentScale);

      const speedMult =
        actor.role === 'konsumen1'
          ? surgeSpeedBoost
          : noProducers || noConsumers1
            ? surgeSpeedBoost // starving predators slow down noticeably when prey/producers vanish
            : noPredator2 && actor.role === 'konsumen2'
              ? 1.38 // unchecked Predator I surges rapidly when apex predator is gone
              : 1;
      let moveSpeedMps = actor.walkSpeedMps * speedMult;

      // Determine paired chase prey for Hutan tigers
      let pairedPrey: BiomeActorInstance | null = null;
      if (biomeId === 'hutan' && actor.chaseRole === 'chaser') {
        pairedPrey =
          actor.chaseSlot === 0
            ? (runnerSlot0 ?? runnerSlot1)
            : (runnerSlot1 ?? runnerSlot0);

        // If tiger just faded back in (e.g. leaving Predator Puncak Hilang), position it cleanly behind its prey
        if (
          !wasVisible &&
          pairedPrey &&
          actor.patrolCurve &&
          pairedPrey.patrolProgress !== undefined
        ) {
          const spawnU = (pairedPrey.patrolProgress - 0.12 + 1) % 1;
          actor.patrolProgress = spawnU;
          actor.patrolCurve.getPointAt(spawnU, _scratchVec3);
          actor.patrolCurve.getTangentAt(spawnU, _scratchTanVec3);
          const tanLen = Math.hypot(_scratchTanVec3.x, _scratchTanVec3.z) || 1;
          actor.posX = _scratchVec3.x - (_scratchTanVec3.z / tanLen) * actor.laneOffset;
          actor.posZ = _scratchVec3.z + (_scratchTanVec3.x / tanLen) * actor.laneOffset;
          actor.headingY = Math.atan2(-_scratchTanVec3.z, _scratchTanVec3.x);
        }
      }

      // 1A. Species gait & animation speed synchronization (strictly locked 1:1 to ground speed)
      if (actor.modelType === 'rusa' && actor.mixer && actor.action) {
        if (actor.runAction) {
          if (actor.chaseRole === 'runner' && activeHutanTigers > 0) {
            // Actively pursued deer sustains a fluid, athletic gallop along the sunlit forest clearing
            actor.isRunning = true;
            actor.gaitTimer = 3.0;
          } else {
            // Calm grazers (or runners when tigers disappear) walk briskly with occasional head glances
            // and rare short gentle canters along the open meadow
            actor.gaitTimer -= dt;
            if (actor.gaitTimer <= 0) {
              actor.isRunning = !actor.isRunning;
              actor.gaitTimer = actor.isRunning
                ? 2.8 + ((i * 1.1 + t) % 2.0)
                : 7.2 + ((i * 1.9 + t) % 5.0);
            }
          }

          actor.runBlend = THREE.MathUtils.damp(actor.runBlend, actor.isRunning ? 1 : 0, 3.2, dt);
          actor.action.setEffectiveWeight(1 - actor.runBlend);
          actor.runAction.setEffectiveWeight(actor.runBlend);
        }

        const paceVariation =
          actor.chaseRole === 'runner' && activeHutanTigers > 0
            ? 1.0 + Math.sin(t * 0.45 + (actor.chaseSlot ?? 0) * 2.1) * 0.05
            : 1.0;
        actor.mixer.timeScale = speedMult * paceVariation;
        const blendedMps = THREE.MathUtils.lerp(actor.walkSpeedMps, actor.runSpeedMps, actor.runBlend);
        const stridePhase =
          actor.runBlend > 0.5 && actor.runAction
            ? (actor.runAction.time / 0.72) * Math.PI * 2
            : ((actor.action.time % 10) / 10) * 7 * Math.PI * 2;
        const pulse = 1 + 0.06 * Math.cos(stridePhase * 2);
        moveSpeedMps = blendedMps * speedMult * paceVariation * pulse;
      } else if (actor.modelType === 'harimau' && biomeId === 'hutan') {
        if (
          pairedPrey &&
          pairedPrey.patrolProgress !== undefined &&
          actor.patrolProgress !== undefined &&
          actor.patrolLength !== undefined
        ) {
          // Smooth signed arc distance behind paired fleeing deer along the clearing loop
          let signedDelta = pairedPrey.patrolProgress - actor.patrolProgress;
          if (signedDelta > 0.5) signedDelta -= 1;
          if (signedDelta < -0.5) signedDelta += 1;
          const signedArcMeters = signedDelta * actor.patrolLength;

          // Natural breathing hunting distance: surges to ~3.4m, eases back to ~5.6m
          const desiredGapMeters = 4.5 + Math.sin(t * 0.58 + (actor.chaseSlot ?? 0) * 2.4) * 1.1;
          const gapError = signedArcMeters - desiredGapMeters;
          const chaseSpeedFactor = THREE.MathUtils.clamp(1.0 + gapError * 0.12, 0.68, 1.24);
          moveSpeedMps = pairedPrey.runSpeedMps * surgeSpeedBoost * chaseSpeedFactor;
        } else {
          // Steady prowling lope if deer are absent
          moveSpeedMps = actor.walkSpeedMps * 0.85;
        }
        if (actor.mixer) {
          // Lock tiger run animation playback 1:1 with ground speed so paws grip naturally
          actor.mixer.timeScale = THREE.MathUtils.clamp(
            moveSpeedMps / Math.max(0.5, actor.walkSpeedMps),
            0.68,
            1.24,
          );
        }
      } else if (actor.modelType === 'tikus' && actor.mixer && actor.actions) {
        // Authentic field-mouse behavior: brisk 4-paw scurrying bursts, abrupt alert freeze-and-sniff pauses,
        // snappy left/right glances, and occasional energetic darting dashes!
        actor.gaitTimer -= dt;
        if (actor.gaitTimer <= 0) {
          if (actor.isPaused) {
            actor.isPaused = false;
            // Surge disturbance or ~35% chance triggers an agile half-bound dart dash
            actor.isRunning = surgeSpeedBoost > 1.05 || ((i * 7 + Math.floor(t * 10)) % 3 === 0);
            actor.gaitTimer = actor.isRunning
              ? 1.6 + ((i * 0.9 + t) % 1.4)
              : 2.8 + ((i * 1.3 + t) % 2.4);
          } else {
            actor.isPaused = true;
            actor.isRunning = false;
            actor.gaitTimer = 1.9 + ((i * 1.1 + t) % 1.7);
          }
        }

        // Crisp rodent stop/start responsiveness (mice halt and dart sharply!)
        actor.moveWeight = THREE.MathUtils.damp(actor.moveWeight, actor.isPaused ? 0 : 1, 8.5, dt);
        actor.runBlend = THREE.MathUtils.damp(actor.runBlend, !actor.isPaused && actor.isRunning ? 1 : 0, 6.5, dt);

        const walkW = actor.moveWeight * (1 - actor.runBlend);
        const runW = actor.moveWeight * actor.runBlend;
        const idleW = 1 - actor.moveWeight;

        if (actor.actions.walk) actor.actions.walk.setEffectiveWeight(walkW);
        if (actor.actions.run) actor.actions.run.setEffectiveWeight(runW);
        if (actor.actions.idle) actor.actions.idle.setEffectiveWeight(idleW);

        const blendedSpeed = THREE.MathUtils.lerp(actor.walkSpeedMps, actor.runSpeedMps, actor.runBlend);
        moveSpeedMps = blendedSpeed * speedMult * actor.moveWeight;

        // Keep idle sniffing at natural 1.0x speed while locking walk/run leg cadence strictly to ground speed
        actor.mixer.timeScale = THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp(speedMult, 0.85, 1.35), actor.moveWeight);
      } else if (actor.modelType === 'katak' && actor.mixer && actor.actions?.jump && actor.actions?.idle) {
        // Authentic amphibian hop-pause-hop rhythm: calm crouching & breathing between crisp forward leaps (zero sliding!)
        const jumpClip = actor.actions.jump.getClip();
        const jumpDur = Math.max(0.25, jumpClip.duration);
        if (actor.isPaused) {
          actor.gaitTimer -= dt;
          actor.moveWeight = THREE.MathUtils.damp(actor.moveWeight, 0, 10.0, dt);
          actor.actions.jump.setEffectiveWeight(actor.moveWeight);
          actor.actions.idle.setEffectiveWeight(1 - actor.moveWeight);
          actor.mixer.timeScale = 1.0;
          moveSpeedMps = 0;

          if (actor.gaitTimer <= 0) {
            actor.isPaused = false;
            actor.hopTimer = 0;
            // Perform 1 or 2 natural consecutive hops (or 2-3 when surging!)
            actor.hopsRemaining = surgeSpeedBoost > 1.05 ? 2 : (i * 5 + Math.floor(t * 3)) % 3 === 0 ? 2 : 1;
            actor.actions.jump.time = 0;
          }
        } else {
          const hopRate = THREE.MathUtils.clamp(speedMult, 0.85, 1.35);
          actor.hopTimer += dt * hopRate;
          actor.moveWeight = THREE.MathUtils.damp(actor.moveWeight, 1, 16.0, dt);
          actor.actions.jump.setEffectiveWeight(actor.moveWeight);
          actor.actions.idle.setEffectiveWeight(1 - actor.moveWeight);
          actor.mixer.timeScale = hopRate;

          const u = THREE.MathUtils.clamp(actor.hopTimer / jumpDur, 0, 1);
          // Forward propulsion strictly during airborne push-off & flight (u ∈ [0.10, 0.84]); dead-stop on touchdown!
          if (u >= 0.1 && u <= 0.84) {
            const airU = (u - 0.1) / 0.74;
            const leapBell = Math.sin(airU * Math.PI);
            moveSpeedMps = actor.walkSpeedMps * hopRate * (0.35 + 1.15 * leapBell);
          } else {
            moveSpeedMps = 0;
          }

          if (actor.hopTimer >= jumpDur) {
            actor.hopsRemaining -= 1;
            if (actor.hopsRemaining > 0) {
              actor.hopTimer = 0;
              actor.actions.jump.time = 0;
            } else {
              actor.isPaused = true;
              actor.hopTimer = 0;
              actor.gaitTimer = 1.4 + ((i * 1.25 + t * 0.7) % 2.1);
            }
          }
        }
      } else if (actor.modelType === 'hiu' && actor.mixer && actor.actions) {
        // Majestic continuous pelagic shark cruising with occasional brisk predatory hunting surges
        actor.gaitTimer -= dt;
        if (actor.gaitTimer <= 0) {
          actor.isRunning = !actor.isRunning;
          actor.gaitTimer = actor.isRunning
            ? 2.8 + ((i * 1.1 + t) % 2.2)
            : 6.5 + ((i * 1.7 + t) % 4.5);
        }
        const wantsHunt = actor.isRunning || surgeSpeedBoost > 1.05;
        actor.runBlend = THREE.MathUtils.damp(actor.runBlend, wantsHunt ? 1 : 0, 2.2, dt);

        if (actor.actions.walk) actor.actions.walk.setEffectiveWeight(1 - actor.runBlend);
        if (actor.actions.run) actor.actions.run.setEffectiveWeight(actor.runBlend);

        const swimSpeed = THREE.MathUtils.lerp(actor.walkSpeedMps, actor.runSpeedMps, actor.runBlend);
        moveSpeedMps = swimSpeed * speedMult;
        actor.mixer.timeScale = THREE.MathUtils.clamp(
          speedMult * (0.94 + actor.runBlend * 0.22),
          0.78,
          1.45,
        );
      } else if (biomeId === 'gurun' && (actor.modelType === 'unta' || actor.modelType === 'kalajengking')) {
        // Natural desert movement rhythm: steady strides punctuated by calm pauses (and occasional defensive scorpion posture)
        actor.gaitTimer -= dt;
        if (actor.gaitTimer <= 0) {
          actor.isPaused = !actor.isPaused;
          if (actor.modelType === 'unta') {
            actor.gaitTimer = actor.isPaused
              ? 3.2 + ((i * 1.3 + t) % 2.4)
              : 8.5 + ((i * 2.1 + t) % 5.0);
          } else {
            actor.defendPose = actor.isPaused && ((i * 3 + Math.floor(t * 2)) % 5 < 2);
            actor.gaitTimer = actor.isPaused
              ? actor.defendPose
                ? 1.5 + ((i * 0.7 + t) % 0.9)
                : 1.8 + ((i * 0.9 + t) % 1.8)
              : 3.6 + ((i * 1.4 + t) % 2.8);
          }
        }
        const dampRate = actor.modelType === 'unta' ? 2.4 : 4.5;
        actor.moveWeight = THREE.MathUtils.damp(actor.moveWeight, actor.isPaused ? 0 : 1, dampRate, dt);
        moveSpeedMps *= actor.moveWeight;

        if (actor.mixer && actor.actions) {
          if (actor.modelType === 'unta') {
            if (actor.actions.walk) actor.actions.walk.setEffectiveWeight(actor.moveWeight);
            if (actor.actions.idle) actor.actions.idle.setEffectiveWeight(1 - actor.moveWeight);
            actor.mixer.timeScale = THREE.MathUtils.lerp(
              1.0,
              THREE.MathUtils.clamp(speedMult, 0.85, 1.32),
              actor.moveWeight,
            );
          } else {
            // Kalajengking: smooth blend between native 8-legged Walk, calm Idle, and raised-stinger Defend!
            actor.defendBlend = THREE.MathUtils.damp(
              actor.defendBlend,
              actor.isPaused && actor.defendPose && actor.actions.defend ? 1 : 0,
              4.8,
              dt,
            );
            const restW = 1 - actor.moveWeight;
            if (actor.actions.walk) actor.actions.walk.setEffectiveWeight(actor.moveWeight);
            if (actor.actions.defend) actor.actions.defend.setEffectiveWeight(restW * actor.defendBlend);
            if (actor.actions.idle) actor.actions.idle.setEffectiveWeight(restW * (1 - actor.defendBlend));
            if (actor.actions.pounce) actor.actions.pounce.setEffectiveWeight(0);
            actor.mixer.timeScale = THREE.MathUtils.lerp(
              0.92,
              THREE.MathUtils.clamp(speedMult * 1.05, 0.82, 1.38),
              actor.moveWeight,
            );
          }
        }
      } else if (actor.mixer) {
        actor.mixer.timeScale = speedMult;
      }

      // 1B. Compute smooth, non-conflicting forward steering target
      let steerX = 0;
      let steerZ = 0;

      if (actor.patrolCurve && actor.patrolProgress !== undefined && actor.patrolLength !== undefined) {
        // Subtle organic trail weave for Hutan runners/chasers (tiger trails with slight corner-cutting lag)
        const dynamicOffset =
          actor.chaseRole === 'runner'
            ? actor.laneOffset + Math.sin(t * 0.52 + (actor.chaseSlot ?? 0) * 2.5) * 0.65
            : actor.chaseRole === 'chaser'
              ? actor.laneOffset + Math.sin((t - 0.55) * 0.52 + (actor.chaseSlot ?? 0) * 2.5) * 0.52
              : actor.laneOffset;

        actor.patrolCurve.getPointAt(actor.patrolProgress, _scratchVec3);
        actor.patrolCurve.getTangentAt(actor.patrolProgress, _scratchTanVec3);
        const cTanLen = Math.hypot(_scratchTanVec3.x, _scratchTanVec3.z) || 1;
        const carrotX = _scratchVec3.x - (_scratchTanVec3.z / cTanLen) * dynamicOffset;
        const carrotZ = _scratchVec3.z + (_scratchTanVec3.x / cTanLen) * dynamicOffset;

        const distToCarrot = Math.hypot(carrotX - actor.posX, carrotZ - actor.posZ);
        const carrotAdvanceMult = distToCarrot < 2.6 ? 1.04 : distToCarrot < 4.8 ? 0.68 : 0.18;
        actor.patrolProgress =
          (actor.patrolProgress + (moveSpeedMps * dt * carrotAdvanceMult) / actor.patrolLength) % 1;

        // Longer look-ahead produces graceful sweeping arcs instead of sharp twitchy turns
        const lookAheadFrac = actor.chaseRole === 'chaser' || actor.chaseRole === 'runner' ? 0.065 : 0.055;
        const lookU = (actor.patrolProgress + lookAheadFrac) % 1;
        actor.patrolCurve.getPointAt(lookU, _scratchNextVec3);
        actor.patrolCurve.getTangentAt(lookU, _scratchTanVec3);
        const nTanLen = Math.hypot(_scratchTanVec3.x, _scratchTanVec3.z) || 1;

        let targetX = _scratchNextVec3.x - (_scratchTanVec3.z / nTanLen) * dynamicOffset;
        let targetZ = _scratchNextVec3.z + (_scratchTanVec3.x / nTanLen) * dynamicOffset;

        // Chasing tiger blends a 28% direct sightline toward its fleeing deer for authentic stalking pursuit
        if (actor.chaseRole === 'chaser' && pairedPrey) {
          const distToPrey = Math.hypot(pairedPrey.posX - actor.posX, pairedPrey.posZ - actor.posZ);
          if (distToPrey > 2.8 && distToPrey < 11.0) {
            targetX = THREE.MathUtils.lerp(targetX, pairedPrey.posX, 0.28);
            targetZ = THREE.MathUtils.lerp(targetZ, pairedPrey.posZ, 0.28);
          }
        }

        steerX = targetX - actor.posX;
        steerZ = targetZ - actor.posZ;
      } else {
        const angSpeed = actor.orbitSpeed * speedMult;
        actor.orbitAngle += dt * angSpeed;
        const r = actor.orbitRadius + Math.sin(t * actor.wobbleFreq + actor.orbitRadius) * actor.wobbleAmp;
        const targetX = Math.cos(actor.orbitAngle + 0.12) * r;
        const targetZ = Math.sin(actor.orbitAngle + 0.12) * r;
        steerX = targetX - actor.posX;
        steerZ = targetZ - actor.posZ;
      }

      const steerLen = Math.hypot(steerX, steerZ);
      if (steerLen > 0.001) {
        steerX /= steerLen;
        steerZ /= steerLen;
      } else {
        steerX = Math.cos(actor.headingY);
        steerZ = -Math.sin(actor.headingY);
      }

      const isFlying = actor.modelType === 'elang';

      // Gentle anticipatory steering around nearby tree trunks & rocks
      if (!isFlying) {
        for (let o = 0; o < this.staticObstacles.length; o++) {
          const obs = this.staticObstacles[o];
          const dx = actor.posX - obs.x;
          const dz = actor.posZ - obs.z;
          const avoidDist = actor.bodyRadius + obs.radius + 0.65;
          const distSq = dx * dx + dz * dz;
          if (distSq < avoidDist * avoidDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const inv = 1 / dist;
            const nx = dx * inv;
            const nz = dz * inv;
            const strength = Math.pow(1 - dist / avoidDist, 1.5) * 1.45;
            steerX += (nx - nz * actor.steerBias * 0.5) * strength;
            steerZ += (nz + nx * actor.steerBias * 0.5) * strength;
          }
        }
      }

      // Gentle personal-space steering between neighboring animals (no pinball bouncing)
      for (let j = 0; j < this.actors.length; j++) {
        if (j === i) continue;
        const other = this.actors[j];
        if (!other.group.visible) continue;
        if (Math.abs(actor.altitude - other.altitude) > 1.8) continue;

        const dx = actor.posX - other.posX;
        const dz = actor.posZ - other.posZ;
        const isPairedChase =
          (actor.chaseRole === 'chaser' && other.chaseRole === 'runner') ||
          (actor.chaseRole === 'runner' && other.chaseRole === 'chaser');
        const avoidDist = actor.bodyRadius + other.bodyRadius + (isPairedChase ? 0.5 : 0.72);
        const distSq = dx * dx + dz * dz;
        if (distSq < avoidDist * avoidDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const inv = 1 / dist;
          const nx = dx * inv;
          const nz = dz * inv;
          const strength = Math.pow(1 - dist / avoidDist, 1.4) * (isPairedChase ? 0.9 : 1.25);
          steerX += (nx - nz * 0.35) * strength;
          steerZ += (nz + nx * 0.35) * strength;
        }
      }

      // Keep land animals steering smoothly away from water pond edges
      if (this.shouldAvoidWater(biomeId, actor.modelType)) {
        const probeX = actor.posX + steerX * 1.8;
        const probeZ = actor.posZ + steerZ * 1.8;
        if (this.isPointInWaterZone(biomeId, actor.modelType, probeX, probeZ)) {
          const dryPush = this.getDryGroundPushVector(biomeId, actor.modelType, actor.posX, actor.posZ);
          steerX += dryPush.x * 2.2;
          steerZ += dryPush.z * 2.2;
        }
      }

      // Realistic quadruped turning inertia (smooth sweeping arcs, zero twitching)
      const desiredHeading = Math.atan2(-steerZ, steerX);
      const angleDiff = Math.atan2(
        Math.sin(desiredHeading - actor.headingY),
        Math.cos(desiredHeading - actor.headingY),
      );
      const turnRate =
        actor.chaseRole === 'chaser' || actor.chaseRole === 'runner'
          ? 3.3
          : actor.modelType === 'rusa'
            ? 2.5
            : actor.modelType === 'tikus' || actor.modelType === 'ikan_kecil'
              ? 4.2
              : 3.1;
      actor.headingY += angleDiff * Math.min(1, turnRate * dt);

      // Subtle inward body bank when curving at speed (quadrupeds, pelagic sharks, & soaring eagles!)
      const targetBank = isFlying
        ? THREE.MathUtils.clamp(-angleDiff * 0.42, -0.34, 0.34)
        : actor.modelType === 'hiu'
          ? THREE.MathUtils.clamp(-angleDiff * 0.55, -0.26, 0.26)
          : actor.modelType === 'rusa' || actor.modelType === 'harimau'
            ? THREE.MathUtils.clamp(-angleDiff * (actor.isRunning || actor.modelType === 'harimau' ? 0.16 : 0.06), -0.09, 0.09)
            : 0;
      actor.currentBank = THREE.MathUtils.damp(
        actor.currentBank,
        targetBank,
        isFlying || actor.modelType === 'hiu' ? 3.2 : 5.5,
        dt,
      );

      // Integrate real-world forward motion strictly along headingY at exact stride speed
      actor.posX += Math.cos(actor.headingY) * moveSpeedMps * dt;
      actor.posZ += -Math.sin(actor.headingY) * moveSpeedMps * dt;
    }

    // Pass 2: Smooth zero-clipping safety resolution (animal-vs-animal, animal-vs-tree, & dry-ground safety)
    for (let pass = 0; pass < 2; pass++) {
      // 2a. Softly damped animal-vs-animal separation (no sudden sideways teleport jitter)
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        if (!a.group.visible || isHandledByRainforestAI(a)) continue;
        for (let j = i + 1; j < this.actors.length; j++) {
          const b = this.actors[j];
          if (!b.group.visible || isHandledByRainforestAI(b)) continue;
          if (Math.abs(a.altitude - b.altitude) > 1.8) continue;

          const dx = b.posX - a.posX;
          const dz = b.posZ - a.posZ;
          const minDist = a.bodyRadius + b.bodyRadius + 0.22;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dist > 0.001 ? dx / dist : 1;
            const nz = dist > 0.001 ? dz / dist : 0;
            const overlap = (minDist - dist) * 0.32;
            a.posX -= nx * overlap;
            a.posZ -= nz * overlap;
            b.posX += nx * overlap;
            b.posZ += nz * overlap;
          }
        }
      }

      // 2b. Animal vs Tree/Rock & Dry-Ground enforcement
      for (let i = 0; i < this.actors.length; i++) {
        const actor = this.actors[i];
        if (!actor.group.visible || isHandledByRainforestAI(actor)) continue;

        if (actor.modelType !== 'elang') {
          for (let o = 0; o < this.staticObstacles.length; o++) {
            const obs = this.staticObstacles[o];
            const dx = actor.posX - obs.x;
            const dz = actor.posZ - obs.z;
            const minDist = actor.bodyRadius + obs.radius + 0.14;
            const distSq = dx * dx + dz * dz;
            if (distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq);
              const nx = dist > 0.001 ? dx / dist : 1;
              const nz = dist > 0.001 ? dz / dist : 0;
              actor.posX = obs.x + nx * minDist;
              actor.posZ = obs.z + nz * minDist;
            }
          }
        }

        if (this.shouldAvoidWater(biomeId, actor.modelType)) {
          this.clampToDryGround(biomeId, actor);
        }

        // Keep animals inside the expansive scenic arena radius
        const radial = Math.hypot(actor.posX, actor.posZ);
        if (radial > 25.5) {
          const clampScale = 25.5 / radial;
          actor.posX *= clampScale;
          actor.posZ *= clampScale;
        }
      }
    }

    // Pass 3: Apply final grounded transforms, natural terrain slope pitch, & procedural limb animations
    for (let i = 0; i < this.actors.length; i++) {
      const actor = this.actors[i];
      if (!actor.group.visible || isHandledByRainforestAI(actor)) continue;

      const groundY = groundHeightAt(biomeId, actor.posX, actor.posZ);
      let hopY = 0;
      let frogJumpPitch = 0;
      if (actor.modelType === 'katak') {
        if (actor.mixer && actor.actions?.jump) {
          if (!actor.isPaused) {
            const jumpDur = Math.max(0.25, actor.actions.jump.getClip().duration);
            const u = THREE.MathUtils.clamp(actor.hopTimer / jumpDur, 0, 1);
            if (u >= 0.1 && u <= 0.84) {
              const airU = (u - 0.1) / 0.74;
              hopY = Math.sin(airU * Math.PI) * 0.24;
              // Natural frog launch pitch: tilt nose up at takeoff, level at apex, dip softly on landing
              frogJumpPitch = Math.cos(airU * Math.PI) * 0.22;
            }
          }
        } else {
          hopY = Math.max(0, Math.sin(t * 4.2 + actor.orbitRadius)) * 0.45;
        }
      } else if (actor.modelType === 'tikus' && !actor.parts && !actor.mixer) {
        hopY = Math.abs(Math.sin(t * 11.2 + actor.orbitRadius)) * 0.042;
      }
      const swimBob = actor.isUnderwater || actor.altitude > 0 ? Math.sin(t * 2.1 + actor.orbitRadius) * 0.28 : 0;
      const y = actor.altitude > 0 ? Math.max(groundY + 0.8, actor.altitude + swimBob) : groundY + hopY;

      actor.group.position.set(actor.posX, y, actor.posZ);
      actor.group.rotation.y = actor.headingY;

      // Subtle terrain slope pitch & lateral contour alignment for grounded quadrupeds & desert/paddy creatures
      const isDesertGroundFauna =
        actor.modelType === 'unta' ||
        actor.modelType === 'kalajengking' ||
        actor.modelType === 'tikus_kanguru' ||
        actor.modelType === 'serangga_gurun' ||
        actor.modelType === 'kelinci_gurun' ||
        actor.modelType === 'kadal_gurun' ||
        actor.modelType === 'rubah_fennec' ||
        actor.modelType === 'ular_derik' ||
        actor.modelType === 'koyote';
      if (
        actor.altitude === 0 &&
        !actor.isUnderwater &&
        (actor.modelType === 'rusa' ||
          actor.modelType === 'harimau' ||
          actor.modelType === 'tikus' ||
          actor.modelType === 'katak' ||
          isDesertGroundFauna)
      ) {
        const fwdX = Math.cos(actor.headingY);
        const fwdZ = -Math.sin(actor.headingY);
        const sampleHalf =
          actor.modelType === 'kalajengking' ||
          actor.modelType === 'tikus' ||
          actor.modelType === 'katak' ||
          actor.modelType === 'tikus_kanguru' ||
          actor.modelType === 'serangga_gurun' ||
          actor.modelType === 'kadal_gurun'
            ? 0.42
            : 0.8;
        const hAhead = groundHeightAt(biomeId, actor.posX + fwdX * sampleHalf, actor.posZ + fwdZ * sampleHalf);
        const hBehind = groundHeightAt(biomeId, actor.posX - fwdX * sampleHalf, actor.posZ - fwdZ * sampleHalf);
        const terrainPitch = THREE.MathUtils.clamp(
          Math.atan2(hAhead - hBehind, sampleHalf * 2),
          -0.28,
          0.28,
        );
        const targetPitch = actor.modelType === 'katak' ? terrainPitch + frogJumpPitch : terrainPitch;
        actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, targetPitch, actor.modelType === 'katak' ? 10.0 : 6.0, dt);

        if (isDesertGroundFauna) {
          // Also match cross-slope lateral roll so desert fauna hug uneven dune slopes cleanly
          const rightX = Math.sin(actor.headingY);
          const rightZ = Math.cos(actor.headingY);
          const latHalf =
            actor.modelType === 'unta' || actor.modelType === 'koyote' ? 0.45 : 0.32;
          const hRight = groundHeightAt(biomeId, actor.posX + rightX * latHalf, actor.posZ + rightZ * latHalf);
          const hLeft = groundHeightAt(biomeId, actor.posX - rightX * latHalf, actor.posZ - rightZ * latHalf);
          const targetSlopeRoll = THREE.MathUtils.clamp(
            -Math.atan2(hRight - hLeft, latHalf * 2),
            -0.24,
            0.24,
          );
          actor.currentBank = THREE.MathUtils.damp(actor.currentBank, targetSlopeRoll, 5.5, dt);
        } else if (actor.modelType === 'tikus' && !actor.parts && !actor.mixer) {
          // Subtle agile rodent scurry side-tilt for static GLB field mouse
          actor.currentBank = Math.sin(t * 11.2 + actor.orbitRadius) * 0.055;
        }

        actor.group.rotation.z = actor.currentPitch;
        actor.group.rotation.x = actor.currentBank;
      } else if (actor.modelType === 'elang') {
        // Natural soaring glide pitch & inward aerodynamic banking
        const thermalPitch = THREE.MathUtils.clamp(Math.cos(t * 2.1 + actor.orbitRadius) * 0.08, -0.14, 0.14);
        actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, thermalPitch, 3.8, dt);
        actor.group.rotation.z = actor.currentPitch;
        actor.group.rotation.x = actor.currentBank;
      } else if (actor.isUnderwater) {
        // Natural fluid swimming pitch & gentle hydrodynamic roll banking for marine life
        const vertVelPitch = THREE.MathUtils.clamp(
          Math.cos(t * 2.1 + actor.orbitRadius) * (actor.modelType === 'hiu' ? 0.11 : 0.16),
          -0.24,
          0.24,
        );
        actor.currentPitch = THREE.MathUtils.damp(actor.currentPitch, vertVelPitch, 4.5, dt);
        if (actor.modelType === 'hiu') {
          // Combine inward turn banking with gentle pelagic glide sway
          const glideRoll = Math.sin(t * 1.05 + actor.orbitRadius) * 0.045;
          actor.group.rotation.x = actor.currentBank + glideRoll;
        } else {
          const swimRoll = Math.sin(t * 0.85 + actor.orbitRadius) * 0.15;
          actor.currentBank = THREE.MathUtils.damp(actor.currentBank, swimRoll, 3.8, dt);
          actor.group.rotation.x = actor.currentBank;
        }
        actor.group.rotation.z = actor.currentPitch;
      }

      if (actor.parts) {
        const animSpeedMult =
          actor.role === 'konsumen1'
            ? surgeSpeedBoost
            : noProducers || noConsumers1
              ? surgeSpeedBoost
              : noPredator2 && actor.role === 'konsumen2'
                ? 1.35
                : 1;
        if (actor.modelType === 'unta' || actor.modelType === 'kalajengking') {
          _desertPoseHint.walkWeight = actor.moveWeight;
          animateAnimalParts(
            actor.parts,
            t + actor.orbitRadius,
            animSpeedMult,
            _desertPoseHint,
          );
        } else {
          animateAnimalParts(actor.parts, t + actor.orbitRadius, animSpeedMult);
        }
      }
    }

    for (let i = 0; i < this.energyParticles.length; i++) {
      const p = this.energyParticles[i];
      // Show exact trophic break in energy flow per disturbance:
      // - Tanpa Produsen: ALL energy segments collapse (nothing captures sunlight!)
      // - Tanpa Konsumen I: Segment 0 (Sun -> Producer) surges, Segments 1..3 break!
      // - Tanpa Predator I (Konsumen II): Segments 2..3 break!
      // - Tanpa Predator II (Apex): Segment 3 breaks!
      const brokenSegment =
        noProducers ||
        (noConsumers1 && p.segmentIndex >= 1 && p.segmentIndex <= 3) ||
        (noPredator1 && (p.segmentIndex === 2 || p.segmentIndex === 3)) ||
        (noPredator2 && p.segmentIndex === 3);
      p.mesh.visible = this.showEnergyFlow && !brokenSegment;
      if (!p.mesh.visible) continue;
      const u = (p.offset + t * p.speed) % 1;
      p.curve.getPointAt(u, _scratchVec3);
      p.mesh.position.copy(_scratchVec3);
      if (noConsumers1 && p.segmentIndex === 0) {
        p.mesh.scale.setScalar(p.baseScale * (1.28 + Math.sin(t * 5.0 + i) * 0.14));
      } else {
        p.mesh.scale.setScalar(p.baseScale);
      }
    }

    if (this.ambientDust) {
      this.ambientDust.rotation.y = t * 0.025;
      this.ambientDust.position.y = Math.sin(t * 0.5) * 0.25;
    }

    if (this.waterMesh) {
      this.waterMesh.position.y += Math.sin(t * 1.4) * 0.0005;
    }

    if (biomeId === 'hutan' && this.rainforestRig) {
      const cloudLightFactor = 0.92 + 0.08 * Math.sin(t * 0.22) * Math.cos(t * 0.13);
      _scratchVec3.copy(this.keyLight.position).normalize();
      updateSumatranRainforest(
        this.rainforestRig,
        t,
        dt,
        cloudLightFactor,
        _scratchVec3,
        this.keyLight.color,
      );
      this.updateRainforestTreeOcclusion(dt);
    }

    if (biomeId === 'laut' && this.underwaterRig) {
      _scratchVec3.copy(this.keyLight.position).normalize();
      updateUnderwaterOcean(
        this.underwaterRig,
        t,
        dt,
        this.currentUnderwaterDepth,
        _scratchVec3,
        noProducers || noConsumers1,
      );
    }

    if (biomeId === 'gurun' && this.desertRig) {
      _scratchVec3.copy(this.keyLight.position).normalize();
      updateDesertBiome(
        this.desertRig,
        t,
        dt,
        _scratchVec3,
        this.timeOfDay,
        noProducers,
      );
    }

    if (biomeId === 'sawah' && this.sawahRig) {
      _scratchVec3.copy(this.keyLight.position).normalize();
      updateSawahBiome(
        this.sawahRig,
        t,
        dt,
        _scratchVec3,
        this.timeOfDay,
        this.disturbance,
      );
    }

    if (biomeId === 'pegunungan' && this.mountainRig) {
      _scratchVec3.copy(this.keyLight.position).normalize();
      updateMountainBiome(
        this.mountainRig,
        t,
        dt,
        _scratchVec3,
        this.timeOfDay,
        this.disturbance,
        this.fog.color,
        this.fog.density,
      );
    }
  }

  /**
   * Zero-GC dynamic see-through fading for Sumatran hero trees that sit between the camera
   * and viewed animals, active hunt/feeding focus, or orbit target so users always have a clear sightline.
   */
  private updateRainforestTreeOcclusion(dt: number): void {
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    this.camera.getWorldDirection(_occCamFwd);

    const hasHunt = this.rainforestWildlife ? this.rainforestWildlife.getActiveHuntFocus(_occHuntFocus) : false;
    let hasSelected = false;
    if (this.selectedTargetObj && this.selectionRing.visible) {
      this.selectedTargetObj.getWorldPosition(_occSelectedPos);
      hasSelected = true;
    }

    const isPointBlockingSegment = (
      tx: number,
      tz: number,
      targetX: number,
      targetZ: number,
      corridorRadius: number,
    ): boolean => {
      const segX = targetX - camX;
      const segZ = targetZ - camZ;
      const segLenSq = segX * segX + segZ * segZ;
      if (segLenSq < 1.2) return false;
      const u = ((tx - camX) * segX + (tz - camZ) * segZ) / segLenSq;
      if (u <= 0.03 || u >= 0.95) return false;
      const closestX = camX + segX * u;
      const closestZ = camZ + segZ * u;
      const dSq = (tx - closestX) * (tx - closestX) + (tz - closestZ) * (tz - closestZ);
      return dSq < corridorRadius * corridorRadius;
    };

    for (let i = 0; i < this.producers.length; i++) {
      const treeGroup = this.producers[i].group;
      const fadeMats = treeGroup.userData.fadeMaterials as THREE.MeshStandardMaterial[] | undefined;
      if (!fadeMats || fadeMats.length === 0) continue;

      const tx = treeGroup.position.x;
      const tz = treeGroup.position.z;

      // 1. Fade if tree trunk/canopy is immediately in front of camera lens
      const toTreeX = tx - camX;
      const toTreeZ = tz - camZ;
      const distCamSq = toTreeX * toTreeX + toTreeZ * toTreeZ;
      let occluding =
        distCamSq < 4.6 * 4.6 &&
        toTreeX * _occCamFwd.x + toTreeZ * _occCamFwd.z > 0.35;

      // 2. Fade if tree sits between camera and orbit focus target
      if (!occluding && this.cameraMode === 'orbit') {
        occluding = isPointBlockingSegment(tx, tz, this.controls.target.x, this.controls.target.z, 2.75);
      }

      // 3. Fade if tree sits between camera and active tiger-deer hunt / feeding spot
      if (!occluding && hasHunt) {
        occluding = isPointBlockingSegment(tx, tz, _occHuntFocus.x, _occHuntFocus.z, 3.1);
      }

      // 4. Fade if tree sits between camera and user-selected animal/object
      if (!occluding && hasSelected) {
        occluding = isPointBlockingSegment(tx, tz, _occSelectedPos.x, _occSelectedPos.z, 2.9);
      }

      // 5. Fade if tree sits directly between camera and any visible tiger or deer
      if (!occluding) {
        for (let a = 0; a < this.actors.length; a++) {
          const actor = this.actors[a];
          if (!actor.group.visible) continue;
          if (actor.modelType !== 'harimau' && actor.modelType !== 'rusa') continue;
          if (isPointBlockingSegment(tx, tz, actor.posX, actor.posZ, 2.55)) {
            occluding = true;
            break;
          }
        }
      }

      const prevFade = typeof treeGroup.userData.treeFade === 'number' ? treeGroup.userData.treeFade : 1.0;
      const nextFade = THREE.MathUtils.damp(prevFade, occluding ? 0.12 : 1.0, 8.5, dt);
      treeGroup.userData.treeFade = nextFade;

      const wantTransparent = nextFade < 0.96;
      for (let m = 0; m < fadeMats.length; m++) {
        const mat = fadeMats[m];
        if (mat.transparent !== wantTransparent) {
          mat.transparent = wantTransparent;
          mat.depthWrite = !wantTransparent;
          mat.needsUpdate = true;
        }
        mat.opacity = wantTransparent ? nextFade : 1.0;
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.currentSceneId === 'piramida') return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const isArrow =
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight';
    if (isArrow) e.preventDefault();
    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      this.fpKeys.fwd = true;
      this.camTransitionActive = false;
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      this.fpKeys.back = true;
      this.camTransitionActive = false;
    } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      this.fpKeys.left = true;
      this.camTransitionActive = false;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      this.fpKeys.right = true;
      this.camTransitionActive = false;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.fpKeys.fwd = false;
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.fpKeys.back = false;
    else if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.fpKeys.left = false;
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') this.fpKeys.right = false;
  }

  private handlePointerDown(e: PointerEvent): void {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (this.cameraMode === 'fp') {
      this.fpDragging = true;
      this.fpLastDrag = { x: e.clientX, y: e.clientY };
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.cameraMode === 'fp' && this.fpDragging) {
      const dx = e.clientX - this.fpLastDrag.x;
      const dy = e.clientY - this.fpLastDrag.y;
      this.fpLastDrag = { x: e.clientX, y: e.clientY };
      this.fpYaw -= dx * 0.0052;
      this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - dy * 0.0044, -0.82, 0.88);
      return;
    }

    // Skip expensive hover raycasting on touchscreens (phones & iPads)
    if (e.pointerType === 'touch' || this.lowPowerMode) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 110) return;
    this.lastHoverCheck = now;

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, true);
    const hitEntity = hits.find((h) => h.object.visible && h.object.userData?.entity);
    this.renderer.domElement.style.cursor = hitEntity ? 'pointer' : 'grab';
  }

  private handlePointerUp(e: PointerEvent): void {
    this.fpDragging = false;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 10) return; // Slightly more forgiving tap tolerance for touchscreens

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, true);
    const hit = hits.find((h) => h.object.visible && h.object.userData?.entity);

    if (hit) {
      const entity = hit.object.userData.entity as SelectedEntity;
      const rootObj = (hit.object.userData.rootObject as THREE.Object3D) || hit.object;
      if (this.currentSceneId === 'gurun' && this.desertFoodChain) {
        this.desertFoodChain.notifyPointerInteraction(hit.point, rootObj, this.camera.position);
      }
      this.selectedTargetObj = rootObj;
      this.selectionRing.visible = this.currentSceneId !== 'piramida';
      this.applySelectionHighlight(rootObj, entity.category);
      if (this.currentSceneId === 'piramida' && entity.category === 'piramida') {
        // Smooth explode-view dissection when clicking a 3D pyramid tier
        this.pyramidExplodeTarget = Math.max(this.pyramidExplodeTarget, 0.58);
      }
      this.focusCameraOnObject(rootObj);
      this.onSelectEntity(entity);
    } else {
      if (
        this.currentSceneId === 'gurun' &&
        this.desertFoodChain &&
        this.raycaster.ray.intersectPlane(this.desertGroundPlane, this.desertTapPoint)
      ) {
        this.desertTapPoint.y = groundHeightAt('gurun', this.desertTapPoint.x, this.desertTapPoint.z);
        this.desertFoodChain.notifyPointerInteraction(this.desertTapPoint, null, this.camera.position);
      }
      if (this.selectedTargetObj) {
        this.clearSelection();
        this.onSelectEntity(null);
      }
    }
  }

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.removeEventListener('pointercancel', this.boundPointerCancel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;

    this.clearActiveWorld();
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
