-- ============================================================
-- S2 KESMAS - TEST session: Seminar Hasil Tesis (Ammy Fahmy Myala, 2510722014)
-- Added 2026-12-05 to test the "Seminar Hasil Tesis" sub-menu
-- (rubric hasil-v1, 10 parameters, 4 penguji).
--
-- Insert-only: creates 1 session + 4 examiners and touches no other row.
-- The same student already has the Seminar Proposal session 54e72afd-...
-- with the same four dosen.
--
-- Examiner names are spelled exactly like the dosen accounts
-- (profiles.full_name = DOSEN_WHITELIST), so the page's name matching gives
-- each dosen only their own "Penilaian ..." tab:
--   apriningsih@upnvj.ac.id  -> Ketua Penguji
--   laily.hanifah@...        -> Anggota Penguji 1
--   yunitaraeni@...          -> Anggota Penguji 2
--   h.iswanto@...            -> Anggota Penguji 3
--
-- NIP: Dr. Apriningsih follows nip_koordinator (197604102021212009); the
-- other three reuse the values already stored on their other S2 rows.
-- ============================================================

with ins as (
  insert into public.s2_sessions (
    exam_type, status, student_name, student_nim, thesis_title, specialization,
    study_program, degree_program, semester, academic_year, venue, rubric_version
  ) values (
    'hasil', 'scheduled', 'Ammy Fahmy Myala', '2510722014',
    'Analisis Kesiapan Teknologi Smart Posyandu Berbasis JakAntro dan Faktor yang Berkaitan Dengan Capaian Pelaporan Dalam Pencegahan Stunting di Jakarta Timur',
    'Kesehatan Reproduksi',
    'Kesehatan Masyarakat', 'Program Magister', 'Genap', '2025/2026',
    'Ruang Sidang FIKES', 'hasil-v1'
  )
  returning id
)
insert into public.s2_session_people (session_id, role, display_name, nip, email, user_id, profile_id, sequence_no)
select ins.id, v.role, v.disp, v.nip, v.email, p.id, p.id, v.seq
from ins
cross join lateral (values
  ('ketua_penguji',     'Dr. Apriningsih, M.K.M.',                  '197604102021212009', 'apriningsih@upnvj.ac.id',  1),
  ('anggota_penguji_1', 'Dr. Laily Hanifah, S.K.M, M.Kes.',         '197410202025212000',  'laily.hanifah@upnvj.ac.id', 2),
  ('anggota_penguji_2', 'Dr. Yunita Amraeni, S.K.M., M.K.M.',       '198508192024062000',  'yunitaraeni@upnvj.ac.id',   3),
  ('anggota_penguji_3', 'Prof. Dr. Acim Heri Iswanto, S.K.M, MARS', '197707062025211000',  'h.iswanto@upnvj.ac.id',     4)
) as v(role, disp, nip, email, seq)
left join public.profiles p on p.email = v.email;
