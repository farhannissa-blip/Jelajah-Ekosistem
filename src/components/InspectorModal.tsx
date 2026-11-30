import { ArrowRight, CheckCircle2, HeartHandshake, Layers, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import {
  BIOMES,
  CAUSES_OF_ECOSYSTEM_CHANGE,
  HARMONY_ACTIONS,
  PYRAMID_TIERS,
} from '../data/ecosystemData';
import { DisturbanceMode, SceneId, SelectedEntity } from '../types/ecosystem';
import reticulatedPythonImg from '../assets/images/reticulated_python_3d_1795889044631.jpg';
import { DisturbanceIllustration } from './DisturbanceIllustration';

interface InspectorModalProps {
  open: boolean;
  activeScene: SceneId;
  selectedEntity: SelectedEntity | null;
  disturbance: DisturbanceMode;
  onChangeDisturbance: (mode: DisturbanceMode) => void;
  onSelectEntity: (entity: SelectedEntity | null) => void;
  onClose: () => void;
}

type StudyTab = 'komponen' | 'interaksi' | 'gangguan' | 'harmoni';

export function InspectorModal({
  open,
  activeScene,
  selectedEntity,
  disturbance,
  onChangeDisturbance,
  onSelectEntity,
  onClose,
}: InspectorModalProps) {
  const [tab, setTab] = useState<StudyTab>('komponen');

  if (!open) return null;

  const isPyramid = activeScene === 'piramida';
  const biome = !isPyramid ? BIOMES[activeScene] : null;
  const activeScenario = biome ? biome.disturbances[disturbance] : null;

  return (
    <aside
      aria-label="Panel Materi IPA Kelas 5 SD"
      className="fixed top-16 right-4 bottom-28 z-30 w-[min(430px,92vw)] rounded-xl border border-white/15 flex flex-col shadow-2xl overflow-hidden"
      style={{ backgroundColor: 'rgba(11, 18, 16, 0.95)' }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-white/10">
        <div className="min-w-0">
          <p className="text-xs text-emerald-300 font-medium">
            IPA Kelas 5 SD · {isPyramid ? 'Piramida Makanan 3D' : biome?.shortName}
          </p>
          <h2 className="font-display text-lg font-semibold text-white truncate mt-0.5">
            {selectedEntity ? selectedEntity.title : isPyramid ? 'Bedah Piramida Makanan' : biome?.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          aria-label="Tutup panel materi"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Selected 3D Character / Pyramid Tier Spotlight */}
      {selectedEntity && (
        <div className="px-5 py-3.5 bg-emerald-950/40 border-b border-white/10">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <span className="font-semibold text-emerald-300">{selectedEntity.roleLabel}</span>
            <button
              type="button"
              onClick={() => onSelectEntity(null)}
              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
            >
              Lihat Semua Materi
            </button>
          </div>
          {selectedEntity.energyText && (
            <p className="font-mono-tabular text-xs text-amber-300 mt-1">
              Energi: {selectedEntity.energyText}
            </p>
          )}
          {(selectedEntity.id === 'hutan_ular' || selectedEntity.id === 'sawah_ular') && (
            <div className="mt-2.5 overflow-hidden rounded-lg border border-white/15 bg-black/40">
              <img
                src={reticulatedPythonImg}
                alt="Ular Piton Batik (Malayopython reticulatus) 3D realistis"
                referrerPolicy="no-referrer"
                className="w-full aspect-video object-cover block"
              />
            </div>
          )}
          <p className="text-sm text-slate-100 leading-relaxed mt-2">
            {selectedEntity.description}
          </p>
          {selectedEntity.diet && (
            <p className="text-xs text-slate-300 mt-2">
              <strong className="text-white">Sumber makanan:</strong> {selectedEntity.diet}
            </p>
          )}
          {selectedEntity.eatenBy && (
            <p className="text-xs text-slate-300 mt-1">
              <strong className="text-white">Dimangsa / diteruskan ke:</strong> {selectedEntity.eatenBy}
            </p>
          )}
          {selectedEntity.extraNote && (
            <p className="text-xs text-amber-200/90 mt-2 leading-relaxed">
              {selectedEntity.extraNote}
            </p>
          )}
          {selectedEntity.ipaFact && (
            <div className="mt-2.5 pt-2 border-t border-white/10 text-xs text-emerald-200 leading-relaxed">
              <strong className="text-emerald-300">Tahukah Kamu?</strong> {selectedEntity.ipaFact}
            </div>
          )}
        </div>
      )}

      {/* Clean Tab Selector */}
      <div className="grid grid-cols-4 gap-1 p-2 border-b border-white/10 bg-white/[0.02]">
        {[
          { id: 'komponen' as StudyTab, label: isPyramid ? 'Trofik' : 'Biotik' },
          { id: 'interaksi' as StudyTab, label: 'Energi' },
          { id: 'gangguan' as StudyTab, label: 'Gangguan' },
          { id: 'harmoni' as StudyTab, label: 'Harmoni' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-1.5 px-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-emerald-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto eco-scroll px-5 py-4 space-y-5">
        {/* TAB 1: Biotik & Abiotik OR Pyramid Tiers */}
        {tab === 'komponen' && isPyramid && (
          <div className="space-y-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              Klik salah satu lapisan pada model Piramida 3D atau pilih tingkat trofik di bawah ini untuk membedah struktur dan aliran energi 10%.
            </p>
            <div className="divide-y divide-white/10">
              {PYRAMID_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() =>
                    onSelectEntity({
                      id: tier.id,
                      title: tier.name,
                      subtitle: `${tier.energyKcal} · ${tier.energyPercent}`,
                      roleLabel: tier.roleLabel,
                      category: 'piramida',
                      energyText: `${tier.energyKcal} (${tier.energyPercent})`,
                      diet: tier.examples.join(', '),
                      description: tier.explanation,
                      extraNote: tier.energyTransferNote,
                      ipaFact: tier.ipaKeyPoint,
                    })
                  }
                  className="w-full text-left py-3 hover:bg-white/[0.04] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{tier.name}</span>
                    <span className="font-mono-tabular text-xs font-semibold text-amber-300 shrink-0">
                      {tier.energyKcal}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {tier.roleLabel} · {tier.examples.slice(0, 3).join(', ')}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'komponen' && biome && (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-white">Komponen Biotik (Makhluk Hidup)</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Klik makhluk hidup pada scene 3D atau daftar berikut untuk melihat perannya.
              </p>
              <div className="mt-2 divide-y divide-white/10">
                {biome.species.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() =>
                      onSelectEntity({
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
                      })
                    }
                    className="w-full text-left py-2.5 hover:bg-white/[0.04] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white">{sp.name}</span>
                      <span className="font-mono-tabular text-xs text-emerald-300 shrink-0">
                        {sp.energyKcal.toLocaleString('id-ID')} kkal
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{sp.roleLabel}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/10">
              <h3 className="text-sm font-semibold text-white">Komponen Abiotik (Benda Tak Hidup)</h3>
              <div className="mt-2 space-y-2.5">
                {biome.abiotic.map((ab) => (
                  <div key={ab.id} className="text-xs leading-relaxed">
                    <div className="font-semibold text-slate-100">
                      {ab.name} <span className="font-normal text-slate-400">· {ab.role}</span>
                    </div>
                    <p className="text-slate-300 mt-0.5">{ab.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Transfer Energi 10% & Interaksi Antarspesies */}
        {tab === 'interaksi' && (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>Skema Transfer Energi (Hukum 10%)</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed mt-1.5">
                Saat terjadi proses makan dan dimakan, hanya sekitar <strong className="text-amber-300">10% energi</strong> yang berpindah ke tingkat trofik di atasnya. Sekitar <strong className="text-white">90% energi</strong> digunakan untuk bernapas, bergerak, dan hilang sebagai panas tubuh.
              </p>

              {/* Energy Cascade Visual Bars */}
              <div className="mt-3 space-y-2">
                {[
                  { label: 'Produsen', kcal: '10.000 kkal', pct: '100%', w: '100%', color: 'bg-emerald-400' },
                  { label: 'Konsumen I', kcal: '1.000 kkal', pct: '10%', w: '56%', color: 'bg-yellow-400' },
                  { label: 'Konsumen II', kcal: '100 kkal', pct: '1%', w: '28%', color: 'bg-orange-400' },
                  { label: 'Konsumen III', kcal: '10 kkal', pct: '0,1%', w: '12%', color: 'bg-rose-400' },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-200 font-medium">{row.label}</span>
                      <span className="font-mono-tabular text-slate-300">
                        {row.kcal} ({row.pct})
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className={`h-full rounded-full ${row.color}`} style={{ width: row.w }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {biome && (
              <>
                <div className="pt-3 border-t border-white/10">
                  <h3 className="text-sm font-semibold text-white">Urutan Rantai Makanan {biome.shortName}</h3>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-emerald-200">
                    <span className="text-amber-300 font-medium">Matahari</span>
                    {biome.energyChainOrder.map((step) => (
                      <span key={step} className="inline-flex items-center gap-1.5">
                        <ArrowRight className="w-3 h-3 text-slate-500" aria-hidden="true" />
                        <span className="text-slate-100">{step}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10">
                  <h3 className="text-sm font-semibold text-white">Interaksi Antarspesies</h3>
                  <div className="mt-2.5 space-y-3">
                    {biome.interactions.map((inter, idx) => (
                      <div key={idx} className="pb-2.5 border-b border-white/10 last:border-b-0">
                        <div className="text-xs text-emerald-300 font-semibold">
                          {inter.type} · <span className="text-white">{inter.pair}</span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed mt-1">
                          {inter.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: Simulasi Gangguan, Penyebab Perubahan & Akibat Populasi */}
        {tab === 'gangguan' && (
          <div className="space-y-5">
            {biome && activeScenario && (
              <div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span>Simulasi Dampak Populasi ({biome.shortName})</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Pilih skenario gangguan lalu amati langsung perubahan populasi hewan yang bergerak di scene 3D!
                </p>

                <div className="grid grid-cols-2 gap-1.5 mt-3">
                  {(
                    [
                      'seimbang',
                      'produsen_rusak',
                      'konsumen_hilang',
                      'predator_menengah_turun',
                      'predator_puncak_hilang',
                    ] as DisturbanceMode[]
                  ).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeDisturbance(m)}
                      className={`px-2.5 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer transition-colors ${
                        disturbance === m
                          ? m === 'seimbang'
                            ? 'bg-emerald-400/20 border-emerald-400 text-emerald-200'
                            : 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {biome.disturbances[m].shortLabel}
                    </button>
                  ))}
                </div>

                {/* Live Population Impact Summary */}
                <div className="mt-3.5 p-3.5 rounded-lg border border-white/10 bg-white/[0.03] space-y-2.5">
                  <div className="text-xs font-semibold text-amber-300">
                    {activeScenario.label} — {activeScenario.causeTitle}
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeScenario.visualSummary}
                  </p>

                  {/* Visual Ecological Imbalance Diagram */}
                  <DisturbanceIllustration biomeId={biome.id} disturbance={disturbance} />

                  {/* Live Tabular Population Bars */}
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    {[
                      { name: 'Produsen', val: activeScenario.populationCounts.produsen, max: 42, color: 'bg-emerald-400' },
                      { name: 'Konsumen I', val: activeScenario.populationCounts.konsumen1, max: 24, color: 'bg-yellow-400' },
                      { name: 'Konsumen II', val: activeScenario.populationCounts.konsumen2, max: 14, color: 'bg-orange-400' },
                      { name: 'Predator Puncak', val: activeScenario.populationCounts.konsumen3, max: 6, color: 'bg-rose-400' },
                    ].map((pop) => (
                      <div key={pop.name} className="flex items-center gap-2 text-xs">
                        <span className="w-28 text-slate-300 shrink-0">{pop.name}</span>
                        <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${pop.color}`}
                            style={{ width: `${Math.min(100, (pop.val / Math.max(pop.max, pop.val || 1)) * 100)}%` }}
                          />
                        </div>
                        <span className="font-mono-tabular w-6 text-right text-white font-semibold">
                          {pop.val}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-white/10">
                    <p className="text-xs font-semibold text-white mb-1">Akibat pada Rantai Makanan:</p>
                    <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                      {activeScenario.chainEffect.map((eff, i) => (
                        <li key={i}>{eff}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* General IPA Grade 5 Causes of Ecosystem Change */}
            <div className="pt-3 border-t border-white/10 space-y-3">
              <h3 className="text-sm font-semibold text-white">Penyebab Perubahan Ekosistem</h3>
              <div>
                <p className="text-xs font-semibold text-amber-300">1. Faktor Alam</p>
                <div className="mt-1.5 space-y-2">
                  {CAUSES_OF_ECOSYSTEM_CHANGE.alami.map((c) => (
                    <div key={c.title} className="text-xs leading-relaxed">
                      <span className="font-medium text-white">{c.title}:</span>{' '}
                      <span className="text-slate-300">{c.detail}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-2">
                <p className="text-xs font-semibold text-rose-300">2. Faktor Aktivitas Manusia</p>
                <div className="mt-1.5 space-y-2">
                  {CAUSES_OF_ECOSYSTEM_CHANGE.manusia.map((c) => (
                    <div key={c.title} className="text-xs leading-relaxed">
                      <span className="font-medium text-white">{c.title}:</span>{' '}
                      <span className="text-slate-300">{c.detail}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Peran Manusia Menjaga Harmoni Ekosistem */}
        {tab === 'harmoni' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <HeartHandshake className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                <span>Peran Manusia Menjaga Harmoni Ekosistem</span>
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed mt-1.5">
                Manusia adalah bagian penting dari ekosistem bumi. Jika kita merawat tumbuhan, melindungi satwa, dan menjaga air bersih, keseimbangan rantai makanan akan tetap lestari bagi seluruh makhluk hidup.
              </p>
            </div>

            {!isPyramid && disturbance !== 'seimbang' && (
              <button
                type="button"
                onClick={() => onChangeDisturbance('seimbang')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Pulihkan Ekosistem Menjadi Seimbang</span>
              </button>
            )}

            <div className="divide-y divide-white/10">
              {HARMONY_ACTIONS.map((act, idx) => (
                <div key={act.id} className="py-3">
                  <div className="text-xs text-emerald-300 font-medium">
                    0{idx + 1}. {act.category}
                  </div>
                  <h4 className="text-sm font-semibold text-white mt-0.5">{act.title}</h4>
                  <p className="text-xs text-slate-300 leading-relaxed mt-1">{act.description}</p>
                  <p className="text-xs text-emerald-200/90 mt-1">
                    <strong>Dampak positif:</strong> {act.impact}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
