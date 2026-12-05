// S2 Rubric Constants - Seminar Hasil Tesis V1 & Sidang Tesis V1
// Based on Form Penilaian Hasil Tesis.xlsx and Form Penilaian Sidang Tesis.xlsx
// (folder "S2 KESMAS/Tesis").
//
// Each workbook holds four examiner sheets (Form Nilai Ketua Penguji, Anggota
// Penguji 1-3) that all carry the same rubric, and a "Rekap nilai penguji"
// sheet. Both workbooks currently carry the same 10 parameters and weights;
// they are transcribed separately so either form can evolve on its own.
//
// Detail wording follows the form (letter prefixes a./b./c. removed, as in the
// proposal rubric; the app renders details as its own list).
//
// Eight details per form differ from the workbook on purpose: its sheets still
// carry wording copied from the proposal form for work that is already done at
// these stages ("Proposal tesis", "rancangan ...", "Menyiapkan ...", "laporan /
// materi proposal penelitian"). They were corrected for the app (2026-12-05);
// the proposal form itself is unaffected.

import type { S2Criterion } from './rubric-proposal';

export const S2_HASIL_RUBRIC_V1: S2Criterion[] = [
  {
    code: 'abstrak',
    label: 'Abstrak',
    bobot: 6,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menggunakan format abstrak sesuai dengan format universitas',
      'Meringkas latar belakang penelitian',
      'Meringkas metode penelitian yang digunakan',
      'Menyampaikan ringkasan hasil dan pembahasan',
      'Menyampaikan ringkasan kesimpulan dan rekomendasi/saran penelitian',
    ],
  },
  {
    code: 'tema_judul',
    label: 'Tema dan Judul',
    bobot: 8,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Tema penelitian terbaru dan relevan dengan bidang ilmu',
      'Mencantumkan variabel-variabel serta waktu, tempat, dan subjek penelitian',
    ],
  },
  {
    code: 'pendahuluan',
    label: 'Pendahuluan',
    bobot: 8,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Merumuskan latar belakang dan masalah penelitian',
      'Menentukan tujuan dan manfaat penelitian',
    ],
  },
  {
    code: 'tinjauan_pustaka',
    label: 'Tinjauan Pustaka',
    bobot: 10,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menelusuri kepustakaan yang relevan dengan judul, bersumber dari buku, jurnal terakreditasi nasional dan internasional',
      'Menyajikan kerangka teori yang komprehensif',
      'Menyusun daftar studi literatur atau penelitian terdahulu',
    ],
  },
  {
    code: 'metode_penelitian',
    label: 'Metode Penelitian',
    bobot: 15,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Merumuskan desain penelitian sesuai dengan pertanyaan penelitian',
      'Menyusun prosedur pengambilan sampel (pemilihan populasi, kriteria sampel, pemilihan sampel)',
      'Menyusun prosedur pengumpulan data (perizinan, lokasi)',
      'Menyusun dan mengembangkan instrument penelitian',
      'Menyusun Definisi Operasional penelitian',
      'Menyajikan perangkat dan cara analisis data',
      'Menyajikan kerangka konsep dan hipotesis',
      'Menjelaskan prinsip etik dalam proses penelitian',
    ],
  },
  {
    code: 'hasil_penelitian_pembahasan',
    label: 'Hasil Penelitian dan Pembahasan',
    bobot: 20,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menjelaskan hasil penelitian dengan sistematis (sesuai dengan tujuan penelitian)',
      'Menyajikan data hasil penelitian dan interpretasi data dengan jelas dan informatif',
      'Membahas temuan utama penelitian berdasarkan literatur dan penelitian terdahulu, baik yang sejalan maupun yang tidak sejalan dengan hasil penelitian',
    ],
  },
  {
    code: 'penutup',
    label: 'Penutup',
    bobot: 8,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Merumuskan kesimpulan sesuai dengan hasil penelitian',
      'Menyusun saran teoritis dan aplikatif sesuai dengan hasil penelitian yang berimplikasi pada bidang keilmuan',
    ],
  },
  {
    code: 'daftar_pustaka',
    label: 'Daftar Pustaka',
    bobot: 5,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menyajikan daftar pustaka yang digunakan mengikuti format universitas',
      'Melengkapi sumber pustaka dengan proses akses internet yang digunakan',
      'Menggunakan aplikasi pengelolaan daftar pustaka',
      'Bersumber dari buku, jurnal terakreditasi nasional dan internasional tahun kepustakaan < 5 tahun terakhir',
    ],
  },
  {
    code: 'lampiran',
    label: 'Lampiran',
    bobot: 5,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Melampirkan linimasa pengerjaan tesis (time schedule)',
      'Melampirkan instrumen penelitian',
      'Melampirkan surat lolos kaji etik',
      'Melampirkan dokumen perizinan',
      'Melampirkan dokumentasi foto pelaksanaan penelitian',
      'Melampirkan output analisis data (jika ada)',
    ],
  },
  {
    code: 'presentasi_responsi',
    label: 'Presentasi dan Responsi',
    bobot: 15,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menyajikan laporan hasil penelitian dalam waktu 10—15 menit',
      'Menggunakan bahan tayang yang menarik dan informatif',
      'Melakukan presentasi dengan suara dan intonasi yang jelas',
      'Menggunakan bahasa yang baku/formal',
      'Menunjukkan sikap yang baik dalam melakukan presentasi dan merespons masukan',
      'Menunjukkan kemampuan argumentasi yang baik',
      'Menguasai materi hasil penelitian',
    ],
  },
];

// Sidang Tesis form (Form Penilaian Sidang Tesis.xlsx). Identical to the Hasil
// form today - kept as its own literal so the two forms can diverge later.
export const S2_SIDANG_RUBRIC_V1: S2Criterion[] = [
  {
    code: 'abstrak',
    label: 'Abstrak',
    bobot: 6,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menggunakan format abstrak sesuai dengan format universitas',
      'Meringkas latar belakang penelitian',
      'Meringkas metode penelitian yang digunakan',
      'Menyampaikan ringkasan hasil dan pembahasan',
      'Menyampaikan ringkasan kesimpulan dan rekomendasi/saran penelitian',
    ],
  },
  {
    code: 'tema_judul',
    label: 'Tema dan Judul',
    bobot: 8,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Tema penelitian terbaru dan relevan dengan bidang ilmu',
      'Mencantumkan variabel-variabel serta waktu, tempat, dan subjek penelitian',
    ],
  },
  {
    code: 'pendahuluan',
    label: 'Pendahuluan',
    bobot: 8,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Merumuskan latar belakang dan masalah penelitian',
      'Menentukan tujuan dan manfaat penelitian',
    ],
  },
  {
    code: 'tinjauan_pustaka',
    label: 'Tinjauan Pustaka',
    bobot: 10,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menelusuri kepustakaan yang relevan dengan judul, bersumber dari buku, jurnal terakreditasi nasional dan internasional',
      'Menyajikan kerangka teori yang komprehensif',
      'Menyusun daftar studi literatur atau penelitian terdahulu',
    ],
  },
  {
    code: 'metode_penelitian',
    label: 'Metode Penelitian',
    bobot: 15,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Merumuskan desain penelitian sesuai dengan pertanyaan penelitian',
      'Menyusun prosedur pengambilan sampel (pemilihan populasi, kriteria sampel, pemilihan sampel)',
      'Menyusun prosedur pengumpulan data (perizinan, lokasi)',
      'Menyusun dan mengembangkan instrument penelitian',
      'Menyusun Definisi Operasional penelitian',
      'Menyajikan perangkat dan cara analisis data',
      'Menyajikan kerangka konsep dan hipotesis',
      'Menjelaskan prinsip etik dalam proses penelitian',
    ],
  },
  {
    code: 'hasil_penelitian_pembahasan',
    label: 'Hasil Penelitian dan Pembahasan',
    bobot: 20,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menjelaskan hasil penelitian dengan sistematis (sesuai dengan tujuan penelitian)',
      'Menyajikan data hasil penelitian dan interpretasi data dengan jelas dan informatif',
      'Membahas temuan utama penelitian berdasarkan literatur dan penelitian terdahulu, baik yang sejalan maupun yang tidak sejalan dengan hasil penelitian',
    ],
  },
  {
    code: 'penutup',
    label: 'Penutup',
    bobot: 8,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Merumuskan kesimpulan sesuai dengan hasil penelitian',
      'Menyusun saran teoritis dan aplikatif sesuai dengan hasil penelitian yang berimplikasi pada bidang keilmuan',
    ],
  },
  {
    code: 'daftar_pustaka',
    label: 'Daftar Pustaka',
    bobot: 5,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menyajikan daftar pustaka yang digunakan mengikuti format universitas',
      'Melengkapi sumber pustaka dengan proses akses internet yang digunakan',
      'Menggunakan aplikasi pengelolaan daftar pustaka',
      'Bersumber dari buku, jurnal terakreditasi nasional dan internasional tahun kepustakaan < 5 tahun terakhir',
    ],
  },
  {
    code: 'lampiran',
    label: 'Lampiran',
    bobot: 5,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Melampirkan linimasa pengerjaan tesis (time schedule)',
      'Melampirkan instrumen penelitian',
      'Melampirkan surat lolos kaji etik',
      'Melampirkan dokumen perizinan',
      'Melampirkan dokumentasi foto pelaksanaan penelitian',
      'Melampirkan output analisis data (jika ada)',
    ],
  },
  {
    code: 'presentasi_responsi',
    label: 'Presentasi dan Responsi',
    bobot: 15,
    maxScore: 4,
    minScore: 1,
    step: 0.01,
    details: [
      'Menyajikan laporan hasil seminar tesis dalam waktu 10—15 menit',
      'Menggunakan bahan tayang yang menarik dan informatif',
      'Melakukan presentasi dengan suara dan intonasi yang jelas',
      'Menggunakan bahasa yang baku/formal',
      'Menunjukkan sikap yang baik dalam melakukan presentasi dan merespons masukan',
      'Menunjukkan kemampuan argumentasi yang baik',
      'Menguasai materi hasil seminar tesis',
    ],
  },
];
