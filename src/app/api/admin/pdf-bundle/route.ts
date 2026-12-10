import { NextRequest, NextResponse } from 'next/server'
import { verifySuperadmin, MODULE_META, scoreToGrade, type ModKey } from '@/lib/admin/auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  const { items } = (await req.json()) as {
    items: Array<{ id: string; source: 'pbl_groups' | 's2_sessions'; modKey: ModKey }>
  }
  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: 'No sessions selected' }, { status: 400 })
  }

  const bundles = []

  for (const item of items) {
    const meta = MODULE_META[item.modKey]
    if (!meta) continue

    if (item.source === 'pbl_groups') {
      const [gRes, mRes, aRes, iRes] = await Promise.all([
        admin.from('pbl_groups').select('*').eq('id', item.id).single(),
        admin.from('pbl_group_members').select('*').eq('group_id', item.id).order('name', { ascending: true }),
        admin.from('pbl_assessors').select('*').eq('group_id', item.id).order('sequence_no', { ascending: true }),
        admin.from('pbl_assessment_instances').select('*').eq('group_id', item.id),
      ])
      const g = gRes.data
      if (!g) continue
      const members = mRes.data || []
      const assessorsRaw = aRes.data || []
      const assessors = item.modKey === 's1_sidang'
        ? assessorsRaw.filter((a) => a.assessor_role !== 'pembimbing_1')
        : assessorsRaw
      const instances = iRes.data || []
      const instIds = instances.map((x) => x.id)

      let scoreRows: Array<{ id: string; instance_id: string; final_raw_score: number | null; calculated_raw_score: number | null }> = []
      if (instIds.length > 0) {
        const scRes = await admin
          .from('pbl_assessment_scores')
          .select('id, instance_id, final_raw_score, calculated_raw_score')
          .in('instance_id', instIds)
        scoreRows = scRes.data || []
      }

      const scoreIds = scoreRows.map((s) => s.id)
      let ratings: Array<{ assessment_score_id: string; criterion_id: string; level_value: number | null; criterion_points: number | null; evidence_note: string | null }> = []
      if (scoreIds.length > 0) {
        const rtRes = await admin
          .from('pbl_rubric_ratings')
          .select('assessment_score_id, criterion_id, level_value, criterion_points, evidence_note')
          .in('assessment_score_id', scoreIds)
        ratings = rtRes.data || []
      }

      const critIds = Array.from(new Set(ratings.map((r) => r.criterion_id).filter(Boolean)))
      const criteriaMap = new Map<string, { id: string; name: string; internal_weight: number; sequence_no: number }>()
      if (critIds.length > 0) {
        const crRes = await admin
          .from('pbl_rubric_criteria')
          .select('id, name, internal_weight, sequence_no')
          .in('id', critIds)
          .order('sequence_no', { ascending: true })
        for (const c of crRes.data || []) {
          criteriaMap.set(c.id, { id: c.id, name: c.name, internal_weight: Number(c.internal_weight || 0), sequence_no: Number(c.sequence_no || 0) })
        }
      }

      const assessorDetails = assessors.map((a) => {
        const roleInsts = instances.filter(
          (inst) =>
            inst.assessor_role === a.assessor_role ||
            (item.modKey === 's1_sidang' && a.assessor_role === 'pembimbing_2' && inst.assessor_role === 'pembimbing_1')
        )
        const roleInstIds = new Set(roleInsts.map((x) => x.id))
        const roleScoreRows = scoreRows.filter((sc) => roleInstIds.has(sc.instance_id))
        const roleScoreIds = new Set(roleScoreRows.map((sc) => sc.id))
        const roleRatings = ratings
          .filter((rt) => roleScoreIds.has(rt.assessment_score_id))
          .sort((x, y) => (criteriaMap.get(x.criterion_id)?.sequence_no || 0) - (criteriaMap.get(y.criterion_id)?.sequence_no || 0))

        const rows = roleRatings.map((rt, idx) => {
          const c = criteriaMap.get(rt.criterion_id)
          return {
            no: idx + 1,
            name: c?.name || `Kriteria ${idx + 1}`,
            bobot: c ? `${Math.round(c.internal_weight * 100)}%` : '-',
            level: rt.level_value,
            points: rt.criterion_points !== null ? Number(rt.criterion_points) : null,
            note: rt.evidence_note || '',
          }
        })
        const rawVals = roleScoreRows.map((s) => s.final_raw_score ?? s.calculated_raw_score).filter((x): x is number => x !== null && x !== undefined)
        const total = rawVals.length > 0
          ? Math.round((rawVals.reduce((acc, v) => acc + Number(v), 0) / rawVals.length) * 100) / 100
          : null
        return {
          roleKey: a.assessor_role,
          roleLabel: a.assessor_role,
          displayName: a.display_name || '-',
          nip: a.nip || '',
          signaturePath: a.signature_path || null,
          rows,
          total,
        }
      })

      const validTotals = assessorDetails.map((a) => a.total).filter((x): x is number => x !== null)
      const finalScore = validTotals.length > 0
        ? Math.round((validTotals.reduce((acc, v) => acc + v, 0) / validTotals.length) * 100) / 100
        : null

      bundles.push({
        id: g.id,
        modKey: item.modKey,
        moduleLabel: meta.label,
        code: g.code,
        student: g.name || members[0]?.name || g.code,
        nim: members.length === 1 ? members[0].nim : `${members.length} Mahasiswa`,
        members: members.map((m) => ({ nim: m.nim, name: m.name })),
        peminatan: g.field_location || '-',
        judul: g.title || '-',
        semester: g.semester || 'Ganjil',
        academicYear: g.academic_year || '2026/2027',
        hariTanggal: g.hari_tanggal || g.tanggal_ba || '-',
        waktu: g.start_time && g.end_time ? `${g.start_time} – ${g.end_time}` : (g.start_time || '-'),
        venue: g.venue || '-',
        decision: g.decision || '',
        reportNotes: g.report_notes || '',
        koordinator: g.koordinator || 'Dr. Suparni, S.T., M.K.K.',
        nipKoordinator: g.nip_koordinator || '197705072024212008',
        koordinatorSig: g.koordinator_signature_path || null,
        assessors: assessorDetails,
        finalScore,
        grade: scoreToGrade(finalScore),
      })
    } else {
      // S2 session
      const [sRes, pRes, scRes] = await Promise.all([
        admin.from('s2_sessions').select('*').eq('id', item.id).single(),
        admin.from('s2_session_people').select('*').eq('session_id', item.id).order('sequence_no', { ascending: true }),
        admin.from('s2_scores').select('*').eq('session_id', item.id),
      ])
      const s = sRes.data
      if (!s) continue
      const people = pRes.data || []
      const scores = scRes.data || []

      const assessorDetails = people.map((p) => {
        const pScores = scores.filter((sc) => sc.examiner_person_id === p.id)
        const rows = pScores.map((sc, idx) => ({
          no: idx + 1,
          name: sc.criterion_label_snapshot || sc.criterion_code || `Kriteria ${idx + 1}`,
          bobot: sc.weight_snapshot ? `${Number(sc.weight_snapshot) <= 1 ? Math.round(Number(sc.weight_snapshot) * 100) : Number(sc.weight_snapshot)}%` : '-',
          level: sc.score,
          points: sc.score !== null ? Number(sc.score) : null,
          note: sc.notes || '',
        }))
        let total: number | null = null
        if (pScores.length > 0) {
          const wSum = pScores.reduce((acc, x) => acc + Number(x.weight_snapshot || 0), 0)
          if (wSum > 0) {
            const rawSum = pScores.reduce((acc, x) => acc + Number(x.score || 0) * Number(x.weight_snapshot || 0), 0)
            total = Math.round((wSum > 1.5 ? rawSum / wSum : rawSum) * 100) / 100
          } else {
            total = Math.round((pScores.reduce((acc, x) => acc + Number(x.score || 0), 0) / pScores.length) * 100) / 100
          }
        }
        return {
          roleKey: p.role,
          roleLabel: p.role,
          displayName: p.display_name || '-',
          nip: p.nip || '',
          signaturePath: p.signature_path || null,
          rows,
          total,
        }
      })

      const validTotals = assessorDetails.map((a) => a.total).filter((x): x is number => x !== null)
      const finalScore = validTotals.length > 0
        ? Math.round((validTotals.reduce((acc, v) => acc + v, 0) / validTotals.length) * 100) / 100
        : null

      bundles.push({
        id: s.id,
        modKey: item.modKey,
        moduleLabel: meta.label,
        code: `${meta.examType?.toUpperCase() || 'S2'} — ${s.student_nim || ''}`,
        student: s.student_name || '-',
        nim: s.student_nim || '-',
        members: [{ nim: s.student_nim || '-', name: s.student_name || '-' }],
        peminatan: s.specialization || 'Magister Kesmas',
        judul: s.thesis_title || '-',
        semester: s.semester || 'Ganjil',
        academicYear: s.academic_year || '2026/2027',
        hariTanggal: s.hari_tanggal || s.exam_date || '-',
        waktu: s.start_time && s.end_time ? `${s.start_time} – ${s.end_time}` : (s.start_time || '-'),
        venue: s.venue || '-',
        decision: s.decision || '',
        reportNotes: s.report_notes || '',
        koordinator: s.koordinator || 'Dr. Suparni, S.T., M.K.K.',
        nipKoordinator: s.nip_koordinator || '',
        koordinatorSig: s.koordinator_signature_path || null,
        assessors: assessorDetails,
        finalScore,
        grade: scoreToGrade(finalScore),
      })
    }
  }

  return NextResponse.json({ bundles })
}
