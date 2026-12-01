-- ============================================================================
-- Migration 007: Student Academic Analytics & Monitoring System
-- Additive-only, non-destructive migration. Preserves all existing records & RLS.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.academic_attendance (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  attendance_date DATE NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General',
  status TEXT NOT NULL CHECK (status IN ('Present', 'Absent', 'Late')),
  marked_by TEXT NOT NULL,
  marked_by_role TEXT NOT NULL CHECK (marked_by_role IN ('admin', 'teacher')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_acad_att_student ON public.academic_attendance(student_id, attendance_date DESC);

CREATE TABLE IF NOT EXISTS public.academic_marks (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  exam_id TEXT,
  exam_title TEXT NOT NULL,
  exam_type TEXT NOT NULL DEFAULT 'Internal',
  subject TEXT NOT NULL,
  max_marks NUMERIC NOT NULL DEFAULT 100,
  marks_obtained NUMERIC NOT NULL DEFAULT 0,
  recorded_by TEXT NOT NULL,
  recorded_by_role TEXT NOT NULL CHECK (recorded_by_role IN ('admin', 'teacher')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_acad_marks_student ON public.academic_marks(student_id, subject);

CREATE TABLE IF NOT EXISTS public.academic_audit_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  target_student_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_acad_audit_student ON public.academic_audit_logs(target_student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.academic_reports (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('student', 'class')),
  target_id TEXT NOT NULL,
  report_text TEXT NOT NULL,
  generated_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.academic_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.academic_attendance FROM anon, authenticated;
REVOKE ALL ON public.academic_marks FROM anon, authenticated;
REVOKE ALL ON public.academic_audit_logs FROM anon, authenticated;
REVOKE ALL ON public.academic_reports FROM anon, authenticated;

DROP POLICY IF EXISTS "service_role_all_acad_att" ON public.academic_attendance;
CREATE POLICY "service_role_all_acad_att" ON public.academic_attendance FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_acad_marks" ON public.academic_marks;
CREATE POLICY "service_role_all_acad_marks" ON public.academic_marks FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_acad_audit" ON public.academic_audit_logs;
CREATE POLICY "service_role_all_acad_audit" ON public.academic_audit_logs FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_acad_reports" ON public.academic_reports;
CREATE POLICY "service_role_all_acad_reports" ON public.academic_reports FOR ALL TO service_role USING (true) WITH CHECK (true);
