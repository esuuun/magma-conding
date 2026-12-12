# GARIS v2 — Gerbang Akuntabilitas Rekomendasi & Izin Pendakian

**Tim Conding · MAGMA API Hackathon 2026**

## 1. Permasalahan yang Diselesaikan
Pada kasus erupsi Gunung Marapi (Desember 2023), PVMBG telah menerbitkan status Level II (Waspada) dan rekomendasi larangan radius 3 km dari kawah. Namun sistem booking tiket pendakian tidak pernah membaca data PVMBG tersebut, sehingga Ombudsman menyatakan adanya maladministrasi. **GARIS v2** menjembatani data resmi **MAGMA Indonesia, PVMBG** langsung ke gerbang izin pendakian (online booking maupun basecamp manual).

## 2. Fitur Utama
- **Dynamic Pos Cutoff + Soft-Block Akuntabilitas Publik:** Secara otomatis menghitung pos batas aman terakhir dari KRB resmi + jarak kawah. Jika pengelola memaksa membuka pos di zona merah, wajib mengisi alasan tertulis yang dicatat dalam *SHA-256 hash-chained audit log* dan ditampilkan sebagai peringatan merah publik.
- **Peta Dua Lapis Transparan:**
  1. **Lapis Resmi PVMBG:** `/api/public/geohazard/my-location` + WMS resmi (`pmbgi:ga_rek`, `pmbgi:KRB_GA_2023_KSP`, `pmbgi:zkgt_indonesia`, `pmbgi:prakiraan_{year}_{month}`).
  2. **Lapis Referensi VAR:** Teks rekomendasi verbatim + jarak ilustrasi pos-ke-kawah (ditandai jelas *"bukan peta resmi PVMBG"*).
- **Zero-IT QR Basecamp:** Poster QR siap cetak untuk basecamp yang belum memiliki sistem booking digital.
- **Recall & Manifest SAR:** Replay arsip Marapi Jan 2024 (`3 km -> 4,5 km`) yang otomatis menandai tiket terdampak (`RECALL_REQUIRED`), mengirim webhook bertanda tangan HMAC-SHA256, dan mengekspor manifest SAR ke CSV.

## 3. Pemanfaatan MAGMA Open API v2
Seluruh akses API dilakukan melalui backend proxy (`apps/api`) dengan cache SQLite:
- `POST /api/login/stakeholder` (1x/jam, token disimpan di SQLite)
- `GET /api/v2/volcano/list`, `status-date`, `var`, `var/:code`, `var/filter`, `ven/latest`, `visual` (CCTV), `ground-movement/filter`
- `GET /api/public/geohazard/my-location`, `map-layer/wms`, dan `cap/feed`

## 4. Instalasi & Menjalankan
1. Salin `.env.example` menjadi `.env` dan isi kredensial MAGMA API.
2. Jalankan `npm install`
3. Jalankan `npm run build` dan `npm start` (atau `npm run dev` untuk mode pengembangan).
4. Uji unit test: `npm test`

## 5. Kepatuhan AI (§9)
Pengembangan dibantu oleh asisten AI (Google Antigravity) untuk perancangan arsitektur, implementasi TypeScript backend/frontend, penulisan unit test, dan penyusunan dokumentasi teknis. Seluruh kode telah ditinjau dan diuji oleh tim.
