-- ============================================================================
-- Migration 009: Daily Attendance System (1 Official Record Per Student Per Day)
-- Additive-only, non-destructive migration. Preserves existing data & RLS.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.daily_attendance (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  reg_no TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  section TEXT NOT NULL DEFAULT '',
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT')),
  marked_by_id TEXT NOT NULL,
  marked_by_name TEXT NOT NULL DEFAULT '',
  marked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  publish_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_daily_attendance_student_date UNIQUE (student_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_att_date_class ON public.daily_attendance(attendance_date DESC, class_name, section);
CREATE INDEX IF NOT EXISTS idx_daily_att_student_date ON public.daily_attendance(student_id, attendance_date DESC);

ALTER TABLE public.daily_attendance ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.daily_attendance FROM anon, authenticated;
GRANT ALL ON public.daily_attendance TO service_role;

DROP POLICY IF EXISTS "service_role_all_daily_att" ON public.daily_attendance;
CREATE POLICY "service_role_all_daily_att" ON public.daily_attendance
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "student_read_own_published_daily_att" ON public.daily_attendance;
CREATE POLICY "student_read_own_published_daily_att" ON public.daily_attendance
  FOR SELECT TO authenticated
  USING (student_id = auth.uid()::text AND now() >= publish_at);
