-- ============================================================
-- LIVE AI CLASSROOM — Official CSE First Year (1-A) Timetable
-- Migration: 003_official_cse_1a_timetable
-- Academic Year: 2026-2027 | Semester: ODD | Effective: 06/10/2026
-- ============================================================

CREATE TABLE IF NOT EXISTS public.courses (
  short_name       TEXT PRIMARY KEY,
  course_code      TEXT,
  title            TEXT NOT NULL,
  credits          INTEGER,
  weekly_periods   INTEGER NOT NULL,
  is_lab_only      BOOLEAN NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.faculty (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  designation      TEXT NOT NULL,
  team_group       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.class_timetable (
  id               TEXT PRIMARY KEY,
  academic_year    TEXT NOT NULL DEFAULT '2026-2027',
  semester         TEXT NOT NULL DEFAULT 'ODD',
  class_name       TEXT NOT NULL DEFAULT 'First Year - 1-A',
  weekday          TEXT NOT NULL CHECK (weekday IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri')),
  period_number    INTEGER NOT NULL CHECK (period_number BETWEEN 1 AND 7),
  subject_short    TEXT NOT NULL REFERENCES public.courses(short_name),
  subject_display  TEXT NOT NULL,
  subject_code     TEXT,
  start_time       TEXT NOT NULL,
  end_time         TEXT NOT NULL,
  faculty_id       TEXT REFERENCES public.faculty(id),
  faculty_team_id  TEXT,
  session_type     TEXT NOT NULL CHECK (session_type IN ('THEORY', 'LAB', 'LIBRARY')),
  room             TEXT,
  effective_from   DATE NOT NULL DEFAULT '2026-10-06',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (academic_year, semester, class_name, weekday, period_number)
);

-- ============================================================
-- ROW LEVEL SECURITY (Students: Read-Only | Admin/Service: Write)
-- ============================================================
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_timetable ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.courses TO anon, authenticated;
GRANT ALL ON public.courses TO service_role;

GRANT SELECT ON public.faculty TO anon, authenticated;
GRANT ALL ON public.faculty TO service_role;

GRANT SELECT ON public.class_timetable TO anon, authenticated;
GRANT ALL ON public.class_timetable TO service_role;

DROP POLICY IF EXISTS "Allow public read courses" ON public.courses;
CREATE POLICY "Allow public read courses" ON public.courses FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Allow service_role all courses" ON public.courses;
CREATE POLICY "Allow service_role all courses" ON public.courses FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read faculty" ON public.faculty;
CREATE POLICY "Allow public read faculty" ON public.faculty FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Allow service_role all faculty" ON public.faculty;
CREATE POLICY "Allow service_role all faculty" ON public.faculty FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read class_timetable" ON public.class_timetable;
CREATE POLICY "Allow public read class_timetable" ON public.class_timetable FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Allow service_role all class_timetable" ON public.class_timetable;
CREATE POLICY "Allow service_role all class_timetable" ON public.class_timetable FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================
-- SEED OFFICIAL COURSES (9 Official Courses)
-- ============================================================
INSERT INTO public.courses (short_name, course_code, title, credits, weekly_periods, is_lab_only) VALUES
  ('ENG',     '26ENT101', 'English Language Proficiency',                  2, 4, false),
  ('MAT',     '26MAT101', 'Engineering Mathematics I',                     4, 6, false),
  ('TAM',     '26TAT101', 'Heritage of Tamils',                            1, 1, false),
  ('LTPSC',   '26CSI101', 'Logical Thinking and Problem Solving using C',  4, 9, false),
  ('AIT',     '26CSI102', 'AI Tools and Prompt Engineering',               4, 6, false),
  ('MEP LAB', '26CSL004', 'Modern Engineering Practices (Makerspace)',     2, 3, true),
  ('DT',      '26MEL001', 'Design Thinking',                               2, 4, false),
  ('IKS',     '26CYM003', 'Introduction to Indian Knowledge System',       1, 1, false),
  ('LIB',     NULL,       'Library',                                       NULL, 1, false)
ON CONFLICT (short_name) DO UPDATE SET
  course_code = EXCLUDED.course_code,
  title = EXCLUDED.title,
  credits = EXCLUDED.credits,
  weekly_periods = EXCLUDED.weekly_periods,
  is_lab_only = EXCLUDED.is_lab_only;

-- ============================================================
-- SEED OFFICIAL FACULTY (Including MEP LAB 3-Member Team)
-- ============================================================
INSERT INTO public.faculty (id, name, designation, team_group) VALUES
  ('fac-manivasagam',   'Mr. T. Manivasagam',    'AP/Eng',   NULL),
  ('fac-sangeetha',     'Ms. C. Sangeetha',      'AP/Maths', NULL),
  ('fac-suresh',        'Dr. R. Suresh',         'AP/Tamil', NULL),
  ('fac-srivim',        'Mr. M. Srivim',         'AP/CSE',   NULL),
  ('fac-janaki',        'Ms. R. Janaki',         'AP/CSE',   NULL),
  ('fac-balakrishnan',  'Dr. S. G. Balakrishnan', 'Prof/CSE', NULL),
  ('fac-dhanakodi',     'Dr. P. Dhanakodi',      'ASP/Chem', NULL),
  ('fac-senthilkumaran','Dr. P. Senthilkumaran', 'AP/Mech',  'TEAM_MEP_LAB'),
  ('fac-devakar',       'Mr. M. Devakar',        'AP/Civil', 'TEAM_MEP_LAB'),
  ('fac-suganya',       'Ms. I. R. Suganya',     'AP/EEE',   'TEAM_MEP_LAB')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  designation = EXCLUDED.designation,
  team_group = EXCLUDED.team_group;

-- ============================================================
-- SEED OFFICIAL 35 WEEKLY ACADEMIC PERIODS (Mon-Fri x P1-P7)
-- ============================================================
INSERT INTO public.class_timetable (id, weekday, period_number, subject_short, subject_display, subject_code, start_time, end_time, faculty_id, faculty_team_id, session_type, room) VALUES
  -- MONDAY
  ('cse1a-mon-p1', 'Mon', 1, 'DT',      'DT LAB',              '26MEL001', '09:20 AM', '10:15 AM', 'fac-balakrishnan', NULL,           'LAB',     NULL),
  ('cse1a-mon-p2', 'Mon', 2, 'DT',      'DT LAB',              '26MEL001', '10:15 AM', '11:10 AM', 'fac-balakrishnan', NULL,           'LAB',     NULL),
  ('cse1a-mon-p3', 'Mon', 3, 'DT',      'DT LAB',              '26MEL001', '11:10 AM', '12:00 PM', 'fac-balakrishnan', NULL,           'LAB',     NULL),
  ('cse1a-mon-p4', 'Mon', 4, 'MAT',     'MAT',                 '26MAT101', '12:50 PM', '01:45 PM', 'fac-sangeetha',    NULL,           'THEORY',  NULL),
  ('cse1a-mon-p5', 'Mon', 5, 'LTPSC',   'LTPSC LAB (L3)',      '26CSI101', '01:45 PM', '02:35 PM', 'fac-srivim',       NULL,           'LAB',     'L3'),
  ('cse1a-mon-p6', 'Mon', 6, 'LTPSC',   'LTPSC LAB (L3)',      '26CSI101', '02:50 PM', '03:40 PM', 'fac-srivim',       NULL,           'LAB',     'L3'),
  ('cse1a-mon-p7', 'Mon', 7, 'LTPSC',   'LTPSC LAB (L3)',      '26CSI101', '03:40 PM', '04:30 PM', 'fac-srivim',       NULL,           'LAB',     'L3'),
  -- TUESDAY
  ('cse1a-tue-p1', 'Tue', 1, 'MAT',     'MAT',                 '26MAT101', '09:20 AM', '10:15 AM', 'fac-sangeetha',    NULL,           'THEORY',  NULL),
  ('cse1a-tue-p2', 'Tue', 2, 'DT',      'DT',                  '26MEL001', '10:15 AM', '11:10 AM', 'fac-balakrishnan', NULL,           'THEORY',  NULL),
  ('cse1a-tue-p3', 'Tue', 3, 'ENG',     'ENG',                 '26ENT101', '11:10 AM', '12:00 PM', 'fac-manivasagam',  NULL,           'THEORY',  NULL),
  ('cse1a-tue-p4', 'Tue', 4, 'ENG',     'ENG',                 '26ENT101', '12:50 PM', '01:45 PM', 'fac-manivasagam',  NULL,           'THEORY',  NULL),
  ('cse1a-tue-p5', 'Tue', 5, 'MEP LAB', 'MEP LAB',             '26CSL004', '01:45 PM', '02:35 PM', NULL,               'TEAM_MEP_LAB', 'LAB',     NULL),
  ('cse1a-tue-p6', 'Tue', 6, 'MEP LAB', 'MEP LAB',             '26CSL004', '02:50 PM', '03:40 PM', NULL,               'TEAM_MEP_LAB', 'LAB',     NULL),
  ('cse1a-tue-p7', 'Tue', 7, 'MEP LAB', 'MEP LAB',             '26CSL004', '03:40 PM', '04:30 PM', NULL,               'TEAM_MEP_LAB', 'LAB',     NULL),
  -- WEDNESDAY
  ('cse1a-wed-p1', 'Wed', 1, 'AIT',     'AI TOOLS LAB (TLC-7)', '26CSI102', '09:20 AM', '10:15 AM', 'fac-janaki',      NULL,           'LAB',     'TLC-7'),
  ('cse1a-wed-p2', 'Wed', 2, 'AIT',     'AI TOOLS LAB (TLC-7)', '26CSI102', '10:15 AM', '11:10 AM', 'fac-janaki',      NULL,           'LAB',     'TLC-7'),
  ('cse1a-wed-p3', 'Wed', 3, 'AIT',     'AI TOOLS LAB (TLC-7)', '26CSI102', '11:10 AM', '12:00 PM', 'fac-janaki',      NULL,           'LAB',     'TLC-7'),
  ('cse1a-wed-p4', 'Wed', 4, 'LTPSC',   'LTPSC',               '26CSI101', '12:50 PM', '01:45 PM', 'fac-srivim',       NULL,           'THEORY',  NULL),
  ('cse1a-wed-p5', 'Wed', 5, 'LTPSC',   'LTPSC',               '26CSI101', '01:45 PM', '02:35 PM', 'fac-srivim',       NULL,           'THEORY',  NULL),
  ('cse1a-wed-p6', 'Wed', 6, 'MAT',     'MAT',                 '26MAT101', '02:50 PM', '03:40 PM', 'fac-sangeetha',    NULL,           'THEORY',  NULL),
  ('cse1a-wed-p7', 'Wed', 7, 'TAM',     'TAM',                 '26TAT101', '03:40 PM', '04:30 PM', 'fac-suresh',       NULL,           'THEORY',  NULL),
  -- THURSDAY
  ('cse1a-thu-p1', 'Thu', 1, 'AIT',     'AIT',                 '26CSI102', '09:20 AM', '10:15 AM', 'fac-janaki',       NULL,           'THEORY',  NULL),
  ('cse1a-thu-p2', 'Thu', 2, 'MAT',     'MAT',                 '26MAT101', '10:15 AM', '11:10 AM', 'fac-sangeetha',    NULL,           'THEORY',  NULL),
  ('cse1a-thu-p3', 'Thu', 3, 'IKS',     'IKS',                 '26CYM003', '11:10 AM', '12:00 PM', 'fac-dhanakodi',    NULL,           'THEORY',  NULL),
  ('cse1a-thu-p4', 'Thu', 4, 'LTPSC',   'LTPSC',               '26CSI101', '12:50 PM', '01:45 PM', 'fac-srivim',       NULL,           'THEORY',  NULL),
  ('cse1a-thu-p5', 'Thu', 5, 'LTPSC',   'LTPSC',               '26CSI101', '01:45 PM', '02:35 PM', 'fac-srivim',       NULL,           'THEORY',  NULL),
  ('cse1a-thu-p6', 'Thu', 6, 'ENG',     'ENG',                 '26ENT101', '02:50 PM', '03:40 PM', 'fac-manivasagam',  NULL,           'THEORY',  NULL),
  ('cse1a-thu-p7', 'Thu', 7, 'ENG',     'ENG',                 '26ENT101', '03:40 PM', '04:30 PM', 'fac-manivasagam',  NULL,           'THEORY',  NULL),
  -- FRIDAY
  ('cse1a-fri-p1', 'Fri', 1, 'LTPSC',   'LTPSC',               '26CSI101', '09:20 AM', '10:15 AM', 'fac-srivim',       NULL,           'THEORY',  NULL),
  ('cse1a-fri-p2', 'Fri', 2, 'LTPSC',   'LTPSC',               '26CSI101', '10:15 AM', '11:10 AM', 'fac-srivim',       NULL,           'THEORY',  NULL),
  ('cse1a-fri-p3', 'Fri', 3, 'LIB',     'LIB',                 NULL,       '11:10 AM', '12:00 PM', 'fac-suresh',       NULL,           'LIBRARY', NULL),
  ('cse1a-fri-p4', 'Fri', 4, 'MAT',     'MAT',                 '26MAT101', '12:50 PM', '01:45 PM', 'fac-sangeetha',    NULL,           'THEORY',  NULL),
  ('cse1a-fri-p5', 'Fri', 5, 'AIT',     'AIT',                 '26CSI102', '01:45 PM', '02:35 PM', 'fac-janaki',       NULL,           'THEORY',  NULL),
  ('cse1a-fri-p6', 'Fri', 6, 'AIT',     'AIT',                 '26CSI102', '02:50 PM', '03:40 PM', 'fac-janaki',       NULL,           'THEORY',  NULL),
  ('cse1a-fri-p7', 'Fri', 7, 'MAT',     'MAT',                 '26MAT101', '03:40 PM', '04:30 PM', 'fac-sangeetha',    NULL,           'THEORY',  NULL)
ON CONFLICT (academic_year, semester, class_name, weekday, period_number) DO UPDATE SET
  subject_short = EXCLUDED.subject_short,
  subject_display = EXCLUDED.subject_display,
  subject_code = EXCLUDED.subject_code,
  start_time = EXCLUDED.start_time,
  end_time = EXCLUDED.end_time,
  faculty_id = EXCLUDED.faculty_id,
  faculty_team_id = EXCLUDED.faculty_team_id,
  session_type = EXCLUDED.session_type,
  room = EXCLUDED.room;
