import { store } from './store.js';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'purple') {
  const host = document.getElementById('toast-host');
  if (!host) return;
  const styles = {
    purple: 'border-[#4A90E2]/40 bg-white/90 text-[#172B4D] shadow-[0_0_24px_rgba(74,144,226,0.2)]',
    blue: 'border-[#4A90E2]/40 bg-white/90 text-[#172B4D] shadow-[0_0_24px_rgba(74,144,226,0.2)]',
    success: 'border-success/60 bg-emerald-50/90 text-emerald-700 shadow-[0_0_24px_rgba(34,197,94,0.2)]',
    warning: 'border-amber-500/60 bg-amber-50/90 text-amber-700 shadow-[0_0_24px_rgba(245,158,11,0.2)]',
    error: 'border-error/60 bg-rose-50/90 text-rose-700 shadow-[0_0_24px_rgba(239,68,68,0.2)]',
  };
  const icons = {
    purple: 'auto_awesome',
    success: 'check_circle',
    warning: 'warning',
    error: 'error',
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto animate-enter flex items-center gap-2.5 px-4 py-3 rounded-xl border backdrop-blur-xl text-xs font-label ${styles[type] || styles.purple}`;
  el.innerHTML = `
    <span class="material-symbols-outlined text-[18px] ${type === 'success' ? 'text-success' : type === 'warning' ? 'text-amber-400' : type === 'error' ? 'text-error' : 'text-neon-purple'}">${icons[type] || 'auto_awesome'}</span>
    <span class="leading-snug">${esc(message)}</span>
  `;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'all 180ms ease-out';
    setTimeout(() => el.remove(), 200);
  }, 3400);
}
if (typeof window !== 'undefined') {
  window.showToast = showToast;
}

export function init3DTilt(root = document) {
  if (typeof window === 'undefined' || !root) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;
  if (reduced || !finePointer) return;

  root.querySelectorAll('.card-3d').forEach((card) => {
    if (card.dataset.tiltBound === '1') return;
    card.dataset.tiltBound = '1';
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      const maxDeg = 4;
      card.style.setProperty('--rx', `${(-y * maxDeg).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${(x * maxDeg).toFixed(2)}deg`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

export function openModal(html, onBindOrOpts = null, maxWidthOrBind = 'max-w-2xl') {
  const host = document.getElementById('modal-host');
  if (!host) return;
  let onBind = typeof onBindOrOpts === 'function' ? onBindOrOpts : null;
  let maxWidthClass = typeof maxWidthOrBind === 'string' ? maxWidthOrBind : 'max-w-2xl';
  if (onBindOrOpts && typeof onBindOrOpts === 'object' && onBindOrOpts.maxWidth) {
    maxWidthClass = onBindOrOpts.maxWidth;
  }
  if (!onBind && typeof maxWidthOrBind === 'function') {
    onBind = maxWidthOrBind;
  }
  host.innerHTML = `
    <div id="activeModalBackdrop" class="modal-backdrop-enter fixed inset-0 z-[60] bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div id="activeModalPanel" class="modal-panel-enter w-full ${maxWidthClass} my-auto">${html}</div>
    </div>
  `;
  const backdrop = document.getElementById('activeModalBackdrop');
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  host.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal());
  });
  if (typeof onBind === 'function') onBind(host);
}

export function closeModal() {
  const host = document.getElementById('modal-host');
  if (!host) return;
  const backdrop = document.getElementById('activeModalBackdrop');
  const panel = document.getElementById('activeModalPanel');
  if (!backdrop || !panel) {
    host.innerHTML = '';
    return;
  }
  backdrop.classList.remove('modal-backdrop-enter');
  backdrop.classList.add('modal-backdrop-exit');
  panel.classList.remove('modal-panel-enter');
  panel.classList.add('modal-panel-exit');
  setTimeout(() => {
    if (document.getElementById('activeModalBackdrop') === backdrop) {
      host.innerHTML = '';
    }
  }, 145);
}

/**
 * Global Delete Confirmation Dialog
 * Never deletes a record without explicit Cancel / Confirm Delete confirmation.
 */
export function confirmDelete({ title = 'Confirm Deletion', itemName = '', detail = '', onConfirm }) {
  openModal(`
    <div class="rounded-2xl bg-white/92 border border-error/50 shadow-[0_0_50px_rgba(244,63,94,0.28)] overflow-hidden">
      <div class="px-6 py-4 border-b border-error/25 bg-error/10 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-error/20 border border-error/40 text-error flex items-center justify-center">
            <span class="material-symbols-outlined text-[22px]">delete_forever</span>
          </div>
          <h3 class="font-headline text-title-lg text-[#172B4D]">${esc(title)}</h3>
        </div>
        <button type="button" data-close-modal class="text-rose-500 hover:text-[#172B4D]">
          <span class="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>
      <div class="p-6 space-y-3">
        <p class="text-sm font-label text-[#172B4D]">Are you sure you want to delete this item?</p>
        ${itemName ? `
          <div class="p-3 rounded-lg bg-white/85 border border-glass-border text-xs font-code text-[#64748B] break-all">
            ${esc(itemName)}
          </div>
        ` : ''}
        ${detail ? `<p class="text-xs text-[#64748B]/70">${esc(detail)}</p>` : ''}
        <p class="text-[11px] text-rose-500">This action will permanently remove the selected record and update all connected views.</p>
      </div>
      <div class="px-6 py-4 border-t border-glass-border bg-[#F0F8FF] flex items-center justify-end gap-3">
        <button type="button" data-close-modal class="px-4 py-2 rounded-md bg-[#F0F8FF] hover:bg-[#E6F4FF] border border-glass-border text-[#64748B] hover:text-[#172B4D] text-xs font-label transition-colors">
          Cancel
        </button>
        <button id="confirmDeleteActionBtn" type="button" class="px-5 py-2 rounded-md bg-error hover:bg-rose-500 text-white text-xs font-label shadow-[0_0_18px_rgba(244,63,94,0.4)] flex items-center gap-1.5 transition-all active:scale-95">
          <span class="material-symbols-outlined text-[16px]">delete</span>
          <span>Confirm Delete</span>
        </button>
      </div>
    </div>
  `, (host) => {
    host.querySelector('#confirmDeleteActionBtn')?.addEventListener('click', async () => {
      closeModal();
      if (typeof onConfirm === 'function') {
        await onConfirm();
      }
    });
  }, 'max-w-md');
}

export function renderSyncPill() {
  const rev = store.state.revision || 1;
  const isRealtime = store.syncMode === 'supabase-realtime';
  const connected = store.serverConnected;
  const label = isRealtime ? 'SUPABASE REALTIME' : (connected ? 'LIVE SERVER' : 'LIVE SYNC');
  const title = isRealtime
    ? 'Connected to Supabase PostgreSQL Real-Time Cloud'
    : (connected ? 'Connected to Live Server' : 'Real-Time Cross-Tab Local Sync Active');
  return `
    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200/90 font-code text-[10px] text-slate-600" title="${title}">
      <span class="w-1.5 h-1.5 rounded-full ${isRealtime ? 'bg-emerald-500 animate-pulse' : (connected ? 'bg-emerald-500 animate-pulse' : 'bg-[#2563EB] animate-pulse')}"></span>
      ${label} • r${rev}
    </span>
  `;
}

export function renderStudentBottomNav(activeRoute) {
  const item = (route, icon, label) => {
    const isActive = activeRoute === route;
    if (isActive) {
      return `
        <a href="#${route}" class="btn-3d flex flex-col items-center gap-0.5 py-1 rounded-xl bg-gradient-to-r from-[#2563EB]/10 to-[#7C3AED]/10 text-[#4F46E5]">
          <span class="material-symbols-outlined text-[22px]">${icon}</span>
          <span class="text-[11px] font-label font-semibold">${label}</span>
        </a>
      `;
    }
    return `
      <a href="#${route}" class="btn-3d flex flex-col items-center gap-0.5 py-1 rounded-xl text-slate-500 hover:text-[#1E1B4B] hover:bg-indigo-50/60 transition-colors">
        <span class="material-symbols-outlined text-[22px]">${icon}</span>
        <span class="text-[11px] font-label">${label}</span>
      </a>
    `;
  };

  return `
    <nav class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[960px] z-50 px-3 pb-2 pointer-events-none">
      <div class="pointer-events-auto max-w-md mx-auto bg-white/95 backdrop-blur-xl border border-indigo-100 rounded-2xl px-3 py-2 shadow-[0_10px_30px_-8px_rgba(79,70,229,0.2)]">
        <div class="grid grid-cols-5 gap-1 items-center text-center">
          ${item('student/home', 'home', 'Home')}
          ${item('student/ai', 'auto_awesome', 'AI Hub')}
          ${item('student/vault', 'menu_book', 'Vault')}
          ${item('student/assignments', 'campaign', 'Notices')}
          ${item('student/profile', 'person', 'Profile')}
        </div>
      </div>
    </nav>
  `;
}

export function renderAdminSidebar(activeRoute) {
  const s = store.state;
  const sess = store.getAdminSession();
  const isStaffOnly = sess?.role === 'teacher';
  const studentCount = s.students.length;
  const teacherCount = s.teachers.length;
  const resourceCount = s.materials.length + s.notices.length + s.assignments.length;
  const timetableCount = s.timetable.length + s.events.length + (s.timetableImage ? 1 : 0);
  const adminProfile = isStaffOnly
    ? { name: sess?.name || 'Faculty Staff', designation: sess?.designation || 'Faculty', initials: (sess?.name || 'ST').slice(0, 2).toUpperCase() }
    : (s.settings.adminProfile || { name: 'Administrator', designation: 'System Administrator', initials: 'AD' });

  const navLink = (route, icon, label, badge = null) => {
    const active = activeRoute === route;
    return `
      <a href="#${route}" data-admin-nav class="btn-3d relative flex items-center justify-between px-3 py-2.5 rounded-lg transition-all text-sm font-label ${
        active
          ? 'bg-[#EFF6FF] text-[#1E3A8A] font-semibold border border-[#BFDBFE] shadow-sm'
          : 'hover:bg-slate-100/80 text-slate-600 hover:text-[#0F172A] border border-transparent'
      }">
        ${active ? '<span class="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#2563EB]"></span>' : ''}
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined ${active ? 'text-[#2563EB]' : 'text-slate-400'} text-[20px]">${icon}</span>
          <span>${label}</span>
        </div>
        ${badge !== null ? `<span class="font-code text-[11px] px-2 py-0.5 rounded-full ${active ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600 border border-slate-200'}">${badge}</span>` : ''}
      </a>
    `;
  };

  return `
    <!-- Mobile Drawer Backdrop -->
    <div id="adminSidebarBackdrop" class="hidden fixed inset-0 z-40 bg-[#0F172A]/35 backdrop-blur-sm lg:hidden"></div>

    <aside id="adminSidebarEl" class="admin-sidebar fixed lg:sticky top-0 left-0 z-50 lg:z-30 w-64 shrink-0 h-screen flex flex-col justify-between p-4 overflow-y-auto transform -translate-x-full lg:translate-x-0 transition-transform duration-200">
      <div class="space-y-6">
        <div class="flex items-center justify-between px-1.5 py-1">
          <a href="#admin/dashboard" class="flex items-center gap-3 group">
            <div class="w-10 h-10 rounded-xl bg-[#0F172A] flex items-center justify-center text-white shadow-sm overflow-hidden shrink-0">
              ${s.settings.logoDataUrl
                ? `<img src="${esc(s.settings.logoDataUrl)}" class="w-full h-full object-cover" alt="Logo" />`
                : `<span class="material-symbols-outlined text-[22px]">school</span>`}
            </div>
            <div>
              <span class="font-headline text-base font-bold text-[#0F172A] tracking-tight block leading-tight">Live AI</span>
              <span class="font-code text-[10px] text-[#2563EB] font-semibold uppercase tracking-wider block">Classroom Pro</span>
            </div>
          </a>
          <button id="closeMobileSidebarBtn" type="button" class="lg:hidden text-slate-400 hover:text-[#0F172A] p-1 rounded-md">
            <span class="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <nav class="space-y-1">
          ${isStaffOnly ? `
            <div class="px-2 pb-1 text-[10px] font-code font-semibold uppercase text-slate-400 tracking-wider">Staff Portal</div>
            ${navLink('staff/dashboard', 'monitoring', 'Staff Academic Portal')}
            ${navLink('teacher/ai', 'psychology', 'Teacher AI Hub')}
          ` : `
            <div class="px-2 pb-1 text-[10px] font-code font-semibold uppercase text-slate-400 tracking-wider">Main Management</div>
            ${navLink('admin/dashboard', 'dashboard', 'Overview')}
            ${navLink('admin/analytics', 'monitoring', 'Academic Analytics')}
            ${navLink('admin/students', 'group', 'Manage Students', studentCount.toLocaleString())}
            ${navLink('admin/teachers', 'co_present', 'Manage Teachers', teacherCount.toLocaleString())}
            ${navLink('admin/timetable', 'calendar_month', 'Timetable & Events', timetableCount.toLocaleString())}

            <div class="pt-4 px-2 pb-1 text-[10px] font-code font-semibold uppercase text-slate-400 tracking-wider">Academic Resources</div>
            ${navLink('admin/resources', 'cloud_upload', 'Materials & Notices', resourceCount.toLocaleString())}
            ${navLink('admin/ai', 'auto_awesome', 'Admin AI Hub')}
            ${navLink('teacher/ai', 'psychology', 'Teacher AI Hub')}

            <div class="pt-4 px-2 pb-1 text-[10px] font-code font-semibold uppercase text-slate-400 tracking-wider">System Settings</div>
            ${navLink('admin/settings', 'tune', 'College Settings')}
          `}
        </nav>
      </div>

      <div class="pt-4 border-t border-slate-200 space-y-2.5">
        <div class="flex items-center justify-center">${renderSyncPill()}</div>
        <div class="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200 gap-2">
          <a href="#admin/settings" class="flex items-center gap-2.5 min-w-0 flex-1 group" title="Configure Admin Profile in College Settings">
            <div class="w-9 h-9 rounded-full bg-[#0F172A] flex items-center justify-center text-white text-xs font-bold font-headline shrink-0">
              ${esc(adminProfile.initials || 'AD')}
            </div>
            <div class="min-w-0">
              <span class="font-label text-sm text-[#0F172A] font-medium block leading-tight truncate group-hover:text-[#2563EB] transition-colors">${esc(adminProfile.name || 'Administrator')}</span>
              <span class="font-code text-[11px] text-slate-500 block truncate">${esc(adminProfile.designation || 'System Administrator')}</span>
            </div>
          </a>
          <a href="#student/home" title="Switch to Student App View" class="btn-3d text-slate-500 hover:text-[#2563EB] p-1.5 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 transition-colors shrink-0">
            <span class="material-symbols-outlined text-[18px]">smartphone</span>
          </a>
        </div>
        <button id="adminLogoutBtn" type="button" class="btn-3d w-full py-2 px-2 rounded-lg text-[11px] font-code text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200 hover:border-rose-600 flex items-center justify-center gap-1.5 transition-colors">
          <span class="material-symbols-outlined text-[14px]">logout</span> Sign Out Admin
        </button>
      </div>
    </aside>
  `;
}

export function renderMobileMenuButton() {
  return `
    <button id="openMobileSidebarBtn" type="button" aria-label="Open navigation menu" class="btn-3d lg:hidden w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-[#0F172A] shadow-xs shrink-0">
      <span class="material-symbols-outlined text-[20px]">menu</span>
    </button>
  `;
}

export function bindAdminSidebarToggle(container) {
  const sidebar = container.querySelector('#adminSidebarEl');
  const backdrop = container.querySelector('#adminSidebarBackdrop');
  const openBtn = container.querySelector('#openMobileSidebarBtn');
  const closeBtn = container.querySelector('#closeMobileSidebarBtn');
  const logoutBtn = container.querySelector('#adminLogoutBtn');

  logoutBtn?.addEventListener('click', async () => {
    await store.logoutAdmin();
    showToast('Signed out of Administrator Console.', 'purple');
    window.location.hash = '#admin/login';
  });

  if (!sidebar || !backdrop) return;

  const open = () => {
    sidebar.classList.remove('-translate-x-full');
    backdrop.classList.remove('hidden');
  };
  const close = () => {
    sidebar.classList.add('-translate-x-full');
    backdrop.classList.add('hidden');
  };

  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  backdrop.addEventListener('click', close);
  sidebar.querySelectorAll('[data-admin-nav]').forEach((a) => a.addEventListener('click', close));
}

export function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadDataUrl(filename, dataUrl) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function downloadFromUrl(url, filename) {
  if (!url) return false;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Fetch failed');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    return true;
  } catch {
    // If cross-origin fetch fails (CORS), proxy through backend download endpoint for native attachment
    if (!url.startsWith('/api/download')) {
      const proxyUrl = `/api/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename || 'download')}`;
      const a = document.createElement('a');
      a.href = proxyUrl;
      a.download = filename || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }
}

// ---------- Smart Deadline Countdown Helper (IST) ----------
function parseTimeTo24h(timeStr = '23:59') {
  const raw = String(timeStr || '').trim();
  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = ampmMatch[2];
    const ap = ampmMatch[3].toUpperCase();
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
  return '23:59';
}

export function getDeadlineDetails(item = {}, type = 'assignment') {
  let target = null;
  if (item.dueAt && !Number.isNaN(Date.parse(item.dueAt))) {
    target = new Date(item.dueAt);
  } else {
    const rawDate = type === 'exam'
      ? (item.date || '')
      : (item.dueDate || (/^\d{4}-\d{2}-\d{2}/.test(item.dueLabel || '') ? String(item.dueLabel).slice(0, 10) : ''));
    if (rawDate) {
      const time24 = parseTimeTo24h(type === 'exam' ? (item.time || '09:30') : (item.dueTime || '23:59'));
      const parsed = new Date(`${rawDate}T${time24}:00+05:30`);
      if (!Number.isNaN(parsed.getTime())) target = parsed;
    }
  }

  if (!target) {
    return {
      hasDate: false,
      isOverdue: false,
      isToday: false,
      remainingText: item.dueLabel || 'Open',
      statusText: item.status === 'Graded' ? 'Completed' : 'Open',
      badgeTone: 'bg-slate-100 text-slate-600 border-slate-200',
      formattedDate: item.dueLabel || 'No date set',
      formattedTime: '',
      diffMs: Infinity,
    };
  }

  const diffMs = target.getTime() - Date.now();
  const isOverdue = diffMs < 0;
  const absMs = Math.abs(diffMs);
  const totalHours = Math.floor(absMs / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const mins = Math.floor((absMs % 3600000) / 60000);

  const formattedDate = target.toLocaleDateString('en-US', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = target.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }) + ' IST';

  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const targetIST = target.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const isToday = !isOverdue && todayIST === targetIST;

  let remainingText = '';
  if (isOverdue) {
    remainingText = days > 0 ? `Overdue by ${days}d ${hours}h` : `Overdue by ${hours}h ${mins}m`;
  } else if (days > 0) {
    remainingText = `${days} Day${days > 1 ? 's' : ''} ${hours} Hour${hours !== 1 ? 's' : ''}`;
  } else if (hours > 0) {
    remainingText = `${hours} Hour${hours !== 1 ? 's' : ''} ${mins} Min${mins !== 1 ? 's' : ''}`;
  } else {
    remainingText = `${Math.max(1, mins)} Min${mins !== 1 ? 's' : ''}`;
  }

  let statusText = 'Upcoming';
  let badgeTone = 'bg-blue-100 text-blue-700 border-blue-200';
  if (item.status === 'Graded' || item.status === 'Completed') {
    statusText = 'Completed';
    badgeTone = 'bg-emerald-100 text-emerald-700 border-emerald-200';
  } else if (isOverdue) {
    statusText = 'Overdue';
    badgeTone = 'bg-rose-100 text-rose-700 border-rose-200';
  } else if (isToday || totalHours <= 24) {
    statusText = isToday ? 'Due Today' : 'Due Soon';
    badgeTone = 'bg-amber-100 text-amber-800 border-amber-200';
  }

  return {
    hasDate: true,
    targetMs: target.getTime(),
    diffMs,
    isOverdue,
    isToday,
    days,
    hours,
    mins,
    remainingText,
    statusText,
    badgeTone,
    formattedDate,
    formattedTime,
  };
}

export function getDeadlineBadge(dateStr, timeStr = '23:59') {
  const details = getDeadlineDetails({ dueDate: dateStr, dueTime: timeStr }, 'assignment');
  if (!details.hasDate) return null;
  const label = details.isOverdue
    ? 'Overdue'
    : details.days > 0
      ? `In ${details.days}d ${details.hours}h`
      : `Due in ${Math.max(1, details.hours)}h`;
  return { label, tone: details.badgeTone, priority: details.isOverdue ? 'urgent' : 'normal' };
}

// ---------- Web Push & Android Notification Helpers ----------
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getPushStatus(token = '') {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return { supported: false, permission: 'unsupported', subscribed: false, serverDeviceCount: 0 };
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    let serverSubscribed = Boolean(sub);
    let serverDeviceCount = 0;
    if (token) {
      try {
        const res = await fetch(`/api/push/status?_t=${Date.now()}`, {
          headers: { 'X-Auth-Token': token },
          cache: 'no-store',
        });
        const st = await res.json().catch(() => ({}));
        if (res.ok && st.ok) {
          serverDeviceCount = Number(st.deviceCount || 0);
          const endpoints = Array.isArray(st.endpoints) ? st.endpoints : [];
          serverSubscribed = Boolean(sub && endpoints.includes(sub.endpoint));
        }
      } catch {}
    }
    return {
      supported: true,
      permission: Notification.permission,
      subscribed: Boolean(sub && serverSubscribed),
      browserSubscribed: Boolean(sub),
      serverDeviceCount,
      endpoint: sub?.endpoint || '',
    };
  } catch {
    return { supported: true, permission: Notification.permission, subscribed: false, serverDeviceCount: 0 };
  }
}

export async function enableWebPushNotifications(token) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    showToast('Push notifications are not supported on this browser.', 'error');
    return { ok: false, error: 'Unsupported browser' };
  }
  const cfgRes = await fetch('/api/config');
  const cfg = await cfgRes.json().catch(() => ({}));
  if (!cfg.pushEnabled || !cfg.vapidPublicKey) {
    showToast('Push server keys (VAPID) are not configured on Vercel yet.', 'warning');
    return { ok: false, error: 'VAPID not configured' };
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    showToast('Notification permission denied in browser settings.', 'warning');
    return { ok: false, error: 'Permission denied' };
  }
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(cfg.vapidPublicKey),
    });
  }
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token || '' },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    showToast(data.error || 'Failed to register push subscription.', 'error');
    return { ok: false, error: data.error };
  }
  showToast('Browser & Android push notifications enabled!', 'success');
  return { ok: true, subscription: sub };
}

export async function disableWebPushNotifications(token) {
  if (!('serviceWorker' in navigator)) return { ok: false };
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  const endpoint = sub?.endpoint || '';
  if (sub) await sub.unsubscribe().catch(() => {});
  await fetch('/api/push/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token || '' },
    body: JSON.stringify({ endpoint }),
  }).catch(() => {});
  showToast('Push notifications disabled for this device.', 'info');
  return { ok: true };
}

export async function sendTestWebPush(token) {
  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token || '' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || !data.sent) {
    showToast(data.error || 'No registered devices received the test push.', 'error');
    return data;
  }
  showToast(`Test notification sent to ${data.sent} device(s)!`, 'success');
  return data;
}

// ---------- In-App Notification Bell & Drawer ----------
export async function fetchNotifications(token) {
  if (!token) return { ok: false, unreadCount: 0, notifications: [] };
  try {
    const res = await fetch('/api/notifications', {
      headers: { 'X-Auth-Token': token },
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? data : { ok: false, unreadCount: 0, notifications: [] };
  } catch {
    return { ok: false, unreadCount: 0, notifications: [] };
  }
}

export async function openNotificationsDrawer(token, onUnreadChange) {
  const data = await fetchNotifications(token);
  const items = data.notifications || [];

  const rowsHtml = items.length
    ? items.map((n) => {
        const iconMap = {
          exam: 'quiz',
          assignment: 'assignment_late',
          notice: 'campaign',
          system: 'notifications_active',
        };
        const toneMap = {
          exam: 'bg-purple-50 text-purple-600',
          assignment: 'bg-amber-50 text-amber-600',
          notice: 'bg-blue-50 text-blue-600',
          system: 'bg-emerald-50 text-emerald-600',
        };
        const icon = iconMap[n.type] || 'notifications';
        const tone = toneMap[n.type] || 'bg-slate-100 text-slate-600';
        return `
          <div class="p-3.5 rounded-xl border ${n.read ? 'border-slate-100 bg-white' : 'border-blue-200 bg-blue-50/40'} flex items-start gap-3">
            <div class="w-9 h-9 rounded-lg ${tone} flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[18px]">${icon}</span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <p class="text-[13px] font-bold text-[#0F172A] truncate">${esc(n.title || 'Notification')}</p>
                ${!n.read ? '<span class="w-2 h-2 rounded-full bg-[#2563EB] shrink-0"></span>' : ''}
              </div>
              <p class="text-xs text-[#475569] mt-0.5 leading-relaxed">${esc(n.body || '')}</p>
              <div class="flex items-center justify-between mt-2">
                <span class="text-[10px] font-mono text-[#94A3B8]">${n.createdAt ? new Date(n.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : ''}</span>
                ${n.url ? `<a href="${esc(n.url)}" class="text-[11px] font-semibold text-[#2563EB] hover:underline" data-notif-link>Open</a>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('')
    : '<div class="py-10 text-center text-sm text-[#64748B]">No notifications yet. Exams, assignments, and notices appear here.</div>';

  openModal(`
    <div class="p-5 sm:p-6">
      <div class="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <span class="material-symbols-outlined text-[20px]">notifications</span>
          </div>
          <div>
            <h3 class="font-display font-bold text-base text-[#0F172A]">Notifications</h3>
            <p class="text-[11px] text-[#64748B]">${data.unreadCount || 0} unread alert(s)</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          ${items.length ? '<button id="markAllReadBtn" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#0F172A]">Mark all read</button>' : ''}
          <button id="closeNotifModalBtn" class="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500">
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      </div>
      <div class="mt-4 space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
        ${rowsHtml}
      </div>
    </div>
  `, { maxWidth: 'max-w-lg' });

  document.getElementById('closeNotifModalBtn')?.addEventListener('click', closeModal);
  document.querySelectorAll('[data-notif-link]').forEach((a) => {
    a.addEventListener('click', () => closeModal());
  });
  document.getElementById('markAllReadBtn')?.addEventListener('click', async () => {
    const ids = items.map((i) => i.id).filter(Boolean);
    if (!ids.length) return;
    await fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
      body: JSON.stringify({ ids }),
    }).catch(() => {});
    if (typeof onUnreadChange === 'function') onUnreadChange(0);
    closeModal();
    showToast('All notifications marked as read.', 'success');
  });
}
