import { NextRequest, NextResponse } from 'next/server'
import { verifySuperadmin, detectPblGroupModKey, scoreToGrade, type ModKey } from '@/lib/admin/auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ROLE_LABELS: Record<string, string> = {
  penguji_1: 'Penguji 1',
  penguji_2: 'Penguji 2',
  pembimbing_1: 'Pembimbing',
  pembimbing_2: 'Anggota II / Pembimbing',
  ketua_penguji: 'Ketua Penguji',
  anggota_penguji_1: 'Anggota Penguji I',
  anggota_penguji_2: 'Anggota Penguji II',
  anggota_penguji_3: 'Anggota Penguji III',
}

async function fetchAllScores(admin: ReturnType<typeof import('@/lib/supabase/admin').createAdminClient>) {
  if (!admin) return []
  const all: Array<{ id: string; instance_id: string; final_raw_score: number | null; calculated_raw_score: number | null }> = []
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin
      .from('pbl_assessment_scores')
      .select('id, instance_id, final_raw_score, calculated_raw_score')
      .range(from, from + pageSize - 1)
    if (error || !data || data.length === 0) break
    all.push(...data)
    if (data.length < pageSize) break
  }
  return all
}

export async function GET(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  const [
    profilesRes,
    groupsRes,
    membersRes,
    assessorsRes,
    instancesRes,
    scores,
    s2SessionsRes,
    s2PeopleRes,
    s2ScoresRes,
  ] = await Promise.all([
    admin.from('profiles').select('id, email, full_name, role, created_at').order('full_name', { ascending: true }),
    admin.from('pbl_groups').select('id, code, name, field_location, semester, academic_year, status, hari_tanggal, tanggal_ba, start_time, end_time, venue, title, decision, blueprint_version, koordinator, koordinator_signature_path, evidence, created_at').order('code', { ascending: true }),
    admin.from('pbl_group_members').select('id, group_id, nim, name'),
    admin.from('pbl_assessors').select('id, group_id, assessor_role, display_name, nip, email, signature_path, sequence_no').order('sequence_no', { ascending: true }),
    admin.from('pbl_assessment_instances').select('id, group_id, component_code, assessor_role, status'),
    fetchAllScores(admin),
    admin.from('s2_sessions').select('id, exam_type, status, student_name, student_nim, thesis_title, specialization, semester, academic_year, exam_date, hari_tanggal, start_time, end_time, venue, decision, rubric_version, koordinator, koordinator_signature_path, created_at').order('created_at', { ascending: false }),
    admin.from('s2_session_people').select('id, session_id, role, display_name, nip, email, signature_path, sequence_no').order('sequence_no', { ascending: true }),
    admin.from('s2_scores').select('id, session_id, examiner_person_id, weight_snapshot, score'),
  ])

  const profiles = profilesRes.data || []
  const groups = groupsRes.data || []
  const members = membersRes.data || []
  const assessors = assessorsRes.data || []
  const instances = instancesRes.data || []
  const s2Sessions = s2SessionsRes.data || []
  const s2People = s2PeopleRes.data || []
  const s2Scores = s2ScoresRes.data || []

  // Group lookups
  const membersByGroup = new Map<string, typeof members>()
  for (const m of members) {
    const arr = membersByGroup.get(m.group_id) || []
    arr.push(m)
    membersByGroup.set(m.group_id, arr)
  }

  const assessorsByGroup = new Map<string, typeof assessors>()
  for (const a of assessors) {
    const arr = assessorsByGroup.get(a.group_id) || []
    arr.push(a)
    assessorsByGroup.set(a.group_id, arr)
  }

  // Instance -> average raw score across its pbl_assessment_scores rows
  const scoreSumByInstance = new Map<string, { count: number; sum: number }>()
  for (const sc of scores) {
    const raw = sc.final_raw_score ?? sc.calculated_raw_score
    if (raw === null || raw === undefined) continue
    const cur = scoreSumByInstance.get(sc.instance_id) || { count: 0, sum: 0 }
    cur.count += 1
    cur.sum += Number(raw)
    scoreSumByInstance.set(sc.instance_id, cur)
  }

  const instancesByGroup = new Map<string, typeof instances>()
  for (const inst of instances) {
    const arr = instancesByGroup.get(inst.group_id) || []
    arr.push(inst)
    instancesByGroup.set(inst.group_id, arr)
  }

  const sessions: Array<{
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
    assessors: Array<{
      id: string
      roleKey: string
      role: string
      nama: string
      nip: string
      scored: boolean
      signed: boolean
      score: number | null
    }>
    finalScore: number | null
    grade: string
    complete: boolean
  }> = []

  // 1. Build sessions from pbl_groups
  for (const g of groups) {
    const modKey = detectPblGroupModKey(g.code, g.blueprint_version)
    if (!modKey) continue
    const gMembers = membersByGroup.get(g.id) || []
    const gAssessorsRaw = assessorsByGroup.get(g.id) || []
    const gInsts = instancesByGroup.get(g.id) || []

    // For S1 Sidang, deduplicate pembimbing_1 when pembimbing_2 is the same person
    const gAssessors = modKey === 's1_sidang'
      ? gAssessorsRaw.filter(a => a.assessor_role !== 'pembimbing_1')
      : gAssessorsRaw

    const assessorItems = gAssessors.map((a) => {
      // Find assessment instances matching this assessor role
      const roleInsts = gInsts.filter((inst) => {
        if (!inst.assessor_role) return false
        if (inst.assessor_role === a.assessor_role) return true
        // S1 Sidang: pembimbing_2 also owns pembimbing_1 scores if present
        if (modKey === 's1_sidang' && a.assessor_role === 'pembimbing_2' && inst.assessor_role === 'pembimbing_1') return true
        return false
      })
      let totalScoreEntries = 0
      let sumPoints = 0
      let instWithScores = 0
      for (const inst of roleInsts) {
        const st = scoreSumByInstance.get(inst.id)
        if (st && st.count > 0) {
          totalScoreEntries += st.count
          sumPoints += st.sum / st.count
          instWithScores += 1
        }
      }
      const scored = totalScoreEntries > 0
      const avgScore = scored && instWithScores > 0 ? Math.round((sumPoints / instWithScores) * 100) / 100 : null
      let roleLabel = ROLE_LABELS[a.assessor_role] || a.assessor_role
      if (modKey === 's1_sidang') {
        if (a.assessor_role === 'penguji_1') roleLabel = 'Ketua Penguji'
        else if (a.assessor_role === 'penguji_2') roleLabel = 'Anggota Penguji I'
        else if (a.assessor_role === 'pembimbing_2') roleLabel = 'Anggota II / Pembimbing'
      } else if (modKey === 's1_sempro') {
        if (a.assessor_role === 'penguji_1') roleLabel = 'Penguji Utama'
        else if (a.assessor_role === 'penguji_2') roleLabel = 'Penguji Pendamping'
        else if (a.assessor_role === 'pembimbing_1') roleLabel = 'Anggota / Pembimbing'
      } else if (modKey === 'pbl3') {
        if (a.assessor_role === 'penguji_1') roleLabel = 'Penguji Seminar'
        else if (a.assessor_role === 'pembimbing_1') roleLabel = 'Dosen Pembimbing'
      }
      return {
        id: a.id,
        roleKey: a.assessor_role,
        role: roleLabel,
        nama: a.display_name || '-',
        nip: a.nip || '',
        scored,
        signed: !!a.signature_path,
        score: avgScore,
      }
    })

    const validScores = assessorItems.map(a => a.score).filter((x): x is number => x !== null)
    const finalScore = validScores.length > 0 && validScores.length === assessorItems.length
      ? Math.round((validScores.reduce((acc, v) => acc + v, 0) / validScores.length) * 100) / 100
      : null

    const isGroupMod = modKey === 'pbl1' || modKey === 'pbl2' || modKey === 'pbl3'
    const studentLabel = isGroupMod
      ? `${g.name || g.code}${g.field_location ? ' — ' + g.field_location : ''} (${gMembers.length} Mhs)`
      : (g.name || gMembers[0]?.name || g.code)
    const nimLabel = isGroupMod ? `${gMembers.length} Mhs` : (gMembers[0]?.nim || '-')
    const ev = (g.evidence && typeof g.evidence === 'object' ? g.evidence : {}) as Record<string, unknown>

    sessions.push({
      id: g.id,
      source: 'pbl_groups',
      modKey,
      code: g.code,
      student: studentLabel,
      nim: nimLabel,
      judul: g.title || g.field_location || '',
      peminatan: g.field_location || '',
      examDate: g.tanggal_ba || '',
      tanggal: g.hari_tanggal || g.tanggal_ba || '',
      venue: g.venue || '',
      semester: [g.semester, g.academic_year].filter(Boolean).join(' ') || 'Ganjil 2026/2027',
      sessionStatus: g.status || 'draft',
      archived: Boolean(ev.archived),
      decision: g.decision || '',
      hasKoordinatorSig: !!g.koordinator_signature_path,
      assessors: assessorItems,
      finalScore,
      grade: scoreToGrade(finalScore),
      complete: assessorItems.length > 0 && assessorItems.every(a => a.scored && a.signed),
    })
  }

  // 2. Build sessions from s2_sessions
  const s2PeopleBySession = new Map<string, typeof s2People>()
  for (const p of s2People) {
    const arr = s2PeopleBySession.get(p.session_id) || []
    arr.push(p)
    s2PeopleBySession.set(p.session_id, arr)
  }

  const s2ScoresByPerson = new Map<string, typeof s2Scores>()
  for (const sc of s2Scores) {
    const arr = s2ScoresByPerson.get(sc.examiner_person_id) || []
    arr.push(sc)
    s2ScoresByPerson.set(sc.examiner_person_id, arr)
  }

  const s2Counters: Record<string, number> = { proposal: 0, hasil: 0, sidang: 0 }
  for (const s of s2Sessions) {
    const et = (s.exam_type || 'proposal') as 'proposal' | 'hasil' | 'sidang'
    s2Counters[et] = (s2Counters[et] || 0) + 1
    const modKey: ModKey = et === 'hasil' ? 's2_hasil' : et === 'sidang' ? 's2_sidang' : 's2_proposal'
    const prefix = et === 'hasil' ? 'S2-HSL' : et === 'sidang' ? 'S2-SDG' : 'S2-PROP'
    const code = `${prefix}-${String(s2Counters[et]).padStart(2, '0')}`
    const people = s2PeopleBySession.get(s.id) || []

    const assessorItems = people.map((p) => {
      const pScores = s2ScoresByPerson.get(p.id) || []
      const scored = pScores.length > 0
      let total = 0
      if (scored) {
        const hasWeights = pScores.some(x => Number(x.weight_snapshot || 0) > 0)
        if (hasWeights) {
          total = pScores.reduce((acc, x) => acc + Number(x.score || 0) * Number(x.weight_snapshot || 0), 0)
          // Normalize if weights are percentages (e.g. sum ~100) vs fractions (~1)
          const wSum = pScores.reduce((acc, x) => acc + Number(x.weight_snapshot || 0), 0)
          if (wSum > 1.5) total = total / wSum
        } else {
          total = pScores.reduce((acc, x) => acc + Number(x.score || 0), 0) / pScores.length
        }
      }
      return {
        id: p.id,
        roleKey: p.role,
        role: ROLE_LABELS[p.role] || p.role,
        nama: p.display_name || '-',
        nip: p.nip || '',
        scored,
        signed: !!p.signature_path,
        score: scored ? Math.round(total * 100) / 100 : null,
      }
    })

    const validScores = assessorItems.map(a => a.score).filter((x): x is number => x !== null)
    const finalScore = validScores.length > 0 && validScores.length === assessorItems.length
      ? Math.round((validScores.reduce((acc, v) => acc + v, 0) / validScores.length) * 100) / 100
      : null

    sessions.push({
      id: s.id,
      source: 's2_sessions',
      modKey,
      code,
      student: s.student_name || '-',
      nim: s.student_nim || '-',
      judul: s.thesis_title || '',
      peminatan: s.specialization || 'Magister Kesmas',
      examDate: s.exam_date || '',
      tanggal: s.hari_tanggal || s.exam_date || '',
      venue: s.venue || '',
      semester: [s.semester, s.academic_year].filter(Boolean).join(' ') || 'Ganjil 2026/2027',
      sessionStatus: s.status || 'scheduled',
      archived: s.status === 'cancelled',
      decision: s.decision || '',
      hasKoordinatorSig: !!s.koordinator_signature_path,
      assessors: assessorItems,
      finalScore,
      grade: scoreToGrade(finalScore),
      complete: assessorItems.length > 0 && assessorItems.every(a => a.scored && a.signed),
    })
  }

  // Health check: missing NIPs
  const missingNipMap = new Map<string, number>()
  for (const s of sessions) {
    for (const a of s.assessors) {
      if (!a.nip) missingNipMap.set(a.nama, (missingNipMap.get(a.nama) || 0) + 1)
    }
  }
  const missingNips = Array.from(missingNipMap.entries())
    .map(([nama, count]) => ({ nama, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  return NextResponse.json(
    {
      profiles,
      sessions,
      health: {
        missingNips,
        unsignedWithScores: sessions
          .filter(s => !s.archived && s.assessors.some(a => a.scored && !a.signed))
          .map(s => ({ id: s.id, code: s.code, student: s.student, modKey: s.modKey })),
      },
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      },
    }
  )
}
