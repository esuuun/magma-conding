export const COPY = {
  sourceLine: (issuedOrUpdatedWib: string) =>
    `Sumber: MAGMA Indonesia, PVMBG. Diterbitkan ${issuedOrUpdatedWib}. GARIS bukan kanal peringatan resmi PVMBG.`,
  disclaimer: 'GARIS bukan kanal peringatan resmi PVMBG.',
  permitScope: (posName: string) => `Izin sampai ${posName}. Bagian setelahnya tidak termasuk izin.`,
  permitPay: (posName: string) => `Lanjut bayar, izin sampai ${posName}`,
  postStates: {
    flagged: 'Masuk data bahaya PVMBG',
    unchecked: 'Belum bisa dicek',
    unflagged: 'Tidak ditandai data PVMBG',
    notPermitted: 'Tidak termasuk izin',
  },
  neutralNote: 'GARIS tidak menilai keamanan jalur.',
  layer2Distance: 'Jarak garis lurus ke kawah, bukan zona bahaya.',
  managerDecision: {
    keep: (posName: string) => `Batasi sampai ${posName}`,
    earlier: (posName: string) => `Batasi sampai ${posName}`,
    close: 'Tutup jalur',
    override: 'Buka melewati batas izin',
    signButton: 'Tanda tangani Bukti Baca',
  },
  overrideBanner: (posName: string, reason: string, managerName: string, signedAtWib: string) =>
    `Pengelola membuka jalur melewati batas izin sampai ${posName}. Alasan: "${reason}". Ditandatangani ${managerName}, ${signedAtWib}.`,
  overrideConfirm: 'Alasanmu akan tampil di semua e-tiket dan halaman status publik jalur ini.',
  statusLabels: {
    ok: (posName: string) => `Izin sampai ${posName}`,
    override_open: 'Dibuka melewati batas oleh pengelola',
    needs_manager_ack: 'Menunggu keputusan pengelola',
    closed_by_manager: 'Jalur ditutup pengelola',
    recall_required: 'Perlu dibaca ulang',
    data_stale: 'Data MAGMA belum diperbarui',
  },
  ticketStatusLabels: {
    valid: 'Berlaku',
    recall_required: 'Perlu dibaca ulang',
    cancel_requested: 'Pembatalan diajukan',
    superseded: 'Digantikan',
  },
  posterPrinted: (printedWib: string) => `Dicetak ${printedWib}. Pindai untuk status terbaru.`,
  reread: {
    accept: (posName: string) => `Terima izin baru sampai ${posName}`,
    cancel: 'Ajukan pembatalan ke platform',
  },
  cctv: {
    age: (hours: number) => `Gambar diambil ${hours} jam lalu`,
    empty: 'Gambar CCTV belum tersedia.',
  },
  archiveBanner: (originalDate: string) =>
    `ARSIP: memutar ulang perubahan rekomendasi tanggal ${originalDate}. Data pemesanan adalah contoh.`,
  manifestExport: 'Unduh manifest SAR',
  errors: {
    versionMismatch: 'Rekomendasi sudah diperbarui. Muat ulang untuk membaca versi terbaru.',
    alreadySigned: (name: string, timeWib: string) =>
      `${name} sudah menandatangani pukul ${timeWib}. Keputusanmu belum disimpan.`,
    generic: 'Terjadi kendala. Coba lagi dalam beberapa saat.',
    loginInvalid: 'Email atau kata sandi salah. Periksa lagi lalu coba masuk.',
    loginLocked: (mmss: string) => `Terlalu banyak percobaan. Coba lagi dalam ${mmss}.`,
    reasonShort: (n: number) => `Alasan minimal 20 karakter. Tambah ${n} karakter lagi.`,
    overrideShort: 'Alasan publik minimal 50 karakter.',
    wmsUnavailable: 'Lapisan peta zona belum bisa ditampilkan. Penilaian pos tetap memakai data titik PVMBG.',
  },
} as const;
