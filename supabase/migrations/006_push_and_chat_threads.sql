-- ============================================================
-- LIVE AI CLASSROOM — Web Push & In-App Notifications
-- Migration: 006_push_and_chat_threads (Additive Only)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
  endpoint    TEXT UNIQUE NOT NULL,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.in_app_notifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  role        TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'info',
  link_hash   TEXT,
  is_read     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_sub_user ON public.push_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_in_app_notif_user ON public.in_app_notifications (user_id, is_read, created_at DESC);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.in_app_notifications ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.push_subscriptions TO service_role;
GRANT ALL ON public.in_app_notifications TO service_role;
REVOKE ALL ON public.push_subscriptions, public.in_app_notifications FROM anon, authenticated;

DROP POLICY IF EXISTS "service_role_push_subscriptions" ON public.push_subscriptions;
CREATE POLICY "service_role_push_subscriptions" ON public.push_subscriptions FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_in_app_notifications" ON public.in_app_notifications;
CREATE POLICY "service_role_in_app_notifications" ON public.in_app_notifications FOR ALL TO service_role USING (true) WITH CHECK (true);
