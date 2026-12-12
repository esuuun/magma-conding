# Pitch Singkat untuk Tim Conding — Upgrade ke GARIS v2

Halo tim! Aku sudah bedah PDF peraturan + 44 endpoint MAGMA API + daftar layer WMS baru dari panitia (`pmbgi:ga_rek`, `pmbgi:KRB_GA_2023_KSP`, `pmbgi:zkgt_indonesia`, dll).

**Kabar baiknya:** Cerita GARIS (Marapi + Ombudsman) tetap kita pakai karena paling nempel di juri, tapi kita **upgrade ke GARIS v2** supaya menutup 4 celah yang bakal diserang juri:
1. **Bukan sekadar checkbox cuci tangan:** Kita pakai **Dynamic Pos Cutoff + Soft-Block Akuntabilitas Publik** (default izin otomatis terpotong ke Pos Batas Aman; kalau pengelola memaksa buka zona merah, wajib tulis alasan bertanda tangan SHA-256 yang tampil sebagai banner merah di tiket & QR).
2. **Aman §8.3 & §8.6:** Kita pakai **WMS Resmi `pmbgi:ga_rek` & `pmbgi:KRB_GA_2023_KSP`** + sampling titik pos ke `/my-location` (KRB, Lahar, Longsor), bukan cuma lingkaran regex.
3. **Adopsi Basecamp Manual:** Ada **QR Papan Status Harian** siap cetak buat basecamp yang belum punya sistem IT.
4. **Demo Recall:** Replay arsip asli Marapi Jan 2024 (`3 km -> 4,5 km`) + ekspor Manifest SAR CSV + Webhook HMAC-SHA256.

Monorepo TypeScript **GARIS v2** sudah siap jalan & teruji—ayo kita bagi tugas poles, deploy HTTPS, dan rekam video demo 90 detik!
