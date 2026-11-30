====================================================================
FOLDER ASET 3D (.GLB / .GLTF) & TEKSTUR GAMBAR (.PNG / .JPG / .WEBP)
====================================================================

Taruh file model 3D (.glb) atau tekstur gambar Anda di dalam folder ini (/public/models/),
lalu daftarkan nama filenya di file kode:
  -> /src/three/customAssets.ts  (bagian STATIC_CODE_GLB_PATHS & STATIC_CODE_TEXTURE_PATHS)

Contoh nama file yang disarankan:
  Hewan / Karakter:
    /public/models/harimau.glb
    /public/models/rusa.glb
    /public/models/ular.glb
    /public/models/tikus.glb
    /public/models/elang.glb
    /public/models/katak.glb
    /public/models/ikan_kecil.glb
    /public/models/penyu.glb
    /public/models/hiu.glb
    /public/models/kepiting.glb
    /public/models/kambing.glb
    /public/models/rubah.glb
    /public/models/unta.glb
    /public/models/kalajengking.glb

  Tumbuhan / Flora:
    /public/models/pohon_hutan.glb
    /public/models/padi.glb
    /public/models/pohon_pinus.glb
    /public/models/kaktus.glb
    /public/models/terumbu_karang.glb
    /public/models/rumput_laut.glb

  Tekstur Tanah / Permukaan (Gambar):
    /public/models/tanah_hutan.jpg
    /public/models/dasar_laut.jpg
    /public/models/tanah_sawah.jpg
    /public/models/tanah_pegunungan.jpg
    /public/models/pasir_gurun.jpg

Tips agar ringan di HP & iPad:
- Usahakan ukuran file .glb di bawah 3 MB (gunakan kompresi tekstur JPG/WebP 512px–1024px).
- Anda juga dapat mengupload file .glb & gambar langsung dari tombol "Aset 3D" di aplikasi!
