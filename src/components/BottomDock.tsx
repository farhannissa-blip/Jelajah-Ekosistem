import {
  BookOpen,
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  Footprints,
  Gauge,
  Play,
  RotateCcw,
  Square,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BIOMES } from '../data/ecosystemData';
import { CameraMode } from '../three/EcosystemEngine';
import { DisturbanceMode, SceneId, TimeOfDay } from '../types/ecosystem';

interface BottomDockProps {
  activeScene: SceneId;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isGuidedPlaying: boolean;
  onToggleGuidedPlay: () => void;
  disturbance: DisturbanceMode;
  onChangeDisturbance: (mode: DisturbanceMode) => void;
  pyramidExplode: number;
  onChangePyramidExplode: (val: number) => void;
  showEnergyFlow: boolean;
  onToggleEnergyFlow: () => void;
  timeOfDay: TimeOfDay;
  onCycleTimeOfDay: () => void;
  cameraMode: CameraMode;
  onToggleCameraMode: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  audioVolume: number;
  onChangeAudioVolume: (vol: number) => void;
  lowPowerMode: boolean;
  onToggleLowPowerMode: () => void;
  customAssetCount: number;
  onOpenAssets: () => void;
  onResetCamera: () => void;
  onOpenStudyGuide: () => void;
}

const TIME_LABELS: Record<TimeOfDay, string> = {
  pagi: 'Pagi',
  siang: 'Siang',
  sore: 'Sore',
};

const DISTURBANCE_MODES: DisturbanceMode[] = [
  'seimbang',
  'produsen_rusak',
  'konsumen_hilang',
  'predator_menengah_turun',
  'predator_puncak_hilang',
];

export function BottomDock({
  activeScene,
  collapsed,
  onToggleCollapse,
  isGuidedPlaying,
  onToggleGuidedPlay,
  disturbance,
  onChangeDisturbance,
  pyramidExplode,
  onChangePyramidExplode,
  showEnergyFlow,
  onToggleEnergyFlow,
  timeOfDay,
  onCycleTimeOfDay,
  cameraMode,
  onToggleCameraMode,
  audioEnabled,
  onToggleAudio,
  audioVolume,
  onChangeAudioVolume,
  lowPowerMode,
  onToggleLowPowerMode,
  customAssetCount,
  onOpenAssets,
  onResetCamera,
  onOpenStudyGuide,
}: BottomDockProps) {
  const isPyramid = activeScene === 'piramida';
  const biome = !isPyramid ? BIOMES[activeScene] : null;

  return (
    <div
      className="fixed left-1/2 bottom-3 z-20 flex flex-col items-center transition-transform duration-300 ease-out"
      style={{
        transform: collapsed
          ? 'translate(-50%, calc(100% - 22px))'
          : 'translate(-50%, 0)',
        width: 'min(1080px, 96vw)',
      }}
    >
      {/* Collapse / Expand Toggle Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        title="Sembunyikan atau tampilkan panel kontrol (Tombol H)"
        className="inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-medium text-slate-200 hover:text-white border border-b-0 border-white/15 rounded-t-lg cursor-pointer transition-colors"
        style={{ backgroundColor: 'rgba(13, 22, 20, 0.92)' }}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>Tampilkan Kontrol</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Sembunyikan Kontrol</span>
          </>
        )}
      </button>

      {/* Compact Horizontal Control Dock (scrolls cleanly on narrow phones/iPad) */}
      <div
        className="w-full rounded-xl border border-white/15 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xl overflow-x-auto eco-scroll"
        style={{ backgroundColor: 'rgba(13, 22, 20, 0.92)' }}
      >
        <div className="flex items-center justify-between gap-2.5 min-w-max">
          {/* Primary Action: Putar Animasi Penjelasan */}
          <button
            type="button"
            onClick={onToggleGuidedPlay}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
              isGuidedPlaying
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {isGuidedPlaying ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Hentikan VO</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Putar Animasi VO</span>
              </>
            )}
          </button>

          {/* Center Control: Biome Disturbance Simulation OR Pyramid Dissect Slider */}
          {isPyramid ? (
            <div className="flex items-center gap-3 min-w-[220px] sm:min-w-[280px] px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04]">
              <label
                htmlFor="pyramid-explode-slider"
                className="text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                Bedah Trofik
              </label>
              <input
                id="pyramid-explode-slider"
                type="range"
                min={0}
                max={100}
                value={Math.round(pyramidExplode * 100)}
                onChange={(e) => onChangePyramidExplode(Number(e.target.value) / 100)}
                className="eco-slider flex-1"
              />
              <span className="font-mono-tabular text-xs font-semibold text-emerald-300 w-9 text-right">
                {Math.round(pyramidExplode * 100)}%
              </span>
            </div>
          ) : (
            <div
              role="group"
              aria-label="Simulasi Gangguan Ekosistem"
              className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.05] border border-white/10"
            >
              {DISTURBANCE_MODES.map((mode) => {
                const active = disturbance === mode;
                const label = biome ? biome.disturbances[mode].shortLabel : mode;
                const isWarning = mode !== 'seimbang';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeDisturbance(mode)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? isWarning
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : 'bg-emerald-400 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleEnergyFlow}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                showEnergyFlow
                  ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Energi</span>
            </button>

            {!isPyramid && (
              <button
                type="button"
                onClick={onCycleTimeOfDay}
                title="Ubah Pencahayaan Dinamis (Pagi / Siang / Sore)"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>{TIME_LABELS[timeOfDay]}</span>
              </button>
            )}

            {!isPyramid && (
              <button
                type="button"
                onClick={onToggleCameraMode}
                title="Ganti kamera antara Orbit 360° dan Jelajah Orang Pertama (WASD / Seret)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  cameraMode === 'fp'
                    ? 'bg-emerald-400/20 border-emerald-400/60 text-emerald-200'
                    : 'bg-white/[0.04] border-white/10 text-slate-200 hover:text-white hover:bg-white/10'
                }`}
              >
                {cameraMode === 'fp' ? (
                  <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{cameraMode === 'fp' ? 'Jelajah FP' : 'Orbit'}</span>
              </button>
            )}

            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleAudio}
                title="Aktifkan atau matikan suara latar alam (angin, aliran sungai, burung, serangga hutan)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  audioEnabled
                    ? 'bg-emerald-400/20 border-emerald-400/60 text-emerald-200'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {audioEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Suara</span>
              </button>

              {audioEnabled && (
                <div
                  className="inline-flex items-center px-2 py-1.5 rounded-lg border border-white/10 bg-white/[0.04]"
                  title="Volume suara alam"
                >
                  <input
                    type="range"
                    aria-label="Volume suara alam"
                    min={0}
                    max={100}
                    value={Math.round(audioVolume * 100)}
                    onChange={(e) => onChangeAudioVolume(Number(e.target.value) / 100)}
                    className="eco-slider w-14 sm:w-16"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleLowPowerMode}
              title="Ganti antara Mode Ringan (optimal untuk HP & iPad) dan Mode HD"
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                lowPowerMode
                  ? 'bg-sky-400/20 border-sky-400/60 text-sky-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lowPowerMode ? 'Ringan' : 'HD'}</span>
            </button>

            <button
              type="button"
              onClick={onResetCamera}
              title="Kembalikan posisi kamera awal"
              className="p-2 text-slate-300 hover:text-white rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Reset Kamera"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenAssets}
              title="Upload aset 3D (.glb) atau gambar tekstur"
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                customAssetCount > 0
                  ? 'bg-emerald-400/20 border-emerald-400/60 text-emerald-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{customAssetCount > 0 ? `Aset (${customAssetCount})` : 'Aset GLB'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStudyGuide}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Materi</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
