# Catatan Keamanan (Ketentuan Teknis §7.1 dan §7.2)

## Kontrol yang diterapkan

- Kredensial dan token MAGMA hanya ada di server (`.env` atau variabel lingkungan). Tidak pernah dikirim ke browser. Token yang disimpan dienkripsi AES-256-GCM.
- Login MAGMA dibatasi satu kali per 61 menit, dengan satu login berjalan pada satu waktu.
- Sesi pengelola memakai cookie JWT dan token CSRF. Percobaan login dibatasi per IP.
- Pengelola hanya bisa mengakses jalur yang ditugaskan.
- API mitra memakai kunci API. Webhook bertanda tangan HMAC-SHA256.
- Input divalidasi dengan Zod, ukuran body dibatasi 100 KB, header diatur Helmet, CORS memakai daftar izin.
- Parameter proxy WMS dibatasi daftar izin.
- Log keputusan berantai SHA-256 dan bisa diperiksa keutuhannya.

## Pemindaian dependensi

`npm audit` (termasuk dependensi dev): 0 temuan. Lihat [dependency-audit.txt](dependency-audit.txt).

## Catatan yang masih berlaku

- Kata sandi akun contoh pernah ada di riwayat git. Ganti lewat `DEMO_MANAGER_PASSWORD` di server yang sudah dideploy.
- Di Vercel, pembatas laju dan basis data berlaku per instance.
