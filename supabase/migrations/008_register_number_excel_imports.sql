-- ============================================================================
-- Migration 008: Register-Number Based Excel Attendance & Exam Marks Imports
-- Additive-only, non-destructive migration. Preserves existing tables & RLS.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.academic_import_history (
  id TEXT PRIMARY KEY,
  import_type TEXT NOT NULL CHECK (import_type IN ('attendance', 'marks')),
  file_name TEXT NOT NULL,
  sheet_name TEXT NOT NULL DEFAULT '',
  imported_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  unmatched_count INTEGER NOT NULL DEFAULT 0,
  imported_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.academic_attendance_summaries (
  student_id TEXT PRIMARY KEY,
  reg_no TEXT NOT NULL,
  present_days NUMERIC NOT NULL DEFAULT 0,
  absent_days NUMERIC NOT NULL DEFAULT 0,
  working_days NUMERIC NOT NULL DEFAULT 0,
  percentage NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_acad_att_sum_regno ON public.academic_attendance_summaries(UPPER(reg_no));

ALTER TABLE public.academic_import_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_attendance_summaries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.academic_import_history FROM anon, authenticated;
REVOKE ALL ON public.academic_attendance_summaries FROM anon, authenticated;

DROP POLICY IF EXISTS "service_role_all_acad_imports" ON public.academic_import_history;
CREATE POLICY "service_role_all_acad_imports" ON public.academic_import_history FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_acad_att_sum" ON public.academic_attendance_summaries;
CREATE POLICY "service_role_all_acad_att_sum" ON public.academic_attendance_summaries FOR ALL TO service_role USING (true) WITH CHECK (true);
