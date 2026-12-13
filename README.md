# GARIS: Gerbang Akuntabilitas Rekomendasi dan Izin Pendakian

**Tim Conding, MAGMA API Hackathon 2026**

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

## 4. Menjalankan

Butuh Node.js 24.

```bash
cp .env.example .env   # isi kredensial MAGMA
npm install
npm run build
npm start              # http://localhost:3001
npm test
```

Akun pengelola contoh: `rina.lestari@bksda.example`. Kata sandinya diatur lewat `DEMO_MANAGER_PASSWORD`.

## 5. Deploy di Vercel

Instance serverless tidak mengingat login terakhir, jadi login MAGMA dimatikan di sana.

1. Jalankan `npm run magma:token` di komputer sendiri, sekali saja.
2. Isi `MAGMA_CACHED_TOKEN`, `MAGMA_CACHED_TOKEN_EXPIRES_AT`, `TOKEN_ENC_KEY`, `JWT_SECRET`, `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, dan `DEMO_MANAGER_PASSWORD` di Vercel.
3. Redeploy.

Tanpa token, aplikasi menampilkan "Belum ada data MAGMA", bukan data contoh.

Keterbatasan: basis data di Vercel ada di `/tmp`, jadi pemesanan dan tanda tangan bisa hilang saat instance berganti. Untuk data yang menetap, pakai `Dockerfile` (atau `render.yaml`).

## 6. Penggunaan asisten AI (§9)

| Asisten | Untuk apa |
|---|---|
| Claude (Anthropic) | Audit kode, perbaikan bug dan keamanan, tes, dokumentasi |

## 7. Komponen dan keamanan

- [Daftar komponen dan lisensi](docs/LICENSES_AND_COMPONENTS.md)
- [Catatan keamanan](docs/SECURITY_AUDIT.md) dan [hasil pemindaian dependensi](docs/dependency-audit.txt)
