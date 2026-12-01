import { store } from './store.js';
import {
  esc,
  showToast,
  openModal,
  closeModal,
  confirmDelete,
  renderAdminSidebar,
  renderMobileMenuButton,
  bindAdminSidebarToggle,
  downloadTextFile,
  downloadDataUrl,
  downloadFromUrl,
  openNotificationsDrawer,
} from './ui.js';
import {
  OFFICIAL_TIMETABLE_META,
  OFFICIAL_PERIOD_TIMINGS,
  OFFICIAL_COURSES,
  OFFICIAL_TIMETABLE_SLOTS,
  validateOfficialTimetable,
} from './official-timetable.js';

function getDepartmentOptions(selectedValue = '') {
  const depts = store.state.settings.departments || [];
  const names = depts.map((d) => d.shortName || d.name).filter(Boolean);
  if (selectedValue && !names.includes(selectedValue)) {
    names.push(selectedValue);
  }
  return names;
}

function getProgramOptions(selectedValue = '') {
  const progs = store.state.settings.programs || [];
  const names = progs.map((p) => (p.code ? `${p.code} — ${p.name}` : p.name)).filter(Boolean);
  if (selectedValue && !names.includes(selectedValue)) {
    names.push(selectedValue);
  }
  return names;
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function inferMaterialType(fileName = '', mime = '') {
  const lower = fileName.toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'image';
  if (/\.(ppt|pptx)$/.test(lower)) return 'slides';
  if (/\.(zip|py|ipynb|js|ts|html|css|json)$/.test(lower)) return 'code';
  if (/\.(doc|docx|txt|md)$/.test(lower)) return 'doc';
  return 'pdf';
}

/* =========================================================================
   SHARED MODALS: NOTICES, EMERGENCY ALERT, STUDENTS, TEACHERS
   ========================================================================= */
function openNoticeModal(existing = null) {
  const isEdit = !!existing;
  const currentCat = existing?.category || 'OFFICIAL NOTICE';
  const currentColor = existing?.tagColor || 'purple';

  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 shadow-[0_0_50px_rgba(74,144,226,0.15)] overflow-hidden">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-gradient-to-r from-[#EBF4FF] to-[#E6F4FF]">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center">
            <span class="material-symbols-outlined text-[22px]">campaign</span>
          </div>
          <div>
            <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Notice / Announcement' : 'Publish Official Notice'}</h3>
            <p class="text-xs text-[#64748B]/70">Delivered immediately to all Student Portal feeds</p>
          </div>
        </div>
        <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-[#F0F8FF] hover:bg-[#E6F4FF] text-[#64748B] flex items-center justify-center">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
      <form id="noticeModalForm" class="p-6 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Category / Issuing Office</label>
            <input id="notCat" type="text" required value="${esc(currentCat)}" placeholder="e.g. EXAM CELL, ADMINISTRATION" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Tag Accent</label>
            <select id="notColor" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">
              <option value="purple" ${currentColor === 'purple' ? 'selected' : ''}>Neon Purple (General)</option>
              <option value="amber" ${currentColor === 'amber' ? 'selected' : ''}>Amber (Exam / Urgent)</option>
              <option value="emerald" ${currentColor === 'emerald' ? 'selected' : ''}>Emerald (Campus Update)</option>
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">Notice Title</label>
          <input id="notTitle" type="text" required value="${esc(existing?.title || '')}" placeholder="Enter notice headline" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
        </div>
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">Notice Content</label>
          <textarea id="notBody" rows="3" required placeholder="Write the full notice or announcement details..." class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">${esc(existing?.body || '')}</textarea>
        </div>
        <label class="flex items-center gap-2 text-xs text-[#64748B]/80 cursor-pointer">
          <input id="notAttach" type="checkbox" ${existing?.hasAttachment ? 'checked' : ''} class="rounded bg-white/80 border-glass-border text-neon-purple focus:ring-[#4A90E2]/30" />
          Enable circular download button for students
        </label>
        <div class="pt-4 border-t border-glass-border flex justify-end gap-3">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2.5 rounded-md bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label shadow-[0_0_18px_rgba(74,144,226,0.2)]">
            ${isEdit ? 'Save Notice Changes' : 'Publish Notice'}
          </button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#noticeModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const payload = {
        category: host.querySelector('#notCat').value,
        tagColor: host.querySelector('#notColor').value,
        title: host.querySelector('#notTitle').value,
        body: host.querySelector('#notBody').value,
        hasAttachment: host.querySelector('#notAttach').checked,
      };
      try {
        if (isEdit) {
          await store.updateNotice(existing.id, payload);
          showToast('Notice updated and synced!', 'success');
        } else {
          await store.publishNotice(payload);
          showToast('Notice published and synced to Student App!', 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save notice', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

function openEmergencyBroadcastModal() {
  openModal(`
    <div class="rounded-2xl bg-white/92 border border-error/60 shadow-[0_0_50px_rgba(244,63,94,0.3)] overflow-hidden">
      <div class="px-6 py-4 border-b border-error/30 flex items-center justify-between bg-error/10">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-error/20 border border-error/50 text-error flex items-center justify-center">
            <span class="material-symbols-outlined text-[22px]">warning</span>
          </div>
          <div>
            <h3 class="font-headline text-headline-sm text-[#172B4D]">Broadcast Emergency Campus Alert</h3>
            <p class="text-xs text-rose-700/75">Triggers an instant top-of-screen alert banner across all connected screens</p>
          </div>
        </div>
        <button type="button" data-close-modal class="text-rose-700 hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="emergencyForm" class="p-6 space-y-4">
        <div>
          <label class="block text-xs font-label text-rose-700 mb-1">Alert Headline</label>
          <input id="alertTitle" type="text" required placeholder="Enter urgent alert headline" class="w-full px-3.5 py-2.5 rounded-md bg-white/85 border border-error/40 text-[#172B4D] text-sm outline-none focus:border-error" />
        </div>
        <div>
          <label class="block text-xs font-label text-rose-700 mb-1">Alert Message</label>
          <textarea id="alertMsg" rows="3" required placeholder="Enter instructions for students and faculty..." class="w-full px-3.5 py-2.5 rounded-md bg-white/85 border border-error/40 text-[#172B4D] text-sm outline-none focus:border-error"></textarea>
        </div>
        <div class="pt-4 border-t border-error/25 flex justify-end gap-3">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2.5 rounded-md bg-error hover:bg-rose-500 text-white text-xs font-label shadow-[0_0_20px_rgba(244,63,94,0.45)] flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[16px]">campaign</span> Send Live Alert Now
          </button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#emergencyForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await store.broadcastAlert(
        host.querySelector('#alertTitle').value,
        host.querySelector('#alertMsg').value
      );
      closeModal();
      showToast('Emergency campus alert broadcast!', 'warning');
    });
  });
}

function openAddEditStudentModal(existing = null) {
  const deptOpts = getDepartmentOptions(existing?.department || '');
  const progOpts = getProgramOptions(existing?.program || '');
  const domain = store.state.settings.domain || 'college.edu';
  const isEdit = !!existing;

  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 shadow-[0_0_50px_rgba(74,144,226,0.15)] overflow-hidden">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-gradient-to-r from-[#EBF4FF] to-[#E6F4FF]">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-neon-purple/20 border border-[#4A90E2]/35 text-neon-purple flex items-center justify-center">
            <span class="material-symbols-outlined text-[22px]">${isEdit ? 'edit' : 'person_add'}</span>
          </div>
          <div>
            <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Student Record' : 'Add Student'}</h3>
            <p class="text-body-sm text-[#64748B]/70 text-xs">Student becomes Active once they sign in to the portal</p>
          </div>
        </div>
        <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-[#F0F8FF] hover:bg-[#E6F4FF] text-[#64748B] flex items-center justify-center">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      <form id="studentModalForm" class="p-6 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label class="block text-label-md text-[#64748B] mb-1.5">Full Student Name</label>
            <input id="stuName" type="text" required value="${esc(existing?.name || '')}" placeholder="Enter student full name" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
          </div>
          <div>
            <label class="block text-label-md text-[#64748B] mb-1.5">Institutional Email</label>
            <input id="stuEmail" type="email" required value="${esc(existing?.email || '')}" placeholder="student@${esc(domain)}" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
          </div>
          <div>
            <label class="block text-label-md text-[#64748B] mb-1.5">Phone Number</label>
            <input id="stuPhone" type="tel" value="${esc(existing?.phone || '')}" placeholder="e.g. +91 9876543210" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
          </div>
          <div>
            <label class="block text-label-md text-[#64748B] mb-1.5">Register Number</label>
            <input id="stuRegNo" type="text" required value="${esc(existing?.regNo || '')}" placeholder="Enter register number" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code focus:border-[#4A90E2] outline-none" />
          </div>
          <div>
            <label class="block text-label-md text-[#64748B] mb-1.5">${isEdit ? 'Password (leave blank to keep)' : 'Initial Password'}</label>
            <input id="stuPwd" type="password" ${isEdit ? '' : 'required'} placeholder="${isEdit ? 'Unchanged' : 'Create login password'}" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code focus:border-[#4A90E2] outline-none" />
          </div>
          <div>
            <label class="block text-label-md text-[#64748B] mb-1.5">Department</label>
            ${deptOpts.length > 0 ? `
              <select id="stuDept" required class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none">
                <option value="">Select department</option>
                ${deptOpts.map((d) => `<option value="${esc(d)}" ${existing?.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>
            ` : `
              <input id="stuDept" type="text" value="${esc(existing?.department || '')}" placeholder="Add departments in College Settings first" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-amber-500/40 text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
            `}
          </div>
          <div>
            <label class="block text-label-md text-[#64748B] mb-1.5">Academic Program</label>
            ${progOpts.length > 0 ? `
              <select id="stuProgram" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none">
                <option value="">Select academic program</option>
                ${progOpts.map((p) => `<option value="${esc(p)}" ${existing?.program === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
              </select>
            ` : `
              <input id="stuProgram" type="text" value="${esc(existing?.program || '')}" placeholder="Optional (add programs in College Settings)" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
            `}
          </div>
          <div class="grid grid-cols-2 gap-3 md:col-span-2">
            <div>
              <label class="block text-label-md text-[#64748B] mb-1.5">Academic Year</label>
              <select id="stuYear" class="w-full px-3 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none">
                ${['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((y) => `<option ${existing?.year === y ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-label-md text-[#64748B] mb-1.5">Section</label>
              <input id="stuSec" type="text" value="${esc(existing?.section || 'Sec A')}" placeholder="e.g. Sec A" class="w-full px-3 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
            </div>
          </div>
        </div>

        <div class="pt-4 border-t border-glass-border flex items-center justify-end gap-3">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-[#F0F8FF] hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D] text-xs font-label">Cancel</button>
          <button type="submit" class="px-5 py-2.5 rounded-md bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label shadow-[0_0_18px_rgba(74,144,226,0.2)] border border-[#4A90E2]/35 flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[16px]">check</span>
            <span>${isEdit ? 'Save Changes' : 'Add Student'}</span>
          </button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#studentModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalHtml = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const payload = {
        name: host.querySelector('#stuName').value.trim(),
        email: host.querySelector('#stuEmail').value.trim(),
        phone: (host.querySelector('#stuPhone')?.value || '').trim(),
        regNo: host.querySelector('#stuRegNo').value.trim().toUpperCase(),
        department: host.querySelector('#stuDept').value.trim(),
        program: host.querySelector('#stuProgram').value.trim(),
        year: host.querySelector('#stuYear').value,
        section: host.querySelector('#stuSec').value.trim() || 'Sec A',
      };
      const pwd = host.querySelector('#stuPwd').value;
      if (pwd) payload.password = pwd;

      try {
        if (isEdit) {
          await store.updateStudent(existing.id, payload);
          showToast(`Updated ${payload.name}'s record`, 'success');
        } else {
          await store.registerOrAddStudent(payload, { markLoggedIn: false });
          showToast(`Added ${payload.name} (${payload.regNo}) — Active once they sign in.`, 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save student record', 'error');
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHtml;
      }
    });
  });
}

function openTeacherModal(existing = null) {
  const isEdit = !!existing;
  const deptOpts = getDepartmentOptions(existing?.department || '');
  const domain = store.state.settings.domain || 'college.edu';

  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 shadow-[0_0_50px_rgba(74,144,226,0.15)] overflow-hidden">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-gradient-to-r from-[#EBF4FF] to-[#E6F4FF]">
        <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Professor / Teacher' : 'Add New Professor'}</h3>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="teacherModalForm" class="p-6 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Full Name &amp; Title</label>
            <input id="teaName" type="text" required value="${esc(existing?.name || '')}" placeholder="Enter professor full name" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Staff ID</label>
            <input id="teaStaffId" type="text" value="${esc(existing?.staffId || '')}" placeholder="Optional (auto-generated if blank)" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Official Email</label>
            <input id="teaEmail" type="email" required value="${esc(existing?.email || '')}" placeholder="professor@${esc(domain)}" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Department</label>
            ${deptOpts.length > 0 ? `
              <select id="teaDept" required class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">
                <option value="">Select department</option>
                ${deptOpts.map((d) => `<option value="${esc(d)}" ${existing?.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>
            ` : `
              <input id="teaDept" type="text" required value="${esc(existing?.department || '')}" placeholder="Enter department (or add in College Settings)" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-amber-500/40 text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
            `}
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Assigned Course / Subject</label>
            <input id="teaCourse" type="text" required value="${esc(existing?.course || '')}" placeholder="Enter assigned course" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Room / Classroom</label>
            <input id="teaHall" type="text" value="${esc(existing?.hall || '')}" placeholder="Enter classroom or hall" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Status</label>
            <select id="teaStatus" class="w-full px-3 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">
              ${['Offline', 'Office Hours', 'Streaming Live'].map((st) => `<option value="${st}" ${(existing?.status || 'Offline') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Classes Scheduled Today</label>
            <input id="teaClassesToday" type="number" min="0" max="20" value="${existing?.classesToday ?? 0}" class="w-full px-3.5 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div class="pt-4 border-t border-glass-border flex items-center justify-end gap-3">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-md bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label shadow-[0_0_16px_rgba(74,144,226,0.35)]">
            ${isEdit ? 'Save Teacher Changes' : 'Add Professor'}
          </button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#teacherModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const payload = {
        name: host.querySelector('#teaName').value.trim(),
        staffId: host.querySelector('#teaStaffId').value.trim(),
        email: host.querySelector('#teaEmail').value.trim(),
        department: host.querySelector('#teaDept').value.trim(),
        course: host.querySelector('#teaCourse').value.trim(),
        hall: host.querySelector('#teaHall').value.trim(),
        status: host.querySelector('#teaStatus').value,
        classesToday: Math.max(0, Number(host.querySelector('#teaClassesToday').value) || 0),
      };
      try {
        if (isEdit) {
          if (!payload.staffId) payload.staffId = existing.staffId;
          await store.updateTeacher(existing.id, payload);
          showToast(`Updated ${payload.name}'s profile`, 'success');
        } else {
          await store.addTeacher(payload);
          showToast(`Added ${payload.name} to faculty directory!`, 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save faculty record', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

function openChangeAdminPasswordModal() {
  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 shadow-[0_0_50px_rgba(74,144,226,0.15)] overflow-hidden">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-gradient-to-r from-[#EBF4FF] to-[#E6F4FF]">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-neon-purple/20 border border-[#4A90E2]/35 text-neon-purple flex items-center justify-center">
            <span class="material-symbols-outlined text-[22px]">lock_reset</span>
          </div>
          <div>
            <h3 class="font-headline text-headline-sm text-[#172B4D]">Change Administrator Password</h3>
            <p class="text-xs text-[#64748B]/70">Stored securely using PBKDF2-SHA256 hashing on the backend</p>
          </div>
        </div>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="changeAdminPwdForm" class="p-6 space-y-4">
        <div id="adminPwdErr" class="hidden p-3 rounded-lg bg-error/15 border border-error/45 text-rose-700 text-xs"></div>
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">Current Password</label>
          <div class="relative flex items-center">
            <input id="admCurPwd" type="password" required placeholder="Enter current password" class="w-full pl-3.5 pr-11 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
            <button type="button" data-eye-target="admCurPwd" class="absolute right-2 w-8 h-8 flex items-center justify-center text-[#64748B]/70 hover:text-[#172B4D]"><span class="material-symbols-outlined text-[18px]">visibility</span></button>
          </div>
        </div>
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">New Password (minimum 8 characters)</label>
          <div class="relative flex items-center">
            <input id="admNewPwd" type="password" required minlength="8" placeholder="Enter new strong password" class="w-full pl-3.5 pr-11 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
            <button type="button" data-eye-target="admNewPwd" class="absolute right-2 w-8 h-8 flex items-center justify-center text-[#64748B]/70 hover:text-[#172B4D]"><span class="material-symbols-outlined text-[18px]">visibility</span></button>
          </div>
        </div>
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">Confirm New Password</label>
          <div class="relative flex items-center">
            <input id="admConfPwd" type="password" required minlength="8" placeholder="Re-enter new password" class="w-full pl-3.5 pr-11 py-2.5 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
            <button type="button" data-eye-target="admConfPwd" class="absolute right-2 w-8 h-8 flex items-center justify-center text-[#64748B]/70 hover:text-[#172B4D]"><span class="material-symbols-outlined text-[18px]">visibility</span></button>
          </div>
        </div>
        <div class="pt-4 border-t border-glass-border flex justify-end gap-3">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button id="saveAdminPwdBtn" type="submit" class="px-5 py-2 rounded-md bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label">Update Admin Password</button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelectorAll('[data-eye-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = host.querySelector(`#${btn.dataset.eyeTarget}`);
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.querySelector('.material-symbols-outlined').textContent = show ? 'visibility_off' : 'visibility';
      });
    });
    host.querySelector('#changeAdminPwdForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = host.querySelector('#adminPwdErr');
      errEl.classList.add('hidden');
      const cur = host.querySelector('#admCurPwd').value;
      const next = host.querySelector('#admNewPwd').value;
      const conf = host.querySelector('#admConfPwd').value;
      if (next.length < 8) {
        errEl.textContent = 'New password must be at least 8 characters.';
        errEl.classList.remove('hidden');
        return;
      }
      if (next !== conf) {
        errEl.textContent = 'New password and confirmation do not match.';
        errEl.classList.remove('hidden');
        return;
      }
      const btn = host.querySelector('#saveAdminPwdBtn');
      btn.disabled = true;
      btn.textContent = 'Updating...';
      const res = await store.changeAdminPassword(cur, next);
      btn.disabled = false;
      btn.textContent = 'Update Admin Password';
      if (!res.ok) {
        errEl.textContent = res.error || 'Failed to change password.';
        errEl.classList.remove('hidden');
        return;
      }
      closeModal();
      showToast('Administrator password updated securely!', 'success');
    });
  }, 'max-w-lg');
}

/* =========================================================================
   SCREEN 8: ADMIN DASHBOARD
   ========================================================================= */
export function renderAdminDashboard(container) {
  const { settings, students, teachers, materials, notices, timetable, events, timetableImage, activityLog } = store.state;
  const activeStudents = store.getActiveStudents();
  const liveTeachers = teachers.filter((t) => t.status === 'Streaming Live');
  const mustChangePwd = !!store.getAdminSession()?.mustChangePassword;

  container.innerHTML = `
    <div class="theme-admin min-h-screen flex">
      ${renderAdminSidebar('admin/dashboard')}

      <div class="flex-1 flex flex-col min-w-0">
        <header class="admin-header sticky top-0 z-20 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            ${renderMobileMenuButton()}
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h1 class="font-headline text-xl font-bold text-[#0F172A] tracking-tight">Central Operations Console</h1>
                <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-code text-[11px] font-medium">
                  System Online
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">${esc(settings.collegeName || 'Configure your institution name in College Settings')}</p>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <div class="relative w-56 hidden md:block">
              <span class="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px]">search</span>
              <input id="adminQuickSearch" type="text" placeholder="Search students..." class="glass-input w-full pl-9 pr-4 py-2 text-xs placeholder-slate-400" />
            </div>

            <button id="dashAddStudentBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold flex items-center gap-1.5 shadow-sm">
              <span class="material-symbols-outlined text-[16px]">person_add</span>
              <span>Add Student</span>
            </button>

            <button id="adminActivityBtn" type="button" title="Activity Log" class="btn-3d w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-[#0F172A] relative shadow-xs">
              <span class="material-symbols-outlined text-[20px]">notifications</span>
              ${activityLog.length > 0 ? `<span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#2563EB]"></span>` : ''}
            </button>
          </div>
        </header>

        <main class="p-4 sm:p-8 space-y-7 flex-1 animate-enter">
          ${mustChangePwd ? `
            <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="material-symbols-outlined text-amber-600 text-[24px]">security</span>
                <div class="text-xs">
                  <div class="font-label font-semibold text-[#0F172A]">Security Recommendation: Change Initial Administrator Password</div>
                  <div class="text-amber-800/80">You are currently signed in with the initial password. Update it now to secure your Admin Console.</div>
                </div>
              </div>
              <button id="dashChangePwdBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-label font-semibold">
                Change Password Now
              </button>
            </div>
          ` : ''}

          <!-- KPI Row (100% Real Dynamic Counts) -->
          <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <a href="#admin/students" class="admin-card card-3d p-5 relative overflow-hidden group block">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-slate-500 font-medium text-xs">Total Students</span>
                  <div class="font-code text-3xl text-[#0F172A] font-bold mt-1.5 tracking-tight">${students.length.toLocaleString()}</div>
                </div>
                <div class="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-[#2563EB] flex items-center justify-center">
                  <span class="material-symbols-outlined text-[22px]">school</span>
                </div>
              </div>
              <div class="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs font-code">
                <span class="${activeStudents.length > 0 ? 'text-emerald-600' : 'text-slate-400'} flex items-center gap-1 font-medium">
                  <span class="material-symbols-outlined text-sm">verified_user</span> ${activeStudents.length} Active
                </span>
                <span class="text-slate-400">logged in</span>
              </div>
            </a>

            <a href="#admin/teachers" class="admin-card card-3d p-5 relative overflow-hidden group block">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-slate-500 font-medium text-xs">Faculty &amp; Professors</span>
                  <div class="font-code text-3xl text-[#0F172A] font-bold mt-1.5 tracking-tight">${teachers.length.toLocaleString()}</div>
                </div>
                <div class="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center">
                  <span class="material-symbols-outlined text-[22px]">co_present</span>
                </div>
              </div>
              <div class="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs font-code">
                <span class="${liveTeachers.length > 0 ? 'text-emerald-600' : 'text-slate-400'} flex items-center gap-1 font-medium">
                  <span class="material-symbols-outlined text-sm">check_circle</span> ${liveTeachers.length} Live
                </span>
                <span class="text-slate-400">${teachers.length === 0 ? 'none registered' : 'registered faculty'}</span>
              </div>
            </a>

            <a href="#admin/resources" class="admin-card card-3d p-5 relative overflow-hidden group block">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-slate-500 font-medium text-xs">Materials &amp; Notices</span>
                  <div class="font-code text-3xl text-[#0F172A] font-bold mt-1.5 tracking-tight">${(materials.length + notices.length).toLocaleString()}</div>
                </div>
                <div class="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
                  <span class="material-symbols-outlined text-[22px]">campaign</span>
                </div>
              </div>
              <div class="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs font-code">
                <span class="text-[#2563EB] font-semibold">${materials.length} Materials</span>
                <span class="text-slate-400">• ${notices.length} Notices</span>
              </div>
            </a>

            <a href="#admin/timetable" class="admin-card card-3d p-5 relative overflow-hidden group block">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-slate-500 font-medium text-xs">Timetable &amp; Events</span>
                  <div class="font-code text-3xl text-[#0F172A] font-bold mt-1.5 tracking-tight">${(timetable.length + events.length).toLocaleString()}</div>
                </div>
                <div class="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
                  <span class="material-symbols-outlined text-[22px]">event_upcoming</span>
                </div>
              </div>
              <div class="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs font-code">
                <span class="${timetableImage ? 'text-emerald-600 font-medium' : 'text-slate-400'}">${timetableImage ? 'Timetable Image Ready' : `${events.length} Events`}</span>
                <span class="text-slate-400">• ${timetable.length} Slots</span>
              </div>
            </a>
          </section>

          <!-- Operational Row -->
          <section class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <!-- Left 2 Cols: Live AI Classroom Hub -->
            <div class="lg:col-span-2 admin-card p-6 space-y-5">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 class="font-headline text-lg font-bold text-[#0F172A]">Live AI Classroom Hub</h2>
                  <p class="text-slate-500 text-xs mt-0.5">Real-time status of registered faculty classrooms</p>
                </div>
                <span class="px-3 py-1 rounded-full ${liveTeachers.length > 0 ? 'bg-blue-50 border-blue-200 text-[#2563EB]' : 'bg-slate-100 border-slate-200 text-slate-500'} border font-code text-xs flex items-center gap-1.5">
                  ${liveTeachers.length > 0 ? '<span class="w-2 h-2 rounded-full bg-[#2563EB] animate-ping"></span>' : '<span class="w-2 h-2 rounded-full bg-slate-400"></span>'}
                  ${liveTeachers.length} ${liveTeachers.length === 1 ? 'Hall' : 'Halls'} Live
                </span>
              </div>

              ${teachers.length === 0 ? `
                <div class="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-3">
                  <div class="w-12 h-12 mx-auto rounded-xl bg-blue-50 border border-blue-100 text-[#2563EB] flex items-center justify-center">
                    <span class="material-symbols-outlined text-[24px]">co_present</span>
                  </div>
                  <div>
                    <h3 class="font-headline text-base font-semibold text-[#0F172A]">No Faculty Registered Yet</h3>
                    <p class="text-xs text-slate-500 mt-0.5">Add professors in Manage Teachers to manage classroom sessions here.</p>
                  </div>
                  <a href="#admin/teachers" class="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-xs font-label font-semibold text-white transition-colors">
                    <span class="material-symbols-outlined text-[16px]">person_add</span>
                    <span>Go to Manage Teachers</span>
                  </a>
                </div>
              ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                  ${teachers.slice(0, 4).map((t) => `
                    <div class="p-4 rounded-lg bg-[#E6F4FF]/50 border ${t.status === 'Streaming Live' ? 'border-[#4A90E2]/25' : 'border-glass-border'} relative group">
                      <div class="flex items-center justify-between mb-2 gap-2">
                        <span class="font-code text-xs text-neon-purple font-semibold truncate">${esc((t.hall || 'Unassigned Hall').toUpperCase())}</span>
                        <span class="px-2 py-0.5 rounded-full ${t.status === 'Streaming Live' ? 'bg-success/20 text-success border-success/30' : 'bg-[#E6F4FF] text-[#64748B] border-white/20'} font-code text-[11px] border shrink-0">
                          ${esc(t.status || 'Offline')}
                        </span>
                      </div>
                      <h3 class="font-headline text-title-md text-[#172B4D] truncate">${esc(t.course || 'No Course Assigned')}</h3>
                      <p class="text-body-sm text-[#64748B]/65 text-xs truncate">Instructor: ${esc(t.name)}</p>
                      <div class="mt-3 pt-3 border-t border-glass-border flex items-center justify-between text-xs font-code text-[#64748B]/60">
                        <span>${esc(t.department || 'No Dept')}</span>
                        <button type="button" data-toggle-hub-live="${esc(t.id)}" class="text-neon-purple hover:underline">
                          ${t.status === 'Streaming Live' ? 'End Stream' : 'Start Live'}
                        </button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              `}

              <div class="pt-2 flex flex-wrap items-center gap-3">
                <button id="emergencyAlertBtn" type="button" class="px-3.5 py-2 rounded-md bg-error/15 hover:bg-error/25 border border-error/40 text-xs font-label text-rose-700 flex items-center gap-1.5 transition-colors">
                  <span class="material-symbols-outlined text-[16px] text-error">campaign</span>
                  Broadcast Emergency Alert
                </button>
                <a href="#admin/timetable" class="px-3.5 py-2 rounded-md bg-[#F0F8FF] hover:bg-[#E6F4FF] border border-glass-border text-xs font-label text-[#172B4D] flex items-center gap-1.5 transition-colors">
                  <span class="material-symbols-outlined text-[16px] text-electric-violet">calendar_month</span>
                  Manage Timetable
                </a>
                <a href="#student/home" target="_blank" class="px-3.5 py-2 rounded-md bg-neon-purple/15 hover:bg-neon-purple/25 border border-[#4A90E2]/25 text-xs font-label text-[#64748B] hover:text-[#172B4D] flex items-center gap-1.5 transition-colors">
                  <span class="material-symbols-outlined text-[16px] text-neon-purple">open_in_new</span>
                  Open Student Portal
                </a>
              </div>
            </div>

            <!-- Right 1 Col: Recent Notices -->
            <div class="p-6 rounded-xl bg-white/80 border border-[#4A90E2]/15 shadow-[0_4px_30px_rgba(74,144,226,0.08)] space-y-4">
              <div class="flex items-center justify-between">
                <h2 class="font-headline text-title-lg text-[#172B4D]">Recent Notices</h2>
                <button id="publishNoticeBtn" type="button" class="text-xs font-label text-neon-purple hover:underline">+ Publish New</button>
              </div>
              ${notices.length === 0 ? `
                <div class="p-6 rounded-lg bg-[#E6F4FF]/60 border border-dashed border-glass-border text-center space-y-2">
                  <span class="material-symbols-outlined text-[#64748B]/40 text-[28px]">campaign</span>
                  <p class="text-xs text-[#64748B]/65">No notices published yet.</p>
                </div>
              ` : `
                <div class="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  ${notices.slice(0, 5).map((n) => `
                    <div class="p-3 rounded-lg bg-[#F0F8FF] border border-[#4A90E2]/10 group">
                      <div class="flex items-center justify-between gap-2 mb-1">
                        <span class="font-code text-[11px] ${n.tagColor === 'amber' ? 'text-amber-400' : n.tagColor === 'emerald' ? 'text-emerald-400' : 'text-neon-purple'} font-medium truncate">${esc(n.category)}</span>
                        <div class="flex items-center gap-1 shrink-0">
                          <span class="text-[10px] font-code text-[#64748B]/50">${esc(n.timeLabel)}</span>
                          <button type="button" data-dash-del-not="${esc(n.id)}" title="Delete Notice" class="p-1 rounded hover:bg-error/20 text-[#64748B]/60 hover:text-error transition-colors">
                            <span class="material-symbols-outlined text-[15px]">delete</span>
                          </button>
                        </div>
                      </div>
                      <h4 class="text-sm font-label font-semibold text-[#172B4D]">${esc(n.title)}</h4>
                      <p class="text-body-sm text-[#64748B]/70 text-xs mt-1">${esc(n.body)}</p>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          </section>

          <!-- Real-Time Activity Log (Real Events Only) -->
          <section class="p-5 rounded-xl bg-white/75 border border-[#4A90E2]/10">
            <div class="flex items-center justify-between mb-3">
              <h3 class="font-headline text-title-md text-[#172B4D] flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-success animate-pulse"></span>
                Recent System Activity
              </h3>
              <span class="font-code text-[11px] text-[#64748B]/60">Revision #${store.state.revision}</span>
            </div>
            ${activityLog.length === 0 ? `
              <p class="text-xs font-code text-[#64748B]/50 py-2">No recorded admin or student activity yet.</p>
            ` : `
              <div class="space-y-1.5 font-code text-xs max-h-36 overflow-y-auto">
                ${activityLog.slice(0, 8).map((a) => `
                  <div class="flex items-center justify-between gap-4 py-1 border-b border-white/5 last:border-0">
                    <span class="text-[#64748B]/90">${esc(a.text)}</span>
                    <span class="text-[#64748B]/45 text-[10px] shrink-0">${new Date(a.time).toLocaleTimeString()}</span>
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <!-- Online Students Widget (live presence) -->
          <section id="onlineStudentsWidget" class="p-5 rounded-xl bg-white/75 border border-[#4A90E2]/10">
            <div class="flex items-center gap-2 mb-2">
              <span class="w-2 h-2 rounded-full bg-success animate-pulse"></span>
              <h3 class="font-headline text-title-md text-[#172B4D]">Currently Online</h3>
              <span id="onlineCountBadge" class="ml-auto font-code text-[11px] text-[#64748B]/60">Loading…</span>
            </div>
            <div id="onlineStudentsList" class="text-xs text-[#64748B]/60 font-code">Fetching presence data…</div>
          </section>
        </main>
      </div>
    </div>
  `;

  bindAdminSidebarToggle(container);
  container.querySelector('#settingsChangeAdminPwdBtn')?.addEventListener('click', () => openChangeAdminPasswordModal());
  container.querySelector('#dashChangePwdBtn')?.addEventListener('click', () => openChangeAdminPasswordModal());
  container.querySelector('#dashAddStudentBtn').addEventListener('click', () => openAddEditStudentModal());
  container.querySelector('#publishNoticeBtn').addEventListener('click', () => openNoticeModal());
  container.querySelector('#emergencyAlertBtn').addEventListener('click', () => openEmergencyBroadcastModal());

  container.querySelectorAll('[data-toggle-hub-live]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.toggleTeacherLive(btn.dataset.toggleHubLive);
      showToast('Classroom live status updated!', 'purple');
    });
  });

  container.querySelectorAll('[data-dash-del-not]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = notices.find((x) => x.id === btn.dataset.dashDelNot);
      if (!target) return;
      confirmDelete({
        title: 'Delete Notice',
        itemName: target.title,
        onConfirm: async () => {
          await store.deleteNotice(target.id);
          showToast('Notice deleted.', 'warning');
        },
      });
    });
  });

  container.querySelector('#adminQuickSearch')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      studentSearch = e.target.value.trim();
      window.location.hash = '#admin/students';
    }
  });

  container.querySelector('#adminActivityBtn').addEventListener('click', () => {
    openNotificationsDrawer(store.getAdminSession()?.token || '');
  });

  // Fetch and render online student presence (non-blocking)
  store.getOnlineStudents().then((online) => {
    const widgetEl = container.querySelector('#onlineStudentsWidget');
    const countEl = container.querySelector('#onlineCountBadge');
    const listEl = container.querySelector('#onlineStudentsList');
    if (!widgetEl) return;
    if (countEl) countEl.textContent = `${online.length} online`;
    if (listEl) {
      if (online.length === 0) {
        listEl.innerHTML = '<span class="text-[#64748B]/50">No students currently online.</span>';
      } else {
        listEl.innerHTML = online.map((s) => `
          <span class="inline-flex items-center gap-1.5 mr-3 mb-1.5">
            <span class="w-2 h-2 rounded-full bg-success inline-block"></span>
            <span class="text-[#172B4D] font-medium">${esc(s.name || s.studentId)}</span>
          </span>
        `).join('');
      }
    }
  }).catch(() => {
    const listEl = container.querySelector('#onlineStudentsList');
    if (listEl) listEl.textContent = 'Presence data unavailable.';
  });
}

/* =========================================================================
   SCREEN 9: ADMIN MANAGE STUDENTS
   ========================================================================= */
let studentSearch = '';
let studentDeptFilter = 'ALL';
let studentYearFilter = 'ALL';
let studentStatusFilter = 'ALL';

export function renderAdminStudents(container) {
  const { students } = store.state;
  const activeStudents = store.getActiveStudents();
  const deptOpts = getDepartmentOptions();
  students.forEach((s) => {
    if (s.department && !deptOpts.includes(s.department)) deptOpts.push(s.department);
  });
  if (studentDeptFilter !== 'ALL' && !deptOpts.includes(studentDeptFilter)) {
    studentDeptFilter = 'ALL';
  }

  const filtered = students.filter((s) => {
    const q = studentSearch.toLowerCase();
    const matchQ =
      !q ||
      (s.name || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q) ||
      (s.regNo || '').toLowerCase().includes(q) ||
      (s.department || '').toLowerCase().includes(q);
    const matchD = studentDeptFilter === 'ALL' || s.department === studentDeptFilter;
    const matchY = studentYearFilter === 'ALL' || s.year === studentYearFilter;
    const matchSt =
      studentStatusFilter === 'ALL' ||
      (studentStatusFilter === 'ACTIVE' && s.hasLoggedIn === true && s.status !== 'Deactivated') ||
      (studentStatusFilter === 'NEVER_LOGGED_IN' && !s.hasLoggedIn && s.status !== 'Deactivated') ||
      (studentStatusFilter === 'DEACTIVATED' && s.status === 'Deactivated');
    return matchQ && matchD && matchY && matchSt;
  });

  container.innerHTML = `
    <div class="theme-admin min-h-screen flex">
      ${renderAdminSidebar('admin/students')}

      <div class="flex-1 flex flex-col min-w-0">
        <header class="admin-header sticky top-0 z-20 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            ${renderMobileMenuButton()}
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h1 class="font-headline text-xl font-bold text-[#0F172A] tracking-tight">Student Directory &amp; Enrollment</h1>
                <span class="font-code text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  ${students.length} Total
                </span>
                <span class="font-code text-xs px-2.5 py-0.5 rounded-full ${activeStudents.length > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'} border">
                  ${activeStudents.length} Active (Logged In)
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">Add, edit, deactivate, or remove students. Active count tracks students who have signed in.</p>
            </div>
          </div>

          <button id="openEnrollModalBtn" type="button" class="btn-3d px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold flex items-center gap-2 shadow-sm">
            <span class="material-symbols-outlined text-[18px]">person_add</span>
            <span>Add Student</span>
          </button>
        </header>

        <main class="p-4 sm:p-8 space-y-6 flex-1 animate-enter">
          <div class="admin-card p-4 flex flex-wrap items-center justify-between gap-4">
            <div class="relative w-full sm:w-80">
              <span class="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px]">search</span>
              <input id="stuSearchInp" type="text" value="${esc(studentSearch)}" placeholder="Search by name, email, register number..." class="glass-input w-full pl-9 pr-4 py-2 text-xs font-body placeholder-slate-400" />
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <select id="stuDeptSel" class="glass-input px-3 py-2 text-slate-700 text-xs">
                <option value="ALL">All Departments</option>
                ${deptOpts.map((d) => `<option value="${esc(d)}" ${studentDeptFilter === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>

              <select id="stuYearSel" class="glass-input px-3 py-2 text-slate-700 text-xs">
                <option value="ALL">All Years</option>
                ${['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((y) => `<option value="${y}" ${studentYearFilter === y ? 'selected' : ''}>${y}</option>`).join('')}
              </select>

              <select id="stuStatusSel" class="glass-input px-3 py-2 text-slate-700 text-xs">
                <option value="ALL">All Login Statuses</option>
                <option value="ACTIVE" ${studentStatusFilter === 'ACTIVE' ? 'selected' : ''}>Active (Logged In)</option>
                <option value="NEVER_LOGGED_IN" ${studentStatusFilter === 'NEVER_LOGGED_IN' ? 'selected' : ''}>Not Logged In</option>
                <option value="DEACTIVATED" ${studentStatusFilter === 'DEACTIVATED' ? 'selected' : ''}>Deactivated</option>
              </select>

              <button id="exportCsvBtn" type="button" ${students.length === 0 ? 'disabled' : ''} class="btn-3d px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-[#0F172A] text-xs border border-slate-200 flex items-center gap-1.5 disabled:opacity-40">
                <span class="material-symbols-outlined text-[16px]">file_download</span>
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          ${students.length === 0 ? `
            <div class="admin-card p-12 border-dashed text-center space-y-4 max-w-xl mx-auto my-8">
              <div class="w-14 h-14 mx-auto rounded-2xl bg-blue-50 border border-blue-100 text-[#2563EB] flex items-center justify-center">
                <span class="material-symbols-outlined text-[28px]">group</span>
              </div>
              <div class="space-y-1.5">
                <h2 class="font-headline text-lg font-bold text-[#0F172A]">No Students Added Yet</h2>
                <p class="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Add students one by one using the Add Student button. Students are counted as Active only after they log in successfully.
                </p>
              </div>
              <button id="emptyAddStudentBtn" type="button" class="btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-label font-semibold shadow-sm">
                <span class="material-symbols-outlined text-[18px]">person_add</span>
                <span>Add First Student</span>
              </button>
            </div>
          ` : filtered.length === 0 ? `
            <div class="admin-card p-10 text-center space-y-3">
              <p class="text-sm text-[#0F172A] font-label">No students match the selected filters.</p>
              <button id="clearStuFiltersBtn" type="button" class="btn-3d px-4 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700 hover:bg-slate-200">Clear Filters</button>
            </div>
          ` : `
            <div class="admin-card overflow-hidden">
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-200 bg-slate-50 text-slate-500 font-code text-[11px] uppercase tracking-wider">
                      <th class="p-4 pl-6">Student</th>
                      <th class="p-4">Register Number</th>
                      <th class="p-4">Department / Program</th>
                      <th class="p-4">Year &amp; Sec</th>
                      <th class="p-4">Login Status</th>
                      <th class="p-4 pr-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 text-sm">
                    ${filtered.map((stu) => {
    const isDeact = stu.status === 'Deactivated';
    const isActive = stu.hasLoggedIn === true && !isDeact;
    return `
                        <tr class="hover:bg-slate-50/80 transition-colors group ${isDeact ? 'opacity-60' : ''}">
                          <td class="p-4 pl-6">
                            <div class="flex items-center gap-3">
                              <div class="w-9 h-9 rounded-full ${isDeact ? 'bg-slate-200' : 'bg-[#0F172A]'} shrink-0 flex items-center justify-center text-xs font-bold text-white overflow-hidden">
                                ${stu.avatarDataUrl ? `<img src="${esc(stu.avatarDataUrl)}" class="w-full h-full object-cover" />` : esc(stu.initials)}
                              </div>
                              <div>
                                <div class="font-label font-semibold text-[#0F172A]">${esc(stu.name)}</div>
                                <div class="text-xs text-slate-500">${esc(stu.email)}${stu.phone ? ` • <span class="font-code text-slate-600">${esc(stu.phone)}</span>` : ''}</div>
                              </div>
                            </div>
                          </td>
                          <td class="p-4 font-code text-xs text-[#2563EB] font-semibold">${esc(stu.regNo)}</td>
                          <td class="p-4 text-xs">
                            <div class="text-[#0F172A] font-medium">${esc(stu.department || '—')}</div>
                            ${stu.program ? `<div class="text-[11px] text-slate-500">${esc(stu.program)}</div>` : ''}
                          </td>
                          <td class="p-4 font-code text-xs text-slate-600">${esc(stu.year)} • ${esc(stu.section)}</td>
                          <td class="p-4">
                            ${isDeact ? `
                              <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-code border border-slate-200 inline-flex items-center gap-1">
                                Deactivated
                              </span>
                            ` : isActive ? `
                              <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-code border border-emerald-200 inline-flex items-center gap-1">
                                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                Active (Logged In)
                              </span>
                            ` : `
                              <span class="px-2.5 py-0.5 rounded-full bg-slate-50 text-slate-500 text-[11px] font-code border border-slate-200 inline-flex items-center gap-1">
                                <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                                Not Logged In
                              </span>
                            `}
                          </td>
                          <td class="p-4 pr-6 text-right">
                            <div class="flex items-center justify-end gap-1">
                              <button type="button" data-edit-stu="${esc(stu.id)}" class="btn-3d p-1.5 rounded-lg hover:bg-blue-50 text-slate-500 hover:text-[#2563EB]" title="Edit Student">
                                <span class="material-symbols-outlined text-[18px]">edit</span>
                              </button>
                              <button type="button" data-toggle-stu="${esc(stu.id)}" class="btn-3d p-1.5 rounded-lg hover:bg-amber-50 text-slate-500 hover:text-amber-600" title="${isDeact ? 'Reactivate Account' : 'Deactivate Account'}">
                                <span class="material-symbols-outlined text-[18px]">${isDeact ? 'refresh' : 'block'}</span>
                              </button>
                              <button type="button" data-del-stu="${esc(stu.id)}" class="btn-3d p-1.5 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600" title="Delete Student">
                                <span class="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      `;
  }).join('')}
                  </tbody>
                </table>
              </div>

              <div class="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-code text-slate-500">
                <span>Showing ${filtered.length} of ${students.length} students (${activeStudents.length} active)</span>
                <span class="text-[#2563EB] font-medium">Synced live</span>
              </div>
            </div>
          `}

          <!-- Official CSE 1-A Faculty Teaching Schedule & Period Load -->
          ${(() => {
            const val = validateOfficialTimetable();
            const facList = val.facultyValidation;
            const selectedId = window.__selectedOfficialFacultyId && facList.some((f) => f.id === window.__selectedOfficialFacultyId)
              ? window.__selectedOfficialFacultyId
              : facList[0]?.id;
            const activeFac = facList.find((f) => f.id === selectedId) || facList[0];
            const labSlots = activeFac ? activeFac.slots.filter((s) => s.sessionType === 'LAB') : [];
            return `
              <section class="corp-card p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h2 class="font-headline text-base font-bold text-[#0F172A]">Faculty Teaching Schedule — Official CSE 1-A</h2>
                    <p class="text-xs text-slate-500">View assigned subjects, weekly schedule, laboratory sessions, and total assigned periods</p>
                  </div>
                  <select id="officialFacultySelect" class="glass-input px-3 py-2 text-xs font-medium text-[#0F172A]">
                    ${facList.map((f) => `<option value="${esc(f.id)}" ${f.id === selectedId ? 'selected' : ''}>${esc(f.name)} (${esc(f.designation)}) — ${f.totalPeriods}p</option>`).join('')}
                  </select>
                </div>

                ${activeFac ? `
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span class="text-slate-500 block">Assigned Subjects</span>
                      <span class="font-code font-bold text-[#0F172A] mt-0.5 block">${esc(activeFac.subjects.join(', '))}</span>
                    </div>
                    <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span class="text-slate-500 block">Total Assigned Periods</span>
                      <span class="font-code font-bold text-[#2563EB] mt-0.5 block">${activeFac.totalPeriods} / Week</span>
                    </div>
                    <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span class="text-slate-500 block">Theory / Library</span>
                      <span class="font-code font-bold text-[#0F172A] mt-0.5 block">${activeFac.theoryPeriods} Periods</span>
                    </div>
                    <div class="p-3 rounded-lg bg-purple-50 border border-purple-200">
                      <span class="text-purple-700 block">Laboratory Sessions</span>
                      <span class="font-code font-bold text-purple-900 mt-0.5 block">${labSlots.length} Periods</span>
                    </div>
                  </div>

                  <div class="overflow-x-auto">
                    <table class="corp-table w-full text-left border-collapse text-xs">
                      <thead>
                        <tr>
                          <th class="p-2.5">Day</th>
                          <th class="p-2.5">Period</th>
                          <th class="p-2.5">Timing (IST)</th>
                          <th class="p-2.5">Subject</th>
                          <th class="p-2.5">Type / Room</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${activeFac.slots.map((s) => `
                          <tr class="hover:bg-slate-50">
                            <td class="p-2.5 font-semibold text-[#0F172A]">${esc(OFFICIAL_TIMETABLE_META.dayLabels[s.day] || s.day)}</td>
                            <td class="p-2.5 font-code">Period ${s.period}</td>
                            <td class="p-2.5 font-code text-slate-600">${esc(s.start)} – ${esc(s.end)}</td>
                            <td class="p-2.5 font-semibold text-[#1E3A8A]">${esc(s.display)} <span class="font-normal text-slate-500">(${esc(s.courseCode || 'Library')})</span></td>
                            <td class="p-2.5">
                              <span class="px-2 py-0.5 rounded font-code text-[10px] ${s.sessionType === 'LAB' ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-700'}">${esc(s.sessionType)}${s.room ? ` • ${esc(s.room)}` : ''}</span>
                            </td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>
                ` : ''}
              </section>
            `;
          })()}
        </main>
      </div>
    </div>
  `;

  bindAdminSidebarToggle(container);
  container.querySelector('#officialFacultySelect')?.addEventListener('change', (e) => {
    window.__selectedOfficialFacultyId = e.target.value;
    renderAdminTeachers(container);
  });
  container.querySelector('#settingsChangeAdminPwdBtn')?.addEventListener('click', () => openChangeAdminPasswordModal());
  container.querySelector('#openEnrollModalBtn').addEventListener('click', () => openAddEditStudentModal());
  container.querySelector('#emptyAddStudentBtn')?.addEventListener('click', () => openAddEditStudentModal());

  container.querySelector('#stuSearchInp').addEventListener('input', (e) => {
    studentSearch = e.target.value;
    renderAdminStudents(container);
    const el = container.querySelector('#stuSearchInp');
    el.focus();
    el.setSelectionRange(studentSearch.length, studentSearch.length);
  });

  container.querySelector('#stuDeptSel').addEventListener('change', (e) => { studentDeptFilter = e.target.value; renderAdminStudents(container); });
  container.querySelector('#stuYearSel').addEventListener('change', (e) => { studentYearFilter = e.target.value; renderAdminStudents(container); });
  container.querySelector('#stuStatusSel').addEventListener('change', (e) => { studentStatusFilter = e.target.value; renderAdminStudents(container); });
  container.querySelector('#clearStuFiltersBtn')?.addEventListener('click', () => {
    studentSearch = '';
    studentDeptFilter = 'ALL';
    studentYearFilter = 'ALL';
    studentStatusFilter = 'ALL';
    renderAdminStudents(container);
  });

  container.querySelector('#exportCsvBtn').addEventListener('click', () => {
    const header = 'Name,Email,Phone,RegisterNo,Department,Program,Year,Section,HasLoggedIn,Status\n';
    const rows = filtered.map((s) => `"${s.name}","${s.email}","${s.phone || ''}","${s.regNo}","${s.department || ''}","${s.program || ''}","${s.year}","${s.section}","${s.hasLoggedIn ? 'Yes' : 'No'}","${s.status}"`).join('\n');
    downloadTextFile('LiveAIClassroom_Students.csv', header + rows);
    showToast(`Exported ${filtered.length} student records to CSV!`, 'success');
  });

  container.querySelectorAll('[data-edit-stu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const stu = students.find((x) => x.id === btn.dataset.editStu);
      if (stu) openAddEditStudentModal(stu);
    });
  });

  container.querySelectorAll('[data-toggle-stu]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const stu = students.find((x) => x.id === btn.dataset.toggleStu);
      if (!stu) return;
      const next = stu.status === 'Deactivated' ? (stu.hasLoggedIn ? 'Active' : 'Registered') : 'Deactivated';
      await store.updateStudent(stu.id, { status: next });
      showToast(`${stu.name} status updated to ${next}`, next === 'Deactivated' ? 'warning' : 'success');
    });
  });

  container.querySelectorAll('[data-del-stu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const stu = students.find((x) => x.id === btn.dataset.delStu);
      if (!stu) return;
      confirmDelete({
        title: 'Delete Student Record',
        itemName: `${stu.name} (${stu.regNo})`,
        onConfirm: async () => {
          await store.deleteStudent(stu.id);
          showToast(`Removed student ${stu.name}.`, 'warning');
        },
      });
    });
  });
}

/* =========================================================================
   SCREEN 10: ADMIN MANAGE TEACHERS
   ========================================================================= */
let teacherSearch = '';
let teacherDeptFilter = 'ALL';
let teacherStatusFilter = 'ALL';

export function renderAdminTeachers(container) {
  const teachers = store.state.teachers || [];
  const deptOpts = getDepartmentOptions();
  teachers.forEach((t) => {
    if (t.department && !deptOpts.includes(t.department)) deptOpts.push(t.department);
  });
  if (teacherDeptFilter !== 'ALL' && !deptOpts.includes(teacherDeptFilter)) {
    teacherDeptFilter = 'ALL';
  }
  const liveCount = teachers.filter((t) => t.status === 'Streaming Live').length;

  const filtered = teachers.filter((t) => {
    const q = teacherSearch.toLowerCase();
    const matchQ =
      !q ||
      (t.name || '').toLowerCase().includes(q) ||
      (t.course || '').toLowerCase().includes(q) ||
      (t.staffId || '').toLowerCase().includes(q) ||
      (t.department || '').toLowerCase().includes(q) ||
      (t.email || '').toLowerCase().includes(q);
    const matchD = teacherDeptFilter === 'ALL' || t.department === teacherDeptFilter;
    const matchS = teacherStatusFilter === 'ALL' || t.status === teacherStatusFilter;
    return matchQ && matchD && matchS;
  });

  container.innerHTML = `
    <div class="theme-teacher min-h-screen flex">
      ${renderAdminSidebar('admin/teachers')}

      <div class="flex-1 flex flex-col min-w-0">
        <!-- THEME 8: CORPORATE STYLE HEADER -->
        <header class="corp-navy-bar sticky top-0 z-20 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div class="flex items-center gap-3">
            ${renderMobileMenuButton()}
            <div>
              <div class="flex items-center gap-2.5 flex-wrap">
                <h1 class="font-headline text-xl font-bold text-white tracking-tight">Faculty &amp; Teacher Management</h1>
                <span class="font-code text-[11px] px-2.5 py-0.5 rounded bg-white/10 text-slate-200 border border-white/15">
                  ${teachers.length} Registered
                </span>
                <span class="font-code text-[11px] px-2.5 py-0.5 rounded ${liveCount > 0 ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' : 'bg-white/10 text-slate-300 border-white/15'} border">
                  ${liveCount} Live Now
                </span>
              </div>
              <p class="text-xs text-slate-300 mt-0.5">Corporate Faculty Directory — assign departments, courses, and manage classroom sessions</p>
            </div>
          </div>

          <button id="openAddTeacherBtn" type="button" class="btn-3d px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold flex items-center gap-2 shadow-sm">
            <span class="material-symbols-outlined text-[18px]">person_add</span>
            <span>Add New Professor</span>
          </button>
        </header>

        <main class="p-4 sm:p-8 space-y-6 flex-1 animate-enter">
          <div class="corp-card p-4 flex flex-wrap items-center justify-between gap-4">
            <div class="relative w-full sm:w-80">
              <span class="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px]">search</span>
              <input id="teaSearchInp" type="text" value="${esc(teacherSearch)}" placeholder="Search professor name, course, staff ID..." class="glass-input w-full pl-9 pr-4 py-2 text-xs font-body placeholder-slate-400" />
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <select id="teaDeptSel" class="glass-input px-3 py-2 text-slate-700 text-xs">
                <option value="ALL">All Departments</option>
                ${deptOpts.map((dept) => `<option value="${esc(dept)}" ${teacherDeptFilter === dept ? 'selected' : ''}>${esc(dept)}</option>`).join('')}
              </select>
              <select id="teaStatusSel" class="glass-input px-3 py-2 text-slate-700 text-xs">
                <option value="ALL">All Statuses</option>
                <option value="Streaming Live" ${teacherStatusFilter === 'Streaming Live' ? 'selected' : ''}>Streaming Live</option>
                <option value="Office Hours" ${teacherStatusFilter === 'Office Hours' ? 'selected' : ''}>Office Hours</option>
                <option value="Offline" ${teacherStatusFilter === 'Offline' ? 'selected' : ''}>Offline</option>
              </select>
            </div>
          </div>

          ${teachers.length === 0 ? `
            <div class="corp-card p-12 border-dashed text-center space-y-4 max-w-xl mx-auto my-8">
              <div class="w-14 h-14 mx-auto rounded-xl bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center">
                <span class="material-symbols-outlined text-[28px]">co_present</span>
              </div>
              <div class="space-y-1.5">
                <h2 class="font-headline text-lg font-bold text-[#0F172A]">No Teachers Registered Yet</h2>
                <p class="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Add professors manually using Add New Professor to assign courses, departments, and classrooms.
                </p>
              </div>
              <button id="emptyAddTeacherBtn" type="button" class="btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-label font-semibold">
                <span class="material-symbols-outlined text-[18px]">person_add</span>
                <span>Add New Professor</span>
              </button>
            </div>
          ` : filtered.length === 0 ? `
            <div class="corp-card p-10 text-center space-y-3">
              <p class="text-sm text-[#0F172A] font-label">No matching teachers found.</p>
              <button id="clearTeaFiltersBtn" type="button" class="btn-3d px-4 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700 hover:bg-slate-200">Clear Filters</button>
            </div>
          ` : `
            <!-- Corporate Data Table (Desktop / Tablet) -->
            <div class="hidden md:block corp-card overflow-hidden">
              <div class="overflow-x-auto">
                <table class="corp-table w-full text-left border-collapse">
                  <thead>
                    <tr>
                      <th class="p-3.5 pl-5">Faculty Member</th>
                      <th class="p-3.5">Staff ID</th>
                      <th class="p-3.5">Department &amp; Course</th>
                      <th class="p-3.5">Room / Hall</th>
                      <th class="p-3.5">Classes</th>
                      <th class="p-3.5">Status</th>
                      <th class="p-3.5 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="text-xs">
                    ${filtered.map((t) => {
    const isLive = t.status === 'Streaming Live';
    const classesCount = Number(t.classesToday) || 0;
    return `
                        <tr class="hover:bg-slate-50 transition-colors">
                          <td class="p-3.5 pl-5">
                            <div class="flex items-center gap-3">
                              <div class="w-9 h-9 rounded-lg bg-[#0F172A] text-white font-headline font-bold flex items-center justify-center shrink-0">
                                ${esc(t.initials)}
                              </div>
                              <div class="min-w-0">
                                <div class="font-semibold text-[#0F172A] text-sm">${esc(t.name)}</div>
                                <div class="text-[11px] text-slate-500 font-code truncate">${esc(t.email || '—')}</div>
                              </div>
                            </div>
                          </td>
                          <td class="p-3.5 font-code text-[#1E3A8A] font-semibold">${esc(t.staffId)}</td>
                          <td class="p-3.5">
                            <div class="font-medium text-[#0F172A]">${esc(t.department || '—')}</div>
                            <div class="text-[11px] text-slate-500">${esc(t.course || '—')}</div>
                          </td>
                          <td class="p-3.5 font-code text-slate-600">${esc(t.hall || 'Unassigned')}</td>
                          <td class="p-3.5 font-code text-slate-700">${classesCount}</td>
                          <td class="p-3.5">
                            <span class="px-2.5 py-0.5 rounded-full font-code text-[11px] border inline-flex items-center gap-1 ${isLive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}">
                              ${isLive ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>` : ''}
                              ${esc(t.statusBadge || t.status || 'Offline')}
                            </span>
                          </td>
                          <td class="p-3.5 pr-5 text-right">
                            <div class="flex items-center justify-end gap-1.5">
                              <button type="button" data-toggle-tea="${esc(t.id)}" class="btn-3d px-2.5 py-1 rounded-md ${isLive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-[#0F172A] text-white'} text-[11px] font-label inline-flex items-center gap-1">
                                <span class="material-symbols-outlined text-[14px]">videocam</span>
                                <span>${isLive ? 'End Live' : 'Start Live'}</span>
                              </button>
                              <button type="button" data-staff-creds="${esc(t.id)}" class="btn-3d p-1.5 rounded-md hover:bg-blue-50 text-[#2563EB]" title="Set Staff Portal Password & Classes">
                                <span class="material-symbols-outlined text-[17px]">key</span>
                              </button>
                              <button type="button" data-edit-tea="${esc(t.id)}" class="btn-3d p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-[#0F172A]" title="Edit Teacher">
                                <span class="material-symbols-outlined text-[17px]">edit</span>
                              </button>
                              <button type="button" data-del-tea="${esc(t.id)}" class="btn-3d p-1.5 rounded-md hover:bg-rose-50 text-slate-500 hover:text-rose-600" title="Remove Teacher">
                                <span class="material-symbols-outlined text-[17px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      `;
  }).join('')}
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Corporate Mobile Cards (Phone view) -->
            <div class="grid grid-cols-1 gap-4 md:hidden">
              ${filtered.map((t) => {
    const isLive = t.status === 'Streaming Live';
    const classesCount = Number(t.classesToday) || 0;
    return `
                  <article class="corp-card card-3d p-5 space-y-4">
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="w-11 h-11 rounded-lg bg-[#0F172A] text-white flex items-center justify-center font-headline font-bold shrink-0">
                          ${esc(t.initials)}
                        </div>
                        <div class="min-w-0">
                          <h3 class="font-headline text-base font-bold text-[#0F172A] truncate">${esc(t.name)}</h3>
                          <span class="font-code text-[11px] text-[#1E3A8A] block truncate">${esc(t.staffId)}</span>
                        </div>
                      </div>
                      <span class="px-2 py-0.5 rounded-full font-code text-[11px] border flex items-center gap-1 shrink-0 ${isLive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}">
                        ${isLive ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>` : ''}
                        ${esc(t.statusBadge || t.status || 'Offline')}
                      </span>
                    </div>

                    <div class="space-y-1.5 text-xs">
                      <div class="flex items-center justify-between gap-2 text-slate-500">
                        <span>Email:</span>
                        <span class="text-slate-700 font-code text-[11px] truncate">${esc(t.email || '—')}</span>
                      </div>
                      <div class="flex items-center justify-between gap-2 text-slate-500">
                        <span>Department:</span>
                        <span class="text-[#0F172A] font-medium truncate">${esc(t.department || '—')}</span>
                      </div>
                      <div class="flex items-center justify-between gap-2 text-slate-500">
                        <span>Course:</span>
                        <span class="text-[#0F172A] font-medium truncate">${esc(t.course || '—')}</span>
                      </div>
                      <div class="flex items-center justify-between gap-2 text-slate-500">
                        <span>Room / Hall:</span>
                        <span class="text-[#0F172A] font-code text-[11px] truncate">${esc(t.hall || 'Unassigned')}</span>
                      </div>
                    </div>

                    <div class="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                      <span class="text-xs font-code text-slate-500">${classesCount} ${classesCount === 1 ? 'Class' : 'Classes'} Today</span>
                      <div class="flex items-center gap-1.5">
                        <button type="button" data-toggle-tea="${esc(t.id)}" class="btn-3d px-2.5 py-1 rounded-md ${isLive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-[#0F172A] text-white'} text-xs font-label flex items-center gap-1">
                          <span class="material-symbols-outlined text-[15px]">videocam</span>
                          <span>${isLive ? 'End Live' : 'Start Live'}</span>
                        </button>
                        <button type="button" data-edit-tea="${esc(t.id)}" class="btn-3d p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-[#0F172A]" title="Edit Teacher">
                          <span class="material-symbols-outlined text-[17px]">edit</span>
                        </button>
                        <button type="button" data-del-tea="${esc(t.id)}" class="btn-3d p-1.5 rounded hover:bg-rose-50 text-slate-500 hover:text-rose-600" title="Remove Teacher">
                          <span class="material-symbols-outlined text-[17px]">delete</span>
                        </button>
                      </div>
                    </div>
                  </article>
                `;
  }).join('')}
            </div>
          `}

          <!-- Official CSE 1-A Faculty Teaching Schedule & Period Load -->
          ${(() => {
            const val = validateOfficialTimetable();
            const facList = val.facultyValidation;
            const selectedId = window.__selectedOfficialFacultyId && facList.some((f) => f.id === window.__selectedOfficialFacultyId)
              ? window.__selectedOfficialFacultyId
              : facList[0]?.id;
            const activeFac = facList.find((f) => f.id === selectedId) || facList[0];
            const labSlots = activeFac ? activeFac.slots.filter((s) => s.sessionType === 'LAB') : [];
            return `
              <section class="corp-card p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h2 class="font-headline text-base font-bold text-[#0F172A]">Faculty Teaching Schedule — Official CSE 1-A</h2>
                    <p class="text-xs text-slate-500">View assigned subjects, weekly schedule, laboratory sessions, and total assigned periods</p>
                  </div>
                  <select id="officialFacultySelect" class="glass-input px-3 py-2 text-xs font-medium text-[#0F172A]">
                    ${facList.map((f) => `<option value="${esc(f.id)}" ${f.id === selectedId ? 'selected' : ''}>${esc(f.name)} (${esc(f.designation)}) — ${f.totalPeriods}p</option>`).join('')}
                  </select>
                </div>

                ${activeFac ? `
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span class="text-slate-500 block">Assigned Subjects</span>
                      <span class="font-code font-bold text-[#0F172A] mt-0.5 block">${esc(activeFac.subjects.join(', '))}</span>
                    </div>
                    <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span class="text-slate-500 block">Total Assigned Periods</span>
                      <span class="font-code font-bold text-[#2563EB] mt-0.5 block">${activeFac.totalPeriods} / Week</span>
                    </div>
                    <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span class="text-slate-500 block">Theory / Library</span>
                      <span class="font-code font-bold text-[#0F172A] mt-0.5 block">${activeFac.theoryPeriods} Periods</span>
                    </div>
                    <div class="p-3 rounded-lg bg-purple-50 border border-purple-200">
                      <span class="text-purple-700 block">Laboratory Sessions</span>
                      <span class="font-code font-bold text-purple-900 mt-0.5 block">${labSlots.length} Periods</span>
                    </div>
                  </div>

                  <div class="overflow-x-auto">
                    <table class="corp-table w-full text-left border-collapse text-xs">
                      <thead>
                        <tr>
                          <th class="p-2.5">Day</th>
                          <th class="p-2.5">Period</th>
                          <th class="p-2.5">Timing (IST)</th>
                          <th class="p-2.5">Subject</th>
                          <th class="p-2.5">Type / Room</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${activeFac.slots.map((s) => `
                          <tr class="hover:bg-slate-50">
                            <td class="p-2.5 font-semibold text-[#0F172A]">${esc(OFFICIAL_TIMETABLE_META.dayLabels[s.day] || s.day)}</td>
                            <td class="p-2.5 font-code">Period ${s.period}</td>
                            <td class="p-2.5 font-code text-slate-600">${esc(s.start)} – ${esc(s.end)}</td>
                            <td class="p-2.5 font-semibold text-[#1E3A8A]">${esc(s.display)} <span class="font-normal text-slate-500">(${esc(s.courseCode || 'Library')})</span></td>
                            <td class="p-2.5">
                              <span class="px-2 py-0.5 rounded font-code text-[10px] ${s.sessionType === 'LAB' ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-700'}">${esc(s.sessionType)}${s.room ? ` • ${esc(s.room)}` : ''}</span>
                            </td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>
                ` : ''}
              </section>
            `;
          })()}
        </main>
      </div>
    </div>
  `;

  bindAdminSidebarToggle(container);
  container.querySelector('#officialFacultySelect')?.addEventListener('change', (e) => {
    window.__selectedOfficialFacultyId = e.target.value;
    renderAdminTeachers(container);
  });
  container.querySelector('#settingsChangeAdminPwdBtn')?.addEventListener('click', () => openChangeAdminPasswordModal());
  container.querySelector('#teaSearchInp').addEventListener('input', (e) => {
    teacherSearch = e.target.value;
    renderAdminTeachers(container);
    const el = container.querySelector('#teaSearchInp');
    el.focus();
    el.setSelectionRange(teacherSearch.length, teacherSearch.length);
  });
  container.querySelector('#teaDeptSel').addEventListener('change', (e) => { teacherDeptFilter = e.target.value; renderAdminTeachers(container); });
  container.querySelector('#teaStatusSel').addEventListener('change', (e) => { teacherStatusFilter = e.target.value; renderAdminTeachers(container); });
  container.querySelector('#clearTeaFiltersBtn')?.addEventListener('click', () => {
    teacherSearch = '';
    teacherDeptFilter = 'ALL';
    teacherStatusFilter = 'ALL';
    renderAdminTeachers(container);
  });

  container.querySelectorAll('[data-toggle-tea]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.toggleTeacherLive(btn.dataset.toggleTea);
      showToast('Faculty live status updated!', 'purple');
    });
  });

  container.querySelectorAll('[data-staff-creds]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = teachers.find((x) => x.id === btn.dataset.staffCreds);
      if (!target) return;
      openModal(`
        <div class="p-6 space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 class="font-headline font-bold text-base text-[#0F172A]">Staff Portal Access</h3>
              <p class="text-xs text-slate-500">${esc(target.name)} (${esc(target.email || target.staffId)})</p>
            </div>
            <button type="button" data-close-modal class="text-slate-400 hover:text-[#0F172A]"><span class="material-symbols-outlined">close</span></button>
          </div>
          <form id="staffCredsForm" class="space-y-3 text-xs">
            <div>
              <label class="block text-slate-600 font-semibold mb-1">Assigned Classes / Departments (comma-separated, or ALL)</label>
              <input id="staffClassesInp" type="text" value="${esc((target.assignedClasses || (target.department ? [target.department] : [])).join(', '))}" placeholder="e.g. CSE 1-A, CSE" class="glass-input w-full px-3 py-2 font-code" />
            </div>
            <div>
              <label class="block text-slate-600 font-semibold mb-1">Set Staff Portal Password (min 6 chars)</label>
              <input id="staffPwdInp" type="password" required minlength="6" placeholder="Enter new staff password" class="glass-input w-full px-3 py-2 font-code" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" data-close-modal class="px-4 py-2 rounded-lg border border-slate-200 text-slate-600">Cancel</button>
              <button type="submit" class="px-4 py-2 rounded-lg bg-[#2563EB] text-white font-semibold">Save Staff Access</button>
            </div>
          </form>
        </div>
      `, { maxWidth: 'max-w-md' }, (host) => {
        host.querySelector('#staffCredsForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const token = store.getAdminSession()?.token || '';
          const classes = host.querySelector('#staffClassesInp').value.split(',').map((s) => s.trim()).filter(Boolean);
          const pwd = host.querySelector('#staffPwdInp').value;
          const res = await fetch('/api/admin/staff/set-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
            body: JSON.stringify({ teacherId: target.id, password: pwd, assignedClasses: classes }),
          });
          const d = await res.json().catch(() => ({}));
          if (!res.ok || !d.ok) return showToast(d.error || 'Failed to save staff credentials.', 'error');
          showToast(`Staff Portal access updated for ${target.name}!`, 'success');
          closeModal();
          await store._refreshFromServer({ silent: true });
        });
      });
    });
  });

  container.querySelectorAll('[data-edit-tea]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = teachers.find((x) => x.id === btn.dataset.editTea);
      if (target) openTeacherModal(target);
    });
  });

  container.querySelectorAll('[data-del-tea]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = teachers.find((x) => x.id === btn.dataset.delTea);
      if (!target) return;
      confirmDelete({
        title: 'Delete Teacher Record',
        itemName: `${target.name} (${target.staffId})`,
        onConfirm: async () => {
          await store.deleteTeacher(target.id);
          showToast(`Removed teacher ${target.name}.`, 'warning');
        },
      });
    });
  });

  container.querySelector('#openAddTeacherBtn').addEventListener('click', () => openTeacherModal());
  container.querySelector('#emptyAddTeacherBtn')?.addEventListener('click', () => openTeacherModal());
}

/* =========================================================================
   ADMIN ACADEMIC RESOURCES (Materials, Assignments & Notices — FULL CRUD)
   ========================================================================= */
function openMaterialModal(existing = null) {
  const isEdit = !!existing;
  const deptOpts = getDepartmentOptions();
  let pendingFile = existing
    ? {
      fileName: existing.fileName || '',
      mimeType: existing.mimeType || '',
      fileDataUrl: existing.fileDataUrl || '',
      size: existing.size || '',
      type: existing.type || 'pdf',
    }
    : null;

  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden shadow-[0_0_50px_rgba(74,144,226,0.15)]">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
        <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Study Material' : 'Upload Study Material / Notes'}</h3>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="matModalForm" class="p-6 space-y-4">
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">Upload File (PDF, DOC/DOCX, PPT, Image, TXT, ZIP)</label>
          <input id="matFileInp" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp,.zip" class="w-full text-xs text-[#64748B] file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-[#4A90E2]/20 file:text-[#172B4D] hover:file:bg-neon-purple/40" />
          <p id="matFileStatus" class="text-[11px] font-code text-[#64748B]/60 mt-1">${pendingFile?.fileName ? `Attached: ${esc(pendingFile.fileName)} (${esc(pendingFile.size)})` : 'Optional — attach a document, PDF, or image'}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Subject / Course Code</label>
            <input id="matCourse" type="text" required value="${esc(existing?.course || '')}" placeholder="e.g. CS301 or Mathematics" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs font-label text-[#64748B] mb-1">Department / Tag</label>
            ${deptOpts.length > 0 ? `
              <select id="matModule" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">
                <option value="Study Material">General</option>
                ${deptOpts.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('')}
              </select>
            ` : `
              <input id="matModule" type="text" value="${esc(existing?.module || '')}" placeholder="e.g. Unit 1 Notes" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
            `}
          </div>
        </div>
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">Material Title</label>
          <input id="matTitle" type="text" required value="${esc(existing?.title || '')}" placeholder="Enter document or notes title" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
        </div>
        <div>
          <label class="block text-xs font-label text-[#64748B] mb-1">Notes / Summary</label>
          <textarea id="matSummary" rows="3" placeholder="Write description or study notes..." class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">${esc(existing?.summary || '')}</textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-glass-border">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-md bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label">
            ${isEdit ? 'Save Material' : 'Upload to Vault'}
          </button>
        </div>
      </form>
    </div>
  `, (host) => {
    const fileInp = host.querySelector('#matFileInp');
    const statusEl = host.querySelector('#matFileStatus');
    const titleInp = host.querySelector('#matTitle');

    fileInp.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 12 * 1024 * 1024) {
        showToast('Please select a file under 12 MB.', 'warning');
        fileInp.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        pendingFile = {
          rawFile: file,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileDataUrl: reader.result,
          size: formatBytes(file.size),
          type: inferMaterialType(file.name, file.type || ''),
        };
        statusEl.textContent = `Ready: ${file.name} (${pendingFile.size})`;
        if (!titleInp.value.trim()) {
          titleInp.value = file.name.replace(/\.[^.]+$/, '');
        }
      };
      reader.readAsDataURL(file);
    });

    host.querySelector('#matModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const payload = {
        course: host.querySelector('#matCourse').value.trim(),
        module: host.querySelector('#matModule').value.trim(),
        title: host.querySelector('#matTitle').value.trim(),
        summary: host.querySelector('#matSummary').value.trim(),
        type: pendingFile?.type || 'pdf',
        fileName: pendingFile?.fileName || '',
        mimeType: pendingFile?.mimeType || '',
        fileDataUrl: pendingFile?.fileDataUrl || '',
        fileUrl: existing?.fileUrl || '',
        size: pendingFile?.size || '',
        meta: pendingFile?.fileName ? `${pendingFile.fileName} • ${pendingFile.size}` : 'Study Notes',
      };
      try {
        if (pendingFile?.rawFile) {
          submitBtn.textContent = 'Uploading File...';
          try {
            const adminToken = store.getAdminSession()?.token || '';
            const upUrlRes = await fetch('/api/upload-url', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(adminToken ? { 'X-Auth-Token': adminToken } : {}),
              },
              body: JSON.stringify({ fileName: pendingFile.fileName, folder: 'materials' }),
            });
            if (upUrlRes.ok) {
              const upUrlData = await upUrlRes.json();
              if (upUrlData.signedUrl) {
                const uploadRes = await fetch(upUrlData.signedUrl, {
                  method: 'PUT',
                  headers: { 'Content-Type': pendingFile.mimeType },
                  body: pendingFile.rawFile,
                });
                if (uploadRes.ok) {
                  payload.fileUrl = upUrlData.publicUrl;
                  payload.fileDataUrl = ''; // Clean cloud storage reference
                }
              }
            }
          } catch (upErr) {
            console.warn('[Upload] Cloud upload fallback to dataUrl:', upErr);
          }
        }
        submitBtn.textContent = 'Saving Record...';
        if (isEdit) {
          await store.updateMaterial(existing.id, payload);
          showToast('Study material updated and synced!', 'success');
        } else {
          await store.addMaterial(payload);
          showToast('Study material uploaded and synced to Student Vault!', 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save study material', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

function openAssignmentModal(existing = null) {
  const isEdit = !!existing;
  const remCfg = existing?.reminderSettings || { onPublish: true, threeDays: true, oneDay: true, oneHour: true };
  const defaultDueDate = existing?.dueDate || (existing?.dueAt ? existing.dueAt.slice(0, 10) : '');
  const defaultDueTime = existing?.dueTime || (existing?.dueAt ? new Date(existing.dueAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : '23:59');
  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden shadow-[0_0_50px_rgba(74,144,226,0.15)]">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
        <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Assignment' : 'Post New Assignment'}</h3>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="asgModalForm" class="p-6 space-y-3.5 max-h-[80vh] overflow-y-auto">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Course / Subject</label>
            <input id="asgCourse" type="text" required value="${esc(existing?.course || '')}" placeholder="e.g. Python Programming" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Teacher Name (optional)</label>
            <input id="asgTeacher" type="text" value="${esc(existing?.teacherName || '')}" placeholder="e.g. Prof. S. Anitha" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Category</label>
            <select id="asgCategory" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">
              <option value="Assignment" ${(existing?.category || 'Assignment') === 'Assignment' ? 'selected' : ''}>Assignment</option>
              <option value="Lab" ${existing?.category === 'Lab' ? 'selected' : ''}>Lab Record</option>
              <option value="Project" ${existing?.category === 'Project' ? 'selected' : ''}>Project</option>
              <option value="Quiz" ${existing?.category === 'Quiz' ? 'selected' : ''}>Quiz / Assessment</option>
            </select>
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Target Class</label>
            <input id="asgTargetClass" type="text" value="${esc(existing?.targetClass || 'ALL')}" placeholder="ALL or CSE 1-A" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Priority</label>
            <select id="asgPriority" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">
              <option value="High" ${existing?.priority === 'High' ? 'selected' : ''}>High</option>
              <option value="Medium" ${(existing?.priority || 'Medium') === 'Medium' ? 'selected' : ''}>Medium</option>
              <option value="Low" ${existing?.priority === 'Low' ? 'selected' : ''}>Low</option>
            </select>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Publish Date</label>
            <input id="asgPublishDate" type="date" value="${esc(existing?.publishDate || new Date().toISOString().slice(0, 10))}" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Due Date (IST)</label>
            <input id="asgDueDate" type="date" required value="${esc(defaultDueDate)}" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Due Time (IST)</label>
            <input id="asgDueTime" type="time" required value="${esc(defaultDueTime)}" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div>
          <label class="block text-xs text-[#64748B] mb-1">Assignment Title</label>
          <input id="asgTitle" type="text" required value="${esc(existing?.title || '')}" placeholder="Enter assignment title" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
        </div>
        <div>
          <label class="block text-xs text-[#64748B] mb-1">Instructions</label>
          <textarea id="asgDesc" rows="2" required placeholder="Deliverables and instructions..." class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">${esc(existing?.description || '')}</textarea>
        </div>
        <div>
          <label class="block text-xs text-[#64748B] mb-1">Attachment Link (optional)</label>
          <input id="asgAttachUrl" type="url" value="${esc(existing?.attachmentUrl || '')}" placeholder="https://..." class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-xs font-code outline-none focus:border-[#4A90E2]" />
        </div>
        <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
          <span class="block text-[11px] font-semibold text-[#172B4D]">Automated Push &amp; In-App Reminders</span>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
            <label class="flex items-center gap-1.5"><input id="remOnPub" type="checkbox" ${remCfg.onPublish !== false ? 'checked' : ''} /> On Publish</label>
            <label class="flex items-center gap-1.5"><input id="rem3d" type="checkbox" ${remCfg.threeDays !== false ? 'checked' : ''} /> 3 Days Before</label>
            <label class="flex items-center gap-1.5"><input id="rem1d" type="checkbox" ${remCfg.oneDay !== false ? 'checked' : ''} /> 1 Day Before</label>
            <label class="flex items-center gap-1.5"><input id="rem1h" type="checkbox" ${remCfg.oneHour !== false ? 'checked' : ''} /> 1 Hour Before</label>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-glass-border">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-md bg-[#4A90E2] text-white text-xs font-label">${isEdit ? 'Save Assignment' : 'Publish Assignment'}</button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#asgModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const dueDate = host.querySelector('#asgDueDate').value;
      const dueTime = host.querySelector('#asgDueTime').value || '23:59';
      const dueAt = dueDate ? new Date(`${dueDate}T${dueTime}:00+05:30`).toISOString() : '';
      const dueLabel = dueDate
        ? `${new Date(`${dueDate}T${dueTime}:00+05:30`).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric' })} • ${dueTime}`
        : 'Open';
      const payload = {
        course: host.querySelector('#asgCourse').value.trim().toUpperCase(),
        teacherName: host.querySelector('#asgTeacher').value.trim(),
        category: host.querySelector('#asgCategory').value,
        targetClass: host.querySelector('#asgTargetClass').value.trim() || 'ALL',
        publishDate: host.querySelector('#asgPublishDate').value,
        dueDate,
        dueTime,
        dueAt,
        dueLabel,
        priority: host.querySelector('#asgPriority').value,
        attachmentUrl: host.querySelector('#asgAttachUrl').value.trim(),
        reminderSettings: {
          onPublish: host.querySelector('#remOnPub').checked,
          threeDays: host.querySelector('#rem3d').checked,
          oneDay: host.querySelector('#rem1d').checked,
          oneHour: host.querySelector('#rem1h').checked,
        },
        title: host.querySelector('#asgTitle').value.trim(),
        description: host.querySelector('#asgDesc').value.trim(),
      };
      try {
        if (isEdit) {
          await store.updateAssignment(existing.id, payload);
          showToast('Assignment updated and synced!', 'success');
        } else {
          await store.addAssignment(payload);
          showToast('Assignment published to Student Portal!', 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save assignment', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

export function renderAdminResources(container) {
  const { materials, assignments, notices } = store.state;

  container.innerHTML = `
    <div class="theme-admin min-h-screen flex">
      ${renderAdminSidebar('admin/resources')}

      <div class="flex-1 flex flex-col min-w-0">
        <header class="admin-header sticky top-0 z-20 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            ${renderMobileMenuButton()}
            <div>
              <h1 class="font-headline text-xl font-bold text-[#0F172A] tracking-tight">Materials, Assignments &amp; Notices</h1>
              <p class="text-xs text-slate-500 mt-0.5">Upload PDFs, documents, images, assignments, and announcements with full Edit &amp; Delete control</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <button id="resNoticeBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-label font-medium border border-slate-200 flex items-center gap-1.5 shadow-xs">
              <span class="material-symbols-outlined text-[16px] text-amber-500">campaign</span> Publish Notice
            </button>
            <button id="resAsgBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-label font-medium border border-slate-200 flex items-center gap-1.5 shadow-xs">
              <span class="material-symbols-outlined text-[16px] text-emerald-600">assignment_add</span> Post Assignment
            </button>
            <button id="resMatBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold flex items-center gap-1.5 shadow-sm">
              <span class="material-symbols-outlined text-[16px]">cloud_upload</span> Upload Material
            </button>
          </div>
        </header>

        <main class="p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 animate-enter">
          <!-- Study Materials Column -->
          <section class="p-5 rounded-xl bg-white/80 border border-[#4A90E2]/15 space-y-3 flex flex-col">
            <h2 class="font-headline text-title-md text-[#172B4D] flex items-center justify-between">
              <span>Study Materials (${materials.length})</span>
              <span class="font-code text-[11px] text-neon-purple">PDF / Docs / Images</span>
            </h2>
            ${materials.length === 0 ? `
              <div class="p-8 rounded-lg bg-[#E6F4FF]/60 border border-dashed border-glass-border text-center space-y-2 my-auto">
                <span class="material-symbols-outlined text-[#64748B]/40 text-[30px]">folder_open</span>
                <p class="text-xs text-[#64748B]/65">No study materials uploaded yet.</p>
                <button type="button" data-empty-mat class="px-3 py-1.5 rounded bg-neon-purple/20 border border-[#4A90E2]/25 text-xs text-[#172B4D]">+ Upload Material</button>
              </div>
            ` : `
              <div class="space-y-2.5">
                ${materials.map((m) => `
                  <div class="p-3.5 rounded-lg bg-[#E6F4FF]/60 border border-glass-border hover:border-[#4A90E2]/40 transition-colors space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <span class="font-code text-[10px] text-neon-purple block truncate">${esc(m.courseTag)}</span>
                        <h4 class="text-xs font-semibold text-[#172B4D] mt-0.5 break-words">${esc(m.title)}</h4>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        ${m.fileUrl || m.fileDataUrl ? `
                          <button type="button" data-dl-mat="${esc(m.id)}" title="Download File" class="p-1 rounded hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D]">
                            <span class="material-symbols-outlined text-[16px]">download</span>
                          </button>
                        ` : ''}
                        <button type="button" data-edit-mat="${esc(m.id)}" title="Edit Material" class="p-1 rounded hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D]">
                          <span class="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                        <button type="button" data-del-mat="${esc(m.id)}" title="Delete Material" class="p-1 rounded bg-error/10 hover:bg-error/25 text-error transition-colors">
                          <span class="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                    ${m.type === 'image' && m.fileDataUrl ? `
                      <img src="${m.fileDataUrl}" alt="${esc(m.title)}" class="w-full max-h-32 object-cover rounded border border-glass-border" />
                    ` : ''}
                    <p class="text-[11px] text-[#64748B]/65">${esc(m.meta || m.author)}</p>
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <!-- Assignments Column -->
          <section class="p-5 rounded-xl bg-white/80 border border-[#4A90E2]/15 space-y-3 flex flex-col">
            <h2 class="font-headline text-title-md text-[#172B4D] flex items-center justify-between">
              <span>Assignments (${assignments.length})</span>
              <span class="font-code text-[11px] text-success">Active Tasks</span>
            </h2>
            ${assignments.length === 0 ? `
              <div class="p-8 rounded-lg bg-[#E6F4FF]/60 border border-dashed border-glass-border text-center space-y-2 my-auto">
                <span class="material-symbols-outlined text-[#64748B]/40 text-[30px]">assignment</span>
                <p class="text-xs text-[#64748B]/65">No assignments posted yet.</p>
                <button type="button" data-empty-asg class="px-3 py-1.5 rounded bg-[#F0F8FF] border border-[#4A90E2]/10 text-xs text-[#64748B] hover:text-[#172B4D]">+ Post Assignment</button>
              </div>
            ` : `
              <div class="space-y-2.5">
                ${assignments.map((a) => `
                  <div class="p-3.5 rounded-lg bg-[#E6F4FF]/60 border border-glass-border hover:border-[#4A90E2]/40 transition-colors">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <span class="font-code text-[10px] text-electric-violet block truncate">${esc(a.course)}</span>
                        <h4 class="text-xs font-semibold text-[#172B4D] mt-0.5">${esc(a.title)}</h4>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-edit-asg="${esc(a.id)}" title="Edit Assignment" class="p-1 rounded hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D]">
                          <span class="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                        <button type="button" data-del-asg="${esc(a.id)}" title="Delete Assignment" class="p-1 rounded bg-error/10 hover:bg-error/25 text-error transition-colors">
                          <span class="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                    <p class="text-[11px] text-[#64748B]/65 mt-1">${esc(a.submissionFile ? `Submitted: ${a.submissionFile}` : a.description)}</p>
                    <div class="mt-2 flex items-center justify-between text-[10px] font-code">
                      <span class="px-1.5 py-0.5 rounded ${a.status === 'Graded' ? 'bg-success/20 text-success' : 'bg-amber-500/20 text-amber-400'}">
                        ${a.status === 'Graded' ? `Graded ${a.score}/${a.points}` : esc(a.dueLabel)}
                      </span>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <!-- Notices Column -->
          <section class="p-5 rounded-xl bg-white/80 border border-[#4A90E2]/15 space-y-3 flex flex-col">
            <h2 class="font-headline text-title-md text-[#172B4D] flex items-center justify-between">
              <span>Notices (${notices.length})</span>
              <span class="font-code text-[11px] text-amber-400">Announcements</span>
            </h2>
            ${notices.length === 0 ? `
              <div class="p-8 rounded-lg bg-[#E6F4FF]/60 border border-dashed border-glass-border text-center space-y-2 my-auto">
                <span class="material-symbols-outlined text-[#64748B]/40 text-[30px]">campaign</span>
                <p class="text-xs text-[#64748B]/65">No notices or announcements yet.</p>
                <button type="button" data-empty-not class="px-3 py-1.5 rounded bg-[#F0F8FF] border border-[#4A90E2]/10 text-xs text-[#64748B] hover:text-[#172B4D]">+ Publish Notice</button>
              </div>
            ` : `
              <div class="space-y-2.5">
                ${notices.map((n) => `
                  <div class="p-3.5 rounded-lg bg-[#E6F4FF]/60 border border-glass-border hover:border-[#4A90E2]/40 transition-colors">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <span class="font-code text-[10px] text-amber-400 block truncate">${esc(n.category)}</span>
                        <h4 class="text-xs font-semibold text-[#172B4D] mt-0.5">${esc(n.title)}</h4>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-edit-not="${esc(n.id)}" title="Edit Notice" class="p-1 rounded hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D]">
                          <span class="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                        <button type="button" data-del-not="${esc(n.id)}" title="Delete Notice" class="p-1 rounded bg-error/10 hover:bg-error/25 text-error transition-colors">
                          <span class="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                    <p class="text-[11px] text-[#64748B]/65 mt-1">${esc(n.body)}</p>
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <!-- Exam Schedules & Smart Notification Center (Web Push + In-App) -->
          <section class="lg:col-span-3 admin-card p-6 space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <h2 class="font-headline text-lg font-bold text-[#0F172A]">Exam Schedules &amp; Smart Notification Center</h2>
                  <span id="adminNotifGatewayBadge" class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-code text-[11px]">Checking Web Push...</span>
                </div>
                <p class="text-xs text-slate-500 mt-0.5">Schedule exams, manage Web Push templates, run automated deadline checks, and monitor delivery status</p>
              </div>
              <button id="runNotifSchedulerBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-label font-semibold flex items-center gap-1.5">
                <span class="material-symbols-outlined text-[16px]">notifications_active</span>
                <span>Run Notification Scheduler Now</span>
              </button>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <!-- Exam Schedules (Preserved Layout + Edit) -->
              <div class="space-y-3">
                <h3 class="font-headline text-sm font-bold text-[#0F172A]">Examination Schedules (${(store.state.exams || []).length})</h3>
                <form id="adminAddExamForm" class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                  <div class="grid grid-cols-2 gap-2">
                    <input id="examTitleInp" type="text" required placeholder="Subject / Exam Title" class="glass-input px-3 py-2 text-xs" />
                    <input id="examCodeInp" type="text" placeholder="Course Code (e.g. 26CSI101)" class="glass-input px-3 py-2 text-xs font-code" />
                  </div>
                  <div class="grid grid-cols-3 gap-2">
                    <input id="examDateInp" type="date" required class="glass-input px-2.5 py-2 text-xs font-code" />
                    <input id="examTimeInp" type="text" value="09:30 AM" required placeholder="09:30 AM" class="glass-input px-2.5 py-2 text-xs font-code" />
                    <input id="examVenueInp" type="text" placeholder="Venue / Hall" class="glass-input px-2.5 py-2 text-xs" />
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <input id="examTargetClassInp" type="text" value="ALL" placeholder="Target Class (ALL or CSE 1-A)" class="glass-input px-2.5 py-2 text-xs font-code" />
                    <select id="examPriorityInp" class="glass-input px-2.5 py-2 text-xs">
                      <option value="High" selected>High Priority</option>
                      <option value="Medium">Medium Priority</option>
                    </select>
                  </div>
                  <button type="submit" class="btn-3d px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-label font-semibold">Add Exam Schedule</button>
                </form>

                <div class="space-y-2 max-h-64 overflow-y-auto">
                  ${(store.state.exams || []).length === 0 ? '<p class="text-xs text-slate-400">No examinations scheduled yet.</p>' : (store.state.exams || []).map((ex) => `
                    <div class="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div class="font-semibold text-[#0F172A]">${esc(ex.title)} ${ex.courseCode ? `<span class="font-code text-[#2563EB]">(${esc(ex.courseCode)})</span>` : ''}</div>
                        <div class="font-code text-[11px] text-slate-500">${esc(ex.date)} • ${esc(ex.time)} ${ex.venue ? `• ${esc(ex.venue)}` : ''}${ex.targetClass && ex.targetClass !== 'ALL' ? ` • ${esc(ex.targetClass)}` : ''}</div>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-edit-exam="${esc(ex.id)}" title="Edit Exam" class="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-[#0F172A]"><span class="material-symbols-outlined text-[16px]">edit</span></button>
                        <button type="button" data-del-exam="${esc(ex.id)}" title="Delete Exam" class="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600"><span class="material-symbols-outlined text-[16px]">delete</span></button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <!-- Web Push Notification Templates (A-E) -->
              <div class="space-y-3">
                <h3 class="font-headline text-sm font-bold text-[#0F172A]">Web Push &amp; In-App Notification Templates</h3>
                <form id="adminNotifTemplatesForm" class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">A. Exam Push Notification Template</label>
                    <textarea id="tplExamInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">B. Assignment Push Notification Template</label>
                    <textarea id="tplAsgInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">C. Class Schedule Push Notification Template</label>
                    <textarea id="tplClassInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">D. General Notice Notification Template</label>
                    <textarea id="tplNoticeInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">E. Study Material Notification Template</label>
                    <textarea id="tplMaterialInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <button type="submit" class="btn-3d px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-label font-semibold">Save Notification Templates</button>
                </form>
              </div>
            </div>

            <!-- Notification Delivery Logs & Status -->
            <div class="space-y-2.5 pt-2 border-t border-slate-200">
              <div class="flex items-center justify-between">
                <h3 class="font-headline text-sm font-bold text-[#0F172A]">Recent Notification Delivery Logs &amp; Status</h3>
                <button id="refreshAdminNotifLogsBtn" type="button" class="text-xs font-code text-[#2563EB] hover:underline">Refresh Logs</button>
              </div>
              <div id="adminNotifLogsTable" class="overflow-x-auto rounded-xl border border-slate-200 text-xs">
                <p class="p-4 text-slate-400">Loading notification delivery logs...</p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  `;

  bindAdminSidebarToggle(container);
  container.querySelector('#settingsChangeAdminPwdBtn')?.addEventListener('click', () => openChangeAdminPasswordModal());
  container.querySelector('#resNoticeBtn').addEventListener('click', () => openNoticeModal());
  container.querySelector('#resMatBtn').addEventListener('click', () => openMaterialModal());
  container.querySelector('#resAsgBtn').addEventListener('click', () => openAssignmentModal());
  container.querySelector('[data-empty-mat]')?.addEventListener('click', () => openMaterialModal());
  container.querySelector('[data-empty-asg]')?.addEventListener('click', () => openAssignmentModal());
  container.querySelector('[data-empty-not]')?.addEventListener('click', () => openNoticeModal());

  container.querySelectorAll('[data-dl-mat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mat = materials.find((x) => x.id === btn.dataset.dlMat);
      if (!mat) return;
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

  container.querySelectorAll('[data-edit-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mat = materials.find((x) => x.id === btn.dataset.editMat);
      if (mat) openMaterialModal(mat);
    });
  });

  container.querySelectorAll('[data-del-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mat = materials.find((x) => x.id === btn.dataset.delMat);
      if (!mat) return;
      confirmDelete({
        title: 'Delete Study Material',
        itemName: mat.title,
        onConfirm: async () => {
          await store.deleteMaterial(mat.id);
          showToast('Material deleted.', 'warning');
        },
      });
    });
  });

  container.querySelectorAll('[data-edit-asg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const asg = assignments.find((x) => x.id === btn.dataset.editAsg);
      if (asg) openAssignmentModal(asg);
    });
  });

  container.querySelectorAll('[data-del-asg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const asg = assignments.find((x) => x.id === btn.dataset.delAsg);
      if (!asg) return;
      confirmDelete({
        title: 'Delete Assignment',
        itemName: asg.title,
        onConfirm: async () => {
          await store.deleteAssignment(asg.id);
          showToast('Assignment deleted.', 'warning');
        },
      });
    });
  });

  container.querySelectorAll('[data-edit-not]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const not = notices.find((x) => x.id === btn.dataset.editNot);
      if (not) openNoticeModal(not);
    });
  });

  container.querySelectorAll('[data-del-not]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const not = notices.find((x) => x.id === btn.dataset.delNot);
      if (!not) return;
      confirmDelete({
        title: 'Delete Notice',
        itemName: not.title,
        onConfirm: async () => {
          await store.deleteNotice(not.id);
          showToast('Notice deleted.', 'warning');
        },
      });
    });
  });

  // Exam & Smart Notification Center Handlers (Web Push + In-App)
  const adminToken = store.getAdminSession()?.token || '';
  async function loadAdminNotifStatusAndLogs() {
    const badge = container.querySelector('#adminNotifGatewayBadge');
    const tbl = container.querySelector('#adminNotifLogsTable');
    if (!adminToken || !tbl) return;
    try {
      const res = await fetch(`/api/notifications/logs?_t=${Date.now()}`, {
        headers: { 'X-Auth-Token': adminToken },
        cache: 'no-store',
      });
      const data = await res.json();
      if (badge) {
        badge.textContent = data.pushEnabled
          ? `Web Push Active (${data.subscribedDevicesCount || 0} device(s))`
          : 'Web Push VAPID Keys Missing';
        badge.className = `px-2.5 py-0.5 rounded-full font-code text-[11px] font-semibold ${data.pushEnabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`;
      }
      if (data.templates) {
        if (container.querySelector('#tplExamInp')) container.querySelector('#tplExamInp').value = data.templates.exam || '';
        if (container.querySelector('#tplAsgInp')) container.querySelector('#tplAsgInp').value = data.templates.assignment || '';
        if (container.querySelector('#tplClassInp')) container.querySelector('#tplClassInp').value = data.templates.class || '';
        if (container.querySelector('#tplNoticeInp')) container.querySelector('#tplNoticeInp').value = data.templates.notice || '';
        if (container.querySelector('#tplMaterialInp')) container.querySelector('#tplMaterialInp').value = data.templates.material || '';
      }
      const logs = data.logs || [];
      tbl.innerHTML = logs.length === 0 ? '<p class="p-4 text-slate-400">No push notification deliveries recorded yet.</p>' : `
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-200 font-code text-[10px] uppercase text-slate-500">
              <th class="p-2.5">Student / Device</th>
              <th class="p-2.5">Type</th>
              <th class="p-2.5">Message</th>
              <th class="p-2.5">Sent Time</th>
              <th class="p-2.5">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${logs.slice(0, 25).map((l) => `
              <tr>
                <td class="p-2.5"><div class="font-semibold text-[#0F172A]">${esc(l.studentName || l.studentId)}</div><div class="font-code text-[10px] text-slate-500">${esc(l.device || 'Web Push')}</div></td>
                <td class="p-2.5 font-code uppercase text-[#2563EB]">${esc(l.type || 'general')}</td>
                <td class="p-2.5 text-slate-700 max-w-xs">${esc(l.message)}${l.error ? `<div class="text-[10px] font-code text-rose-600 mt-0.5">${esc(l.error)}</div>` : ''}</td>
                <td class="p-2.5 font-code text-[10px] text-slate-500 whitespace-nowrap">${l.createdAt ? new Date(l.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }) : ''}</td>
                <td class="p-2.5"><span class="px-2 py-0.5 rounded-full font-code text-[10px] font-semibold ${l.status === 'delivered' || l.status === 'sent' ? 'bg-emerald-100 text-emerald-700' : l.status === 'queued' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}">${esc(l.status)}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } catch {
      if (tbl) tbl.innerHTML = '<p class="p-4 text-rose-600">Unable to load notification logs.</p>';
    }
  }
  loadAdminNotifStatusAndLogs();

  container.querySelector('#refreshAdminNotifLogsBtn')?.addEventListener('click', loadAdminNotifStatusAndLogs);

  container.querySelector('#runNotifSchedulerBtn')?.addEventListener('click', async () => {
    const res = await fetch('/api/notifications/run-now', {
      method: 'POST',
      headers: { 'X-Auth-Token': adminToken },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) { showToast(data.error || 'Scheduler failed.', 'error'); return; }
    showToast(`Notification scheduler checked: ${data.processed} due, ${data.sent} delivered, ${data.failed} failed.`, data.failed > 0 ? 'warning' : 'success');
    loadAdminNotifStatusAndLogs();
  });

  container.querySelector('#adminAddExamForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await store.addExam({
      title: container.querySelector('#examTitleInp').value,
      courseCode: container.querySelector('#examCodeInp').value,
      date: container.querySelector('#examDateInp').value,
      time: container.querySelector('#examTimeInp').value,
      venue: container.querySelector('#examVenueInp').value,
      targetClass: container.querySelector('#examTargetClassInp')?.value || 'ALL',
      priority: container.querySelector('#examPriorityInp')?.value || 'High',
    });
    showToast('Exam schedule added & notification sent!', 'success');
  });

  container.querySelectorAll('[data-edit-exam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ex = (store.state.exams || []).find((x) => x.id === btn.dataset.editExam);
      if (!ex) return;
      openModal(`
        <div class="p-6 space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="font-headline font-bold text-base text-[#0F172A]">Edit Examination Schedule</h3>
            <button type="button" data-close-modal class="text-slate-400 hover:text-[#0F172A]"><span class="material-symbols-outlined">close</span></button>
          </div>
          <form id="editExamModalForm" class="space-y-3 text-xs">
            <input id="edExTitle" type="text" required value="${esc(ex.title)}" class="glass-input w-full px-3 py-2" placeholder="Subject / Exam Title" />
            <div class="grid grid-cols-2 gap-2">
              <input id="edExCode" type="text" value="${esc(ex.courseCode || '')}" class="glass-input px-3 py-2 font-code" placeholder="Course Code" />
              <input id="edExClass" type="text" value="${esc(ex.targetClass || 'ALL')}" class="glass-input px-3 py-2 font-code" placeholder="Target Class" />
            </div>
            <div class="grid grid-cols-3 gap-2">
              <input id="edExDate" type="date" required value="${esc(ex.date)}" class="glass-input px-2.5 py-2 font-code" />
              <input id="edExTime" type="text" required value="${esc(ex.time)}" class="glass-input px-2.5 py-2 font-code" />
              <input id="edExVenue" type="text" value="${esc(ex.venue || '')}" class="glass-input px-2.5 py-2" placeholder="Venue" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" data-close-modal class="px-4 py-2 rounded-lg border border-slate-200 text-slate-600">Cancel</button>
              <button type="submit" class="px-4 py-2 rounded-lg bg-[#2563EB] text-white font-semibold">Save &amp; Notify</button>
            </div>
          </form>
        </div>
      `, (host) => {
        host.querySelector('#editExamModalForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          await store.updateExam(ex.id, {
            title: host.querySelector('#edExTitle').value.trim(),
            courseCode: host.querySelector('#edExCode').value.trim().toUpperCase(),
            targetClass: host.querySelector('#edExClass').value.trim() || 'ALL',
            date: host.querySelector('#edExDate').value,
            time: host.querySelector('#edExTime').value.trim(),
            venue: host.querySelector('#edExVenue').value.trim(),
          });
          closeModal();
          showToast('Exam updated & students notified!', 'success');
        });
      });
    });
  });

  container.querySelectorAll('[data-del-exam]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.deleteExam(btn.dataset.delExam);
      showToast('Exam schedule removed.', 'warning');
    });
  });

  container.querySelector('#adminNotifTemplatesForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const templates = {
      exam: container.querySelector('#tplExamInp').value.trim(),
      assignment: container.querySelector('#tplAsgInp').value.trim(),
      class: container.querySelector('#tplClassInp').value.trim(),
      notice: container.querySelector('#tplNoticeInp').value.trim(),
      material: container.querySelector('#tplMaterialInp').value.trim(),
    };
    const res = await fetch('/api/notifications/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': adminToken },
      body: JSON.stringify({ templates }),
    });
    if (!res.ok) { showToast('Failed to save templates.', 'error'); return; }
    showToast('Notification templates saved!', 'success');
  });
}

/* =========================================================================
   SCREEN 11: TIMETABLE & EVENTS MANAGEMENT (IMAGE UPLOAD + MANUAL CRUD)
   ========================================================================= */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function openSlotModal(existing = null) {
  const isEdit = !!existing;
  const deptOpts = getDepartmentOptions(existing?.department || '');

  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden shadow-[0_0_50px_rgba(74,144,226,0.15)]">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
        <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Timetable Period' : 'Add Timetable Period'}</h3>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="slotModalForm" class="p-6 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Day</label>
            <select id="slotDay" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm">
              ${DAYS.map((d) => `<option ${d === (existing?.day || 'Mon') ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Time / Period</label>
            <input id="slotTime" type="text" required value="${esc(existing?.slot || '')}" placeholder="e.g. 09:00 - 09:50 (Period 1)" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Subject Code</label>
            <input id="slotCode" type="text" required value="${esc(existing?.code || '')}" placeholder="e.g. CS301" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Department</label>
            ${deptOpts.length > 0 ? `
              <select id="slotDept" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm">
                <option value="">General</option>
                ${deptOpts.map((d) => `<option value="${esc(d)}" ${existing?.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>
            ` : `
              <input id="slotDept" type="text" value="${esc(existing?.department || '')}" placeholder="Optional department" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm" />
            `}
          </div>
        </div>
        <div>
          <label class="block text-xs text-[#64748B] mb-1">Subject / Session Title</label>
          <input id="slotTitle" type="text" required value="${esc(existing?.title || '')}" placeholder="Enter exact subject name" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Instructor</label>
            <input id="slotInstructor" type="text" value="${esc(existing?.instructor || '')}" placeholder="Faculty name" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Room / Hall</label>
            <input id="slotRoom" type="text" value="${esc(existing?.room || '')}" placeholder="Room number or lab" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <label class="flex items-center gap-2 text-xs text-[#64748B] cursor-pointer">
          <input id="slotLive" type="checkbox" ${existing?.live ? 'checked' : ''} class="rounded bg-white/80 border-neon-purple text-neon-purple focus:ring-[#4A90E2]/30" />
          Mark as LIVE NOW on Student Dashboard
        </label>
        <div class="flex justify-end gap-2 pt-3 border-t border-glass-border">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-[#F0F8FF] hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D] text-xs font-label">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-md bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label shadow-[0_0_16px_rgba(74,144,226,0.35)]">
            ${isEdit ? 'Save Changes' : 'Save Period'}
          </button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#slotModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const instructor = host.querySelector('#slotInstructor').value.trim();
      const room = host.querySelector('#slotRoom').value.trim();
      const isLive = host.querySelector('#slotLive').checked;
      const payload = {
        day: host.querySelector('#slotDay').value,
        slot: host.querySelector('#slotTime').value.trim(),
        code: host.querySelector('#slotCode').value.trim(),
        title: host.querySelector('#slotTitle').value.trim(),
        instructor,
        room,
        meta: [room, instructor].filter(Boolean).join(' • '),
        department: host.querySelector('#slotDept').value.trim(),
        kind: isLive ? 'live' : 'class',
        live: isLive,
      };
      if (existing?.id) payload.id = existing.id;
      try {
        await store.upsertTimetableSlot(payload);
        closeModal();
        showToast(isEdit ? 'Timetable period updated and saved!' : 'Timetable period added and saved!', 'success');
      } catch (err) {
        showToast(err.message || 'Failed to save timetable slot', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

function openEventModal(existing = null) {
  const isEdit = !!existing;
  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden shadow-[0_0_50px_rgba(74,144,226,0.15)]">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
        <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Campus Event' : 'Add Campus Event'}</h3>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="evModalForm" class="p-6 space-y-4">
        <div>
          <label class="block text-xs text-[#64748B] mb-1">Event Title</label>
          <input id="evTitle" type="text" required value="${esc(existing?.title || '')}" placeholder="Enter event title" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Date</label>
            <input id="evDate" type="date" required value="${esc(existing?.date || '')}" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Time</label>
            <input id="evTime" type="text" value="${esc(existing?.time || '')}" placeholder="e.g. 10:00 AM" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Venue</label>
            <input id="evVenue" type="text" value="${esc(existing?.venue || '')}" placeholder="Auditorium / Hall" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div>
          <label class="block text-xs text-[#64748B] mb-1">Description</label>
          <textarea id="evDesc" rows="2" placeholder="Event details..." class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]">${esc(existing?.description || '')}</textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-glass-border">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-md bg-[#4A90E2] text-white text-xs font-label">${isEdit ? 'Save Event' : 'Add Event'}</button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#evModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const payload = {
        title: host.querySelector('#evTitle').value.trim(),
        date: host.querySelector('#evDate').value,
        time: host.querySelector('#evTime').value.trim(),
        venue: host.querySelector('#evVenue').value.trim(),
        description: host.querySelector('#evDesc').value.trim(),
      };
      try {
        if (isEdit) {
          await store.updateEvent(existing.id, payload);
          showToast('Campus event updated and synced!', 'success');
        } else {
          await store.addEvent(payload);
          showToast('Campus event added and synced!', 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save campus event', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

export function renderAdminTimetable(container) {
  const { timetable, timetableImage, events } = store.state;
  const uniqueSlots = [...new Set(timetable.map((t) => t.slot).filter(Boolean))];
  uniqueSlots.sort((a, b) => {
    const parse = (s) => {
      const match = s.match(/(\d+):(\d+)/);
      if (!match) return 0;
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      if (h >= 1 && h <= 6) h += 12;
      return h * 60 + m;
    };
    return parse(a) - parse(b);
  });

  container.innerHTML = `
    <div class="theme-admin min-h-screen flex">
      ${renderAdminSidebar('admin/timetable')}

      <div class="flex-1 flex flex-col min-w-0">
        <header class="admin-header sticky top-0 z-20 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            ${renderMobileMenuButton()}
            <div>
              <h1 class="font-headline text-xl font-bold text-[#0F172A] tracking-tight">Timetable &amp; Events Management</h1>
              <p class="text-xs text-slate-500 mt-0.5">Upload your official college timetable image as-is, or build periods and campus events manually</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <button id="ttUploadImgBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-label font-medium border border-slate-200 flex items-center gap-1.5 shadow-xs">
              <span class="material-symbols-outlined text-[16px] text-[#2563EB]">upload_file</span>
              <span>${timetableImage ? 'Replace Timetable Image' : 'Upload Timetable Image'}</span>
            </button>
            <button id="ttAddEventBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-label font-medium border border-slate-200 flex items-center gap-1.5 shadow-xs">
              <span class="material-symbols-outlined text-[16px] text-emerald-600">event</span>
              <span>Add Event</span>
            </button>
            <button id="ttScheduleBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold shadow-sm flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[16px]">add_circle</span>
              <span>Add Manual Period</span>
            </button>
          </div>
        </header>

        <main class="p-4 sm:p-8 space-y-8 flex-1 animate-enter">
          <input id="ttImageFileInput" type="file" accept="image/*" class="hidden" />

          <!-- Official CSE First Year (1-A) Timetable & Consistency Monitor -->
          ${(() => {
            const val = validateOfficialTimetable();
            const days = OFFICIAL_TIMETABLE_META.workingDays;
            return `
              <section class="admin-card p-6 space-y-5">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div class="flex items-center gap-2 flex-wrap">
                      <h2 class="font-headline text-lg font-bold text-[#0F172A]">Official CSE First Year — Section 1-A Timetable</h2>
                      <span class="px-2.5 py-0.5 rounded-full font-code text-[11px] font-semibold ${val.valid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}">
                        ${val.valid ? `Verified: ${val.totalPeriods} / ${val.expectedTotalPeriods} Periods` : `Mismatch: ${val.totalPeriods} / ${val.expectedTotalPeriods}`}
                      </span>
                    </div>
                    <p class="text-xs text-slate-500 mt-0.5">${esc(OFFICIAL_TIMETABLE_META.department)} • ${esc(OFFICIAL_TIMETABLE_META.academicYear)} (${esc(OFFICIAL_TIMETABLE_META.semester)}) • Effective ${esc(OFFICIAL_TIMETABLE_META.effectiveDate)} • IST</p>
                  </div>
                </div>

                <div class="overflow-x-auto rounded-xl border border-slate-200">
                  <table class="w-full min-w-[800px] text-left border-collapse text-xs">
                    <thead>
                      <tr class="bg-slate-50 border-b border-slate-200 font-code text-[11px] text-slate-600 uppercase">
                        <th class="p-3 w-40">Period &amp; Timing</th>
                        ${days.map((d) => `<th class="p-3 text-center">${esc(OFFICIAL_TIMETABLE_META.dayLabels[d])}</th>`).join('')}
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-200">
                      ${OFFICIAL_PERIOD_TIMINGS.map((row) => {
                        if (row.kind === 'BREAK') {
                          return `
                            <tr class="bg-amber-50/80">
                              <td class="p-2.5 font-code text-[11px] font-semibold text-amber-900">${esc(row.start)} – ${esc(row.end)}</td>
                              <td colspan="5" class="p-2.5 text-center font-headline text-xs font-bold text-amber-900">${esc(row.banner)}</td>
                            </tr>
                          `;
                        }
                        return `
                          <tr class="hover:bg-slate-50/60">
                            <td class="p-2.5 bg-slate-50/70 font-code">
                              <div class="font-semibold text-[#0F172A]">Period ${row.period}</div>
                              <div class="text-[11px] text-slate-500">${esc(row.start)} – ${esc(row.end)}</div>
                            </td>
                            ${days.map((d) => {
                              const cell = OFFICIAL_TIMETABLE_SLOTS.find((s) => s.day === d && s.period === row.period);
                              const isLab = cell?.sessionType === 'LAB';
                              return `
                                <td class="p-2 align-top">
                                  ${cell ? `
                                    <div class="p-2 rounded-lg border ${isLab ? 'bg-purple-50/70 border-purple-200' : 'bg-white border-slate-200'}">
                                      <div class="font-headline font-bold text-[#0F172A]">${esc(cell.display)}</div>
                                      <div class="text-[10px] font-code text-[#2563EB] mt-0.5">${esc(cell.courseCode || 'Library')}</div>
                                      <div class="text-[10px] text-slate-500 truncate">${esc(cell.facultyText)}</div>
                                    </div>
                                  ` : '—'}
                                </td>
                              `;
                            }).join('')}
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div class="rounded-xl border border-slate-200 overflow-hidden">
                    <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-headline text-xs font-bold text-[#0F172A]">Course Credits &amp; Weekly Period Validation</div>
                    <div class="overflow-x-auto">
                      <table class="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr class="border-b border-slate-200 bg-slate-50/60 font-code text-[10px] text-slate-500 uppercase">
                            <th class="p-2.5">Course</th>
                            <th class="p-2.5 text-center">Credits</th>
                            <th class="p-2.5 text-center">Expected</th>
                            <th class="p-2.5 text-center">Actual</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                          ${val.courseValidation.map((c) => `
                            <tr>
                              <td class="p-2.5"><span class="font-semibold text-[#0F172A]">${esc(c.shortName)}</span> <span class="font-code text-[10px] text-slate-500">${esc(c.courseCode || '')}</span></td>
                              <td class="p-2.5 text-center font-code">${c.credits !== null ? c.credits : '—'}</td>
                              <td class="p-2.5 text-center font-code">${c.expectedPeriods}</td>
                              <td class="p-2.5 text-center font-code font-bold ${c.matches ? 'text-emerald-700' : 'text-rose-700'}">${c.actualPeriods}</td>
                            </tr>
                          `).join('')}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div class="rounded-xl border border-slate-200 overflow-hidden">
                    <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-headline text-xs font-bold text-[#0F172A]">Faculty-Wise Weekly Teaching Load</div>
                    <div class="overflow-x-auto">
                      <table class="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr class="border-b border-slate-200 bg-slate-50/60 font-code text-[10px] text-slate-500 uppercase">
                            <th class="p-2.5">Faculty</th>
                            <th class="p-2.5">Subjects</th>
                            <th class="p-2.5 text-center">Lab</th>
                            <th class="p-2.5 text-center">Total</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                          ${val.facultyValidation.map((f) => `
                            <tr>
                              <td class="p-2.5"><div class="font-semibold text-[#0F172A]">${esc(f.name)}</div><div class="text-[10px] font-code text-slate-500">${esc(f.designation)}</div></td>
                              <td class="p-2.5 font-code text-[11px] text-[#2563EB]">${esc(f.subjects.join(', '))}</td>
                              <td class="p-2.5 text-center font-code">${f.labPeriods}</td>
                              <td class="p-2.5 text-center font-code font-bold text-[#0F172A]">${f.totalPeriods}</td>
                            </tr>
                          `).join('')}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </section>
            `;
          })()}

          <!-- Section 1: Uploaded College Timetable Image (Exact Original Preservation) -->
          <section class="p-6 rounded-xl bg-white/80 border border-glass-border shadow-[0_4px_30px_rgba(0,0,0,0.45)] space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-glass-border pb-3">
              <div>
                <h2 class="font-headline text-title-lg text-[#172B4D] flex items-center gap-2">
                  <span class="material-symbols-outlined text-neon-purple text-[22px]">image</span>
                  Official College Timetable Image
                </h2>
                <p class="text-xs text-[#64748B]/65">Displayed exactly as uploaded — preserving all original subjects, days, periods, timings, and layout</p>
              </div>
              ${timetableImage ? `
                <div class="flex items-center gap-2">
                  <button id="zoomTimetableBtn" type="button" class="px-3 py-1.5 rounded-md bg-[#F0F8FF] hover:bg-[#E6F4FF] border border-glass-border text-xs text-[#64748B] hover:text-[#172B4D] flex items-center gap-1">
                    <span class="material-symbols-outlined text-[15px]">zoom_in</span> Full View
                  </button>
                  <button id="replaceTimetableBtn" type="button" class="px-3 py-1.5 rounded-md bg-neon-purple/20 hover:bg-neon-purple/35 border border-[#4A90E2]/25 text-xs text-[#172B4D] flex items-center gap-1">
                    <span class="material-symbols-outlined text-[15px]">swap_horiz</span> Replace
                  </button>
                  <button id="removeTimetableBtn" type="button" class="px-3 py-1.5 rounded-md bg-error/15 hover:bg-error/30 border border-error/40 text-xs text-error flex items-center gap-1">
                    <span class="material-symbols-outlined text-[15px]">delete</span> Remove
                  </button>
                </div>
              ` : ''}
            </div>

            ${timetableImage ? `
              <div class="space-y-2">
                <div class="rounded-xl bg-[#F0F8FF] border border-[#4A90E2]/20 p-3 overflow-auto flex justify-center">
                  <img src="${timetableImage.url || timetableImage.fallbackUrl || timetableImage.dataUrl || '/assets/college-timetable.png'}" alt="Official College Timetable" onerror="this.onerror=null; this.src='/assets/college-timetable.png';" class="max-w-full h-auto rounded-lg object-contain" />
                </div>
                <div class="flex items-center justify-between text-[11px] font-code text-[#64748B]/60">
                  <span>File: ${esc(timetableImage.fileName)}</span>
                  <span>Uploaded: ${new Date(timetableImage.uploadedAt).toLocaleString()}</span>
                </div>
              </div>
            ` : `
              <div id="ttDropZone" class="p-10 rounded-xl bg-[#E6F4FF]/60 border-2 border-dashed border-[#4A90E2]/20 hover:border-neon-purple/65 transition-colors text-center space-y-3 cursor-pointer">
                <div class="w-14 h-14 mx-auto rounded-2xl bg-[#4A90E2]/10 border border-[#4A90E2]/30 text-[#4A90E2] flex items-center justify-center">
                  <span class="material-symbols-outlined text-[28px]">add_photo_alternate</span>
                </div>
                <div>
                  <h3 class="font-headline text-title-md text-[#172B4D]">No College Timetable Image Uploaded</h3>
                  <p class="text-xs text-[#64748B]/65 mt-1 max-w-md mx-auto">
                    Upload your actual college timetable image (PNG, JPG, or WebP). It will be saved permanently and displayed untouched for both Admin and Students.
                  </p>
                </div>
                <button type="button" id="emptyUploadTtBtn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-gradient-to-r from-[#4A90E2] to-[#2563EB] text-white text-xs font-label">
                  <span class="material-symbols-outlined text-[16px]">upload</span> Choose Timetable Image
                </button>
              </div>
            `}
          </section>

          <!-- Section 2: Manual Admin-Controlled Timetable Grid -->
          <section class="space-y-4">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 class="font-headline text-title-lg text-[#172B4D]">Manual Period Schedule (${timetable.length})</h2>
                <p class="text-xs text-[#64748B]/65">Manually manage custom periods, timings, subjects, and rooms</p>
              </div>
              <button type="button" id="addManualSlotSecondaryBtn" class="px-3.5 py-1.5 rounded-md bg-[#F0F8FF] hover:bg-[#E6F4FF] border border-glass-border text-xs text-[#64748B] hover:text-[#172B4D] flex items-center gap-1">
                <span class="material-symbols-outlined text-[16px] text-neon-purple">add</span> Add Period
              </button>
            </div>

            ${timetable.length === 0 ? `
              <div class="p-8 rounded-xl bg-white/60 border border-dashed border-[#4A90E2]/20 text-center space-y-2">
                <span class="material-symbols-outlined text-[#64748B]/40 text-[30px]">calendar_month</span>
                <p class="text-xs text-[#64748B]/65">No manual timetable periods created yet. Add periods above or upload your timetable image.</p>
              </div>
            ` : `
              <div class="rounded-xl bg-white/80 border border-[#4A90E2]/15 shadow-[0_4px_30px_rgba(74,144,226,0.08)] overflow-x-auto">
                <div class="min-w-[820px]">
                  <div class="grid grid-cols-7 border-b border-glass-border bg-[#E6F4FF] text-center font-code text-xs uppercase tracking-wider divide-x divide-glass-border">
                    <div class="p-3 text-[#64748B]/50">Time / Period</div>
                    ${DAYS.map((d) => `<div class="p-3 text-[#64748B] font-semibold">${d}</div>`).join('')}
                  </div>
                  <div class="divide-y divide-glass-border/40 text-xs">
                    ${uniqueSlots.map((slot) => `
                      <div class="grid grid-cols-7 divide-x divide-glass-border min-h-[96px]">
                        <div class="p-3 font-code text-[#64748B]/70 flex items-center justify-center bg-[#E6F4FF]/60 text-center">${esc(slot)}</div>
                        ${DAYS.map((day) => {
    const cell = timetable.find((x) => x.day === day && x.slot === slot);
    return `
                            <div class="p-2">
                              ${cell ? `
                                <div class="h-full p-2.5 rounded-lg border ${cell.live ? 'bg-gradient-to-r from-[#EBF4FF] to-[#E0EFFF] border-neon-purple' : 'bg-[#F0F8FF] border-glass-border'} flex flex-col justify-between gap-1.5">
                                  <div>
                                    <div class="flex items-center justify-between gap-1">
                                      <span class="font-code text-[10px] text-neon-purple font-bold truncate">${esc(cell.code)}</span>
                                      <div class="flex items-center gap-1 shrink-0">
                                        <button type="button" data-edit-slot="${esc(cell.id)}" title="Edit Period" class="p-1 rounded hover:bg-neon-purple/25 text-[#64748B] hover:text-[#172B4D] transition-colors"><span class="material-symbols-outlined text-[15px] pointer-events-none">edit</span></button>
                                        <button type="button" data-del-slot="${esc(cell.id)}" title="Delete Period" class="p-1 rounded hover:bg-error/25 text-[#64748B] hover:text-error transition-colors"><span class="material-symbols-outlined text-[15px] pointer-events-none">delete</span></button>
                                      </div>
                                    </div>
                                    <span class="font-label font-semibold text-[#172B4D] block mt-0.5">${esc(cell.title)}</span>
                                    <span class="text-[10px] text-[#64748B]/70 block mt-0.5">${esc(cell.meta || '')}</span>
                                  </div>
                                </div>
                              ` : `<div class="h-full rounded-lg border border-dashed border-glass-border/30 flex items-center justify-center text-[10px] text-[#64748B]/30">—</div>`}
                            </div>
                          `;
  }).join('')}
                      </div>
                    `).join('')}
                  </div>
                </div>
              </div>
            `}
          </section>

          <!-- Section 3: Campus Events -->
          <section class="p-6 rounded-xl bg-white/75 border border-glass-border space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="font-headline text-title-lg text-[#172B4D]">Campus Events (${events.length})</h2>
              <button type="button" id="addEventSecondaryBtn" class="px-3 py-1.5 rounded bg-[#F0F8FF] hover:bg-[#E6F4FF] border border-glass-border text-xs text-[#64748B] hover:text-[#172B4D] flex items-center gap-1">
                <span class="material-symbols-outlined text-[15px] text-emerald-400">add</span> Add Event
              </button>
            </div>

            ${events.length === 0 ? `
              <p class="text-xs text-[#64748B]/60 py-4 text-center border border-dashed border-glass-border rounded-lg">No campus events scheduled yet.</p>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                ${events.map((ev) => `
                  <div class="p-4 rounded-lg bg-[#E6F4FF]/60 border border-glass-border space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <span class="font-code text-[11px] text-emerald-400">${esc(ev.date)} ${ev.time ? `• ${esc(ev.time)}` : ''}</span>
                        <h4 class="font-headline text-sm text-[#172B4D] mt-0.5">${esc(ev.title)}</h4>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-edit-ev="${esc(ev.id)}" class="p-1 rounded hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D]" title="Edit Event"><span class="material-symbols-outlined text-[16px]">edit</span></button>
                        <button type="button" data-del-ev="${esc(ev.id)}" class="p-1 rounded bg-error/10 hover:bg-error/25 text-error" title="Delete Event"><span class="material-symbols-outlined text-[16px]">delete</span></button>
                      </div>
                    </div>
                    ${ev.venue ? `<p class="text-[11px] font-code text-[#64748B]/70">Venue: ${esc(ev.venue)}</p>` : ''}
                    ${ev.description ? `<p class="text-xs text-[#64748B]/70">${esc(ev.description)}</p>` : ''}
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <!-- Exam Schedules & Smart Notification Center (Web Push + In-App) -->
          <section class="lg:col-span-3 admin-card p-6 space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <h2 class="font-headline text-lg font-bold text-[#0F172A]">Exam Schedules &amp; Smart Notification Center</h2>
                  <span id="adminNotifGatewayBadge" class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-code text-[11px]">Checking Web Push...</span>
                </div>
                <p class="text-xs text-slate-500 mt-0.5">Schedule exams, manage Web Push templates, run automated deadline checks, and monitor delivery status</p>
              </div>
              <button id="runNotifSchedulerBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-label font-semibold flex items-center gap-1.5">
                <span class="material-symbols-outlined text-[16px]">notifications_active</span>
                <span>Run Notification Scheduler Now</span>
              </button>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <!-- Exam Schedules (Preserved Layout + Edit) -->
              <div class="space-y-3">
                <h3 class="font-headline text-sm font-bold text-[#0F172A]">Examination Schedules (${(store.state.exams || []).length})</h3>
                <form id="adminAddExamForm" class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                  <div class="grid grid-cols-2 gap-2">
                    <input id="examTitleInp" type="text" required placeholder="Subject / Exam Title" class="glass-input px-3 py-2 text-xs" />
                    <input id="examCodeInp" type="text" placeholder="Course Code (e.g. 26CSI101)" class="glass-input px-3 py-2 text-xs font-code" />
                  </div>
                  <div class="grid grid-cols-3 gap-2">
                    <input id="examDateInp" type="date" required class="glass-input px-2.5 py-2 text-xs font-code" />
                    <input id="examTimeInp" type="text" value="09:30 AM" required placeholder="09:30 AM" class="glass-input px-2.5 py-2 text-xs font-code" />
                    <input id="examVenueInp" type="text" placeholder="Venue / Hall" class="glass-input px-2.5 py-2 text-xs" />
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <input id="examTargetClassInp" type="text" value="ALL" placeholder="Target Class (ALL or CSE 1-A)" class="glass-input px-2.5 py-2 text-xs font-code" />
                    <select id="examPriorityInp" class="glass-input px-2.5 py-2 text-xs">
                      <option value="High" selected>High Priority</option>
                      <option value="Medium">Medium Priority</option>
                    </select>
                  </div>
                  <button type="submit" class="btn-3d px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-label font-semibold">Add Exam Schedule</button>
                </form>

                <div class="space-y-2 max-h-64 overflow-y-auto">
                  ${(store.state.exams || []).length === 0 ? '<p class="text-xs text-slate-400">No examinations scheduled yet.</p>' : (store.state.exams || []).map((ex) => `
                    <div class="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div class="font-semibold text-[#0F172A]">${esc(ex.title)} ${ex.courseCode ? `<span class="font-code text-[#2563EB]">(${esc(ex.courseCode)})</span>` : ''}</div>
                        <div class="font-code text-[11px] text-slate-500">${esc(ex.date)} • ${esc(ex.time)} ${ex.venue ? `• ${esc(ex.venue)}` : ''}${ex.targetClass && ex.targetClass !== 'ALL' ? ` • ${esc(ex.targetClass)}` : ''}</div>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-edit-exam="${esc(ex.id)}" title="Edit Exam" class="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-[#0F172A]"><span class="material-symbols-outlined text-[16px]">edit</span></button>
                        <button type="button" data-del-exam="${esc(ex.id)}" title="Delete Exam" class="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600"><span class="material-symbols-outlined text-[16px]">delete</span></button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <!-- Web Push Notification Templates (A-E) -->
              <div class="space-y-3">
                <h3 class="font-headline text-sm font-bold text-[#0F172A]">Web Push &amp; In-App Notification Templates</h3>
                <form id="adminNotifTemplatesForm" class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">A. Exam Push Notification Template</label>
                    <textarea id="tplExamInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">B. Assignment Push Notification Template</label>
                    <textarea id="tplAsgInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">C. Class Schedule Push Notification Template</label>
                    <textarea id="tplClassInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">D. General Notice Notification Template</label>
                    <textarea id="tplNoticeInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 mb-0.5">E. Study Material Notification Template</label>
                    <textarea id="tplMaterialInp" rows="2" class="glass-input w-full px-2.5 py-1.5 text-xs font-code"></textarea>
                  </div>
                  <button type="submit" class="btn-3d px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-label font-semibold">Save Notification Templates</button>
                </form>
              </div>
            </div>

            <!-- Notification Delivery Logs & Status -->
            <div class="space-y-2.5 pt-2 border-t border-slate-200">
              <div class="flex items-center justify-between">
                <h3 class="font-headline text-sm font-bold text-[#0F172A]">Recent Notification Delivery Logs &amp; Status</h3>
                <button id="refreshAdminNotifLogsBtn" type="button" class="text-xs font-code text-[#2563EB] hover:underline">Refresh Logs</button>
              </div>
              <div id="adminNotifLogsTable" class="overflow-x-auto rounded-xl border border-slate-200 text-xs">
                <p class="p-4 text-slate-400">Loading notification delivery logs...</p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  `;

  bindAdminSidebarToggle(container);
  container.querySelector('#settingsChangeAdminPwdBtn')?.addEventListener('click', () => openChangeAdminPasswordModal());
  const imgInput = container.querySelector('#ttImageFileInput');
  const triggerUpload = () => imgInput.click();

  container.querySelector('#ttUploadImgBtn').addEventListener('click', triggerUpload);
  container.querySelector('#replaceTimetableBtn')?.addEventListener('click', triggerUpload);
  container.querySelector('#emptyUploadTtBtn')?.addEventListener('click', (e) => { e.stopPropagation(); triggerUpload(); });
  container.querySelector('#ttDropZone')?.addEventListener('click', triggerUpload);

  imgInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast('Please select a timetable image under 15 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      let publicUrl = '';
      try {
        const adminToken = store.getAdminSession()?.token || '';
        const upUrlRes = await fetch('/api/upload-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(adminToken ? { 'X-Auth-Token': adminToken } : {}) },
          body: JSON.stringify({ fileName: file.name, folder: 'timetable' }),
        });
        if (upUrlRes.ok) {
          const upUrlData = await upUrlRes.json();
          if (upUrlData.signedUrl) {
            const uploadRes = await fetch(upUrlData.signedUrl, {
              method: 'PUT',
              headers: { 'Content-Type': file.type || 'image/png' },
              body: file,
            });
            if (uploadRes.ok) publicUrl = upUrlData.publicUrl;
          }
        }
      } catch (err) {
        console.warn('[Timetable] Cloud upload fallback to dataUrl:', err);
      }
      await store.setTimetableImage({
        url: publicUrl,
        dataUrl: publicUrl ? '' : reader.result,
        fileName: file.name,
        fallbackUrl: '/assets/college-timetable.png',
      });
      showToast('College timetable image uploaded and saved permanently!', 'success');
    };
    reader.readAsDataURL(file);
  });

  container.querySelector('#zoomTimetableBtn')?.addEventListener('click', () => {
    if (!timetableImage) return;
    openModal(`
      <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden">
        <div class="px-5 py-3 border-b border-glass-border flex items-center justify-between">
          <span class="font-headline text-sm text-[#172B4D]">${esc(timetableImage.fileName)}</span>
          <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
        </div>
        <div class="p-3 max-h-[82vh] overflow-auto flex justify-center bg-[#E6F4FF]">
          <img src="${timetableImage.url || timetableImage.fallbackUrl || timetableImage.dataUrl || '/assets/college-timetable.png'}" alt="Full Timetable" onerror="this.onerror=null; this.src='/assets/college-timetable.png';" class="max-w-none sm:max-w-full h-auto object-contain" />
        </div>
      </div>
    `, null, 'max-w-6xl');
  });

  container.querySelector('#removeTimetableBtn')?.addEventListener('click', () => {
    confirmDelete({
      title: 'Remove Timetable Image',
      itemName: timetableImage?.fileName || 'Uploaded Timetable',
      onConfirm: async () => {
        await store.removeTimetableImage();
        showToast('Uploaded timetable image removed.', 'warning');
      },
    });
  });

  container.querySelector('#ttScheduleBtn').addEventListener('click', () => openSlotModal());
  container.querySelector('#addManualSlotSecondaryBtn').addEventListener('click', () => openSlotModal());
  container.querySelector('#ttAddEventBtn').addEventListener('click', () => openEventModal());
  container.querySelector('#addEventSecondaryBtn').addEventListener('click', () => openEventModal());

  container.querySelectorAll('[data-edit-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = timetable.find((x) => x.id === btn.dataset.editSlot);
      if (target) openSlotModal(target);
    });
  });

  container.querySelectorAll('[data-del-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = timetable.find((x) => x.id === btn.dataset.delSlot);
      if (!target) return;
      confirmDelete({
        title: 'Delete Timetable Period',
        itemName: `${target.day} (${target.slot}) — ${target.title}`,
        onConfirm: async () => {
          await store.deleteTimetableSlot(target.id);
          showToast('Timetable period removed.', 'warning');
        },
      });
    });
  });

  container.querySelectorAll('[data-edit-ev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = events.find((x) => x.id === btn.dataset.editEv);
      if (target) openEventModal(target);
    });
  });

  container.querySelectorAll('[data-del-ev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = events.find((x) => x.id === btn.dataset.delEv);
      if (!target) return;
      confirmDelete({
        title: 'Delete Campus Event',
        itemName: target.title,
        onConfirm: async () => {
          await store.deleteEvent(target.id);
          showToast('Campus event deleted.', 'warning');
        },
      });
    });
  });
}

/* =========================================================================
   SCREEN 12: COLLEGE CUSTOMIZATION SETTINGS (DEPARTMENTS, PROGRAMS, ADMIN PROFILE)
   ========================================================================= */
function openDepartmentModal(existing = null) {
  const isEdit = !!existing;
  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden shadow-[0_0_50px_rgba(74,144,226,0.15)]">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
        <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Department' : 'Add Department'}</h3>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="deptModalForm" class="p-6 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Department Full Name</label>
            <input id="dName" type="text" required value="${esc(existing?.name || '')}" placeholder="e.g. Computer Science & Engineering" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Short Name / Label</label>
            <input id="dShort" type="text" required value="${esc(existing?.shortName || existing?.name || '')}" placeholder="e.g. CSE" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Department Code</label>
            <input id="dCode" type="text" required value="${esc(existing?.code || '')}" placeholder="e.g. CSE-01" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Head of Department (HOD)</label>
            <input id="dHod" type="text" value="${esc(existing?.hod || '')}" placeholder="Enter HOD name" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div>
          <label class="block text-xs text-[#64748B] mb-1">Courses / Subjects (comma-separated, optional)</label>
          <input id="dCourses" type="text" value="${esc((existing?.courses || []).join(', '))}" placeholder="e.g. Data Structures, Operating Systems, DBMS" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-glass-border">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-md bg-[#4A90E2] text-white text-xs font-label">${isEdit ? 'Save Department' : 'Add Department'}</button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#deptModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const payload = {
        name: host.querySelector('#dName').value.trim(),
        shortName: host.querySelector('#dShort').value.trim(),
        code: host.querySelector('#dCode').value.trim(),
        hod: host.querySelector('#dHod').value.trim(),
        courses: host.querySelector('#dCourses').value,
      };
      try {
        if (isEdit) {
          await store.updateDepartment(existing.id, payload);
          showToast('Department updated and synced!', 'success');
        } else {
          await store.addDepartment(payload);
          showToast('Department added and synced!', 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save department', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

function openProgramModal(existing = null) {
  const isEdit = !!existing;
  const deptOpts = getDepartmentOptions(existing?.department || '');

  openModal(`
    <div class="rounded-2xl bg-white/92 border border-[#4A90E2]/30 overflow-hidden shadow-[0_0_50px_rgba(74,144,226,0.15)]">
      <div class="px-6 py-4 border-b border-glass-border flex items-center justify-between bg-[#E6F4FF]/60">
        <h3 class="font-headline text-headline-sm text-[#172B4D]">${isEdit ? 'Edit Academic Program' : 'Add Academic Program'}</h3>
        <button type="button" data-close-modal class="text-[#64748B] hover:text-[#172B4D]"><span class="material-symbols-outlined">close</span></button>
      </div>
      <form id="progModalForm" class="p-6 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Program Name</label>
            <input id="pName" type="text" required value="${esc(existing?.name || '')}" placeholder="e.g. B.E. Computer Science & Engineering" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Program Code</label>
            <input id="pCode" type="text" required value="${esc(existing?.code || '')}" placeholder="e.g. BE-CSE" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm font-code outline-none focus:border-[#4A90E2]" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Degree Level</label>
            <select id="pLevel" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none">
              ${['Undergraduate', 'Postgraduate', 'Diploma', 'Doctorate'].map((lv) => `<option ${existing?.level === lv ? 'selected' : ''}>${lv}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Duration</label>
            <input id="pDuration" type="text" value="${esc(existing?.duration || '4 Years')}" placeholder="e.g. 4 Years" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none focus:border-[#4A90E2]" />
          </div>
          <div>
            <label class="block text-xs text-[#64748B] mb-1">Department</label>
            ${deptOpts.length > 0 ? `
              <select id="pDept" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none">
                <option value="">All / General</option>
                ${deptOpts.map((d) => `<option value="${esc(d)}" ${existing?.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>
            ` : `
              <input id="pDept" type="text" value="${esc(existing?.department || '')}" placeholder="Department" class="w-full px-3 py-2 rounded-md bg-white/80 border border-glass-border text-[#172B4D] text-sm outline-none" />
            `}
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t border-glass-border">
          <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-white/80 text-[#64748B] text-xs">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-md bg-[#4A90E2] text-white text-xs font-label">${isEdit ? 'Save Program' : 'Add Program'}</button>
        </div>
      </form>
    </div>
  `, (host) => {
    host.querySelector('#progModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = host.querySelector('button[type="submit"]');
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      const payload = {
        name: host.querySelector('#pName').value.trim(),
        code: host.querySelector('#pCode').value.trim(),
        level: host.querySelector('#pLevel').value,
        duration: host.querySelector('#pDuration').value.trim(),
        department: host.querySelector('#pDept').value.trim(),
      };
      try {
        if (isEdit) {
          await store.updateProgram(existing.id, payload);
          showToast('Academic program updated and synced!', 'success');
        } else {
          await store.addProgram(payload);
          showToast('Academic program added and synced!', 'success');
        }
        closeModal();
      } catch (err) {
        showToast(err.message || 'Failed to save academic program', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  });
}

export function renderAdminSettings(container) {
  const { settings } = store.state;
  const adminProfile = settings.adminProfile || { name: 'Administrator', designation: 'System Administrator', email: '' };
  const departments = settings.departments || [];
  const programs = settings.programs || [];

  container.innerHTML = `
    <div class="theme-admin min-h-screen flex">
      ${renderAdminSidebar('admin/settings')}

      <div class="flex-1 flex flex-col min-w-0">
        <header class="admin-header sticky top-0 z-20 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            ${renderMobileMenuButton()}
            <div>
              <h1 class="font-headline text-xl font-bold text-[#0F172A] tracking-tight">College Branding &amp; Architecture Settings</h1>
              <p class="text-xs text-slate-500 mt-0.5">Configure your institution identity, administrator profile, departments, and academic programs</p>
            </div>
          </div>

          <button id="saveSettingsBtn" type="button" class="btn-3d px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold shadow-sm flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[16px]">save</span>
            <span>Save All Settings</span>
          </button>
        </header>

        <main class="p-4 sm:p-8 space-y-8 flex-1 max-w-5xl animate-enter">
          <!-- Section 1: Institution Identity -->
          <section class="p-6 rounded-xl bg-white/75 border border-glass-border shadow-[0_4px_30px_rgba(74,144,226,0.08)] space-y-6">
            <div class="border-b border-glass-border pb-3 flex items-center justify-between">
              <div>
                <h2 class="font-headline text-title-lg text-[#172B4D]">Institution Profile &amp; Branding</h2>
                <p class="text-xs text-[#64748B]/65">Displayed across the Student Portal, Login screen, and Admin Console</p>
              </div>
              <span class="material-symbols-outlined text-neon-purple text-[22px]">domain</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
              <div class="p-5 rounded-xl bg-[#E6F4FF]/60 border border-glass-border text-center space-y-3">
                <input id="logoUploadInp" type="file" accept="image/*" class="hidden" />
                <span class="text-xs font-label text-[#64748B] block">Official Crest / Logo</span>
                <div class="w-24 h-24 mx-auto rounded-2xl bg-gradient-to-tr from-neon-purple to-deep-violet p-[2px] shadow-[0_0_20px_rgba(74,144,226,0.2)]">
                  <div class="w-full h-full rounded-2xl bg-white flex items-center justify-center text-neon-purple overflow-hidden">
                    ${settings.logoDataUrl
      ? `<img src="${esc(settings.logoDataUrl)}" class="w-full h-full object-cover" alt="Logo" />`
      : `<span class="material-symbols-outlined text-[44px]">school</span>`}
                  </div>
                </div>
                <div class="flex items-center justify-center gap-2">
                  <button id="replaceLogoBtn" type="button" class="px-3 py-1.5 rounded bg-[#F0F8FF] hover:bg-[#E6F4FF] text-[#172B4D] text-xs border border-glass-border">
                    Upload Logo
                  </button>
                  ${settings.logoDataUrl ? `
                    <button id="removeLogoBtn" type="button" class="px-2.5 py-1.5 rounded bg-error/15 hover:bg-error/25 text-error text-xs border border-error/40" title="Remove Logo">
                      <span class="material-symbols-outlined text-[15px]">delete</span>
                    </button>
                  ` : ''}
                </div>
              </div>

              <div class="md:col-span-2 space-y-4 text-xs">
                <div>
                  <label class="block text-[#64748B] mb-1 font-label">University / College Full Name</label>
                  <input id="setCollegeName" type="text" value="${esc(settings.collegeName || '')}" placeholder="Enter your college or university name" class="w-full px-3.5 py-2.5 rounded-md bg-[#E6F4FF]/60 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none font-headline" />
                </div>
                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="block text-[#64748B] mb-1 font-label">Institutional Code</label>
                    <input id="setCollegeCode" type="text" value="${esc(settings.collegeCode || '')}" placeholder="e.g. 2609" class="w-full px-3.5 py-2.5 rounded-md bg-[#E6F4FF]/60 border border-glass-border text-[#172B4D] text-xs font-code focus:border-[#4A90E2] outline-none" />
                  </div>
                  <div>
                    <label class="block text-[#64748B] mb-1 font-label">Campus Domain</label>
                    <input id="setDomain" type="text" value="${esc(settings.domain || '')}" placeholder="e.g. college.edu" class="w-full px-3.5 py-2.5 rounded-md bg-[#E6F4FF]/60 border border-glass-border text-[#64748B] text-xs font-code focus:border-[#4A90E2] outline-none" />
                  </div>
                </div>
                <div>
                  <label class="block text-[#64748B] mb-1 font-label">Campus Physical Address</label>
                  <input id="setAddress" type="text" value="${esc(settings.address || '')}" placeholder="Enter campus address" class="w-full px-3.5 py-2.5 rounded-md bg-[#E6F4FF]/60 border border-glass-border text-[#172B4D] text-xs focus:border-[#4A90E2] outline-none" />
                </div>
              </div>
            </div>
          </section>

          <!-- Section 2: Administrator Profile (Shown in Bottom-Left Sidebar) -->
          <section class="p-6 rounded-xl bg-white/75 border border-glass-border shadow-[0_4px_30px_rgba(74,144,226,0.08)] space-y-4">
            <div class="border-b border-glass-border pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="font-headline text-title-lg text-[#172B4D]">Administrator Profile &amp; Security</h2>
                <p class="text-xs text-[#64748B]/65">Controls the sidebar administrator profile and password security</p>
              </div>
              <button id="settingsChangeAdminPwdBtn" type="button" class="px-3.5 py-1.5 rounded-md bg-neon-purple/20 hover:bg-neon-purple/35 border border-[#4A90E2]/25 text-[#172B4D] text-xs font-label flex items-center gap-1.5 transition-colors">
                <span class="material-symbols-outlined text-[16px] text-neon-purple">lock_reset</span>
                <span>Change Admin Password</span>
              </button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label class="block text-[#64748B] mb-1 font-label">Admin Full Name</label>
                <input id="setAdminName" type="text" value="${esc(adminProfile.name || '')}" placeholder="Enter administrator name" class="w-full px-3.5 py-2.5 rounded-md bg-[#E6F4FF]/60 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
              </div>
              <div>
                <label class="block text-[#64748B] mb-1 font-label">Designation / Role</label>
                <input id="setAdminRole" type="text" value="${esc(adminProfile.designation || '')}" placeholder="e.g. Principal, HOD, Admin" class="w-full px-3.5 py-2.5 rounded-md bg-[#E6F4FF]/60 border border-glass-border text-[#172B4D] text-sm focus:border-[#4A90E2] outline-none" />
              </div>
              <div>
                <label class="block text-[#64748B] mb-1 font-label">Admin Email (Optional)</label>
                <input id="setAdminEmail" type="email" value="${esc(adminProfile.email || '')}" placeholder="admin@${esc(settings.domain || 'college.edu')}" class="w-full px-3.5 py-2.5 rounded-md bg-[#E6F4FF]/60 border border-glass-border text-[#172B4D] text-sm font-code focus:border-[#4A90E2] outline-none" />
              </div>
            </div>
          </section>

          <!-- Section 3: Departments (100% Admin-Controlled) -->
          <section class="p-6 rounded-xl bg-white/75 border border-glass-border shadow-[0_4px_30px_rgba(74,144,226,0.08)] space-y-5">
            <div class="border-b border-glass-border pb-3 flex items-center justify-between gap-2">
              <div>
                <h2 class="font-headline text-title-lg text-[#172B4D]">Departments (${departments.length})</h2>
                <p class="text-xs text-[#64748B]/65">All department dropdowns across Students, Teachers, Timetable, and Materials sync from here</p>
              </div>
              <button id="addDeptBtn" type="button" class="px-3.5 py-1.5 rounded bg-neon-purple/20 hover:bg-neon-purple/35 text-[#172B4D] border border-[#4A90E2]/25 text-xs flex items-center gap-1 shrink-0">
                <span class="material-symbols-outlined text-[16px]">add</span>
                <span>Add Department</span>
              </button>
            </div>

            ${departments.length === 0 ? `
              <div class="p-8 rounded-lg bg-[#E6F4FF]/60 border border-dashed border-glass-border text-center space-y-2">
                <p class="text-xs text-[#64748B]/65">No departments configured yet. Add your college's departments here.</p>
              </div>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${departments.map((d) => {
        const deptStudents = store.state.students.filter((s) => s.department === (d.shortName || d.name)).length;
        return `
                    <div class="p-4 rounded-lg bg-[#E6F4FF]/60 border border-glass-border hover:border-[#4A90E2]/40 transition-colors space-y-2">
                      <div class="flex items-start justify-between gap-2">
                        <div>
                          <span class="font-headline text-sm font-semibold text-[#172B4D] block">${esc(d.name)}</span>
                          <span class="font-code text-[11px] text-neon-purple">${esc(d.code)} ${d.shortName && d.shortName !== d.name ? `• ${esc(d.shortName)}` : ''}</span>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          <button type="button" data-edit-dept="${esc(d.id)}" title="Edit Department" class="p-1 rounded hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D]">
                            <span class="material-symbols-outlined text-[16px]">edit</span>
                          </button>
                          <button type="button" data-del-dept="${esc(d.id)}" title="Delete Department" class="p-1 rounded bg-error/10 hover:bg-error/25 text-error">
                            <span class="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </div>
                      <p class="text-xs text-[#64748B]/70">${d.hod ? `HOD: ${esc(d.hod)} • ` : ''}${deptStudents} ${deptStudents === 1 ? 'Student' : 'Students'}</p>
                      ${(d.courses || []).length > 0 ? `
                        <div class="pt-1 flex flex-wrap gap-1.5 text-[11px] font-code">
                          ${d.courses.map((c) => `<span class="px-2 py-0.5 rounded bg-[#F0F8FF] text-[#64748B]">${esc(c)}</span>`).join('')}
                        </div>
                      ` : ''}
                    </div>
                  `;
      }).join('')}
              </div>
            `}
          </section>

          <!-- Section 4: Academic Programs (100% Admin-Controlled) -->
          <section class="p-6 rounded-xl bg-white/75 border border-glass-border shadow-[0_4px_30px_rgba(74,144,226,0.08)] space-y-5">
            <div class="border-b border-glass-border pb-3 flex items-center justify-between gap-2">
              <div>
                <h2 class="font-headline text-title-lg text-[#172B4D]">Academic Programs (${programs.length})</h2>
                <p class="text-xs text-[#64748B]/65">Define undergraduate, postgraduate, or diploma programs offered by your institution</p>
              </div>
              <button id="addProgBtn" type="button" class="px-3.5 py-1.5 rounded bg-neon-purple/20 hover:bg-neon-purple/35 text-[#172B4D] border border-[#4A90E2]/25 text-xs flex items-center gap-1 shrink-0">
                <span class="material-symbols-outlined text-[16px]">add</span>
                <span>Add Program</span>
              </button>
            </div>

            ${programs.length === 0 ? `
              <div class="p-8 rounded-lg bg-[#E6F4FF]/60 border border-dashed border-glass-border text-center space-y-2">
                <p class="text-xs text-[#64748B]/65">No academic programs added yet. Click Add Program to define your degree programs.</p>
              </div>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${programs.map((p) => `
                  <div class="p-4 rounded-lg bg-[#E6F4FF]/60 border border-glass-border hover:border-[#4A90E2]/40 transition-colors space-y-1.5">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <span class="font-headline text-sm font-semibold text-[#172B4D] block">${esc(p.name)}</span>
                        <span class="font-code text-[11px] text-electric-violet">${esc(p.code)} • ${esc(p.level)} • ${esc(p.duration)}</span>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-edit-prog="${esc(p.id)}" title="Edit Program" class="p-1 rounded hover:bg-[#E6F4FF] text-[#64748B] hover:text-[#172B4D]">
                          <span class="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                        <button type="button" data-del-prog="${esc(p.id)}" title="Delete Program" class="p-1 rounded bg-error/10 hover:bg-error/25 text-error">
                          <span class="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                    ${p.department ? `<p class="text-xs text-[#64748B]/70">Department: ${esc(p.department)}</p>` : ''}
                  </div>
                `).join('')}
              </div>
            `}
          </section>

          <!-- Section 5: AI Classroom Policies (System-Critical — Toggle Only) -->
          <section class="p-6 rounded-xl bg-white/75 border border-glass-border shadow-[0_4px_30px_rgba(74,144,226,0.08)] space-y-4">
            <div class="border-b border-glass-border pb-3 flex items-center justify-between">
              <h2 class="font-headline text-title-lg text-[#172B4D]">AI Engine Policies</h2>
              <span class="px-2.5 py-0.5 rounded-full bg-success/20 text-success text-xs font-code">Engine ${esc(settings.aiEngineVersion)} Active</span>
            </div>
            <div class="space-y-3">
              <label class="p-3.5 rounded-lg bg-[#E6F4FF]/60 border border-glass-border flex items-center justify-between cursor-pointer">
                <div>
                  <span class="font-label text-sm text-[#172B4D] block">Auto-Generate Lecture Transcripts &amp; Notes</span>
                  <span class="text-xs text-[#64748B]/70 block">Enables automatic summary capture during live classes</span>
                </div>
                <input id="toggleTranscripts" type="checkbox" ${settings.autoTranscripts ? 'checked' : ''} class="w-5 h-5 rounded bg-[#E6F4FF] border-neon-purple text-neon-purple focus:ring-[#4A90E2]/30" />
              </label>
              <label class="p-3.5 rounded-lg bg-[#E6F4FF]/60 border border-glass-border flex items-center justify-between cursor-pointer">
                <div>
                  <span class="font-label text-sm text-[#172B4D] block">Student Scan &amp; Solve Mathematical Proof Engine</span>
                  <span class="text-xs text-[#64748B]/70 block">Enables or pauses step-by-step camera scans (e.g. during exams)</span>
                </div>
                <input id="toggleScanSolve" type="checkbox" ${settings.scanAndSolveEnabled ? 'checked' : ''} class="w-5 h-5 rounded bg-[#E6F4FF] border-neon-purple text-neon-purple focus:ring-[#4A90E2]/30" />
              </label>
            </div>
          </section>
        </main>
      </div>
    </div>
  `;

  bindAdminSidebarToggle(container);
  container.querySelector('#settingsChangeAdminPwdBtn')?.addEventListener('click', () => openChangeAdminPasswordModal());

  const logoInp = container.querySelector('#logoUploadInp');
  container.querySelector('#replaceLogoBtn').addEventListener('click', () => logoInp.click());
  logoInp.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await store.updateSettings({ logoDataUrl: reader.result });
      showToast('Official institution logo updated!', 'success');
    };
    reader.readAsDataURL(file);
  });

  container.querySelector('#removeLogoBtn')?.addEventListener('click', () => {
    confirmDelete({
      title: 'Remove Institution Logo',
      itemName: 'Official Crest / Logo',
      onConfirm: async () => {
        await store.updateSettings({ logoDataUrl: '' });
        showToast('Institution logo removed.', 'warning');
      },
    });
  });

  container.querySelector('#saveSettingsBtn').addEventListener('click', async () => {
    const btn = container.querySelector('#saveSettingsBtn');
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Saving Settings...';
    try {
      await store.updateSettings({
        collegeName: container.querySelector('#setCollegeName').value.trim(),
        collegeCode: container.querySelector('#setCollegeCode').value.trim(),
        domain: container.querySelector('#setDomain').value.trim(),
        address: container.querySelector('#setAddress').value.trim(),
        autoTranscripts: container.querySelector('#toggleTranscripts').checked,
        scanAndSolveEnabled: container.querySelector('#toggleScanSolve').checked,
      });
      await store.updateAdminProfile({
        name: container.querySelector('#setAdminName').value.trim() || 'Administrator',
        designation: container.querySelector('#setAdminRole').value.trim() || 'System Administrator',
        email: container.querySelector('#setAdminEmail').value.trim(),
      });
      showToast('All college settings & administrator profile saved permanently!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save settings', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  });

  container.querySelector('#toggleScanSolve').addEventListener('change', async (e) => {
    await store.updateSettings({ scanAndSolveEnabled: e.target.checked });
    showToast(e.target.checked ? 'Scan & Solve ENABLED' : 'Scan & Solve PAUSED', 'purple');
  });

  container.querySelector('#toggleTranscripts').addEventListener('change', async (e) => {
    await store.updateSettings({ autoTranscripts: e.target.checked });
    showToast(e.target.checked ? 'Live AI Transcription ENABLED' : 'Live AI Transcription PAUSED', 'purple');
  });

  container.querySelector('#addDeptBtn').addEventListener('click', () => openDepartmentModal());
  container.querySelector('#addProgBtn').addEventListener('click', () => openProgramModal());

  container.querySelectorAll('[data-edit-dept]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = departments.find((x) => x.id === btn.dataset.editDept);
      if (target) openDepartmentModal(target);
    });
  });

  container.querySelectorAll('[data-del-dept]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = departments.find((x) => x.id === btn.dataset.delDept);
      if (!target) return;
      confirmDelete({
        title: 'Delete Department',
        itemName: `${target.name} (${target.code})`,
        detail: 'Existing student and teacher records will remain intact.',
        onConfirm: async () => {
          await store.deleteDepartment(target.id);
          showToast('Department deleted and dropdowns updated.', 'warning');
        },
      });
    });
  });

  container.querySelectorAll('[data-edit-prog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = programs.find((x) => x.id === btn.dataset.editProg);
      if (target) openProgramModal(target);
    });
  });

  container.querySelectorAll('[data-del-prog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = programs.find((x) => x.id === btn.dataset.delProg);
      if (!target) return;
      confirmDelete({
        title: 'Delete Academic Program',
        itemName: `${target.name} (${target.code})`,
        onConfirm: async () => {
          await store.deleteProgram(target.id);
          showToast('Academic program deleted.', 'warning');
        },
      });
    });
  });
}
