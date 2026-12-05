// S2 scoring bands - "Petunjuk Penilaian" sheet of the three S2 forms
// (Form Penilaian {Proposal,Hasil,Sidang} Tesis.xlsx; the sheet is identical in
// all three). Every parameter is scored in one of four bands, each described by
// how many of the parameter's criteria are met:
//
//   3.76 - 4     Memenuhi <semua> Kriteria
//   3.6  - 3.75  Memenuhi <sebagian besar> Kriteria
//   2.76 - 3.5   Memenuhi <sebagian> Kriteria
//   2.75         Tidak Memenuhi Kriteria
//
// The scoring dialog (same pattern as S1 Sidang Skripsi) offers the bands as
// radio options and stores the top value of the band picked; the examiner can
// then type a finer score inside the range.
//
// The "Memenuhi N Kriteria" wording depends only on how many criteria the
// parameter lists, so it is derived from that count with the sheet's own
// patterns (the 2, 3, 5 and 8-criteria rows are verbatim). The sheet was never
// updated for the 10-parameter Hasil/Sidang forms - Abstrak, Hasil Penelitian
// dan Pembahasan and Penutup have no row, and Lampiran / Daftar Pustaka /
// Presentasi dan Responsi quote another number of criteria than the form
// lists - so the 4, 6 and 7-criteria wordings follow the Petunjuk sheet of the
// S1 form (Form Penilaian Sidang Skripsi), which has the same 10-parameter
// layout.

import type { S2Criterion } from './rubric-proposal';

export interface S2Band {
  /** Score stored when the band is picked: the top of its range */
  value: number;
  /** SKOR NILAI column of the sheet */
  range: string;
}

// Highest band first, in sheet order.
export const S2_BANDS: S2Band[] = [
  { value: 4, range: '3.76 - 4' },
  { value: 3.75, range: '3.6 - 3.75' },
  { value: 3.5, range: '2.76 - 3.5' },
  { value: 2.75, range: '2.75' },
];

// Standar/Kriteria wording of the four bands, by the number of criteria the
// parameter lists on its form row.
const BAND_LABELS_BY_COUNT: Record<number, [string, string, string, string]> = {
  2: ['Memenuhi 2 Kriteria', 'Memenuhi 2 Kriteria namun Tidak Sempurna', 'Memenuhi 1 Kriteria', 'Tidak Memenuhi Kriteria'],
  3: ['Memenuhi 3 Kriteria', 'Memenuhi 2 Kriteria', 'Memenuhi 1 Kriteria', 'Tidak Memenuhi Kriteria'],
  4: ['Memenuhi 4 Kriteria', 'Memenuhi 3 Kriteria', 'Memenuhi 2 Kriteria', 'Memenuhi 1 Kriteria'],
  5: ['Memenuhi 5 Kriteria', 'Memenuhi 3-4 Kriteria', 'Memenuhi 2 Kriteria', 'Memenuhi 1 Kriteria'],
  6: ['Memenuhi 6 Kriteria', 'Memenuhi 4-5 Kriteria', 'Memenuhi 2-3 Kriteria', 'Memenuhi 1 Kriteria'],
  7: ['Memenuhi 7 Kriteria', 'Memenuhi 5-6 Kriteria', 'Memenuhi 3-4 Kriteria', 'Memenuhi 1-2 Kriteria'],
  8: ['Memenuhi 8 Kriteria', 'Memenuhi 5-7 Kriteria', 'Memenuhi 3-4 Kriteria', 'Memenuhi 1-2 Kriteria'],
};

export interface S2BandLevel extends S2Band {
  /** Standar/Kriteria text of the sheet */
  label: string;
}

/** The four scoring options of a rubric parameter. */
export function getS2BandLevels(criterion: S2Criterion): S2BandLevel[] {
  const labels = BAND_LABELS_BY_COUNT[criterion.details.length];
  return S2_BANDS.map((band, i) => ({ ...band, label: labels?.[i] ?? '' }));
}

/** Band a score falls in (index into S2_BANDS); null below the lowest band. */
export function s2BandIndex(score: number): number | null {
  if (score >= 3.76) return 0;
  if (score >= 3.6) return 1;
  if (score >= 2.76) return 2;
  if (score >= 2.75) return 3;
  return null;
}
