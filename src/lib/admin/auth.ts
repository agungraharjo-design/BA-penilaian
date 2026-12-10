import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function verifySuperadmin(req: NextRequest) {
  const admin = createAdminClient()
  if (!admin) {
    return { error: NextResponse.json({ error: 'Server missing SUPABASE_SERVICE_ROLE_KEY' }, { status: 500 }) }
  }
  const authHeader = req.headers.get('authorization') || ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!token) {
    return { error: NextResponse.json({ error: 'Unauthorized: missing token' }, { status: 401 }) }
  }
  const { data: userData, error: userErr } = await admin.auth.getUser(token)
  if (userErr || !userData?.user) {
    return { error: NextResponse.json({ error: 'Unauthorized: invalid token' }, { status: 401 }) }
  }
  const { data: profile, error: profErr } = await admin
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', userData.user.id)
    .single()

  if (profErr || !profile || profile.role !== 'superadmin') {
    return { error: NextResponse.json({ error: 'Forbidden: superadmin access required' }, { status: 403 }) }
  }
  return { admin, user: userData.user, profile }
}

export type ModKey =
  | 's1_sempro'
  | 's1_sidang'
  | 's2_proposal'
  | 's2_hasil'
  | 's2_sidang'
  | 'pbl1'
  | 'pbl2'
  | 'pbl3'

export interface AssessorSlotDef {
  key: string
  label: string
  required: boolean
}

export interface ModuleMetaDef {
  key: ModKey
  label: string
  route: string
  source: 'pbl_groups' | 's2_sessions'
  type: 'individual' | 'group'
  blueprint?: string
  examType?: 'proposal' | 'hasil' | 'sidang'
  rubricVersion?: string
  codeHint: string
  note: string
  assessors: AssessorSlotDef[]
  pdfTabs: string[]
  csvCols: string[]
}

export const MODULE_META: Record<ModKey, ModuleMetaDef> = {
  s1_sempro: {
    key: 's1_sempro',
    label: 'S1 Seminar Proposal Skripsi',
    route: '/seminar-proposal/session',
    source: 'pbl_groups',
    type: 'individual',
    blueprint: 'sp-rps-v1',
    codeHint: 'SP-23',
    note: 'Halaman tujuan: /seminar-proposal/sessions • 1 Mahasiswa • 3 Penguji (Utama, Pendamping, Anggota/Pembimbing).',
    assessors: [
      { key: 'penguji_1', label: 'Penguji Utama (penguji_1)', required: true },
      { key: 'penguji_2', label: 'Penguji Pendamping (penguji_2)', required: true },
      { key: 'pembimbing_1', label: 'Anggota / Pembimbing (pembimbing_1)', required: true },
    ],
    pdfTabs: ['Berita Acara Seminar Proposal', 'Lembar Penilaian Penguji Utama', 'Lembar Penilaian Penguji Pendamping', 'Lembar Penilaian Anggota / Pembimbing', 'Rekapitulasi Nilai Seminar Proposal', 'Tangkapan Layar / Dokumentasi'],
    csvCols: ['kode_sesi', 'nim', 'nama_mahasiswa', 'peminatan', 'judul', 'hari_tanggal', 'tempat', 'penguji_utama_nama_gelar', 'penguji_pendamping_nama_gelar', 'pembimbing_nama_gelar'],
  },
  s1_sidang: {
    key: 's1_sidang',
    label: 'S1 Sidang Skripsi',
    route: '/session',
    source: 'pbl_groups',
    type: 'individual',
    blueprint: 'sidang-v1',
    codeHint: 'SIDANG-23',
    note: 'Halaman tujuan: /session • 1 Mahasiswa • 3 Penguji: Ketua, Anggota I, dan Anggota II / Pembimbing (otomatis terhubung ke pembimbing_1 & pembimbing_2).',
    assessors: [
      { key: 'penguji_1', label: 'Ketua Penguji (penguji_1)', required: true },
      { key: 'penguji_2', label: 'Anggota Penguji I (penguji_2)', required: true },
      { key: 'pembimbing_2', label: 'Anggota Penguji II / Dosen Pembimbing (auto-link pembimbing_1 & pembimbing_2)', required: true },
    ],
    pdfTabs: ['Berita Acara Sidang Skripsi', 'Lembar Penilaian Ketua Penguji', 'Lembar Penilaian Anggota Penguji I', 'Lembar Penilaian Anggota Penguji II (Pembimbing)', 'Rekapitulasi Nilai Sidang Skripsi'],
    csvCols: ['kode_sesi', 'nim', 'nama_mahasiswa', 'peminatan', 'judul', 'hari_tanggal', 'tempat', 'ketua_penguji_nama_gelar', 'anggota_1_nama_gelar', 'anggota_2_pembimbing_nama_gelar'],
  },
  s2_proposal: {
    key: 's2_proposal',
    label: 'S2 Seminar Proposal Tesis',
    route: '/s2/session',
    source: 's2_sessions',
    type: 'individual',
    examType: 'proposal',
    rubricVersion: 'proposal-v1',
    codeHint: 'S2-PROP-08',
    note: 'Halaman tujuan: /s2/sessions/proposal • Khusus Seminar Proposal S2 • 4 Penguji (Ketua + Anggota Penguji I–III).',
    assessors: [
      { key: 'ketua_penguji', label: 'Ketua Penguji (ketua_penguji)', required: true },
      { key: 'anggota_penguji_1', label: 'Anggota Penguji I (anggota_penguji_1)', required: true },
      { key: 'anggota_penguji_2', label: 'Anggota Penguji II (anggota_penguji_2)', required: true },
      { key: 'anggota_penguji_3', label: 'Anggota Penguji III (anggota_penguji_3)', required: true },
    ],
    pdfTabs: ['Berita Acara Seminar Proposal Tesis', 'Lembar Penilaian Ketua Penguji', 'Lembar Penilaian Anggota Penguji I', 'Lembar Penilaian Anggota Penguji II', 'Lembar Penilaian Anggota Penguji III', 'Rekapitulasi Nilai S2', 'Daftar Hadir Penguji'],
    csvCols: ['nim', 'nama_mahasiswa', 'judul_tesis', 'hari_tanggal', 'tempat', 'ketua_penguji_nama_gelar', 'anggota_1_nama_gelar', 'anggota_2_nama_gelar', 'anggota_3_nama_gelar'],
  },
  s2_hasil: {
    key: 's2_hasil',
    label: 'S2 Seminar Hasil Tesis',
    route: '/s2/session',
    source: 's2_sessions',
    type: 'individual',
    examType: 'hasil',
    rubricVersion: 'hasil-v1',
    codeHint: 'S2-HSL-04',
    note: 'Halaman tujuan: /s2/sessions/hasil • Khusus Seminar Hasil S2 (rubrik hasil-v1) • 4 Penguji.',
    assessors: [
      { key: 'ketua_penguji', label: 'Ketua Penguji (ketua_penguji)', required: true },
      { key: 'anggota_penguji_1', label: 'Anggota Penguji I (anggota_penguji_1)', required: true },
      { key: 'anggota_penguji_2', label: 'Anggota Penguji II (anggota_penguji_2)', required: true },
      { key: 'anggota_penguji_3', label: 'Anggota Penguji III (anggota_penguji_3)', required: true },
    ],
    pdfTabs: ['Berita Acara Seminar Hasil Tesis', 'Lembar Penilaian Ketua Penguji', 'Lembar Penilaian Anggota Penguji I', 'Lembar Penilaian Anggota Penguji II', 'Lembar Penilaian Anggota Penguji III', 'Rekapitulasi Nilai S2', 'Daftar Hadir Penguji'],
    csvCols: ['nim', 'nama_mahasiswa', 'judul_tesis', 'hari_tanggal', 'tempat', 'ketua_penguji_nama_gelar', 'anggota_1_nama_gelar', 'anggota_2_nama_gelar', 'anggota_3_nama_gelar'],
  },
  s2_sidang: {
    key: 's2_sidang',
    label: 'S2 Sidang Tesis',
    route: '/s2/session',
    source: 's2_sessions',
    type: 'individual',
    examType: 'sidang',
    rubricVersion: 'sidang-v1',
    codeHint: 'S2-SDG-02',
    note: 'Halaman tujuan: /s2/sessions/sidang • Khusus Sidang Tesis Akhir S2 (rubrik sidang-v1) • 4 Penguji.',
    assessors: [
      { key: 'ketua_penguji', label: 'Ketua Penguji (ketua_penguji)', required: true },
      { key: 'anggota_penguji_1', label: 'Anggota Penguji I (anggota_penguji_1)', required: true },
      { key: 'anggota_penguji_2', label: 'Anggota Penguji II (anggota_penguji_2)', required: true },
      { key: 'anggota_penguji_3', label: 'Anggota Penguji III (anggota_penguji_3)', required: true },
    ],
    pdfTabs: ['Berita Acara Sidang Tesis', 'Lembar Penilaian Ketua Penguji', 'Lembar Penilaian Anggota Penguji I', 'Lembar Penilaian Anggota Penguji II', 'Lembar Penilaian Anggota Penguji III', 'Rekapitulasi Nilai S2', 'Daftar Hadir Penguji'],
    csvCols: ['nim', 'nama_mahasiswa', 'judul_tesis', 'hari_tanggal', 'tempat', 'ketua_penguji_nama_gelar', 'anggota_1_nama_gelar', 'anggota_2_nama_gelar', 'anggota_3_nama_gelar'],
  },
  pbl1: {
    key: 'pbl1',
    label: 'PBL 1 Kesmas',
    route: '/pbl/session',
    source: 'pbl_groups',
    type: 'group',
    blueprint: 'pbl1-rps-v1',
    codeHint: 'PBL1-15',
    note: 'Halaman tujuan: /pbl/sessions • Berbasis KELOMPOK • 2 Penguji (Penguji 1 & Penguji 2).',
    assessors: [
      { key: 'penguji_1', label: 'Penguji 1 (penguji_1)', required: true },
      { key: 'penguji_2', label: 'Penguji 2 (penguji_2)', required: true },
    ],
    pdfTabs: ['Berita Acara Seminar PBL 1', 'Form Penilaian Penguji 1', 'Form Penilaian Penguji 2', 'Form Penilaian Laporan Individu', 'Rekapitulasi Nilai PBL 1'],
    csvCols: ['kode_kelompok', 'lokasi_instansi', 'daftar_nim_nama_mahasiswa', 'hari_tanggal', 'tempat', 'penguji_1_nama_gelar', 'penguji_2_nama_gelar'],
  },
  pbl2: {
    key: 'pbl2',
    label: 'PBL 2 Kesmas',
    route: '/pbl2/session',
    source: 'pbl_groups',
    type: 'group',
    blueprint: 'pbl2-rps-v1',
    codeHint: 'PBL2-15',
    note: 'Halaman tujuan: /pbl2/sessions • Berbasis KELOMPOK • 2 Penguji (Penguji 1 & Penguji 2).',
    assessors: [
      { key: 'penguji_1', label: 'Penguji 1 (penguji_1)', required: true },
      { key: 'penguji_2', label: 'Penguji 2 (penguji_2)', required: true },
    ],
    pdfTabs: ['Berita Acara Seminar PBL 2', 'Form Penilaian Penguji 1', 'Form Penilaian Penguji 2', 'Form Penilaian Laporan Individu', 'Rekapitulasi Nilai PBL 2'],
    csvCols: ['kode_kelompok', 'lokasi_instansi', 'daftar_nim_nama_mahasiswa', 'hari_tanggal', 'tempat', 'penguji_1_nama_gelar', 'penguji_2_nama_gelar'],
  },
  pbl3: {
    key: 'pbl3',
    label: 'PBL 3 Kesmas',
    route: '/pbl3/session',
    source: 'pbl_groups',
    type: 'group',
    blueprint: 'pbl3-rps-v1',
    codeHint: 'PBL3-15',
    note: 'Halaman tujuan: /pbl3/sessions • Berbasis KELOMPOK • 1 Penguji Seminar + 1 Dosen Pembimbing.',
    assessors: [
      { key: 'penguji_1', label: 'Penguji Seminar (penguji_1)', required: true },
      { key: 'pembimbing_1', label: 'Dosen Pembimbing (pembimbing_1)', required: true },
    ],
    pdfTabs: ['Berita Acara Seminar PBL 3', 'Form Penguji Seminar (SP & SM)', 'Form Pembimbing (AKT & LAP)', 'Nilai Pembimbing Lapangan (PL 40%)', 'Daftar Hadir Dosen & Dokumentasi Foto', 'Rekapitulasi Nilai PBL 3'],
    csvCols: ['kode_kelompok', 'lokasi_instansi', 'daftar_nim_nama_mahasiswa', 'hari_tanggal', 'tempat', 'penguji_seminar_nama_gelar', 'dosen_pembimbing_nama_gelar'],
  },
}

export function scoreToGrade(score: number | null): string {
  if (score === null || Number.isNaN(score)) return '-'
  if (score >= 85) return 'A'
  if (score >= 80) return 'A-'
  if (score >= 75) return 'B+'
  if (score >= 70) return 'B'
  if (score >= 65) return 'B-'
  if (score >= 60) return 'C+'
  if (score >= 55) return 'C'
  if (score >= 40) return 'D'
  return 'E'
}

export function detectPblGroupModKey(code: string, bp: string | null): ModKey | null {
  const b = (bp || '').toLowerCase()
  const c = (code || '').toUpperCase()
  if (b === 'sidang-v1' || c.startsWith('SIDANG-')) return 's1_sidang'
  if (b === 'sp-rps-v1' || c.startsWith('SP-')) return 's1_sempro'
  if (b === 'pbl1-rps-v1' || c.startsWith('PBL1-')) return 'pbl1'
  if (b === 'pbl2-rps-v1' || c.startsWith('PBL2-')) return 'pbl2'
  if (b === 'pbl3-rps-v1' || c.startsWith('PBL3-')) return 'pbl3'
  return null
}
