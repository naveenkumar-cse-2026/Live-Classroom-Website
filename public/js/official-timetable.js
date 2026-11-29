// =========================================================================
// OFFICIAL COLLEGE TIMETABLE — CSE FIRST YEAR (SECTION A)
// Single Source of Truth (2026–2027 | ODD Semester | Effective: 06/10/2026)
// =========================================================================

export const OFFICIAL_TIMETABLE_META = {
  department: 'Computer Science and Engineering (CSE)',
  academicYear: '2026–2027',
  semester: 'ODD',
  className: 'First Year – 1-A',
  effectiveDate: '06/10/2026',
  timezone: 'Asia/Kolkata',
  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  dayLabels: {
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
  },
};

export const OFFICIAL_PERIOD_TIMINGS = [
  { kind: 'PERIOD', period: 1, label: 'Period 1', start: '09:20 AM', end: '10:15 AM', startMin: 560, endMin: 615 },
  { kind: 'PERIOD', period: 2, label: 'Period 2', start: '10:15 AM', end: '11:10 AM', startMin: 615, endMin: 670 },
  { kind: 'PERIOD', period: 3, label: 'Period 3', start: '11:10 AM', end: '12:00 PM', startMin: 670, endMin: 720 },
  { kind: 'BREAK',  period: null, key: 'LUNCH', label: 'Lunch Break', start: '12:00 PM', end: '12:50 PM', startMin: 720, endMin: 770, banner: 'LUNCH BREAK – 12:00 PM to 12:50 PM' },
  { kind: 'PERIOD', period: 4, label: 'Period 4', start: '12:50 PM', end: '01:45 PM', startMin: 770, endMin: 825 },
  { kind: 'PERIOD', period: 5, label: 'Period 5', start: '01:45 PM', end: '02:35 PM', startMin: 825, endMin: 875 },
  { kind: 'BREAK',  period: null, key: 'SHORT', label: 'Short Break', start: '02:35 PM', end: '02:50 PM', startMin: 875, endMin: 890, banner: 'SHORT BREAK – 2:35 PM to 2:50 PM' },
  { kind: 'PERIOD', period: 6, label: 'Period 6', start: '02:50 PM', end: '03:40 PM', startMin: 890, endMin: 940 },
  { kind: 'PERIOD', period: 7, label: 'Period 7', start: '03:40 PM', end: '04:30 PM', startMin: 940, endMin: 990 },
];

export const OFFICIAL_COURSES = [
  {
    shortName: 'ENG',
    courseCode: '26ENT101',
    title: 'English Language Proficiency',
    credits: 2,
    expectedPeriods: 4,
    faculty: [{ id: 'fac-manivasagam', name: 'Mr. T. Manivasagam', designation: 'AP/Eng' }],
    isTeam: false,
  },
  {
    shortName: 'MAT',
    courseCode: '26MAT101',
    title: 'Engineering Mathematics I',
    credits: 4,
    expectedPeriods: 6,
    faculty: [{ id: 'fac-sangeetha', name: 'Ms. C. Sangeetha', designation: 'AP/Maths' }],
    isTeam: false,
  },
  {
    shortName: 'TAM',
    courseCode: '26TAT101',
    title: 'Heritage of Tamils',
    credits: 1,
    expectedPeriods: 1,
    faculty: [{ id: 'fac-suresh', name: 'Dr. R. Suresh', designation: 'AP/Tamil' }],
    isTeam: false,
  },
  {
    shortName: 'LTPSC',
    courseCode: '26CSI101',
    title: 'Logical Thinking and Problem Solving using C',
    credits: 4,
    expectedPeriods: 9,
    faculty: [{ id: 'fac-srivim', name: 'Mr. M. Srivim', designation: 'AP/CSE' }],
    isTeam: false,
  },
  {
    shortName: 'AIT',
    courseCode: '26CSI102',
    title: 'AI Tools and Prompt Engineering',
    credits: 4,
    expectedPeriods: 6,
    faculty: [{ id: 'fac-janaki', name: 'Ms. R. Janaki', designation: 'AP/CSE' }],
    isTeam: false,
  },
  {
    shortName: 'MEP LAB',
    courseCode: '26CSL004',
    title: 'Modern Engineering Practices (Makerspace)',
    credits: 2,
    expectedPeriods: 3,
    faculty: [
      { id: 'fac-senthilkumaran', name: 'Dr. P. Senthilkumaran', designation: 'AP/Mech' },
      { id: 'fac-devakar', name: 'Mr. M. Devakar', designation: 'AP/Civil' },
      { id: 'fac-suganya', name: 'Ms. I. R. Suganya', designation: 'AP/EEE' },
    ],
    isTeam: true,
  },
  {
    shortName: 'DT',
    courseCode: '26MEL001',
    title: 'Design Thinking',
    credits: 2,
    expectedPeriods: 4,
    faculty: [{ id: 'fac-balakrishnan', name: 'Dr. S. G. Balakrishnan', designation: 'Prof/CSE' }],
    isTeam: false,
  },
  {
    shortName: 'IKS',
    courseCode: '26CYM003',
    title: 'Introduction to Indian Knowledge System',
    credits: 1,
    expectedPeriods: 1,
    faculty: [{ id: 'fac-dhanakodi', name: 'Dr. P. Dhanakodi', designation: 'ASP/Chem' }],
    isTeam: false,
  },
  {
    shortName: 'LIB',
    courseCode: null,
    title: 'Library',
    credits: null,
    expectedPeriods: 1,
    faculty: [{ id: 'fac-suresh', name: 'Dr. R. Suresh', designation: 'AP/Tamil' }],
    isTeam: false,
  },
];

const RAW_WEEKLY_GRID = {
  Mon: [
    { period: 1, shortName: 'DT',      display: 'DT LAB',               sessionType: 'LAB',     room: '' },
    { period: 2, shortName: 'DT',      display: 'DT LAB',               sessionType: 'LAB',     room: '' },
    { period: 3, shortName: 'DT',      display: 'DT LAB',               sessionType: 'LAB',     room: '' },
    { period: 4, shortName: 'MAT',     display: 'MAT',                  sessionType: 'THEORY',  room: '' },
    { period: 5, shortName: 'LTPSC',   display: 'LTPSC LAB (L3)',       sessionType: 'LAB',     room: 'L3' },
    { period: 6, shortName: 'LTPSC',   display: 'LTPSC LAB (L3)',       sessionType: 'LAB',     room: 'L3' },
    { period: 7, shortName: 'LTPSC',   display: 'LTPSC LAB (L3)',       sessionType: 'LAB',     room: 'L3' },
  ],
  Tue: [
    { period: 1, shortName: 'MAT',     display: 'MAT',                  sessionType: 'THEORY',  room: '' },
    { period: 2, shortName: 'DT',      display: 'DT',                   sessionType: 'THEORY',  room: '' },
    { period: 3, shortName: 'ENG',     display: 'ENG',                  sessionType: 'THEORY',  room: '' },
    { period: 4, shortName: 'ENG',     display: 'ENG',                  sessionType: 'THEORY',  room: '' },
    { period: 5, shortName: 'MEP LAB', display: 'MEP LAB',              sessionType: 'LAB',     room: '' },
    { period: 6, shortName: 'MEP LAB', display: 'MEP LAB',              sessionType: 'LAB',     room: '' },
    { period: 7, shortName: 'MEP LAB', display: 'MEP LAB',              sessionType: 'LAB',     room: '' },
  ],
  Wed: [
    { period: 1, shortName: 'AIT',     display: 'AI TOOLS LAB (TLC-7)', sessionType: 'LAB',     room: 'TLC-7' },
    { period: 2, shortName: 'AIT',     display: 'AI TOOLS LAB (TLC-7)', sessionType: 'LAB',     room: 'TLC-7' },
    { period: 3, shortName: 'AIT',     display: 'AI TOOLS LAB (TLC-7)', sessionType: 'LAB',     room: 'TLC-7' },
    { period: 4, shortName: 'LTPSC',   display: 'LTPSC',                sessionType: 'THEORY',  room: '' },
    { period: 5, shortName: 'LTPSC',   display: 'LTPSC',                sessionType: 'THEORY',  room: '' },
    { period: 6, shortName: 'MAT',     display: 'MAT',                  sessionType: 'THEORY',  room: '' },
    { period: 7, shortName: 'TAM',     display: 'TAM',                  sessionType: 'THEORY',  room: '' },
  ],
  Thu: [
    { period: 1, shortName: 'AIT',     display: 'AIT',                  sessionType: 'THEORY',  room: '' },
    { period: 2, shortName: 'MAT',     display: 'MAT',                  sessionType: 'THEORY',  room: '' },
    { period: 3, shortName: 'IKS',     display: 'IKS',                  sessionType: 'THEORY',  room: '' },
    { period: 4, shortName: 'LTPSC',   display: 'LTPSC',                sessionType: 'THEORY',  room: '' },
    { period: 5, shortName: 'LTPSC',   display: 'LTPSC',                sessionType: 'THEORY',  room: '' },
    { period: 6, shortName: 'ENG',     display: 'ENG',                  sessionType: 'THEORY',  room: '' },
    { period: 7, shortName: 'ENG',     display: 'ENG',                  sessionType: 'THEORY',  room: '' },
  ],
  Fri: [
    { period: 1, shortName: 'LTPSC',   display: 'LTPSC',                sessionType: 'THEORY',  room: '' },
    { period: 2, shortName: 'LTPSC',   display: 'LTPSC',                sessionType: 'THEORY',  room: '' },
    { period: 3, shortName: 'LIB',     display: 'LIB',                  sessionType: 'LIBRARY', room: '' },
    { period: 4, shortName: 'MAT',     display: 'MAT',                  sessionType: 'THEORY',  room: '' },
    { period: 5, shortName: 'AIT',     display: 'AIT',                  sessionType: 'THEORY',  room: '' },
    { period: 6, shortName: 'AIT',     display: 'AIT',                  sessionType: 'THEORY',  room: '' },
    { period: 7, shortName: 'MAT',     display: 'MAT',                  sessionType: 'THEORY',  room: '' },
  ],
};

const COURSE_MAP = Object.fromEntries(OFFICIAL_COURSES.map((c) => [c.shortName, c]));
const PERIOD_MAP = Object.fromEntries(
  OFFICIAL_PERIOD_TIMINGS.filter((t) => t.kind === 'PERIOD').map((t) => [t.period, t])
);

export const OFFICIAL_TIMETABLE_SLOTS = OFFICIAL_TIMETABLE_META.workingDays.flatMap((day) =>
  RAW_WEEKLY_GRID[day].map((cell) => {
    const course = COURSE_MAP[cell.shortName];
    const timing = PERIOD_MAP[cell.period];
    const facultyText = course.faculty.map((f) => `${f.name} (${f.designation})`).join(' • ');
    return {
      id: `cse1a-${day.toLowerCase()}-p${cell.period}`,
      day,
      period: cell.period,
      shortName: cell.shortName,
      display: cell.display,
      title: course.title,
      courseCode: course.courseCode,
      credits: course.credits,
      sessionType: cell.sessionType,
      room: cell.room,
      start: timing.start,
      end: timing.end,
      startMin: timing.startMin,
      endMin: timing.endMin,
      slotLabel: `${timing.start} – ${timing.end}`,
      faculty: course.faculty,
      facultyText,
      isTeam: course.isTeam,
    };
  })
);

export function getCourseByShortName(shortName) {
  return COURSE_MAP[shortName] || null;
}

export function validateOfficialTimetable() {
  const courseCounts = {};
  for (const c of OFFICIAL_COURSES) courseCounts[c.shortName] = 0;

  for (const slot of OFFICIAL_TIMETABLE_SLOTS) {
    courseCounts[slot.shortName] = (courseCounts[slot.shortName] || 0) + 1;
  }

  const courseValidation = OFFICIAL_COURSES.map((c) => {
    const actual = courseCounts[c.shortName] || 0;
    return {
      shortName: c.shortName,
      courseCode: c.courseCode,
      title: c.title,
      credits: c.credits,
      expectedPeriods: c.expectedPeriods,
      actualPeriods: actual,
      matches: actual === c.expectedPeriods,
      faculty: c.faculty,
      isTeam: c.isTeam,
    };
  });

  // Faculty-wise period totals (MEP LAB counts as 3 periods for the team, not 3x3)
  const facultyMap = new Map();
  for (const slot of OFFICIAL_TIMETABLE_SLOTS) {
    for (const f of slot.faculty) {
      if (!facultyMap.has(f.id)) {
        facultyMap.set(f.id, {
          id: f.id,
          name: f.name,
          designation: f.designation,
          subjects: new Set(),
          totalPeriods: 0,
          labPeriods: 0,
          theoryPeriods: 0,
          slots: [],
        });
      }
      const entry = facultyMap.get(f.id);
      entry.subjects.add(slot.shortName);
      entry.totalPeriods += 1;
      if (slot.sessionType === 'LAB') entry.labPeriods += 1;
      else entry.theoryPeriods += 1;
      entry.slots.push(slot);
    }
  }

  const facultyValidation = [...facultyMap.values()].map((f) => ({
    ...f,
    subjects: [...f.subjects],
  }));

  const totalPeriods = OFFICIAL_TIMETABLE_SLOTS.length;
  const allCoursesMatch = courseValidation.every((c) => c.matches);
  const valid = totalPeriods === 35 && allCoursesMatch;

  return {
    valid,
    totalPeriods,
    expectedTotalPeriods: 35,
    courseValidation,
    facultyValidation,
  };
}

export function getOfficialISTStatus(slots = OFFICIAL_TIMETABLE_SLOTS, istInfo = null) {
  let day = istInfo?.day;
  let currentMinutes = istInfo?.currentMinutes;

  if (!day || typeof currentMinutes !== 'number') {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    });
    const parts = fmt.formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value || '';
    day = get('weekday');
    const h = parseInt(get('hour'), 10) || 0;
    const m = parseInt(get('minute'), 10) || 0;
    currentMinutes = h * 60 + m;
  }

  const isWeekend = day === 'Sat' || day === 'Sun';
  if (isWeekend) {
    return {
      status: 'WEEKEND',
      bannerText: 'No Regular Classes Today',
      currentPeriod: null,
      nextPeriod: null,
      activeBreak: null,
      day,
      currentMinutes,
    };
  }

  const daySlots = slots
    .filter((s) => s.day === day)
    .sort((a, b) => a.period - b.period);

  if (currentMinutes < 560) {
    return {
      status: 'BEFORE_CLASSES',
      bannerText: 'Classes Start at 9:20 AM',
      currentPeriod: null,
      nextPeriod: daySlots[0] || null,
      activeBreak: null,
      day,
      currentMinutes,
    };
  }

  if (currentMinutes >= 990) {
    return {
      status: 'COMPLETED',
      bannerText: "Today's Classes Completed",
      currentPeriod: null,
      nextPeriod: null,
      activeBreak: null,
      day,
      currentMinutes,
    };
  }

  // Check breaks first — NEVER show a subject as currently running during a break
  const activeBreak = OFFICIAL_PERIOD_TIMINGS.find(
    (t) => t.kind === 'BREAK' && currentMinutes >= t.startMin && currentMinutes < t.endMin
  );
  if (activeBreak) {
    const nextPeriod = daySlots.find((s) => s.startMin >= activeBreak.endMin) || null;
    return {
      status: activeBreak.key === 'LUNCH' ? 'LUNCH_BREAK' : 'SHORT_BREAK',
      bannerText: activeBreak.banner,
      currentPeriod: null,
      nextPeriod,
      activeBreak,
      day,
      currentMinutes,
    };
  }

  const currentPeriod = daySlots.find(
    (s) => currentMinutes >= s.startMin && currentMinutes < s.endMin
  ) || null;
  const nextPeriod = daySlots.find((s) => s.startMin > currentMinutes) || null;

  return {
    status: currentPeriod ? 'IN_CLASS' : 'BETWEEN',
    bannerText: currentPeriod
      ? `${currentPeriod.display} — ${currentPeriod.start} to ${currentPeriod.end}`
      : 'Transitioning to Next Period',
    currentPeriod,
    nextPeriod,
    activeBreak: null,
    day,
    currentMinutes,
  };
}
