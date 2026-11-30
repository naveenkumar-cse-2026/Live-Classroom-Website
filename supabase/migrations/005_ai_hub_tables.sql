-- ============================================================
-- LIVE AI CLASSROOM — Maximum AI Integration (25 Capabilities)
-- Migration: 005_ai_hub_tables (Additive Only)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
  tool_id     TEXT NOT NULL,
  title       TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  sender          TEXT NOT NULL CHECK (sender IN ('user', 'assistant')),
  content         TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_generated_content (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
  tool_id      TEXT NOT NULL,
  title        TEXT NOT NULL,
  content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  approved     BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_quiz_attempts (
  id              TEXT PRIMARY KEY,
  student_id      TEXT NOT NULL,
  topic           TEXT NOT NULL,
  difficulty      TEXT NOT NULL DEFAULT 'medium',
  score           INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  details_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL,
  role          TEXT NOT NULL,
  tool_id       TEXT NOT NULL,
  model         TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  status        TEXT NOT NULL CHECK (status IN ('success', 'quota_exceeded', 'error')),
  tokens_est    INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_document_embeddings (
  id             TEXT PRIMARY KEY,
  source_id      TEXT NOT NULL,
  source_title   TEXT NOT NULL,
  chunk_index    INTEGER NOT NULL DEFAULT 0,
  chunk_text     TEXT NOT NULL,
  embedding_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_user_preferences (
  user_id                   TEXT PRIMARY KEY,
  preferred_language        TEXT NOT NULL DEFAULT 'English',
  learning_goals_json       JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_topics_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_conv_user ON public.ai_conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON public.ai_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user_day ON public.ai_usage_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_quiz_student ON public.ai_quiz_attempts (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_emb_source ON public.ai_document_embeddings (source_id);

ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_generated_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_document_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_user_preferences ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.ai_conversations TO service_role;
GRANT ALL ON public.ai_messages TO service_role;
GRANT ALL ON public.ai_generated_content TO service_role;
GRANT ALL ON public.ai_quiz_attempts TO service_role;
GRANT ALL ON public.ai_usage_logs TO service_role;
GRANT ALL ON public.ai_document_embeddings TO service_role;
GRANT ALL ON public.ai_user_preferences TO service_role;

REVOKE ALL ON public.ai_conversations, public.ai_messages, public.ai_generated_content,
  public.ai_quiz_attempts, public.ai_usage_logs, public.ai_document_embeddings,
  public.ai_user_preferences FROM anon, authenticated;

DROP POLICY IF EXISTS "service_role_ai_conversations" ON public.ai_conversations;
CREATE POLICY "service_role_ai_conversations" ON public.ai_conversations FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_ai_messages" ON public.ai_messages;
CREATE POLICY "service_role_ai_messages" ON public.ai_messages FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_ai_generated_content" ON public.ai_generated_content;
CREATE POLICY "service_role_ai_generated_content" ON public.ai_generated_content FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_ai_quiz_attempts" ON public.ai_quiz_attempts;
CREATE POLICY "service_role_ai_quiz_attempts" ON public.ai_quiz_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_ai_usage_logs" ON public.ai_usage_logs;
CREATE POLICY "service_role_ai_usage_logs" ON public.ai_usage_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_ai_document_embeddings" ON public.ai_document_embeddings;
CREATE POLICY "service_role_ai_document_embeddings" ON public.ai_document_embeddings FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_role_ai_user_preferences" ON public.ai_user_preferences;
CREATE POLICY "service_role_ai_user_preferences" ON public.ai_user_preferences FOR ALL TO service_role USING (true) WITH CHECK (true);
