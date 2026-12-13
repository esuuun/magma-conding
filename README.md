# GARIS: Gerbang Akuntabilitas Rekomendasi dan Izin Pendakian

**Tim Conding, MAGMA API Hackathon 2026**

## Bahan pengumpulan

| Bahan | Lokasi |
|---|---|
| Aplikasi siap pakai | https://magma-conding.vercel.app |
| Demonstrasi (tutorial interaktif) | [Bagian 4, Cara mencoba](#4-cara-mencoba) |
| Kode sumber dan riwayat git | repository ini (`apps/`, `packages/`, `api/`, `scripts/`) |
| Dokumentasi | README ini |
| Komponen, versi, lisensi | [docs/LICENSES_AND_COMPONENTS.md](docs/LICENSES_AND_COMPONENTS.md) |
| Catatan keamanan | [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) |

## 1. Masalah yang diselesaikan

Saat Gunung Marapi erupsi pada Desember 2023, rekomendasi PVMBG sudah berlaku tetapi sistem izin pendakian tidak membacanya. GARIS meneruskan data resmi MAGMA Indonesia, PVMBG ke gerbang izin pendakian, baik booking daring maupun basecamp.

GARIS bukan kanal peringatan resmi PVMBG.

## 2. Fitur

- **Batas izin per pos.** Dihitung dari zona KRB resmi dan jarak pos ke kawah. Pengelola boleh membatasi lebih awal atau menutup jalur. Membuka melewati batas wajib beralasan, tercatat di log berantai SHA-256, dan tampil di e-tiket.
- **Bukti Baca.** Pengelola menandatangani setiap versi rekomendasi sebelum izin berlaku.
- **Baca ulang.** Saat rekomendasi berubah, pemesanan terdampak ditandai dan pendaki diminta menyetujui batas baru atau membatalkan. Webhook ke platform bertanda tangan HMAC-SHA256.
- **Status publik, e-tiket QR, poster basecamp, manifest SAR (CSV), widget situs.**
- **Replay arsip Marapi Januari 2024** (radius 3 km menjadi 4,5 km). Teks arsip adalah ringkasan, ditandai ARSIP, dan hanya mengenai pemesanan contoh.

## 3. Pemakaian MAGMA Open API v2

Semua panggilan lewat backend (`apps/server`), dengan cache SQLite.

| Endpoint | Dipakai untuk |
|---|---|
| `POST /api/login/stakeholder` | Token. Maksimum 1 login per jam, token disimpan terenkripsi |
| `GET /api/v2/volcano/var` | Level dan rekomendasi terbaru |
| `GET /api/v2/volcano/visual` | Gambar CCTV kawah |
| `GET /api/public/geohazard/my-location` | Zona bahaya di titik pos (tanpa token) |
| `GET /api/public/geohazard/map-layer/wms` | Lapisan peta (opsional, `WMS_OVERLAY=true`) |

## 4. Cara mencoba

Versi daring: https://magma-conding.vercel.app

| Peran | Halaman | Untuk apa |
|---|---|---|
| Pengelola | `/konsol/masuk`, `/konsol` | Masuk, tanda tangani Bukti Baca, atur batas izin |
| Pendaki | `/pesan`, `/pesanan`, `/tiket/:kode` | Pesan pendakian, lihat pesanan, buka e-tiket |
| Publik | `/status/mar-koto-baru`, `/poster/mar-koto-baru`, `/riwayat/MAR` | Status jalur, poster basecamp, riwayat rekomendasi |

Akun pengelola contoh: `rina.lestari@bksda.example`. Kata sandinya tidak ditulis di repo ini. Lihat dokumen pengumpulan atau tanyakan ke tim.

Skenario baca ulang:

1. Masuk ke `/konsol` sebagai pengelola. Buka jalur Koto Baru, lalu tanda tangani Bukti Baca.
2. Di tab lain, buka `/pesan` dan pesan pendakian di Koto Baru untuk hari ini atau besok.
3. Kembali ke konsol. Pilih Ganti keputusan, lalu Batasi lebih awal ke pos sebelum batas tadi. Isi alasan, lalu tanda tangani.
4. Buka `/pesanan`. Pesanan tadi pindah ke atas dengan status Perlu baca ulang, dan e-tiketnya belum berlaku.
5. Pilih Baca perubahan. Pendaki bisa menerima batas baru atau mengajukan pembatalan.

## 5. Menjalankan di local

Butuh Node.js 24.

```bash
cp .env.example .env   # isi kredensial MAGMA
npm install
npm run build
npm start              # http://localhost:3001
npm test
```

Di local, kata sandi akun pengelola contoh diatur lewat `DEMO_MANAGER_PASSWORD`.

## 6. Deploy di Vercel

Instance serverless tidak mengingat login terakhir, jadi login MAGMA dimatikan di sana.

1. Jalankan `npm run magma:token` di komputer sendiri, sekali saja.
2. Isi `MAGMA_CACHED_TOKEN`, `MAGMA_CACHED_TOKEN_EXPIRES_AT`, `TOKEN_ENC_KEY`, `JWT_SECRET`, `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, dan `DEMO_MANAGER_PASSWORD` di Vercel.
3. Redeploy.

Jika API MAGMA tidak terjangkau atau token habis, versi Vercel menampilkan **arsip** data MAGMA yang diambil 13 Desember 2026, dengan banner ARSIP dan waktu pengambilannya di setiap halaman (`ARCHIVE_FALLBACK`). Arsip tidak pernah ditampilkan sebagai data terkini: `freshness.state` tetap `stale` di API. Di luar Vercel fitur ini mati, sehingga tanpa token aplikasi menampilkan "Belum ada data MAGMA".

Keterbatasan: basis data di Vercel ada di `/tmp`, jadi pemesanan dan tanda tangan bisa hilang saat instance berganti. Untuk data yang menetap, pakai `Dockerfile` (atau `render.yaml`).

## 7. Penggunaan asisten AI (§9)

| Asisten | Untuk apa |
|---|---|
| Claude (Anthropic) | Audit kode, perbaikan bug dan keamanan, tes, dokumentasi |

## 8. Komponen dan keamanan

- [Daftar komponen dan lisensi](docs/LICENSES_AND_COMPONENTS.md)
- [Catatan keamanan](docs/SECURITY_AUDIT.md) dan [hasil pemindaian dependensi](docs/dependency-audit.txt)
