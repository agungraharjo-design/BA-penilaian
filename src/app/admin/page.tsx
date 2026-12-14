'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { useAuth } from '@/app/components/AuthProvider'
import { createClient } from '@/lib/supabase/client'
import { MODULE_META, type ModKey } from '@/lib/admin/auth'

interface ProfileRow {
  id: string
  email: string
  full_name: string
  role: 'dosen' | 'mahasiswa' | 'superadmin'
  created_at?: string
}

interface AssessorItem {
  id: string
  roleKey: string
  role: string
  nama: string
  nip: string
  scored: boolean
  signed: boolean
  score: number | null
}

interface SessionItem {
  id: string
  source: 'pbl_groups' | 's2_sessions'
  modKey: ModKey
  code: string
  student: string
  nim: string
  judul: string
  peminatan: string
  examDate: string
  tanggal: string
  venue: string
  semester: string
  sessionStatus: string
  archived: boolean
  decision: string
  hasKoordinatorSig: boolean
  assessors: AssessorItem[]
  finalScore: number | null
  grade: string
  complete: boolean
}

interface PdfBundleSession {
  id: string
  modKey: ModKey
  moduleLabel: string
  code: string
  student: string
  nim: string
  members: Array<{ nim: string; name: string }>
  peminatan: string
  judul: string
  semester: string
  academicYear: string
  hariTanggal: string
  waktu: string
  venue: string
  decision: string
  reportNotes: string
  koordinator: string
  nipKoordinator: string
  koordinatorSig: string | null
  assessors: Array<{
    roleKey: string
    roleLabel: string
    displayName: string
    nip: string
    signaturePath: string | null
    rows: Array<{ no: number; name: string; bobot: string; level: number | null; points: number | null; note: string }>
    total: number | null
  }>
  finalScore: number | null
  grade: string
}

type TabKey = 'monitoring' | 'add-session' | 'rekap' | 'users' | 'archive' | 'audit'

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700 border-gray-300',
  scheduled: 'bg-sky-100 text-sky-800 border-sky-300',
  in_progress: 'bg-amber-100 text-amber-800 border-amber-300',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  cancelled: 'bg-rose-100 text-rose-800 border-rose-300',
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
}

function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQ = !inQ
      }
    } else if (ch === ',' && !inQ) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

export default function SuperadminDashboardPage() {
  const { isSuperadmin, profile, loading: authLoading } = useAuth()
  const supabase = useMemo(() => createClient(), [])

  const [activeTab, setActiveTab] = useState<TabKey>('monitoring')
  const [loading, setLoading] = useState(true)
  const [profiles, setProfiles] = useState<ProfileRow[]>([])
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [health, setHealth] = useState<{
    missingNips: Array<{ nama: string; count: number }>
    unsignedWithScores: Array<{ id: string; code: string; student: string; modKey: ModKey }>
  }>({ missingNips: [], unsignedWithScores: [] })
  const [toastMsg, setToastMsg] = useState('')

  // Filters
  const [monMod, setMonMod] = useState<string>('ALL')
  const [monStatus, setMonStatus] = useState<string>('ALL')
  const [monSearch, setMonSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  // Rekap selection
  const [rekapMod, setRekapMod] = useState<string>('ALL')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Add Single Session form
  const [newMod, setNewMod] = useState<ModKey>('s1_sidang')
  const [newCode, setNewCode] = useState('')
  const [newStudent, setNewStudent] = useState('')
  const [newNim, setNewNim] = useState('')
  const [newPeminatan, setNewPeminatan] = useState('')
  const [newJudul, setNewJudul] = useState('')
  const [newMembersText, setNewMembersText] = useState('')
  const [newExamDate, setNewExamDate] = useState('')
  const [newTanggal, setNewTanggal] = useState('')
  const [newVenue, setNewVenue] = useState('')
  const [newAssessors, setNewAssessors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  // Bulk Import CSV
  const [bulkMod, setBulkMod] = useState<ModKey>('s1_sidang')
  const [bulkCsvText, setBulkCsvText] = useState('')
  const [bulkAddOnly, setBulkAddOnly] = useState(true)
  const [bulkPreview, setBulkPreview] = useState<Array<{
    code: string
    nim: string
    student: string
    peminatan: string
    judul: string
    tanggal: string
    venue: string
    membersText: string
    assessors: Record<string, string>
    unmatchedSlots: string[]
  }>>([])

  // Modals
  const [swapSession, setSwapSession] = useState<SessionItem | null>(null)
  const [swapExamDate, setSwapExamDate] = useState('')
  const [swapDate, setSwapDate] = useState('')
  const [swapVenue, setSwapVenue] = useState('')
  const [swapAssessors, setSwapAssessors] = useState<Array<{ id: string; roleKey: string; role: string; nama: string; scored: boolean; score: number | null }>>([])

  const [deleteTarget, setDeleteTarget] = useState<SessionItem | null>(null)
  const [deleteConfirmCode, setDeleteConfirmCode] = useState('')
  const [deleteError, setDeleteError] = useState('')

  const [addUserOpen, setAddUserOpen] = useState(false)
  const [newUserNama, setNewUserNama] = useState('')
  const [newUserEmail, setNewUserEmail] = useState('')
  const [newUserRole, setNewUserRole] = useState<'dosen' | 'superadmin'>('dosen')
  const [newUserPassword, setNewUserPassword] = useState('sidangskripsi2026')

  // PDF Bundle Modal
  const [pdfLoading, setPdfLoading] = useState(false)
  const [pdfBundles, setPdfBundles] = useState<PdfBundleSession[] | null>(null)

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg((cur) => (cur === msg ? '' : cur)), 4000)
  }, [])

  const apiFetch = useCallback(async (url: string, init?: RequestInit) => {
    const { data } = await supabase.auth.getSession()
    const token = data?.session?.access_token
    const res = await fetch(url, {
      cache: 'no-store',
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers || {}),
      },
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`)
    return json
  }, [supabase])

  const loadOverview = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiFetch(`/api/admin/overview?_t=${Date.now()}`)
      setProfiles(data.profiles || [])
      setSessions(data.sessions || [])
      setHealth(data.health || { missingNips: [], unsignedWithScores: [] })
    } catch (err: unknown) {
      toast('Gagal memuat data: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setLoading(false)
    }
  }, [apiFetch, toast])

  useEffect(() => {
    if (!authLoading && isSuperadmin) {
      loadOverview()
    }
  }, [authLoading, isSuperadmin, loadOverview])

  const activeSessions = useMemo(() => sessions.filter((s) => !s.archived), [sessions])
  const archivedSessions = useMemo(() => sessions.filter((s) => s.archived), [sessions])

  const filteredMonitoring = useMemo(() => {
    const q = monSearch.trim().toLowerCase()
    return sessions.filter((s) => {
      if (!showArchived && s.archived) return false
      if (monMod !== 'ALL' && s.modKey !== monMod) return false
      const allDone = s.assessors.length > 0 && s.assessors.every((a) => a.scored && a.signed)
      if (monStatus === 'PENDING' && allDone) return false
      if (monStatus === 'COMPLETE' && !allDone) return false
      if (monStatus.startsWith('status:') && s.sessionStatus !== monStatus.split(':')[1]) return false
      if (q) {
        const hay = `${MODULE_META[s.modKey].label} ${s.code} ${s.student} ${s.nim} ${s.assessors.map((a) => a.nama).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [sessions, showArchived, monMod, monStatus, monSearch])

  const filteredRekap = useMemo(() => {
    return sessions.filter((s) => !s.archived && (rekapMod === 'ALL' || s.modKey === rekapMod))
  }, [sessions, rekapMod])

  const bkdRows = useMemo(() => {
    const counts = new Map<string, { s1: number; s2: number; pbl: number; total: number }>()
    for (const s of activeSessions) {
      for (const a of s.assessors) {
        if (!a.nama || a.nama === '-') continue
        const cur = counts.get(a.nama) || { s1: 0, s2: 0, pbl: 0, total: 0 }
        if (s.modKey.startsWith('s1_')) cur.s1++
        else if (s.modKey.startsWith('s2_')) cur.s2++
        else cur.pbl++
        cur.total++
        counts.set(a.nama, cur)
      }
    }
    return Array.from(counts.entries())
      .map(([nama, c]) => ({ nama, ...c }))
      .sort((a, b) => b.total - a.total)
  }, [activeSessions])

  // Handlers
  async function handleStatusChange(s: SessionItem, nextStatus: string) {
    try {
      await apiFetch('/api/admin/sessions', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'status', id: s.id, source: s.source, status: nextStatus }),
      })
      setSessions((prev) => prev.map((x) => (x.id === s.id ? { ...x, sessionStatus: nextStatus } : x)))
      toast(`Status ${s.code} diubah menjadi ${nextStatus.toUpperCase()}`)
    } catch (e: unknown) {
      toast('Gagal ubah status: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  async function handleToggleArchive(s: SessionItem) {
    try {
      const nextArch = !s.archived
      await apiFetch('/api/admin/sessions', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'archive', id: s.id, source: s.source, archived: nextArch }),
      })
      setSessions((prev) => prev.map((x) => (x.id === s.id ? { ...x, archived: nextArch } : x)))
      toast(nextArch ? `Sesi ${s.code} dipindahkan ke tab "5. Arsip".` : `Sesi ${s.code} dipulihkan ke daftar aktif.`)
    } catch (e: unknown) {
      toast('Gagal arsip: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  async function handleArchiveCompleted() {
    try {
      const res = await apiFetch('/api/admin/sessions', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'archive_completed' }),
      })
      toast(`${res.archivedCount || 0} sesi berstatus Completed berhasil diarsipkan.`)
      await loadOverview()
    } catch (e: unknown) {
      toast('Gagal arsip massal: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  async function handleSaveSwap() {
    if (!swapSession) return
    setSubmitting(true)
    try {
      await apiFetch('/api/admin/sessions', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'swap_assessors',
          id: swapSession.id,
          source: swapSession.source,
          examDate: swapExamDate,
          tanggal: swapDate,
          venue: swapVenue,
          assessors: swapAssessors.map((a) => ({ id: a.id || undefined, roleKey: a.roleKey, nama: a.nama })),
        }),
      })
      setSwapSession(null)
      toast(`Penguji & jadwal sesi ${swapSession.code} berhasil diperbarui!`)
      await loadOverview()
    } catch (e: unknown) {
      toast('Gagal simpan perubahan: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleteError('')
    if (deleteConfirmCode.trim().toUpperCase() !== deleteTarget.code.toUpperCase()) {
      const msg = `Kode sesi tidak cocok! Ketik: ${deleteTarget.code}`
      setDeleteError(msg)
      toast(msg)
      return
    }
    setSubmitting(true)
    try {
      const qs = new URLSearchParams({ id: deleteTarget.id, source: deleteTarget.source }).toString()
      await apiFetch(`/api/admin/sessions?${qs}`, {
        method: 'DELETE',
      })
      toast(`Sesi ${deleteTarget.code} berhasil dihapus.`)
      setDeleteTarget(null)
      setDeleteConfirmCode('')
      setDeleteError('')
      await loadOverview()
    } catch (e: unknown) {
      const msg = 'Gagal hapus sesi: ' + (e instanceof Error ? e.message : String(e))
      setDeleteError(msg)
      toast(msg)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleAddSingleSession(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await apiFetch('/api/admin/sessions', {
        method: 'POST',
        body: JSON.stringify({
          addOnly: true,
          modKey: newMod,
          code: newCode,
          student: newStudent,
          nim: newNim,
          peminatan: newPeminatan,
          judul: newJudul,
          membersText: newMembersText,
          examDate: newExamDate,
          tanggal: newTanggal,
          venue: newVenue,
          assessors: newAssessors,
        }),
      })
      const first = res.results?.[0]
      if (first?.status === 'inserted') {
        toast(`Sesi ${first.code} berhasil ditambahkan ke ${MODULE_META[newMod].label}!`)
        setNewCode('')
        setNewStudent('')
        setNewNim('')
        setNewJudul('')
        setNewMembersText('')
        setNewExamDate('')
        setNewAssessors({})
        await loadOverview()
        setActiveTab('monitoring')
      } else {
        toast(`Info: ${first?.status} — ${first?.message || ''}`)
      }
    } catch (err: unknown) {
      toast('Gagal tambah sesi: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSubmitting(false)
    }
  }

  function handleDownloadTemplate() {
    const meta = MODULE_META[bulkMod]
    const sample = meta.csvCols.map((c) => {
      if (c.includes('kode')) return meta.codeHint
      if (c === 'nim') return '2310713001'
      if (c.includes('nama_mahasiswa')) return '"Nama Mahasiswa"'
      if (c.includes('daftar_nim')) return '"2310713001 - Mhs A; 2310713002 - Mhs B"'
      if (c.includes('lokasi')) return '"Puskesmas Cinere"'
      if (c === 'peminatan') return 'Epidemiologi'
      if (c.includes('judul')) return '"Judul Penelitian..."'
      if (c.includes('hari_tanggal')) return '"Senin, 15 Desember 2026"'
      if (c === 'tempat') return '"Ruang Sidang 1"'
      if (c.includes('ketua') || c.includes('utama') || c.includes('penguji_1') || c.includes('penguji_seminar')) {
        return `"${profiles[2]?.full_name || 'Dr. Chandrayani Simanjorang, S.K.M., M.Epid.'}"`
      }
      if (c.includes('anggota_1') || c.includes('pendamping') || c.includes('penguji_2')) {
        return `"${profiles[3]?.full_name || 'Dr. Fajaria Nurcandra, S.K.M., M.Epid.'}"`
      }
      return `"${profiles[4]?.full_name || 'Dr. Putri Permatasari, S.K.M., M.K.M.'}"`
    })
    downloadCsv(`template_import_${bulkMod}_nama_gelar.csv`, meta.csvCols.join(',') + '\n' + sample.join(','))
    toast(`Template CSV (${meta.label}) dengan Nama Lengkap + Gelar diunduh!`)
  }

  function handleParseBulkCsv(rawText: string) {
    setBulkCsvText(rawText)
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    if (lines.length < 2) {
      setBulkPreview([])
      return
    }
    const meta = MODULE_META[bulkMod]
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase())
    const profileNamesLower = new Set(profiles.map((p) => (p.full_name || '').trim().toLowerCase()))

    const parsed = lines.slice(1).map((line) => {
      const vals = parseCsvLine(line)
      const getCol = (names: string[]) => {
        for (const n of names) {
          const idx = headers.indexOf(n)
          if (idx >= 0 && vals[idx] !== undefined) return vals[idx]
        }
        return ''
      }
      const assessors: Record<string, string> = {}
      const unmatchedSlots: string[] = []
      const colStartIdx = meta.csvCols.length - meta.assessors.length
      meta.assessors.forEach((slot, i) => {
        const colName = meta.csvCols[colStartIdx + i]
        const v = getCol([colName, slot.key])
        assessors[slot.key] = v
        if (v && !profileNamesLower.has(v.trim().toLowerCase())) {
          unmatchedSlots.push(slot.key)
        }
      })
      return {
        code: getCol(['kode_sesi', 'kode_kelompok', 'code']),
        nim: getCol(['nim']),
        student: getCol(['nama_mahasiswa', 'lokasi_instansi', 'student']),
        peminatan: getCol(['peminatan', 'lokasi_instansi']),
        judul: getCol(['judul', 'judul_tesis', 'lokasi_instansi']),
        tanggal: getCol(['hari_tanggal', 'tanggal']),
        venue: getCol(['tempat', 'venue']),
        membersText: getCol(['daftar_nim_nama_mahasiswa']),
        assessors,
        unmatchedSlots,
      }
    })
    setBulkPreview(parsed)
  }

  async function handleExecuteBulkImport() {
    if (bulkPreview.length === 0) return
    setSubmitting(true)
    try {
      const items = bulkPreview.map((r) => ({ ...r, modKey: bulkMod }))
      const res = await apiFetch('/api/admin/sessions', {
        method: 'POST',
        body: JSON.stringify({ addOnly: bulkAddOnly, items }),
      })
      const results = res.results || []
      const ins = results.filter((x: { status: string }) => x.status === 'inserted').length
      const skp = results.filter((x: { status: string }) => x.status === 'skipped').length
      const err = results.filter((x: { status: string }) => x.status === 'error').length
      toast(`Bulk Import selesai: ${ins} ditambah, ${skp} skipped (existing), ${err} error.`)
      setBulkPreview([])
      setBulkCsvText('')
      await loadOverview()
    } catch (e: unknown) {
      toast('Gagal bulk import: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setSubmitting(false)
    }
  }

  function handleExportRekapCsv(detail: boolean) {
    const picked = sessions.filter((s) => selectedIds.has(s.id))
    if (picked.length === 0) return toast('Pilih minimal 1 sesi terlebih dahulu.')
    const header = detail
      ? ['Modul', 'Kode', 'NIM', 'Mahasiswa', 'Peran_Penguji', 'Nama_Penguji_Gelar', 'Skor', 'TTD', 'Nilai_Akhir', 'Huruf']
      : ['Modul', 'Kode', 'NIM', 'Mahasiswa', 'Status_Sesi', 'Jumlah_Penguji', 'Nilai_Akhir', 'Huruf', 'Lengkap']
    const rows = [header.join(',')]
    for (const s of picked) {
      const modLabel = MODULE_META[s.modKey].label
      if (detail) {
        for (const a of s.assessors) {
          rows.push([`"${modLabel}"`, s.code, s.nim, `"${s.student}"`, `"${a.role}"`, `"${a.nama}"`, a.score ?? '', a.signed ? 'YA' : 'BELUM', s.finalScore ?? '', s.grade].join(','))
        }
      } else {
        rows.push([`"${modLabel}"`, s.code, s.nim, `"${s.student}"`, s.sessionStatus, s.assessors.length, s.finalScore ?? '', s.grade, s.complete ? 'LENGKAP' : 'BELUM'].join(','))
      }
    }
    downloadCsv(detail ? 'export_detail_semua_penguji.csv' : 'export_rekap_nilai.csv', rows.join('\n'))
    toast(`CSV untuk ${picked.length} sesi berhasil diunduh!`)
  }

  async function handleOpenPdfBundle(customIds?: string[]) {
    const ids = customIds || Array.from(selectedIds)
    const picked = sessions.filter((s) => ids.includes(s.id))
    if (picked.length === 0) return toast('Centang minimal 1 sesi untuk Export All PDF.')
    setPdfLoading(true)
    try {
      const res = await apiFetch('/api/admin/pdf-bundle', {
        method: 'POST',
        body: JSON.stringify({ items: picked.map((s) => ({ id: s.id, source: s.source, modKey: s.modKey })) }),
      })
      setPdfBundles(res.bundles || [])
    } catch (e: unknown) {
      toast('Gagal memuat bundel PDF: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setPdfLoading(false)
    }
  }

  async function handleChangeUserRole(u: ProfileRow, nextRole: 'dosen' | 'superadmin' | 'mahasiswa') {
    try {
      await apiFetch('/api/admin/users', {
        method: 'PATCH',
        body: JSON.stringify({ id: u.id, role: nextRole }),
      })
      setProfiles((prev) => prev.map((p) => (p.id === u.id ? { ...p, role: nextRole } : p)))
      toast(`Role ${u.full_name} diubah menjadi ${nextRole.toUpperCase()} (langsung di Supabase, tanpa edit GitHub).`)
    } catch (e: unknown) {
      toast('Gagal ubah role: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: newUserNama,
          email: newUserEmail,
          role: newUserRole,
          password: newUserPassword,
        }),
      })
      toast(`Akun ${newUserNama} (${newUserRole}) berhasil dibuat dan langsung aktif!`)
      setAddUserOpen(false)
      setNewUserNama('')
      setNewUserEmail('')
      await loadOverview()
    } catch (err: unknown) {
      toast('Gagal buat user: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSubmitting(false)
    }
  }

  function copyWa(s: SessionItem) {
    const pending = s.assessors
      .filter((a) => !a.scored || !a.signed)
      .map((a) => `- ${a.nama} (${a.role}: ${!a.scored ? 'belum input nilai' : 'belum TTD'})`)
      .join('\n')
    const msg = `Yth. Bapak/Ibu Dosen,\nMohon berkenan melengkapi penilaian ${MODULE_META[s.modKey].label} (${s.code} - ${s.student}):\n${pending}\nTerima kasih.`
    navigator.clipboard?.writeText(msg)
    toast(`Pesan WA pengingat untuk ${s.code} disalin ke clipboard!`)
  }

  function exportUsersCsv() {
    const rows = ['email,display_name,role', ...profiles.map((p) => `${p.email},"${p.full_name}",${p.role}`)]
    downloadCsv('daftar_user_kesmas.csv', rows.join('\n'))
    toast('Daftar user & display name berhasil diunduh (CSV).')
  }

  function exportBkdCsv() {
    const rows = ['Nama_Dosen,S1_Skripsi_Sempro,S2_Tesis,PBL_1_3,Total_Menguji_Membimbing', ...bkdRows.map((r) => `"${r.nama}",${r.s1},${r.s2},${r.pbl},${r.total}`)]
    downloadCsv('rekap_beban_dosen_BKD.csv', rows.join('\n'))
    toast('Rekap Beban Menguji/Membimbing (BKD) berhasil diunduh (CSV).')
  }

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">Memuat...</div>
  }

  if (!isSuperadmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="max-w-md bg-white rounded-xl shadow border p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-rose-800">Akses Terbatas — Khusus Superadmin</h1>
          <p className="text-sm text-gray-600">
            Akun Anda ({profile?.email || '-'}) memiliki role <strong>{profile?.role || '-'}</strong>. Halaman ini hanya dapat diakses oleh Superadmin.
          </p>
          <a href="/program" className="inline-block px-4 py-2 bg-blue-900 text-white text-sm rounded-lg">
            Kembali ke Menu Utama
          </a>
        </div>
      </div>
    )
  }

  const currentAddMeta = MODULE_META[newMod]
  const currentBulkMeta = MODULE_META[bulkMod]

  return (
    <div className="min-h-screen bg-gray-100 text-gray-800">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-bundle-modal { position: static !important; background: white !important; padding: 0 !important; }
          .print-bundle-card { box-shadow: none !important; max-width: 100% !important; max-height: none !important; overflow: visible !important; }
          .page-break { page-break-after: always; }
        }
      `}</style>

      {/* Header */}
      <header className="no-print bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 pt-5 pb-0">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 font-serif">Superadmin Control Center</h1>
              <p className="text-sm text-gray-500">Prodi Kesehatan Masyarakat — FIKES UPN &ldquo;Veteran&rdquo; Jakarta • Live Supabase</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={loadOverview} className="px-3 py-2 text-xs bg-gray-100 hover:bg-gray-200 border rounded-lg font-medium">
                🔄 Refresh Data
              </button>
              <button onClick={() => setActiveTab('add-session')} className="px-3.5 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold rounded-lg shadow-sm">
                + Tambah / Import Sesi
              </button>
            </div>
          </div>

          <div className="flex overflow-x-auto gap-1 text-sm">
            {([
              ['monitoring', '1. Monitoring Kelengkapan'],
              ['add-session', '2. Tambah & Import Sesi'],
              ['rekap', '3. Rekap, Export CSV & All PDF'],
              ['users', '4. Manajemen Dosen & Role'],
              ['archive', `5. Arsip (${archivedSessions.length})`],
              ['audit', '6. Beban Dosen (BKD) & Audit'],
            ] as Array<[TabKey, string]>).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setActiveTab(k)}
                className={`px-4 py-2.5 whitespace-nowrap rounded-t-lg transition border-b-[3px] ${
                  activeTab === k
                    ? 'border-purple-800 text-purple-900 font-bold bg-purple-50'
                    : 'border-transparent text-gray-600 hover:text-blue-900 hover:bg-gray-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="no-print max-w-7xl mx-auto px-6 py-6">
        {loading ? (
          <div className="bg-white rounded-xl p-12 text-center text-gray-500 border">Memuat data live dari Supabase...</div>
        ) : (
          <>
            {/* ==================== TAB 1: MONITORING ==================== */}
            {activeTab === 'monitoring' && (
              <section className="space-y-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl p-4 border shadow-sm">
                    <div className="text-xs text-gray-500 font-medium">Sesi Aktif (Lintas 8 Modul)</div>
                    <div className="text-2xl font-bold text-gray-900 mt-1">{activeSessions.length}</div>
                    <div className="text-xs text-blue-700 mt-1">
                      <button onClick={() => setActiveTab('archive')} className="hover:underline">
                        {archivedSessions.length} sesi diarsipkan (Lihat Tab Arsip →)
                      </button>
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-4 border shadow-sm">
                    <div className="text-xs text-gray-500 font-medium">Lengkap (Nilai &amp; TTD)</div>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">{activeSessions.filter((s) => s.complete).length}</div>
                    <div className="text-xs text-emerald-600 mt-1">Siap Export All PDF bukti kerja</div>
                  </div>
                  <div className="bg-white rounded-xl p-4 border shadow-sm">
                    <div className="text-xs text-gray-500 font-medium">Menunggu Nilai Penguji</div>
                    <div className="text-2xl font-bold text-amber-600 mt-1">{activeSessions.filter((s) => s.assessors.some((a) => !a.scored)).length}</div>
                    <div className="text-xs text-amber-700 mt-1">Bisa copy WA pengingat 1-klik</div>
                  </div>
                  <div className="bg-white rounded-xl p-4 border shadow-sm">
                    <div className="text-xs text-gray-500 font-medium">Nilai Masuk, Belum TTD</div>
                    <div className="text-2xl font-bold text-rose-600 mt-1">
                      {activeSessions.filter((s) => s.assessors.length > 0 && s.assessors.every((a) => a.scored) && s.assessors.some((a) => !a.signed)).length}
                    </div>
                    <div className="text-xs text-rose-600 mt-1">Perlu tanda tangan BA</div>
                  </div>
                </div>

                <div className="bg-white rounded-xl p-4 border shadow-sm flex flex-wrap items-center gap-3">
                  <select value={monMod} onChange={(e) => setMonMod(e.target.value)} className="text-sm border rounded-lg px-3 py-1.5 bg-white">
                    <option value="ALL">Semua Modul / Halaman (8)</option>
                    {(Object.keys(MODULE_META) as ModKey[]).map((k) => (
                      <option key={k} value={k}>{MODULE_META[k].label}</option>
                    ))}
                  </select>
                  <select value={monStatus} onChange={(e) => setMonStatus(e.target.value)} className="text-sm border rounded-lg px-3 py-1.5 bg-white">
                    <option value="ALL">Semua Status</option>
                    <option value="PENDING">Belum Lengkap</option>
                    <option value="COMPLETE">Lengkap Semua</option>
                    <option value="status:draft">Status: Draft</option>
                    <option value="status:scheduled">Status: Scheduled</option>
                    <option value="status:in_progress">Status: In Progress</option>
                    <option value="status:completed">Status: Completed</option>
                    <option value="status:cancelled">Status: Cancelled</option>
                  </select>
                  <input
                    value={monSearch}
                    onChange={(e) => setMonSearch(e.target.value)}
                    placeholder="Cari kode sesi, mahasiswa/kelompok, atau dosen..."
                    className="flex-1 min-w-[200px] text-sm border rounded-lg px-3 py-1.5"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-gray-700 px-2.5 py-1.5 bg-gray-50 border rounded-lg cursor-pointer">
                    <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                    <span>Tampilkan Arsip</span>
                  </label>
                </div>

                <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                        <tr>
                          <th className="px-4 py-3">Modul &amp; Sesi</th>
                          <th className="px-4 py-3">Mahasiswa / Kelompok</th>
                          <th className="px-4 py-3">Status Penguji / Pembimbing</th>
                          <th className="px-4 py-3">Status Sesi &amp; Progress</th>
                          <th className="px-4 py-3 text-right">Aksi Cepat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredMonitoring.map((s) => {
                          const meta = MODULE_META[s.modKey]
                          const doneCount = s.assessors.filter((a) => a.scored).length
                          const pct = s.assessors.length ? Math.round((doneCount / s.assessors.length) * 100) : 0
                          const missing = s.assessors.filter((a) => !a.scored || !a.signed)
                          return (
                            <tr key={`${s.source}-${s.id}`} className={`hover:bg-gray-50 ${s.archived ? 'bg-gray-50/70 opacity-80' : ''}`}>
                              <td className="px-4 py-3 align-top">
                                <span className="inline-block px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-100 text-blue-900">{meta.label}</span>
                                <div className="font-bold text-gray-900 mt-1 flex items-center gap-1.5">
                                  <a href={`${meta.route}/${s.id}`} target="_blank" rel="noreferrer" className="hover:underline text-blue-900">
                                    {s.code} ↗
                                  </a>
                                  {s.archived && <span className="px-1.5 py-0.5 text-[10px] bg-gray-200 text-gray-700 rounded">ARSIP</span>}
                                </div>
                                <div className="text-[11px] text-gray-400">{s.examDate || s.tanggal || '-'}</div>
                              </td>
                              <td className="px-4 py-3 align-top">
                                <div className="font-medium text-gray-900">{s.student}</div>
                                <div className="text-xs text-gray-500">{s.nim}</div>
                              </td>
                              <td className="px-4 py-3 align-top">
                                <div className="space-y-1">
                                  {s.assessors.map((a) => (
                                    <div key={a.id} className="flex items-center justify-between gap-2 text-xs">
                                      <span className="text-gray-700"><strong className="text-gray-500">{a.role}:</strong> {a.nama}</span>
                                      <span className="shrink-0">
                                        {a.scored && a.signed ? (
                                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-medium">✓ Nilai &amp; TTD</span>
                                        ) : a.scored && !a.signed ? (
                                          <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-medium">✍️ Belum TTD</span>
                                        ) : (
                                          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded font-medium">⏳ Belum Nilai</span>
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                              <td className="px-4 py-3 align-top space-y-2">
                                <select
                                  value={s.sessionStatus}
                                  onChange={(e) => handleStatusChange(s, e.target.value)}
                                  className={`text-[11px] font-bold uppercase rounded px-2 py-0.5 border ${STATUS_BADGE[s.sessionStatus] || STATUS_BADGE.draft}`}
                                >
                                  <option value="draft">Draft</option>
                                  <option value="scheduled">Scheduled</option>
                                  <option value="in_progress">In Progress</option>
                                  <option value="completed">Completed</option>
                                  <option value="cancelled">Cancelled</option>
                                </select>
                                <div>
                                  <div className="w-24 bg-gray-200 rounded-full h-2">
                                    <div className={`h-2 rounded-full ${pct === 100 ? 'bg-emerald-600' : 'bg-amber-500'}`} style={{ width: `${pct}%` }} />
                                  </div>
                                  <div className="text-[11px] text-gray-500 mt-0.5">{doneCount}/{s.assessors.length} penguji</div>
                                </div>
                              </td>
                              <td className="px-4 py-3 align-top text-right space-y-1">
                                {missing.length > 0 ? (
                                  <button onClick={() => copyWa(s)} className="block ml-auto px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-xs font-medium">
                                    📋 Copy WA
                                  </button>
                                ) : (
                                  <button onClick={() => handleOpenPdfBundle([s.id])} className="block ml-auto px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded text-xs font-semibold">
                                    🖨️ PDF Bukti
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setSwapSession(s)
                                    setSwapExamDate(/^\d{4}-\d{2}-\d{2}$/.test(s.examDate) ? s.examDate : '')
                                    setSwapDate(s.tanggal)
                                    setSwapVenue(s.venue)
                                    const slots = MODULE_META[s.modKey].assessors.map((slot) => {
                                      const existing = s.assessors.find((a) => a.roleKey === slot.key)
                                      return existing
                                        ? { ...existing }
                                        : { id: '', roleKey: slot.key, role: slot.label.split(' (')[0], nama: '', scored: false, score: null }
                                    })
                                    setSwapAssessors(slots)
                                  }}
                                  className="block ml-auto px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-800 border border-blue-200 rounded text-[11px] font-medium"
                                >
                                  ✏️ Edit Jadwal / Penguji
                                </button>
                                <button onClick={() => handleToggleArchive(s)} className="block ml-auto px-2.5 py-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded text-[11px] font-medium">
                                  {s.archived ? '♻️ Pulihkan' : '📦 Arsipkan'}
                                </button>
                                <button onClick={() => { setDeleteTarget(s); setDeleteConfirmCode(''); setDeleteError('') }} className="block ml-auto px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded text-[11px] font-medium">
                                  🗑️ Hapus
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredMonitoring.length === 0 && (
                          <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">Tidak ada sesi yang cocok dengan filter.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== TAB 2: TAMBAH & IMPORT SESI ==================== */}
            {activeTab === 'add-session' && (
              <section className="grid lg:grid-cols-2 gap-6">
                <form onSubmit={handleAddSingleSession} className="bg-white rounded-xl border shadow-sm p-6 space-y-4">
                  <div className="border-b pb-3">
                    <h2 className="text-lg font-bold text-gray-900">Tambah Sesi Satuan (Dinamis per Modul)</h2>
                    <p className="text-xs text-gray-500">Dropdown penguji mengambil langsung dari {profiles.length} akun <code>profiles</code> Supabase.</p>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Modul / Halaman Tujuan</label>
                      <select
                        value={newMod}
                        onChange={(e) => { setNewMod(e.target.value as ModKey); setNewAssessors({}) }}
                        className="w-full text-sm border border-purple-400 bg-purple-50/40 rounded-lg px-3 py-2 font-medium"
                      >
                        <optgroup label="Program Sarjana (S1)">
                          <option value="s1_sempro">S1 — Seminar Proposal Skripsi</option>
                          <option value="s1_sidang">S1 — Sidang Skripsi</option>
                        </optgroup>
                        <optgroup label="Program Magister (S2) — Halaman Terpisah">
                          <option value="s2_proposal">S2 — Seminar Proposal Tesis</option>
                          <option value="s2_hasil">S2 — Seminar Hasil Tesis</option>
                          <option value="s2_sidang">S2 — Sidang Tesis</option>
                        </optgroup>
                        <optgroup label="PBL (Kelompok)">
                          <option value="pbl1">PBL 1 Kesmas</option>
                          <option value="pbl2">PBL 2 Kesmas</option>
                          <option value="pbl3">PBL 3 Kesmas</option>
                        </optgroup>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Kode Sesi / Kelompok</label>
                      <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder={`cth: ${currentAddMeta.codeHint}`} className="w-full text-sm border rounded-lg px-3 py-2" required={currentAddMeta.source === 'pbl_groups'} />
                    </div>
                  </div>

                  <div className="text-xs bg-blue-50 border border-blue-200 text-blue-900 rounded-lg px-3 py-2">{currentAddMeta.note}</div>

                  {currentAddMeta.type === 'group' ? (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Nama Kelompok &amp; Lokasi / Instansi</label>
                        <input value={newStudent} onChange={(e) => setNewStudent(e.target.value)} placeholder="cth: Kelompok 15 — Puskesmas Cinere" className="w-full text-sm border rounded-lg px-3 py-2" required />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Daftar Anggota Mahasiswa (1 baris: NIM, Nama)</label>
                        <textarea value={newMembersText} onChange={(e) => setNewMembersText(e.target.value)} rows={3} placeholder={"2310713001, Nama Mahasiswa 1\n2310713002, Nama Mahasiswa 2"} className="w-full text-xs font-mono border rounded-lg px-3 py-2" />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Nama Mahasiswa</label>
                          <input value={newStudent} onChange={(e) => setNewStudent(e.target.value)} className="w-full text-sm border rounded-lg px-3 py-2" required />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">NIM</label>
                          <input value={newNim} onChange={(e) => setNewNim(e.target.value)} className="w-full text-sm border rounded-lg px-3 py-2" required />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Peminatan</label>
                          <input value={newPeminatan} onChange={(e) => setNewPeminatan(e.target.value)} placeholder="Epidemiologi / K3 / AKK / ..." className="w-full text-sm border rounded-lg px-3 py-2" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Judul Skripsi / Tesis</label>
                          <input value={newJudul} onChange={(e) => setNewJudul(e.target.value)} className="w-full text-sm border rounded-lg px-3 py-2" />
                        </div>
                      </div>
                    </>
                  )}

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Tanggal Jadwal (Kalender)</label>
                      <input type="date" value={newExamDate} onChange={(e) => setNewExamDate(e.target.value)} className="w-full text-sm border rounded-lg px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Hari &amp; Tanggal (Teks BA)</label>
                      <input value={newTanggal} onChange={(e) => setNewTanggal(e.target.value)} placeholder="Senin, 15 Desember 2026" className="w-full text-sm border rounded-lg px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Ruang / Zoom</label>
                      <input value={newVenue} onChange={(e) => setNewVenue(e.target.value)} placeholder="Ruang Sidang 1 / Zoom" className="w-full text-sm border rounded-lg px-3 py-2" />
                    </div>
                  </div>

                  <div className="bg-purple-50/60 border border-purple-200 rounded-xl p-4 space-y-2.5">
                    <div className="text-xs font-bold text-purple-900 uppercase">
                      Assign Penguji ({currentAddMeta.assessors.length} slot — Nama Lengkap + Gelar)
                    </div>
                    {currentAddMeta.assessors.map((slot) => (
                      <div key={slot.key}>
                        <label className="block text-xs font-medium text-gray-700 mb-1">{slot.label}</label>
                        <select
                          value={newAssessors[slot.key] || ''}
                          onChange={(e) => setNewAssessors((prev) => ({ ...prev, [slot.key]: e.target.value }))}
                          className="w-full text-xs border rounded-lg px-2.5 py-2 bg-white"
                          required={slot.required}
                        >
                          <option value="">-- Pilih Nama Lengkap + Gelar --</option>
                          {profiles.map((p) => (
                            <option key={p.id} value={p.full_name}>{p.full_name}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <button type="submit" disabled={submitting} className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow">
                    {submitting ? 'Menyimpan...' : 'Simpan Sesi Baru ke Supabase'}
                  </button>
                </form>

                {/* Bulk CSV Import */}
                <div className="bg-white rounded-xl border shadow-sm p-6 space-y-4">
                  <div className="border-b pb-3">
                    <h2 className="text-lg font-bold text-gray-900">Bulk Import Sesi (CSV Nama Lengkap + Gelar)</h2>
                    <p className="text-xs text-gray-500">Download template sesuai modul, isi dengan Nama + Gelar, lalu upload / paste untuk Dry-Run validasi sebelum insert.</p>
                  </div>

                  <div className="flex flex-wrap items-end gap-2 bg-gray-50 p-3 rounded-xl border">
                    <div className="flex-1 min-w-[180px]">
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Modul Target</label>
                      <select value={bulkMod} onChange={(e) => { setBulkMod(e.target.value as ModKey); setBulkPreview([]) }} className="w-full text-xs border rounded-lg px-2.5 py-2 bg-white">
                        {(Object.keys(MODULE_META) as ModKey[]).map((k) => (
                          <option key={k} value={k}>{MODULE_META[k].label}</option>
                        ))}
                      </select>
                    </div>
                    <button type="button" onClick={handleDownloadTemplate} className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg">
                      ⬇ Template CSV (Nama + Gelar)
                    </button>
                  </div>

                  <div className="text-[11px] bg-gray-900 text-emerald-300 font-mono p-3 rounded-lg overflow-x-auto">
                    Kolom ({currentBulkMeta.label}): {currentBulkMeta.csvCols.join(', ')}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Upload file .csv atau Paste isi CSV di bawah:</label>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (!f) return
                        f.text().then(handleParseBulkCsv)
                      }}
                      className="block w-full text-xs mb-2"
                    />
                    <textarea
                      value={bulkCsvText}
                      onChange={(e) => handleParseBulkCsv(e.target.value)}
                      rows={5}
                      placeholder="Paste baris CSV di sini (termasuk header)..."
                      className="w-full text-xs font-mono border rounded-lg p-2.5"
                    />
                  </div>

                  {bulkPreview.length > 0 && (
                    <div className="space-y-3">
                      <div className="text-xs font-semibold text-gray-700">Dry-Run Preview ({bulkPreview.length} baris siap validasi):</div>
                      <div className="max-h-56 overflow-y-auto border rounded-lg">
                        <table className="w-full text-xs">
                          <thead className="bg-gray-50 border-b">
                            <tr>
                              <th className="px-2.5 py-1.5 text-left">Kode / NIM</th>
                              <th className="px-2.5 py-1.5 text-left">Mahasiswa</th>
                              <th className="px-2.5 py-1.5 text-left">Validasi Nama Dosen</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {bulkPreview.map((r, i) => (
                              <tr key={i} className={r.unmatchedSlots.length > 0 ? 'bg-amber-50' : ''}>
                                <td className="px-2.5 py-1.5 font-medium">{r.code || r.nim}</td>
                                <td className="px-2.5 py-1.5">{r.student}</td>
                                <td className="px-2.5 py-1.5">
                                  {r.unmatchedSlots.length === 0 ? (
                                    <span className="text-emerald-700 font-semibold">✓ Semua Nama Match</span>
                                  ) : (
                                    <span className="text-amber-800">⚠ Belum persis di DB: {r.unmatchedSlots.join(', ')}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-gray-700">
                        <input type="checkbox" checked={bulkAddOnly} onChange={(e) => setBulkAddOnly(e.target.checked)} />
                        <span><strong>Mode ADD-ONLY:</strong> Skip sesi yang sudah ada di DB</span>
                      </label>
                      <button type="button" disabled={submitting} onClick={handleExecuteBulkImport} className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg">
                        {submitting ? 'Memproses...' : `Eksekusi Import (${bulkPreview.length} Sesi)`}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* ==================== TAB 3: REKAP, EXPORT CSV & ALL PDF ==================== */}
            {activeTab === 'rekap' && (
              <section className="space-y-4">
                <div className="bg-white rounded-xl p-4 border shadow-sm flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select value={rekapMod} onChange={(e) => setRekapMod(e.target.value)} className="text-sm border rounded-lg px-3 py-1.5 bg-white">
                      <option value="ALL">Semua Modul (8)</option>
                      {(Object.keys(MODULE_META) as ModKey[]).map((k) => (
                        <option key={k} value={k}>{MODULE_META[k].label}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => setSelectedIds(new Set(filteredRekap.filter((s) => s.complete).map((s) => s.id)))}
                      className="px-2.5 py-1.5 text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg font-medium"
                    >
                      ✓ Pilih Semua yang Lengkap
                    </button>
                    <span className="text-xs text-gray-500">Terpilih: <strong>{selectedIds.size}</strong></span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => handleExportRekapCsv(false)} className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg">
                      📥 Export CSV Rekap
                    </button>
                    <button onClick={() => handleExportRekapCsv(true)} className="px-3 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg">
                      📥 Export Skor Semua Penguji (Detail)
                    </button>
                    <button disabled={pdfLoading} onClick={() => handleOpenPdfBundle()} className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm">
                      {pdfLoading ? 'Menyiapkan PDF...' : '🖨️ Export All PDF (Bundel Bukti Kerja)'}
                    </button>
                  </div>
                </div>

                <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                        <tr>
                          <th className="px-4 py-3 w-10">
                            <input
                              type="checkbox"
                              checked={filteredRekap.length > 0 && filteredRekap.every((s) => selectedIds.has(s.id))}
                              onChange={(e) => {
                                const next = new Set(selectedIds)
                                filteredRekap.forEach((s) => (e.target.checked ? next.add(s.id) : next.delete(s.id)))
                                setSelectedIds(next)
                              }}
                            />
                          </th>
                          <th className="px-4 py-3">Modul / Kode</th>
                          <th className="px-4 py-3">Mahasiswa / Kelompok</th>
                          <th className="px-4 py-3">Skor per Penguji</th>
                          <th className="px-4 py-3 text-center">Status BA &amp; TTD</th>
                          <th className="px-4 py-3 text-center">Nilai Akhir</th>
                          <th className="px-4 py-3 text-center">Huruf</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredRekap.map((s) => (
                          <tr key={`${s.source}-${s.id}`} className="hover:bg-gray-50">
                            <td className="px-4 py-3 align-top">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(s.id)}
                                onChange={(e) => {
                                  const next = new Set(selectedIds)
                                  if (e.target.checked) next.add(s.id)
                                  else next.delete(s.id)
                                  setSelectedIds(next)
                                }}
                              />
                            </td>
                            <td className="px-4 py-3 align-top">
                              <span className="text-[11px] font-semibold text-blue-800">{MODULE_META[s.modKey].label}</span>
                              <div className="font-bold">{s.code}</div>
                            </td>
                            <td className="px-4 py-3 align-top">
                              <div className="font-medium">{s.student}</div>
                              <div className="text-xs text-gray-500">{s.nim}</div>
                            </td>
                            <td className="px-4 py-3 align-top text-xs space-y-1">
                              {s.assessors.map((a) => (
                                <div key={a.id}>
                                  <span className="text-gray-500">{a.role}:</span>{' '}
                                  <strong>{a.score !== null ? a.score.toFixed(2) : <span className="text-amber-600">Belum</span>}</strong>{' '}
                                  <span className="text-gray-400">({a.nama.split(',')[0]})</span>
                                </div>
                              ))}
                            </td>
                            <td className="px-4 py-3 align-top text-center">
                              {s.complete ? (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-xs font-semibold">✓ Lengkap</span>
                              ) : (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-xs font-medium">⏳ Belum</span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top text-center font-bold">{s.finalScore !== null ? s.finalScore.toFixed(2) : '-'}</td>
                            <td className="px-4 py-3 align-top text-center">
                              <span className={`px-2 py-0.5 rounded text-xs font-bold ${s.grade === 'A' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-700'}`}>{s.grade}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== TAB 4: MANAJEMEN DOSEN & ROLE ==================== */}
            {activeTab === 'users' && (
              <section className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900">
                  <strong>✅ DB-Driven Role Management (Tanpa Edit GitHub):</strong> Tambah penguji baru atau ubah role (<code>dosen</code> ↔ <code>superadmin</code>) langsung di sini — <code>AuthProvider</code> sudah membaca role langsung dari Supabase <code>profiles</code>.
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">Daftar Akun Dosen &amp; Superadmin ({profiles.length} Akun)</h2>
                    <p className="text-xs text-gray-500">Display Name + Gelar di sini otomatis menjadi sumber dropdown semua modul.</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={exportUsersCsv} className="px-3 py-1.5 bg-gray-800 hover:bg-gray-900 text-white text-xs font-semibold rounded-lg">
                      📥 Export CSV User &amp; Display Name
                    </button>
                    <button onClick={() => setAddUserOpen(true)} className="px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold rounded-lg">
                      + Tambah Penguji / Role Baru
                    </button>
                  </div>
                </div>

                <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                        <tr>
                          <th className="px-4 py-3">Display Name (Nama Lengkap + Gelar)</th>
                          <th className="px-4 py-3">Email / Username</th>
                          <th className="px-4 py-3">Role Aktif</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {profiles.map((p) => (
                          <tr key={p.id} className="hover:bg-gray-50">
                            <td className="px-4 py-2.5 font-medium text-gray-900">{p.full_name}</td>
                            <td className="px-4 py-2.5 text-xs text-gray-600 font-mono">{p.email}</td>
                            <td className="px-4 py-2.5">
                              <select
                                value={p.role}
                                onChange={(e) => handleChangeUserRole(p, e.target.value as 'dosen' | 'superadmin' | 'mahasiswa')}
                                className={`text-xs font-bold uppercase rounded px-2 py-1 border ${
                                  p.role === 'superadmin'
                                    ? 'bg-purple-100 text-purple-800 border-purple-300'
                                    : p.role === 'dosen'
                                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                                    : 'bg-gray-100 text-gray-700 border-gray-300'
                                }`}
                              >
                                <option value="dosen">DOSEN</option>
                                <option value="superadmin">SUPERADMIN</option>
                                <option value="mahasiswa">MAHASISWA</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== TAB 5: ARSIP (DEDICATED) ==================== */}
            {activeTab === 'archive' && (
              <section className="space-y-5">
                <div className="bg-white rounded-xl border shadow-sm p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">📦 Arsip Sesi &amp; Semester ({archivedSessions.length} Sesi)</h2>
                      <p className="text-xs text-gray-500">Semua sesi yang diarsipkan dari Tab 1 muncul di sini. Data tetap aman (tidak dihapus) dan tetap dapat di-Export PDF atau dipulihkan kapan saja.</p>
                    </div>
                    <button onClick={handleArchiveCompleted} className="px-3.5 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold rounded-lg">
                      📦 Arsipkan Semua Sesi Completed
                    </button>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                      <div className="text-blue-800 font-semibold">Sesi Aktif</div>
                      <div className="text-2xl font-bold text-blue-950 mt-1">{activeSessions.length}</div>
                    </div>
                    <div className="p-4 rounded-xl bg-gray-100 border border-gray-300">
                      <div className="text-gray-700 font-semibold">Sesi Diarsipkan</div>
                      <div className="text-2xl font-bold text-gray-900 mt-1">{archivedSessions.length}</div>
                    </div>
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-emerald-800 font-semibold">Completed Siap Diarsipkan</div>
                      <div className="text-2xl font-bold text-emerald-900 mt-1">{activeSessions.filter((s) => s.sessionStatus === 'completed').length}</div>
                    </div>
                  </div>

                  <div className="overflow-x-auto border rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 border-b text-gray-600 uppercase">
                        <tr>
                          <th className="px-3 py-2">Semester</th>
                          <th className="px-3 py-2">Modul &amp; Kode</th>
                          <th className="px-3 py-2">Mahasiswa / Kelompok</th>
                          <th className="px-3 py-2">Nilai</th>
                          <th className="px-3 py-2 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {archivedSessions.map((s) => (
                          <tr key={`${s.source}-${s.id}`}>
                            <td className="px-3 py-2">{s.semester}</td>
                            <td className="px-3 py-2"><strong>{s.code}</strong> ({MODULE_META[s.modKey].label})</td>
                            <td className="px-3 py-2">{s.student}</td>
                            <td className="px-3 py-2 font-bold">{s.finalScore ?? '-'} ({s.grade})</td>
                            <td className="px-3 py-2 text-right space-x-1">
                              <button onClick={() => handleOpenPdfBundle([s.id])} className="px-2 py-1 bg-rose-50 text-rose-800 border border-rose-200 rounded font-semibold">🖨️ PDF</button>
                              <button onClick={() => handleToggleArchive(s)} className="px-2 py-1 bg-gray-100 text-gray-700 border rounded">♻️ Pulihkan</button>
                            </td>
                          </tr>
                        ))}
                        {archivedSessions.length === 0 && (
                          <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-400">Belum ada sesi yang diarsipkan. Klik tombol <strong>📦 Arsipkan</strong> pada baris di Tab 1 untuk memindahkan sesi ke sini.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== TAB 6: BEBAN DOSEN (BKD) & AUDIT ==================== */}
            {activeTab === 'audit' && (
              <section className="space-y-6">
                {/* BKD Workload */}
                <div className="bg-white rounded-xl border shadow-sm p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">📊 Rekap Beban Menguji &amp; Membimbing per Dosen (BKD / SK)</h2>
                      <p className="text-xs text-gray-500">Dihitung live dari semua sesi aktif lintas S1, S2, dan PBL 1–3.</p>
                    </div>
                    <button onClick={exportBkdCsv} className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg">
                      📥 Export CSV Beban Dosen (BKD)
                    </button>
                  </div>
                  <div className="overflow-x-auto border rounded-lg max-h-72 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 border-b text-gray-600 uppercase sticky top-0">
                        <tr>
                          <th className="px-3 py-2">Nama Dosen</th>
                          <th className="px-3 py-2 text-center">S1 (Sempro + Sidang)</th>
                          <th className="px-3 py-2 text-center">S2 (Prop/Hasil/Sidang)</th>
                          <th className="px-3 py-2 text-center">PBL (1–3)</th>
                          <th className="px-3 py-2 text-center">Total Tugas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {bkdRows.map((r) => (
                          <tr key={r.nama} className="hover:bg-gray-50">
                            <td className="px-3 py-2 font-medium">{r.nama}</td>
                            <td className="px-3 py-2 text-center">{r.s1}</td>
                            <td className="px-3 py-2 text-center">{r.s2}</td>
                            <td className="px-3 py-2 text-center">{r.pbl}</td>
                            <td className="px-3 py-2 text-center font-bold text-blue-900">{r.total}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Health Check */}
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="bg-white rounded-xl border shadow-sm p-5 space-y-2">
                    <h3 className="text-base font-bold text-gray-900">NIP Kosong pada Assessor ({health.missingNips.length})</h3>
                    {health.missingNips.length === 0 ? (
                      <p className="text-xs text-emerald-700">✓ Semua assessor memiliki NIP.</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs">
                        {health.missingNips.map((m) => (
                          <li key={m.nama} className="p-2 bg-amber-50 border border-amber-200 rounded flex justify-between">
                            <span>{m.nama}</span>
                            <span className="font-semibold text-amber-800">{m.count} baris</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="bg-white rounded-xl border shadow-sm p-5 space-y-2">
                    <h3 className="text-base font-bold text-gray-900">Sudah Input Nilai tapi Belum TTD ({health.unsignedWithScores.length})</h3>
                    {health.unsignedWithScores.length === 0 ? (
                      <p className="text-xs text-emerald-700">✓ Semua sesi yang sudah dinilai sudah bertanda tangan.</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
                        {health.unsignedWithScores.slice(0, 10).map((u) => (
                          <li key={u.id} className="p-2 bg-rose-50 border border-rose-200 rounded flex justify-between">
                            <span><strong>{u.code}</strong> — {u.student}</span>
                            <a href={`${MODULE_META[u.modKey].route}/${u.id}`} target="_blank" rel="noreferrer" className="text-rose-800 underline">Buka ↗</a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* ==================== MODAL: OFFICIAL MULTI-PAGE PDF BUNDLE ==================== */}
      {pdfBundles && (
        <div className="print-bundle-modal fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="print-bundle-card bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="no-print px-6 py-4 bg-rose-900 text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base">Bundel PDF Resmi — Bukti Kerja ({pdfBundles.length} Sesi)</h3>
                <p className="text-xs text-rose-100">KOP Surat + Berita Acara + Lembar Penilaian tiap Penguji + Rekapitulasi + TTD Live dari Supabase</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="px-3.5 py-1.5 bg-white text-rose-900 hover:bg-rose-50 text-xs font-bold rounded-lg shadow">
                  🖨️ Print / Save All as .PDF
                </button>
                <button onClick={() => setPdfBundles(null)} className="px-3 py-1.5 bg-rose-800 hover:bg-rose-700 text-white text-xs rounded-lg">
                  Tutup
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto space-y-6 bg-gray-100 print:p-0 print:bg-white">
              {pdfBundles.map((b, bIdx) => (
                <div key={b.id} className="space-y-6 print:space-y-0">
                  {/* Page 1: Berita Acara */}
                  <section className="bg-white p-8 border rounded-xl print:border-0 print:rounded-none page-break" style={{ fontFamily: "'Times New Roman', Georgia, serif" }}>
                    <div className="text-center mb-4">
                      <img src="/kop-surat-resize.png" alt="KOP UPNVJ" className="w-full max-h-24 object-contain mx-auto mb-2" />
                      <div className="border-b-2 border-black pb-2">
                        <h2 className="text-base font-bold uppercase">BERITA ACARA {b.moduleLabel}</h2>
                        <div className="text-xs font-bold uppercase">PROGRAM STUDI KESEHATAN MASYARAKAT</div>
                        <div className="text-xs uppercase">FAKULTAS ILMU KESEHATAN UPN &ldquo;VETERAN&rdquo; JAKARTA</div>
                        <div className="text-[11px] uppercase">SEMESTER {b.semester} T.A. {b.academicYear}</div>
                      </div>
                    </div>
                    <p className="text-sm mb-3">
                      Pada hari <span className="border-b border-gray-500 px-3 font-semibold">{b.hariTanggal}</span> telah dilaksanakan <strong>{b.moduleLabel}</strong>.
                    </p>
                    <table className="w-full text-sm mb-3">
                      <tbody>
                        <tr><td className="w-40 py-0.5">Nama / Kelompok</td><td className="w-4">:</td><td className="font-semibold">{b.student}</td></tr>
                        <tr><td className="py-0.5">NIM / Anggota</td><td>:</td><td className="font-sans">{b.nim}</td></tr>
                        <tr><td className="py-0.5">Peminatan / Lokasi</td><td>:</td><td>{b.peminatan}</td></tr>
                        <tr><td className="py-0.5 align-top">Judul</td><td className="align-top">:</td><td>{b.judul}</td></tr>
                        <tr><td className="py-0.5">Waktu / Tempat</td><td>:</td><td>{b.waktu} / {b.venue}</td></tr>
                      </tbody>
                    </table>
                    {b.decision && <p className="text-sm mb-3">Dinyatakan yang bersangkutan: <strong className="uppercase">{b.decision}</strong></p>}
                    <h3 className="font-bold text-sm uppercase mt-4 mb-1.5">TIM PENGUJI</h3>
                    <table className="w-full text-xs border border-black mb-5">
                      <thead>
                        <tr className="bg-gray-100 border-b border-black">
                          <th className="border-r border-black w-8 py-1.5">No</th>
                          <th className="border-r border-black py-1.5 px-2 text-left">Dosen Penguji</th>
                          <th className="border-r border-black w-40 py-1.5 px-2 text-left">Jabatan</th>
                          <th className="w-36 py-1.5">Tanda Tangan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {b.assessors.map((a, i) => (
                          <tr key={i} className="border-b border-gray-400">
                            <td className="border-r border-black py-2 text-center">{i + 1}</td>
                            <td className="border-r border-black py-2 px-2">{a.displayName}</td>
                            <td className="border-r border-black py-2 px-2">{a.roleLabel}</td>
                            <td className="py-1 text-center">
                              {a.signaturePath ? <img src={a.signaturePath} alt="TTD" className="max-h-12 max-w-28 object-contain mx-auto" /> : <span className="text-gray-400">—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="flex justify-end text-center text-xs mt-6">
                      <div>
                        <p>Jakarta, {b.hariTanggal}</p>
                        <p>Koordinator Program Studi Kesehatan Masyarakat</p>
                        {b.koordinatorSig ? (
                          <img src={b.koordinatorSig} alt="TTD Koordinator" className="max-h-14 object-contain mx-auto my-1" />
                        ) : (
                          <div className="h-12" />
                        )}
                        <p className="font-bold underline">{b.koordinator}</p>
                        {b.nipKoordinator && <p className="font-sans text-[11px]">NIP. {b.nipKoordinator}</p>}
                      </div>
                    </div>
                  </section>

                  {/* Pages 2..N: Lembar Penilaian per Penguji */}
                  {b.assessors.map((a, aIdx) => (
                    <section key={aIdx} className="bg-white p-8 border rounded-xl print:border-0 print:rounded-none page-break" style={{ fontFamily: "'Times New Roman', Georgia, serif" }}>
                      <div className="text-center mb-4">
                        <img src="/kop-surat-resize.png" alt="KOP UPNVJ" className="w-full max-h-24 object-contain mx-auto mb-2" />
                        <div className="border-b-2 border-black pb-2">
                          <h2 className="text-base font-bold uppercase">FORM PENILAIAN — {a.roleLabel}</h2>
                          <div className="text-xs uppercase">{b.moduleLabel} • SEMESTER {b.semester} T.A. {b.academicYear}</div>
                        </div>
                      </div>
                      <table className="w-full text-xs mb-3">
                        <tbody>
                          <tr><td className="w-36 py-0.5">Nama / Kelompok</td><td className="w-3">:</td><td className="font-semibold">{b.student} ({b.nim})</td></tr>
                          <tr><td className="py-0.5">Nama Penguji</td><td>:</td><td className="font-semibold">{a.displayName}</td></tr>
                        </tbody>
                      </table>
                      <table className="w-full text-xs border border-black mb-3">
                        <thead>
                          <tr className="bg-gray-100 border-b border-black">
                            <th className="border-r border-black w-8 py-1">No</th>
                            <th className="border-r border-black py-1 px-2 text-left">Parameter Penilaian</th>
                            <th className="border-r border-black w-14 py-1">Bobot</th>
                            <th className="border-r border-black w-14 py-1">Skor</th>
                            <th className="w-16 py-1">Poin</th>
                          </tr>
                        </thead>
                        <tbody>
                          {a.rows.length > 0 ? a.rows.map((r) => (
                            <tr key={r.no} className="border-b border-gray-300">
                              <td className="border-r border-black py-1 text-center">{r.no}.</td>
                              <td className="border-r border-black py-1 px-2">{r.name}</td>
                              <td className="border-r border-black py-1 text-center font-sans">{r.bobot}</td>
                              <td className="border-r border-black py-1 text-center font-sans">{r.level ?? '—'}</td>
                              <td className="py-1 text-center font-sans font-semibold">{r.points !== null ? r.points.toFixed(2) : '—'}</td>
                            </tr>
                          )) : (
                            <tr><td colSpan={5} className="py-4 text-center text-gray-400 italic">Belum ada skor rubrik yang diinput.</td></tr>
                          )}
                        </tbody>
                        <tfoot>
                          <tr className="font-bold border-t-2 border-black bg-gray-50">
                            <td colSpan={4} className="border-r border-black py-1.5 px-2 text-right">NILAI AKHIR</td>
                            <td className="py-1.5 text-center font-sans">{a.total !== null ? a.total.toFixed(2) : '—'}</td>
                          </tr>
                        </tfoot>
                      </table>
                      <div className="flex justify-end text-center text-xs mt-5">
                        <div>
                          <p>Depok, {b.hariTanggal}</p>
                          <p className="font-semibold">{a.roleLabel}</p>
                          {a.signaturePath ? <img src={a.signaturePath} alt="TTD" className="max-h-14 object-contain mx-auto my-1" /> : <div className="h-12" />}
                          <p className="font-bold underline">{a.displayName}</p>
                        </div>
                      </div>
                    </section>
                  ))}

                  {/* Final Page of Session: Rekapitulasi */}
                  <section className={`bg-white p-8 border rounded-xl print:border-0 print:rounded-none ${bIdx < pdfBundles.length - 1 ? 'page-break' : ''}`} style={{ fontFamily: "'Times New Roman', Georgia, serif" }}>
                    <div className="text-center mb-4">
                      <img src="/kop-surat-resize.png" alt="KOP UPNVJ" className="w-full max-h-24 object-contain mx-auto mb-2" />
                      <div className="border-b-2 border-black pb-2">
                        <h2 className="text-base font-bold uppercase">REKAPITULASI NILAI — {b.moduleLabel}</h2>
                        <div className="text-xs uppercase">SEMESTER {b.semester} T.A. {b.academicYear}</div>
                      </div>
                    </div>
                    <table className="w-full text-xs border border-black mb-3">
                      <thead>
                        <tr className="bg-gray-100 border-b border-black">
                          <th className="border-r border-black w-8 py-1.5">No</th>
                          <th className="border-r border-black py-1.5 px-2 text-left">Jabatan &amp; Nama Penguji</th>
                          <th className="border-r border-black w-24 py-1.5">Nilai</th>
                          <th className="w-28 py-1.5">TTD</th>
                        </tr>
                      </thead>
                      <tbody>
                        {b.assessors.map((a, i) => (
                          <tr key={i} className="border-b border-gray-300">
                            <td className="border-r border-black py-1.5 text-center">{i + 1}</td>
                            <td className="border-r border-black py-1.5 px-2"><strong>{a.roleLabel}:</strong> {a.displayName}</td>
                            <td className="border-r border-black py-1.5 text-center font-sans font-semibold">{a.total !== null ? a.total.toFixed(2) : '—'}</td>
                            <td className="py-1 text-center">{a.signaturePath ? '✓ Sah' : 'Belum TTD'}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="font-bold border-t-2 border-black bg-gray-100">
                          <td colSpan={2} className="border-r border-black py-2 px-2 text-right">RATA-RATA NILAI AKHIR / HURUF MUTU</td>
                          <td className="border-r border-black py-2 text-center font-sans text-sm">{b.finalScore !== null ? b.finalScore.toFixed(2) : '—'}</td>
                          <td className="py-2 text-center font-sans text-sm">{b.grade}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </section>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: GANTI PENGUJI / JADWAL ==================== */}
      {swapSession && (
        <div className="no-print fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-gray-900">✏️ Ganti Penguji / Edit Jadwal</h3>
                <p className="text-xs text-gray-500">{swapSession.code} — {swapSession.student}</p>
              </div>
              <button onClick={() => setSwapSession(null)} className="text-gray-400 text-lg">&times;</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Tanggal Jadwal (Kalender)</label>
                <input type="date" value={swapExamDate} onChange={(e) => setSwapExamDate(e.target.value)} className="w-full border rounded-lg px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Hari / Tanggal (Teks BA)</label>
                <input value={swapDate} onChange={(e) => setSwapDate(e.target.value)} placeholder="Rabu, 16 Desember 2026" className="w-full border rounded-lg px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Ruang / Zoom</label>
                <input value={swapVenue} onChange={(e) => setSwapVenue(e.target.value)} className="w-full border rounded-lg px-2.5 py-1.5" />
              </div>
            </div>
            <div className="space-y-2.5">
              {swapAssessors.map((a, idx) => (
                <div key={`${a.roleKey}-${idx}`}>
                  <label className="block text-xs font-semibold mb-1">
                    {a.role} {a.scored && <span className="text-amber-700 font-normal">(⚠ sudah input skor {a.score})</span>}
                  </label>
                  <select
                    value={a.nama}
                    onChange={(e) => {
                      const v = e.target.value
                      setSwapAssessors((prev) => prev.map((x, i) => (i === idx ? { ...x, nama: v } : x)))
                    }}
                    className="w-full text-xs border rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    <option value="">-- Pilih Nama Lengkap + Gelar --</option>
                    {a.nama && !profiles.some((p) => p.full_name === a.nama) && <option value={a.nama}>{a.nama}</option>}
                    {profiles.map((p) => <option key={p.id} value={p.full_name}>{p.full_name}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button onClick={() => setSwapSession(null)} className="px-4 py-2 text-xs text-gray-600 hover:bg-gray-100 rounded-lg">Batal</button>
              <button disabled={submitting} onClick={handleSaveSwap} className="px-4 py-2 text-xs bg-blue-900 text-white font-semibold rounded-lg">
                {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: HAPUS SESI ==================== */}
      {deleteTarget && (
        <div className="no-print fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-rose-800 border-b pb-2">⚠️ Hapus Sesi (Konfirmasi Keamanan)</h3>
            <p className="text-xs text-gray-700">
              Anda akan menghapus sesi <strong>{deleteTarget.code}</strong> — <strong>{deleteTarget.student}</strong>.
            </p>
            {deleteTarget.assessors.some((a) => a.scored) && (
              <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-lg text-xs font-semibold">
                ⚠️ PERINGATAN: Sesi ini sudah memiliki skor penguji! Penghapusan bersifat permanen.
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">
                Ketik kode sesi (<strong className="font-mono text-rose-700">{deleteTarget.code}</strong>) untuk konfirmasi:
              </label>
              <input value={deleteConfirmCode} onChange={(e) => { setDeleteConfirmCode(e.target.value); setDeleteError('') }} className="w-full border border-rose-300 rounded-lg px-3 py-2 text-sm font-mono" />
              {deleteError && (
                <p className="mt-2 p-2 rounded bg-rose-50 border border-rose-300 text-xs text-rose-800 font-medium">
                  {deleteError}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-xs text-gray-600 hover:bg-gray-100 rounded-lg">Batal</button>
              <button disabled={submitting} onClick={handleConfirmDelete} className="px-4 py-2 text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded-lg">
                {submitting ? 'Menghapus...' : 'Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: TAMBAH USER BARU ==================== */}
      {addUserOpen && (
        <div className="no-print fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateUser} className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-gray-900">Tambah Penguji / Superadmin Baru</h3>
              <button type="button" onClick={() => setAddUserOpen(false)} className="text-gray-400 text-lg">&times;</button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Lengkap + Gelar (Display Name)</label>
              <input value={newUserNama} onChange={(e) => setNewUserNama(e.target.value)} required placeholder="Dr. Contoh Nama, S.K.M., M.K.M." className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email Login</label>
              <input type="email" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} required placeholder="nama@upnvj.ac.id" className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Role</label>
                <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value as 'dosen' | 'superadmin')} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="dosen">Dosen</option>
                  <option value="superadmin">Superadmin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Password Awal</label>
                <input value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} required className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAddUserOpen(false)} className="px-4 py-2 text-xs text-gray-600 hover:bg-gray-100 rounded-lg">Batal</button>
              <button type="submit" disabled={submitting} className="px-4 py-2 text-xs bg-purple-700 text-white font-semibold rounded-lg">
                {submitting ? 'Membuat...' : 'Simpan User ke Supabase'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast */}
      {toastMsg && (
        <div className="no-print fixed bottom-5 right-5 max-w-md bg-gray-900 text-white text-xs px-4 py-3 rounded-xl shadow-xl border border-gray-700 z-50">
          {toastMsg}
        </div>
      )}
    </div>
  )
}
