# Daftar Komponen dan Lisensi (Ketentuan Teknis §10)

Versi diambil dari paket yang terpasang (`package-lock.json`).

## Komponen yang berjalan di aplikasi

| Komponen | Versi | Sumber | Lisensi |
|---|---|---|---|
| Node.js (termasuk `node:sqlite`, `node:crypto`) | 24 LTS | https://nodejs.org | MIT |
| @fontsource/jetbrains-mono | 5.3.1 | https://www.npmjs.com/package/@fontsource/jetbrains-mono | OFL-1.1 |
| @fontsource/plus-jakarta-sans | 5.3.1 | https://www.npmjs.com/package/@fontsource/plus-jakarta-sans | OFL-1.1 |
| bcryptjs | 3.0.3 | https://www.npmjs.com/package/bcryptjs | BSD-3-Clause |
| cookie-parser | 1.4.7 | https://www.npmjs.com/package/cookie-parser | MIT |
| cors | 2.8.6 | https://www.npmjs.com/package/cors | MIT |
| diff | 9.0.0 | https://www.npmjs.com/package/diff | BSD-3-Clause |
| dotenv | 16.6.1 | https://www.npmjs.com/package/dotenv | BSD-2-Clause |
| express | 4.22.3 | https://www.npmjs.com/package/express | MIT |
| express-rate-limit | 7.5.1 | https://www.npmjs.com/package/express-rate-limit | MIT |
| helmet | 8.3.1 | https://www.npmjs.com/package/helmet | MIT |
| jsonwebtoken | 9.0.3 | https://www.npmjs.com/package/jsonwebtoken | MIT |
| lucide-react | 0.475.0 | https://www.npmjs.com/package/lucide-react | ISC |
| maplibre-gl | 5.24.1 | https://www.npmjs.com/package/maplibre-gl | BSD-3-Clause |
| motion | 12.43.0 | https://www.npmjs.com/package/motion | MIT |
| qrcode.react | 4.2.0 | https://www.npmjs.com/package/qrcode.react | ISC |
| react | 19.3.1 | https://www.npmjs.com/package/react | MIT |
| react-dom | 19.3.1 | https://www.npmjs.com/package/react-dom | MIT |
| react-router-dom | 7.18.7 | https://www.npmjs.com/package/react-router-dom | MIT |
| zod | 4.6.7 | https://www.npmjs.com/package/zod | MIT |

## Alat bangun dan uji (tidak ikut berjalan)

| Komponen | Versi | Sumber | Lisensi |
|---|---|---|---|
| @types/bcryptjs | 2.4.6 | https://www.npmjs.com/package/@types/bcryptjs | MIT |
| @types/cookie-parser | 1.4.10 | https://www.npmjs.com/package/@types/cookie-parser | MIT |
| @types/cors | 2.8.19 | https://www.npmjs.com/package/@types/cors | MIT |
| @types/express | 5.0.6 | https://www.npmjs.com/package/@types/express | MIT |
| @types/jsonwebtoken | 9.0.10 | https://www.npmjs.com/package/@types/jsonwebtoken | MIT |
| @types/node | 22.20.8 | https://www.npmjs.com/package/@types/node | MIT |
| @types/react | 19.3.3 | https://www.npmjs.com/package/@types/react | MIT |
| @types/react-dom | 19.3.0 | https://www.npmjs.com/package/@types/react-dom | MIT |
| @vitejs/plugin-react | 4.7.0 | https://www.npmjs.com/package/@vitejs/plugin-react | MIT |
| tsx | 4.23.15 | https://www.npmjs.com/package/tsx | MIT |
| typescript | 5.9.3 | https://www.npmjs.com/package/typescript | Apache-2.0 |
| vite | 6.4.6 | https://www.npmjs.com/package/vite | MIT |
| vitest | 5.1.2 | https://www.npmjs.com/package/vitest | MIT |

## Data dan layanan saat berjalan

| Layanan | Dipakai untuk | Sifat dan lisensi | Alternatif |
|---|---|---|---|
| MAGMA Open API v2 (PVMBG) | Status, rekomendasi, CCTV, zona bahaya, WMS | Kredensial peserta, sesuai ketentuan lomba | - |
| OpenFreeMap (gaya Positron) | Peta dasar | Proyek sumber terbuka, layanan publik gratis | Self-host OpenFreeMap |
| Vercel (hosting demo) | Menjalankan versi daring | Layanan proprietary, dipilih karena gratis dan deploy otomatis dari git selama lomba | Docker (`Dockerfile`) di server sendiri atau Coolify. Bedanya: server dikelola sendiri, dan basis data SQLite menetap |
| Data OpenStreetMap | Peta dasar dan jalur | ODbL 1.0 | - |

Huruf Plus Jakarta Sans dan JetBrains Mono (SIL OFL 1.1) disajikan dari aplikasi sendiri lewat paket `@fontsource`.
