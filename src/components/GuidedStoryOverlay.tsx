import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { BIOMES } from '../data/ecosystemData';
import { DisturbanceMode, SceneId, VoiceoverSection } from '../types/ecosystem';
import { DisturbanceIllustration } from './DisturbanceIllustration';

export interface ActiveVoiceoverSegment {
  startSec: number;
  endSec: number;
  mode: DisturbanceMode;
}

interface GuidedStoryOverlayProps {
  activeScene: SceneId;
  disturbance: DisturbanceMode;
  chapters: VoiceoverSection[];
  currentIndex: number;
  activeSegment: ActiveVoiceoverSegment | null;
  isPaused: boolean;
  isMuted: boolean;
  currentTime: number;
  duration: number;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSelectChapter: (index: number) => void;
  onSeek: (ratio: number) => void;
  onClose: () => void;
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function GuidedStoryOverlay({
  activeScene,
  disturbance,
  chapters,
  currentIndex,
  activeSegment,
  isPaused,
  isMuted,
  currentTime,
  duration,
  onTogglePause,
  onToggleMute,
  onPrev,
  onNext,
  onSelectChapter,
  onSeek,
  onClose,
}: GuidedStoryOverlayProps) {
  // Always start collapsed while voiceover plays so the 3D scene is never blocked on phones & tablets
  const [showDetails, setShowDetails] = useState<boolean>(false);

  useEffect(() => {
    setShowDetails(false);
  }, [currentIndex, activeSegment?.mode]);

  const chapter = chapters[currentIndex];
  if (!chapter) return null;

  const isDisturbanceMode = Boolean(activeSegment) || chapter.id.startsWith('vo_gangguan_');
  const segStart = activeSegment ? activeSegment.startSec : 0;
  const segEnd = activeSegment
    ? activeSegment.endSec
    : duration > 0
      ? duration
      : chapter.durationSec;
  const displayDuration = Math.max(0.5, segEnd - segStart);
  const displayElapsed = Math.min(displayDuration, Math.max(0, currentTime - segStart));
  const progressRatio = displayDuration > 0 ? Math.min(1, Math.max(0, displayElapsed / displayDuration)) : 0;

  const biome = activeScene !== 'piramida' ? BIOMES[activeScene] : null;
  const activeScenario = biome ? biome.disturbances[disturbance] : null;
  const counts = activeScenario ? activeScenario.populationCounts : null;

  const compactTitle =
    activeSegment && biome && activeScenario
      ? `${biome.shortName} · ${activeScenario.shortLabel}`
      : chapter.chapter;

  // General presentation chapters (Bagian 1..7)
  const generalChapters = chapters.slice(0, 7);

  return (
    <section
      aria-label="Kontrol Suara Penjelasan 3D"
      className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-20 rounded-xl border border-white/15 shadow-2xl overflow-hidden transition-all duration-200"
      style={{
        backgroundColor: 'rgba(11, 18, 16, 0.90)',
        width: showDetails ? 'min(720px, 94vw)' : 'min(520px, 92vw)',
      }}
    >
      {/* Ultra-slim Mini Audio Bar (always unobtrusive on mobile & tablet) */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isPaused
                ? 'bg-slate-400'
                : isDisturbanceMode && disturbance !== 'seimbang'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-emerald-400 animate-pulse'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0 flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-white truncate">{compactTitle}</span>
            <span className="text-slate-500 hidden xs:inline" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-[11px] text-slate-300 shrink-0">
              {formatSec(displayElapsed)}/{formatSec(displayDuration)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePause}
            className="p-1.5 rounded-md bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer transition-colors"
            aria-label={isPaused ? 'Lanjutkan suara penjelasan' : 'Jeda suara penjelasan'}
            title={isPaused ? 'Lanjutkan' : 'Jeda'}
          >
            {isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className={`p-1.5 rounded-md cursor-pointer transition-colors ${
              isMuted
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
            aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {!activeSegment && (
            <>
              <button
                type="button"
                onClick={onPrev}
                disabled={currentIndex === 0}
                className="hidden sm:inline-flex p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer transition-colors"
                aria-label="Bagian sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={currentIndex >= (isDisturbanceMode ? chapters.length - 1 : generalChapters.length - 1)}
                className="hidden sm:inline-flex p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 cursor-pointer transition-colors"
                aria-label="Bagian berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {/* Optional Expand/Collapse Panel Button (hidden by default to keep 3D viewport unobstructed) */}
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-white/10 bg-white/[0.05] text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            aria-expanded={showDetails}
            title={showDetails ? 'Sembunyikan panel penjelasan' : 'Tampilkan teks & ilustrasi'}
          >
            <span className="hidden sm:inline">{showDetails ? 'Tutup Info' : 'Info'}</span>
            {showDetails ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            aria-label="Hentikan suara penjelasan"
            title="Hentikan suara"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable Explanation & Illustration Drawer (hidden by default during audio playback) */}
      {showDetails && (
        <div className="px-4 pb-3 pt-2 border-t border-white/10 space-y-2.5 max-h-[58vh] overflow-y-auto eco-scroll">
          <div>
            <p className="text-[11px] font-medium text-emerald-300">{chapter.chapter}</p>
            <h2 className="font-display text-sm sm:text-base font-semibold text-white leading-snug mt-0.5">
              {activeSegment && activeScenario ? activeScenario.label : chapter.title}
            </h2>
          </div>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {activeSegment && activeScenario ? activeScenario.visualSummary : chapter.script}
          </p>

          {activeScene !== 'piramida' &&
            (disturbance !== 'seimbang' || isDisturbanceMode) && (
              <DisturbanceIllustration biomeId={activeScene} disturbance={disturbance} compact />
            )}

          {counts && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1.5 border-t border-white/10 text-xs text-slate-300">
              <span>
                Produsen: <strong className="font-mono-tabular text-emerald-300">{counts.produsen}</strong>
              </span>
              <span>
                Konsumen I: <strong className="font-mono-tabular text-amber-300">{counts.konsumen1}</strong>
              </span>
              <span>
                Konsumen II: <strong className="font-mono-tabular text-orange-300">{counts.konsumen2}</strong>
              </span>
              <span>
                Predator Puncak: <strong className="font-mono-tabular text-rose-300">{counts.konsumen3}</strong>
              </span>
            </div>
          )}

          {/* Chapter switcher only for general tour (Bagian 1..7) */}
          {!isDisturbanceMode && (
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
              <span className="text-[11px] text-slate-400">Bagian Presentasi:</span>
              <div className="flex items-center gap-1" role="group" aria-label="Pilih Bagian Voiceover">
                {generalChapters.map((item, idx) => {
                  const active = idx === currentIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectChapter(idx)}
                      title={item.chapter}
                      className={`w-6 h-6 rounded text-[11px] font-mono-tabular font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-400 text-slate-950'
                          : idx < currentIndex
                            ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/40'
                            : 'bg-white/10 text-slate-400 hover:text-white hover:bg-white/20'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Slim Progress Hairline */}
      <button
        type="button"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          onSeek(ratio);
        }}
        aria-label="Geser waktu voiceover"
        className="w-full h-1.5 bg-white/10 overflow-hidden cursor-pointer block group"
      >
        <div
          className={`h-full transition-[width] duration-100 ease-linear ${
            isDisturbanceMode && disturbance !== 'seimbang'
              ? 'bg-amber-400 group-hover:bg-amber-300'
              : 'bg-emerald-400 group-hover:bg-emerald-300'
          }`}
          style={{ width: `${progressRatio * 100}%` }}
        />
      </button>
    </section>
  );
}
