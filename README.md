# O&M Makelar WEJ — Static Snapshot (GitHub Pages)

Ini adalah **versi statis read-only** dari dashboard O&M Makelar WEJ. Tampilan
memakai halaman asli (`INDEX_HTML`) dengan service worker yang melayani
snapshot API dari folder `snapshots/`.

- **Snapshot diambil:** 31/12/2026 17:38 WIB (`2026-12-31T10:38:04+00:00`)
- **URL GitHub Pages:** https://masfendie.github.io/om-makelar-wej/
- **Tanpa backend Python, tanpa login, tanpa kredensial.**

## Yang tetap berjalan

- Semua tab: Command, Netdrone, Site Down, Event, Ring FO, Mapping Tim, Wofi Juanda.
- Data dashboard, event, standby, ring FO, mapping, dan command terakhir berasal
  dari snapshot di `snapshots/`.
- Peta Google (Hybrid/Satellite/Map) diambil live dari tile publik.
- Cuaca peta diambil live dari Open-Meteo.
- Radar hujan diambil live dari RainViewer.
- Radar BMKG Juanda memakai snapshot frame di `snapshots/wofi/`.
- Copy PNG dan download mapping/template Excel tetap berfungsi dari snapshot.

## Yang dinonaktifkan (read-only)

- Mulai pensap / kirim command / upload file / tombol interaktif command.
- Tambah event, update standby tim, simpan mapping, tambah region.
- Cek status live alarm power Ring FO (status ring dihitung dari snapshot
  Netdrone; alarm power live tidak tersedia).

Semua aksi tulis akan menampilkan pesan **“Mode statis GitHub Pages”**.

## Peringatan privasi

Repo GitHub Pages publik berarti isi folder ini (termasuk snapshot data
operasional: nama site, status down, event, mapping, ring) dapat diakses publik.
Folder ini **tidak** memuat `gapura.env`, `pensap_web.py`, atau kredensial.
Jangan gunakan untuk data yang tidak boleh publik; batasi repo atau update
snapshot secara berkala.

## Cara update snapshot

Di mesin lokal saat `pensap_web` produksi hidup di `http://127.0.0.1:8080`:

```powershell
python github_pages_build.py
cd github-pages
git add -A
git commit -m "Update static snapshot"
git push
```

GitHub Pages akan otomatis memperbarui situs setelah push.
