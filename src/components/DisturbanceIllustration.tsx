import { BIOMES } from '../data/ecosystemData';
import { BiomeId, DisturbanceMode } from '../types/ecosystem';

interface DisturbanceIllustrationProps {
  biomeId: BiomeId;
  disturbance: DisturbanceMode;
  compact?: boolean;
}

type NodeStatus = 'normal' | 'missing' | 'surge' | 'drop';

interface TierVisualState {
  status: NodeStatus;
  badge: string;
  count: number;
}

function getTierNames(biomeId: BiomeId): [string, string, string, string] {
  switch (biomeId) {
    case 'gurun':
      return [
        'Kaktus & Palma',
        'Tikus Kanguru, Serangga, Kelinci, Unta',
        'Kalajengking, Kadal, Rubah Fennec',
        'Ular Derik, Elang & Koyote',
      ];
    case 'sawah':
      return ['Padi Sawah', 'Tikus Sawah', 'Ular & Katak', 'Burung Elang'];
    case 'hutan':
      return ['Pohon & Pakis', 'Rusa Hutan', 'Ular Piton', 'Harimau Sumatra'];
    case 'pegunungan':
      return ['Pinus & Lumut', 'Kambing Gunung', 'Rubah Gunung', 'Elang Pegunungan'];
    case 'laut':
      return ['Alga & Lamun', 'Ikan Karang', 'Penyu Laut', 'Hiu Karang'];
  }
}

function getNodeColors(status: NodeStatus) {
  switch (status) {
    case 'missing':
      return {
        fill: 'rgba(127, 29, 29, 0.42)',
        stroke: '#f87171',
        badgeFill: '#ef4444',
        badgeText: '#ffffff',
        dash: '4 3',
        opacity: 0.72,
      };
    case 'surge':
      return {
        fill: 'rgba(146, 64, 14, 0.46)',
        stroke: '#fbbf24',
        badgeFill: '#f59e0b',
        badgeText: '#0f172a',
        dash: undefined,
        opacity: 1,
      };
    case 'drop':
      return {
        fill: 'rgba(136, 19, 55, 0.34)',
        stroke: '#fb7185',
        badgeFill: '#f43f5e',
        badgeText: '#ffffff',
        dash: undefined,
        opacity: 0.88,
      };
    case 'normal':
    default:
      return {
        fill: 'rgba(6, 78, 59, 0.42)',
        stroke: '#34d399',
        badgeFill: '#10b981',
        badgeText: '#052e16',
        dash: undefined,
        opacity: 1,
      };
  }
}

export function DisturbanceIllustration({
  biomeId,
  disturbance,
  compact = false,
}: DisturbanceIllustrationProps) {
  const biome = BIOMES[biomeId];
  const scenario = biome.disturbances[disturbance];
  const counts = scenario.populationCounts;
  const tierNames = getTierNames(biomeId);

  let states: [TierVisualState, TierVisualState, TierVisualState, TierVisualState];
  let brokenLinks: [boolean, boolean, boolean] = [false, false, false];
  let feedbackText = 'Aliran energi 10% berjalan stabil di setiap tingkat trofik.';
  let feedbackColor = '#6ee7b7';
  let atmosphereTag = 'Kondisi Harmonis';

  if (disturbance === 'produsen_rusak') {
    states = [
      { status: 'missing', badge: 'HILANG ✕', count: counts.produsen },
      { status: 'drop', badge: 'SEKARAT ▼▼', count: counts.konsumen1 },
      { status: 'missing', badge: 'PUNAH ✕', count: counts.konsumen2 },
      { status: 'missing', badge: 'PUNAH ✕', count: counts.konsumen3 },
    ];
    brokenLinks = [true, true, true];
    atmosphereTag = biomeId === 'gurun' ? 'Oasis Kering & Badai Debu' : 'Produsen Mati Total';
    feedbackText = 'Tanpa produsen, sumber makanan & energi runtuh dari dasar hingga puncak!';
    feedbackColor = '#fca5a5';
  } else if (disturbance === 'konsumen_hilang') {
    states = [
      { status: 'surge', badge: 'MEMBLUDAK ▲▲', count: counts.produsen },
      { status: 'missing', badge: 'HILANG ✕', count: counts.konsumen1 },
      { status: 'drop', badge: 'KELAPARAN ▼▼', count: counts.konsumen2 },
      { status: 'drop', badge: 'KELAPARAN ▼▼', count: counts.konsumen3 },
    ];
    brokenLinks = [true, true, true];
    atmosphereTag = 'Tumbuhan Liar & Pengurai Naik ▲';
    feedbackText = 'Produsen meluap & berebut air/nutrisi → pengurai naik, seluruh predator kelaparan!';
    feedbackColor = '#fcd34d';
  } else if (disturbance === 'predator_menengah_turun') {
    states = [
      { status: 'drop', badge: 'HABIS ▼▼', count: counts.produsen },
      { status: 'surge', badge: 'MELEDAK ▲▲', count: counts.konsumen1 },
      { status: 'missing', badge: 'HILANG ✕', count: counts.konsumen2 },
      { status: 'drop', badge: 'TURUN ▼', count: counts.konsumen3 },
    ];
    brokenLinks = [false, true, true];
    atmosphereTag = 'Ledakan Herbivora Menyerbu Tumbuhan';
    feedbackText = 'Tanpa Konsumen II, Konsumen I meledak dan menguras habis tumbuhan produsen!';
    feedbackColor = '#fdba74';
  } else if (disturbance === 'predator_puncak_hilang') {
    states = [
      { status: 'normal', badge: 'TERGANGGU', count: counts.produsen },
      { status: 'drop', badge: 'TERTEKAN ▼▼', count: counts.konsumen1 },
      { status: 'surge', badge: 'MELEDAK ▲▲', count: counts.konsumen2 },
      { status: 'missing', badge: 'HILANG ✕', count: counts.konsumen3 },
    ];
    brokenLinks = [false, false, true];
    atmosphereTag = 'Ledakan Karnivora Kecil';
    feedbackText = 'Tanpa Predator Puncak, Konsumen II meledak & menguras populasi Konsumen I!';
    feedbackColor = '#fb923c';
  } else {
    states = [
      { status: 'normal', badge: 'SEIMBANG', count: counts.produsen },
      { status: 'normal', badge: 'SEIMBANG', count: counts.konsumen1 },
      { status: 'normal', badge: 'SEIMBANG', count: counts.konsumen2 },
      { status: 'normal', badge: 'SEIMBANG', count: counts.konsumen3 },
    ];
  }

  const nodeXs = [10, 114, 218, 322];
  const nodeW = 88;
  const nodeY = 30;
  const nodeH = 82;
  const tierLabels = ['Produsen', 'Konsumen I', 'Konsumen II', 'Predator Puncak'];

  const renderTierGlyph = (idx: number, cx: number, cy: number, status: NodeStatus) => {
    const stroke = status === 'missing' ? '#fca5a5' : status === 'surge' ? '#fde68a' : '#d1fae5';
    if (idx === 0) {
      // Cactus / plant glyph
      return (
        <g stroke={stroke} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={`M ${cx} ${cy + 9} L ${cx} ${cy - 8}`} />
          <path d={`M ${cx} ${cy + 1} C ${cx - 8} ${cy + 1} ${cx - 8} ${cy - 5} ${cx - 8} ${cy - 6}`} />
          <path d={`M ${cx} ${cy - 1} C ${cx + 8} ${cy - 1} ${cx + 8} ${cy - 7} ${cx + 8} ${cy - 8}`} />
          <line x1={cx - 7} y1={cy + 9} x2={cx + 7} y2={cy + 9} />
        </g>
      );
    }
    if (idx === 1) {
      // Herbivore (rabbit / kangaroo rat / camel silhouette)
      return (
        <g stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx={cx - 1} cy={cy + 2} rx="7.5" ry="5" />
          <circle cx={cx + 6} cy={cy - 2} r="3.2" />
          <path d={`M ${cx + 5} ${cy - 5} L ${cx + 3} ${cy - 11}`} />
          <path d={`M ${cx + 7.5} ${cy - 5} L ${cx + 9.5} ${cy - 10.5}`} />
          <path d={`M ${cx - 5} ${cy + 7} L ${cx - 6} ${cy + 10} M ${cx + 3} ${cy + 7} L ${cx + 4} ${cy + 10}`} />
        </g>
      );
    }
    if (idx === 2) {
      // Small nocturnal carnivore (fennec / lizard / scorpion alert glyph)
      return (
        <g stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polygon points={`${cx - 7},${cy - 8} ${cx - 2},${cy - 2} ${cx - 8},${cy + 1}`} />
          <polygon points={`${cx + 7},${cy - 8} ${cx + 2},${cy - 2} ${cx + 8},${cy + 1}`} />
          <path d={`M ${cx - 6} ${cy - 1} Q ${cx} ${cy + 10} ${cx + 6} ${cy - 1} Z`} />
          <circle cx={cx - 2.3} cy={cy + 1} r="0.9" fill={stroke} />
          <circle cx={cx + 2.3} cy={cy + 1} r="0.9" fill={stroke} />
        </g>
      );
    }
    // Apex predator (eagle / rattler / coyote fang-wing glyph)
    return (
      <g stroke={stroke} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={`M ${cx - 11} ${cy - 3} Q ${cx - 4} ${cy - 10} ${cx} ${cy - 2} Q ${cx + 4} ${cy - 10} ${cx + 11} ${cy - 3}`} />
        <path d={`M ${cx - 7} ${cy - 1} L ${cx} ${cy + 8} L ${cx + 7} ${cy - 1}`} />
        <path d={`M ${cx - 2} ${cy + 2} L ${cx} ${cy + 5} L ${cx + 2} ${cy + 2}`} />
      </g>
    );
  };

  return (
    <div
      className={`rounded-lg border ${
        disturbance === 'seimbang'
          ? 'border-emerald-400/30 bg-emerald-950/30'
          : 'border-amber-400/35 bg-slate-950/70'
      } ${compact ? 'p-2' : 'p-2.5'}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5 px-0.5">
        <span className="text-[11px] font-semibold text-white tracking-tight">
          Ilustrasi Dampak Rantai Makanan · {biome.shortName}
        </span>
        <span
          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
            disturbance === 'seimbang'
              ? 'bg-emerald-400/20 text-emerald-200'
              : 'bg-amber-400/20 text-amber-200'
          }`}
        >
          {atmosphereTag}
        </span>
      </div>

      <svg
        viewBox="0 0 420 144"
        className="w-full h-auto block"
        role="img"
        aria-label={`Ilustrasi visual ketidakseimbangan ${biome.name}: ${scenario.label}`}
      >
        <defs>
          <linearGradient id={`bg_${biomeId}_${disturbance}`} x1="0" y1="0" x2="1" y2="1">
            <stop
              offset="0%"
              stopColor={
                disturbance === 'produsen_rusak'
                  ? '#2e160d'
                  : disturbance === 'seimbang'
                    ? '#09221a'
                    : '#1f160c'
              }
            />
            <stop offset="100%" stopColor="#0b1312" />
          </linearGradient>
        </defs>

        <rect
          x="1"
          y="1"
          width="418"
          height="142"
          rx="8"
          fill={`url(#bg_${biomeId}_${disturbance})`}
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1"
        />

        {/* Environmental Visual Motif (drought dust waves / overgrowth spores / grazing shock) */}
        {disturbance === 'produsen_rusak' && (
          <g stroke="rgba(251, 146, 60, 0.28)" strokeWidth="1.4" fill="none">
            <path d="M 14 20 Q 70 10 130 20 T 250 18 T 395 16" />
            <path d="M 30 124 Q 110 116 190 124 T 370 122" />
          </g>
        )}
        {disturbance === 'konsumen_hilang' && (
          <g fill="rgba(52, 211, 153, 0.35)">
            <circle cx="28" cy="18" r="2.2" />
            <circle cx="54" cy="14" r="1.8" />
            <circle cx="82" cy="19" r="2.4" />
            <path
              d="M 54 114 C 54 127 125 127 125 117"
              fill="none"
              stroke="#34d399"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <text x="132" y="124" fontSize="8.5" fill="#6ee7b7" fontWeight="600">
              Sisa tumbuhan memicu Pengurai ▲▲
            </text>
          </g>
        )}
        {disturbance === 'predator_menengah_turun' && (
          <g>
            <path
              d="M 158 114 C 158 128 54 128 54 115"
              fill="none"
              stroke="#fb923c"
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            <polygon points="54,112 50,119 58,119" fill="#fb923c" />
            <text x="106" y="126" textAnchor="middle" fontSize="8.5" fill="#fdba74" fontWeight="600">
              Herbivora melahap habis produsen!
            </text>
          </g>
        )}
        {disturbance === 'predator_puncak_hilang' && (
          <g>
            <path
              d="M 262 114 C 262 128 158 128 158 115"
              fill="none"
              stroke="#fb7185"
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            <polygon points="158,112 154,119 162,119" fill="#fb7185" />
            <text x="210" y="126" textAnchor="middle" fontSize="8.5" fill="#fda4af" fontWeight="600">
              Karnivora kecil menguras mangsa!
            </text>
          </g>
        )}

        {/* Top header hint */}
        <text x="12" y="18" fontSize="8.5" fill="#94a3b8" fontWeight="600">
          ALIRAN ENERGI TROFIK (10% PER TINGKAT)
        </text>
        <text x="408" y="18" textAnchor="end" fontSize="8.5" fill={feedbackColor} fontWeight="600">
          {disturbance === 'seimbang' ? '● STABIL' : '▲ KETIDAKSEIMBANGAN'}
        </text>

        {/* Energy Links Between Tiers */}
        {[0, 1, 2].map((linkIdx) => {
          const x1 = nodeXs[linkIdx] + nodeW + 1;
          const x2 = nodeXs[linkIdx + 1] - 2;
          const midX = (x1 + x2) / 2;
          const midY = nodeY + nodeH / 2;
          const isBroken = brokenLinks[linkIdx];

          return (
            <g key={linkIdx}>
              <line
                x1={x1}
                y1={midY}
                x2={x2 - 4}
                y2={midY}
                stroke={isBroken ? '#f87171' : '#34d399'}
                strokeWidth={isBroken ? 1.6 : 2.1}
                strokeDasharray={isBroken ? '3 2.5' : undefined}
              />
              {!isBroken ? (
                <polygon
                  points={`${x2},${midY} ${x2 - 6},${midY - 3.6} ${x2 - 6},${midY + 3.6}`}
                  fill="#34d399"
                />
              ) : (
                <g>
                  <circle cx={midX} cy={midY} r="6.5" fill="#7f1d1d" stroke="#f87171" strokeWidth="1.2" />
                  <path
                    d={`M ${midX - 2.6} ${midY - 2.6} L ${midX + 2.6} ${midY + 2.6} M ${midX + 2.6} ${midY - 2.6} L ${midX - 2.6} ${midY + 2.6}`}
                    stroke="#ffffff"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* 4 Trophic Nodes */}
        {states.map((st, idx) => {
          const x = nodeXs[idx];
          const c = getNodeColors(st.status);
          const cx = x + nodeW / 2;

          return (
            <g key={idx} opacity={c.opacity}>
              {/* Outer warning pulse highlight on surging tiers */}
              {st.status === 'surge' && (
                <rect
                  x={x - 2.5}
                  y={nodeY - 2.5}
                  width={nodeW + 5}
                  height={nodeH + 5}
                  rx="9"
                  fill="none"
                  stroke="#fbbf24"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                />
              )}
              <rect
                x={x}
                y={nodeY}
                width={nodeW}
                height={nodeH}
                rx="7"
                fill={c.fill}
                stroke={c.stroke}
                strokeWidth="1.4"
                strokeDasharray={c.dash}
              />

              {/* Tier label */}
              <text
                x={cx}
                y={nodeY + 12}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#f8fafc"
              >
                {tierLabels[idx]}
              </text>

              {/* Vector silhouette icon */}
              {renderTierGlyph(idx, cx, nodeY + 32, st.status)}

              {/* Cross-out overlay when missing */}
              {st.status === 'missing' && (
                <path
                  d={`M ${cx - 12} ${nodeY + 22} L ${cx + 12} ${nodeY + 42} M ${cx + 12} ${nodeY + 22} L ${cx - 12} ${nodeY + 42}`}
                  stroke="#ef4444"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  opacity="0.9"
                />
              )}

              {/* Live count */}
              <text
                x={cx}
                y={nodeY + 55}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#ffffff"
              >
                {st.count} {idx === 0 ? 'unit' : 'ekor'}
              </text>

              {/* Status pill inside node */}
              <rect
                x={x + 6}
                y={nodeY + 61}
                width={nodeW - 12}
                height="15"
                rx="3.5"
                fill={c.badgeFill}
              />
              <text
                x={cx}
                y={nodeY + 71.2}
                textAnchor="middle"
                fontSize="7.6"
                fontWeight="800"
                fill={c.badgeText}
              >
                {st.badge}
              </text>
            </g>
          );
        })}

        {/* Bottom concise summary line */}
        <text x="210" y="138" textAnchor="middle" fontSize="8.6" fontWeight="600" fill={feedbackColor}>
          {feedbackText}
        </text>
      </svg>

      {/* Biome Species Mapping Strip */}
      {!compact && (
        <div className="grid grid-cols-2 gap-1.5 mt-2 pt-2 border-t border-white/10 text-[10px] leading-snug">
          {tierLabels.map((lbl, idx) => (
            <div key={lbl} className="text-slate-300">
              <span className="font-semibold text-slate-100">{lbl}:</span> {tierNames[idx]}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
