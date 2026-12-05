import { store } from './store.js';
import {
  esc,
  showToast,
  openModal,
  closeModal,
  renderAdminSidebar,
  renderMobileMenuButton,
  bindAdminSidebarToggle,
  renderStudentBottomNav,
} from './ui.js';

let acadSearch = '';
let acadDeptFilter = 'ALL';
let acadSortBy = 'perf_desc';
let acadPage = 1;
const ACAD_PAGE_SIZE = 10;

function renderBarChart(items, labelKey, valueKey, colorHex = '#2563EB', emptyMsg = 'No recorded data yet.') {
  if (!Array.isArray(items) || items.length === 0) {
    return `<div class="p-6 text-center text-xs text-slate-400">${esc(emptyMsg)}</div>`;
  }
  return `
    <div class="space-y-2.5">
      ${items.map((it) => {
        const val = it[valueKey] === null || it[valueKey] === undefined ? 0 : Math.max(0, Math.min(100, Number(it[valueKey])));
        const displayVal = it[valueKey] === null || it[valueKey] === undefined ? 'N/A' : `${val}%`;
        return `
          <div class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium text-[#0F172A] truncate max-w-[70%]">${esc(it[labelKey])}</span>
              <span class="font-code font-semibold text-slate-700">${esc(displayVal)}</span>
            </div>
            <div class="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div class="h-full rounded-full transition-all duration-500" style="width:${val}%;background:${colorHex};"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openIndividualStudentAcademicModal(studentId, token) {
  openModal(`
    <div class="p-6 text-center text-xs text-slate-500">
      <span class="material-symbols-outlined animate-spin text-[#2563EB] text-[24px]">progress_activity</span>
      <p class="mt-2">Loading complete academic profile...</p>
    </div>
  `, { maxWidth: 'max-w-3xl' });

  fetch(`/api/academic/student?id=${encodeURIComponent(studentId)}&_t=${Date.now()}`, {
    headers: { 'X-Auth-Token': token },
    cache: 'no-store',
  })
    .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
    .then(({ ok, d }) => {
      if (!ok || !d.ok) {
        openModal(`<div class="p-6 text-xs text-rose-600">${esc(d.error || 'Failed to load student profile.')}</div>`);
        return;
      }
      const p = d.profile;
      const latestRep = (p.aiReports || [])[0];
      openModal(`
        <div class="p-5 sm:p-6 space-y-5 max-h-[85vh] overflow-y-auto">
          <div class="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl bg-[#2563EB] text-white font-headline font-bold flex items-center justify-center text-base">
                ${esc(p.student.initials)}
              </div>
              <div>
                <h3 class="font-headline text-lg font-bold text-[#0F172A]">${esc(p.student.name)}</h3>
                <p class="font-code text-xs text-slate-500">${esc(p.student.regNo)} • ${esc(p.student.department || 'Unassigned')}</p>
              </div>
            </div>
            <button type="button" data-close-modal class="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500">
              <span class="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div class="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
              <span class="text-[11px] text-slate-500 block">Attendance</span>
              <span class="font-code text-lg font-bold text-[#2563EB]">${p.attendancePercentage}%</span>
            </div>
            <div class="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <span class="text-[11px] text-slate-500 block">Overall Marks</span>
              <span class="font-code text-lg font-bold text-emerald-700">${p.overallPerformance !== null ? p.overallPerformance + '%' : 'N/A'}</span>
            </div>
            <div class="p-3 rounded-xl bg-purple-50/70 border border-purple-100">
              <span class="text-[11px] text-slate-500 block">Internal Avg</span>
              <span class="font-code text-lg font-bold text-[#7C3AED]">${p.internalAverage !== null ? p.internalAverage + '%' : 'N/A'}</span>
            </div>
            <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
              <span class="text-[11px] text-slate-500 block">Assignments</span>
              <span class="font-code text-lg font-bold text-amber-700">${p.assignmentStats.completed}/${p.assignmentStats.total}</span>
            </div>
          </div>

          ${p.missingDataFlags.length ? `
            <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <strong>Data Completeness Notice:</strong> ${esc(p.missingDataFlags.join(' '))}
            </div>
          ` : ''}

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="p-4 rounded-xl border border-slate-200 space-y-2.5">
              <h4 class="font-headline text-sm font-bold text-[#0F172A]">Subject-Wise Performance</h4>
              ${renderBarChart(p.subjectMarks, 'subject', 'percentage', '#2563EB', 'No subject marks recorded yet.')}
            </div>
            <div class="p-4 rounded-xl border border-slate-200 space-y-2.5">
              <h4 class="font-headline text-sm font-bold text-[#0F172A]">Exam Comparison</h4>
              ${renderBarChart(p.examComparison, 'examTitle', 'percentage', '#7C3AED', 'No examination results recorded yet.')}
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div class="p-4 rounded-xl border border-slate-200 space-y-2">
              <h4 class="font-headline text-sm font-bold text-[#0F172A]">Recent Attendance (${p.attendanceRecordCount})</h4>
              <div class="max-h-40 overflow-y-auto space-y-1.5">
                ${p.attendanceHistory.length ? p.attendanceHistory.slice(0, 12).map((r) => `
                  <div class="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                    <span class="font-code">${esc(r.date)} • ${esc(r.subject)}</span>
                    <span class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold ${r.status === 'Present' ? 'bg-emerald-100 text-emerald-700' : r.status === 'Late' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}">${esc(r.status)}</span>
                  </div>
                `).join('') : '<p class="text-slate-400">No attendance sessions logged.</p>'}
              </div>
            </div>
            <div class="p-4 rounded-xl border border-slate-200 space-y-2">
              <h4 class="font-headline text-sm font-bold text-[#0F172A]">Assignment Submissions</h4>
              <div class="max-h-40 overflow-y-auto space-y-1.5">
                ${p.assignments.length ? p.assignments.slice(0, 10).map((a) => `
                  <div class="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                    <span class="truncate max-w-[65%] font-medium">${esc(a.title)}</span>
                    <span class="px-2 py-0.5 rounded-full font-code text-[10px] ${a.status === 'Graded' || a.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}">${esc(a.status)}${a.score !== null ? ` (${a.score}/${a.points})` : ''}</span>
                  </div>
                `).join('') : '<p class="text-slate-400">No assignments found.</p>'}
              </div>
            </div>
          </div>

          <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <h4 class="font-headline text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                <span class="material-symbols-outlined text-[#2563EB] text-[18px]">psychology</span>
                <span>AI Academic Analysis</span>
              </h4>
              <button id="genStuAiReportBtn" type="button" class="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold">
                Generate AI Report
              </button>
            </div>
            <div id="stuAiReportBody" class="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              ${latestRep ? esc(latestRep.reportText) : 'Click "Generate AI Report" to analyze attendance, subject marks, and recommendations using actual database records.'}
            </div>
          </div>
        </div>
      `, { maxWidth: 'max-w-3xl' }, (host) => {
        host.querySelector('#genStuAiReportBtn')?.addEventListener('click', async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.textContent = 'Analyzing...';
          try {
            const res = await fetch('/api/academic/ai-analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
              body: JSON.stringify({ scope: 'student', targetId: studentId }),
            });
            const rep = await res.json().catch(() => ({}));
            if (!res.ok || !rep.ok) {
              showToast(rep.error || 'AI analysis failed.', 'error');
            } else {
              host.querySelector('#stuAiReportBody').textContent = rep.report.reportText;
              showToast('AI Academic Report generated!', 'success');
            }
          } finally {
            btn.disabled = false;
            btn.textContent = 'Generate AI Report';
          }
        });
      });
    });
}

export async function renderAdminAcademicAnalytics(container, mode = 'admin') {
  const token = store.getAdminSession()?.token || '';
  const isStaff = mode === 'staff' || store.getAdminSession()?.role === 'teacher';

  container.innerHTML = `
    <div class="theme-admin min-h-screen flex">
      ${renderAdminSidebar(isStaff ? 'staff/dashboard' : 'admin/analytics')}
      <div class="flex-1 flex flex-col min-w-0">
        <header class="admin-header sticky top-0 z-20 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            ${renderMobileMenuButton()}
            <div>
              <h1 class="font-headline text-xl font-bold text-[#0F172A]">${isStaff ? 'Staff Academic Portal' : 'Master Academic Analytics'}</h1>
              <p class="text-xs text-slate-500 mt-0.5">${isStaff ? 'Manage attendance, marks & progress for your assigned classes' : 'Real-time institutional performance, attendance, marks & AI insights'}</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button id="openMarkAttBtn" type="button" class="btn-3d px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[16px] text-[#2563EB]">fact_check</span>
              <span>Mark Attendance</span>
            </button>
            <button id="openEnterMarksBtn" type="button" class="btn-3d px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[16px]">grading</span>
              <span>Enter Exam Marks</span>
            </button>
            <button id="genClassAiBtn" type="button" class="btn-3d px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[16px]">auto_awesome</span>
              <span>Class AI Report</span>
            </button>
          </div>
        </header>

        <main id="acadAdminMain" class="p-4 sm:p-8 space-y-6 flex-1 animate-enter">
          <div class="p-10 text-center text-xs text-slate-500">Loading live academic analytics...</div>
        </main>
      </div>
    </div>
  `;

  bindAdminSidebarToggle(container);

  let overviewData = null;

  async function loadOverview() {
    const mainEl = container.querySelector('#acadAdminMain');
    try {
      const res = await fetch(`/api/academic/overview?_t=${Date.now()}`, {
        headers: { 'X-Auth-Token': token },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        mainEl.innerHTML = `<div class="p-6 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">${esc(data.error || 'Failed to load academic analytics.')}</div>`;
        return;
      }
      overviewData = data;
      renderDashboardBody();
    } catch {
      mainEl.innerHTML = '<div class="p-6 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">Network error loading academic analytics.</div>';
    }
  }

  function renderDashboardBody() {
    const mainEl = container.querySelector('#acadAdminMain');
    if (!overviewData || !mainEl) return;
    const { kpis, charts, students, auditLogs, classReports } = overviewData;

    const depts = ['ALL', ...new Set(students.map((s) => s.department).filter(Boolean))];
    const q = acadSearch.toLowerCase();
    let filtered = students.filter((s) => {
      const matchDept = acadDeptFilter === 'ALL' || s.department === acadDeptFilter;
      const matchQ = !q || (s.name || '').toLowerCase().includes(q) || (s.regNo || '').toLowerCase().includes(q);
      return matchDept && matchQ;
    });

    filtered.sort((a, b) => {
      if (acadSortBy === 'perf_desc') return (b.overallPerformance ?? -1) - (a.overallPerformance ?? -1);
      if (acadSortBy === 'perf_asc') return (a.overallPerformance ?? 999) - (b.overallPerformance ?? 999);
      if (acadSortBy === 'att_asc') return (a.attendancePercentage ?? 0) - (b.attendancePercentage ?? 0);
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / ACAD_PAGE_SIZE));
    if (acadPage > totalPages) acadPage = totalPages;
    const paged = filtered.slice((acadPage - 1) * ACAD_PAGE_SIZE, acadPage * ACAD_PAGE_SIZE);

    const perfBucketItems = Object.entries(charts.performanceBuckets || {}).map(([label, count]) => ({
      label: `${label} (${count} students)`,
      pct: kpis.totalStudents ? Math.round((count / kpis.totalStudents) * 100) : 0,
    }));

    mainEl.innerHTML = `
      <!-- 6 KPI Summary Cards -->
      <section class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div class="admin-card p-4">
          <span class="text-[11px] font-medium text-slate-500 block">Registered Students</span>
          <span class="font-code text-2xl font-bold text-[#0F172A] mt-1 block">${kpis.totalStudents}</span>
        </div>
        <div class="admin-card p-4">
          <span class="text-[11px] font-medium text-slate-500 block">Avg Attendance</span>
          <span class="font-code text-2xl font-bold text-[#2563EB] mt-1 block">${kpis.avgAttendance}%</span>
        </div>
        <div class="admin-card p-4">
          <span class="text-[11px] font-medium text-slate-500 block">Overall Performance</span>
          <span class="font-code text-2xl font-bold text-emerald-600 mt-1 block">${kpis.overallPerformance}%</span>
        </div>
        <div class="admin-card p-4">
          <span class="text-[11px] font-medium text-slate-500 block">Avg Internal Marks</span>
          <span class="font-code text-2xl font-bold text-[#7C3AED] mt-1 block">${kpis.avgInternalMarks}%</span>
        </div>
        <div class="admin-card p-4">
          <span class="text-[11px] font-medium text-slate-500 block">Assignment Completion</span>
          <span class="font-code text-2xl font-bold text-amber-600 mt-1 block">${kpis.assignmentCompletionRate}%</span>
        </div>
        <div class="admin-card p-4">
          <span class="text-[11px] font-medium text-slate-500 block">Needs Support</span>
          <span class="font-code text-2xl font-bold text-rose-600 mt-1 block">${kpis.studentsRequiringSupport}</span>
        </div>
      </section>

      <!-- Analytics Charts Grid -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="admin-card p-5 space-y-3">
          <h2 class="font-headline text-sm font-bold text-[#0F172A]">Subject-Wise Average Marks</h2>
          ${renderBarChart(charts.subjectAverages, 'subject', 'average', '#2563EB', 'No exam marks recorded yet. Use "Enter Exam Marks" to add data.')}
        </div>
        <div class="admin-card p-5 space-y-3">
          <h2 class="font-headline text-sm font-bold text-[#0F172A]">Class-Wise Attendance Comparison</h2>
          ${renderBarChart(charts.classComparison, 'className', 'avgAttendance', '#0EA5E9', 'No class data available.')}
        </div>
        <div class="admin-card p-5 space-y-3">
          <h2 class="font-headline text-sm font-bold text-[#0F172A]">Overall Performance Distribution</h2>
          ${renderBarChart(perfBucketItems, 'label', 'pct', '#10B981', 'No students registered.')}
        </div>
        <div class="admin-card p-5 space-y-3">
          <h2 class="font-headline text-sm font-bold text-[#0F172A]">Exam Performance Trends &amp; Assignments</h2>
          ${renderBarChart(charts.examTrends, 'examTitle', 'average', '#7C3AED', 'No examination trends recorded yet.')}
          <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-code text-slate-600">
            <span>Assignments Completed: ${charts.assignmentStats.completed}/${charts.assignmentStats.total}</span>
            <span>Pending: ${charts.assignmentStats.pending}</span>
          </div>
        </div>
      </section>

      <!-- Student Management & Individual Drilldown Table -->
      <section class="admin-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-headline text-base font-bold text-[#0F172A]">Student Academic Directory (${filtered.length})</h2>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <input id="acadSearchInp" type="search" value="${esc(acadSearch)}" placeholder="Search name or Reg No..." class="glass-input px-3 py-1.5 w-48" />
            <select id="acadDeptSel" class="glass-input px-2.5 py-1.5">
              ${depts.map((d) => `<option value="${esc(d)}" ${acadDeptFilter === d ? 'selected' : ''}>${esc(d === 'ALL' ? 'All Departments' : d)}</option>`).join('')}
            </select>
            <select id="acadSortSel" class="glass-input px-2.5 py-1.5">
              <option value="perf_desc" ${acadSortBy === 'perf_desc' ? 'selected' : ''}>Highest Performance</option>
              <option value="perf_asc" ${acadSortBy === 'perf_asc' ? 'selected' : ''}>Lowest Performance</option>
              <option value="att_asc" ${acadSortBy === 'att_asc' ? 'selected' : ''}>Lowest Attendance</option>
              <option value="name" ${acadSortBy === 'name' ? 'selected' : ''}>Name A-Z</option>
            </select>
          </div>
        </div>

        <div class="overflow-x-auto rounded-xl border border-slate-200 text-xs">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200 font-code text-[10px] uppercase text-slate-500">
                <th class="p-3">Student</th>
                <th class="p-3">Dept / Class</th>
                <th class="p-3">Attendance</th>
                <th class="p-3">Overall Marks</th>
                <th class="p-3">Internal Avg</th>
                <th class="p-3">Status</th>
                <th class="p-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${paged.length === 0 ? '<tr><td colspan="7" class="p-6 text-center text-slate-400">No matching students found.</td></tr>' : paged.map((s) => `
                <tr class="hover:bg-blue-50/40 cursor-pointer" data-open-stu="${esc(s.id)}">
                  <td class="p-3"><div class="font-semibold text-[#0F172A]">${esc(s.name)}</div><div class="font-code text-[10px] text-slate-500">${esc(s.regNo)}</div></td>
                  <td class="p-3 font-code text-slate-600">${esc(s.department || 'N/A')}</td>
                  <td class="p-3 font-code font-semibold ${s.attendancePercentage < 75 ? 'text-rose-600' : 'text-[#2563EB]'}">${s.attendancePercentage}%</td>
                  <td class="p-3 font-code font-semibold">${s.overallPerformance !== null ? s.overallPerformance + '%' : 'N/A'}</td>
                  <td class="p-3 font-code">${s.internalAverage !== null ? s.internalAverage + '%' : 'N/A'}</td>
                  <td class="p-3"><span class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold ${s.needsSupport ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${s.needsSupport ? 'Needs Support' : 'On Track'}</span></td>
                  <td class="p-3 text-right"><button type="button" class="px-2.5 py-1 rounded-lg bg-blue-50 text-[#2563EB] font-semibold hover:bg-blue-100">View Record</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="flex items-center justify-between text-xs text-slate-500">
          <span>Page ${acadPage} of ${totalPages}</span>
          <div class="flex gap-1.5">
            <button id="acadPrevPage" type="button" ${acadPage <= 1 ? 'disabled' : ''} class="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40">Prev</button>
            <button id="acadNextPage" type="button" ${acadPage >= totalPages ? 'disabled' : ''} class="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40">Next</button>
          </div>
        </div>
      </section>

      <!-- Class AI Report & Audit Log -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="admin-card p-5 space-y-2.5">
          <h3 class="font-headline text-sm font-bold text-[#0F172A]">Latest Class AI Academic Report</h3>
          <div id="classAiReportHost" class="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
            ${classReports[0] ? esc(classReports[0].reportText) : 'Click "Class AI Report" above to generate an overall institutional analysis from recorded data.'}
          </div>
        </div>
        <div class="admin-card p-5 space-y-2.5">
          <h3 class="font-headline text-sm font-bold text-[#0F172A]">Official Attendance &amp; Marks Audit Log</h3>
          <div class="max-h-60 overflow-y-auto space-y-1.5 text-xs">
            ${auditLogs.length ? auditLogs.slice(0, 15).map((a) => `
              <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex justify-between gap-2">
                <div><span class="font-semibold text-[#0F172A]">${esc(a.targetStudentName)}</span> — ${esc(a.summary)} <span class="text-slate-400">by ${esc(a.actorName)}</span></div>
                <span class="font-code text-[10px] text-slate-400 shrink-0">${new Date(a.createdAt).toLocaleDateString('en-IN')}</span>
              </div>
            `).join('') : '<p class="text-slate-400">No attendance or marks changes recorded yet.</p>'}
          </div>
        </div>
      </section>
    `;

    mainEl.querySelector('#acadSearchInp')?.addEventListener('input', (e) => { acadSearch = e.target.value; acadPage = 1; renderDashboardBody(); });
    mainEl.querySelector('#acadDeptSel')?.addEventListener('change', (e) => { acadDeptFilter = e.target.value; acadPage = 1; renderDashboardBody(); });
    mainEl.querySelector('#acadSortSel')?.addEventListener('change', (e) => { acadSortBy = e.target.value; renderDashboardBody(); });
    mainEl.querySelector('#acadPrevPage')?.addEventListener('click', () => { if (acadPage > 1) { acadPage--; renderDashboardBody(); } });
    mainEl.querySelector('#acadNextPage')?.addEventListener('click', () => { if (acadPage < totalPages) { acadPage++; renderDashboardBody(); } });
    mainEl.querySelectorAll('[data-open-stu]').forEach((row) => {
      row.addEventListener('click', () => openIndividualStudentAcademicModal(row.dataset.openStu, token));
    });
  }

  container.querySelector('#openMarkAttBtn')?.addEventListener('click', () => {
    const list = overviewData?.students || [];
    if (!list.length) return showToast('No students available in your scope.', 'warning');
    const classes = ['ALL', ...new Set(list.map((s) => s.department).filter(Boolean))];
    openModal(`
      <div class="p-6 space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-headline font-bold text-base text-[#0F172A]">Mark Class Attendance</h3>
          <button type="button" data-close-modal class="text-slate-400"><span class="material-symbols-outlined">close</span></button>
        </div>
        <form id="attForm" class="space-y-3 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select id="attClassSel" class="glass-input px-2.5 py-2">
              ${classes.map((c) => `<option value="${esc(c)}">${esc(c === 'ALL' ? 'All Classes' : c)}</option>`).join('')}
            </select>
            <input id="attSubj" type="text" required placeholder="Subject (e.g. Data Structures)" class="glass-input px-3 py-2" />
            <input id="attDate" type="date" required value="${new Date().toISOString().slice(0, 10)}" class="glass-input px-3 py-2 font-code" />
          </div>
          <div id="attBulkList" class="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60"></div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#2563EB] text-white font-semibold">Save Official Attendance</button>
        </form>
      </div>
    `, { maxWidth: 'max-w-xl' }, (host) => {
      const renderRows = () => {
        const cls = host.querySelector('#attClassSel').value;
        const filtered = list.filter((s) => cls === 'ALL' || s.department === cls);
        host.querySelector('#attBulkList').innerHTML = filtered.map((s) => `
          <div class="p-2.5 flex items-center justify-between gap-2 bg-white">
            <div class="min-w-0">
              <div class="font-semibold text-[#0F172A] truncate">${esc(s.name)}</div>
              <div class="font-code text-[10px] text-slate-500">${esc(s.regNo)} • ${esc(s.department || 'N/A')}</div>
            </div>
            <select data-att-stu="${esc(s.id)}" class="glass-input px-2.5 py-1 text-xs font-code">
              <option value="Present" selected>Present</option>
              <option value="Absent">Absent</option>
              <option value="Late">Late</option>
            </select>
          </div>
        `).join('') || '<p class="p-4 text-center text-slate-400">No students in this class.</p>';
      };
      renderRows();
      host.querySelector('#attClassSel').addEventListener('change', renderRows);
      host.querySelector('#attForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const entries = [...host.querySelectorAll('[data-att-stu]')].map((sel) => ({
          studentId: sel.dataset.attStu,
          status: sel.value,
        }));
        if (!entries.length) return showToast('No students selected.', 'warning');
        const res = await fetch('/api/academic/attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
          body: JSON.stringify({
            date: host.querySelector('#attDate').value,
            subject: host.querySelector('#attSubj').value.trim(),
            entries,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.ok) return showToast(d.error || 'Failed to save attendance.', 'error');
        showToast(`Attendance saved for ${d.updatedCount} student(s)!`, 'success');
        closeModal();
        loadOverview();
      });
    });
  });

  container.querySelector('#openEnterMarksBtn')?.addEventListener('click', () => {
    const list = overviewData?.students || [];
    if (!list.length) return showToast('No students available in your scope.', 'warning');
    const classes = ['ALL', ...new Set(list.map((s) => s.department).filter(Boolean))];
    openModal(`
      <div class="p-6 space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="font-headline font-bold text-base text-[#0F172A]">Enter / Edit Examination Marks</h3>
          <button type="button" data-close-modal class="text-slate-400"><span class="material-symbols-outlined">close</span></button>
        </div>
        <form id="marksForm" class="space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2">
            <select id="mkClassSel" class="glass-input px-2.5 py-2">
              ${classes.map((c) => `<option value="${esc(c)}">${esc(c === 'ALL' ? 'All Classes' : c)}</option>`).join('')}
            </select>
            <select id="mkStu" class="glass-input px-2.5 py-2"></select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <input id="mkSubj" type="text" required placeholder="Subject" class="glass-input px-3 py-2" />
            <select id="mkType" class="glass-input px-3 py-2">
              <option value="Internal Assessment 1">Internal Assessment 1</option>
              <option value="Internal Assessment 2">Internal Assessment 2</option>
              <option value="Model Examination">Model Examination</option>
              <option value="Assignment Marks">Assignment Marks</option>
              <option value="Practical Marks">Practical Marks</option>
              <option value="Semester Exam">Semester Exam</option>
            </select>
          </div>
          <input id="mkExamTitle" type="text" required value="Internal Assessment 1" placeholder="Exam Title" class="glass-input w-full px-3 py-2" />
          <div class="grid grid-cols-2 gap-2">
            <input id="mkObt" type="number" min="0" required placeholder="Marks Obtained" class="glass-input px-3 py-2 font-code" />
            <input id="mkMax" type="number" min="1" value="100" required placeholder="Max Marks" class="glass-input px-3 py-2 font-code" />
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#2563EB] text-white font-semibold">Save Official Marks</button>
        </form>
      </div>
    `, { maxWidth: 'max-w-md' }, (host) => {
      const populateStudents = () => {
        const cls = host.querySelector('#mkClassSel').value;
        const filtered = list.filter((s) => cls === 'ALL' || s.department === cls);
        host.querySelector('#mkStu').innerHTML = filtered.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.regNo)})</option>`).join('');
      };
      populateStudents();
      host.querySelector('#mkClassSel').addEventListener('change', populateStudents);
      host.querySelector('#mkType').addEventListener('change', (ev) => {
        host.querySelector('#mkExamTitle').value = ev.target.value;
      });
      host.querySelector('#marksForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await fetch('/api/academic/marks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
          body: JSON.stringify({
            studentId: host.querySelector('#mkStu').value,
            subject: host.querySelector('#mkSubj').value.trim(),
            examType: host.querySelector('#mkType').value,
            examTitle: host.querySelector('#mkExamTitle').value.trim(),
            marksObtained: Number(host.querySelector('#mkObt').value),
            maxMarks: Number(host.querySelector('#mkMax').value),
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.ok) return showToast(d.error || 'Failed to save marks.', 'error');
        showToast('Marks saved & audited!', 'success');
        closeModal();
        loadOverview();
      });
    });
  });

  container.querySelector('#genClassAiBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const orig = btn.innerHTML;
    btn.textContent = 'Analyzing...';
    try {
      const res = await fetch('/api/academic/ai-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify({ scope: 'class', targetId: 'ALL' }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) return showToast(d.error || 'AI analysis failed.', 'error');
      const host = container.querySelector('#classAiReportHost');
      if (host) host.textContent = d.report.reportText;
      showToast('Class AI report generated!', 'success');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  await loadOverview();
}

export async function renderStudentPersonalAnalytics(container) {
  const token = store.getSession()?.token || '';
  container.innerHTML = `
    <div class="theme-student min-h-screen">
      <div class="student-shell student-shell-frame pb-28 min-h-screen">
        <header class="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-indigo-100 px-5 py-3.5 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <a href="#student/home" class="btn-3d w-9 h-9 rounded-full bg-indigo-50/70 border border-indigo-100 flex items-center justify-center text-[#4F46E5]">
              <span class="material-symbols-outlined text-[20px]">arrow_back</span>
            </a>
            <div>
              <h1 class="font-headline text-lg font-bold text-[#1E1B4B]">My Academic Progress</h1>
              <p class="text-[11px] font-code text-[#4F46E5]">Personal Attendance, Marks &amp; AI Insights</p>
            </div>
          </div>
        </header>
        <main id="stuAcadMain" class="px-5 pt-5 space-y-5 animate-enter">
          <div class="student-card p-8 text-center text-xs text-slate-500">Loading your personal academic records...</div>
        </main>
      </div>
      ${renderStudentBottomNav('student/analytics')}
    </div>
  `;

  const mainEl = container.querySelector('#stuAcadMain');
  try {
    const res = await fetch(`/api/academic/me?_t=${Date.now()}`, {
      headers: { 'X-Auth-Token': token },
      cache: 'no-store',
    });
    const d = await res.json();
    if (!res.ok || !d.ok) {
      mainEl.innerHTML = `<div class="student-card p-6 text-xs text-rose-600">${esc(d.error || 'Please sign in as a student to view your academic dashboard.')}</div>`;
      return;
    }
    const p = d.profile;
    const latestRep = (p.aiReports || [])[0];

    mainEl.innerHTML = `
      <section class="student-card p-4 flex items-center gap-3">
        <div class="w-12 h-12 rounded-2xl bg-[#2563EB] text-white font-headline font-bold flex items-center justify-center text-base">${esc(p.student.initials)}</div>
        <div>
          <h2 class="font-headline text-base font-bold text-[#1E1B4B]">${esc(p.student.name)}</h2>
          <p class="font-code text-xs text-slate-500">${esc(p.student.regNo)} • ${esc(p.student.department || 'CSE')}</p>
        </div>
      </section>

      <section class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div class="student-card p-3.5"><span class="text-[11px] text-slate-500 block">Attendance (${p.presentDays || 0}/${p.workingDays || 0})</span><span class="font-code text-xl font-bold text-[#2563EB]">${p.attendancePercentage}%</span></div>
        <div class="student-card p-3.5"><span class="text-[11px] text-slate-500 block">Overall Marks</span><span class="font-code text-xl font-bold text-emerald-600">${p.overallPerformance !== null ? p.overallPerformance + '%' : 'N/A'}</span></div>
        <div class="student-card p-3.5"><span class="text-[11px] text-slate-500 block">Total Marks</span><span class="font-code text-xl font-bold text-[#7C3AED]">${p.totalMaxMarks > 0 ? `${p.totalMarksObtained}/${p.totalMaxMarks}` : 'N/A'}</span></div>
        <div class="student-card p-3.5"><span class="text-[11px] text-slate-500 block">Assignments</span><span class="font-code text-xl font-bold text-amber-600">${p.assignmentStats.completed}/${p.assignmentStats.total}</span></div>
      </section>

      <section class="student-card p-4 space-y-2.5">
        <h3 class="font-headline text-sm font-bold text-[#1E1B4B]">Assessment &amp; Examination Breakdown</h3>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-[10px] text-slate-500 block">Internal 1</span><span class="font-code font-bold text-[#1E1B4B]">${p.categoryBreakdown?.internal1 !== null && p.categoryBreakdown?.internal1 !== undefined ? p.categoryBreakdown.internal1 + '%' : 'N/A'}</span></div>
          <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-[10px] text-slate-500 block">Internal 2</span><span class="font-code font-bold text-[#1E1B4B]">${p.categoryBreakdown?.internal2 !== null && p.categoryBreakdown?.internal2 !== undefined ? p.categoryBreakdown.internal2 + '%' : 'N/A'}</span></div>
          <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-[10px] text-slate-500 block">Model Exam</span><span class="font-code font-bold text-[#1E1B4B]">${p.categoryBreakdown?.modelExam !== null && p.categoryBreakdown?.modelExam !== undefined ? p.categoryBreakdown.modelExam + '%' : 'N/A'}</span></div>
          <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-[10px] text-slate-500 block">Assignments</span><span class="font-code font-bold text-[#1E1B4B]">${p.categoryBreakdown?.assignmentMarks !== null && p.categoryBreakdown?.assignmentMarks !== undefined ? p.categoryBreakdown.assignmentMarks + '%' : 'N/A'}</span></div>
          <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-[10px] text-slate-500 block">Practical</span><span class="font-code font-bold text-[#1E1B4B]">${p.categoryBreakdown?.practicalMarks !== null && p.categoryBreakdown?.practicalMarks !== undefined ? p.categoryBreakdown.practicalMarks + '%' : 'N/A'}</span></div>
        </div>
      </section>

      <section class="student-card p-4 space-y-2.5">
        <h3 class="font-headline text-sm font-bold text-[#1E1B4B]">Subject-Wise Attendance</h3>
        ${renderBarChart(p.subjectAttendance || [], 'subject', 'percentage', '#0EA5E9', 'No subject-wise attendance sessions logged yet.')}
      </section>

      <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="student-card p-4 space-y-2.5">
          <h3 class="font-headline text-sm font-bold text-[#1E1B4B]">Subject-Wise Marks</h3>
          ${renderBarChart(p.subjectMarks, 'subject', 'percentage', '#2563EB', 'No subject marks recorded yet.')}
        </div>
        <div class="student-card p-4 space-y-2.5">
          <h3 class="font-headline text-sm font-bold text-[#1E1B4B]">Examination Progress</h3>
          ${renderBarChart(p.examComparison, 'examTitle', 'percentage', '#7C3AED', 'No examination results recorded yet.')}
        </div>
      </section>

      <section class="student-card p-4 space-y-2.5">
        <h3 class="font-headline text-sm font-bold text-[#1E1B4B]">Daily Attendance History</h3>
        <div class="max-h-52 overflow-y-auto space-y-1.5 text-xs">
          ${p.attendanceHistory.length ? p.attendanceHistory.map((r) => `
            <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
              <span class="font-code">${esc(r.date)} • ${esc(r.subject)}</span>
              <span class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold ${r.status === 'Present' ? 'bg-emerald-100 text-emerald-700' : r.status === 'Late' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}">${esc(r.status)}</span>
            </div>
          `).join('') : '<p class="text-slate-400">No daily attendance sessions recorded yet.</p>'}
        </div>
      </section>

      <section class="student-card p-4 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-headline text-sm font-bold text-[#1E1B4B] flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[#2563EB] text-[18px]">psychology</span>
            <span>My AI Academic Analysis</span>
          </h3>
          <button id="genMyAiBtn" type="button" class="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold">Generate My Analysis</button>
        </div>
        <div id="myAiReportBody" class="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
          ${latestRep ? esc(latestRep.reportText) : 'Click "Generate My Analysis" for personalized strengths, weak areas, and study recommendations based on your recorded marks and attendance.'}
        </div>
      </section>
    `;

    mainEl.querySelector('#genMyAiBtn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Analyzing...';
      try {
        const r = await fetch('/api/academic/ai-analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
          body: JSON.stringify({ scope: 'student' }),
        });
        const rep = await r.json().catch(() => ({}));
        if (!r.ok || !rep.ok) showToast(rep.error || 'AI analysis failed.', 'error');
        else {
          mainEl.querySelector('#myAiReportBody').textContent = rep.report.reportText;
          showToast('Your AI Academic Analysis is ready!', 'success');
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Generate My Analysis';
      }
    });
  } catch {
    mainEl.innerHTML = '<div class="student-card p-6 text-xs text-rose-600">Unable to load academic dashboard.</div>';
  }
}
