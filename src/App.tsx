import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AmbientAudioEngine } from './audio/ambientAudio';
import { AssetManagerDrawer } from './components/AssetManagerDrawer';
import { BottomDock } from './components/BottomDock';
import { DisturbanceIllustration } from './components/DisturbanceIllustration';
import { ActiveVoiceoverSegment, GuidedStoryOverlay } from './components/GuidedStoryOverlay';
import { InspectorModal } from './components/InspectorModal';
import { TopBar } from './components/TopBar';
import { VoiceoverDrawer } from './components/VoiceoverDrawer';
import { BIOMES, VOICEOVER_SCRIPTS } from './data/ecosystemData';
import { CustomAssetSummary, customAssetStore } from './three/customAssets';
import { CameraMode, detectMobileOrTablet, EcosystemEngine } from './three/EcosystemEngine';
import {
  BiomeId,
  DisturbanceMode,
  SceneId,
  SelectedEntity,
  TimeOfDay,
  VoiceoverCue,
  VoiceoverSection,
} from './types/ecosystem';

const TIME_ORDER: TimeOfDay[] = ['pagi', 'siang', 'sore'];
const GENERAL_CHAPTER_LAST_INDEX = 6; // Bagian 1..7 only; Bagian 8..12 are triggered by balance/imbalance buttons

function getDisturbanceChapterIndex(biomeId: BiomeId): number {
  return VOICEOVER_SCRIPTS.findIndex((s) => s.id === `vo_gangguan_${biomeId}`);
}

function getDisturbanceSegmentRange(
  chapter: VoiceoverSection,
  mode: DisturbanceMode,
): { cueIndex: number; startSec: number; endSec: number; cue: VoiceoverCue } | null {
  const cueIndex = chapter.cues.findIndex((c) => c.disturbance === mode);
  if (cueIndex < 0) return null;
  const cue = chapter.cues[cueIndex];
  const nextCue = chapter.cues[cueIndex + 1];
  const endSec = nextCue ? nextCue.atSec : chapter.durationSec;
  return {
    cueIndex,
    startSec: cue.atSec,
    endSec: Math.max(cue.atSec + 1, endSec),
    cue,
  };
}

function getStartChapterForScene(scene: SceneId): number {
  switch (scene) {
    case 'laut':
      return 2;
    case 'sawah':
      return 3;
    case 'pegunungan':
    case 'gurun':
      return 4;
    case 'piramida':
      return 5;
    case 'hutan':
    default:
      return 0;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const selectedLabelRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EcosystemEngine | null>(null);
  const audioRef = useRef<AmbientAudioEngine | null>(null);
  const voAudioRef = useRef<HTMLAudioElement | null>(null);
  const guidedIndexRef = useRef<number>(0);
  const appliedCueIdxRef = useRef<number>(-1);
  const pendingCamTimerRef = useRef<number | null>(null);
  const activeSceneRef = useRef<SceneId>('sawah');
  const isVoMutedRef = useRef<boolean>(false);
  const loadedAudioUrlRef = useRef<string>('');
  const pendingSeekSecRef = useRef<number | null>(null);
  const segmentRangeRef = useRef<ActiveVoiceoverSegment | null>(null);
  const playRequestIdRef = useRef<number>(0);

  const [activeScene, setActiveScene] = useState<SceneId>('sawah');
  const [disturbance, setDisturbance] = useState<DisturbanceMode>('seimbang');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('pagi');
  const [showEnergyFlow, setShowEnergyFlow] = useState<boolean>(false);
  const [pyramidExplode, setPyramidExplode] = useState<number>(0);
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [audioVolume, setAudioVolume] = useState<number>(0.75);
  const [lowPowerMode, setLowPowerMode] = useState<boolean>(() => detectMobileOrTablet());
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [bannerExpanded, setBannerExpanded] = useState<boolean>(() => !detectMobileOrTablet());

  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [voiceoverOpen, setVoiceoverOpen] = useState<boolean>(false);
  const [assetsOpen, setAssetsOpen] = useState<boolean>(false);
  const [assetSummary, setAssetSummary] = useState<CustomAssetSummary>(() =>
    customAssetStore.getSummary(),
  );
  const [webglLost, setWebglLost] = useState<boolean>(false);

  // Synchronized Voiceover + 3D Presentation state
  const [isGuidedPlaying, setIsGuidedPlaying] = useState<boolean>(false);
  const [isGuidedPaused, setIsGuidedPaused] = useState<boolean>(false);
  const [isVoMuted, setIsVoMuted] = useState<boolean>(false);
  const [guidedIndex, setGuidedIndex] = useState<number>(0);
  const [guidedSegment, setGuidedSegment] = useState<ActiveVoiceoverSegment | null>(null);
  const [voCurrentTime, setVoCurrentTime] = useState<number>(0);
  const [voDuration, setVoDuration] = useState<number>(VOICEOVER_SCRIPTS[0].durationSec);

  activeSceneRef.current = activeScene;
  isVoMutedRef.current = isVoMuted;

  const handleEntitySelectedFrom3D = useCallback((entity: SelectedEntity | null) => {
    setSelectedEntity(entity);
    if (entity) {
      if (entity.category === 'piramida') {
        setPyramidExplode((prev) => Math.max(prev, 0.58));
      }
      setInspectorOpen(true);
    }
  }, []);

  const applyVoiceoverCue = useCallback((cue: VoiceoverCue) => {
    setActiveScene((prevScene) => {
      if (prevScene !== cue.sceneId) {
        if (pendingCamTimerRef.current !== null) {
          window.clearTimeout(pendingCamTimerRef.current);
        }
        // Let setScene finish rebuilding before gliding to the choreographed camera angle
        pendingCamTimerRef.current = window.setTimeout(() => {
          engineRef.current?.moveCameraTo(cue.cameraPos, cue.cameraTarget);
          pendingCamTimerRef.current = null;
        }, 70);
      } else {
        engineRef.current?.moveCameraTo(cue.cameraPos, cue.cameraTarget);
      }
      return cue.sceneId;
    });

    setDisturbance(cue.disturbance);
    setShowEnergyFlow(cue.showEnergyFlow);
    setTimeOfDay(cue.timeOfDay);
    if (typeof cue.explodeAmount === 'number') {
      setPyramidExplode(cue.explodeAmount);
    } else if (cue.sceneId !== 'piramida') {
      setPyramidExplode(0);
    }
  }, []);

  const stopGuidedPresentation = useCallback(() => {
    playRequestIdRef.current += 1;
    if (pendingCamTimerRef.current !== null) {
      window.clearTimeout(pendingCamTimerRef.current);
      pendingCamTimerRef.current = null;
    }
    const vo = voAudioRef.current;
    if (vo) {
      vo.pause();
    }
    pendingSeekSecRef.current = null;
    segmentRangeRef.current = null;
    appliedCueIdxRef.current = -1;
    setGuidedSegment(null);
    setIsGuidedPlaying(false);
    setIsGuidedPaused(false);
    setVoCurrentTime(0);
  }, []);

  const startVoiceoverPlayback = useCallback(
    (
      index: number,
      segment?: { cueIndex: number; startSec: number; endSec: number; mode: DisturbanceMode; cue: VoiceoverCue },
    ) => {
      const chapter = VOICEOVER_SCRIPTS[index];
      if (!chapter) {
        stopGuidedPresentation();
        return;
      }

      if (pendingCamTimerRef.current !== null) {
        window.clearTimeout(pendingCamTimerRef.current);
        pendingCamTimerRef.current = null;
      }

      const requestId = ++playRequestIdRef.current;

      if (!voAudioRef.current) {
        const el = new Audio();
        el.preload = 'auto';
        voAudioRef.current = el;
      }

      const vo = voAudioRef.current;
      const startSec = segment ? segment.startSec : 0;
      const nextSegment: ActiveVoiceoverSegment | null = segment
        ? { startSec: segment.startSec, endSec: segment.endSec, mode: segment.mode }
        : null;

      guidedIndexRef.current = index;
      appliedCueIdxRef.current = segment ? segment.cueIndex : 0;
      segmentRangeRef.current = nextSegment;

      setInspectorOpen(false);
      setVoiceoverOpen(false);
      setAssetsOpen(false);
      setCameraMode('orbit');
      setGuidedIndex(index);
      setGuidedSegment(nextSegment);
      setVoCurrentTime(startSec);
      setVoDuration(chapter.durationSec);
      setIsGuidedPaused(false);
      setIsGuidedPlaying(true);

      const initialCue = segment ? segment.cue : chapter.cues[0];
      if (initialCue) {
        applyVoiceoverCue(initialCue);
      }

      vo.pause();
      vo.muted = isVoMutedRef.current;

      if (chapter.audioUrl) {
        const sameSourceReady =
          loadedAudioUrlRef.current === chapter.audioUrl && vo.readyState >= 1;

        if (sameSourceReady) {
          pendingSeekSecRef.current = null;
          vo.muted = isVoMutedRef.current;
          try {
            vo.currentTime = startSec;
          } catch {
            pendingSeekSecRef.current = startSec;
            if (startSec > 0) vo.muted = true;
          }
        } else {
          loadedAudioUrlRef.current = chapter.audioUrl;
          pendingSeekSecRef.current = startSec > 0 ? startSec : null;
          vo.muted = startSec > 0 ? true : isVoMutedRef.current;
          vo.src = chapter.audioUrl;
          vo.load();
        }

        const playPromise = vo.play();
        if (playPromise) {
          void playPromise
            .then(() => {
              if (requestId !== playRequestIdRef.current) return;
              if (pendingSeekSecRef.current !== null && vo.readyState >= 1) {
                try {
                  vo.currentTime = pendingSeekSecRef.current;
                  pendingSeekSecRef.current = null;
                  vo.muted = isVoMutedRef.current;
                } catch {
                  // loadedmetadata handler will complete the seek
                }
              } else if (pendingSeekSecRef.current === null) {
                vo.muted = isVoMutedRef.current;
              }
            })
            .catch((err: unknown) => {
              if (requestId !== playRequestIdRef.current) return;
              const errName =
                typeof err === 'object' && err !== null && 'name' in err
                  ? String((err as { name?: unknown }).name)
                  : '';
              // Ignore benign AbortError when user rapidly taps another button
              if (errName !== 'AbortError') {
                setIsGuidedPaused(true);
              }
            });
        }
      } else {
        loadedAudioUrlRef.current = '';
        pendingSeekSecRef.current = null;
        vo.removeAttribute('src');
        vo.load();
      }
    },
    [applyVoiceoverCue, stopGuidedPresentation],
  );

  const playGuidedChapter = useCallback(
    (index: number) => {
      startVoiceoverPlayback(index);
    },
    [startVoiceoverPlayback],
  );

  const handleSelectDisturbance = useCallback(
    (mode: DisturbanceMode) => {
      const currentScene = activeSceneRef.current;
      if (currentScene === 'piramida') {
        setDisturbance(mode);
        return;
      }

      const chapterIdx = getDisturbanceChapterIndex(currentScene);
      const chapter = chapterIdx >= 0 ? VOICEOVER_SCRIPTS[chapterIdx] : null;
      const seg = chapter ? getDisturbanceSegmentRange(chapter, mode) : null;

      if (chapter && seg) {
        startVoiceoverPlayback(chapterIdx, {
          cueIndex: seg.cueIndex,
          startSec: seg.startSec,
          endSec: seg.endSec,
          mode,
          cue: seg.cue,
        });
      } else {
        stopGuidedPresentation();
        setDisturbance(mode);
      }
    },
    [startVoiceoverPlayback, stopGuidedPresentation],
  );

  // Initialize Three.js EcosystemEngine, Procedural Ambient Audio, and Voiceover Audio once on mount
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new EcosystemEngine(
      container,
      (entity) => handleEntitySelectedFrom3D(entity),
      () => setWebglLost(true),
      detectMobileOrTablet(),
    );
    engineRef.current = engine;
    engine.setSelectedLabelElement(selectedLabelRef.current);

    const audio = new AmbientAudioEngine();
    audioRef.current = audio;
    engine.setUnderwaterDepthListener((depth01) => {
      audio.setUnderwaterDepth(depth01);
    });

    if (!voAudioRef.current) {
      const vo = new Audio();
      vo.preload = 'auto';
      voAudioRef.current = vo;
    }

    return () => {
      if (pendingCamTimerRef.current !== null) {
        window.clearTimeout(pendingCamTimerRef.current);
        pendingCamTimerRef.current = null;
      }
      engine.setSelectedLabelElement(null);
      engine.setUnderwaterDepthListener(null);
      engine.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
      if (voAudioRef.current) {
        voAudioRef.current.pause();
        voAudioRef.current.src = '';
        voAudioRef.current = null;
      }
    };
  }, [handleEntitySelectedFrom3D]);

  // Attach Voiceover Audio event listeners (progress sync, exact segment bounds, & safe chapter advance)
  useEffect(() => {
    const vo = voAudioRef.current;
    if (!vo) return;

    const applyPendingSeek = () => {
      if (pendingSeekSecRef.current !== null && vo.readyState >= 1) {
        const target = pendingSeekSecRef.current;
        pendingSeekSecRef.current = null;
        try {
          vo.currentTime = target;
        } catch {
          // ignore transient seek error
        }
        vo.muted = isVoMutedRef.current;
      }
    };

    const syncTimeAndCues = () => {
      applyPendingSeek();

      const t = vo.currentTime;
      if (Number.isFinite(vo.duration) && vo.duration > 0) {
        setVoDuration(vo.duration);
      }

      const seg = segmentRangeRef.current;
      if (seg) {
        // Single balance/imbalance button explanation: stay strictly within [startSec, endSec]
        if (t < seg.startSec - 0.35) {
          return;
        }
        setVoCurrentTime(Math.min(t, seg.endSec));
        if (t >= seg.endSec - 0.08) {
          stopGuidedPresentation();
        }
        return;
      }

      setVoCurrentTime(t);

      const chapter = VOICEOVER_SCRIPTS[guidedIndexRef.current];
      if (!chapter) return;

      let targetCueIdx = 0;
      for (let c = 0; c < chapter.cues.length; c++) {
        if (t >= chapter.cues[c].atSec) {
          targetCueIdx = c;
        }
      }
      if (targetCueIdx !== appliedCueIdxRef.current) {
        appliedCueIdxRef.current = targetCueIdx;
        applyVoiceoverCue(chapter.cues[targetCueIdx]);
      }
    };

    const handleEnded = () => {
      if (segmentRangeRef.current) {
        stopGuidedPresentation();
        return;
      }
      // General tour only auto-advances across Bagian 1..7; disturbance VOs (Bagian 8..12) run ONLY on demand
      const currentIdx = guidedIndexRef.current;
      if (currentIdx < GENERAL_CHAPTER_LAST_INDEX) {
        playGuidedChapter(currentIdx + 1);
      } else {
        stopGuidedPresentation();
      }
    };

    const handleLoadedMeta = () => {
      if (Number.isFinite(vo.duration) && vo.duration > 0) {
        setVoDuration(vo.duration);
      }
      applyPendingSeek();
    };

    vo.addEventListener('timeupdate', syncTimeAndCues);
    vo.addEventListener('ended', handleEnded);
    vo.addEventListener('loadedmetadata', handleLoadedMeta);
    vo.addEventListener('canplay', applyPendingSeek);

    return () => {
      vo.removeEventListener('timeupdate', syncTimeAndCues);
      vo.removeEventListener('ended', handleEnded);
      vo.removeEventListener('loadedmetadata', handleLoadedMeta);
      vo.removeEventListener('canplay', applyPendingSeek);
    };
  }, [applyVoiceoverCue, playGuidedChapter, stopGuidedPresentation]);

  // Fallback visual timer for chapters awaiting voice recording (audioUrl === '') so 3D cues & segments animate smoothly
  useEffect(() => {
    const chapter = VOICEOVER_SCRIPTS[guidedIndex];
    if (!isGuidedPlaying || isGuidedPaused || !chapter || chapter.audioUrl) return;

    let lastTs = performance.now();
    const timerId = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = (now - lastTs) / 1000;
      lastTs = now;

      setVoCurrentTime((prev) => {
        const next = prev + deltaSec;
        const seg = segmentRangeRef.current;
        if (seg) {
          if (next >= seg.endSec) {
            stopGuidedPresentation();
            return seg.endSec;
          }
          return next;
        }

        let targetCueIdx = 0;
        for (let c = 0; c < chapter.cues.length; c++) {
          if (next >= chapter.cues[c].atSec) {
            targetCueIdx = c;
          }
        }
        if (targetCueIdx !== appliedCueIdxRef.current) {
          appliedCueIdxRef.current = targetCueIdx;
          applyVoiceoverCue(chapter.cues[targetCueIdx]);
        }
        if (next >= chapter.durationSec) {
          stopGuidedPresentation();
          return chapter.durationSec;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(timerId);
  }, [isGuidedPlaying, isGuidedPaused, guidedIndex, applyVoiceoverCue, stopGuidedPresentation]);

  // Sync VO mute state & duck ambient audio gently while voiceover speaks
  useEffect(() => {
    if (voAudioRef.current) {
      voAudioRef.current.muted = isVoMuted;
    }
    audioRef.current?.setDucked(isGuidedPlaying && !isGuidedPaused && !isVoMuted);
  }, [isGuidedPlaying, isGuidedPaused, isVoMuted]);

  // Subscribe to custom GLB / texture uploads
  useEffect(() => {
    return customAssetStore.subscribe(() => {
      setAssetSummary(customAssetStore.getSummary());
    });
  }, []);

  // Keyboard shortcuts: H toggles bottom dock, Escape closes drawers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setVoiceoverOpen(false);
        setInspectorOpen(false);
        setAssetsOpen(false);
        setSelectedEntity(null);
        engineRef.current?.clearSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync state changes to Three.js engine & audio
  useEffect(() => {
    engineRef.current?.setScene(activeScene);
    audioRef.current?.setScene(activeScene);
  }, [activeScene]);

  useEffect(() => {
    engineRef.current?.setDisturbance(disturbance);
  }, [disturbance]);

  useEffect(() => {
    engineRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  useEffect(() => {
    engineRef.current?.setShowEnergyFlow(showEnergyFlow);
  }, [showEnergyFlow]);

  useEffect(() => {
    engineRef.current?.setPyramidExplode(pyramidExplode);
  }, [pyramidExplode]);

  useEffect(() => {
    engineRef.current?.setLowPowerMode(lowPowerMode);
  }, [lowPowerMode]);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    audioRef.current?.setVolume(audioVolume);
  }, [audioVolume]);

  const handleSelectScene = (sceneId: SceneId) => {
    stopGuidedPresentation();
    setSelectedEntity(null);
    engineRef.current?.clearSelection();
    setDisturbance('seimbang');
    setShowEnergyFlow(sceneId === 'piramida');
    if (sceneId === 'piramida') {
      setPyramidExplode(0.25);
      setCameraMode('orbit');
    } else {
      setPyramidExplode(0);
    }
    setActiveScene(sceneId);
  };

  const handleToggleGuidedPlay = () => {
    if (isGuidedPlaying) {
      stopGuidedPresentation();
      return;
    }
    playGuidedChapter(getStartChapterForScene(activeScene));
  };

  const handleToggleGuidedPause = () => {
    const chapter = VOICEOVER_SCRIPTS[guidedIndex];
    const vo = voAudioRef.current;
    if (chapter && !chapter.audioUrl) {
      setIsGuidedPaused((p) => !p);
      return;
    }
    if (!vo) return;
    if (isGuidedPaused) {
      void vo.play().catch(() => {});
      setIsGuidedPaused(false);
    } else {
      vo.pause();
      setIsGuidedPaused(true);
    }
  };

  const handleGuidedPrev = () => {
    if (guidedIndex <= 0) return;
    playGuidedChapter(guidedIndex - 1);
  };

  const handleGuidedNext = () => {
    const maxIdx =
      guidedIndex <= GENERAL_CHAPTER_LAST_INDEX
        ? GENERAL_CHAPTER_LAST_INDEX
        : VOICEOVER_SCRIPTS.length - 1;
    if (guidedIndex >= maxIdx) return;
    playGuidedChapter(guidedIndex + 1);
  };

  const handleSeekVoiceover = (ratio: number) => {
    const vo = voAudioRef.current;
    const chapter = VOICEOVER_SCRIPTS[guidedIndex];
    if (!chapter) return;
    const seg = segmentRangeRef.current;
    const startSec = seg ? seg.startSec : 0;
    const endSec = seg
      ? seg.endSec
      : chapter.audioUrl && vo && Number.isFinite(vo.duration) && vo.duration > 0
        ? vo.duration
        : chapter.durationSec;
    const targetTime = Math.min(endSec, Math.max(startSec, startSec + ratio * (endSec - startSec)));
    if (chapter.audioUrl && vo) {
      pendingSeekSecRef.current = null;
      try {
        vo.currentTime = targetTime;
      } catch {
        pendingSeekSecRef.current = targetTime;
      }
    }
    setVoCurrentTime(targetTime);

    if (!seg) {
      let targetCueIdx = 0;
      for (let c = 0; c < chapter.cues.length; c++) {
        if (targetTime >= chapter.cues[c].atSec) {
          targetCueIdx = c;
        }
      }
      if (targetCueIdx !== appliedCueIdxRef.current) {
        appliedCueIdxRef.current = targetCueIdx;
        applyVoiceoverCue(chapter.cues[targetCueIdx]);
      }
    }
  };

  const handleToggleAudio = () => {
    if (!audioRef.current) return;
    const nextState = audioRef.current.toggle();
    setAudioEnabled(nextState);
  };

  const handleCycleTimeOfDay = () => {
    const nextIdx = (TIME_ORDER.indexOf(timeOfDay) + 1) % TIME_ORDER.length;
    setTimeOfDay(TIME_ORDER[nextIdx]);
  };

  const currentBiome = activeScene !== 'piramida' ? BIOMES[activeScene] : null;
  const activeScenario = currentBiome ? currentBiome.disturbances[disturbance] : null;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b1210]">
      {/* Stable Full-Bleed WebGL Canvas Container (isolated from React UI re-renders) */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 z-0 w-full h-full touch-none"
        aria-label="Viewport 3D Interaktif Ekosistem"
      />

      {/* Graceful WebGL Context Loss Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1210] p-6 text-center">
          <div className="max-w-md space-y-3 border border-white/15 rounded-xl p-6 bg-[#111d1a]">
            <h1 className="font-display text-xl font-semibold text-white">
              Tampilan 3D Sedang Dipulihkan
            </h1>
            <p className="text-sm text-slate-300">
              Konteks grafis WebGL sempat terputus. Muat ulang halaman untuk melanjutkan eksplorasi ekosistem 3D.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 rounded-lg cursor-pointer"
            >
              Muat Ulang Scene
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation Bar */}
      <TopBar
        activeScene={activeScene}
        onSelectScene={handleSelectScene}
        onOpenVoiceover={() => {
          stopGuidedPresentation();
          setInspectorOpen(false);
          setAssetsOpen(false);
          setVoiceoverOpen(true);
        }}
      />

      {/* Minimal Top-Left Scene Spec Title (never obstructs center 3D viewport) */}
      {!isGuidedPlaying && (
        <div className="fixed top-16 left-5 z-10 pointer-events-none max-w-md">
          <h1 className="font-display text-xl md:text-2xl font-semibold text-white drop-shadow">
            {currentBiome ? currentBiome.name : 'Piramida Makanan 3D Interaktif'}
          </h1>
          <p className="text-xs text-slate-200/90 mt-0.5 drop-shadow">
            {currentBiome
              ? cameraMode === 'fp'
                ? 'Mode Jelajah Orang Pertama · Seret layar untuk menoleh 360° · Tekan tombol panah / WASD untuk berkeliling luas'
                : 'Tekan tombol panah (↑↓←→ / WASD) untuk menjelajah area luas · Seret untuk putar 360° · Gulir untuk zoom · Klik satwa/objek untuk info IPA'
              : 'Putar 360° · Geser Bedah Trofik & klik tiap lapisan untuk melihat hukum transfer energi 10%'}
          </p>

          {/* Compact Live Disturbance Impact Banner (hidden during voiceover & collapsible on mobile/tablet) */}
          {activeScenario && currentBiome && disturbance !== 'seimbang' && (
            <div
              className="mt-2 rounded-lg border border-amber-400/45 text-xs text-amber-100 pointer-events-auto overflow-hidden"
              style={{ backgroundColor: 'rgba(22, 17, 10, 0.92)' }}
            >
              <button
                type="button"
                onClick={() => setBannerExpanded((v) => !v)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left cursor-pointer hover:bg-white/[0.04] transition-colors"
                aria-expanded={bannerExpanded}
              >
                <span className="font-semibold text-amber-300 truncate">
                  Gangguan: {activeScenario.shortLabel}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-200/90 shrink-0">
                  <span>{bannerExpanded ? 'Sembunyikan' : 'Ilustrasi'}</span>
                  {bannerExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </span>
              </button>

              {bannerExpanded && (
                <div className="px-3 pb-2.5 pt-1 border-t border-white/10 space-y-2">
                  <p className="text-slate-100 leading-relaxed">
                    {activeScenario.visualSummary}
                  </p>
                  <DisturbanceIllustration biomeId={currentBiome.id} disturbance={disturbance} compact />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-[11px] text-amber-200">
                    <span>Produsen: {activeScenario.populationCounts.produsen}</span>
                    <span>·</span>
                    <span>Konsumen I: {activeScenario.populationCounts.konsumen1}</span>
                    <span>·</span>
                    <span>Konsumen II: {activeScenario.populationCounts.konsumen2}</span>
                    <span>·</span>
                    <span>Puncak: {activeScenario.populationCounts.konsumen3}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Synchronized Voiceover + 3D Guided Presentation Overlay (ultra-slim by default so 3D stays clear) */}
      {isGuidedPlaying && (
        <GuidedStoryOverlay
          activeScene={activeScene}
          disturbance={disturbance}
          chapters={VOICEOVER_SCRIPTS}
          currentIndex={guidedIndex}
          activeSegment={guidedSegment}
          isPaused={isGuidedPaused}
          isMuted={isVoMuted}
          currentTime={voCurrentTime}
          duration={voDuration}
          onTogglePause={handleToggleGuidedPause}
          onToggleMute={() => setIsVoMuted((m) => !m)}
          onPrev={handleGuidedPrev}
          onNext={handleGuidedNext}
          onSelectChapter={playGuidedChapter}
          onSeek={handleSeekVoiceover}
          onClose={stopGuidedPresentation}
        />
      )}

      {/* Floating 3D-Tracked Animal / Organism Name Tag anchored above clicked 3D model */}
      <div
        ref={selectedLabelRef}
        aria-live="polite"
        className="fixed top-0 left-0 z-20 pointer-events-none transition-opacity duration-150 will-change-transform"
        style={{ opacity: 0 }}
      >
        {selectedEntity && (
          <div className="flex flex-col items-center">
            <div
              className="px-3.5 py-2 rounded-lg border border-emerald-400/55 shadow-xl text-center max-w-[240px]"
              style={{ backgroundColor: 'rgba(10, 19, 16, 0.94)' }}
            >
              <div className="font-display text-sm font-semibold text-white leading-tight tracking-tight">
                {selectedEntity.title}
              </div>
              <div className="text-[11px] text-emerald-300 font-medium mt-0.5 leading-snug">
                {selectedEntity.roleLabel}
              </div>
              {!inspectorOpen && (
                <button
                  type="button"
                  onClick={() => setInspectorOpen(true)}
                  className="pointer-events-auto mt-1.5 text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                >
                  Baca Penjelasan
                </button>
              )}
            </div>
            <div
              className="w-2.5 h-2.5 rotate-45 -mt-1.5 border-r border-b border-emerald-400/55"
              style={{ backgroundColor: 'rgba(10, 19, 16, 0.94)' }}
              aria-hidden="true"
            />
          </div>
        )}
      </div>

      {/* On-Demand Inspector & IPA Study Drawer (opens on 3D object click or "Materi") */}
      <InspectorModal
        open={inspectorOpen}
        activeScene={activeScene}
        selectedEntity={selectedEntity}
        disturbance={disturbance}
        onChangeDisturbance={handleSelectDisturbance}
        onSelectEntity={(ent) => {
          setSelectedEntity(ent);
          if (!ent) {
            engineRef.current?.clearSelection();
          }
        }}
        onClose={() => setInspectorOpen(false)}
      />

      {/* Voiceover Audio & Script Drawer */}
      <VoiceoverDrawer
        open={voiceoverOpen}
        activeScene={activeScene}
        onClose={() => setVoiceoverOpen(false)}
        onPlayIn3D={(chapterIndex) => playGuidedChapter(chapterIndex)}
      />

      {/* Custom GLB & Image Texture Asset Manager Drawer */}
      <AssetManagerDrawer
        open={assetsOpen}
        summary={assetSummary}
        onClose={() => setAssetsOpen(false)}
      />

      {/* Touch & Click Directional Arrow Pad for Wide 3D Area Roaming (Orbit + First-Person modes) */}
      {activeScene !== 'piramida' && !isGuidedPlaying && (
        <div
          className="fixed right-4 bottom-24 z-20 flex flex-col items-center gap-1 p-2 rounded-xl border border-white/15 shadow-xl select-none"
          style={{ backgroundColor: 'rgba(13, 22, 20, 0.90)' }}
          aria-label="Kontrol Arah Jelajah Area 3D"
        >
          <span className="text-[10px] font-medium tracking-wide text-emerald-300/90 uppercase mb-0.5">
            Jelajah Area
          </span>
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              engineRef.current?.setFpMoveInput(1, 0);
            }}
            onPointerUp={() => engineRef.current?.setFpMoveInput(0, 0)}
            onPointerCancel={() => engineRef.current?.setFpMoveInput(0, 0)}
            onLostPointerCapture={() => engineRef.current?.setFpMoveInput(0, 0)}
            className="w-10 h-10 rounded-lg border border-white/15 bg-white/[0.07] hover:bg-white/[0.14] active:bg-emerald-500/35 text-slate-100 flex items-center justify-center cursor-pointer touch-none transition-colors"
            aria-label="Geser Maju"
            title="Geser Maju (Panah Atas / W)"
          >
            <ArrowUp className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setFpMoveInput(0, -1);
              }}
              onPointerUp={() => engineRef.current?.setFpMoveInput(0, 0)}
              onPointerCancel={() => engineRef.current?.setFpMoveInput(0, 0)}
              onLostPointerCapture={() => engineRef.current?.setFpMoveInput(0, 0)}
              className="w-10 h-10 rounded-lg border border-white/15 bg-white/[0.07] hover:bg-white/[0.14] active:bg-emerald-500/35 text-slate-100 flex items-center justify-center cursor-pointer touch-none transition-colors"
              aria-label="Geser Kiri"
              title="Geser Kiri (Panah Kiri / A)"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.resetCamera()}
              className="w-10 h-10 rounded-lg border border-emerald-400/30 bg-emerald-500/15 hover:bg-emerald-500/25 active:bg-emerald-500/40 text-emerald-200 flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Kembali ke Pandangan Pusat"
              title="Kembali ke Pusat Ekosistem"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setFpMoveInput(0, 1);
              }}
              onPointerUp={() => engineRef.current?.setFpMoveInput(0, 0)}
              onPointerCancel={() => engineRef.current?.setFpMoveInput(0, 0)}
              onLostPointerCapture={() => engineRef.current?.setFpMoveInput(0, 0)}
              className="w-10 h-10 rounded-lg border border-white/15 bg-white/[0.07] hover:bg-white/[0.14] active:bg-emerald-500/35 text-slate-100 flex items-center justify-center cursor-pointer touch-none transition-colors"
              aria-label="Geser Kanan"
              title="Geser Kanan (Panah Kanan / D)"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              engineRef.current?.setFpMoveInput(-1, 0);
            }}
            onPointerUp={() => engineRef.current?.setFpMoveInput(0, 0)}
            onPointerCancel={() => engineRef.current?.setFpMoveInput(0, 0)}
            onLostPointerCapture={() => engineRef.current?.setFpMoveInput(0, 0)}
            className="w-10 h-10 rounded-lg border border-white/15 bg-white/[0.07] hover:bg-white/[0.14] active:bg-emerald-500/35 text-slate-100 flex items-center justify-center cursor-pointer touch-none transition-colors"
            aria-label="Geser Mundur"
            title="Geser Mundur (Panah Bawah / S)"
          >
            <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <BottomDock
        activeScene={activeScene}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        isGuidedPlaying={isGuidedPlaying}
        onToggleGuidedPlay={handleToggleGuidedPlay}
        disturbance={disturbance}
        onChangeDisturbance={handleSelectDisturbance}
        pyramidExplode={pyramidExplode}
        onChangePyramidExplode={setPyramidExplode}
        showEnergyFlow={showEnergyFlow}
        onToggleEnergyFlow={() => setShowEnergyFlow((v) => !v)}
        timeOfDay={timeOfDay}
        onCycleTimeOfDay={handleCycleTimeOfDay}
        cameraMode={cameraMode}
        onToggleCameraMode={() => setCameraMode((m) => (m === 'orbit' ? 'fp' : 'orbit'))}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        audioVolume={audioVolume}
        onChangeAudioVolume={setAudioVolume}
        lowPowerMode={lowPowerMode}
        onToggleLowPowerMode={() => setLowPowerMode((v) => !v)}
        customAssetCount={
          Object.keys(assetSummary.models).length + Object.keys(assetSummary.textures).length
        }
        onOpenAssets={() => {
          setInspectorOpen(false);
          setVoiceoverOpen(false);
          setAssetsOpen(true);
        }}
        onResetCamera={() => engineRef.current?.resetCamera()}
        onOpenStudyGuide={() => {
          setVoiceoverOpen(false);
          setAssetsOpen(false);
          setInspectorOpen((v) => !v);
        }}
      />
    </main>
  );
}
