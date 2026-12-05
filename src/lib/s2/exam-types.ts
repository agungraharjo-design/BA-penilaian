// S2 exam-type configuration
// One place for everything that differs between the three S2 examinations
// (Seminar Proposal Tesis, Seminar Hasil Tesis, Sidang Tesis): rubric version,
// document titles and the Berita Acara wording. Navigation, layout and scoring
// are shared by all three.
//
// Sources:
// - rubrics        : Form Penilaian {Proposal,Hasil,Sidang} Tesis.xlsx (rubric-hasil-sidang.ts)
// - report wording : Dokumen Laporan Sempro, Hasil, Sidang Tesis.docx
//                    (Sidang has no "Laporan" template in that document, so it
//                    mirrors the Hasil report with Sidang wording)

import type { S2ExamType, S2ProposalDecision } from '@/types/s2';
import { S2_EXAM_TYPE_LABELS } from '@/types/s2';
import { S2_RUBRICS } from './rubric-proposal';
import type { S2Criterion } from './rubric-proposal';

type S2Decision = Exclude<S2ProposalDecision, null>;

export interface S2ExamTypeConfig {
  examType: S2ExamType;
  /** Menu / heading label, e.g. "Seminar Hasil Tesis" */
  label: string;
  /** rubric_version written when a session of this type is created */
  defaultRubricVersion: string;
  /** Form header: "Formulir Penilaian …" */
  formTitle: string;
  /** Berita Acara header: "Laporan …" */
  reportTitle: string;
  /** Berita Acara opening line, after the date: "telah dilaksanakan … bagi mahasiswa" */
  reportIntro: string;
  /** Keputusan options (stored decision codes are shared by all exam types) */
  decisionLabels: Record<S2Decision, string>;
  /** Berita Acara closing paragraph */
  reportClosing: string;
  rekapTitle: string;
  /** Preview & PDF page holding the penguji + peserta attendance lists */
  hadirTitle: string;
  hadirPengujiTitle: string;
  hadirPesertaTitle: string;
  /** Attendance list for students attending as audience - its own document */
  hadirAudiensTitle: string;
  /** Thesis title label on the "Buat Sesi" form */
  thesisLabel: string;
}

export const S2_EXAM_TYPE_CONFIGS: Record<S2ExamType, S2ExamTypeConfig> = {
  proposal: {
    examType: 'proposal',
    label: S2_EXAM_TYPE_LABELS.proposal,
    defaultRubricVersion: 'proposal-v1',
    formTitle: 'Formulir Penilaian Seminar Proposal Tesis',
    reportTitle: 'Laporan Seminar Proposal Tesis',
    reportIntro: 'telah dilaksanakan Seminar Proposal Tesis bagi mahasiswa',
    decisionLabels: {
      lulus_dengan_perbaikan: 'Proposal tesis dilanjutkan dengan perbaikan',
      tidak_lulus_mengulang: 'Proposal tesis tidak diluluskan / Mengulang sidang',
    },
    reportClosing:
      'Demikian laporan seminar proposal tesis ini dibuat sebagai laporan selama seminar berlangsung untuk diketahui dan dipergunakan sebagaimana mestinya.',
    rekapTitle: 'Rekapitulasi Nilai Seminar Proposal Tesis',
    hadirTitle: 'Daftar Hadir Seminar Proposal Tesis',
    hadirPengujiTitle: 'Daftar Hadir Penguji Seminar Proposal Tesis',
    hadirPesertaTitle: 'Daftar Hadir Peserta Seminar Proposal Tesis',
    hadirAudiensTitle: 'Daftar Hadir Mahasiswa Sebagai Audiens Seminar Proposal Tesis',
    thesisLabel: 'Judul Proposal Tesis',
  },
  hasil: {
    examType: 'hasil',
    label: S2_EXAM_TYPE_LABELS.hasil,
    defaultRubricVersion: 'hasil-v1',
    formTitle: 'Formulir Penilaian Seminar Hasil Tesis',
    reportTitle: 'Laporan Seminar Hasil Tesis',
    reportIntro: 'telah dilaksanakan Seminar Hasil Tesis bagi mahasiswa',
    decisionLabels: {
      lulus_dengan_perbaikan: 'Tesis dilanjutkan dengan perbaikan',
      tidak_lulus_mengulang: 'Tesis tidak diluluskan / Mengulang Sidang Hasil',
    },
    reportClosing:
      'Demikian laporan seminar hasil tesis ini dibuat sebagai laporan selama seminar berlangsung untuk diketahui dan dipergunakan sebagaimana mestinya.',
    rekapTitle: 'Rekapitulasi Nilai Seminar Hasil Tesis',
    hadirTitle: 'Daftar Hadir Seminar Hasil Tesis',
    hadirPengujiTitle: 'Daftar Hadir Penguji Seminar Hasil Tesis',
    hadirPesertaTitle: 'Daftar Hadir Peserta Seminar Hasil Tesis',
    hadirAudiensTitle: 'Daftar Hadir Mahasiswa Sebagai Audiens Seminar Hasil Tesis',
    thesisLabel: 'Judul Tesis',
  },
  sidang: {
    examType: 'sidang',
    label: S2_EXAM_TYPE_LABELS.sidang,
    defaultRubricVersion: 'sidang-v1',
    formTitle: 'Formulir Penilaian Sidang Tesis',
    reportTitle: 'Laporan Sidang Tesis',
    reportIntro: 'telah dilaksanakan Sidang Tesis bagi mahasiswa',
    decisionLabels: {
      lulus_dengan_perbaikan: 'Tesis diluluskan dengan perbaikan',
      tidak_lulus_mengulang: 'Tesis tidak diluluskan / Mengulang Sidang Tesis',
    },
    reportClosing:
      'Demikian laporan sidang tesis ini dibuat sebagai laporan selama sidang berlangsung untuk diketahui dan dipergunakan sebagaimana mestinya.',
    rekapTitle: 'Rekapitulasi Nilai Sidang Tesis',
    hadirTitle: 'Daftar Hadir Sidang Tesis',
    hadirPengujiTitle: 'Daftar Hadir Penguji Sidang Tesis',
    hadirPesertaTitle: 'Daftar Hadir Peserta Sidang Tesis',
    hadirAudiensTitle: 'Daftar Hadir Mahasiswa Sebagai Audiens Sidang Tesis',
    thesisLabel: 'Judul Tesis',
  },
};

// Selector-menu order
export const S2_EXAM_TYPE_ORDER: S2ExamType[] = ['proposal', 'hasil', 'sidang'];

export function isS2ExamType(value: string | null | undefined): value is S2ExamType {
  return !!value && value in S2_EXAM_TYPE_CONFIGS;
}

/** Config for an exam type; unknown/missing values fall back to the proposal config. */
export function getS2ExamTypeConfig(examType: string | null | undefined): S2ExamTypeConfig {
  return isS2ExamType(examType) ? S2_EXAM_TYPE_CONFIGS[examType] : S2_EXAM_TYPE_CONFIGS.proposal;
}

/**
 * Rubric of a session: looked up by its stored rubric_version, else by the
 * default of its exam type. Unknown values fall back to proposal-v1.
 */
export function getS2Rubric(
  rubricVersion?: string | null,
  examType?: string | null
): S2Criterion[] {
  if (rubricVersion && S2_RUBRICS[rubricVersion]) return S2_RUBRICS[rubricVersion].criteria;
  return S2_RUBRICS[getS2ExamTypeConfig(examType).defaultRubricVersion].criteria;
}

// Examiner roles in the order the forms use: Ketua Penguji, Anggota Penguji 1-3
export const S2_EXAMINER_ROLE_ORDER: Record<string, number> = {
  ketua_penguji: 0,
  anggota_penguji_1: 1,
  anggota_penguji_2: 2,
  anggota_penguji_3: 3,
};

/**
 * Examiners in form order. s2_session_people rows are not guaranteed to come
 * back in role order, and the forms number them Ketua Penguji first - this also
 * keeps the rekap columns I-IV aligned with the same order.
 */
export function sortS2Examiners<T extends { role: string }>(people: T[]): T[] {
  return [...people].sort(
    (a, b) => (S2_EXAMINER_ROLE_ORDER[a.role] ?? 99) - (S2_EXAMINER_ROLE_ORDER[b.role] ?? 99)
  );
}
