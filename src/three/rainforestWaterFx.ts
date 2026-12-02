import * as THREE from 'three';

/**
 * Lightweight, zero-allocation Shallow-Water Wading FX Engine for Ekosistem Hutan Tropis.
 * Renders:
 *  1) Expanding concentric water ripple rings (soft procedural radial wave crests)
 *  2) Tight leg-water meniscus / surface-breaking collar rings & trailing V-wake ripples
 *  3) Ballistic shimmering splash droplets arcing upward from paw entries & bounding strides
 *     (spawning delicate secondary micro-ripples when falling back onto the water surface)
 */

interface RippleSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  x: number;
  y: number;
  z: number;
  driftX: number;
  driftZ: number;
}

interface SplashDrop {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  surfaceY: number;
}

let cachedRippleTex: THREE.CanvasTexture | null = null;
let cachedRippleGeo: THREE.PlaneGeometry | null = null;
let cachedDropGeo: THREE.IcosahedronGeometry | null = null;

function getRippleTexture(): THREE.CanvasTexture {
  if (cachedRippleTex) return cachedRippleTex;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Dual concentric translucent wave crests with soft feathered edges (zero hard circle lines)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px + 0.5 - half) / half;
      const dy = (py + 0.5 - half) / half;
      const r = Math.hypot(dx, dy);
      if (r >= 1.0) continue;

      // Primary bright outer ripple crest around r = 0.78
      const outerCrest = Math.exp(-Math.pow((r - 0.78) / 0.085, 2));
      // Subtle secondary inner harmonic wave around r = 0.52
      const innerCrest = Math.exp(-Math.pow((r - 0.52) / 0.095, 2)) * 0.52;
      // Soft faint foam sheen around the inner collar r = 0.28
      const microCrest = Math.exp(-Math.pow((r - 0.28) / 0.08, 2)) * 0.22;

      const edgeFade = Math.max(0, 1 - Math.max(0, (r - 0.88) / 0.12));
      const alpha = Math.min(1, (outerCrest + innerCrest + microCrest) * edgeFade);

      const idx = (py * size + px) * 4;
      // Luminous sunlit aqua-white foam crest
      data[idx] = Math.round(212 + outerCrest * 43);
      data[idx + 1] = Math.round(240 + outerCrest * 15);
      data[idx + 2] = Math.round(236 + outerCrest * 19);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedRippleTex = tex;
  return tex;
}

function getRippleGeometry(): THREE.PlaneGeometry {
  if (cachedRippleGeo) return cachedRippleGeo;
  const geo = new THREE.PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  geo.userData.shared = true;
  cachedRippleGeo = geo;
  return geo;
}

function getDropGeometry(): THREE.IcosahedronGeometry {
  if (cachedDropGeo) return cachedDropGeo;
  const geo = new THREE.IcosahedronGeometry(0.052, 0);
  geo.userData.shared = true;
  cachedDropGeo = geo;
  return geo;
}

const _dropDummy = new THREE.Object3D();

export class RainforestWaterFx {
  public readonly group = new THREE.Group();
  private ripples: RippleSlot[] = [];
  private rippleCursor = 0;

  private drops: SplashDrop[] = [];
  private dropCursor = 0;
  private dropInstanced: THREE.InstancedMesh;
  private dropDirty = false;

  constructor(lowPower = false) {
    this.group.name = 'rainforest_water_fx';

    const rippleCount = lowPower ? 26 : 48;
    const rippleGeo = getRippleGeometry();
    const rippleTex = getRippleTexture();

    for (let i = 0; i < rippleCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: rippleTex,
        color: 0xe6fbf7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(rippleGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.ripples.push({
        mesh,
        mat,
        active: false,
        age: 0,
        duration: 1.2,
        startScale: 0.16,
        endScale: 1.15,
        baseOpacity: 0.72,
        x: 0,
        y: -0.2,
        z: 0,
        driftX: 0,
        driftZ: 0,
      });
    }

    const dropCount = lowPower ? 32 : 68;
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0xdff8f5,
      emissive: 0x62b7ae,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.dropInstanced = new THREE.InstancedMesh(getDropGeometry(), dropMat, dropCount);
    this.dropInstanced.frustumCulled = false;
    this.dropInstanced.renderOrder = 5;
    this.group.add(this.dropInstanced);

    _dropDummy.scale.set(0, 0, 0);
    _dropDummy.updateMatrix();
    for (let i = 0; i < dropCount; i++) {
      this.dropInstanced.setMatrixAt(i, _dropDummy.matrix);
      this.drops.push({
        active: false,
        age: 0,
        maxAge: 0.55,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        baseScale: 1,
        surfaceY: -0.22,
      });
    }
    this.dropInstanced.instanceMatrix.needsUpdate = true;
  }

  /**
   * Emits a concentric expanding water ripple ring right on the shallow pond surface.
   */
  public spawnRipple(
    x: number,
    surfaceY: number,
    z: number,
    startRadius = 0.16,
    endRadius = 1.25,
    duration = 1.35,
    opacity = 0.76,
    driftX = 0.18,
    driftZ = -0.06,
  ): void {
    const slot = this.ripples[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % this.ripples.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.startScale = startRadius;
    slot.endScale = endRadius;
    slot.baseOpacity = opacity;
    slot.x = x;
    slot.y = surfaceY + 0.012;
    slot.z = z;
    slot.driftX = driftX;
    slot.driftZ = driftZ;

    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.rotation.y = Math.random() * Math.PI * 2;
    slot.mesh.scale.setScalar(startRadius);
    slot.mat.opacity = 0.05;
    slot.mesh.visible = true;
  }

  /**
   * Emits shimmering water splash droplets spraying outward & upward from a wading paw.
   * `intensity` ranges 0.25 (gentle stealthy wade) -> 1.0 (full athletic bound/chase across pond).
   */
  public spawnSplash(
    x: number,
    surfaceY: number,
    z: number,
    intensity = 0.55,
    fwdX = 0,
    fwdZ = 0,
  ): void {
    const count = Math.max(2, Math.round(2 + intensity * 6));
    for (let i = 0; i < count; i++) {
      const d = this.drops[this.dropCursor];
      this.dropCursor = (this.dropCursor + 1) % this.drops.length;

      const ang = Math.random() * Math.PI * 2;
      const radialSpeed = (0.38 + Math.random() * 0.85) * (0.55 + intensity * 0.95);
      d.active = true;
      d.age = 0;
      d.maxAge = 0.36 + Math.random() * 0.28 + intensity * 0.14;
      d.x = x + (Math.random() - 0.5) * 0.14;
      d.y = surfaceY + 0.04;
      d.z = z + (Math.random() - 0.5) * 0.14;
      d.vx = Math.cos(ang) * radialSpeed + fwdX * (0.45 + intensity * 0.75);
      d.vy = (0.95 + Math.random() * 1.15) * (0.58 + intensity * 0.82);
      d.vz = Math.sin(ang) * radialSpeed + fwdZ * (0.45 + intensity * 0.75);
      d.baseScale = (0.55 + Math.random() * 0.65) * (0.7 + intensity * 0.55);
      d.surfaceY = surfaceY;
    }
    this.dropDirty = true;
  }

  public update(dt: number, waterSurfaceY: number): void {
    // 1. Advance expanding water ripples (fast radial impulse -> decelerating wave crest fade)
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.duration) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }

      const u = r.age / r.duration;
      // Nonlinear water wave propagation: expands rapidly right at paw entry, slows as wave spreads
      const waveEase = 1 - Math.pow(1 - u, 1.75);
      const radius = r.startScale + (r.endScale - r.startScale) * waveEase;
      const fadeIn = Math.min(1, u / 0.11);
      const fadeOut = Math.pow(1 - u, 1.55);

      r.x += r.driftX * dt;
      r.z += r.driftZ * dt;
      r.mesh.position.set(r.x, waterSurfaceY + 0.012, r.z);
      r.mesh.scale.setScalar(radius);
      r.mat.opacity = r.baseOpacity * fadeIn * fadeOut;
    }

    // 2. Advance ballistic splash droplets
    let anyDropActive = false;
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      if (!d.active) continue;
      anyDropActive = true;
      d.age += dt;

      d.vy -= 7.4 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.vx *= 1 - Math.min(1, 1.6 * dt);
      d.vz *= 1 - Math.min(1, 1.6 * dt);

      if (d.age >= d.maxAge || (d.y <= waterSurfaceY + 0.01 && d.vy < 0)) {
        // Spawn a delicate micro-ripple where larger droplets hit the water surface
        if (d.baseScale > 0.92 && d.y <= waterSurfaceY + 0.03) {
          this.spawnRipple(d.x, waterSurfaceY, d.z, 0.06, 0.38, 0.65, 0.36, 0.12, -0.04);
        }
        d.active = false;
        _dropDummy.position.set(0, -20, 0);
        _dropDummy.scale.set(0, 0, 0);
        _dropDummy.updateMatrix();
        this.dropInstanced.setMatrixAt(i, _dropDummy.matrix);
        this.dropDirty = true;
        continue;
      }

      const lifeFrac = d.age / d.maxAge;
      const sc = d.baseScale * (1 - lifeFrac * 0.45);
      const stretchY = 1 + Math.min(0.85, Math.abs(d.vy) * 0.24);
      _dropDummy.position.set(d.x, d.y, d.z);
      _dropDummy.scale.set(sc * 0.85, sc * stretchY, sc * 0.85);
      _dropDummy.rotation.set(d.age * 4.5, i * 1.1, d.age * 3.2);
      _dropDummy.updateMatrix();
      this.dropInstanced.setMatrixAt(i, _dropDummy.matrix);
      this.dropDirty = true;
    }

    if (this.dropDirty || anyDropActive) {
      this.dropInstanced.instanceMatrix.needsUpdate = true;
      this.dropDirty = false;
    }
  }
}
