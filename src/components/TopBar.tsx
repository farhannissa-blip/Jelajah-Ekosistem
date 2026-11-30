import { Mic } from 'lucide-react';
import { SceneId } from '../types/ecosystem';

interface TopBarProps {
  activeScene: SceneId;
  onSelectScene: (id: SceneId) => void;
  onOpenVoiceover: () => void;
}

const NAV_ITEMS: Array<{ id: SceneId; label: string }> = [
  { id: 'hutan', label: 'Hutan Tropis' },
  { id: 'laut', label: 'Laut' },
  { id: 'sawah', label: 'Sawah' },
  { id: 'pegunungan', label: 'Pegunungan' },
  { id: 'gurun', label: 'Gurun' },
  { id: 'piramida', label: 'Piramida 3D' },
];

export function TopBar({ activeScene, onSelectScene, onOpenVoiceover }: TopBarProps) {
  return (
    <header
      className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-3 sm:gap-6 px-3 sm:px-5 py-2.5 sm:py-3 border-b border-white/10"
      style={{ backgroundColor: 'rgba(11, 18, 16, 0.90)' }}
    >
      {/* Zone 1: Single-line Brand Title */}
      <button
        type="button"
        onClick={() => onSelectScene('hutan')}
        className="font-display text-base sm:text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-emerald-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
      >
        Atlas Ekosistem 3D
      </button>

      {/* Zone 2: Single-line Biome & Pyramid Navigation Links */}
      <nav
        aria-label="Pilih Scene 3D"
        className="flex items-center gap-3.5 sm:gap-5 overflow-x-auto eco-scroll py-0.5"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeScene === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectScene(item.id)}
              className={`relative py-1 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded ${
                isActive
                  ? 'text-emerald-300'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-emerald-400 rounded-full" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onOpenVoiceover}
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Mic className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Voiceover (7)</span>
          <span className="sm:hidden">VO</span>
        </button>
      </div>
    </header>
  );
}
