import { store } from './store.js';
import { esc, showToast, renderSyncPill } from './ui.js';

function bindPasswordToggle(btn, input) {
  if (!btn || !input) return;
  btn.addEventListener('click', () => {
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    const icon = btn.querySelector('.material-symbols-outlined');
    if (icon) icon.textContent = isHidden ? 'visibility_off' : 'visibility';
    btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    btn.setAttribute('aria-pressed', String(isHidden));
  });
}

/* =========================================================================
   ANIMATED WELCOME SCREEN (#welcome)
   ========================================================================= */
export function renderWelcomeView(container) {
  const { settings } = store.state;
  container.innerHTML = `
    <div class="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#312E81] text-white flex flex-col items-center justify-center p-6">
      <!-- Ambient Animated Background Elements -->
      <div class="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#2563EB]/25 blur-3xl welcome-orb"></div>
      <div class="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#7C3AED]/25 blur-3xl welcome-orb" style="animation-delay: 2.5s;"></div>

      <div class="relative z-10 max-w-md w-full text-center space-y-6">
        <!-- STEP 1: LOGO INTRO -->
        <div class="relative inline-flex items-center justify-center mx-auto welcome-logo-reveal">
          <div class="absolute inset-0 rounded-3xl bg-gradient-to-tr from-[#2563EB] to-[#7C3AED] blur-xl welcome-glow"></div>
          <div class="relative w-24 h-24 rounded-3xl bg-gradient-to-tr from-[#2563EB] via-[#4F46E5] to-[#7C3AED] p-[3px] shadow-2xl">
            <div class="w-full h-full rounded-[21px] bg-white flex items-center justify-center overflow-hidden">
              ${settings.logoDataUrl
                ? `<img src="${esc(settings.logoDataUrl)}" class="w-full h-full object-cover" alt="Live AI Classroom Logo" />`
                : `<span class="material-symbols-outlined text-[46px] text-[#4F46E5]">school</span>`}
            </div>
          </div>
        </div>

        <div class="space-y-2 welcome-text-rise">
          <p class="font-code text-[11px] tracking-[0.28em] uppercase text-blue-200 font-semibold">LIVE AI CLASSROOM</p>
          <h1 class="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-white">Your Smart Campus. One Connected Classroom.</h1>
        </div>

        <!-- STEP 2: CONTINUE SCREEN -->
        <div id="welcomeContinueCard" class="rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 p-6 space-y-4 shadow-2xl welcome-text-rise-delay">
          <div class="space-y-1">
            <h2 class="font-headline text-lg font-bold text-white">Welcome to Live AI Classroom</h2>
            <p class="text-xs text-blue-100/85">Your learning experience, simplified.</p>
          </div>
          <button id="welcomeContinueBtn" type="button" class="btn-3d w-full py-3 rounded-xl bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] hover:brightness-110 text-white font-label font-semibold text-sm shadow-lg flex items-center justify-center gap-2 transition-all">
            <span>Continue</span>
            <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
          </button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#welcomeContinueBtn')?.addEventListener('click', () => {
    try { localStorage.setItem('live_ai_welcome_seen', '1'); } catch {}
    window.location.hash = '#auth';
  });
}

/* =========================================================================
   STUDENT LOGIN & REGISTRATION (#auth)
   ========================================================================= */
export function renderAuthView(container) {
  const { settings } = store.state;
  const departments = settings.departments || [];
  const programs = settings.programs || [];
  const domain = settings.domain || 'college.edu';

  container.innerHTML = `
    <div class="theme-student ios-auth-shell min-h-screen">
      <div class="student-shell-narrow ios-auth-enter flex flex-col justify-between p-5 sm:p-6 min-h-screen">
        <!-- Top Brand Header -->
        <header class="pt-6 pb-2 text-center space-y-3">
          <div class="flex justify-center mb-1">${renderSyncPill()}</div>
          <div class="ios-logo-enter inline-flex items-center justify-center w-16 h-16 rounded-[20px] bg-gradient-to-tr from-[#2563EB] via-[#4F46E5] to-[#7C3AED] p-[2.5px] shadow-[0_12px_28px_-8px_rgba(79,70,229,0.35)] mx-auto">
            <div class="w-full h-full rounded-[17.5px] bg-white flex items-center justify-center overflow-hidden">
              ${settings.logoDataUrl
                ? `<img src="${esc(settings.logoDataUrl)}" class="w-full h-full object-cover" alt="Crest" />`
                : `<span class="material-symbols-outlined text-[32px] text-[#4F46E5]">school</span>`}
            </div>
          </div>

          <div>
            <h1 class="text-2xl font-bold text-[#1E1B4B] tracking-tight">${esc(settings.shortName || 'Live AI Classroom')}</h1>
            <p class="text-slate-500 text-xs font-medium mt-1">${esc(settings.collegeName || 'Academic Learning Portal')}</p>
          </div>

          <!-- Segmented Tab -->
          <div class="ios-segmented p-1.5 flex max-w-xs mx-auto mt-4 gap-1">
            <button id="loginTabBtn" type="button" class="ios-segmented-btn flex-1 py-2.5 bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white text-xs font-semibold shadow-sm">
              Student Sign In
            </button>
            <button id="registerTabBtn" type="button" class="ios-segmented-btn flex-1 py-2.5 text-slate-500 hover:text-[#1E1B4B] text-xs font-medium">
              New Registration
            </button>
          </div>
        </header>

        <!-- Main Form Container -->
        <main class="my-auto py-4">
          <!-- STUDENT LOGIN PANEL -->
          <div id="loginPanel" class="ios-card ios-panel-enter p-6 sm:p-7 space-y-5">
            <div class="border-b border-slate-100 pb-3.5 flex items-center justify-between">
              <div>
                <h2 class="text-lg font-bold text-[#1E1B4B] tracking-tight">Student Access</h2>
                <p class="text-slate-500 text-xs mt-0.5">Sign in with your registered credentials</p>
              </div>
              <span class="w-10 h-10 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
                <span class="material-symbols-outlined text-[20px] ios-lock-icon">lock</span>
              </span>
            </div>

            <div id="studentLoginError" role="alert" class="hidden p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
              <span class="material-symbols-outlined text-[16px] text-rose-600 shrink-0">error</span>
              <span id="studentLoginErrorText"></span>
            </div>

            <form id="studentLoginForm" novalidate class="space-y-4">
              <div>
                <label for="loginIdentifier" class="block text-xs font-semibold text-slate-600 mb-1.5">Register No., Email, or Full Name</label>
                <div class="relative flex items-center">
                  <span class="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">badge</span>
                  <input id="loginIdentifier" type="text" autocomplete="username" placeholder="Enter register no., email, or name" class="ios-input w-full pl-10 pr-4 py-3 text-sm" />
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label for="loginPassword" class="block text-xs font-semibold text-slate-600">Password</label>
                  <button id="forgotPwdBtn" type="button" class="text-xs font-semibold text-[#4F46E5] hover:underline">Forgot?</button>
                </div>
                <div class="relative flex items-center">
                  <span class="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">key</span>
                  <input id="loginPassword" type="password" autocomplete="current-password" placeholder="Enter password" class="ios-input w-full pl-10 pr-12 py-3 text-sm" />
                  <button id="togglePwdBtn" type="button" aria-label="Show password" aria-pressed="false" class="absolute right-2 w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-[#1E1B4B] hover:bg-slate-100 transition-colors touch-manipulation">
                    <span class="material-symbols-outlined text-[20px]">visibility</span>
                  </button>
                </div>
              </div>

              <button id="studentLoginSubmitBtn" type="submit" class="ios-btn w-full py-3.5 bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] text-white font-semibold text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed">
                <span id="studentLoginBtnIcon" class="material-symbols-outlined text-[18px]">login</span>
                <span id="studentLoginBtnText">Sign In to Student Portal</span>
              </button>
            </form>

            <div class="pt-3.5 border-t border-slate-100 text-center">
              <a href="#admin/login" class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563EB] transition-colors">
                <span class="material-symbols-outlined text-[15px] text-[#2563EB]">admin_panel_settings</span>
                <span>Administrator Login →</span>
              </a>
            </div>
          </div>

          <!-- STUDENT REGISTER PANEL -->
          <div id="registerPanel" class="hidden ios-card ios-panel-enter p-6 sm:p-7 space-y-4">
            <div class="border-b border-slate-100 pb-3.5 flex items-center justify-between">
              <div>
                <h2 class="text-lg font-bold text-[#1E1B4B] tracking-tight">Student Registration</h2>
                <p class="text-slate-500 text-xs mt-0.5">Create your student account</p>
              </div>
              <span class="w-10 h-10 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
                <span class="material-symbols-outlined text-[20px]">how_to_reg</span>
              </span>
            </div>

            <div id="studentRegError" role="alert" class="hidden p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
              <span class="material-symbols-outlined text-[16px] text-rose-600 shrink-0">error</span>
              <span id="studentRegErrorText"></span>
            </div>

            <form id="studentRegisterForm" class="space-y-3.5">
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1.5">Full Name</label>
                <input id="regName" type="text" required placeholder="Enter full name" class="ios-input w-full px-3.5 py-2.5 text-xs sm:text-sm" />
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1.5">Institutional Email</label>
                <input id="regEmail" type="email" required placeholder="student@${esc(domain)}" class="ios-input w-full px-3.5 py-2.5 text-xs sm:text-sm" />
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1.5">Phone Number</label>
                <input id="regPhone" type="tel" autocomplete="tel" placeholder="e.g. +91 9876543210" pattern="[0-9+\-\s()]{7,15}" class="ios-input w-full px-3.5 py-2.5 text-xs sm:text-sm" />
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-xs font-semibold text-slate-600 mb-1.5">Register Number</label>
                  <input id="regNo" type="text" required placeholder="Enter register no." class="ios-input w-full px-3.5 py-2.5 text-xs sm:text-sm" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-600 mb-1.5">Section</label>
                  <input id="regSection" type="text" value="Sec A" placeholder="e.g. Sec A" class="ios-input w-full px-3.5 py-2.5 text-xs sm:text-sm" />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-xs font-semibold text-slate-600 mb-1.5">Department</label>
                  ${departments.length > 0 ? `
                    <select id="regDept" required class="ios-input w-full px-3 py-2.5 text-xs sm:text-sm">
                      <option value="">Select department</option>
                      ${departments.map((d) => `<option value="${esc(d.shortName || d.name)}">${esc(d.shortName || d.name)}</option>`).join('')}
                    </select>
                  ` : `
                    <input id="regDept" type="text" required placeholder="Enter department" class="ios-input w-full px-3.5 py-2.5 text-xs sm:text-sm" />
                  `}
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-600 mb-1.5">Year</label>
                  <select id="regYear" class="ios-input w-full px-3 py-2.5 text-xs sm:text-sm">
                    <option>Year 1</option>
                    <option>Year 2</option>
                    <option>Year 3</option>
                    <option>Year 4</option>
                  </select>
                </div>
              </div>

              ${programs.length > 0 ? `
                <div>
                  <label class="block text-xs font-semibold text-slate-600 mb-1.5">Academic Program</label>
                  <select id="regProgram" class="ios-input w-full px-3 py-2.5 text-xs sm:text-sm">
                    <option value="">Select program</option>
                    ${programs.map((p) => `<option value="${esc(p.code ? `${p.code} — ${p.name}` : p.name)}">${esc(p.code ? `${p.code} — ${p.name}` : p.name)}</option>`).join('')}
                  </select>
                </div>
              ` : ''}

              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1.5">Create Password</label>
                <div class="relative flex items-center">
                  <input id="regPassword" type="password" required minlength="6" placeholder="Minimum 6 characters" class="ios-input w-full pl-3.5 pr-11 py-2.5 text-xs sm:text-sm" />
                  <button id="toggleRegPwdBtn" type="button" aria-label="Show password" class="absolute right-2 w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-[#1E1B4B] hover:bg-slate-100 transition-colors">
                    <span class="material-symbols-outlined text-[18px]">visibility</span>
                  </button>
                </div>
              </div>

              <button id="studentRegSubmitBtn" type="submit" class="ios-btn w-full py-3 bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] text-white font-semibold text-xs sm:text-sm shadow-md flex items-center justify-center gap-1.5 mt-2 disabled:opacity-60">
                <span class="material-symbols-outlined text-[16px]">verified_user</span>
                <span id="studentRegBtnText">Register &amp; Sign In</span>
              </button>
            </form>
          </div>
        </main>

        <footer class="text-center pt-2 pb-4 space-y-1">
          <p class="font-code text-[11px] text-slate-400 flex items-center justify-center gap-1">
            <span class="material-symbols-outlined text-[14px] text-[#4F46E5]">shield</span>
            PBKDF2-SHA256 Secured University Authentication
          </p>
          <p class="text-[10px] text-slate-400">${esc(settings.collegeName || 'Live AI Classroom')} • ${esc(settings.aiEngineVersion)}</p>
        </footer>
      </div>
    </div>
  `;

  const loginPanel = container.querySelector('#loginPanel');
  const registerPanel = container.querySelector('#registerPanel');
  const loginTabBtn = container.querySelector('#loginTabBtn');
  const registerTabBtn = container.querySelector('#registerTabBtn');

  function showTab(tab) {
    const activeCls = ['bg-gradient-to-r', 'from-[#2563EB]', 'to-[#4F46E5]', 'text-white', 'font-semibold', 'shadow-sm'];
    const inactiveCls = ['text-slate-500', 'hover:text-[#1E1B4B]'];
    if (tab === 'login') {
      loginPanel.classList.remove('hidden');
      registerPanel.classList.add('hidden');
      loginTabBtn.classList.add(...activeCls);
      loginTabBtn.classList.remove(...inactiveCls);
      registerTabBtn.classList.remove(...activeCls);
      registerTabBtn.classList.add(...inactiveCls);
    } else {
      loginPanel.classList.add('hidden');
      registerPanel.classList.remove('hidden');
      registerTabBtn.classList.add(...activeCls);
      registerTabBtn.classList.remove(...inactiveCls);
      loginTabBtn.classList.remove(...activeCls);
      loginTabBtn.classList.add(...inactiveCls);
    }
  }

  loginTabBtn.addEventListener('click', () => showTab('login'));
  registerTabBtn.addEventListener('click', () => showTab('register'));

  bindPasswordToggle(container.querySelector('#togglePwdBtn'), container.querySelector('#loginPassword'));
  bindPasswordToggle(container.querySelector('#toggleRegPwdBtn'), container.querySelector('#regPassword'));

  container.querySelector('#forgotPwdBtn').addEventListener('click', () => {
    showToast('Please contact your administrator to reset your student password.', 'purple');
  });

  // Student Login with full validation, loading state & duplicate-submit guard
  let loginInFlight = false;
  const loginErrBox = container.querySelector('#studentLoginError');
  const loginErrText = container.querySelector('#studentLoginErrorText');
  const loginBtn = container.querySelector('#studentLoginSubmitBtn');
  const loginBtnIcon = container.querySelector('#studentLoginBtnIcon');
  const loginBtnText = container.querySelector('#studentLoginBtnText');

  const showLoginErr = (msg) => {
    loginErrText.textContent = msg;
    loginErrBox.classList.remove('hidden');
  };
  const clearLoginErr = () => loginErrBox.classList.add('hidden');

  container.querySelector('#loginIdentifier').addEventListener('input', clearLoginErr);
  container.querySelector('#loginPassword').addEventListener('input', clearLoginErr);

  container.querySelector('#studentLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (loginInFlight) return;
    clearLoginErr();

    const ident = container.querySelector('#loginIdentifier').value.replace(/\s+/g, ' ').trim();
    const pwd = container.querySelector('#loginPassword').value;

    if (!ident) {
      showLoginErr('Please enter your register number, email, or name');
      return;
    }
    if (!pwd) {
      showLoginErr('Please enter your password');
      return;
    }

    loginInFlight = true;
    loginBtn.disabled = true;
    loginBtnIcon.textContent = 'progress_activity';
    loginBtnIcon.classList.add('animate-spin');
    loginBtnText.textContent = 'Signing In...';

    try {
      const result = await store.loginStudent(ident, pwd);
      if (!result.ok) {
        showLoginErr(result.error || 'Incorrect Password');
        return;
      }
      showToast(`Welcome, ${result.student.name}!`, 'success');
      window.location.hash = '#student/home';
    } catch {
      showLoginErr('Unable to reach authentication server.');
    } finally {
      loginInFlight = false;
      loginBtn.disabled = false;
      loginBtnIcon.textContent = 'login';
      loginBtnIcon.classList.remove('animate-spin');
      loginBtnText.textContent = 'Sign In to Student Portal';
    }
  });

  // Student Registration via backend
  let regInFlight = false;
  const regErrBox = container.querySelector('#studentRegError');
  const regErrText = container.querySelector('#studentRegErrorText');
  const regBtn = container.querySelector('#studentRegSubmitBtn');
  const regBtnText = container.querySelector('#studentRegBtnText');

  container.querySelector('#studentRegisterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (regInFlight) return;
    regErrBox.classList.add('hidden');

    const payload = {
      name: container.querySelector('#regName').value.trim(),
      email: container.querySelector('#regEmail').value.trim(),
      phone: (container.querySelector('#regPhone')?.value || '').trim(),
      regNo: container.querySelector('#regNo').value.trim().toUpperCase(),
      section: container.querySelector('#regSection').value.trim() || 'Sec A',
      department: container.querySelector('#regDept').value.trim(),
      program: container.querySelector('#regProgram')?.value || '',
      year: container.querySelector('#regYear').value,
      password: container.querySelector('#regPassword').value,
    };

    // Client-side validation
    if (!payload.name) { regErrText.textContent = 'Full name is required'; regErrBox.classList.remove('hidden'); return; }
    if (!payload.email || !payload.email.includes('@')) { regErrText.textContent = 'A valid institutional email is required'; regErrBox.classList.remove('hidden'); return; }
    if (!payload.regNo) { regErrText.textContent = 'Register number is required'; regErrBox.classList.remove('hidden'); return; }
    if (payload.phone) {
      const digits = payload.phone.replace(/[^0-9]/g, '');
      if (digits.length < 7 || digits.length > 15) { regErrText.textContent = 'Phone number must be 7-15 digits'; regErrBox.classList.remove('hidden'); return; }
    }
    if (!payload.password || payload.password.length < 6) { regErrText.textContent = 'Password must be at least 6 characters'; regErrBox.classList.remove('hidden'); return; }

    regInFlight = true;
    regBtn.disabled = true;
    regBtnText.textContent = 'Creating Account...';

    try {
      const result = await store.registerStudentAccount(payload);
      if (!result.ok) {
        regErrText.textContent = result.error || 'Registration failed';
        regErrBox.classList.remove('hidden');
        return;
      }
      showToast(`Registered & signed in as ${result.student.name}!`, 'success');
      window.location.hash = '#student/home';
    } catch {
      regErrText.textContent = 'Unable to reach authentication server.';
      regErrBox.classList.remove('hidden');
    } finally {
      regInFlight = false;
      regBtn.disabled = false;
      regBtnText.textContent = 'Register & Sign In';
    }
  });
}

/* =========================================================================
   SEPARATE ADMINISTRATOR LOGIN PAGE (#admin/login)
   ========================================================================= */
export function renderAdminLoginView(container) {
  const { settings } = store.state;

  // If already authenticated as admin, go straight to Admin Dashboard
  if (store.isAdminAuthenticated()) {
    window.location.hash = '#admin/dashboard';
    return;
  }

  container.innerHTML = `
    <div class="theme-admin min-h-screen">
      <div class="student-shell-narrow flex flex-col justify-between p-5 min-h-screen">
        <header class="pt-8 pb-2 text-center space-y-3">
          <div class="flex justify-center mb-1">${renderSyncPill()}</div>
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0F172A] text-white shadow-md mx-auto">
            <span class="material-symbols-outlined text-[28px]">admin_panel_settings</span>
          </div>
          <div>
            <h1 class="font-headline text-2xl font-bold text-[#0F172A] tracking-tight">Administrator Console</h1>
            <p class="text-slate-500 text-xs mt-1">${esc(settings.collegeName || 'Live AI Classroom PRO')}</p>
          </div>
        </header>

        <main class="my-auto py-4">
          <div class="admin-card card-3d p-6 space-y-4">
            <div class="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <h2 class="font-headline text-lg font-bold text-[#0F172A]">Admin &amp; Staff Sign In</h2>
                <p class="text-xs text-slate-500">Restricted to authorized administrators &amp; faculty</p>
              </div>
              <span class="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
                <span class="material-symbols-outlined text-[20px]">verified_user</span>
              </span>
            </div>

            <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 text-xs font-semibold">
              <button id="modeAdminBtn" type="button" class="py-1.5 rounded-lg bg-white text-[#0F172A] shadow-xs">Administrator</button>
              <button id="modeStaffBtn" type="button" class="py-1.5 rounded-lg text-slate-500 hover:text-[#0F172A]">Staff / Faculty</button>
            </div>

            <div id="adminLoginError" role="alert" class="hidden p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-label flex items-center gap-2">
              <span class="material-symbols-outlined text-[16px] text-rose-600 shrink-0">error</span>
              <span id="adminLoginErrorText"></span>
            </div>

            <form id="adminLoginForm" novalidate class="space-y-4">
              <div>
                <label for="adminNameInput" class="block text-xs font-semibold text-slate-600 mb-1.5">Administrator Name</label>
                <div class="relative flex items-center">
                  <span class="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">person</span>
                  <input id="adminNameInput" type="text" autocomplete="username" placeholder="Enter administrator name" class="glass-input w-full pl-10 pr-4 py-2.5 text-sm placeholder-slate-400" />
                </div>
              </div>

              <div>
                <label for="adminPwdInput" class="block text-xs font-semibold text-slate-600 mb-1.5">Administrator Password</label>
                <div class="relative flex items-center">
                  <span class="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">key</span>
                  <input id="adminPwdInput" type="password" autocomplete="current-password" placeholder="Enter administrator password" class="glass-input w-full pl-10 pr-12 py-2.5 text-sm font-code placeholder-slate-400" />
                  <button id="toggleAdminPwdBtn" type="button" aria-label="Show password" aria-pressed="false" class="btn-3d absolute right-1.5 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 touch-manipulation">
                    <span class="material-symbols-outlined text-[20px]">visibility</span>
                  </button>
                </div>
              </div>

              <button id="adminLoginSubmitBtn" type="submit" class="btn-3d w-full py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-label font-semibold text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed">
                <span id="adminLoginBtnIcon" class="material-symbols-outlined text-[18px]">shield_person</span>
                <span id="adminLoginBtnText">Sign In as Administrator</span>
              </button>
            </form>

            <div class="pt-3 border-t border-slate-100 text-center">
              <a href="#auth" class="inline-flex items-center gap-1.5 text-xs font-label text-slate-500 hover:text-[#2563EB] transition-colors">
                <span class="material-symbols-outlined text-[15px] text-[#2563EB]">arrow_back</span>
                <span>Back to Student Portal Login</span>
              </a>
            </div>
          </div>
        </main>

        <footer class="text-center pt-2 pb-4 space-y-1">
          <p class="font-code text-[11px] text-slate-400 flex items-center justify-center gap-1">
            <span class="material-symbols-outlined text-[14px] text-[#2563EB]">shield</span>
            Backend PBKDF2-SHA256 Verified Admin Access
          </p>
        </footer>
      </div>
    </div>
  `;

  bindPasswordToggle(container.querySelector('#toggleAdminPwdBtn'), container.querySelector('#adminPwdInput'));

  let inFlight = false;
  let loginRole = 'admin';
  const errBox = container.querySelector('#adminLoginError');
  const errText = container.querySelector('#adminLoginErrorText');
  const submitBtn = container.querySelector('#adminLoginSubmitBtn');
  const btnIcon = container.querySelector('#adminLoginBtnIcon');
  const btnText = container.querySelector('#adminLoginBtnText');
  const modeAdminBtn = container.querySelector('#modeAdminBtn');
  const modeStaffBtn = container.querySelector('#modeStaffBtn');
  const nameInp = container.querySelector('#adminNameInput');

  const setRoleMode = (r) => {
    loginRole = r;
    if (r === 'staff') {
      modeStaffBtn.className = 'py-1.5 rounded-lg bg-white text-[#0F172A] shadow-xs';
      modeAdminBtn.className = 'py-1.5 rounded-lg text-slate-500 hover:text-[#0F172A]';
      nameInp.placeholder = 'Enter staff email or name';
      btnText.textContent = 'Sign In as Staff / Faculty';
    } else {
      modeAdminBtn.className = 'py-1.5 rounded-lg bg-white text-[#0F172A] shadow-xs';
      modeStaffBtn.className = 'py-1.5 rounded-lg text-slate-500 hover:text-[#0F172A]';
      nameInp.placeholder = 'Enter administrator name';
      btnText.textContent = 'Sign In as Administrator';
    }
  };
  modeAdminBtn?.addEventListener('click', () => setRoleMode('admin'));
  modeStaffBtn?.addEventListener('click', () => setRoleMode('staff'));

  const showErr = (msg) => { errText.textContent = msg; errBox.classList.remove('hidden'); };
  const clearErr = () => errBox.classList.add('hidden');

  nameInp.addEventListener('input', clearErr);
  container.querySelector('#adminPwdInput').addEventListener('input', clearErr);

  container.querySelector('#adminLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (inFlight) return;
    clearErr();

    const name = nameInp.value.trim();
    const pwd = container.querySelector('#adminPwdInput').value;

    if (!name) { showErr(loginRole === 'staff' ? 'Please enter staff email or name' : 'Please enter the administrator name'); return; }
    if (!pwd) { showErr('Please enter your password'); return; }

    inFlight = true;
    submitBtn.disabled = true;
    btnIcon.textContent = 'progress_activity';
    btnIcon.classList.add('animate-spin');
    btnText.textContent = 'Verifying Credentials...';

    try {
      if (loginRole === 'staff') {
        const result = await store.loginStaff(name, pwd);
        if (!result.ok) { showErr(result.error || 'Invalid staff credentials'); return; }
        showToast(`Signed in as Staff (${result.teacher?.name || name})`, 'success');
        window.location.hash = '#staff/dashboard';
      } else {
        const result = await store.loginAdmin(name, pwd);
        if (!result.ok) {
          showErr(result.error || 'Invalid administrator name or password');
          return;
        }
        showToast(`Signed in as Administrator (${result.admin?.name || name})`, 'success');
        window.location.hash = '#admin/dashboard';
      }
    } catch {
      showErr('Unable to reach authentication server.');
    } finally {
      inFlight = false;
      submitBtn.disabled = false;
      btnIcon.textContent = 'shield_person';
      btnIcon.classList.remove('animate-spin');
      btnText.textContent = loginRole === 'staff' ? 'Sign In as Staff / Faculty' : 'Sign In as Administrator';
    }
  });
}
