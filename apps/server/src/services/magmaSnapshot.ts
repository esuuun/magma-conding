// Arsip data MAGMA Indonesia (PVMBG), diambil dari app ini saat API masih tersambung.
// Dipakai hanya saat API tidak terjangkau, dan selalu ditampilkan berlabel ARSIP.
export const SNAPSHOT_AT = "2026-12-13T15:22:08.825Z";

export const SNAPSHOT_VARS = [
  {
    "gunung_api": {
      "code": "MAR",
      "nama": "Gunung Marapi",
      "status": 2
    },
    "laporan_terakhir": {
      "rekomendasi": "1. Masyarakat di sekitar G. Marapi dan pendaki/pengunjung/wisatawan agar tidak memasuki dan tidak melakukan kegiatan di dalam wilayah radius 3 km dari pusat erupsi (Kawah Verbeek) G. Marapi.\n2. Masyarakat yang bermukim di sekitar lembah/aliran/bantaran sungai-sungai yang berhulu di puncak G. Marapi agar selalu mewaspadai potensi ancaman bahaya lahar yang dapat terjadi terutama di saat musim hujan.\n3. Jika terjadi hujan abu maka masyarakat diimbau untuk menggunakan masker penutup hidung dan mulut untuk menghindari gangguan saluran pernapasan (ISPA), serta perlengkapan lain untuk melindungi mata dan kulit. Selain itu agar mengamankan sarana air bersih serta membersihkan atap rumah dari abu vulkanik yang tebal agar tidak roboh\n4. Seluruh pihak agar menjaga suasana yang kondusif di masyarakat, tidak menyebarkan narasi bohong (hoax), dan tidak terpancing isu-isu yang tidak jelas sumbernya. Masyarakat harap selalu mengikuti arahan dari Pemerintah Daerah.\n5. Pemerintah Daerah Kota Bukittinggi, Kota Padang Panjang, Kabupaten Tanah Datar, dan Kabupaten Agam agar senantiasa berkoordinasi dengan Pusat Vulkanologi dan Mitigasi Bencana Geologi di Bandung atau dengan Pos Pengamatan G. Marapi di Jl. Prof. Hazairin No.168 Bukittinggi untuk mendapatkan informasi langsung tentang aktivitas G. Marapi.\n6. Masyarakat dapat memantau perkembangan aktivitas dan rekomendasi G. Marapi melalui aplikasi android MAGMA Indonesia yang dapat diunduh dari Google Playstore atau melalui website https://magma.esdm.go.id, https://vsi.esdm.go.id, dan https://geologi.esdm.go.id.",
      "noticenumber": "202612122400",
      "tanggal": "2026-12-12"
    }
  },
  {
    "gunung_api": {
      "code": "RIN",
      "nama": "Gunung Rinjani",
      "status": 2
    },
    "laporan_terakhir": {
      "rekomendasi": "(1)Masyarakat di sekitar G. Rinjani dan pendaki/pengunjung/wisatawan agar tidak beraktivitas/berkemah di dalam area tubuh G. Barujari termasuk di area lava baru dan seluruh area di dalam radius 1,5 km dari kawah G. Barujari. \n(2) Pendakian diperbolehkan kecuali di seluruh bagian tubuh G. Barujari (lihat poin 1), karena material lava letusan masih bertemperatur tinggi dan tidak stabil sehingga rawan untuk terjadi rockfall/longsoran batu.     \n(3)Meskipun tidak dapat dipastikan, namun potensi letusan G. Rinjani masih ada. Oleh karena itu pendaki/pengunjung/wisatawan yang beraktivitas di luar radius 1,5 km dari G. Barujari maupun masyarakat di sekitar G. Rinjani diharapkan untuk selalu menyiapkan masker, penutup hidung dan mulut serta pelindung mata agar terhindar dari infeksi saluran pernapasan akut (ISPA) dan iritasi mata jika terjadi letusan abu.       \n(4)Masyarakat di sekitar G. Rinjani diharap untuk tetap tenang namun tetap menjaga  kewaspadaan, tidak terpancing isu-isu tentang erupsi G. Rinjani yang tidak jelas sumbernya.",
      "noticenumber": "202612122400",
      "tanggal": "2026-12-12"
    }
  },
  {
    "gunung_api": {
      "code": "SMR",
      "nama": "Gunung Semeru",
      "status": 3
    },
    "laporan_terakhir": {
      "rekomendasi": "Rekomendasi\n1. Tidak melakukan aktivitas apapun di sektor tenggara di sepanjang Besuk Kobokan, sejauh 13 km dari puncak (pusat erupsi). Di luar jarak tersebut, masyarakat tidak melakukan aktivitas pada jarak 500 meter dari tepi sungai (sempadan sungai) di sepanjang Besuk Kobokan karena berpotensi terlanda perluasan awan panas hingga jarak 17 km dari puncak dan aliran lahar.\n2. Tidak beraktivitas dalam radius 5 Km dari kawah/puncak Gunung Api Semeru karena rawan terhadap bahaya lontaran batu (pijar).\n3. Mewaspadai potensi awan panas, guguran lava, dan lahar di sepanjang aliran sungai/lembah yang berhulu di puncak Gunung Api Semeru, terutama sepanjang Besuk Kobokan, Besuk Bang, Besuk Kembar, dan Besuk Sat serta potensi lahar pada sungai-sungai kecil yang merupakan anak sungai dari Besuk Kobokan.",
      "noticenumber": "202612131200",
      "tanggal": "2026-12-13"
    }
  },
  {
    "gunung_api": {
      "code": "IJE",
      "nama": "Gunung Ijen",
      "status": 1
    },
    "laporan_terakhir": {
      "rekomendasi": "1) Masyarakat dan pengunjung/wisatawan tidak turun dan mendekati dasar Kawah G. Ijen.\n\n2) Masyarakat dan pengunjung/wisatawan tidak bermalam/berkemah di kawasan kawah G. Ijen dalam radius 500 m.\n\n3) Masyarakat dan pengunjung/wisatawan mewaspadai potensi aliran gas CO2 di sepanjang Sungai Banyupait-Banyuputih\n\n4) Masyarakat dan pengunjung/wisatawan mewaspadai potensi gas beracun di sekitar kawah G. Ijen.",
      "noticenumber": "202612122400",
      "tanggal": "2026-12-12"
    }
  }
];

export const SNAPSHOT_POSTS: Record<string, { krb: number | null; krbVolcano: string | null; advisory: string | null; landslide: string | null }> = {
  "mar-p1": {
    "krb": 0,
    "krbVolcano": null,
    "advisory": null,
    "landslide": "Menengah"
  },
  "mar-p2": {
    "krb": 1,
    "krbVolcano": "MARAPI",
    "advisory": null,
    "landslide": "Rendah"
  },
  "mar-p3": {
    "krb": 2,
    "krbVolcano": "MARAPI",
    "advisory": null,
    "landslide": "Menengah"
  },
  "mar-p4": {
    "krb": 3,
    "krbVolcano": "MARAPI",
    "advisory": null,
    "landslide": "Tinggi"
  },
  "mar-p5": {
    "krb": 3,
    "krbVolcano": "MARAPI",
    "advisory": null,
    "landslide": "Rendah"
  },
  "rin-p1": {
    "krb": 0,
    "krbVolcano": null,
    "advisory": null,
    "landslide": "Sangat Rendah"
  },
  "rin-p2": {
    "krb": 1,
    "krbVolcano": "RINJANI",
    "advisory": null,
    "landslide": "Menengah"
  },
  "rin-p3": {
    "krb": 1,
    "krbVolcano": "RINJANI",
    "advisory": null,
    "landslide": "Menengah"
  },
  "rin-p4": {
    "krb": 2,
    "krbVolcano": "RINJANI",
    "advisory": null,
    "landslide": "Menengah"
  },
  "rin-p5": {
    "krb": 2,
    "krbVolcano": "RINJANI",
    "advisory": null,
    "landslide": "Menengah"
  },
  "smr-p1": {
    "krb": 0,
    "krbVolcano": null,
    "advisory": null,
    "landslide": "Rendah"
  },
  "smr-p2": {
    "krb": 0,
    "krbVolcano": null,
    "advisory": null,
    "landslide": "Menengah"
  },
  "smr-p3": {
    "krb": 1,
    "krbVolcano": "SEMERU",
    "advisory": null,
    "landslide": "Menengah"
  },
  "smr-p4": {
    "krb": 2,
    "krbVolcano": "SEMERU",
    "advisory": null,
    "landslide": "Menengah"
  },
  "smr-p5": {
    "krb": 3,
    "krbVolcano": "SEMERU",
    "advisory": null,
    "landslide": "Tinggi"
  },
  "ije-p1": {
    "krb": 2,
    "krbVolcano": "IJEN",
    "advisory": null,
    "landslide": "Rendah"
  },
  "ije-p2": {
    "krb": 3,
    "krbVolcano": "IJEN",
    "advisory": null,
    "landslide": "Menengah"
  },
  "ije-p3": {
    "krb": 3,
    "krbVolcano": "IJEN",
    "advisory": null,
    "landslide": "Tinggi"
  }
};
