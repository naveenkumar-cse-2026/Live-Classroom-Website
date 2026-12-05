import { store } from './store.js';
import { esc, showToast, init3DTilt } from './ui.js';
import { renderAuthView, renderAdminLoginView, renderWelcomeView } from './views-auth.js';
import {
  renderStudentHome,
  renderStudyVault,
  renderAssignmentsNotices,
  renderStudentProfile,
  cleanupStudentViews,
} from './views-student.js';
import {
  renderAdminDashboard,
  renderAdminStudents,
  renderAdminTeachers,
  renderAdminResources,
  renderAdminTimetable,
  renderAdminSettings,
} from './views-admin.js';
import { renderAiHubView } from './views-ai.js';
import {
  renderAdminAcademicAnalytics,
  renderStudentPersonalAnalytics,
} from './views-academic.js';

const ROUTES = {
  'welcome': renderWelcomeView,
  'auth': renderAuthView,
  'admin/login': renderAdminLoginView,
  'student/home': renderStudentHome,
  'student/vault': renderStudyVault,
  'student/assignments': renderAssignmentsNotices,
  'student/analytics': renderStudentPersonalAnalytics,
  'student/profile': renderStudentProfile,
  'admin/dashboard': renderAdminDashboard,
  'admin/analytics': (el) => renderAdminAcademicAnalytics(el, 'admin'),
  'staff/dashboard': (el) => renderAdminAcademicAnalytics(el, 'staff'),
  'admin/students': renderAdminStudents,
  'admin/teachers': renderAdminTeachers,
  'admin/resources': renderAdminResources,
  'admin/timetable': renderAdminTimetable,
  'admin/settings': renderAdminSettings,
  'student/ai': (el) => renderAiHubView(el, 'student'),
  'teacher/ai': (el) => renderAiHubView(el, 'teacher'),
  'admin/ai': (el) => renderAiHubView(el, 'admin'),
};

function parseHash() {
  const raw = (window.location.hash || '#student/home').replace(/^#/, '');
  const [routePart, queryPart] = raw.split('?');
  const route = ROUTES[routePart] ? routePart : 'student/home';
  const query = {};
  if (queryPart) {
    for (const [k, v] of new URLSearchParams(queryPart).entries()) {
      query[k] = v;
    }
  }
  return { route, query };
}

function renderGlobalAlert() {
  const host = document.getElementById('global-alert-host');
  if (!host) return;
  const alert = store.state.emergencyAlert;
  if (!alert) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = `
    <div class="pointer-events-auto bg-gradient-to-r from-rose-50/95 via-rose-100/95 to-rose-50/95 border-b border-error/40 backdrop-blur-xl px-4 py-2.5 shadow-[0_6px_30px_rgba(239,68,68,0.15)] animate-enter">
      <div class="max-w-5xl mx-auto flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 text-xs">
          <span class="w-2.5 h-2.5 rounded-full bg-error animate-ping shrink-0"></span>
          <div>
            <span class="font-code font-bold text-error uppercase tracking-wider mr-1.5">CAMPUS ALERT (${esc(alert.sentAt)}):</span>
            <span class="font-semibold text-[#172B4D]">${esc(alert.title)}</span>
            <span class="text-rose-700/80 ml-1">— ${esc(alert.message)}</span>
          </div>
        </div>
        <button id="dismissGlobalAlertBtn" type="button" class="px-2.5 py-1 rounded bg-[#E6F4FF] hover:bg-white/20 text-[#172B4D] text-[11px] font-code shrink-0">
          Dismiss
        </button>
      </div>
    </div>
  `;
  host.querySelector('#dismissGlobalAlertBtn')?.addEventListener('click', () => {
    store.dismissAlert();
  });
}

let lastRoute = null;

function renderCurrentRoute() {
  const { route, query } = parseHash();
  const appEl = document.getElementById('app');
  if (!appEl) return;

  // Strict Admin / Staff Route Protection — block unauthorized users & students
  if (route.startsWith('admin/') && route !== 'admin/login') {
    if (!store.isAdminAuthenticated()) {
      showToast('Administrator authentication required.', 'warning');
      window.location.hash = '#admin/login';
      return;
    }
  }
  if (route.startsWith('staff/') || route.startsWith('teacher/')) {
    if (!store.isStaffAuthenticated()) {
      showToast('Staff or Administrator authentication required.', 'warning');
      window.location.hash = '#admin/login';
      return;
    }
  }

  const isRouteChange = lastRoute !== route;
  if (lastRoute && isRouteChange) {
    cleanupStudentViews();
    window.scrollTo({ top: 0 });
  }
  lastRoute = route;

  const handler = ROUTES[route] || renderAuthView;
  if (isRouteChange) {
    appEl.classList.remove('route-enter');
    void appEl.offsetWidth;
    appEl.classList.add('route-enter');
  }
  handler(appEl, query);
  init3DTilt(appEl);
  renderGlobalAlert();
}

window.addEventListener('hashchange', renderCurrentRoute);

store.subscribe((_state, remoteNote) => {
  // Avoid disrupting typing inside an open input modal; re-render main view safely
  const activeTag = document.activeElement?.tagName;
  const activeId = document.activeElement?.id;
  const modalOpen = document.getElementById('modal-host')?.innerHTML.trim().length > 0;
  const { route } = parseHash();
  const isAiHubRoute = route === 'student/ai' || route === 'teacher/ai' || route === 'admin/ai';

  renderGlobalAlert();
  if (remoteNote && String(remoteNote).trim()) {
    showToast(`Live Update: ${remoteNote}`, 'blue');
  }

  // Never tear down active AI Hub workspace on background store syncs
  if (isAiHubRoute) return;

  if (!modalOpen && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
    renderCurrentRoute();
  } else if (activeId === 'chatInput') {
    const draft = document.activeElement.value;
    renderCurrentRoute();
    const nextInp = document.getElementById('chatInput');
    if (nextInp) {
      nextInp.value = draft;
      nextInp.focus();
    }
  }
});

(async function bootstrap() {
  await store.init();
  const hasStudent = Boolean(store.getSession()?.token);
  const hasStaffOrAdmin = store.isStaffAuthenticated();
  const adminSess = store.getAdminSession();
  const rawHash = window.location.hash || '';

  if (hasStudent && (!rawHash || rawHash === '#welcome' || rawHash === '#auth')) {
    window.history.replaceState(null, '', '#student/home');
  } else if (hasStaffOrAdmin && (!rawHash || rawHash === '#welcome' || rawHash === '#auth' || rawHash === '#admin/login')) {
    const dest = adminSess?.role === 'teacher' ? '#staff/dashboard' : '#admin/dashboard';
    window.history.replaceState(null, '', dest);
  } else if (!rawHash) {
    let welcomeSeen = false;
    try { welcomeSeen = localStorage.getItem('live_ai_welcome_seen') === '1'; } catch {}
    window.history.replaceState(null, '', welcomeSeen ? '#auth' : '#welcome');
  }
  renderCurrentRoute();
})();
