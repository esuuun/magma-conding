# Laporan Audit Keamanan & Dependensi (§7.1 & §7.2)

## 1. Kontrol Keamanan (§7.1)
- Kredensial MAGMA (`MAGMA_APP_ID`, `MAGMA_SECRET_KEY`) hanya disimpan di `.env` (diabaikan oleh `.gitignore`), tidak pernah masuk ke kode sumber atau sisi klien.
- Seluruh endpoint pengelola (`/api/governance/bukti-baca`, `/api/governance/recall/replay-marapi`) dilindungi JWT (`requireManagerAuth`) dan validasi input **Zod**.
- Payload JSON dibatasi `100kb` + `helmet` + `express-rate-limit`.

## 2. Hasil `npm audit --omit=dev`
```text
# npm audit report

zod  <4.6.6
Severity: high
Zod can exhaust memory while validating oversized constrained collections - https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
fix available via `npm audit fix --force`
Will install zod@4.6.7, which is a breaking change
node_modules/zod

1 high severity vulnerability
```
*Mitigasi:* Ukuran body request dibatasi ketat `express.json({ limit: '100kb' })` dan seluruh skema Zod pada GARIS v2 hanya memvalidasi objek/string berukuran kecil tanpa koleksi tak terbatas.
