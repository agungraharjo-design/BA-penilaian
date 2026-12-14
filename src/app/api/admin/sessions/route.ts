import { NextRequest, NextResponse } from 'next/server'
import { verifySuperadmin, MODULE_META, type ModKey } from '@/lib/admin/auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

interface ProfileRow {
  id: string
  email: string
  full_name: string
  role: string
}

function matchProfile(input: string, profiles: ProfileRow[]): ProfileRow | null {
  const q = (input || '').trim().toLowerCase()
  if (!q) return null
  return (
    profiles.find((p) => (p.full_name || '').trim().toLowerCase() === q) ||
    profiles.find((p) => (p.email || '').trim().toLowerCase() === q) ||
    profiles.find((p) => (p.full_name || '').toLowerCase().includes(q)) ||
    null
  )
}

export async function POST(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin, profile: actor } = auth

  const body = await req.json()
  const items: Array<Record<string, unknown>> = Array.isArray(body.items) ? body.items : [body]
  const addOnly: boolean = body.addOnly !== false

  const { data: allProfiles } = await admin.from('profiles').select('id, email, full_name, role')
  const profiles: ProfileRow[] = allProfiles || []

  // Existing codes/nims for addOnly check
  const [{ data: existingGroups }, { data: existingS2 }] = await Promise.all([
    admin.from('pbl_groups').select('id, code'),
    admin.from('s2_sessions').select('id, exam_type, student_nim'),
  ])
  const existingGroupCodes = new Set((existingGroups || []).map((g) => (g.code || '').toUpperCase()))
  const existingS2Keys = new Set((existingS2 || []).map((s) => `${s.exam_type}|${(s.student_nim || '').trim()}`))

  const results: Array<{ code: string; status: 'inserted' | 'skipped' | 'error'; message?: string; id?: string }> = []

  for (const raw of items) {
    const modKey = raw.modKey as ModKey
    const meta = MODULE_META[modKey]
    if (!meta) {
      results.push({ code: String(raw.code || '?'), status: 'error', message: 'Unknown module' })
      continue
    }

    const code = String(raw.code || '').trim()
    const student = String(raw.student || '').trim()
    const nim = String(raw.nim || '').trim()
    const judul = String(raw.judul || '').trim()
    const peminatan = String(raw.peminatan || '').trim()
    const examDate = String(raw.examDate || '').trim()
    const tanggal = String(raw.tanggal || '').trim()
    const venue = String(raw.venue || '').trim()
    const semester = String(raw.semester || 'Ganjil').trim()
    const academicYear = String(raw.academic_year || '2026/2027').trim()
    const assessorsInput = (raw.assessors || {}) as Record<string, string>

    if (meta.source === 'pbl_groups') {
      if (!code) {
        results.push({ code: '(kosong)', status: 'error', message: 'Kode sesi/kelompok wajib diisi' })
        continue
      }
      if (addOnly && existingGroupCodes.has(code.toUpperCase())) {
        results.push({ code, status: 'skipped', message: 'Sudah ada di DB (ADD-ONLY)' })
        continue
      }

      const { data: grp, error: grpErr } = await admin
        .from('pbl_groups')
        .insert({
          code,
          name: student || code,
          field_location: peminatan || (meta.type === 'group' ? judul : ''),
          semester,
          academic_year: academicYear,
          status: 'scheduled',
          hari_tanggal: tanggal,
          tanggal_ba: examDate || '',
          venue,
          title: judul,
          blueprint_version: meta.blueprint,
          created_by: actor.id,
          updated_by: actor.id,
        })
        .select('id')
        .single()

      if (grpErr || !grp) {
        results.push({ code, status: 'error', message: grpErr?.message || 'Insert group failed' })
        continue
      }
      existingGroupCodes.add(code.toUpperCase())

      // Insert members
      const memberRows: Array<{ group_id: string; nim: string; name: string; role: string; active: boolean }> = []
      if (meta.type === 'group') {
        const lines = String(raw.membersText || '')
          .split(/\r?\n|;/)
          .map((l) => l.trim())
          .filter(Boolean)
        for (const line of lines) {
          const parts = line.split(/,|-/).map((p) => p.trim())
          if (parts.length >= 2) {
            memberRows.push({ group_id: grp.id, nim: parts[0], name: parts.slice(1).join(' '), role: 'member', active: true })
          } else if (parts[0]) {
            memberRows.push({ group_id: grp.id, nim: '', name: parts[0], role: 'member', active: true })
          }
        }
      } else if (student || nim) {
        memberRows.push({ group_id: grp.id, nim, name: student || code, role: 'member', active: true })
      }
      if (memberRows.length > 0) {
        await admin.from('pbl_group_members').insert(memberRows)
      }

      // Insert assessors matching DB structure
      const assessorRows: Array<Record<string, unknown>> = []
      let seq = 1
      for (const slot of meta.assessors) {
        const nameVal = (assessorsInput[slot.key] || '').trim()
        if (!nameVal) continue
        const prof = matchProfile(nameVal, profiles)
        const displayName = prof ? prof.full_name : nameVal
        const email = prof ? prof.email : null
        const profileId = prof ? prof.id : null

        assessorRows.push({
          group_id: grp.id,
          assessor_role: slot.key,
          user_id: profileId,
          profile_id: profileId,
          display_name: displayName,
          email,
          sequence_no: seq++,
        })

        // S1 Sidang Skripsi: 3rd person (pembimbing_2 = Anggota Penguji II) also holds pembimbing_1
        if (modKey === 's1_sidang' && slot.key === 'pembimbing_2') {
          assessorRows.push({
            group_id: grp.id,
            assessor_role: 'pembimbing_1',
            user_id: profileId,
            profile_id: profileId,
            display_name: displayName,
            email,
            sequence_no: seq++,
          })
        }
      }
      if (assessorRows.length > 0) {
        await admin.from('pbl_assessors').insert(assessorRows)
      }

      results.push({ code, status: 'inserted', id: grp.id })
    } else {
      // S2 sessions
      const s2Key = `${meta.examType}|${nim}`
      if (addOnly && nim && existingS2Keys.has(s2Key)) {
        results.push({ code: code || nim, status: 'skipped', message: 'Sudah ada di DB (ADD-ONLY)' })
        continue
      }

      const { data: s2Row, error: s2Err } = await admin
        .from('s2_sessions')
        .insert({
          exam_type: meta.examType,
          status: 'scheduled',
          student_name: student,
          student_nim: nim,
          thesis_title: judul,
          specialization: peminatan || 'Magister Kesehatan Masyarakat',
          study_program: 'Program Studi Kesehatan Masyarakat Program Magister',
          degree_program: 'S2',
          semester,
          academic_year: academicYear,
          exam_date: /^\d{4}-\d{2}-\d{2}$/.test(examDate) ? examDate : null,
          hari_tanggal: tanggal,
          venue,
          rubric_version: meta.rubricVersion,
          created_by: actor.id,
          updated_by: actor.id,
        })
        .select('id')
        .single()

      if (s2Err || !s2Row) {
        results.push({ code: code || nim, status: 'error', message: s2Err?.message || 'Insert s2_sessions failed' })
        continue
      }
      if (nim) existingS2Keys.add(s2Key)

      const peopleRows: Array<Record<string, unknown>> = []
      let seq = 1
      for (const slot of meta.assessors) {
        const nameVal = (assessorsInput[slot.key] || '').trim()
        if (!nameVal) continue
        const prof = matchProfile(nameVal, profiles)
        peopleRows.push({
          session_id: s2Row.id,
          role: slot.key,
          user_id: prof ? prof.id : null,
          profile_id: prof ? prof.id : null,
          display_name: prof ? prof.full_name : nameVal,
          nip: '',
          email: prof?.email || '',
          sequence_no: seq++,
        })
      }
      if (peopleRows.length > 0) {
        const { error: pplErr } = await admin.from('s2_session_people').insert(peopleRows)
        if (pplErr) {
          results.push({ code: code || student || nim, status: 'error', message: `Sesi dibuat tapi gagal simpan penguji: ${pplErr.message}`, id: s2Row.id })
          continue
        }
      }
      results.push({ code: code || student || nim, status: 'inserted', id: s2Row.id })
    }
  }

  return NextResponse.json({ results })
}

export async function PATCH(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin, profile: actor } = auth

  const body = await req.json()
  const { action } = body

  // Bulk archive completed pbl_groups
  if (action === 'archive_completed') {
    const { data: groups } = await admin.from('pbl_groups').select('id, status, evidence').eq('status', 'completed')
    let count = 0
    for (const g of groups || []) {
      const ev = (g.evidence && typeof g.evidence === 'object' ? g.evidence : {}) as Record<string, unknown>
      if (ev.archived) continue
      await admin
        .from('pbl_groups')
        .update({ evidence: { ...ev, archived: true, archived_at: new Date().toISOString() }, updated_by: actor.id })
        .eq('id', g.id)
      count++
    }
    return NextResponse.json({ archivedCount: count })
  }

  const { id, source } = body as { id: string; source: 'pbl_groups' | 's2_sessions' }
  if (!id || !source) {
    return NextResponse.json({ error: 'Missing id or source' }, { status: 400 })
  }

  // Update status
  if (action === 'status') {
    const allowed = ['draft', 'scheduled', 'in_progress', 'completed', 'cancelled']
    if (!allowed.includes(body.status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    }
    const table = source === 'pbl_groups' ? 'pbl_groups' : 's2_sessions'
    const { error } = await admin.from(table).update({ status: body.status, updated_by: actor.id }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  }

  // Archive / Restore single session
  if (action === 'archive') {
    const archived = Boolean(body.archived)
    if (source === 'pbl_groups') {
      const { data: g } = await admin.from('pbl_groups').select('evidence').eq('id', id).single()
      const ev = (g?.evidence && typeof g.evidence === 'object' ? g.evidence : {}) as Record<string, unknown>
      const { error } = await admin
        .from('pbl_groups')
        .update({ evidence: { ...ev, archived, archived_at: archived ? new Date().toISOString() : null }, updated_by: actor.id })
        .eq('id', id)
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      return NextResponse.json({ ok: true })
    } else {
      // For s2_sessions, toggle cancelled/scheduled cleanly until dedicated archived column is migrated
      const nextStatus = archived ? 'cancelled' : 'scheduled'
      const { error } = await admin.from('s2_sessions').update({ status: nextStatus, updated_by: actor.id }).eq('id', id)
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      return NextResponse.json({ ok: true })
    }
  }

  // Swap penguji / edit schedule (also supports inserting missing penguji rows e.g. 0/0 draft sessions)
  if (action === 'swap_assessors') {
    const { examDate, tanggal, venue, assessors } = body as {
      examDate?: string
      tanggal?: string
      venue?: string
      assessors?: Array<{ id?: string; roleKey: string; nama: string }>
    }
    const { data: allProfiles } = await admin.from('profiles').select('id, email, full_name, role')
    const profiles: ProfileRow[] = allProfiles || []

    const table = source === 'pbl_groups' ? 'pbl_groups' : 's2_sessions'
    const patchMeta: Record<string, unknown> = { updated_by: actor.id }
    if (typeof tanggal === 'string') patchMeta.hari_tanggal = tanggal
    if (typeof venue === 'string') patchMeta.venue = venue
    if (typeof examDate === 'string') {
      if (source === 's2_sessions') {
        patchMeta.exam_date = /^\d{4}-\d{2}-\d{2}$/.test(examDate.trim()) ? examDate.trim() : null
      } else {
        patchMeta.tanggal_ba = examDate.trim()
      }
    }
    const { error: metaErr } = await admin.from(table).update(patchMeta).eq('id', id)
    if (metaErr) return NextResponse.json({ error: metaErr.message }, { status: 400 })

    if (Array.isArray(assessors)) {
      const aTable = source === 'pbl_groups' ? 'pbl_assessors' : 's2_session_people'
      let seq = 1
      for (const a of assessors) {
        const cleanName = (a.nama || '').trim()
        if (!cleanName) {
          seq++
          continue
        }
        const prof = matchProfile(cleanName, profiles)
        const basePayload = {
          display_name: prof ? prof.full_name : cleanName,
          email: prof?.email || '',
          user_id: prof ? prof.id : null,
          profile_id: prof ? prof.id : null,
        }
        if (a.id) {
          const { error: uErr } = await admin.from(aTable).update(basePayload).eq('id', a.id)
          if (uErr) return NextResponse.json({ error: uErr.message }, { status: 400 })
        } else if (source === 's2_sessions') {
          const { error: iErr } = await admin.from('s2_session_people').upsert(
            {
              session_id: id,
              role: a.roleKey,
              nip: '',
              sequence_no: seq,
              ...basePayload,
            },
            { onConflict: 'session_id,role' }
          )
          if (iErr) return NextResponse.json({ error: iErr.message }, { status: 400 })
        } else {
          const { error: iErr } = await admin.from('pbl_assessors').insert({
            group_id: id,
            assessor_role: a.roleKey,
            sequence_no: seq,
            ...basePayload,
          })
          if (iErr) return NextResponse.json({ error: iErr.message }, { status: 400 })
        }
        // Keep S1 Sidang pembimbing_1 in sync with pembimbing_2
        if (source === 'pbl_groups' && a.roleKey === 'pembimbing_2') {
          const { data: existingP1 } = await admin
            .from('pbl_assessors')
            .select('id')
            .eq('group_id', id)
            .eq('assessor_role', 'pembimbing_1')
            .maybeSingle()
          if (existingP1?.id) {
            await admin.from('pbl_assessors').update(basePayload).eq('id', existingP1.id)
          } else {
            await admin.from('pbl_assessors').insert({
              group_id: id,
              assessor_role: 'pembimbing_1',
              sequence_no: seq + 1,
              ...basePayload,
            })
          }
        }
        seq++
      }
    }
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}

export async function DELETE(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  // Prefer query params (never stripped by proxies/Vercel edge); fallback to JSON body
  let id = req.nextUrl.searchParams.get('id') || ''
  let source = (req.nextUrl.searchParams.get('source') || '') as 'pbl_groups' | 's2_sessions' | ''
  if (!id || !source) {
    try {
      const body = (await req.json()) as { id?: string; source?: 'pbl_groups' | 's2_sessions' }
      id = id || body.id || ''
      source = source || body.source || ''
    } catch {
      // ignore empty body
    }
  }
  if (!id || (source !== 'pbl_groups' && source !== 's2_sessions')) {
    return NextResponse.json({ error: 'Missing or invalid id / source' }, { status: 400 })
  }

  if (source === 'pbl_groups') {
    // Delete child score tables referencing pbl_group_members(id) without ON DELETE CASCADE
    const { data: members } = await admin.from('pbl_group_members').select('id').eq('group_id', id)
    const memberIds = (members || []).map((m) => m.id)
    if (memberIds.length > 0) {
      await admin.from('pbl_assessment_scores').delete().in('student_id', memberIds)
      await admin.from('pbl_peer_final_scores').delete().in('student_id', memberIds)
    }
    const { data: insts } = await admin.from('pbl_assessment_instances').select('id').eq('group_id', id)
    const instIds = (insts || []).map((i) => i.id)
    if (instIds.length > 0) {
      await admin.from('pbl_assessment_scores').delete().in('instance_id', instIds)
    }
    const { error } = await admin.from('pbl_groups').delete().eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  }

  const { error } = await admin.from('s2_sessions').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
