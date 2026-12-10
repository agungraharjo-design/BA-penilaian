import { NextRequest, NextResponse } from 'next/server'
import { verifySuperadmin } from '@/lib/admin/auth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  const { data, error } = await admin
    .from('profiles')
    .select('id, email, full_name, role, created_at')
    .order('full_name', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ profiles: data || [] })
}

export async function POST(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  const { email, full_name, role, password } = (await req.json()) as {
    email: string
    full_name: string
    role: 'dosen' | 'superadmin' | 'mahasiswa'
    password?: string
  }

  if (!email?.trim() || !full_name?.trim()) {
    return NextResponse.json({ error: 'Email dan Nama Lengkap + Gelar wajib diisi' }, { status: 400 })
  }
  const safeRole = ['dosen', 'superadmin', 'mahasiswa'].includes(role) ? role : 'dosen'
  const initPassword = (password || '').trim() || 'sidangskripsi2026'

  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password: initPassword,
    email_confirm: true,
    user_metadata: {
      full_name: full_name.trim(),
      role: safeRole,
    },
  })

  if (authErr || !created?.user) {
    return NextResponse.json({ error: authErr?.message || 'Gagal membuat user Auth' }, { status: 400 })
  }

  const { error: profErr } = await admin.from('profiles').upsert({
    id: created.user.id,
    email: email.trim().toLowerCase(),
    full_name: full_name.trim(),
    role: safeRole,
  })

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 400 })
  }

  return NextResponse.json({
    ok: true,
    user: { id: created.user.id, email: email.trim().toLowerCase(), full_name: full_name.trim(), role: safeRole },
  })
}

export async function PATCH(req: NextRequest) {
  const auth = await verifySuperadmin(req)
  if ('error' in auth) return auth.error
  const { admin } = auth

  const { id, role, full_name } = (await req.json()) as {
    id: string
    role?: 'dosen' | 'superadmin' | 'mahasiswa'
    full_name?: string
  }

  if (!id) return NextResponse.json({ error: 'Missing user id' }, { status: 400 })

  const profilePatch: Record<string, string> = {}
  const metaPatch: Record<string, string> = {}
  if (role && ['dosen', 'superadmin', 'mahasiswa'].includes(role)) {
    profilePatch.role = role
    metaPatch.role = role
  }
  if (typeof full_name === 'string' && full_name.trim()) {
    profilePatch.full_name = full_name.trim()
    metaPatch.full_name = full_name.trim()
  }

  const { error: pErr } = await admin.from('profiles').update(profilePatch).eq('id', id)
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 })

  // Sync auth.users metadata as well
  const { data: existingAuth } = await admin.auth.admin.getUserById(id)
  const mergedMeta = { ...(existingAuth?.user?.user_metadata || {}), ...metaPatch }
  await admin.auth.admin.updateUserById(id, { user_metadata: mergedMeta })

  return NextResponse.json({ ok: true })
}
