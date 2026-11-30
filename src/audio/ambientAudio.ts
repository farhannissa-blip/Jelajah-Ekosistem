import { SceneId } from '../types/ecosystem';

/**
 * 100% Procedural Web Audio API calming ambient soundscape synthesizer.
 * Zero external audio files, zero 404 errors, gentle smooth crossfade per biome.
 * Includes a dedicated spatial, depth-adaptive submerged underwater acoustic engine for `laut`:
 * - Muffled underwater lowpass submersion filtering that darkens naturally with ocean depth
 * - Seamless stereo ocean rumble, flowing underwater current, and distant muffled surface waves
 * - Subtle aqueous ConvolverNode reverb for natural deep-sea resonance
 * - Spatial stereo-panned rising bubble streams, coral reef micro-life, fish swooshes, & distant deep harmonics
 */
export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private riverFilter: BiquadFilterNode | null = null;
  private riverGain: GainNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  // Dedicated realistic Underwater Audio Sub-Graph (active seamlessly when scene === 'laut')
  private underwaterBus: GainNode | null = null;
  private underwaterLowpass: BiquadFilterNode | null = null;
  private underwaterRumbleFilter: BiquadFilterNode | null = null;
  private underwaterRumbleGain: GainNode | null = null;
  private underwaterCurrentFilter: BiquadFilterNode | null = null;
  private underwaterCurrentGain: GainNode | null = null;
  private underwaterCurrentPanner: StereoPannerNode | null = null;
  private underwaterSurfFilter: BiquadFilterNode | null = null;
  private underwaterSurfGain: GainNode | null = null;
  private underwaterPanLfo: OscillatorNode | null = null;
  private underwaterPanLfoGain: GainNode | null = null;
  private underwaterSwellLfo: OscillatorNode | null = null;
  private underwaterSwellLfoGain: GainNode | null = null;
  private underwaterReverb: ConvolverNode | null = null;
  private underwaterReverbGain: GainNode | null = null;
  private underwaterNoiseNode: AudioBufferSourceNode | null = null;

  private chimeTimer: number | null = null;
  private underwaterEventTimer: number | null = null;
  private enabled = false;
  private ducked = false;
  private userVolume = 0.8; // 0..1 user slider volume
  private currentScene: SceneId = 'hutan';
  private underwaterDepth = 0.35; // 0 = shallow reef, 1 = abyssal seabed

  public isEnabled(): boolean {
    return this.enabled;
  }

  private computeMasterLevel(): number {
    const base = this.ducked ? 0.065 : 0.28;
    return Math.max(0.0001, base * this.userVolume);
  }

  public setVolume(vol: number): void {
    this.userVolume = Math.min(1, Math.max(0, vol));
    if (this.enabled && this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.computeMasterLevel(), this.ctx.currentTime, 0.12);
    }
  }

  public setDucked(ducked: boolean): void {
    this.ducked = ducked;
    if (this.enabled && this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.computeMasterLevel(), this.ctx.currentTime, 0.25);
    }
  }

  public setScene(scene: SceneId): void {
    this.currentScene = scene;
    if (this.enabled && this.ctx) {
      this.applySceneProfile(scene);
    }
  }

  /**
   * Smoothly adapts underwater submersion filter, distant surface wave wash,
   * deep ocean pressure rumble, and reverberation based on current ocean depth [0..1].
   */
  public setUnderwaterDepth(depth01: number): void {
    const clamped = Math.min(1, Math.max(0, depth01));
    if (Math.abs(clamped - this.underwaterDepth) < 0.015) return;
    this.underwaterDepth = clamped;
    if (this.enabled && this.ctx && this.currentScene === 'laut') {
      this.applyUnderwaterDepthParams();
    }
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.stop();
      return false;
    } else {
      this.start();
      return true;
    }
  }

  private createSeamlessStereoPinkBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    const fadeSamples = Math.floor(ctx.sampleRate * 0.45);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.025;
        b1 = 0.963 * b1 + white * 0.036;
        b2 = 0.85 * b2 + white * 0.044;
        b3 = 0.55 * b3 + white * 0.028;
        data[i] = (b0 + b1 + b2 + b3) * 0.48;
      }
      // Equal-power crossfade loop tail into head so continuous underwater audio has ZERO loop click or seam
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const tailIdx = length - fadeSamples + i;
        data[i] = data[i] * t + data[tailIdx] * (1 - t);
      }
    }
    return buffer;
  }

  private createUnderwaterReverbImpulse(ctx: AudioContext): AudioBuffer {
    const duration = 2.4;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let smooth = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, 2.6);
        const white = Math.random() * 2 - 1;
        // Heavily low-passed aqueous impulse tail (sound travels far & warm underwater)
        smooth = smooth * 0.88 + white * 0.12;
        data[i] = smooth * env * 0.65;
      }
    }
    return impulse;
  }

  public start(): void {
    if (this.enabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const ctx = this.ctx;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.masterGain.gain.exponentialRampToValueAtTime(this.computeMasterLevel(), ctx.currentTime + 1.2);
      this.masterGain.connect(ctx.destination);

      // Generate 4 seconds of soft pink-ish noise buffer for wind, foliage rustle, and flowing river
      const bufferSize = ctx.sampleRate * 4;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        output[i] = (b0 + b1 + b2 + white * 0.015) * 0.45;
      }

      this.noiseNode = ctx.createBufferSource();
      this.noiseNode.buffer = noiseBuffer;
      this.noiseNode.loop = true;

      this.filterNode = ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 500;
      this.filterNode.Q.value = 1.2;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.45;

      // Dedicated flowing rainforest stream bandpass layer (active in Hutan Tropis & Sawah)
      this.riverFilter = ctx.createBiquadFilter();
      this.riverFilter.type = 'bandpass';
      this.riverFilter.frequency.value = 1150;
      this.riverFilter.Q.value = 0.95;

      this.riverGain = ctx.createGain();
      this.riverGain.gain.value = 0.0001;

      // LFO for gentle breathing wind / ocean wave / river ripple swell
      this.lfoOsc = ctx.createOscillator();
      this.lfoOsc.type = 'sine';
      this.lfoOsc.frequency.value = 0.16;
      this.lfoGain = ctx.createGain();
      this.lfoGain.gain.value = 180;
      this.lfoOsc.connect(this.lfoGain);
      this.lfoGain.connect(this.filterNode.frequency);
      this.lfoGain.connect(this.riverFilter.frequency);

      this.noiseNode.connect(this.filterNode);
      this.filterNode.connect(noiseGain);
      noiseGain.connect(this.masterGain);

      this.noiseNode.connect(this.riverFilter);
      this.riverFilter.connect(this.riverGain);
      this.riverGain.connect(this.masterGain);

      // Gentle calming harmonic drone pad
      this.droneGain = ctx.createGain();
      this.droneGain.gain.value = 0.055;
      this.droneOsc1 = ctx.createOscillator();
      this.droneOsc2 = ctx.createOscillator();
      this.droneOsc1.type = 'sine';
      this.droneOsc2.type = 'triangle';

      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 420;

      this.droneOsc1.connect(droneFilter);
      this.droneOsc2.connect(droneFilter);
      droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);

      // =========================================================================
      // DEDICATED SPATIAL UNDERWATER ACOUSTIC ENGINE (`laut` scene)
      // =========================================================================
      this.underwaterBus = ctx.createGain();
      this.underwaterBus.gain.value = 0.0001;

      // Master underwater lowpass submersion filter (attenuates high air frequencies like being submerged)
      this.underwaterLowpass = ctx.createBiquadFilter();
      this.underwaterLowpass.type = 'lowpass';
      this.underwaterLowpass.frequency.value = 420;
      this.underwaterLowpass.Q.value = 0.85;

      // Aqueous deep-ocean reverberation convolver (subtle cavernous underwater space)
      this.underwaterReverb = ctx.createConvolver();
      this.underwaterReverb.buffer = this.createUnderwaterReverbImpulse(ctx);
      this.underwaterReverbGain = ctx.createGain();
      this.underwaterReverbGain.gain.value = 0.24;

      this.underwaterBus.connect(this.underwaterLowpass);
      this.underwaterLowpass.connect(this.masterGain);
      this.underwaterLowpass.connect(this.underwaterReverb);
      this.underwaterReverb.connect(this.underwaterReverbGain);
      this.underwaterReverbGain.connect(this.masterGain);

      // Seamless 6-second stereo ocean noise source feeding rumble, current, & distant surface waves
      const oceanNoiseBuffer = this.createSeamlessStereoPinkBuffer(ctx, 6.0);
      this.underwaterNoiseNode = ctx.createBufferSource();
      this.underwaterNoiseNode.buffer = oceanNoiseBuffer;
      this.underwaterNoiseNode.loop = true;

      // Layer A: Deep hydrostatic ocean rumble (warm low sub-ocean presence)
      this.underwaterRumbleFilter = ctx.createBiquadFilter();
      this.underwaterRumbleFilter.type = 'lowpass';
      this.underwaterRumbleFilter.frequency.value = 145;
      this.underwaterRumbleFilter.Q.value = 1.1;
      this.underwaterRumbleGain = ctx.createGain();
      this.underwaterRumbleGain.gain.value = 0.72;
      this.underwaterNoiseNode.connect(this.underwaterRumbleFilter);
      this.underwaterRumbleFilter.connect(this.underwaterRumbleGain);
      this.underwaterRumbleGain.connect(this.underwaterBus);

      // Layer B: Gentle drifting underwater current with slow spatial stereo pan sweep
      this.underwaterCurrentFilter = ctx.createBiquadFilter();
      this.underwaterCurrentFilter.type = 'bandpass';
      this.underwaterCurrentFilter.frequency.value = 285;
      this.underwaterCurrentFilter.Q.value = 1.35;
      this.underwaterCurrentGain = ctx.createGain();
      this.underwaterCurrentGain.gain.value = 0.34;
      this.underwaterCurrentPanner = ctx.createStereoPanner();
      this.underwaterCurrentPanner.pan.value = 0;

      this.underwaterPanLfo = ctx.createOscillator();
      this.underwaterPanLfo.type = 'sine';
      this.underwaterPanLfo.frequency.value = 0.085;
      this.underwaterPanLfoGain = ctx.createGain();
      this.underwaterPanLfoGain.gain.value = 0.62;
      this.underwaterPanLfo.connect(this.underwaterPanLfoGain);
      this.underwaterPanLfoGain.connect(this.underwaterCurrentPanner.pan);

      this.underwaterNoiseNode.connect(this.underwaterCurrentFilter);
      this.underwaterCurrentFilter.connect(this.underwaterCurrentGain);
      this.underwaterCurrentGain.connect(this.underwaterCurrentPanner);
      this.underwaterCurrentPanner.connect(this.underwaterBus);

      // Layer C: Distant muffled surface wave surge overhead (stronger in shallow water, fades with depth)
      this.underwaterSurfFilter = ctx.createBiquadFilter();
      this.underwaterSurfFilter.type = 'bandpass';
      this.underwaterSurfFilter.frequency.value = 460;
      this.underwaterSurfFilter.Q.value = 0.7;
      this.underwaterSurfGain = ctx.createGain();
      this.underwaterSurfGain.gain.value = 0.22;

      this.underwaterSwellLfo = ctx.createOscillator();
      this.underwaterSwellLfo.type = 'sine';
      this.underwaterSwellLfo.frequency.value = 0.12;
      this.underwaterSwellLfoGain = ctx.createGain();
      this.underwaterSwellLfoGain.gain.value = 140;
      this.underwaterSwellLfo.connect(this.underwaterSwellLfoGain);
      this.underwaterSwellLfoGain.connect(this.underwaterSurfFilter.frequency);
      this.underwaterSwellLfoGain.connect(this.underwaterCurrentFilter.frequency);

      this.underwaterNoiseNode.connect(this.underwaterSurfFilter);
      this.underwaterSurfFilter.connect(this.underwaterSurfGain);
      this.underwaterSurfGain.connect(this.underwaterBus);

      this.noiseNode.start();
      this.lfoOsc.start();
      this.droneOsc1.start();
      this.droneOsc2.start();
      this.underwaterNoiseNode.start();
      this.underwaterPanLfo.start();
      this.underwaterSwellLfo.start();

      this.enabled = true;
      this.applySceneProfile(this.currentScene);
      this.scheduleNatureAccents();
    } catch {
      this.enabled = false;
    }
  }

  private applyUnderwaterDepthParams(): void {
    if (!this.ctx || !this.underwaterLowpass) return;
    const now = this.ctx.currentTime;
    const d = this.underwaterDepth;

    // Shallow (0): brighter 640Hz water acoustics; Mid (0.35): ~390Hz; Deep (0.72): ~200Hz; Abyssal (1.0): ~125Hz
    const cutoff = 640 * Math.pow(0.20, d);
    this.underwaterLowpass.frequency.setTargetAtTime(cutoff, now, 0.35);

    // Distant surface waves fade smoothly as diver descends deeper
    if (this.underwaterSurfGain) {
      const surfLevel = Math.max(0.005, 0.32 * (1 - d * 0.92));
      this.underwaterSurfGain.gain.setTargetAtTime(surfLevel, now, 0.4);
    }

    // Deep hydrostatic rumble becomes warmer & more prominent in deep ocean
    if (this.underwaterRumbleGain && this.underwaterRumbleFilter) {
      this.underwaterRumbleGain.gain.setTargetAtTime(0.62 + d * 0.45, now, 0.4);
      this.underwaterRumbleFilter.frequency.setTargetAtTime(165 - d * 68, now, 0.4);
    }

    // Cavernous underwater reverb tail deepens gently in deep/abyssal water
    if (this.underwaterReverbGain) {
      this.underwaterReverbGain.gain.setTargetAtTime(0.18 + d * 0.24, now, 0.45);
    }

    // Subtle deep pelagic harmonic resonance lowers softly in deep sea
    if (this.droneOsc1 && this.droneOsc2 && this.droneGain) {
      this.droneOsc1.frequency.setTargetAtTime(110 - d * 36, now, 0.6);
      this.droneOsc2.frequency.setTargetAtTime(165 - d * 55, now, 0.6);
      this.droneGain.gain.setTargetAtTime(0.032 + d * 0.038, now, 0.6);
    }
  }

  private applySceneProfile(scene: SceneId): void {
    if (
      !this.ctx ||
      !this.filterNode ||
      !this.lfoOsc ||
      !this.lfoGain ||
      !this.droneOsc1 ||
      !this.droneOsc2 ||
      !this.droneGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const profiles: Record<
      SceneId,
      { freq: number; q: number; lfoRate: number; lfoDepth: number; d1: number; d2: number; droneVol: number; riverVol: number }
    > = {
      hutan: { freq: 520, q: 0.9, lfoRate: 0.14, lfoDepth: 165, d1: 174.6, d2: 261.6, droneVol: 0.04, riverVol: 0.24 },
      laut: { freq: 145, q: 0.8, lfoRate: 0.09, lfoDepth: 55, d1: 98.0, d2: 146.8, droneVol: 0.042, riverVol: 0.0001 },
      sawah: { freq: 680, q: 0.7, lfoRate: 0.18, lfoDepth: 140, d1: 196.0, d2: 293.7, droneVol: 0.045, riverVol: 0.1 },
      pegunungan: { freq: 760, q: 2.2, lfoRate: 0.22, lfoDepth: 260, d1: 220.0, d2: 329.6, droneVol: 0.055, riverVol: 0.03 },
      gurun: { freq: 440, q: 2.6, lfoRate: 0.09, lfoDepth: 170, d1: 146.8, d2: 220.0, droneVol: 0.05, riverVol: 0.001 },
      piramida: { freq: 380, q: 0.8, lfoRate: 0.08, lfoDepth: 90, d1: 174.6, d2: 261.6, droneVol: 0.075, riverVol: 0.001 },
    };

    const p = profiles[scene];
    this.filterNode.frequency.setTargetAtTime(p.freq, now, 0.5);
    this.filterNode.Q.setTargetAtTime(p.q, now, 0.5);
    this.lfoOsc.frequency.setTargetAtTime(p.lfoRate, now, 0.5);
    this.lfoGain.gain.setTargetAtTime(p.lfoDepth, now, 0.5);
    this.droneOsc1.frequency.setTargetAtTime(p.d1, now, 0.6);
    this.droneOsc2.frequency.setTargetAtTime(p.d2, now, 0.6);
    this.droneGain.gain.setTargetAtTime(p.droneVol, now, 0.6);
    if (this.riverGain) {
      this.riverGain.gain.setTargetAtTime(p.riverVol, now, 0.5);
    }
    if (this.underwaterBus) {
      this.underwaterBus.gain.setTargetAtTime(scene === 'laut' ? 0.92 : 0.0001, now, 0.65);
    }
    if (scene === 'laut') {
      this.applyUnderwaterDepthParams();
    }
  }

  private scheduleNatureAccents(): void {
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer);
    }
    if (this.underwaterEventTimer !== null) {
      window.clearInterval(this.underwaterEventTimer);
    }

    this.chimeTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.masterGain) return;
      if (this.currentScene === 'laut') return; // Handled by dedicated spatial underwater event engine
      if (Math.random() > 0.68) return;
      this.playBiomeAccent(this.currentScene);
    }, 2200);

    // Organic spatial underwater events (rising bubble clusters, reef crackling, passing fish swooshes, distant pelagic calls)
    this.underwaterEventTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.underwaterBus || this.currentScene !== 'laut') return;
      if (Math.random() > 0.74) return;
      this.playSpatialUnderwaterEvent();
    }, 1550);
  }

  private playSpatialUnderwaterEvent(): void {
    if (!this.ctx || !this.underwaterBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const d = this.underwaterDepth;
    const roll = Math.random();

    // Spatial stereo placement [-0.85 .. +0.85] for 3D underwater immersion
    const panner = ctx.createStereoPanner();
    panner.pan.value = (Math.random() * 2 - 1) * 0.82;
    panner.connect(this.underwaterBus);

    if (roll < 0.44) {
      // 1. Realistic Rising Air Bubble Stream (rapid cluster of 3-6 rising buoyant bubble pops)
      const count = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        const delay = i * (0.065 + Math.random() * 0.075);
        const startT = now + delay;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const startFreq = (210 + Math.random() * 240) * (1 - d * 0.35);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startFreq, startT);
        osc.frequency.exponentialRampToValueAtTime(startFreq * (1.55 + Math.random() * 0.35), startT + 0.095);

        g.gain.setValueAtTime(0.0001, startT);
        g.gain.linearRampToValueAtTime(0.075 * (0.65 + Math.random() * 0.45), startT + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, startT + 0.115);

        osc.connect(g);
        g.connect(panner);
        osc.start(startT);
        osc.stop(startT + 0.125);
      }
    } else if (roll < 0.70 && d < 0.78) {
      // 2. Coral Reef Marine Life Micro-Crackle (authentic tropical reef snapping shrimp & grazing fish)
      const clicks = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < clicks; i++) {
        const startT = now + i * (0.09 + Math.random() * 0.16);
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(680 + Math.random() * 620, startT);
        osc.frequency.exponentialRampToValueAtTime(220, startT + 0.025);
        bp.type = 'bandpass';
        bp.frequency.value = 540 + Math.random() * 380;
        bp.Q.value = 3.2;

        const level = 0.048 * (1 - d * 0.85);
        g.gain.setValueAtTime(0.0001, startT);
        g.gain.linearRampToValueAtTime(level, startT + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, startT + 0.032);

        osc.connect(bp);
        bp.connect(g);
        g.connect(panner);
        osc.start(startT);
        osc.stop(startT + 0.04);
      }
    } else if (roll < 0.88) {
      // 3. Soft Passing Fish School / Water Displacement Whoosh sweeping across stereo space
      const dur = 0.75 + Math.random() * 0.55;
      const bufLen = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(140, now);
      bp.frequency.exponentialRampToValueAtTime(260 * (1 - d * 0.35), now + dur * 0.45);
      bp.frequency.exponentialRampToValueAtTime(110, now + dur);
      bp.Q.value = 2.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + dur * 0.38);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      const startPan = (Math.random() < 0.5 ? -1 : 1) * 0.7;
      panner.pan.setValueAtTime(startPan, now);
      panner.pan.linearRampToValueAtTime(-startPan * 0.65, now + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(panner);
      src.start(now);
      src.stop(now + dur + 0.02);
    } else {
      // 4. Distant Deep-Ocean Whale / Pelagic Harmonic Call (calm, resonant, slightly echoing in deeper water)
      const dur = 2.1 + Math.random() * 1.1;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const baseFreq = 92 + Math.random() * 68 - d * 24;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, now + dur);

      const level = 0.045 + d * 0.045;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(level, now + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(g);
      g.connect(panner);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
  }

  private playBiomeAccent(scene: SceneId): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(this.masterGain);

    if (scene === 'hutan') {
      if (Math.random() < 0.38) {
        // Gentle Sumatran rainforest cicada / cricket shimmer
        const freq = 3600 + Math.random() * 900;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.setValueAtTime(freq * 1.03, now + 0.14);
        osc.frequency.setValueAtTime(freq, now + 0.28);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.018, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
        osc.start(now);
        osc.stop(now + 0.65);
      } else {
        // Authentic 2-syllable Sumatran tropical forest bird call
        const base = 1050 + Math.random() * 640;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 1.32, now + 0.08);
        osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.2);
        osc.frequency.exponentialRampToValueAtTime(base * 1.18, now + 0.31);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.065, now + 0.03);
        gain.gain.linearRampToValueAtTime(0.025, now + 0.2);
        gain.gain.linearRampToValueAtTime(0.055, now + 0.27);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        osc.start(now);
        osc.stop(now + 0.45);
      }
    } else if (scene === 'sawah') {
      // Gentle pentatonic bamboo/cricket pulse
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
      const note = notes[Math.floor(Math.random() * notes.length)];
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (scene === 'pegunungan') {
      // Crisp alpine wind chime
      const notes = [659.25, 783.99, 987.77, 1174.66];
      const note = notes[Math.floor(Math.random() * notes.length)];
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      osc.start(now);
      osc.stop(now + 0.95);
    } else {
      // Desert or Pyramid serene harmonic chime
      const notes = [392.0, 440.0, 523.25, 659.25];
      const note = notes[Math.floor(Math.random() * notes.length)];
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.start(now);
      osc.stop(now + 0.9);
    }
  }

  public stop(): void {
    this.enabled = false;
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.underwaterEventTimer !== null) {
      window.clearInterval(this.underwaterEventTimer);
      this.underwaterEventTimer = null;
    }
    try {
      this.noiseNode?.stop();
      this.lfoOsc?.stop();
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.underwaterNoiseNode?.stop();
      this.underwaterPanLfo?.stop();
      this.underwaterSwellLfo?.stop();
    } catch {
      // ignore already stopped oscillators
    }
    this.noiseNode?.disconnect();
    this.filterNode?.disconnect();
    this.riverFilter?.disconnect();
    this.riverGain?.disconnect();
    this.lfoOsc?.disconnect();
    this.lfoGain?.disconnect();
    this.droneOsc1?.disconnect();
    this.droneOsc2?.disconnect();
    this.droneGain?.disconnect();
    this.underwaterNoiseNode?.disconnect();
    this.underwaterRumbleFilter?.disconnect();
    this.underwaterRumbleGain?.disconnect();
    this.underwaterCurrentFilter?.disconnect();
    this.underwaterCurrentGain?.disconnect();
    this.underwaterCurrentPanner?.disconnect();
    this.underwaterSurfFilter?.disconnect();
    this.underwaterSurfGain?.disconnect();
    this.underwaterPanLfo?.disconnect();
    this.underwaterPanLfoGain?.disconnect();
    this.underwaterSwellLfo?.disconnect();
    this.underwaterSwellLfoGain?.disconnect();
    this.underwaterReverb?.disconnect();
    this.underwaterReverbGain?.disconnect();
    this.underwaterLowpass?.disconnect();
    this.underwaterBus?.disconnect();
    this.masterGain?.disconnect();

    this.noiseNode = null;
    this.filterNode = null;
    this.riverFilter = null;
    this.riverGain = null;
    this.lfoOsc = null;
    this.lfoGain = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.droneGain = null;
    this.underwaterNoiseNode = null;
    this.underwaterRumbleFilter = null;
    this.underwaterRumbleGain = null;
    this.underwaterCurrentFilter = null;
    this.underwaterCurrentGain = null;
    this.underwaterCurrentPanner = null;
    this.underwaterSurfFilter = null;
    this.underwaterSurfGain = null;
    this.underwaterPanLfo = null;
    this.underwaterPanLfoGain = null;
    this.underwaterSwellLfo = null;
    this.underwaterSwellLfoGain = null;
    this.underwaterReverb = null;
    this.underwaterReverbGain = null;
    this.underwaterLowpass = null;
    this.underwaterBus = null;
    this.masterGain = null;
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
