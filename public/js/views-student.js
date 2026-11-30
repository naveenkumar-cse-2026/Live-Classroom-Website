import { store } from './store.js';
import { runAiPrecheckGrader } from './ai-engine.js';
import {
  OFFICIAL_TIMETABLE_META,
  OFFICIAL_PERIOD_TIMINGS,
  OFFICIAL_COURSES,
  OFFICIAL_TIMETABLE_SLOTS,
  validateOfficialTimetable,
  getOfficialISTStatus,
} from './official-timetable.js';
import {
  esc,
  showToast,
  openModal,
  closeModal,
  renderStudentBottomNav,
  renderSyncPill,
  downloadTextFile,
  downloadDataUrl,
  downloadFromUrl,
  getDeadlineBadge,
  getDeadlineDetails,
  getPushStatus,
  enableWebPushNotifications,
  disableWebPushNotifications,
  sendTestWebPush,
  openNotificationsDrawer,
} from './ui.js';

let activeCameraStream = null;
let timetableLiveTimer = null;
let selectedTimetableDay = null; // null defaults to current IST day
let studentTimetableTab = 'daily'; // 'daily' | 'weekly' | 'stats'

export function cleanupStudentViews() {
  if (timetableLiveTimer) {
    clearInterval(timetableLiveTimer);
    timetableLiveTimer = null;
  }
  if (activeCameraStream) {
    activeCameraStream.getTracks().forEach((t) => t.stop());
    activeCameraStream = null;
  }
}

export function getISTDateInfo() {
  const now = new Date();
  const istFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
  const parts = istFormatter.formatToParts(now);
  const getPart = (type) => parts.find((p) => p.type === type)?.value || '';

  const weekdayShort = getPart('weekday'); // 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'
  const hour = parseInt(getPart('hour'), 10) || 0;
  const minute = parseInt(getPart('minute'), 10) || 0;
  const currentMinutes = hour * 60 + minute;
  const dateStr = `${getPart('weekday')}, ${getPart('month')} ${getPart('day')}, ${getPart('year')}`;
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour > 12 ? hour - 12 : (hour === 0 ? 12 : hour);
  const timeStr = `${String(displayHour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${ampm}`;

  return {
    day: weekdayShort,
    hour,
    minute,
    currentMinutes,
    dateStr,
    timeStr,
  };
}

export function parseSlotMinutes(slotStr) {
  if (!slotStr) return null;
  const normalized = slotStr.replace(/(\d+)\.(\d+)/g, '$1:$2').trim();
  const parts = normalized.split(/\s*-\s*/);
  if (parts.length < 2) return null;

  const parseSingle = (timePart) => {
    let t = timePart.trim().toUpperCase();
    let isPM = t.includes('PM');
    let isAM = t.includes('AM');
    t = t.replace(/[AP]M/gi, '').trim();
    const [hStr, mStr] = t.split(':');
    let h = parseInt(hStr, 10);
    const m = parseInt(mStr || '0', 10);
    if (isNaN(h)) return 0;
    if (!isPM && !isAM) {
      if (h >= 1 && h <= 6) isPM = true;
    }
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;
    return h * 60 + m;
  };

  const start = parseSingle(parts[0]);
  const end = parseSingle(parts[1]);
  return { start, end };
}

function getStudentOrPrompt(container) {
  const student = store.getCurrentStudent();
  if (student) return student;
  const { settings } = store.state;
  container.innerHTML = `
    <div class="student-shell student-shell-frame min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-5">
      <div class="w-16 h-16 rounded-2xl bg-[#4A90E2]/10 border border-[#4A90E2]/30 text-[#4A90E2] flex items-center justify-center shadow-[0_0_25px_rgba(74,144,226,0.1)]">
        <span class="material-symbols-outlined text-[32px]">lock</span>
      </div>
      <div class="space-y-1.5">
        <h1 class="font-headline text-headline-sm text-[#172B4D]">Student Sign-In Required</h1>
        <p class="text-xs text-[#64748B]/70 max-w-xs mx-auto">
          Sign in with your student credentials registered by ${esc(settings.collegeName || 'your administrator')} to access the Student Portal.
        </p>
      </div>
      <div class="flex flex-col gap-2.5 w-full max-w-xs">
        <a href="#auth" class="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label shadow-[0_0_20px_rgba(74,144,226,0.2)]">
          Go to Student Login
        </a>
        <a href="#admin/login" class="w-full py-2.5 rounded-lg bg-[#F0F8FF] border border-[#4A90E2]/10 text-[#64748B] hover:text-[#172B4D] text-xs font-label">
          Administrator Login
        </a>
      </div>
    </div>
  `;
  return null;
}

/* =========================================================================
   LIVE CLASSROOM MODAL
   ========================================================================= */
function openLiveClassroomModal(classId) {
  const student = store.getCurrentStudent();
  if (!student) return;
  const cls = store.state.liveClasses.find((c) => c.id === classId);
  if (!cls) return;

  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 shadow-[0_0_50px_rgba(74,144,226,0.15)] overflow-hidden">
      <div class="px-5 py-4 border-b border-glass-border bg-gradient-to-r from-[#EBF4FF] to-[#E6F4FF] flex items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-full bg-success/20 border border-success/40 text-success font-code text-[10px] inline-flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-success animate-pulse"></span> LIVE SESSION
            </span>
            <span class="font-code text-xs text-neon-purple">${esc(cls.code)} ${cls.room ? `• ${esc(cls.room)}` : ''}</span>
          </div>
          <h3 class="font-headline text-title-lg text-[#172B4D] mt-1">${esc(cls.title)}</h3>
          <p class="text-xs text-[#64748B]/70">${esc(cls.instructor || 'Faculty')} • ${esc(cls.timeRange || '')}</p>
        </div>
        <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-[#F0F8FF] hover:bg-[#E6F4FF] text-[#64748B] flex items-center justify-center">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      <div class="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
        <div class="space-y-2">
          <h4 class="font-headline text-sm text-[#172B4D] flex items-center gap-1.5">
            <span class="material-symbols-outlined text-electric-violet text-[18px]">forum</span>
            Live Classroom Q&amp;A
          </h4>
          <div class="space-y-2 max-h-44 overflow-y-auto pr-1">
            ${(cls.qa || []).length === 0 ? `
              <p class="text-xs text-[#64748B]/60 p-3 rounded-lg bg-white/85 border border-glass-border">No questions posted yet. Ask a question below.</p>
            ` : (cls.qa || []).map((q) => `
              <div class="p-2.5 rounded-lg bg-[#F0F8FF] border border-[#4A90E2]/10 text-xs">
                <div class="flex items-center justify-between mb-0.5">
                  <span class="font-semibold text-[#172B4D]">${esc(q.author)} <span class="font-code text-[10px] text-neon-purple">${esc(q.regNo)}</span></span>
                  <span class="font-code text-[10px] text-[#64748B]/50">${esc(q.time)}</span>
                </div>
                <p class="text-[#64748B]/85">${esc(q.text)}</p>
              </div>
            `).join('')}
          </div>
          <form id="liveQaForm" class="flex items-center gap-2 pt-1">
            <input id="liveQaInput" type="text" required placeholder="Ask a live classroom question..." class="flex-1 px-3 py-2 rounded-lg bg-white/85 border border-glass-border text-[#172B4D] text-xs placeholder-[#64748B]/40 focus:border-[#4A90E2] outline-none" />
            <button type="submit" class="px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label flex items-center gap-1 border border-[#4A90E2]/35">
              <span class="material-symbols-outlined text-[15px]">send</span> Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  `, (host) => {
    host.querySelector('#liveQaForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const txt = host.querySelector('#liveQaInput').value.trim();
      if (!txt) return;
      await store.postLiveQA(classId, student.name, student.regNo, txt);
      showToast('Question posted!', 'purple');
      openLiveClassroomModal(classId);
    });
  });
}

/* =========================================================================
   SCREEN 2: STUDENT HOME DASHBOARD
   ========================================================================= */
export function renderStudentHome(container) {
  const student = getStudentOrPrompt(container);
  if (!student) return;

  const { settings, assignments, notices, materials, liveClasses, timetable, timetableImage, events } = store.state;
  const pendingCount = assignments.filter((a) => a.status === 'Pending').length;

  container.innerHTML = `
    <div class="theme-student min-h-screen">
      <div class="student-shell student-shell-frame pb-28 min-h-screen">
        <header class="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-indigo-100 px-5 py-3.5 flex items-center justify-between">
          <a href="#student/profile" class="flex items-center gap-3 group min-w-0">
            <div class="relative shrink-0">
              <div class="w-10 h-10 rounded-full bg-gradient-to-tr from-[#2563EB] via-[#4F46E5] to-[#7C3AED] p-[2px] shadow-sm">
                <div class="w-full h-full rounded-full bg-white flex items-center justify-center text-[#1E1B4B] font-headline text-sm font-bold overflow-hidden">
                  ${student.avatarDataUrl
                    ? `<img src="${esc(student.avatarDataUrl)}" class="w-full h-full object-cover" alt="${esc(student.name)}" />`
                    : esc(student.initials)}
                </div>
              </div>
              <span class="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white"></span>
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-code text-[11px] text-[#4F46E5] font-semibold">${esc(student.regNo)}</span>
                ${student.department ? `<span class="w-1 h-1 rounded-full bg-slate-300"></span><span class="text-[11px] text-slate-500 truncate max-w-[120px]">${esc(student.department)}</span>` : ''}
              </div>
              <h1 class="font-headline text-base font-bold text-[#1E1B4B] tracking-tight leading-none mt-0.5 truncate group-hover:text-[#4F46E5] transition-colors">Hi, ${esc(student.name)}</h1>
            </div>
          </a>

          <div class="flex items-center gap-2 shrink-0">
            <button id="notifBellBtn" type="button" aria-label="Notifications" class="btn-3d w-9 h-9 rounded-full bg-indigo-50/70 border border-indigo-100 flex items-center justify-center text-[#4F46E5] hover:bg-indigo-100 relative">
              <span class="material-symbols-outlined text-[20px]">notifications</span>
              ${notices.length > 0 ? `<span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#7C3AED]"></span>` : ''}
            </button>
          </div>
        </header>

        <main class="px-5 pt-5 space-y-6 animate-enter">
          <div class="flex items-center justify-between text-[11px] gap-2">
            <span class="font-code text-slate-500 truncate">${esc(settings.collegeName || 'Live AI Classroom')}</span>
            ${renderSyncPill()}
          </div>

          <!-- Real-Time Timetable Hero Banner (Theme 5 Gradient) -->
          <section class="student-gradient-hero card-3d relative rounded-2xl p-5 sm:p-6 overflow-hidden">
            <div class="flex items-center justify-between relative z-10 mb-3">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white font-code text-xs font-medium backdrop-blur-sm">
                <span class="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"></span>
                IST Real-Time Schedule
              </span>
              <span id="heroClockText" class="font-code text-xs text-indigo-100 font-medium"></span>
            </div>
            <div class="relative z-10">
              <h2 id="heroDayDateText" class="font-headline text-xl sm:text-2xl text-white font-bold tracking-tight"></h2>
              <p id="heroPeriodSummaryText" class="text-xs sm:text-sm text-indigo-100 mt-1"></p>
            </div>
          </section>

          <!-- Academic & Attendance Snapshot -->
          <section class="grid grid-cols-3 gap-3">
            <div class="student-card card-3d p-3.5 text-center">
              <span class="text-[11px] font-label text-slate-500 block">Attendance</span>
              <span class="font-code text-lg sm:text-xl font-bold text-[#4F46E5] mt-0.5 block">${Number(student.attendance ?? 0)}%</span>
            </div>
            <div class="student-card card-3d p-3.5 text-center">
              <span class="text-[11px] font-label text-slate-500 block">Pending Tasks</span>
              <span class="font-code text-lg sm:text-xl font-bold text-[#1E1B4B] mt-0.5 block">${pendingCount}</span>
            </div>
            <div class="student-card card-3d p-3.5 text-center">
              <span class="text-[11px] font-label text-slate-500 block">Study Files</span>
              <span class="font-code text-lg sm:text-xl font-bold text-[#7C3AED] mt-0.5 block">${materials.length}</span>
            </div>
          </section>

          <!-- Quick Actions -->
          <section>
            <div class="flex items-center justify-between mb-3">
              <h2 class="font-headline text-base font-bold text-[#1E1B4B]">Quick Actions</h2>
            </div>
            <div class="grid grid-cols-3 gap-3">
              <a href="#student/vault" class="student-card card-3d p-3.5 flex flex-col justify-between group">
                <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB]/10 to-[#4F46E5]/15 border border-indigo-200/70 text-[#4F46E5] flex items-center justify-center mb-2">
                  <span class="material-symbols-outlined text-[20px]">menu_book</span>
                </div>
                <div>
                  <h3 class="font-headline text-xs font-semibold text-[#1E1B4B]">Study Vault</h3>
                  <p class="text-[10px] text-slate-500 mt-0.5">${materials.length} files</p>
                </div>
              </a>

              <a href="#student/assignments" class="student-card card-3d p-3.5 flex flex-col justify-between group">
                <div class="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mb-2">
                  <span class="material-symbols-outlined text-[20px]">assignment</span>
                </div>
                <div>
                  <h3 class="font-headline text-xs font-semibold text-[#1E1B4B]">Assignments</h3>
                  <p class="text-[10px] text-slate-500 mt-0.5">${pendingCount} due</p>
                </div>
              </a>

              <a href="#student/assignments?tab=notices" class="student-card card-3d p-3.5 flex flex-col justify-between group">
                <div class="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-2">
                  <span class="material-symbols-outlined text-[20px]">campaign</span>
                </div>
                <div>
                  <h3 class="font-headline text-xs font-semibold text-[#1E1B4B]">Notices</h3>
                  <p class="text-[10px] text-slate-500 mt-0.5">${notices.length} alerts</p>
                </div>
              </a>
            </div>
          </section>

          <!-- Smart Academic Deadlines & Exams Dashboard -->
          ${(() => {
            const visibleAsgs = (assignments || []).filter((a) => !a.targetClass || a.targetClass === 'ALL' || (student.department && a.targetClass.toLowerCase().includes(student.department.toLowerCase())));
            const visibleExams = (store.state.exams || []).filter((ex) => !ex.targetClass || ex.targetClass === 'ALL' || (student.department && ex.targetClass.toLowerCase().includes(student.department.toLowerCase())));
            const pendingList = visibleAsgs.filter((a) => a.status === 'Pending').map((a) => ({ a, dl: getDeadlineDetails(a, 'assignment') }));
            const overdueCount = pendingList.filter((x) => x.dl.isOverdue).length;
            const todayCount = pendingList.filter((x) => x.dl.isToday).length;
            const completedCount = visibleAsgs.filter((a) => a.status !== 'Pending').length;
            return `
              <section id="smartDeadlinesDash" class="space-y-3">
                <div class="flex items-center justify-between">
                  <h2 class="font-headline text-base font-bold text-[#1E1B4B] flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-[#4F46E5] text-[20px]">event_upcoming</span>
                    <span>Smart Academic Deadlines</span>
                  </h2>
                  <a href="#student/assignments" class="text-xs font-code text-[#4F46E5] font-semibold hover:underline">View All</a>
                </div>
                <div class="grid grid-cols-4 gap-2 text-center">
                  <div class="student-card p-2.5"><span class="text-[10px] text-slate-500 block">Overdue</span><span class="font-code text-sm font-bold text-rose-600">${overdueCount}</span></div>
                  <div class="student-card p-2.5"><span class="text-[10px] text-slate-500 block">Today</span><span class="font-code text-sm font-bold text-amber-600">${todayCount}</span></div>
                  <div class="student-card p-2.5"><span class="text-[10px] text-slate-500 block">Done</span><span class="font-code text-sm font-bold text-emerald-600">${completedCount}</span></div>
                  <div class="student-card p-2.5"><span class="text-[10px] text-slate-500 block">Exams</span><span class="font-code text-sm font-bold text-[#7C3AED]">${visibleExams.length}</span></div>
                </div>
                ${pendingList.length > 0 ? `
                  <div class="space-y-2.5">
                    ${pendingList.slice(0, 3).map(({ a, dl }) => `
                      <div class="student-card card-3d p-3.5 flex items-center justify-between gap-3">
                        <div class="min-w-0">
                          <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-code text-[10px] font-semibold text-[#4F46E5]">${esc(a.course)}</span>
                            ${a.teacherName ? `<span class="text-[10px] text-slate-400">• ${esc(a.teacherName)}</span>` : ''}
                          </div>
                          <h3 class="font-headline text-sm font-bold text-[#1E1B4B] truncate">${esc(a.title)}</h3>
                          <p class="text-[11px] font-code text-slate-500 mt-0.5">Due: ${esc(dl.formattedDate)} ${dl.formattedTime ? '• ' + esc(dl.formattedTime) : ''}</p>
                          <p class="text-[11px] font-code font-semibold ${dl.isOverdue ? 'text-rose-600' : 'text-[#2563EB]'} mt-0.5" data-countdown-asg="${esc(a.id)}">Remaining: ${esc(dl.remainingText)}</p>
                        </div>
                        <div class="flex flex-col items-end gap-1.5 shrink-0">
                          <span class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold border ${dl.badgeTone}">${esc(dl.statusText)}</span>
                          <a href="#student/assignments" class="px-2.5 py-1 rounded-lg bg-indigo-50 text-[#4F46E5] text-[11px] font-semibold hover:bg-indigo-100">Open Details</a>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
                ${visibleExams.length > 0 ? `
                  <div class="space-y-2">
                    <h3 class="font-headline text-xs font-bold uppercase tracking-wider text-slate-500">Upcoming Examinations</h3>
                    ${visibleExams.slice(0, 3).map((ex) => {
                      const dl = getDeadlineDetails(ex, 'exam');
                      return `
                        <div class="student-card p-3 flex items-center justify-between gap-3">
                          <div class="min-w-0">
                            <p class="font-code text-[10px] text-[#7C3AED] font-semibold">${esc(ex.courseCode || 'EXAM')}</p>
                            <h4 class="font-headline text-sm font-bold text-[#1E1B4B] truncate">${esc(ex.title)}</h4>
                            <p class="text-[11px] font-code text-slate-500">${esc(dl.formattedDate)} • ${esc(ex.time || '')}${ex.venue ? ' • ' + esc(ex.venue) : ''}</p>
                          </div>
                          <span class="px-2.5 py-1 rounded-full font-code text-[10px] font-semibold border shrink-0 ${dl.badgeTone}">${esc(dl.remainingText)}</span>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : ''}
              </section>
            `;
          })()}

          <!-- Official Uploaded College Timetable -->
          ${timetableImage ? `
            <section class="student-card p-4 space-y-3">
              <div class="flex items-center justify-between">
                <h2 class="font-headline text-sm font-bold text-[#1E1B4B] flex items-center gap-1.5">
                  <span class="material-symbols-outlined text-[#4F46E5] text-[20px]">calendar_month</span>
                  Official College Timetable
                </h2>
                <button id="studentZoomTtBtn" type="button" class="text-xs font-code text-[#4F46E5] font-semibold hover:underline">Full View</button>
              </div>
              <img id="studentTtThumb" src="${timetableImage.url || timetableImage.fallbackUrl || timetableImage.dataUrl || '/assets/college-timetable.png'}" alt="College Timetable" onerror="this.onerror=null; this.src='/assets/college-timetable.png';" class="w-full h-auto rounded-xl border border-indigo-100 cursor-pointer object-contain bg-slate-50" />
            </section>
          ` : ''}

          <!-- Dynamic Timetable & Scheduled Classes Section -->
          <section id="timetableDynamicSection" class="space-y-3.5">
            <!-- Timetable cards dynamically injected by renderTimetableEngine -->
          </section>

          <!-- Upcoming Events -->
          ${events.length > 0 ? `
            <section class="space-y-2.5">
              <h2 class="font-headline text-base font-bold text-[#1E1B4B]">Campus Events</h2>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                ${events.slice(0, 3).map((ev) => `
                  <div class="student-card card-3d p-3.5">
                    <span class="font-code text-[11px] text-[#4F46E5] font-semibold">${esc(ev.date)} ${ev.time ? `• ${esc(ev.time)}` : ''}</span>
                    <h3 class="font-headline text-sm font-semibold text-[#1E1B4B] mt-0.5">${esc(ev.title)}</h3>
                    ${ev.venue ? `<p class="text-xs text-slate-500 mt-0.5">${esc(ev.venue)}</p>` : ''}
                  </div>
                `).join('')}
              </div>
            </section>
          ` : ''}
        </main>

        ${renderStudentBottomNav('student/home')}
      </div>
    </div>
  `;

  // Attach live classroom join buttons
  container.querySelectorAll('[data-join-live]').forEach((btn) => {
    btn.addEventListener('click', () => openLiveClassroomModal(btn.dataset.joinLive));
  });

  // Attach full view timetable modal
  const openTtFull = () => {
    if (!timetableImage) return;
    const ttSrc = timetableImage.url || timetableImage.fallbackUrl || timetableImage.dataUrl || '/assets/college-timetable.png';
    openModal(`
      <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden">
        <div class="px-5 py-3 border-b border-glass-border flex items-center justify-between">
          <span class="font-headline text-sm text-[#172B4D]">Official College Timetable</span>
          <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
        </div>
        <div class="p-3 max-h-[82vh] overflow-auto flex justify-center bg-[#E6F4FF]">
          <img src="${ttSrc}" alt="Full Timetable" onerror="this.onerror=null; this.src='/assets/college-timetable.png';" class="max-w-none sm:max-w-full h-auto object-contain" />
        </div>
      </div>
    `, null, 'max-w-6xl');
  };
  container.querySelector('#studentZoomTtBtn')?.addEventListener('click', openTtFull);
  container.querySelector('#studentTtThumb')?.addEventListener('click', openTtFull);

  // Attach notification bell drawer (in-app notifications + notices + deadlines)
  container.querySelector('#notifBellBtn')?.addEventListener('click', () => {
    openNotificationsDrawer(store.getSession()?.token || '');
  });

  // Dynamic Official CSE 1-A Timetable Engine
  const daysOfWeek = OFFICIAL_TIMETABLE_META.workingDays;
  const validationSummary = validateOfficialTimetable();

  function openCourseFacultyModal(slot) {
    if (!slot) return;
    openModal(`
      <div class="rounded-2xl bg-white border border-indigo-100 shadow-xl overflow-hidden">
        <div class="px-5 py-4 border-b border-indigo-100 bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] text-white flex items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-full bg-white/20 font-code text-[11px] font-semibold">${esc(slot.shortName)}</span>
              ${slot.courseCode ? `<span class="font-code text-xs text-indigo-100">${esc(slot.courseCode)}</span>` : '<span class="font-code text-xs text-indigo-100">Library Session</span>'}
              <span class="px-2 py-0.5 rounded-full bg-white/15 font-code text-[10px]">${esc(slot.sessionType)}</span>
            </div>
            <h3 class="font-headline text-lg font-bold mt-1">${esc(slot.title)}</h3>
          </div>
          <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white">
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-slate-400 block">Schedule</span>
              <span class="font-code font-semibold text-[#1E1B4B] mt-0.5 block">${esc(OFFICIAL_TIMETABLE_META.dayLabels[slot.day] || slot.day)} • Period ${slot.period}</span>
            </div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-slate-400 block">Timing (IST)</span>
              <span class="font-code font-semibold text-[#1E1B4B] mt-0.5 block">${esc(slot.start)} – ${esc(slot.end)}</span>
            </div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-slate-400 block">Credits</span>
              <span class="font-code font-semibold text-[#4F46E5] mt-0.5 block">${slot.credits !== null && slot.credits !== undefined ? `${slot.credits} Credits` : 'Not specified'}</span>
            </div>
          </div>

          ${slot.room ? `
            <div class="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center gap-2 text-[#1E1B4B]">
              <span class="material-symbols-outlined text-[#4F46E5] text-[18px]">meeting_room</span>
              <span>Laboratory / Venue: <strong class="font-code">${esc(slot.room)}</strong></span>
            </div>
          ` : ''}

          <div class="space-y-2">
            <h4 class="font-headline text-sm font-bold text-[#1E1B4B]">${slot.isTeam ? 'Faculty Team' : 'Assigned Faculty'}</h4>
            <div class="space-y-2">
              ${(slot.faculty || []).map((f) => `
                <div class="p-3 rounded-xl bg-white border border-indigo-100 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <div class="w-8 h-8 rounded-full bg-indigo-50 text-[#4F46E5] font-headline font-bold flex items-center justify-center text-xs">
                      ${esc(f.name.split(' ').slice(-1)[0]?.[0] || 'F')}
                    </div>
                    <div>
                      <div class="font-semibold text-[#1E1B4B]">${esc(f.name)}</div>
                      <div class="text-[11px] font-code text-slate-500">${esc(f.designation)}</div>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `);
  }

  function renderTimetableEngine() {
    const ist = getISTDateInfo();
    const isWeekend = ist.day === 'Sat' || ist.day === 'Sun';
    const activeDay = selectedTimetableDay || (isWeekend ? 'Mon' : ist.day);
    const isTodayActive = !isWeekend && activeDay.toLowerCase() === ist.day.toLowerCase();
    const istStatus = getOfficialISTStatus(OFFICIAL_TIMETABLE_SLOTS, ist);

    // Filter official periods strictly for active day
    const daySlots = OFFICIAL_TIMETABLE_SLOTS
      .filter((s) => s.day.toLowerCase() === activeDay.toLowerCase())
      .sort((a, b) => a.period - b.period);

    // Update Hero Banner
    const heroClock = container.querySelector('#heroClockText');
    const heroDayDate = container.querySelector('#heroDayDateText');
    const heroSummary = container.querySelector('#heroPeriodSummaryText');
    if (heroClock) heroClock.textContent = `${ist.timeStr} IST`;
    if (heroDayDate) heroDayDate.textContent = `${ist.dateStr} • ${OFFICIAL_TIMETABLE_META.className}`;

    if (heroSummary) {
      if (istStatus.status === 'WEEKEND') {
        heroSummary.textContent = 'No Regular Classes Today • Showing Monday schedule';
      } else if (istStatus.status === 'BEFORE_CLASSES') {
        heroSummary.textContent = `Classes Start at 9:20 AM • Period 1 in ${560 - ist.currentMinutes}m`;
      } else if (istStatus.status === 'LUNCH_BREAK') {
        heroSummary.textContent = `LUNCH BREAK – 12:00 PM to 12:50 PM (${770 - ist.currentMinutes}m left)`;
      } else if (istStatus.status === 'SHORT_BREAK') {
        heroSummary.textContent = `SHORT BREAK – 2:35 PM to 2:50 PM (${890 - ist.currentMinutes}m left)`;
      } else if (istStatus.status === 'COMPLETED') {
        heroSummary.textContent = "Today's Classes Completed • 9:20 AM – 4:30 PM";
      } else if (istStatus.currentPeriod) {
        const left = istStatus.currentPeriod.endMin - ist.currentMinutes;
        heroSummary.textContent = `LIVE Period ${istStatus.currentPeriod.period}: ${istStatus.currentPeriod.display} • ${left}m left`;
      } else {
        heroSummary.textContent = `${OFFICIAL_TIMETABLE_META.department} • 7 Periods`;
      }
    }

    const host = container.querySelector('#timetableDynamicSection');
    if (!host) return;

    // Current & Next Period Cards (Today)
    const curP = istStatus.currentPeriod;
    const nxtP = istStatus.nextPeriod;
    const liveStatusCardsHtml = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="student-card card-3d p-4 border-l-4 ${istStatus.activeBreak ? 'border-l-amber-500 bg-amber-50/40' : curP ? 'border-l-emerald-500 bg-emerald-50/30' : 'border-l-indigo-400'}">
          <span class="font-code text-[10px] uppercase tracking-wider text-slate-500 block">Current Status</span>
          ${istStatus.activeBreak ? `
            <div class="font-headline text-sm font-bold text-amber-800 mt-1">${esc(istStatus.bannerText)}</div>
            <p class="text-[11px] text-amber-700 mt-0.5">No academic class running during break</p>
          ` : curP ? `
            <div class="flex items-center justify-between gap-2 mt-1">
              <span class="font-headline text-sm font-bold text-[#1E1B4B]">Period ${curP.period}: ${esc(curP.display)}</span>
              <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-code text-[10px] font-semibold">LIVE</span>
            </div>
            <p class="text-[11px] text-slate-600 mt-0.5">${esc(curP.title)} ${curP.courseCode ? `(${esc(curP.courseCode)})` : ''}</p>
            <p class="text-[11px] font-code text-[#4F46E5] mt-1">${esc(curP.start)} – ${esc(curP.end)} • ${esc(curP.facultyText)}</p>
          ` : `
            <div class="font-headline text-sm font-bold text-[#1E1B4B] mt-1">${esc(istStatus.bannerText)}</div>
            <p class="text-[11px] text-slate-500 mt-0.5">${OFFICIAL_TIMETABLE_META.className}</p>
          `}
        </div>

        <div class="student-card card-3d p-4 border-l-4 border-l-[#4F46E5]">
          <span class="font-code text-[10px] uppercase tracking-wider text-slate-500 block">Next Period</span>
          ${nxtP ? `
            <div class="flex items-center justify-between gap-2 mt-1">
              <span class="font-headline text-sm font-bold text-[#1E1B4B]">Period ${nxtP.period}: ${esc(nxtP.display)}</span>
              <span class="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] font-code text-[10px] font-semibold">${esc(nxtP.start)}</span>
            </div>
            <p class="text-[11px] text-slate-600 mt-0.5">${esc(nxtP.title)} ${nxtP.courseCode ? `(${esc(nxtP.courseCode)})` : ''}</p>
            <p class="text-[11px] font-code text-slate-500 mt-1">${esc(nxtP.facultyText)}</p>
          ` : `
            <div class="font-headline text-sm font-bold text-[#1E1B4B] mt-1">${istStatus.status === 'WEEKEND' ? 'No Regular Classes Today' : "Today's Classes Completed"}</div>
            <p class="text-[11px] text-slate-500 mt-0.5">Next regular classes resume at 9:20 AM IST (Mon–Fri)</p>
          `}
        </div>
      </div>
    `;

    // View Switcher (Today's Timetable | Full Weekly Timetable | Courses & Credits)
    const viewTabsHtml = `
      <div class="flex items-center gap-1.5 p-1 rounded-xl bg-indigo-50/90 border border-indigo-100 overflow-x-auto no-scrollbar">
        <button type="button" data-tt-tab="daily" class="btn-3d flex-1 px-3 py-1.5 rounded-lg text-xs font-label whitespace-nowrap ${studentTimetableTab === 'daily' ? 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-semibold shadow-xs' : 'text-slate-600'}">
          Today's Timetable
        </button>
        <button type="button" data-tt-tab="weekly" class="btn-3d flex-1 px-3 py-1.5 rounded-lg text-xs font-label whitespace-nowrap ${studentTimetableTab === 'weekly' ? 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-semibold shadow-xs' : 'text-slate-600'}">
          Full Weekly (Mon–Fri)
        </button>
        <button type="button" data-tt-tab="stats" class="btn-3d flex-1 px-3 py-1.5 rounded-lg text-xs font-label whitespace-nowrap ${studentTimetableTab === 'stats' ? 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-semibold shadow-xs' : 'text-slate-600'}">
          Courses &amp; Credits
        </button>
      </div>
    `;

    // Day Selector Tabs (for Daily view)
    const dayPillsHtml = `
      <div class="flex items-center justify-between gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button type="button" data-select-day="today" class="btn-3d px-3 py-1.5 rounded-full text-xs font-label transition-all shrink-0 ${selectedTimetableDay === null || selectedTimetableDay.toLowerCase() === ist.day.toLowerCase()
        ? 'bg-[#4F46E5] text-white shadow-xs font-semibold'
        : 'bg-white border border-indigo-100 text-slate-600 hover:text-[#1E1B4B]'
      }">
          Today (${ist.day})
        </button>
        ${daysOfWeek.map((d) => {
        const isSelected = activeDay.toLowerCase() === d.toLowerCase();
        const isCurrentDay = d.toLowerCase() === ist.day.toLowerCase();
        return `
            <button type="button" data-select-day="${d}" class="btn-3d px-3 py-1.5 rounded-full text-xs font-label transition-all shrink-0 ${isSelected && (selectedTimetableDay !== null || isWeekend)
            ? 'bg-[#4F46E5] text-white shadow-xs font-semibold'
            : 'bg-white border border-indigo-100 text-slate-600 hover:text-[#1E1B4B]'
          }">
              ${d} ${isCurrentDay ? '•' : ''}
            </button>
          `;
      }).join('')}
      </div>
    `;

    // Daily Timeline (Periods 1..3, Lunch Break, Periods 4..5, Short Break, Periods 6..7)
    const renderBreakCard = (brk) => {
      const isActiveBreak = isTodayActive && ist.currentMinutes >= brk.startMin && ist.currentMinutes < brk.endMin;
      return `
        <article class="p-3.5 rounded-xl border ${isActiveBreak ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400/25 shadow-sm' : 'bg-amber-50/40 border-amber-200/80'} flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[18px]">${brk.key === 'LUNCH' ? 'restaurant' : 'coffee'}</span>
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-headline text-xs sm:text-sm font-bold text-amber-900">${esc(brk.label)}</span>
                ${isActiveBreak ? `<span class="px-2 py-0.5 rounded-full bg-amber-500 text-white font-code text-[10px] font-semibold">ACTIVE</span>` : ''}
              </div>
              <p class="text-[11px] font-code text-amber-800/80">${esc(brk.banner)}</p>
            </div>
          </div>
          <span class="font-code text-[11px] px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-900 shrink-0 font-medium">${esc(brk.start)} – ${esc(brk.end)}</span>
        </article>
      `;
    };

    const dailyTimelineHtml = OFFICIAL_PERIOD_TIMINGS.map((row) => {
      if (row.kind === 'BREAK') return renderBreakCard(row);
      const slot = daySlots.find((s) => s.period === row.period);
      if (!slot) return '';
      const isLive = isTodayActive && istStatus.currentPeriod?.id === slot.id;
      const isDone = isTodayActive && ist.currentMinutes >= slot.endMin;
      const isLab = slot.sessionType === 'LAB';
      return `
        <article data-open-course-slot="${esc(slot.id)}" class="student-card card-3d p-4 cursor-pointer transition-all ${isLive ? 'border-2 border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/30' : isDone ? 'opacity-70' : ''}">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap mb-1">
                <span class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold ${isLive ? 'bg-emerald-500 text-white' : 'bg-indigo-50 text-[#4F46E5] border border-indigo-200'}">
                  Period ${slot.period}
                </span>
                ${isLab ? `<span class="px-2 py-0.5 rounded-full bg-purple-100 text-[#7C3AED] border border-purple-200 font-code text-[10px] font-semibold">LAB</span>` : ''}
                ${slot.room ? `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-code text-[10px]">${esc(slot.room)}</span>` : ''}
                ${slot.courseCode ? `<span class="font-code text-[10px] text-slate-400">${esc(slot.courseCode)}</span>` : ''}
              </div>
              <h3 class="font-headline text-sm font-bold text-[#1E1B4B]">${esc(slot.display)} <span class="font-normal text-xs text-slate-500">— ${esc(slot.title)}</span></h3>
              <p class="text-[11px] text-slate-600 mt-1">${esc(slot.facultyText)}</p>
            </div>
            <span class="font-code text-[11px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[#1E1B4B] shrink-0 font-medium">
              ${esc(slot.start)} – ${esc(slot.end)}
            </span>
          </div>
        </article>
      `;
    }).join('');

    // Full Weekly Grid (Mon–Fri × 7 Periods + Break Rows)
    const weeklyGridHtml = `
      <div class="student-card overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[760px] text-left border-collapse text-xs">
            <thead>
              <tr class="bg-indigo-50/80 border-b border-indigo-100 font-code text-[11px] text-slate-600">
                <th class="p-3 w-36">Timing</th>
                ${daysOfWeek.map((d) => {
                  const isTodayCol = !isWeekend && d === ist.day;
                  return `<th class="p-3 text-center ${isTodayCol ? 'bg-[#4F46E5] text-white' : ''}">${OFFICIAL_TIMETABLE_META.dayLabels[d]} ${isTodayCol ? '(Today)' : ''}</th>`;
                }).join('')}
              </tr>
            </thead>
            <tbody class="divide-y divide-indigo-100/70">
              ${OFFICIAL_PERIOD_TIMINGS.map((row) => {
                if (row.kind === 'BREAK') {
                  return `
                    <tr class="bg-amber-50/70">
                      <td class="p-2.5 font-code text-[11px] font-semibold text-amber-900">${esc(row.start)} – ${esc(row.end)}</td>
                      <td colspan="5" class="p-2.5 text-center font-headline text-xs font-bold text-amber-900 tracking-wide">
                        ${esc(row.banner)}
                      </td>
                    </tr>
                  `;
                }
                return `
                  <tr>
                    <td class="p-2.5 bg-slate-50/80 font-code text-[11px] text-slate-600">
                      <div class="font-semibold text-[#1E1B4B]">Period ${row.period}</div>
                      <div class="text-[10px]">${esc(row.start)} – ${esc(row.end)}</div>
                    </td>
                    ${daysOfWeek.map((d) => {
                      const cell = OFFICIAL_TIMETABLE_SLOTS.find((s) => s.day === d && s.period === row.period);
                      const isTodayCol = !isWeekend && d === ist.day;
                      const isLiveCell = isTodayCol && istStatus.currentPeriod?.id === cell?.id;
                      const isLab = cell?.sessionType === 'LAB';
                      return `
                        <td class="p-1.5 align-top ${isTodayCol ? 'bg-indigo-50/35' : ''}">
                          ${cell ? `
                            <button type="button" data-open-course-slot="${esc(cell.id)}" class="w-full text-left p-2 rounded-lg border transition-all ${isLiveCell ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500' : isLab ? 'bg-purple-50/70 border-purple-200 hover:border-purple-400' : 'bg-white border-indigo-100 hover:border-indigo-300'}">
                              <div class="flex items-center justify-between gap-1">
                                <span class="font-headline font-bold text-[11px] text-[#1E1B4B]">${esc(cell.display)}</span>
                                ${isLab ? `<span class="font-code text-[9px] px-1 rounded bg-purple-100 text-[#7C3AED]">LAB</span>` : ''}
                              </div>
                              <span class="block text-[10px] text-slate-500 truncate mt-0.5">${esc(cell.courseCode || 'Library')}</span>
                            </button>
                          ` : ''}
                        </td>
                      `;
                    }).join('')}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Courses, Credits & Weekly Period Statistics
    const coursesStatsHtml = `
      <div class="student-card overflow-hidden">
        <div class="p-4 border-b border-indigo-100 bg-indigo-50/50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-headline text-sm font-bold text-[#1E1B4B]">Official Courses, Faculty &amp; Credits</h3>
            <p class="text-[11px] text-slate-500">${esc(OFFICIAL_TIMETABLE_META.department)} • ${esc(OFFICIAL_TIMETABLE_META.className)} • Effective ${esc(OFFICIAL_TIMETABLE_META.effectiveDate)}</p>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-code text-[11px] font-semibold">
            ${validationSummary.totalPeriods} / ${validationSummary.expectedTotalPeriods} Weekly Periods
          </span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[600px] text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200 font-code text-[10px] uppercase text-slate-500">
                <th class="p-3">Code</th>
                <th class="p-3">Subject</th>
                <th class="p-3">Faculty</th>
                <th class="p-3 text-center">Credits</th>
                <th class="p-3 text-center">Periods / Wk</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${validationSummary.courseValidation.map((c) => `
                <tr class="hover:bg-indigo-50/30">
                  <td class="p-3 font-code text-[#4F46E5] font-semibold">${esc(c.courseCode || '—')}</td>
                  <td class="p-3">
                    <div class="font-semibold text-[#1E1B4B]">${esc(c.title)}</div>
                    <div class="font-code text-[10px] text-slate-500">${esc(c.shortName)}</div>
                  </td>
                  <td class="p-3 text-slate-700">${c.faculty.map((f) => `${esc(f.name)} (${esc(f.designation)})`).join('<br/>')}</td>
                  <td class="p-3 text-center font-code">${c.credits !== null ? c.credits : 'Not specified'}</td>
                  <td class="p-3 text-center font-code font-bold text-[#1E1B4B]">${c.actualPeriods}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    host.innerHTML = `
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 class="font-headline text-base font-bold text-[#1E1B4B]">Official CSE 1-A Timetable</h2>
          <p class="text-xs text-slate-500">${esc(OFFICIAL_TIMETABLE_META.academicYear)} (${esc(OFFICIAL_TIMETABLE_META.semester)}) • Effective ${esc(OFFICIAL_TIMETABLE_META.effectiveDate)}</p>
        </div>
        <span class="font-code text-[11px] px-2.5 py-1 rounded-full bg-indigo-50 text-[#4F46E5] border border-indigo-200 font-semibold">
          ${isTodayActive ? `Today (${ist.day})` : activeDay}
        </span>
      </div>

      ${liveStatusCardsHtml}
      ${viewTabsHtml}
      ${studentTimetableTab === 'daily' ? `${dayPillsHtml}<div class="space-y-2.5">${dailyTimelineHtml}</div>` : ''}
      ${studentTimetableTab === 'weekly' ? weeklyGridHtml : ''}
      ${studentTimetableTab === 'stats' ? coursesStatsHtml : ''}
    `;

    host.querySelectorAll('[data-tt-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        studentTimetableTab = btn.dataset.ttTab;
        renderTimetableEngine();
      });
    });

    host.querySelectorAll('[data-select-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = btn.dataset.selectDay;
        selectedTimetableDay = d === 'today' ? null : d;
        renderTimetableEngine();
      });
    });

    host.querySelectorAll('[data-open-course-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        const slot = OFFICIAL_TIMETABLE_SLOTS.find((s) => s.id === el.dataset.openCourseSlot);
        if (slot) openCourseFacultyModal(slot);
      });
    });
  }

  // Initial render of timetable engine
  renderTimetableEngine();

  // Periodic real-time update every 15 seconds without full page reload
  if (timetableLiveTimer) clearInterval(timetableLiveTimer);
  timetableLiveTimer = setInterval(() => {
    renderTimetableEngine();
  }, 15000);
}

// AI Tutor feature removed per specification

// Scan & Solve feature removed per specification

/* =========================================================================
   SCREEN 5: STUDY MATERIALS VAULT (100% REAL ADMIN UPLOADS ONLY)
   ========================================================================= */
let vaultFilter = 'ALL';
let vaultSearch = '';

export function renderStudyVault(container) {
  const { materials } = store.state;
  const courses = [...new Set(materials.map((m) => m.course).filter(Boolean))];
  if (vaultFilter !== 'ALL' && !courses.includes(vaultFilter)) vaultFilter = 'ALL';

  const filtered = materials.filter((m) => {
    const matchCourse = vaultFilter === 'ALL' || m.course === vaultFilter;
    const q = vaultSearch.toLowerCase();
    const matchQ = !q || (m.title || '').toLowerCase().includes(q) || (m.courseTag || '').toLowerCase().includes(q) || (m.author || '').toLowerCase().includes(q);
    return matchCourse && matchQ;
  });

  const iconFor = (type) => {
    if (type === 'image') return { icon: 'image', cls: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400', tag: 'text-emerald-400' };
    if (type === 'slides') return { icon: 'slideshow', cls: 'bg-electric-violet/20 border-electric-violet/40 text-electric-violet', tag: 'text-electric-violet' };
    if (type === 'code') return { icon: 'code', cls: 'bg-amber-500/20 border-amber-500/40 text-amber-400', tag: 'text-amber-400' };
    if (type === 'doc') return { icon: 'description', cls: 'bg-sky-500/20 border-sky-500/40 text-sky-400', tag: 'text-sky-400' };
    return { icon: 'picture_as_pdf', cls: 'bg-neon-purple/20 border-[#4A90E2]/25 text-neon-purple', tag: 'text-neon-purple' };
  };

  container.innerHTML = `
    <div class="theme-student min-h-screen">
      <div class="student-shell student-shell-frame pb-28 min-h-screen">
        <header class="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-indigo-100 px-5 py-3.5 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <a href="#student/home" class="btn-3d w-9 h-9 rounded-full bg-indigo-50/70 border border-indigo-100 flex items-center justify-center text-[#4F46E5] hover:bg-indigo-100">
              <span class="material-symbols-outlined text-[20px]">arrow_back</span>
            </a>
            <div>
              <h1 class="font-headline text-lg font-bold text-[#1E1B4B]">Study Materials Vault</h1>
              <p class="text-[11px] font-code text-[#4F46E5]">Uploaded Faculty Notes &amp; Documents</p>
            </div>
          </div>
          <span class="font-code text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[#4F46E5] font-semibold">${materials.length}</span>
        </header>

        <main class="px-5 pt-5 space-y-5 animate-enter">
          <div class="space-y-3">
            <div class="relative flex items-center">
              <span class="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px]">search</span>
              <input id="vaultSearchInput" type="text" value="${esc(vaultSearch)}" placeholder="Search uploaded notes, PDFs, images..." class="glass-input w-full pl-10 pr-4 py-2.5 text-xs placeholder-slate-400" />
            </div>

            ${courses.length > 0 ? `
              <div class="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button type="button" data-vault-filter="ALL" class="btn-3d px-3.5 py-1.5 rounded-full text-xs font-label whitespace-nowrap ${vaultFilter === 'ALL' ? 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-xs' : 'bg-white text-slate-600 border border-indigo-100'}">
                  All (${materials.length})
                </button>
                ${courses.map((c) => `
                  <button type="button" data-vault-filter="${esc(c)}" class="btn-3d px-3.5 py-1.5 rounded-full text-xs font-label whitespace-nowrap ${vaultFilter === c ? 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-xs' : 'bg-white text-slate-600 border border-indigo-100'}">
                    ${esc(c)}
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>

          <section class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${materials.length === 0 ? `
              <div class="md:col-span-2 student-card p-10 border-dashed text-center space-y-2">
                <span class="material-symbols-outlined text-slate-300 text-[34px]">folder_open</span>
                <h3 class="font-headline text-sm font-semibold text-[#1E1B4B]">No Study Materials Yet</h3>
                <p class="text-xs text-slate-500">Materials uploaded by your administrator will appear here automatically.</p>
              </div>
            ` : filtered.length === 0 ? `
              <div class="md:col-span-2 student-card p-8 text-center text-xs text-slate-500">
                No study materials match your search.
              </div>
            ` : filtered.map((m) => {
              const st = iconFor(m.type);
              return `
                <article data-open-mat="${esc(m.id)}" class="student-card card-3d p-4 flex items-start justify-between gap-3 group cursor-pointer">
                  <div class="flex items-start gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-xl ${st.cls} border flex items-center justify-center flex-shrink-0">
                      <span class="material-symbols-outlined text-[22px]">${st.icon}</span>
                    </div>
                    <div class="min-w-0">
                      <span class="font-code text-[11px] ${st.tag} uppercase block truncate">${esc(m.courseTag)}</span>
                      <h4 class="font-headline text-sm font-semibold text-[#1E1B4B] mt-0.5 break-words">${esc(m.title)}</h4>
                      <p class="text-[11px] text-slate-500 mt-0.5">${esc(m.meta || m.author)}</p>
                    </div>
                  </div>
                  <button type="button" data-download-mat="${esc(m.id)}" class="btn-3d p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-[#4F46E5] flex-shrink-0" title="Download">
                    <span class="material-symbols-outlined text-[20px]">download</span>
                  </button>
                </article>
              `;
            }).join('')}
          </section>
        </main>

        ${renderStudentBottomNav('student/vault')}
      </div>
    </div>
  `;

  container.querySelector('#vaultSearchInput').addEventListener('input', (e) => {
    vaultSearch = e.target.value;
    renderStudyVault(container);
    const inp = container.querySelector('#vaultSearchInput');
    inp.focus();
    inp.setSelectionRange(vaultSearch.length, vaultSearch.length);
  });

  container.querySelectorAll('[data-vault-filter]').forEach((btn) => {
    btn.addEventListener('click', () => { vaultFilter = btn.dataset.vaultFilter; renderStudyVault(container); });
  });

  container.querySelectorAll('[data-download-mat]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const mat = materials.find((x) => x.id === btn.dataset.downloadMat);
      if (!mat) return;
      showToast(`Downloading "${mat.fileName || mat.title}"...`, 'info');
      try {
        if (mat.fileUrl) {
          await downloadFromUrl(mat.fileUrl, mat.fileName || `${mat.title}.${mat.type || 'pdf'}`);
        } else if (mat.fileDataUrl) {
          downloadDataUrl(mat.fileName || `${mat.title}.${mat.type || 'pdf'}`, mat.fileDataUrl);
        } else {
          downloadTextFile(`${mat.title.replace(/[^a-z0-9]+/gi, '_')}.txt`, `${mat.title}\n${mat.courseTag}\n\n${mat.summary || ''}\n`);
        }
        showToast(`Downloaded "${mat.fileName || mat.title}"`, 'success');
      } catch (err) {
        showToast('Download failed. Please try again.', 'error');
      }
    });
  });

  container.querySelectorAll('[data-open-mat]').forEach((card) => {
    card.addEventListener('click', () => {
      const mat = materials.find((x) => x.id === card.dataset.openMat);
      if (!mat) return;
      openModal(`
        <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden">
          <div class="px-5 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
            <div>
              <span class="font-code text-[11px] text-neon-purple uppercase">${esc(mat.courseTag)}</span>
              <h3 class="font-headline text-title-lg text-[#172B4D] mt-0.5">${esc(mat.title)}</h3>
            </div>
            <button data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
          </div>
          <div class="p-5 space-y-4">
            ${mat.type === 'image' && mat.fileDataUrl ? `<img src="${mat.fileDataUrl}" alt="${esc(mat.title)}" class="w-full max-h-80 object-contain rounded-lg bg-[#E6F4FF] border border-glass-border" />` : ''}
            ${mat.summary ? `<div class="p-4 rounded-xl bg-white/85 border border-glass-border text-xs text-[#172B4D] whitespace-pre-wrap">${esc(mat.summary)}</div>` : ''}
            <div class="flex items-center gap-2">
              <button id="modalDlMatBtn" type="button" class="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label flex items-center justify-center gap-1.5">
                <span class="material-symbols-outlined text-[16px]">download</span> Download File
              </button>
            </div>
          </div>
        </div>
      `, (host) => {
        host.querySelector('#modalDlMatBtn')?.addEventListener('click', async () => {
          showToast(`Downloading "${mat.fileName || mat.title}"...`, 'info');
          try {
            if (mat.fileUrl) {
              await downloadFromUrl(mat.fileUrl, mat.fileName || `${mat.title}.${mat.type || 'pdf'}`);
            } else if (mat.fileDataUrl) {
              downloadDataUrl(mat.fileName || `${mat.title}.${mat.type || 'pdf'}`, mat.fileDataUrl);
            } else {
              downloadTextFile(`${mat.title.replace(/[^a-z0-9]+/gi, '_')}.txt`, `${mat.title}\n\n${mat.summary || ''}\n`);
            }
            showToast(`Downloaded "${mat.fileName || mat.title}"`, 'success');
          } catch {
            showToast('Download failed. Please try again.', 'error');
          }
        });
      });
    });
  });
}

/* =========================================================================
   SCREEN 6: ASSIGNMENTS & NOTICES
   ========================================================================= */
export function renderAssignmentsNotices(container, queryParams = {}) {
  const { assignments, notices } = store.state;
  const activeTab = queryParams.tab === 'notices' ? 'notices' : 'assignments';
  const pending = assignments.filter((a) => a.status === 'Pending');

  container.innerHTML = `
    <div class="theme-student min-h-screen">
      <div class="student-shell student-shell-frame pb-28 min-h-screen">
        <header class="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-indigo-100 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <a href="#student/home" class="btn-3d w-9 h-9 rounded-full bg-indigo-50/70 border border-indigo-100 flex items-center justify-center text-[#4F46E5] hover:bg-indigo-100 shrink-0">
              <span class="material-symbols-outlined text-[20px]">arrow_back</span>
            </a>
            <h1 class="font-headline text-base font-bold text-[#1E1B4B]">Assignments &amp; Notices</h1>
          </div>
          <div class="flex items-center gap-1 p-1 rounded-full bg-indigo-50 border border-indigo-100 shrink-0">
            <button id="assignTabBtn" type="button" class="btn-3d px-3 py-1 rounded-full text-xs font-label ${activeTab === 'assignments' ? 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-semibold shadow-xs' : 'text-slate-600'}">Assignments (${assignments.length})</button>
            <button id="noticeTabBtn" type="button" class="btn-3d px-3 py-1 rounded-full text-xs font-label ${activeTab === 'notices' ? 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-semibold shadow-xs' : 'text-slate-600'}">Notices (${notices.length})</button>
          </div>
        </header>

        <main class="px-5 pt-5 space-y-5 animate-enter">
          <div id="assignmentsSection" class="${activeTab === 'assignments' ? '' : 'hidden'} space-y-4">
            ${assignments.length === 0 ? `
              <div class="student-card p-10 border-dashed text-center space-y-2">
                <span class="material-symbols-outlined text-slate-300 text-[34px]">assignment</span>
                <h3 class="font-headline text-sm font-semibold text-[#1E1B4B]">No Assignments Posted</h3>
                <p class="text-xs text-slate-500">Assignments posted by your administrator will appear here.</p>
              </div>
            ` : `
              ${pending.length > 0 ? `
                <div class="p-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50/60 border border-amber-200 flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center border border-amber-200">
                      <span class="material-symbols-outlined text-[22px]">timer</span>
                    </div>
                    <div>
                      <h3 class="font-headline text-sm font-semibold text-[#1E1B4B]">${pending.length} Pending Submission${pending.length > 1 ? 's' : ''}</h3>
                      <p class="text-[11px] text-slate-600">${esc(pending[0].title)}</p>
                    </div>
                  </div>
                </div>
              ` : ''}

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${assignments.map((a) => {
                  const dl = getDeadlineDetails(a, 'assignment');
                  return a.status === 'Pending' ? `
                  <article class="student-card card-3d p-4 space-y-3">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <div class="flex items-center gap-1.5 flex-wrap">
                          <span class="font-code text-[11px] text-[#4F46E5] font-semibold">${esc(a.course)}</span>
                          ${a.priority ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-code text-[10px]">${esc(a.priority)}</span>` : ''}
                        </div>
                        <h4 class="font-headline text-base font-bold text-[#1E1B4B] mt-0.5">${esc(a.title)}</h4>
                        ${a.teacherName ? `<p class="text-[11px] text-slate-500">Faculty: ${esc(a.teacherName)}</p>` : ''}
                        <p class="text-xs text-slate-500 mt-1">${esc(a.description)}</p>
                        <div class="mt-2 text-[11px] font-code space-y-0.5">
                          <div class="text-slate-600">Due Date: ${esc(dl.formattedDate)} ${dl.formattedTime ? '• ' + esc(dl.formattedTime) : ''}</div>
                          <div class="font-semibold ${dl.isOverdue ? 'text-rose-600' : 'text-[#2563EB]'}">Remaining: ${esc(dl.remainingText)}</div>
                        </div>
                      </div>
                      <span class="px-2.5 py-0.5 rounded-full font-code text-[10px] font-semibold border shrink-0 ${dl.badgeTone}">${esc(dl.statusText)}</span>
                    </div>
                    <div class="flex items-center gap-2 pt-1">
                      ${a.attachmentUrl ? `<a href="${esc(a.attachmentUrl)}" target="_blank" rel="noopener" class="px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">Attachment</a>` : ''}
                      <button type="button" data-upload-asg="${esc(a.id)}" class="btn-3d flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white text-xs font-label font-semibold flex items-center justify-center gap-1.5 shadow-sm">
                        <span class="material-symbols-outlined text-[16px]">upload_file</span>
                        <span>Upload Solution</span>
                      </button>
                    </div>
                  </article>
                ` : `
                  <article class="student-card card-3d p-4 space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <span class="font-code text-[11px] text-[#7C3AED] font-semibold">${esc(a.course)}</span>
                        <h4 class="font-headline text-base font-bold text-[#1E1B4B] mt-0.5">${esc(a.title)}</h4>
                      </div>
                      <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-code text-[11px] border border-emerald-200 shrink-0">Graded: ${a.score}/${a.points}</span>
                    </div>
                    ${a.feedback ? `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600"><strong class="text-[#1E1B4B]">Feedback:</strong> ${esc(a.feedback)}</div>` : ''}
                  </article>
                `; }).join('')}
              </div>
            `}

            ${(store.state.exams || []).length > 0 ? `
              <div class="pt-4 space-y-2.5">
                <h3 class="font-headline text-sm font-bold text-[#1E1B4B] flex items-center gap-1.5">
                  <span class="material-symbols-outlined text-[18px] text-[#7C3AED]">quiz</span>
                  <span>Upcoming Examinations &amp; Smart Countdowns</span>
                </h3>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                  ${(store.state.exams || []).map((ex) => {
                    const dl = getDeadlineDetails(ex, 'exam');
                    return `
                      <div class="student-card p-3.5 flex items-center justify-between gap-3">
                        <div class="min-w-0">
                          <p class="font-code text-[10px] text-[#4F46E5] font-semibold">${esc(ex.courseCode || ex.course || ex.subject || 'Exam')}</p>
                          <h4 class="font-headline text-sm font-bold text-[#1E1B4B] truncate">${esc(ex.title || ex.subject || 'Examination')}</h4>
                          <p class="text-[11px] font-code text-slate-500 mt-0.5">${esc(dl.formattedDate)} ${ex.time ? '• ' + esc(ex.time) : ''}${ex.venue ? ' • ' + esc(ex.venue) : ''}</p>
                          <p class="text-[11px] font-code font-semibold ${dl.isOverdue ? 'text-rose-600' : 'text-[#7C3AED]'} mt-0.5">${esc(dl.remainingText)}</p>
                        </div>
                        <span class="px-2.5 py-1 rounded-full font-code text-[11px] font-semibold border shrink-0 ${dl.badgeTone}">${esc(dl.statusText)}</span>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <div id="noticesSection" class="${activeTab === 'notices' ? '' : 'hidden'} space-y-4">
            ${notices.length === 0 ? `
              <div class="student-card p-10 border-dashed text-center space-y-2">
                <span class="material-symbols-outlined text-slate-300 text-[34px]">campaign</span>
                <h3 class="font-headline text-sm font-semibold text-[#1E1B4B]">No Notices Yet</h3>
                <p class="text-xs text-slate-500">Official college announcements will appear here.</p>
              </div>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${notices.map((n) => `
                  <article class="student-card card-3d p-4 space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-code text-[11px] px-2.5 py-0.5 rounded-full border text-[#4F46E5] bg-indigo-50 border-indigo-200 font-semibold">${esc(n.category)}</span>
                      <span class="font-code text-[11px] text-slate-400">${esc(n.timeLabel)}</span>
                    </div>
                    <h4 class="font-headline text-base font-bold text-[#1E1B4B]">${esc(n.title)}</h4>
                    <p class="text-xs text-slate-600 leading-relaxed">${esc(n.body)}</p>
                    ${n.hasAttachment ? `
                      <button type="button" data-dl-notice="${esc(n.id)}" class="btn-3d px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-[#4F46E5] font-medium flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm">download</span> Download Circular
                      </button>
                    ` : ''}
                  </article>
                `).join('')}
              </div>
            `}
          </div>
        </main>

        ${renderStudentBottomNav('student/assignments')}
      </div>
    </div>
  `;

  container.querySelector('#assignTabBtn').addEventListener('click', () => { window.location.hash = '#student/assignments'; });
  container.querySelector('#noticeTabBtn').addEventListener('click', () => { window.location.hash = '#student/assignments?tab=notices'; });

  container.querySelectorAll('[data-dl-notice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = notices.find((x) => x.id === btn.dataset.dlNotice);
      if (n) downloadTextFile(`${n.title.replace(/[^a-z0-9]+/gi, '_')}.txt`, `${n.category}\n${n.title}\n\n${n.body}\n`);
    });
  });

  container.querySelectorAll('[data-upload-asg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const asg = assignments.find((x) => x.id === btn.dataset.uploadAsg);
      if (!asg) return;
      openModal(`
        <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden">
          <div class="px-5 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
            <h3 class="font-headline text-title-lg text-[#172B4D]">${esc(asg.title)}</h3>
            <button data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
          </div>
          <form id="submitAsgForm" class="p-5 space-y-4">
            <div>
              <label class="block text-xs font-label text-[#64748B] mb-1">Select File</label>
              <input id="asgFileInp" type="file" class="w-full text-xs text-[#64748B] file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-[#4A90E2]/20 file:text-[#172B4D]" />
            </div>
            <div>
              <label class="block text-xs font-label text-[#64748B] mb-1">Submission Notes</label>
              <textarea id="asgNotesInp" rows="3" required placeholder="Briefly describe your solution..." class="w-full px-3 py-2 rounded-lg bg-white/85 border border-glass-border text-[#172B4D] text-xs"></textarea>
            </div>
            <div class="flex justify-end gap-2 pt-2 border-t border-glass-border">
              <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
              <button type="submit" class="px-5 py-2 rounded-md bg-[#4A90E2] text-white text-xs font-label">Submit Solution</button>
            </div>
          </form>
        </div>
      `, (host) => {
        host.querySelector('#submitAsgForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const file = host.querySelector('#asgFileInp').files?.[0];
          const stu = store.getCurrentStudent();
          const fileName = file ? file.name : `${(stu?.name || 'Student').replace(/\s+/g, '')}_Submission.pdf`;
          const notes = host.querySelector('#asgNotesInp').value;
          const result = runAiPrecheckGrader(asg.title, fileName, notes);
          await store.submitAssignment(asg.id, { fileName, ...result });
          closeModal();
          showToast(`Submitted & Graded: ${result.score}/${asg.points}!`, 'success');
        });
      });
    });
  });
}

/* =========================================================================
   SCREEN 7: STUDENT PROFILE & SECURITY
   ========================================================================= */
export function renderStudentProfile(container) {
  const student = getStudentOrPrompt(container);
  if (!student) return;

  container.innerHTML = `
    <div class="theme-student min-h-screen">
      <div class="student-shell student-shell-frame pb-28 min-h-screen">
        <header class="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-indigo-100 px-5 py-3.5 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <a href="#student/home" class="btn-3d w-9 h-9 rounded-full bg-indigo-50/70 border border-indigo-100 flex items-center justify-center text-[#4F46E5] hover:bg-indigo-100">
              <span class="material-symbols-outlined text-[20px]">arrow_back</span>
            </a>
            <h1 class="font-headline text-lg font-bold text-[#1E1B4B]">Student Profile &amp; Settings</h1>
          </div>
          <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-code font-medium">Active</span>
        </header>

        <main class="px-5 pt-6 space-y-6 max-w-xl mx-auto animate-enter">
          <section class="student-card card-3d p-6 text-center">
            <input id="avatarUploadInp" type="file" accept="image/*" class="hidden" />
            <div class="relative w-24 h-24 mx-auto mb-4">
              <div class="w-full h-full rounded-full bg-gradient-to-tr from-[#2563EB] via-[#4F46E5] to-[#7C3AED] p-[2.5px]">
                <div class="w-full h-full rounded-full bg-white flex items-center justify-center text-[#1E1B4B] font-headline text-2xl font-bold overflow-hidden">
                  ${student.avatarDataUrl ? `<img src="${esc(student.avatarDataUrl)}" class="w-full h-full object-cover" />` : esc(student.initials)}
                </div>
              </div>
              <button id="changeAvatarBtn" type="button" class="btn-3d absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#4F46E5] border-2 border-white text-white flex items-center justify-center shadow-sm">
                <span class="material-symbols-outlined text-[16px]">photo_camera</span>
              </button>
            </div>
            <h2 class="font-headline text-xl font-bold text-[#1E1B4B]">${esc(student.name)}</h2>
            <p class="font-code text-xs text-[#4F46E5] font-semibold mt-0.5">${esc(student.regNo)}</p>
            <p class="text-xs text-slate-500 mt-1">${esc(student.email)}${student.phone ? ` • <span class="font-code text-[#4F46E5]">${esc(student.phone)}</span>` : ''}</p>

            <div class="mt-5 pt-4 border-t border-indigo-100 flex items-center justify-around text-xs font-code">
              <div>
                <span class="text-slate-400 block">Department</span>
                <span class="text-[#1E1B4B] font-semibold block mt-0.5">${esc(student.department || '—')}</span>
              </div>
              <div class="w-[1px] h-7 bg-indigo-100"></div>
              <div>
                <span class="text-slate-400 block">Year &amp; Sec</span>
                <span class="text-[#1E1B4B] font-semibold block mt-0.5">${esc(student.year)} • ${esc(student.section)}</span>
              </div>
              <div class="w-[1px] h-7 bg-indigo-100"></div>
              <div>
                <span class="text-slate-400 block">Attendance</span>
                <span class="text-[#4F46E5] font-bold block mt-0.5">${Number(student.attendance ?? 0)}%</span>
              </div>
            </div>
          </section>

          <section class="student-card p-5 space-y-4">
            <div class="flex items-center justify-between gap-2 border-b border-indigo-100 pb-2.5">
              <div>
                <h3 class="font-headline text-base font-bold text-[#1E1B4B]">SMS Reminder Settings</h3>
                <p class="text-[11px] text-slate-500">Receive real SMS alerts on your mobile even when logged out</p>
              </div>
              <span id="smsGatewayBadge" class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-code text-[10px]">Checking...</span>
            </div>

            <!-- Phone Verification -->
            <div class="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[#1E1B4B]">Registered Mobile Number</span>
                <span id="phoneVerifiedBadge" class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold ${student.phoneVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">
                  ${student.phoneVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>
              <div class="flex flex-wrap gap-2">
                <input id="smsPhoneInp" type="tel" value="${esc(student.phone || '')}" placeholder="+91 9876543210" class="glass-input flex-1 min-w-[160px] px-3 py-2 text-xs font-code" />
                <button id="sendPhoneOtpBtn" type="button" class="btn-3d px-3.5 py-2 rounded-lg bg-[#4F46E5] text-white text-xs font-label font-semibold">Send OTP</button>
              </div>
              <div id="otpVerifyRow" class="hidden flex flex-wrap gap-2 pt-1">
                <input id="smsOtpInp" type="text" maxlength="6" placeholder="Enter 6-digit OTP" class="glass-input flex-1 min-w-[120px] px-3 py-2 text-xs font-code" />
                <button id="verifyPhoneOtpBtn" type="button" class="btn-3d px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-label font-semibold">Verify OTP</button>
              </div>
            </div>

            <!-- Preferences Form -->
            <form id="smsPrefsForm" class="space-y-3 text-xs">
              <label class="flex items-center justify-between p-3 rounded-xl bg-white border border-indigo-100 cursor-pointer">
                <span class="font-semibold text-[#1E1B4B]">Enable Automated SMS Reminders</span>
                <input id="smsMasterEnabled" type="checkbox" ${student.smsSettings?.enabled ? 'checked' : ''} class="rounded text-[#4F46E5] focus:ring-[#4F46E5]" />
              </label>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 cursor-pointer">
                  <span>Exam Alerts</span>
                  <input id="smsExamEnabled" type="checkbox" ${student.smsSettings?.examEnabled !== false ? 'checked' : ''} class="rounded text-[#4F46E5]" />
                </label>
                <label class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 cursor-pointer">
                  <span>Assignments</span>
                  <input id="smsAsgEnabled" type="checkbox" ${student.smsSettings?.assignmentEnabled !== false ? 'checked' : ''} class="rounded text-[#4F46E5]" />
                </label>
                <label class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 cursor-pointer">
                  <span>Class Schedule</span>
                  <input id="smsClassEnabled" type="checkbox" ${student.smsSettings?.classEnabled ? 'checked' : ''} class="rounded text-[#4F46E5]" />
                </label>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label class="block text-[11px] text-slate-500 mb-1">Exam Timing</label>
                  <select id="smsExamTiming" class="glass-input w-full px-2.5 py-2 text-xs">
                    <option value="1440" ${(!student.smsSettings?.examOffsets || student.smsSettings.examOffsets.includes(1440)) ? 'selected' : ''}>1 Day Before</option>
                    <option value="180" ${student.smsSettings?.examOffsets?.includes(180) ? 'selected' : ''}>3 Hours Before</option>
                    <option value="60" ${student.smsSettings?.examOffsets?.includes(60) ? 'selected' : ''}>1 Hour Before</option>
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-500 mb-1">Assignment Timing</label>
                  <select id="smsAsgTiming" class="glass-input w-full px-2.5 py-2 text-xs">
                    <option value="1440" ${(!student.smsSettings?.assignmentOffsets || student.smsSettings.assignmentOffsets.includes(1440)) ? 'selected' : ''}>1 Day Before</option>
                    <option value="360" ${student.smsSettings?.assignmentOffsets?.includes(360) ? 'selected' : ''}>6 Hours Before</option>
                    <option value="60" ${student.smsSettings?.assignmentOffsets?.includes(60) ? 'selected' : ''}>1 Hour Before</option>
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-500 mb-1">Class Alert</label>
                  <select id="smsClassTiming" class="glass-input w-full px-2.5 py-2 text-xs">
                    <option value="15" ${(Number(student.smsSettings?.classMinutesBefore || 15) === 15) ? 'selected' : ''}>15 Mins Before</option>
                    <option value="30" ${(Number(student.smsSettings?.classMinutesBefore) === 30) ? 'selected' : ''}>30 Mins Before</option>
                    <option value="60" ${(Number(student.smsSettings?.classMinutesBefore) === 60) ? 'selected' : ''}>1 Hour Before</option>
                  </select>
                </div>
              </div>

              <button type="submit" class="btn-3d w-full py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-label font-semibold text-xs shadow-sm">
                Save SMS Preferences
              </button>
            </form>

            <!-- Personal Reminder System -->
            <div class="pt-3 border-t border-indigo-100 space-y-3">
              <h4 class="font-headline text-sm font-bold text-[#1E1B4B]">Personal SMS Reminder</h4>
              <form id="personalReminderForm" class="space-y-2.5 text-xs">
                <div class="grid grid-cols-2 gap-2">
                  <input id="remDateInp" type="date" required class="glass-input px-3 py-2 text-xs font-code" />
                  <input id="remTimeInp" type="time" required class="glass-input px-3 py-2 text-xs font-code" />
                </div>
                <div class="flex gap-2">
                  <input id="remMsgInp" type="text" required maxlength="240" placeholder="Reminder message (e.g. Bring lab record)" class="glass-input flex-1 px-3 py-2 text-xs" />
                  <button type="submit" class="btn-3d px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-label font-semibold shrink-0">Schedule</button>
                </div>
              </form>
              <div id="personalRemindersList" class="space-y-2 text-xs"></div>
            </div>

            <!-- SMS Delivery History -->
            <div class="pt-3 border-t border-indigo-100 space-y-2.5">
              <div class="flex items-center justify-between">
                <h4 class="font-headline text-sm font-bold text-[#1E1B4B]">SMS Delivery History</h4>
                <button id="refreshSmsHistoryBtn" type="button" class="text-[11px] font-code text-[#4F46E5] hover:underline">Refresh</button>
              </div>
              <div id="smsHistoryList" class="space-y-2 text-xs">
                <p class="text-slate-400">Loading SMS delivery logs...</p>
              </div>
            </div>
          </section>

          <section class="student-card p-5 space-y-4">
            <div class="flex items-center justify-between border-b border-indigo-100 pb-2.5">
              <div>
                <h3 class="font-headline text-base font-bold text-[#1E1B4B]">Browser &amp; Android Push Notifications</h3>
                <p class="text-[11px] text-slate-500">Receive real-time exam, assignment &amp; notice alerts even when the browser is closed.</p>
              </div>
              <span id="pushStatusPill" class="px-2.5 py-0.5 rounded-full font-code text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">Checking...</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button id="enablePushBtn" type="button" class="btn-3d px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold flex items-center gap-1.5">
                <span class="material-symbols-outlined text-[16px]">notifications_active</span>
                <span>Enable Push Alerts</span>
              </button>
              <button id="testPushBtn" type="button" class="btn-3d px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-xs font-label font-semibold">
                Send Test Push
              </button>
              <button id="disablePushBtn" type="button" class="hidden px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-label font-semibold">
                Disable
              </button>
            </div>
          </section>

          <section class="student-card p-5 space-y-4">
            <h3 class="font-headline text-base font-bold text-[#1E1B4B] border-b border-indigo-100 pb-2.5">Update Password</h3>
            <form id="updatePwdForm" class="space-y-3">
              <div class="relative flex items-center">
                <input id="curPwd" type="password" required placeholder="Current password" class="glass-input w-full pl-3.5 pr-10 py-2.5 text-xs font-code" />
                <button type="button" data-eye-for="curPwd" class="btn-3d absolute right-2 text-slate-400 hover:text-[#1E1B4B]"><span class="material-symbols-outlined text-[18px]">visibility</span></button>
              </div>
              <div class="relative flex items-center">
                <input id="newPwd" type="password" required minlength="6" placeholder="New password (min 6 chars)" class="glass-input w-full pl-3.5 pr-10 py-2.5 text-xs font-code" />
                <button type="button" data-eye-for="newPwd" class="btn-3d absolute right-2 text-slate-400 hover:text-[#1E1B4B]"><span class="material-symbols-outlined text-[18px]">visibility</span></button>
              </div>
              <div class="relative flex items-center">
                <input id="confPwd" type="password" required minlength="6" placeholder="Confirm new password" class="glass-input w-full pl-3.5 pr-10 py-2.5 text-xs font-code" />
                <button type="button" data-eye-for="confPwd" class="btn-3d absolute right-2 text-slate-400 hover:text-[#1E1B4B]"><span class="material-symbols-outlined text-[18px]">visibility</span></button>
              </div>
              <button type="submit" class="btn-3d w-full py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-label font-semibold text-xs shadow-sm">Update Password</button>
            </form>
          </section>

          <div class="space-y-2.5">
            <button id="studentSignOutBtn" type="button" class="btn-3d w-full py-2.5 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-600 hover:text-white text-rose-600 font-label font-semibold text-xs flex items-center justify-center gap-2 transition-colors">
              <span class="material-symbols-outlined text-[18px]">logout</span>
              <span>Sign Out</span>
            </button>
          </div>
        </main>

        ${renderStudentBottomNav('student/profile')}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-eye-for]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = container.querySelector(`#${btn.dataset.eyeFor}`);
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.querySelector('.material-symbols-outlined').textContent = show ? 'visibility_off' : 'visibility';
    });
  });

  const avatarInp = container.querySelector('#avatarUploadInp');
  container.querySelector('#changeAvatarBtn').addEventListener('click', () => avatarInp.click());
  avatarInp.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await store.updateOwnAvatar(student.id, reader.result);
      showToast('Profile photo updated!', 'success');
    };
    reader.readAsDataURL(file);
  });

  container.querySelector('#updatePwdForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cur = container.querySelector('#curPwd').value;
    const n1 = container.querySelector('#newPwd').value;
    const n2 = container.querySelector('#confPwd').value;
    if (n1 !== n2) { showToast('New passwords do not match.', 'error'); return; }
    const res = await store.changeStudentPassword(cur, n1);
    if (!res.ok) { showToast(res.error || 'Failed to update password.', 'error'); return; }
    e.target.reset();
    showToast('Password updated securely!', 'success');
  });

  container.querySelector('#studentSignOutBtn').addEventListener('click', async () => {
    await store.logoutStudent();
    showToast('Signed out.', 'purple');
    window.location.hash = '#auth';
  });

  // SMS & Push Notification Settings Handlers
  const stuToken = store.getSession()?.token || '';
  async function refreshPushStatusUi() {
    const pill = container.querySelector('#pushStatusPill');
    const disBtn = container.querySelector('#disablePushBtn');
    const enBtn = container.querySelector('#enablePushBtn');
    if (!pill) return;
    const st = await getPushStatus(stuToken);
    if (!st.supported) {
      pill.textContent = 'Unsupported Browser';
      pill.className = 'px-2.5 py-0.5 rounded-full font-code text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200';
      return;
    }
    if (st.subscribed) {
      pill.textContent = `Subscribed (${st.serverDeviceCount || 1} device)`;
      pill.className = 'px-2.5 py-0.5 rounded-full font-code text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200';
      disBtn?.classList.remove('hidden');
      if (enBtn) enBtn.querySelector('span:last-child').textContent = 'Re-sync Push';
    } else {
      pill.textContent = st.permission === 'denied' ? 'Blocked in Browser' : 'Not Subscribed';
      pill.className = 'px-2.5 py-0.5 rounded-full font-code text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200';
      disBtn?.classList.add('hidden');
      if (enBtn) enBtn.querySelector('span:last-child').textContent = 'Enable Push Alerts';
    }
  }
  refreshPushStatusUi();

  container.querySelector('#enablePushBtn')?.addEventListener('click', async () => {
    await enableWebPushNotifications(stuToken);
    await refreshPushStatusUi();
  });
  container.querySelector('#testPushBtn')?.addEventListener('click', async () => {
    await sendTestWebPush(stuToken);
    await refreshPushStatusUi();
  });
  container.querySelector('#disablePushBtn')?.addEventListener('click', async () => {
    await disableWebPushNotifications(stuToken);
    await refreshPushStatusUi();
  });
  async function loadSmsHistoryAndStatus() {
    const badge = container.querySelector('#smsGatewayBadge');
    const histEl = container.querySelector('#smsHistoryList');
    const remEl = container.querySelector('#personalRemindersList');
    if (!stuToken || !histEl) return;
    try {
      const res = await fetch(`/api/sms/history?_t=${Date.now()}`, {
        headers: { 'X-Auth-Token': stuToken },
        cache: 'no-store',
      });
      const data = await res.json();
      if (badge) {
        badge.textContent = data.gatewayConfigured ? `Gateway: ${data.provider.toUpperCase()}` : 'Gateway Not Configured';
        badge.className = `px-2.5 py-0.5 rounded-full font-code text-[10px] font-semibold ${data.gatewayConfigured ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`;
      }
      const rems = data.personalReminders || [];
      if (remEl) {
        remEl.innerHTML = rems.length === 0 ? '<p class="text-slate-400 text-[11px]">No personal reminders scheduled.</p>' : rems.map((r) => `
          <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-medium text-[#1E1B4B] truncate">${esc(r.message)}</div>
              <div class="font-code text-[10px] text-slate-500">${esc(r.date)} ${esc(r.time)} • Status: ${esc(r.status)}</div>
            </div>
            <button type="button" data-del-rem="${esc(r.id)}" class="p-1 text-slate-400 hover:text-rose-600"><span class="material-symbols-outlined text-[16px]">delete</span></button>
          </div>
        `).join('');
        remEl.querySelectorAll('[data-del-rem]').forEach((b) => {
          b.addEventListener('click', async () => {
            await fetch(`/api/sms/reminders?id=${encodeURIComponent(b.dataset.delRem)}`, {
              method: 'DELETE',
              headers: { 'X-Auth-Token': stuToken },
            });
            showToast('Reminder deleted.', 'warning');
            loadSmsHistoryAndStatus();
          });
        });
      }
      const logs = data.logs || [];
      histEl.innerHTML = logs.length === 0 ? '<p class="text-slate-400 text-[11px]">No SMS messages sent yet.</p>' : logs.slice(0, 10).map((l) => `
        <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-code text-[10px] uppercase text-[#4F46E5] font-semibold">${esc(l.category)} • ${esc(l.phone)}</span>
            <span class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold ${l.status === 'sent' || l.status === 'delivered' ? 'bg-emerald-100 text-emerald-700' : l.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}">${esc(l.status)}</span>
          </div>
          <p class="text-[11px] text-slate-700">${esc(l.message)}</p>
          ${l.error ? `<p class="text-[10px] font-code text-rose-600">${esc(l.error)}</p>` : ''}
        </div>
      `).join('');
    } catch {
      if (histEl) histEl.innerHTML = '<p class="text-rose-600 text-[11px]">Unable to load SMS history.</p>';
    }
  }
  loadSmsHistoryAndStatus();

  container.querySelector('#refreshSmsHistoryBtn')?.addEventListener('click', loadSmsHistoryAndStatus);

  container.querySelector('#sendPhoneOtpBtn')?.addEventListener('click', async () => {
    const phone = container.querySelector('#smsPhoneInp')?.value.trim();
    if (!phone) { showToast('Enter a valid mobile number.', 'warning'); return; }
    const res = await fetch('/api/sms/phone/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': stuToken },
      body: JSON.stringify({ phone }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showToast(data.error || 'Failed to send OTP SMS.', 'error');
      loadSmsHistoryAndStatus();
      return;
    }
    container.querySelector('#otpVerifyRow')?.classList.remove('hidden');
    showToast('Verification OTP sent to your mobile!', 'success');
    loadSmsHistoryAndStatus();
  });

  container.querySelector('#verifyPhoneOtpBtn')?.addEventListener('click', async () => {
    const otp = container.querySelector('#smsOtpInp')?.value.trim();
    if (!otp) { showToast('Enter the 6-digit OTP.', 'warning'); return; }
    const res = await fetch('/api/sms/phone/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': stuToken },
      body: JSON.stringify({ otp }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) { showToast(data.error || 'Invalid OTP.', 'error'); return; }
    showToast('Mobile number verified!', 'success');
    await store._refreshFromServer({ silent: false });
  });

  container.querySelector('#smsPrefsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      phone: container.querySelector('#smsPhoneInp')?.value.trim(),
      enabled: container.querySelector('#smsMasterEnabled')?.checked,
      examEnabled: container.querySelector('#smsExamEnabled')?.checked,
      examOffsets: [Number(container.querySelector('#smsExamTiming')?.value || 1440)],
      assignmentEnabled: container.querySelector('#smsAsgEnabled')?.checked,
      assignmentOffsets: [Number(container.querySelector('#smsAsgTiming')?.value || 1440)],
      classEnabled: container.querySelector('#smsClassEnabled')?.checked,
      classMinutesBefore: Number(container.querySelector('#smsClassTiming')?.value || 15),
    };
    const res = await fetch('/api/sms/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': stuToken },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) { showToast(data.error || 'Failed to save preferences.', 'error'); return; }
    showToast('SMS reminder preferences saved!', 'success');
    await store._refreshFromServer({ silent: true });
  });

  container.querySelector('#personalReminderForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const date = container.querySelector('#remDateInp').value;
    const time = container.querySelector('#remTimeInp').value;
    const message = container.querySelector('#remMsgInp').value.trim();
    const res = await fetch('/api/sms/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': stuToken },
      body: JSON.stringify({ date, time, message }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) { showToast(data.error || 'Failed to schedule reminder.', 'error'); return; }
    e.target.reset();
    showToast('Personal SMS reminder scheduled!', 'success');
    loadSmsHistoryAndStatus();
  });
}
