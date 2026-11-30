import { Box, Check, Code2, Copy, Image as ImageIcon, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { useState } from 'react';
import {
  ASSET_SLOT_CATALOG,
  CustomAssetSummary,
  customAssetStore,
  GroundTextureSlotId,
  ModelSlotId,
} from '../three/customAssets';

interface AssetManagerDrawerProps {
  open: boolean;
  summary: CustomAssetSummary;
  onClose: () => void;
}

type AssetTab = 'animal' | 'flora' | 'texture' | 'code';

export function AssetManagerDrawer({ open, summary, onClose }: AssetManagerDrawerProps) {
  const [tab, setTab] = useState<AssetTab>('animal');
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!open) return null;

  const totalLoaded =
    Object.keys(summary.models).length + Object.keys(summary.textures).length;

  const filteredSlots = ASSET_SLOT_CATALOG.filter((s) => s.kind === tab);

  const handleGlbUpload = async (slotId: ModelSlotId, file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setBusySlot(slotId);
    try {
      await customAssetStore.uploadGlbFile(slotId, file);
    } catch {
      setErrorMsg(
        `Gagal membaca "${file.name}". Pastikan file berformat .glb atau .gltf yang valid.`,
      );
    } finally {
      setBusySlot(null);
    }
  };

  const handleTextureUpload = async (slotId: GroundTextureSlotId, file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setBusySlot(slotId);
    try {
      await customAssetStore.uploadGroundTextureFile(slotId, file);
    } catch {
      setErrorMsg(`Gagal memuat gambar "${file.name}". Gunakan format JPG, PNG, atau WebP.`);
    } finally {
      setBusySlot(null);
    }
  };

  const codeSnippet = `// File: /src/three/customAssets.ts
// 1. Taruh file .glb & gambar Anda ke folder: /public/models/
// 2. Daftarkan path-nya di bawah ini:

export const STATIC_CODE_GLB_PATHS = {
  harimau: '/models/harimau.glb',
  rusa: '/models/rusa.glb',
  ular: '/models/ular.glb',
  tikus: '/models/tikus_sawah.glb',
  elang: '/models/elang.glb',
  hiu: '/models/hiu.glb',
  penyu: '/models/penyu.glb',
  flora_hutan: '/models/pohon_hutan.glb',
  flora_sawah: '/models/padi.glb',
};

export const STATIC_CODE_TEXTURE_PATHS = {
  tex_hutan: '/models/tanah_hutan.jpg',
  tex_sawah: '/models/tanah_sawah.jpg',
};`;

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(codeSnippet);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manajer Aset 3D GLB dan Tekstur"
      className="fixed inset-0 z-40 flex justify-end"
      style={{ backgroundColor: 'rgba(5, 10, 9, 0.65)' }}
      onClick={onClose}
    >
      <div
        className="w-[min(560px,96vw)] h-full border-l border-white/15 flex flex-col shadow-2xl"
        style={{ backgroundColor: '#0c1513' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div>
            <p className="text-xs font-medium text-emerald-300">
              Studio Aset 3D · {totalLoaded} aset kustom aktif
            </p>
            <h2 className="font-display text-lg font-semibold text-white mt-0.5">
              Upload Aset .GLB & Tekstur Gambar
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Ganti karakter, tanaman, atau permukaan tanah dengan file .glb / gambar Anda sendiri, atau pasang permanen di kode.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            aria-label="Tutup Studio Aset 3D"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-4 gap-1 p-2.5 border-b border-white/10 bg-white/[0.02]">
          {[
            { id: 'animal' as AssetTab, label: 'Hewan (.glb)' },
            { id: 'flora' as AssetTab, label: 'Flora (.glb)' },
            { id: 'texture' as AssetTab, label: 'Gambar Tanah' },
            { id: 'code' as AssetTab, label: 'Lokasi Kode' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 px-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-emerald-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Error feedback */}
        {errorMsg && (
          <div className="mx-5 mt-3 px-3.5 py-2.5 rounded-lg border border-rose-400/40 bg-rose-950/50 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-300 hover:text-white cursor-pointer"
              aria-label="Tutup pesan kesalahan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto eco-scroll px-5 py-4 space-y-3">
          {tab === 'code' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-white/10 bg-white/[0.03] space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Code2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  <span>Tempat Upload Aset Permanen di Bagian Kode</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Jika Anda ingin menaruh file <strong className="text-white">.glb</strong> atau gambar tekstur secara permanen langsung di dalam struktur kode proyek:
                </p>
                <ol className="text-xs text-slate-300 leading-relaxed list-decimal pl-4 space-y-1.5">
                  <li>
                    Simpan file 3D atau gambar Anda ke folder{' '}
                    <code className="font-mono-tabular text-emerald-300">/public/models/</code>
                  </li>
                  <li>
                    Buka file kode{' '}
                    <code className="font-mono-tabular text-emerald-300">/src/three/customAssets.ts</code>
                  </li>
                  <li>
                    Isi path file Anda pada objek{' '}
                    <code className="font-mono-tabular text-amber-300">STATIC_CODE_GLB_PATHS</code> atau{' '}
                    <code className="font-mono-tabular text-amber-300">STATIC_CODE_TEXTURE_PATHS</code>.
                  </li>
                </ol>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#070d0b] overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
                  <span className="font-mono-tabular text-xs text-slate-400">
                    /src/three/customAssets.ts
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySnippet()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:text-white border border-white/15 rounded-md cursor-pointer transition-colors"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Salin Contoh</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 text-[11px] font-mono-tabular text-emerald-200 overflow-x-auto leading-relaxed select-text">
                  {codeSnippet}
                </pre>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Skala, posisi kaki menyentuh tanah (y = 0), serta animasi bawaan di dalam file .glb (jika ada) akan disesuaikan otomatis oleh engine 3D. Untuk performa ringan di HP dan iPad, disarankan ukuran file .glb di bawah 3 MB.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <p className="text-xs text-slate-400">
                  {tab === 'texture'
                    ? 'Unggah gambar JPG, PNG, atau WebP untuk tekstur tanah bioma.'
                    : 'Unggah file .glb atau .gltf. Ukuran & posisi tanah otomatis disesuaikan.'}
                </p>
                {totalLoaded > 0 && (
                  <button
                    type="button"
                    onClick={() => customAssetStore.clearAll()}
                    className="inline-flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Reset Semua</span>
                  </button>
                )}
              </div>

              {filteredSlots.map((slot) => {
                const isTexture = slot.kind === 'texture';
                const modelInfo = !isTexture ? summary.models[slot.id] : undefined;
                const texInfo = isTexture ? summary.textures[slot.id] : undefined;
                const isBusy = busySlot === slot.id;

                return (
                  <div
                    key={slot.id}
                    className="p-3.5 rounded-xl border border-white/10 bg-white/[0.03] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {isTexture ? (
                            <ImageIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                          ) : (
                            <Box className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                          )}
                          <span className="text-sm font-semibold text-white truncate">
                            {slot.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 truncate">
                          {slot.biomeHint} ·{' '}
                          <span className="font-mono-tabular text-slate-500">
                            /models/{slot.suggestedFile}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <label
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                            modelInfo || texInfo
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 hover:bg-emerald-500/30'
                              : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isBusy ? 'Memuat...' : modelInfo || texInfo ? 'Ganti' : 'Upload'}</span>
                          <input
                            type="file"
                            accept={isTexture ? 'image/png,image/jpeg,image/webp' : '.glb,.gltf'}
                            className="hidden"
                            disabled={isBusy}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (isTexture) {
                                void handleTextureUpload(slot.id as GroundTextureSlotId, file);
                              } else {
                                void handleGlbUpload(slot.id as ModelSlotId, file);
                              }
                            }}
                          />
                        </label>

                        {(modelInfo || texInfo) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isTexture) {
                                customAssetStore.removeTexture(slot.id as GroundTextureSlotId);
                              } else {
                                customAssetStore.removeModel(slot.id as ModelSlotId);
                              }
                            }}
                            title="Kembalikan ke model bawaan"
                            className="p-1.5 rounded-lg text-rose-300 hover:text-white hover:bg-rose-500/20 border border-white/10 cursor-pointer transition-colors"
                            aria-label={`Hapus aset kustom ${slot.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Active uploaded file info + Scale & Rotation fine-tuning */}
                    {modelInfo && (
                      <div className="pt-2.5 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-emerald-300 truncate font-medium">
                            Aktif: {modelInfo.fileName}
                          </span>
                          <span className="font-mono-tabular text-slate-400 shrink-0">
                            {modelInfo.animCount > 0
                              ? `${modelInfo.animCount} animasi aktif`
                              : 'Model statis'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <div className="flex items-center gap-2 flex-1 min-w-[150px]">
                            <span className="text-slate-400">Skala</span>
                            <input
                              type="range"
                              min={30}
                              max={250}
                              value={Math.round(modelInfo.scaleMultiplier * 100)}
                              onChange={(e) =>
                                customAssetStore.updateModelTransform(
                                  slot.id as ModelSlotId,
                                  Number(e.target.value) / 100,
                                  modelInfo.rotationYDeg,
                                )
                              }
                              className="eco-slider flex-1"
                            />
                            <span className="font-mono-tabular text-emerald-300 w-9 text-right">
                              {modelInfo.scaleMultiplier.toFixed(1)}x
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="text-slate-400 mr-1">Arah:</span>
                            {[0, 90, 180, 270].map((deg) => (
                              <button
                                key={deg}
                                type="button"
                                onClick={() =>
                                  customAssetStore.updateModelTransform(
                                    slot.id as ModelSlotId,
                                    modelInfo.scaleMultiplier,
                                    deg,
                                  )
                                }
                                className={`px-1.5 py-0.5 font-mono-tabular text-[11px] rounded cursor-pointer transition-colors ${
                                  modelInfo.rotationYDeg === deg
                                    ? 'bg-emerald-400 text-slate-950 font-semibold'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                                }`}
                              >
                                {deg}°
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {texInfo && (
                      <div className="pt-2 border-t border-white/10 text-xs text-emerald-300 font-medium truncate">
                        Tekstur aktif: {texInfo.fileName}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
