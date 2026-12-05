'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { S2_EXAM_TYPE_CONFIGS, S2_EXAM_TYPE_ORDER, getS2Rubric } from '@/lib/s2/exam-types'

const CARD_ICONS: Record<string, string> = {
  proposal:
    'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  hasil:
    'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
  sidang:
    'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
}

const CARD_ACCENTS: Record<string, string> = {
  proposal: 'bg-emerald-100 group-hover:bg-emerald-900',
  hasil: 'bg-green-100 group-hover:bg-green-900',
  sidang: 'bg-teal-100 group-hover:bg-teal-800',
}

// S2 Kesmas selector menu: one entry per examination type. Each entry opens the
// session list of that type (/s2/sessions/[examType]); the sessions themselves
// stay on /s2/session/[id].
export default function S2SessionsPage() {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function loadCounts() {
      const { data, error } = await supabase.from('s2_sessions').select('exam_type')
      if (cancelled) return
      if (error) {
        console.error('Error loading S2 session counts:', error)
      } else {
        const next: Record<string, number> = {}
        for (const s of data || []) next[s.exam_type] = (next[s.exam_type] || 0) + 1
        setCounts(next)
      }
      setLoading(false)
    }
    loadCounts()
    return () => { cancelled = true }
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10 font-serif">
      <div className="w-full max-w-5xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6 text-center">
          <img
            src="/kop-surat-resize.png"
            alt="KOP UPN Veteran Jakarta"
            className="mx-auto mb-4"
            style={{ maxWidth: '100%', maxHeight: '100px', width: 'auto', height: 'auto' }}
          />
          <Link href="/program" className="text-sm text-green-800 hover:underline mb-2 inline-block">
            ← Kembali ke Pilih Program
          </Link>
          <h1 className="text-2xl font-bold uppercase">S2 Kesehatan Masyarakat</h1>
          <p className="text-sm text-gray-600">
            Seminar Proposal, Hasil &amp; Sidang Tesis Program Magister
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Program Studi Kesehatan Masyarakat Program Magister — Fakultas Ilmu Kesehatan UPN
            &ldquo;Veteran&rdquo; Jakarta
          </p>
        </div>

        {/* Selector: one card per examination type */}
        <div className="grid md:grid-cols-3 gap-6">
          {S2_EXAM_TYPE_ORDER.map((t) => {
            const cfg = S2_EXAM_TYPE_CONFIGS[t]
            const rubric = getS2Rubric(null, t)
            return (
              <Link
                key={t}
                href={`/s2/sessions/${t}`}
                className="group block bg-white rounded-xl shadow-lg p-6 border border-gray-200 hover:shadow-xl hover:border-green-300 transition-all duration-300"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`flex-shrink-0 w-14 h-14 rounded-xl flex items-center justify-center text-green-800 group-hover:text-white transition-colors ${CARD_ACCENTS[t]}`}
                  >
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={CARD_ICONS[t]} />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 leading-tight">{cfg.label}</h3>
                    <p className="text-xs text-gray-500 mt-2 font-sans">
                      {rubric.length} parameter penilaian
                      <br />
                      Ketua Penguji + 3 Anggota Penguji
                    </p>
                  </div>
                </div>
                <div className="mt-5 pt-4 border-t border-gray-100 flex items-center justify-between gap-3">
                  <span className="text-xs text-gray-500 font-sans">
                    {loading ? 'Memuat…' : `${counts[t] || 0} sesi`}
                  </span>
                  <span className="inline-flex items-center px-4 py-2 bg-green-900 text-white text-sm font-medium rounded-lg group-hover:bg-green-800 transition-colors font-sans">
                    Buka →
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
