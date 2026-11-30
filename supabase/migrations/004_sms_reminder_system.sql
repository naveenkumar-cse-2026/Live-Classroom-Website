-- ============================================================
-- LIVE AI CLASSROOM — AI Automated SMS Reminder System
-- Migration: 004_sms_reminder_system
-- ============================================================

CREATE TABLE IF NOT EXISTS public.exams (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  course_code    TEXT,
  exam_date      DATE NOT NULL,
  start_time     TEXT NOT NULL,
  venue          TEXT,
  department     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.personal_reminders (
  id             TEXT PRIMARY KEY,
  student_id     TEXT NOT NULL,
  message        TEXT NOT NULL,
  scheduled_at   TIMESTAMPTZ NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sms_templates (
  id             TEXT PRIMARY KEY,
  category       TEXT NOT NULL CHECK (category IN ('exam', 'assignment', 'class', 'otp')),
  template_text  TEXT NOT NULL,
  dlt_template_id TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sms_logs (
  id                  TEXT PRIMARY KEY,
  dedupe_key          TEXT UNIQUE NOT NULL,
  student_id          TEXT NOT NULL,
  phone               TEXT NOT NULL,
  category            TEXT NOT NULL CHECK (category IN ('exam', 'assignment', 'class', 'personal', 'otp')),
  message             TEXT NOT NULL,
  provider            TEXT NOT NULL,
  provider_message_id TEXT,
  status              TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'delivered', 'failed')),
  error_message       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sms_logs_student_id ON public.sms_logs (student_id);
CREATE INDEX IF NOT EXISTS idx_sms_logs_status ON public.sms_logs (status);
CREATE INDEX IF NOT EXISTS idx_personal_reminders_student ON public.personal_reminders (student_id, scheduled_at);

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.exams TO anon, authenticated;
GRANT ALL ON public.exams TO service_role;

GRANT ALL ON public.personal_reminders TO service_role;
REVOKE ALL ON public.personal_reminders FROM anon, authenticated;

GRANT ALL ON public.sms_templates TO service_role;
REVOKE ALL ON public.sms_templates FROM anon, authenticated;

GRANT ALL ON public.sms_logs TO service_role;
REVOKE ALL ON public.sms_logs FROM anon, authenticated;

DROP POLICY IF EXISTS "Allow public read exams" ON public.exams;
CREATE POLICY "Allow public read exams" ON public.exams FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Allow service_role all exams" ON public.exams;
CREATE POLICY "Allow service_role all exams" ON public.exams FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow service_role all personal_reminders" ON public.personal_reminders;
CREATE POLICY "Allow service_role all personal_reminders" ON public.personal_reminders FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow service_role all sms_templates" ON public.sms_templates;
CREATE POLICY "Allow service_role all sms_templates" ON public.sms_templates FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow service_role all sms_logs" ON public.sms_logs;
CREATE POLICY "Allow service_role all sms_logs" ON public.sms_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
