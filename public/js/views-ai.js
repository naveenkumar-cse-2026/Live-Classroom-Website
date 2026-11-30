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

let activeConversationId = null;
let activeAiToolId = 'study-assistant';
let sidebarOpenMobile = false;
let showToolOptions = false;
let toolSearchQuery = '';

async function extractPdfTextWithPdfJs(file) {
  if (!window.pdfjsLib) throw new Error('PDF.js library not loaded.');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  let fullText = '';
  const maxPages = Math.min(pdf.numPages, 15);
  for (let i = 1; i <= maxPages; i += 1) {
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

// Safe Markdown + Code Block renderer
function formatMarkdownHtml(rawText) {
  const text = String(rawText || '');
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const inner = part.slice(3, -3);
        const firstNewline = inner.indexOf('\n');
        const lang = firstNewline > -1 ? inner.slice(0, firstNewline).trim() : '';
        const code = firstNewline > -1 ? inner.slice(firstNewline + 1) : inner;
        return `
          <div class="my-2.5 rounded-xl overflow-hidden border border-slate-800 bg-[#0F172A] text-slate-100">
            <div class="flex items-center justify-between px-3 py-1.5 bg-slate-800/80 text-[10px] font-mono text-slate-300">
              <span>${esc(lang || 'code')}</span>
              <button type="button" data-copy-code class="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white transition-colors">Copy</button>
            </div>
            <pre class="p-3 text-xs font-mono overflow-x-auto leading-relaxed"><code>${esc(code)}</code></pre>
          </div>
        `;
      }
      // Escape HTML first, then apply safe inline markdown
      let html = esc(part);
      html = html.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-slate-100 text-[#0F172A] font-mono text-[11px]">$1</code>');
      html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-[#0F172A]">$1</strong>');
      html = html.replace(/^### (.+)$/gm, '<h4 class="font-headline font-bold text-sm text-[#0F172A] mt-3 mb-1">$1</h4>');
      html = html.replace(/^## (.+)$/gm, '<h3 class="font-headline font-bold text-base text-[#0F172A] mt-3 mb-1">$1</h3>');
      html = html.replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>');
      html = html.replace(/\n/g, '<br />');
      return html;
    })
    .join('');
}

function renderSpecialToolInputsHtml(toolId) {
  switch (toolId) {
    case 'pdf-summarizer':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div class="flex flex-col gap-1">
            <label class="text-[11px] font-semibold text-slate-600">Upload PDF (Local PDF.js)</label>
            <input id="aiPdfFileInp" type="file" accept=".pdf" class="text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-blue-50 file:text-[#2563EB] file:font-semibold" />
            <span id="aiPdfStatus" class="text-[10px] font-mono text-slate-500">Extracted locally in browser</span>
          </div>
          <textarea id="aiTextInp" rows="2" placeholder="Extracted PDF text or paste notes..." class="glass-input px-2.5 py-1.5 text-xs font-mono"></textarea>
        </div>`;
    case 'quiz-generator':
      return `
        <div class="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <input id="aiTopicInp" type="text" placeholder="Topic (e.g. C Pointers)" class="glass-input px-2.5 py-1.5 text-xs" />
          <select id="aiDiffInp" class="glass-input px-2.5 py-1.5 text-xs">
            <option value="Easy">Easy</option>
            <option value="Medium" selected>Medium</option>
            <option value="Hard">Hard</option>
          </select>
          <input id="aiCountInp" type="number" min="3" max="10" value="5" class="glass-input px-2.5 py-1.5 text-xs font-mono" />
        </div>`;
    case 'image-homework-solver':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div class="flex flex-col gap-1">
            <label class="text-[11px] font-semibold text-slate-600">Upload Image / Handwritten Notes (OCR)</label>
            <input id="aiImgFileInp" type="file" accept="image/*" class="text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-blue-50 file:text-[#2563EB] file:font-semibold" />
            <span id="aiOcrStatus" class="text-[10px] font-mono text-slate-500">Runs Tesseract.js OCR locally</span>
          </div>
          <textarea id="aiOcrInp" rows="2" placeholder="OCR text appears here..." class="glass-input px-2.5 py-1.5 text-xs font-mono"></textarea>
        </div>`;
    case 'coding-assistant':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <select id="aiCodeLangInp" class="glass-input px-2.5 py-1.5 text-xs">
            <option value="C">C</option>
            <option value="Python">Python</option>
            <option value="JavaScript">JavaScript</option>
            <option value="Java">Java</option>
            <option value="SQL">SQL</option>
          </select>
          <select id="aiCodeModeInp" class="glass-input px-2.5 py-1.5 text-xs">
            <option value="Explain & Debug">Explain & Debug</option>
            <option value="Write Clean Code">Write Clean Code</option>
            <option value="Optimize Time Complexity">Optimize Complexity</option>
          </select>
          <textarea id="aiCodeInp" rows="2" placeholder="Paste code snippet (optional)..." class="sm:col-span-2 glass-input px-2.5 py-1.5 text-xs font-mono"></textarea>
        </div>`;
    case 'study-planner':
      return `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <input id="aiSubjectsInp" type="text" placeholder="Subjects (e.g. DSA, OS, DBMS)" class="glass-input px-2.5 py-1.5 text-xs" />
          <input id="aiDatesInp" type="text" placeholder="Exam dates" class="glass-input px-2.5 py-1.5 text-xs" />
          <input id="aiHoursInp" type="number" min="1" max="14" value="3" placeholder="Hours/day" class="glass-input px-2.5 py-1.5 text-xs font-mono" />
        </div>`;
    case 'study-assistant':
    default:
      return `
        <div class="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
          <span class="text-[11px] font-semibold text-slate-600">Response Language:</span>
          <select id="aiLangInp" class="glass-input px-2.5 py-1 text-xs">
            <option value="English">English</option>
            <option value="Tamil">Tamil (தமிழ்)</option>
            <option value="Bilingual Tamil + English">Bilingual (Tamil + English)</option>
          </select>
        </div>`;
  }
}

export async function renderAiHubView(container, mode = 'student') {
  const token = getAuthTokenForMode(mode);
  const currentSession = mode === 'student' ? store.getSession() : store.getAdminSession();
  const userInitial = (currentSession?.name || 'U').slice(0, 1).toUpperCase();

  const shellStart = mode === 'student'
    ? `<div class="min-h-screen pb-20 lg:pb-0 bg-[#F8FAFC]">`
    : `<div class="min-h-screen flex bg-[#F8FAFC]">${renderAdminSidebar('ai-hub')}<div class="flex-1 min-w-0">`;

  const shellEnd = mode === 'student'
    ? `</div>${renderStudentBottomNav('ai-hub')}`
    : `</div></div>`;

  container.innerHTML = `
    ${shellStart}
      <div class="max-w-7xl mx-auto h-[calc(100vh-4.5rem)] lg:h-[calc(100vh-1.5rem)] p-2 sm:p-4 flex flex-col">
        <div class="flex-1 min-h-0 rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden flex relative">
          <!-- Collapsible Chat History Sidebar -->
          <aside id="aiChatSidebar" class="${sidebarOpenMobile ? 'flex' : 'hidden'} md:flex flex-col w-72 shrink-0 border-r border-slate-200 bg-slate-50/70 z-20 ${sidebarOpenMobile ? 'absolute inset-y-0 left-0 shadow-2xl' : ''}">
            <div class="p-3 border-b border-slate-200 flex items-center gap-2">
              ${mode !== 'student' ? renderMobileMenuButton() : ''}
              <button id="aiNewChatBtn" type="button" class="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors">
                <span class="material-symbols-outlined text-[16px]">add</span>
                <span>New Chat</span>
              </button>
              <button id="aiCloseSidebarMobile" type="button" class="md:hidden w-8 h-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-500">
                <span class="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <!-- Thread List -->
            <div class="flex-1 overflow-y-auto p-2.5 space-y-4">
              <div>
                <p class="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Saved Conversations</p>
                <div id="aiThreadsList" class="space-y-1 text-xs">
                  <div class="px-2 py-2 text-slate-400">Loading history...</div>
                </div>
              </div>

              <div class="pt-2 border-t border-slate-200">
                <div class="px-2 flex items-center justify-between mb-1.5">
                  <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">AI Tools (25)</p>
                </div>
                <input id="aiSidebarToolSearch" type="search" value="${esc(toolSearchQuery)}" placeholder="Filter AI tools..." class="w-full mb-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs focus:outline-none focus:border-[#2563EB]" />
                <div id="aiSidebarToolsList" class="space-y-1 max-h-56 overflow-y-auto pr-1"></div>
              </div>
            </div>
          </aside>

          <!-- Main ChatGPT-style Conversation Pane -->
          <main class="flex-1 min-w-0 flex flex-col bg-white">
            <!-- Top Bar -->
            <header class="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-white">
              <div class="flex items-center gap-2.5 min-w-0">
                <button id="aiToggleSidebarBtn" type="button" class="md:hidden w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50">
                  <span class="material-symbols-outlined text-[19px]">menu_open</span>
                </button>
                <div class="w-8 h-8 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                  <span id="aiActiveToolIcon" class="material-symbols-outlined text-[18px]">auto_awesome</span>
                </div>
                <div class="min-w-0">
                  <h1 id="aiActiveHeaderTitle" class="font-headline font-bold text-sm text-[#0F172A] truncate">AI Study Assistant</h1>
                  <p id="aiActiveHeaderSub" class="text-[11px] text-slate-500 truncate">Persistent multi-turn Gemini workspace</p>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <span id="aiKeyPill" class="px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold bg-slate-50 border-slate-200 text-slate-600">Checking Gemini...</span>
                <span id="aiQuotaPill" class="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold text-slate-700">-- / --</span>
                <button id="aiToggleOptionsBtn" type="button" class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                  <span class="material-symbols-outlined text-[14px]">tune</span>
                  <span>Tool Options</span>
                </button>
                <button id="aiExportChatBtn" type="button" class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                  <span class="material-symbols-outlined text-[14px]">download</span>
                  <span class="hidden sm:inline">Export</span>
                </button>
              </div>
            </header>

            <!-- Scrollable Messages Container -->
            <div id="aiMessagesViewport" class="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4 bg-[#F8FAFC]/50">
              <div class="py-12 text-center text-xs text-slate-400">Initializing AI workspace...</div>
            </div>

            <!-- Composer Footer -->
            <div class="p-3 sm:p-4 border-t border-slate-200 bg-white space-y-2.5">
              <div id="aiSpecialInputsHost" class="${showToolOptions ? '' : 'hidden'}"></div>
              <form id="aiChatComposerForm" class="flex items-end gap-2">
                <button id="aiVoiceBtn" type="button" title="Voice input" class="w-10 h-10 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 shrink-0">
                  <span class="material-symbols-outlined text-[19px]">mic</span>
                </button>
                <div class="flex-1 relative">
                  <textarea id="aiComposerInput" rows="1" placeholder="Message AI Classroom Tutor... (Enter to send, Shift+Enter for new line)" class="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#2563EB] focus:outline-none px-4 py-2.5 text-sm text-[#0F172A] max-h-36"></textarea>
                </div>
                <button id="aiSendBtn" type="submit" class="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors">
                  <span class="material-symbols-outlined text-[17px]">send</span>
                  <span class="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </main>
        </div>
      </div>
    ${shellEnd}
  `;

  if (mode !== 'student') bindAdminSidebarToggle(container);

  let statusData = {
    tools: [],
    threads: [],
    conversations: [],
    geminiConfigured: false,
    geminiHealthy: false,
    geminiModel: 'gemini-3.8-flash',
    usedToday: 0,
    dailyLimit: 40,
  };
  let isSending = false;
  let localPendingMessages = null;
  let extractedImageBase64 = null;
  let extractedImageMime = 'image/jpeg';

  function allowedForMode(tool) {
    if (mode === 'student') return tool.roles.includes('student');
    if (mode === 'teacher') return tool.category === 'teacher' || tool.category === 'advanced' || tool.id === 'semantic-search';
    return true;
  }

  function getActiveThread() {
    if (!activeConversationId) return null;
    return (statusData.threads || []).find((t) => t.id === activeConversationId) || null;
  }

  function getActiveTool() {
    return (statusData.tools || []).find((t) => t.id === activeAiToolId)
      || (statusData.tools || [])[0]
      || { id: 'study-assistant', name: 'AI Study Assistant', desc: 'Ask any academic question', icon: 'school' };
  }

  function renderHeader() {
    const tool = getActiveTool();
    const thread = getActiveThread();
    const titleEl = container.querySelector('#aiActiveHeaderTitle');
    const subEl = container.querySelector('#aiActiveHeaderSub');
    const iconEl = container.querySelector('#aiActiveToolIcon');
    if (titleEl) titleEl.textContent = thread ? thread.title : tool.name;
    if (subEl) subEl.textContent = thread ? `${tool.name} · ${thread.messages?.length || 0} messages` : tool.desc;
    if (iconEl) iconEl.textContent = tool.icon || 'auto_awesome';

    const qPill = container.querySelector('#aiQuotaPill');
    const kPill = container.querySelector('#aiKeyPill');
    if (qPill) qPill.textContent = `${statusData.usedToday || 0}/${statusData.dailyLimit || 40} today`;
    if (kPill) {
      if (!statusData.geminiConfigured) {
        kPill.textContent = 'GEMINI_API_KEY Not Set';
        kPill.className = 'px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold bg-amber-50 border-amber-200 text-amber-800';
      } else if (statusData.geminiHealthy) {
        kPill.textContent = `Gemini Connected (${statusData.geminiModel || 'gemini-3.8-flash'})`;
        kPill.className = 'px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold bg-emerald-50 border-emerald-200 text-emerald-700';
      } else {
        kPill.textContent = 'Gemini Busy';
        kPill.title = statusData.geminiStatusReason || 'Upstream AI service busy';
        kPill.className = 'px-2.5 py-1 rounded-full border font-mono text-[10px] font-semibold bg-amber-50 border-amber-200 text-amber-800';
      }
    }
  }

  function renderSidebar() {
    const threadsHost = container.querySelector('#aiThreadsList');
    const toolsHost = container.querySelector('#aiSidebarToolsList');
    const threads = statusData.threads || [];

    if (threadsHost) {
      if (!threads.length) {
        threadsHost.innerHTML = '<div class="px-2 py-3 text-[11px] text-slate-400">No saved chats yet. Ask a question to start!</div>';
      } else {
        threadsHost.innerHTML = threads.map((t) => {
          const isActive = t.id === activeConversationId;
          return `
            <div class="group flex items-center gap-1 rounded-xl px-2.5 py-2 cursor-pointer transition-colors ${isActive ? 'bg-blue-50 text-[#2563EB] font-semibold' : 'text-slate-700 hover:bg-slate-200/60'}" data-select-thread="${esc(t.id)}">
              <span class="material-symbols-outlined text-[15px] shrink-0">chat_bubble_outline</span>
              <span class="flex-1 truncate text-xs">${esc(t.title || 'New Chat')}</span>
              <button type="button" data-delete-thread="${esc(t.id)}" title="Delete chat" class="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-md hover:bg-rose-100 hover:text-rose-600 flex items-center justify-center transition-opacity">
                <span class="material-symbols-outlined text-[14px]">delete</span>
              </button>
            </div>
          `;
        }).join('');

        threadsHost.querySelectorAll('[data-select-thread]').forEach((row) => {
          row.addEventListener('click', (e) => {
            if (e.target.closest('[data-delete-thread]')) return;
            const id = row.dataset.selectThread;
            const found = threads.find((t) => t.id === id);
            if (!found) return;
            activeConversationId = found.id;
            activeAiToolId = found.toolId || 'study-assistant';
            localPendingMessages = null;
            sidebarOpenMobile = false;
            container.querySelector('#aiChatSidebar')?.classList.add('hidden');
            renderAll();
          });
        });

        threadsHost.querySelectorAll('[data-delete-thread]').forEach((btn) => {
          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const id = btn.dataset.deleteThread;
            await fetch(`/api/ai/threads?id=${encodeURIComponent(id)}`, {
              method: 'DELETE',
              headers: { 'X-Auth-Token': token },
            }).catch(() => {});
            statusData.threads = (statusData.threads || []).filter((t) => t.id !== id);
            if (activeConversationId === id) {
              activeConversationId = null;
              localPendingMessages = null;
            }
            showToast('Conversation deleted.', 'info');
            renderAll();
          });
        });
      }
    }

    if (toolsHost) {
      const q = toolSearchQuery.toLowerCase();
      const tools = (statusData.tools || []).filter(
        (t) => allowedForMode(t) && (!q || t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q))
      );
      toolsHost.innerHTML = tools.map((t) => `
        <button type="button" data-pick-tool="${esc(t.id)}" class="w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${activeAiToolId === t.id ? 'bg-[#2563EB] text-white font-semibold' : 'text-slate-600 hover:bg-slate-200/70'}">
          <span class="material-symbols-outlined text-[15px] shrink-0">${esc(t.icon || 'auto_awesome')}</span>
          <span class="truncate">${esc(t.name)}</span>
        </button>
      `).join('');

      toolsHost.querySelectorAll('[data-pick-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeAiToolId = btn.dataset.pickTool;
          activeConversationId = null;
          localPendingMessages = null;
          showToolOptions = ['pdf-summarizer', 'quiz-generator', 'image-homework-solver', 'coding-assistant', 'study-planner'].includes(activeAiToolId);
          sidebarOpenMobile = false;
          container.querySelector('#aiChatSidebar')?.classList.add('hidden');
          renderAll();
        });
      });
    }
  }

  function renderToolOptionsPanel() {
    const host = container.querySelector('#aiSpecialInputsHost');
    if (!host) return;
    host.classList.toggle('hidden', !showToolOptions);
    if (!showToolOptions) return;
    host.innerHTML = renderSpecialToolInputsHtml(activeAiToolId);

    host.querySelector('#aiPdfFileInp')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const st = host.querySelector('#aiPdfStatus');
      st.textContent = 'Extracting PDF text...';
      try {
        const txt = await extractPdfTextWithPdfJs(f);
        host.querySelector('#aiTextInp').value = txt;
        st.textContent = `Extracted ${txt.length} chars`;
      } catch (err) {
        st.textContent = err.message;
      }
    });

    host.querySelector('#aiImgFileInp')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const st = host.querySelector('#aiOcrStatus');
      st.textContent = 'Running OCR...';
      try {
        extractedImageMime = f.type || 'image/jpeg';
        const b64 = await fileToBase64(f);
        extractedImageBase64 = b64.includes(',') ? b64.split(',')[1] : b64;
        const ocr = await extractImageOcrWithTesseract(f);
        host.querySelector('#aiOcrInp').value = ocr;
        st.textContent = ocr ? `OCR extracted ${ocr.length} chars` : 'Image attached';
      } catch {
        st.textContent = 'Image attached';
      }
    });
  }

  function renderMessages() {
    const viewport = container.querySelector('#aiMessagesViewport');
    if (!viewport) return;
    const thread = getActiveThread();
    const messages = localPendingMessages || (thread ? thread.messages || [] : []);

    if (!messages.length && !isSending) {
      const starters = mode === 'student'
        ? [
            'What is an algorithm? Explain with time complexity.',
            'Write a C program for Binary Search and explain each step.',
            'Create a 7-day revision plan for Data Structures & OS.',
            'Explain Normalization (1NF, 2NF, 3NF) with examples.',
          ]
        : [
            'Draft a 55-minute lesson plan on Graph Traversal (BFS & DFS).',
            'Generate 5 medium-level MCQs on Operating Systems Deadlocks.',
            'Write a concise parent-student notice about upcoming internal exams.',
            'Suggest active learning activities for CSE 1st Year students.',
          ];

      viewport.innerHTML = `
        <div class="max-w-2xl mx-auto py-8 sm:py-14 text-center space-y-5">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center shadow-sm">
            <span class="material-symbols-outlined text-[30px]">auto_awesome</span>
          </div>
          <div>
            <h2 class="font-headline text-xl font-bold text-[#0F172A]">How can I help you learn today?</h2>
            <p class="text-xs text-slate-500 mt-1">Your conversations are saved automatically so you can continue anytime.</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
            ${starters.map((s) => `
              <button type="button" data-starter-prompt="${esc(s)}" class="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/30 text-xs text-slate-700 font-medium transition-all">
                ${esc(s)}
              </button>
            `).join('')}
          </div>
        </div>
      `;

      viewport.querySelectorAll('[data-starter-prompt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const inp = container.querySelector('#aiComposerInput');
          if (inp) {
            inp.value = btn.dataset.starterPrompt;
            submitMessage();
          }
        });
      });
      return;
    }

    const bubblesHtml = messages.map((m, idx) => {
      const msgRole = m.role || m.sender || 'assistant';
      const msgText = String(m.content ?? m.text ?? '');
      if (msgRole === 'user') {
        return `
          <div class="flex justify-end gap-2.5">
            <div class="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-br-sm bg-[#2563EB] text-white px-4 py-3 text-sm leading-relaxed shadow-sm">
              ${esc(msgText)}
            </div>
            <div class="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-1">${esc(userInitial)}</div>
          </div>
        `;
      }
      const renderedBody = msgText.trim()
        ? formatMarkdownHtml(msgText)
        : '<p class="text-xs text-rose-600 font-medium">No response text was returned for this turn. Click Regenerate to try again.</p>';
      return `
        <div class="flex justify-start gap-2.5">
          <div class="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-[#2563EB] flex items-center justify-center shrink-0 mt-1">
            <span class="material-symbols-outlined text-[16px]">smart_toy</span>
          </div>
          <div class="max-w-[88%] sm:max-w-[80%] rounded-2xl rounded-bl-sm bg-white border border-slate-200 px-4 py-3 text-sm text-[#334155] leading-relaxed shadow-sm space-y-2">
            <div class="prose-sm max-w-none">${renderedBody}</div>
            <div class="flex items-center gap-3 pt-1.5 border-t border-slate-100 text-[11px] text-slate-400">
              <button type="button" data-copy-msg="${idx}" class="hover:text-[#0F172A] flex items-center gap-1">
                <span class="material-symbols-outlined text-[13px]">content_copy</span>Copy
              </button>
              <button type="button" data-regen-msg="${idx}" class="hover:text-[#2563EB] flex items-center gap-1">
                <span class="material-symbols-outlined text-[13px]">refresh</span>Regenerate
              </button>
              ${m.model ? `<span class="ml-auto font-mono text-[10px]">${esc(m.model)}</span>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    const typingHtml = isSending
      ? `
        <div class="flex justify-start gap-2.5">
          <div class="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-[#2563EB] flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
          </div>
          <div class="rounded-2xl rounded-bl-sm bg-white border border-slate-200 px-4 py-3 text-xs text-slate-500 font-medium">
            Gemini is thinking...
          </div>
        </div>
      `
      : '';

    viewport.innerHTML = `<div class="max-w-3xl mx-auto space-y-4">${bubblesHtml}${typingHtml}</div>`;
    viewport.scrollTop = viewport.scrollHeight;

    viewport.querySelectorAll('[data-copy-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.closest('div').nextElementSibling?.textContent || '';
        navigator.clipboard?.writeText(code);
        showToast('Code copied to clipboard.', 'success');
      });
    });

    viewport.querySelectorAll('[data-copy-msg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = messages[Number(btn.dataset.copyMsg)];
        if (msg) {
          navigator.clipboard?.writeText(msg.content ?? msg.text ?? '');
          showToast('Response copied.', 'success');
        }
      });
    });

    viewport.querySelectorAll('[data-regen-msg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.regenMsg);
        const prevUser = messages.slice(0, idx).reverse().find((m) => (m.role || m.sender) === 'user');
        if (prevUser) {
          const inp = container.querySelector('#aiComposerInput');
          if (inp) {
            inp.value = prevUser.content ?? prevUser.text ?? '';
            submitMessage();
          }
        }
      });
    });
  }

  function renderAll() {
    renderHeader();
    renderSidebar();
    renderToolOptionsPanel();
    renderMessages();
  }

  async function loadStatus() {
    try {
      const res = await fetch(`/api/ai/status?_t=${Date.now()}`, {
        headers: { 'X-Auth-Token': token },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        statusData = data;
        if (!activeConversationId && Array.isArray(data.threads) && data.threads.length > 0) {
          // Keep activeConversationId null if user clicked New Chat, otherwise restore latest on first load
        }
      }
    } catch {}
    renderAll();
  }

  async function submitMessage() {
    if (isSending) return;
    const inp = container.querySelector('#aiComposerInput');
    const promptText = (inp?.value || '').trim();
    const extraText = container.querySelector('#aiTextInp')?.value || '';
    const extraTopic = container.querySelector('#aiTopicInp')?.value || '';
    const extraCode = container.querySelector('#aiCodeInp')?.value || '';
    const extraOcr = container.querySelector('#aiOcrInp')?.value || '';

    if (!promptText && !extraText && !extraTopic && !extraCode && !extraOcr) {
      showToast('Please enter a message or question.', 'warning');
      return;
    }

    const displayPrompt = promptText || extraTopic || 'Analyze attached input';
    const currentThread = getActiveThread();
    localPendingMessages = [
      ...(currentThread?.messages || []),
      { role: 'user', content: displayPrompt, createdAt: new Date().toISOString() },
    ];
    if (inp) {
      inp.value = '';
      inp.style.height = 'auto';
    }
    isSending = true;
    renderMessages();

    const inputPayload = {
      conversationId: activeConversationId,
      prompt: promptText,
      language: container.querySelector('#aiLangInp')?.value || container.querySelector('#aiCodeLangInp')?.value || 'English',
      text: extraText,
      topic: extraTopic,
      difficulty: container.querySelector('#aiDiffInp')?.value || 'Medium',
      count: container.querySelector('#aiCountInp')?.value || 5,
      mode: container.querySelector('#aiCodeModeInp')?.value || 'Explain & Debug',
      code: extraCode,
      subjects: container.querySelector('#aiSubjectsInp')?.value || '',
      examDates: container.querySelector('#aiDatesInp')?.value || '',
      hoursPerDay: container.querySelector('#aiHoursInp')?.value || 3,
      ocrText: extraOcr,
      imageBase64: extractedImageBase64,
      mimeType: extractedImageMime,
    };

    try {
      const res = await fetch('/api/ai/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify({ toolId: activeAiToolId, input: inputPayload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showToast(data.error || 'AI request failed.', 'error');
        localPendingMessages = [
          ...localPendingMessages,
          { role: 'assistant', content: `Error: ${data.error || 'Unable to reach Gemini right now.'}` },
        ];
      } else {
        if (data.conversationId) activeConversationId = data.conversationId;
        if (data.thread) {
          const idx = (statusData.threads || []).findIndex((t) => t.id === data.thread.id);
          if (idx >= 0) statusData.threads[idx] = data.thread;
          else statusData.threads = [data.thread, ...(statusData.threads || [])];
        }
        statusData.usedToday = data.usedToday ?? statusData.usedToday;
        statusData.dailyLimit = data.dailyLimit ?? statusData.dailyLimit;
        localPendingMessages = null;
      }
    } catch {
      showToast('Network error calling AI service.', 'error');
    } finally {
      isSending = false;
      renderAll();
    }
  }

  // Event Bindings
  container.querySelector('#aiNewChatBtn')?.addEventListener('click', () => {
    activeConversationId = null;
    localPendingMessages = null;
    sidebarOpenMobile = false;
    container.querySelector('#aiChatSidebar')?.classList.add('hidden');
    renderAll();
    container.querySelector('#aiComposerInput')?.focus();
  });

  container.querySelector('#aiToggleSidebarBtn')?.addEventListener('click', () => {
    sidebarOpenMobile = !sidebarOpenMobile;
    container.querySelector('#aiChatSidebar')?.classList.toggle('hidden', !sidebarOpenMobile);
  });

  container.querySelector('#aiCloseSidebarMobile')?.addEventListener('click', () => {
    sidebarOpenMobile = false;
    container.querySelector('#aiChatSidebar')?.classList.add('hidden');
  });

  container.querySelector('#aiToggleOptionsBtn')?.addEventListener('click', () => {
    showToolOptions = !showToolOptions;
    renderToolOptionsPanel();
  });

  container.querySelector('#aiSidebarToolSearch')?.addEventListener('input', (e) => {
    toolSearchQuery = e.target.value;
    renderSidebar();
  });

  container.querySelector('#aiExportChatBtn')?.addEventListener('click', () => {
    const thread = getActiveThread();
    const msgs = localPendingMessages || thread?.messages || [];
    if (!msgs.length) return showToast('No messages to export yet.', 'info');
    const md = msgs.map((m) => `### ${(m.role || m.sender) === 'user' ? 'You' : 'AI Tutor'}\n\n${m.content ?? m.text ?? ''}\n`).join('\n---\n\n');
    downloadTextFile(`${(thread?.title || 'ai-chat').replace(/[^a-z0-9-_]/gi, '_')}.md`, md);
    showToast('Chat exported as Markdown.', 'success');
  });

  const composer = container.querySelector('#aiComposerInput');
  composer?.addEventListener('input', () => {
    composer.style.height = 'auto';
    composer.style.height = `${Math.min(composer.scrollHeight, 144)}px`;
  });
  composer?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  });

  container.querySelector('#aiChatComposerForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitMessage();
  });

  container.querySelector('#aiVoiceBtn')?.addEventListener('click', () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return showToast('Voice recognition is not supported in this browser.', 'warning');
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript || '';
      if (composer && text) {
        composer.value = (composer.value ? `${composer.value} ` : '') + text;
        composer.dispatchEvent(new Event('input'));
      }
    };
    rec.start();
    showToast('Listening... speak your question.', 'info');
  });

  await loadStatus();
}
