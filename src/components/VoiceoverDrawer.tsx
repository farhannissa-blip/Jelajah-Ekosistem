import { Check, Copy, Mic, Pause, Play, Presentation, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { VOICEOVER_SCRIPTS } from '../data/ecosystemData';
import { SceneId } from '../types/ecosystem';

interface VoiceoverDrawerProps {
  open: boolean;
  activeScene: SceneId;
  onClose: () => void;
  onPlayIn3D: (chapterIndex: number) => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function VoiceoverDrawer({
  open,
  activeScene,
  onClose,
  onPlayIn3D,
}: VoiceoverDrawerProps) {
  const [filter, setFilter] = useState<'semua' | 'scene_aktif'>('semua');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState<boolean>(false);
  const [previewTime, setPreviewTime] = useState<number>(0);
  const [previewDuration, setPreviewDuration] = useState<number>(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreview = () => {
    const audio = previewAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setPreviewPlaying(false);
    setPreviewId(null);
    setPreviewTime(0);
  };

  useEffect(() => {
    if (!open) {
      stopPreview();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
        previewAudioRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const filteredScripts =
    filter === 'semua'
      ? VOICEOVER_SCRIPTS
      : VOICEOVER_SCRIPTS.filter(
          (s) =>
            s.sceneId === activeScene ||
            (activeScene === 'gurun' && s.id === 'vo_pegunungan_gurun') ||
            s.sceneId === 'umum' ||
            s.sceneId === 'harmoni',
        );

  const handleTogglePreview = (id: string, audioUrl: string, fallbackDuration: number) => {
    if (!previewAudioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      el.addEventListener('timeupdate', () => {
        setPreviewTime(el.currentTime);
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setPreviewDuration(el.duration);
        }
      });
      el.addEventListener('ended', () => {
        setPreviewPlaying(false);
        setPreviewTime(0);
      });
      previewAudioRef.current = el;
    }

    const audio = previewAudioRef.current;
    if (previewId === id) {
      if (previewPlaying) {
        audio.pause();
        setPreviewPlaying(false);
      } else {
        void audio.play().catch(() => {});
        setPreviewPlaying(true);
      }
      return;
    }

    audio.pause();
    audio.src = audioUrl;
    audio.currentTime = 0;
    setPreviewId(id);
    setPreviewTime(0);
    setPreviewDuration(fallbackDuration);
    setPreviewPlaying(true);
    void audio.play().catch(() => {
      setPreviewPlaying(false);
    });
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    }
  };

  const fullScriptText = VOICEOVER_SCRIPTS.map(
    (s) =>
      `${s.chapter} — ${s.title} (${s.estimatedDuration})\n[Nada: ${s.toneCue}]\n[Visual 3D: ${s.visualCue}]\n\n${s.script}`,
  ).join('\n\n----------------------------------------\n\n');

  const handleLaunch3D = (chapterIndex: number) => {
    stopPreview();
    onPlayIn3D(chapterIndex);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audio & Naskah Voiceover Lengkap"
      className="fixed inset-0 z-40 flex justify-end"
      style={{ backgroundColor: 'rgba(5, 10, 9, 0.65)' }}
      onClick={onClose}
    >
      <div
        className="w-[min(660px,96vw)] h-full border-l border-white/15 flex flex-col shadow-2xl"
        style={{ backgroundColor: '#0c1513' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{VOICEOVER_SCRIPTS.length} Naskah Voiceover · Sinkron dengan Animasi 3D</span>
            </div>
            <h2 className="font-display text-xl font-semibold text-white mt-1">
              Voiceover &amp; Naskah Presentasi 3D
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Putar langsung tiap bagian suara di sini, atau klik “Putar di 3D” untuk menjalankan animasi kamera &amp; simulasi otomatis sesuai rekaman.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            aria-label="Tutup Voiceover"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-3 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.05]">
            <button
              type="button"
              onClick={() => setFilter('semua')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                filter === 'semua'
                  ? 'bg-emerald-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Semua ({VOICEOVER_SCRIPTS.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('scene_aktif')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                filter === 'scene_aktif'
                  ? 'bg-emerald-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Scene Aktif
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleLaunch3D(0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg cursor-pointer transition-colors"
            >
              <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Putar Presentasi 3D</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyText('all', fullScriptText)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white border border-white/15 hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
            >
              {copiedId === 'all' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Salin Semua</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Script & Audio List */}
        <div className="flex-1 overflow-y-auto eco-scroll px-6 py-5 space-y-6">
          {filteredScripts.map((item) => {
            const globalIndex = VOICEOVER_SCRIPTS.findIndex((s) => s.id === item.id);
            const isThisActive = previewId === item.id;
            const isThisPlaying = isThisActive && previewPlaying;
            const dur = isThisActive && previewDuration > 0 ? previewDuration : item.durationSec;
            const pct = isThisActive && dur > 0 ? Math.min(100, (previewTime / dur) * 100) : 0;

            return (
              <article
                key={item.id}
                className="pb-6 border-b border-white/10 last:border-b-0 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-emerald-300 font-medium">
                      {item.chapter} ·{' '}
                      <span className="font-mono-tabular text-slate-400">
                        Durasi {item.estimatedDuration}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-white mt-0.5">
                      {item.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLaunch3D(globalIndex)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 bg-emerald-500/15 border border-emerald-400/40 hover:bg-emerald-500/25 rounded-md cursor-pointer transition-colors"
                    >
                      <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                      <span>Putar di 3D</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(item.id, item.script)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white border border-white/15 rounded-md hover:bg-white/10 cursor-pointer transition-colors"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Built-in Voiceover Audio Preview Bar (or Ready-to-Record indicator for new custom script) */}
                {item.audioUrl ? (
                  <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10">
                    <button
                      type="button"
                      onClick={() => handleTogglePreview(item.id, item.audioUrl, item.durationSec)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors shrink-0 ${
                        isThisPlaying
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30'
                      }`}
                    >
                      {isThisPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Jeda</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Putar Audio</span>
                        </>
                      )}
                    </button>

                    <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-[width] duration-150"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <span className="font-mono-tabular text-[11px] text-slate-300 shrink-0">
                      {isThisActive ? `${formatTime(previewTime)} / ` : ''}
                      {item.estimatedDuration}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Mic className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      <span>Naskah siap direkam voiceover · Klik “Putar di 3D” untuk panduan visual</span>
                    </span>
                    <span className="font-mono-tabular text-[11px] text-amber-300 shrink-0">
                      {item.estimatedDuration}
                    </span>
                  </div>
                )}

                <div className="text-xs text-slate-400 space-y-1">
                  <p>
                    <strong className="text-slate-200">Cue Visual 3D:</strong> {item.visualCue}
                  </p>
                </div>

                <p className="text-sm text-slate-100 leading-relaxed bg-white/[0.03] border border-white/10 rounded-lg p-3.5 select-text">
                  “{item.script}”
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
