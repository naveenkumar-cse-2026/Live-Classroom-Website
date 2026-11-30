import { store } from './store.js';
import {
  esc,
  showToast,
  renderAdminSidebar,
  renderMobileMenuButton,
  bindAdminSidebarToggle,
  renderStudentBottomNav,
  downloadTextFile,
} from './ui.js';

let aiHubSearch = '';
let activeAiToolId = null;
const aiToolThreads = {}; // { [toolId]: Array<{ prompt, data, input, createdAt }> }

async function extractPdfTextWithPdfJs(file) {
  if (!window.pdfjsLib) throw new Error('PDF.js library not loaded.');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  let fullText = '';
  const maxPages = Math.min(pdf.numPages, 15);
  for (let i = 1; i <= maxPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    fullText += tc.items.map((it) => it.str).join(' ') + '\n';
  }
  return fullText.trim();
}

async function extractImageOcrWithTesseract(file) {
  if (!window.Tesseract) return '';
  const { data } = await window.Tesseract.recognize(file, 'eng');
  return (data?.text || '').trim();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function getAuthTokenForMode(mode) {
  if (mode === 'student') return store.getSession()?.token || '';
  return store.getAdminSession()?.token || '';
}

function renderToolFormHtml(toolId) {
  switch (toolId) {
    case 'study-assistant':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select id="aiLangInp" class="glass-input px-3 py-2 text-xs">
            <option value="English">English</option>
            <option value="Tamil">Tamil (தமிழ்)</option>
            <option value="Bilingual Tamil + English">Bilingual (Tamil + English)</option>
          </select>
          <input id="aiPromptInp" type="text" required placeholder="Ask any academic question..." class="glass-input sm:col-span-2 px-3 py-2 text-xs" />
        </div>`;
    case 'pdf-summarizer':
      return `
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <input id="aiPdfFileInp" type="file" accept=".pdf" class="text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-[#2563EB] file:font-semibold" />
            <span id="aiPdfStatus" class="font-code text-[11px] text-slate-500">Extracted locally with PDF.js</span>
          </div>
          <textarea id="aiTextInp" rows="4" placeholder="Extracted PDF text will appear here (or paste notes)..." class="glass-input w-full px-3 py-2 text-xs font-code"></textarea>
          <input id="aiQuestionInp" type="text" placeholder="Optional: Ask a specific question about this PDF..." class="glass-input w-full px-3 py-2 text-xs" />
        </div>`;
    case 'quiz-generator':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="aiTopicInp" type="text" required placeholder="Topic (e.g. C Pointers)" class="glass-input px-3 py-2 text-xs" />
          <select id="aiDiffInp" class="glass-input px-3 py-2 text-xs">
            <option value="Easy">Easy</option>
            <option value="Medium" selected>Medium</option>
            <option value="Hard">Hard</option>
          </select>
          <input id="aiCountInp" type="number" min="3" max="10" value="5" class="glass-input px-3 py-2 text-xs font-code" />
        </div>`;
    case 'coding-assistant':
      return `
        <div class="space-y-2">
          <div class="grid grid-cols-2 gap-2">
            <select id="aiCodeLangInp" class="glass-input px-3 py-2 text-xs">
              <option>C</option><option>C++</option><option selected>Python</option><option>Java</option><option>JavaScript</option>
            </select>
            <select id="aiCodeModeInp" class="glass-input px-3 py-2 text-xs">
              <option>Explain & Debug</option><option>Find Errors & Fix</option><option>Give Learning Hints</option>
            </select>
          </div>
          <textarea id="aiCodeInp" rows="4" required placeholder="Paste your code or programming question..." class="glass-input w-full px-3 py-2 text-xs font-code"></textarea>
        </div>`;
    case 'translator':
      return `
        <div class="space-y-2">
          <div class="grid grid-cols-2 gap-2">
            <select id="aiFromLangInp" class="glass-input px-3 py-2 text-xs"><option>English</option><option>Tamil</option><option>Hindi</option></select>
            <select id="aiToLangInp" class="glass-input px-3 py-2 text-xs"><option>Tamil</option><option>English</option><option>Hindi</option></select>
          </div>
          <textarea id="aiPromptInp" rows="3" required placeholder="Enter text to translate..." class="glass-input w-full px-3 py-2 text-xs"></textarea>
        </div>`;
    case 'exam-planner':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="aiSubjectsInp" type="text" required placeholder="Subjects & syllabus..." class="glass-input px-3 py-2 text-xs" />
          <input id="aiDatesInp" type="text" required placeholder="Exam dates (e.g. Dec 10-18)" class="glass-input px-3 py-2 text-xs" />
          <input id="aiHoursInp" type="number" min="1" max="12" value="3" placeholder="Hours/day" class="glass-input px-3 py-2 text-xs font-code" />
        </div>`;
    case 'lesson-planner':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="aiSubjectInp" type="text" required placeholder="Subject (e.g. LTPSC)" class="glass-input px-3 py-2 text-xs" />
          <input id="aiTopicInp" type="text" required placeholder="Lesson Topic" class="glass-input px-3 py-2 text-xs" />
          <input id="aiDurInp" type="text" value="55 mins" class="glass-input px-3 py-2 text-xs font-code" />
        </div>`;
    case 'question-paper':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input id="aiSubjectInp" type="text" required placeholder="Subject Name & Code" class="glass-input px-3 py-2 text-xs" />
          <input id="aiSyllabusInp" type="text" required placeholder="Units / Topics covered" class="glass-input px-3 py-2 text-xs" />
        </div>`;
    case 'assignment-evaluator':
      return `
        <div class="space-y-2">
          <div class="grid grid-cols-2 gap-2">
            <input id="aiTitleInp" type="text" required placeholder="Assignment Title" class="glass-input px-3 py-2 text-xs" />
            <input id="aiMaxMarksInp" type="number" value="100" class="glass-input px-3 py-2 text-xs font-code" />
          </div>
          <textarea id="aiSubTextInp" rows="4" required placeholder="Paste student submission text for evaluation (teacher approval required)..." class="glass-input w-full px-3 py-2 text-xs"></textarea>
        </div>`;
    case 'ppt-generator':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="aiTopicInp" type="text" required placeholder="Presentation Topic" class="glass-input px-3 py-2 text-xs" />
          <input id="aiAudInp" type="text" value="CSE First Year" class="glass-input px-3 py-2 text-xs" />
          <input id="aiSlidesInp" type="number" min="4" max="15" value="8" class="glass-input px-3 py-2 text-xs font-code" />
        </div>`;
    case 'voice-assistant':
    case 'lecture-transcription':
      return `
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <button id="aiVoiceMicBtn" type="button" class="btn-3d px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[#2563EB] text-xs font-label flex items-center gap-1">
              <span class="material-symbols-outlined text-[16px]">mic</span> Start Voice Input (Web Speech API)
            </button>
            <button id="aiSpeakReplyBtn" type="button" class="btn-3d px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-xs font-label flex items-center gap-1">
              <span class="material-symbols-outlined text-[16px]">volume_up</span> Read Aloud
            </button>
          </div>
          <p class="text-[10px] text-slate-500">Note: Live speech recognition requires Chrome/Edge Web Speech API support; text input fallback is always available below.</p>
          <textarea id="aiPromptInp" rows="3" required placeholder="Speak or type your query / lecture transcript..." class="glass-input w-full px-3 py-2 text-xs"></textarea>
        </div>`;
    case 'image-solver':
      return `
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="aiImgFileInp" type="file" accept="image/*" class="text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-[#2563EB] file:font-semibold" />
            <span id="aiOcrStatus" class="font-code text-[11px] text-slate-500">Tesseract.js OCR + Gemini Vision</span>
          </div>
          <textarea id="aiOcrInp" rows="2" placeholder="OCR extracted text (editable)..." class="glass-input w-full px-3 py-2 text-xs font-code"></textarea>
          <input id="aiPromptInp" type="text" placeholder="Optional extra instruction..." class="glass-input w-full px-3 py-2 text-xs" />
        </div>`;
    case 'career-guidance':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input id="aiSkillsInp" type="text" required placeholder="Your current skills (e.g. C, Python, HTML)" class="glass-input px-3 py-2 text-xs" />
          <input id="aiInterestsInp" type="text" required placeholder="Interests (e.g. AI, Web Dev, Cloud)" class="glass-input px-3 py-2 text-xs" />
        </div>`;
    case 'personalized-learning':
      return `<input id="aiGoalsInp" type="text" placeholder="Your learning goals (e.g. Prepare for C programming exam)" class="glass-input w-full px-3 py-2 text-xs" />`;
    case 'performance-analyzer':
    case 'attendance-insights':
    case 'timetable-assistant':
      return `<p class="text-xs text-slate-600">This tool analyzes authorized live records from your college database without modifying official records. Click <strong>Run AI Tool</strong> to generate insights.</p>`;
    default:
      return `<textarea id="aiPromptInp" rows="3" required placeholder="Enter your prompt, notes, or search query..." class="glass-input w-full px-3 py-2 text-xs"></textarea>`;
  }
}

export async function renderAiHubView(container, mode = 'student') {
  if (mode === 'student' && !store.isStudentAuthenticated()) {
    window.location.hash = '#auth';
    return;
  }
  if ((mode === 'admin' || mode === 'teacher') && !store.isAdminAuthenticated()) {
    window.location.hash = '#admin/login';
    return;
  }

  const token = getAuthTokenForMode(mode);
  const titleMap = {
    student: 'Student AI Hub',
    teacher: 'Teacher AI Hub',
    admin: 'Admin AI Hub',
  };
  const backHref = mode === 'student' ? '#student/home' : mode === 'teacher' ? '#admin/teachers' : '#admin/dashboard';

  const shellStart = mode === 'student'
    ? `<div class="theme-student min-h-screen"><div class="student-shell student-shell-frame pb-28 min-h-screen">`
    : `<div class="theme-admin min-h-screen flex">${renderAdminSidebar(mode === 'teacher' ? 'teacher/ai' : 'admin/ai')}<div class="flex-1 flex flex-col min-w-0">`;
  const shellEnd = mode === 'student'
    ? `${renderStudentBottomNav('student/ai')}</div></div>`
    : `</div></div>`;

  container.innerHTML = `
    ${shellStart}
      <header class="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          ${mode === 'student'
            ? `<a href="${backHref}" class="btn-3d w-9 h-9 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2563EB]"><span class="material-symbols-outlined text-[20px]">arrow_back</span></a>`
            : renderMobileMenuButton()}
          <div>
            <h1 class="font-headline text-lg sm:text-xl font-bold text-[#0F172A]">AI Hub – Powered by Live AI Classroom</h1>
            <p class="text-xs text-slate-500">${titleMap[mode]} • Free-First Gemini 3.8 Flash (Interactions API)</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span id="aiQuotaPill" class="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 font-code text-[11px] text-slate-700">Loading...</span>
          <span id="aiKeyPill" class="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 font-code text-[11px] text-slate-700">Checking API...</span>
        </div>
      </header>

      <main class="p-4 sm:p-6 space-y-6 flex-1 animate-enter">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="relative flex-1 min-w-[220px]">
            <span class="material-symbols-outlined absolute left-3 top-2.5 text-slate-400 text-[18px]">search</span>
            <input id="aiHubSearchInp" type="text" value="${esc(aiHubSearch)}" placeholder="Search AI tools (e.g. PDF, Quiz, Tamil, Timetable)..." class="glass-input w-full pl-9 pr-4 py-2 text-xs" />
          </div>
          ${mode !== 'student' ? `
            <div class="flex gap-1.5">
              <a href="#teacher/ai" class="btn-3d px-3 py-2 rounded-lg text-xs font-label ${mode === 'teacher' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-600'}">Teacher AI</a>
              <a href="#admin/ai" class="btn-3d px-3 py-2 rounded-lg text-xs font-label ${mode === 'admin' ? 'bg-[#2563EB] text-white' : 'bg-white border border-slate-200 text-slate-600'}">Admin AI</a>
            </div>
          ` : ''}
        </div>

        <div id="aiToolsGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div class="p-6 rounded-xl bg-white border border-slate-200 text-xs text-slate-500">Loading AI tools...</div>
        </div>

        <section id="aiWorkspacePanel" class="hidden rounded-2xl bg-white border border-blue-200 shadow-sm p-5 space-y-4">
          <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 id="aiActiveToolTitle" class="font-headline text-base font-bold text-[#0F172A]"></h2>
              <p id="aiActiveToolDesc" class="text-xs text-slate-500"></p>
            </div>
            <button id="aiCloseToolBtn" type="button" class="text-slate-400 hover:text-[#0F172A]"><span class="material-symbols-outlined">close</span></button>
          </div>
          <form id="aiToolExecForm" class="space-y-3">
            <div id="aiToolInputsHost"></div>
            <div class="flex items-center justify-end gap-2">
              <button id="aiRunToolBtn" type="submit" class="btn-3d px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-label font-semibold flex items-center gap-1.5">
                <span class="material-symbols-outlined text-[16px]">auto_awesome</span>
                <span>Run AI Tool</span>
              </button>
            </div>
          </form>
          <div id="aiResultHost" class="hidden p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs"></div>
        </section>

        <section class="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <h2 class="font-headline text-sm font-bold text-[#0F172A]">Recent AI Conversation History</h2>
          <div id="aiHistoryHost" class="space-y-2 text-xs text-slate-500">Loading history...</div>
        </section>
      </main>
    ${shellEnd}
  `;

  if (mode !== 'student') bindAdminSidebarToggle(container);

  let statusData = { tools: [], conversations: [], geminiConfigured: false, usedToday: 0, dailyLimit: 40 };
  let extractedImageBase64 = null;
  let extractedImageMime = 'image/jpeg';

  async function loadStatus() {
    try {
      const res = await fetch(`/api/ai/status?_t=${Date.now()}`, { headers: { 'X-Auth-Token': token }, cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.ok) statusData = data;
    } catch {}

    const qPill = container.querySelector('#aiQuotaPill');
    const kPill = container.querySelector('#aiKeyPill');
    if (qPill) qPill.textContent = `Usage: ${statusData.usedToday}/${statusData.dailyLimit} today`;
    if (kPill) {
      if (!statusData.geminiConfigured) {
        kPill.textContent = 'GEMINI_API_KEY Not Set';
        kPill.className = 'px-2.5 py-1 rounded-full border font-code text-[11px] font-semibold bg-amber-50 border-amber-200 text-amber-800';
      } else if (statusData.geminiHealthy) {
        kPill.textContent = `Gemini Connected (${statusData.geminiModel || 'gemini-3.8-flash'})`;
        kPill.className = 'px-2.5 py-1 rounded-full border font-code text-[11px] font-semibold bg-emerald-50 border-emerald-200 text-emerald-700';
      } else {
        kPill.textContent = 'Gemini Temporarily Busy';
        kPill.title = statusData.geminiStatusReason || 'Upstream AI service unavailable';
        kPill.className = 'px-2.5 py-1 rounded-full border font-code text-[11px] font-semibold bg-amber-50 border-amber-200 text-amber-800';
      }
    }
    renderToolsGrid();
    renderHistory();
  }

  function allowedForMode(tool) {
    if (mode === 'student') return tool.roles.includes('student');
    if (mode === 'teacher') return tool.category === 'teacher' || tool.category === 'advanced' || tool.id === 'semantic-search';
    return true;
  }

  function renderToolsGrid() {
    const grid = container.querySelector('#aiToolsGrid');
    if (!grid) return;
    const q = aiHubSearch.toLowerCase();
    const list = (statusData.tools || []).filter((t) => allowedForMode(t) && (!q || t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.category.includes(q)));
    if (list.length === 0) {
      grid.innerHTML = '<div class="col-span-full p-6 rounded-xl bg-white border border-slate-200 text-center text-xs text-slate-500">No matching AI tools found.</div>';
      return;
    }
    grid.innerHTML = list.map((t) => `
      <button type="button" data-open-ai-tool="${esc(t.id)}" class="card-3d text-left p-4 rounded-xl bg-white border ${activeAiToolId === t.id ? 'border-[#2563EB] ring-2 ring-blue-100' : 'border-slate-200'} hover:border-[#2563EB]/60 space-y-2 transition-all">
        <div class="flex items-center justify-between gap-2">
          <span class="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center"><span class="material-symbols-outlined text-[20px]">${esc(t.icon)}</span></span>
          <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-code text-[10px] uppercase">${esc(t.category)}</span>
        </div>
        <h3 class="font-headline text-sm font-bold text-[#0F172A]">${esc(t.name)}</h3>
        <p class="text-[11px] text-slate-500 leading-relaxed">${esc(t.desc)}</p>
      </button>
    `).join('');

    grid.querySelectorAll('[data-open-ai-tool]').forEach((btn) => {
      btn.addEventListener('click', () => openToolWorkspace(btn.dataset.openAiTool));
    });
  }

  function openToolWorkspace(toolId) {
    const tool = (statusData.tools || []).find((t) => t.id === toolId);
    if (!tool) return;
    activeAiToolId = toolId;
    extractedImageBase64 = null;
    renderToolsGrid();

    const panel = container.querySelector('#aiWorkspacePanel');
    panel.classList.remove('hidden');
    container.querySelector('#aiActiveToolTitle').textContent = tool.name;
    container.querySelector('#aiActiveToolDesc').textContent = tool.desc;
    container.querySelector('#aiToolInputsHost').innerHTML = renderToolFormHtml(toolId);
    const resHost = container.querySelector('#aiResultHost');
    const existingThread = aiToolThreads[toolId] || [];
    if (existingThread.length > 0) {
      const latest = existingThread[existingThread.length - 1];
      renderInteractiveOutput(toolId, latest.data, latest.input);
    } else {
      resHost.classList.add('hidden');
      resHost.innerHTML = '';
    }

    // Bind PDF.js
    container.querySelector('#aiPdfFileInp')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const st = container.querySelector('#aiPdfStatus');
      st.textContent = 'Extracting PDF text...';
      try {
        const txt = await extractPdfTextWithPdfJs(f);
        container.querySelector('#aiTextInp').value = txt;
        st.textContent = `Extracted ${txt.length} chars`;
      } catch (err) {
        st.textContent = err.message;
      }
    });

    // Bind Tesseract.js + Image base64
    container.querySelector('#aiImgFileInp')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const st = container.querySelector('#aiOcrStatus');
      st.textContent = 'Running OCR...';
      try {
        extractedImageMime = f.type || 'image/jpeg';
        extractedImageBase64 = await fileToBase64(f);
        const ocr = await extractImageOcrWithTesseract(f);
        container.querySelector('#aiOcrInp').value = ocr;
        st.textContent = ocr ? `OCR extracted ${ocr.length} chars` : 'Image ready for Gemini Vision';
      } catch {
        st.textContent = 'Image loaded (OCR skipped)';
      }
    });

    // Bind Web Speech API
    container.querySelector('#aiVoiceMicBtn')?.addEventListener('click', () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        showToast('Web Speech API is not supported in this browser. Please type in the box below.', 'warning');
        return;
      }
      const rec = new SR();
      rec.lang = 'en-IN';
      rec.onresult = (ev) => {
        const txt = ev.results?.[0]?.[0]?.transcript || '';
        const inp = container.querySelector('#aiPromptInp');
        if (inp) inp.value = (inp.value ? inp.value + ' ' : '') + txt;
      };
      rec.onerror = () => showToast('Microphone access denied or unavailable.', 'warning');
      rec.start();
      showToast('Listening... speak now.', 'blue');
    });

    container.querySelector('#aiSpeakReplyBtn')?.addEventListener('click', () => {
      const txt = container.querySelector('#aiResultHost')?.innerText || '';
      if (!txt || !window.speechSynthesis) {
        showToast('Run a query first (or SpeechSynthesis unavailable).', 'warning');
        return;
      }
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(txt.slice(0, 600)));
    });

    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderInteractiveOutput(toolId, data, input) {
    const resHost = container.querySelector('#aiResultHost');
    resHost.classList.remove('hidden');

    if (toolId === 'quiz-generator') {
      try {
        const clean = data.text.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
        const qs = JSON.parse(clean);
        if (Array.isArray(qs) && qs.length > 0) {
          resHost.innerHTML = `
            <div class="space-y-3" id="quizInteractiveBox">
              ${qs.map((q, idx) => `
                <div class="p-3 rounded-lg bg-white border border-slate-200 space-y-1.5">
                  <div class="font-semibold text-[#0F172A]">Q${idx + 1}. ${esc(q.question)}</div>
                  ${Array.isArray(q.options) && q.options.length > 0 ? `
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      ${q.options.map((opt) => `
                        <label class="flex items-center gap-1.5 p-1.5 rounded border border-slate-100 hover:bg-blue-50 cursor-pointer">
                          <input type="radio" name="q_${idx}" value="${esc(opt)}" />
                          <span>${esc(opt)}</span>
                        </label>
                      `).join('')}
                    </div>
                  ` : `<input type="text" name="q_${idx}" placeholder="Your answer..." class="glass-input w-full px-2.5 py-1.5 text-xs" />`}
                  <div class="hidden text-[11px] text-emerald-700 font-medium" data-quiz-ans="${idx}">Answer: ${esc(q.answer)} — ${esc(q.explanation || '')}</div>
                </div>
              `).join('')}
              <button id="gradeQuizBtn" type="button" class="btn-3d px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-label font-semibold">Check Score &amp; Save</button>
              <div id="quizScoreBanner" class="hidden font-code font-bold text-sm text-[#2563EB]"></div>
            </div>`;
          resHost.querySelector('#gradeQuizBtn').addEventListener('click', async () => {
            let score = 0;
            qs.forEach((q, idx) => {
              const checked = resHost.querySelector(`input[name="q_${idx}"]:checked`)?.value || resHost.querySelector(`input[name="q_${idx}"][type="text"]`)?.value || '';
              if (checked && String(q.answer || '').toLowerCase().includes(checked.toLowerCase().slice(0, 12))) score++;
              resHost.querySelector(`[data-quiz-ans="${idx}"]`)?.classList.remove('hidden');
            });
            const banner = resHost.querySelector('#quizScoreBanner');
            banner.textContent = `Score: ${score} / ${qs.length}`;
            banner.classList.remove('hidden');
            await fetch('/api/ai/quiz-attempt', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
              body: JSON.stringify({ topic: input.topic, difficulty: input.difficulty, score, totalQuestions: qs.length }),
            });
          });
          return;
        }
      } catch {}
    }

    if (toolId === 'flashcards') {
      try {
        const clean = data.text.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
        const cards = JSON.parse(clean);
        if (Array.isArray(cards) && cards.length > 0) {
          resHost.innerHTML = `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${cards.map((c) => `
                <button type="button" onclick="this.querySelector('[data-back]').classList.toggle('hidden')" class="p-4 rounded-xl bg-white border border-blue-200 text-left space-y-2 hover:shadow-sm">
                  <div class="font-semibold text-[#0F172A]">${esc(c.front)}</div>
                  <div data-back class="hidden pt-2 border-t border-slate-100 text-[#2563EB]">${esc(c.back)}</div>
                  <div class="text-[10px] font-code text-slate-400">Click to flip</div>
                </button>
              `).join('')}
            </div>`;
          return;
        }
      } catch {}
    }

    const thread = aiToolThreads[toolId] || [];
    resHost.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="font-code text-[11px] text-[#2563EB] font-semibold">${esc(data.model || 'gemini-3.8-flash')}</span>
        <div class="flex items-center gap-3">
          <button id="aiExportResultBtn" type="button" class="text-[11px] font-code text-slate-600 hover:text-[#0F172A] underline">Export .txt</button>
          <button id="aiClearResultBtn" type="button" class="text-[11px] font-code text-rose-600 hover:text-rose-700 underline">Clear</button>
        </div>
      </div>
      ${Array.isArray(data.sources) && data.sources.length ? `
        <div class="p-2.5 rounded-lg bg-white border border-slate-200">
          <div class="font-semibold text-[#0F172A] mb-1">Matched College Sources:</div>
          ${data.sources.map((s) => `<div class="text-[11px] text-slate-600">• [${esc(s.type)}] ${esc(s.title)} (score: ${s.score})</div>`).join('')}
        </div>` : ''}
      <div class="space-y-3">
        ${(thread.length ? thread : [{ prompt: input.prompt || input.topic || '', data }]).map((item, idx) => `
          <div class="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
            ${item.prompt ? `<div class="text-[11px] font-semibold text-[#2563EB]">Q${idx + 1}: ${esc(item.prompt)}</div>` : ''}
            <pre class="whitespace-pre-wrap font-body text-xs text-[#0F172A] leading-relaxed">${esc(item.data.text)}</pre>
          </div>
        `).join('')}
      </div>
    `;
    resHost.querySelector('#aiExportResultBtn')?.addEventListener('click', () => {
      const fullText = (thread.length ? thread : [{ prompt: input.prompt || '', data }])
        .map((it, i) => `Q${i + 1}: ${it.prompt}\n\n${it.data.text}`)
        .join('\n\n---\n\n');
      downloadTextFile(`LiveAI_${toolId}.txt`, fullText);
    });
    resHost.querySelector('#aiClearResultBtn')?.addEventListener('click', () => {
      aiToolThreads[toolId] = [];
      resHost.innerHTML = '';
      resHost.classList.add('hidden');
    });
  }

  function renderHistory() {
    const host = container.querySelector('#aiHistoryHost');
    if (!host) return;
    const convs = statusData.conversations || [];
    host.innerHTML = convs.length === 0 ? '<p>No AI conversations yet. Select any tool above to start.</p>' : convs.slice(0, 10).map((c) => `
      <details class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
        <summary class="cursor-pointer list-none">
          <div class="flex items-center justify-between gap-2">
            <span class="font-code text-[10px] text-[#2563EB] font-semibold">${esc(c.toolName || c.toolId)}</span>
            <span class="font-code text-[10px] text-slate-400">${new Date(c.createdAt).toLocaleString()}</span>
          </div>
          <div class="font-medium text-[#0F172A] mt-0.5">${esc(c.prompt)}</div>
        </summary>
        ${c.response ? `<pre class="mt-2 pt-2 border-t border-slate-200 whitespace-pre-wrap font-body text-xs text-slate-700 leading-relaxed">${esc(c.response)}</pre>` : ''}
      </details>
    `).join('');
  }

  container.querySelector('#aiHubSearchInp')?.addEventListener('input', (e) => {
    aiHubSearch = e.target.value;
    renderToolsGrid();
  });

  container.querySelector('#aiCloseToolBtn')?.addEventListener('click', () => {
    activeAiToolId = null;
    container.querySelector('#aiWorkspacePanel')?.classList.add('hidden');
    renderToolsGrid();
  });

  container.querySelector('#aiToolExecForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeAiToolId) return;
    const btn = container.querySelector('#aiRunToolBtn');
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Running AI...';

    const input = {
      prompt: container.querySelector('#aiPromptInp')?.value || '',
      language: container.querySelector('#aiLangInp')?.value || container.querySelector('#aiCodeLangInp')?.value || 'English',
      text: container.querySelector('#aiTextInp')?.value || '',
      question: container.querySelector('#aiQuestionInp')?.value || '',
      topic: container.querySelector('#aiTopicInp')?.value || '',
      difficulty: container.querySelector('#aiDiffInp')?.value || 'Medium',
      count: container.querySelector('#aiCountInp')?.value || 5,
      mode: container.querySelector('#aiCodeModeInp')?.value || 'Explain & Debug',
      code: container.querySelector('#aiCodeInp')?.value || '',
      fromLang: container.querySelector('#aiFromLangInp')?.value || 'English',
      toLang: container.querySelector('#aiToLangInp')?.value || 'Tamil',
      subjects: container.querySelector('#aiSubjectsInp')?.value || '',
      examDates: container.querySelector('#aiDatesInp')?.value || '',
      hoursPerDay: container.querySelector('#aiHoursInp')?.value || 3,
      subject: container.querySelector('#aiSubjectInp')?.value || '',
      duration: container.querySelector('#aiDurInp')?.value || '55 mins',
      syllabus: container.querySelector('#aiSyllabusInp')?.value || '',
      title: container.querySelector('#aiTitleInp')?.value || '',
      maxMarks: container.querySelector('#aiMaxMarksInp')?.value || 100,
      submissionText: container.querySelector('#aiSubTextInp')?.value || '',
      audience: container.querySelector('#aiAudInp')?.value || 'CSE Students',
      slides: container.querySelector('#aiSlidesInp')?.value || 8,
      ocrText: container.querySelector('#aiOcrInp')?.value || '',
      imageBase64: extractedImageBase64,
      mimeType: extractedImageMime,
      skills: container.querySelector('#aiSkillsInp')?.value || '',
      interests: container.querySelector('#aiInterestsInp')?.value || '',
      goals: container.querySelector('#aiGoalsInp')?.value || '',
    };

    try {
      const res = await fetch('/api/ai/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify({ toolId: activeAiToolId, input }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const resHost = container.querySelector('#aiResultHost');
        resHost.classList.remove('hidden');
        resHost.innerHTML = `<div class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">${esc(data.error || 'AI request failed.')}</div>`;
        showToast(data.error || 'AI request failed', 'error');
        return;
      }
      if (!aiToolThreads[activeAiToolId]) aiToolThreads[activeAiToolId] = [];
      aiToolThreads[activeAiToolId].push({
        prompt: input.prompt || input.topic || input.subject || input.title || '',
        data,
        input,
        createdAt: new Date().toISOString(),
      });
      renderInteractiveOutput(activeAiToolId, data, input);
      await loadStatus();
    } catch {
      showToast('Network error calling AI service.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  await loadStatus();
  if (activeAiToolId) {
    openToolWorkspace(activeAiToolId);
  }
}
