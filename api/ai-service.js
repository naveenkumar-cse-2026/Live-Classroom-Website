/**
 * Centralized Server-Side AI Service — Live AI Classroom (25 Capabilities)
 * - Uses Google Gemini Interactions API with free-tier model (gemini-3.8-flash) & text-embedding-004
 * - Enforces role-based tool access, rate limiting, per-user daily quota, and usage logging
 * - NEVER exposes GEMINI_API_KEY to the frontend
 * - NEVER fakes AI output when API key is missing or quota is exhausted
 */

const crypto = require('crypto');

const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
const GEMINI_FALLBACK_MODELS = (process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite,gemini-3.1-flash-lite')
  .split(',')
  .map((s) => s.trim())
  .filter((m) => m && m !== GEMINI_MODEL);
const INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const MAX_RETRY_ATTEMPTS = 3;
let _healthCache = { checkedAt: 0, result: null };

const RATE_WINDOW_MS = 60 * 1000;
const MAX_REQ_PER_MIN = 15;
const DAILY_QUOTA = { student: 40, teacher: 100, admin: 120 };
const _rateBuckets = new Map();

const TOOL_CATALOG = [
  // A. STUDENT AI (8)
  { id: 'study-assistant', category: 'student', roles: ['student', 'admin'], name: 'AI Study Assistant', icon: 'school', desc: 'Bilingual (English/Tamil) academic Q&A with examples and history.' },
  { id: 'pdf-summarizer', category: 'student', roles: ['student', 'admin'], name: 'AI PDF Summarizer', icon: 'picture_as_pdf', desc: 'Extract PDF notes, generate summaries, key points & Q&A.' },
  { id: 'quiz-generator', category: 'student', roles: ['student', 'admin'], name: 'AI Quiz Generator', icon: 'quiz', desc: 'MCQs, True/False & short answers with difficulty and scoring.' },
  { id: 'notes-explainer', category: 'student', roles: ['student', 'admin'], name: 'AI Notes Explainer', icon: 'lightbulb', desc: 'Explain complex topics in simple language with key points.' },
  { id: 'coding-assistant', category: 'student', roles: ['student', 'admin'], name: 'AI Coding Assistant', icon: 'code', desc: 'Explain, debug & get hints for C, C++, Python, Java & JS.' },
  { id: 'translator', category: 'student', roles: ['student', 'admin'], name: 'AI Language Translator', icon: 'translate', desc: 'Translate study content between Tamil, English & more.' },
  { id: 'flashcards', category: 'student', roles: ['student', 'admin'], name: 'AI Flashcard Generator', icon: 'style', desc: 'Generate interactive Q&A flashcards for quick revision.' },
  { id: 'exam-planner', category: 'student', roles: ['student', 'admin'], name: 'AI Exam Prep Planner', icon: 'event_note', desc: 'Build editable study schedules from syllabus & exam dates.' },

  // B. TEACHER AI (5)
  { id: 'lesson-planner', category: 'teacher', roles: ['admin', 'teacher'], name: 'AI Lesson Planner', icon: 'menu_book', desc: 'Structured lesson plans with learning objectives & activities.' },
  { id: 'question-paper', category: 'teacher', roles: ['admin', 'teacher'], name: 'AI Question Paper Generator', icon: 'description', desc: 'Generate 2-mark, 5-mark & 10-mark model papers for approval.' },
  { id: 'assignment-evaluator', category: 'teacher', roles: ['admin', 'teacher'], name: 'AI Assignment Evaluator', icon: 'grading', desc: 'Suggested marks & constructive feedback (requires approval).' },
  { id: 'lecture-transcription', category: 'teacher', roles: ['admin', 'teacher'], name: 'AI Lecture Transcription', icon: 'graphic_eq', desc: 'Speech-to-text & lecture summary with key takeaways.' },
  { id: 'ppt-generator', category: 'teacher', roles: ['admin', 'teacher'], name: 'AI PPT Generator', icon: 'slideshow', desc: 'Generate slide outlines & speaker notes with export.' },

  // C. ADMIN AI (5)
  { id: 'performance-analyzer', category: 'admin', roles: ['admin'], name: 'AI Student Performance Analyzer', icon: 'analytics', desc: 'Analyze authorized academic records & identify focus subjects.' },
  { id: 'attendance-insights', category: 'admin', roles: ['admin'], name: 'AI Attendance Insights', icon: 'fact_check', desc: 'Identify low-attendance alerts without modifying official records.' },
  { id: 'college-helpdesk', category: 'admin', roles: ['admin'], name: 'AI College Helpdesk', icon: 'support_agent', desc: 'Query notices, assignments & official timetable safely.' },
  { id: 'smart-notifications', category: 'admin', roles: ['admin'], name: 'AI Smart Notifications', icon: 'notifications_active', desc: 'Draft deadline, exam & notice reminders for approval.' },
  { id: 'timetable-assistant', category: 'admin', roles: ['admin'], name: 'AI Timetable Assistant', icon: 'calendar_view_week', desc: 'Detect schedule conflicts & suggest fixes without overwriting.' },

  // D. ADVANCED AI (4)
  { id: 'voice-assistant', category: 'advanced', roles: ['student', 'admin', 'teacher'], name: 'AI Voice Assistant', icon: 'mic', desc: 'Voice input + text-to-speech responses with text fallback.' },
  { id: 'image-solver', category: 'advanced', roles: ['student', 'admin', 'teacher'], name: 'AI Image Question Solver', icon: 'document_scanner', desc: 'OCR/Vision extraction & step-by-step question solving.' },
  { id: 'career-guidance', category: 'advanced', roles: ['student', 'admin'], name: 'AI Career Guidance', icon: 'explore', desc: 'Skill-based learning paths, projects & realistic guidance.' },
  { id: 'plagiarism-checker', category: 'advanced', roles: ['admin', 'teacher'], name: 'AI Plagiarism Similarity Checker', icon: 'plagiarism', desc: 'Compare submissions against stored texts & highlight overlaps.' },

  // E. SMART LEARNING AI (3)
  { id: 'personalized-learning', category: 'smart', roles: ['student', 'admin'], name: 'AI Personalized Learning', icon: 'psychology', desc: 'Topic recommendations from quiz history & user goals.' },
  { id: 'smart-recommendations', category: 'smart', roles: ['student', 'admin'], name: 'AI Smart Recommendations', icon: 'auto_awesome', desc: 'Recommend relevant uploaded college materials & courses.' },
  { id: 'semantic-search', category: 'smart', roles: ['student', 'admin', 'teacher'], name: 'AI Semantic Notes Search', icon: 'manage_search', desc: 'Meaning-based search across college notes with source citations.' },
];

function getGeminiApiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function checkRateLimit(userId) {
  const now = Date.now();
  const list = (_rateBuckets.get(userId) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (list.length >= MAX_REQ_PER_MIN) {
    return { allowed: false, error: `Rate limit exceeded (max ${MAX_REQ_PER_MIN} AI requests/minute). Please wait a moment.` };
  }
  list.push(now);
  _rateBuckets.set(userId, list);
  return { allowed: true };
}

function getDailyUsageCount(db, userId) {
  const today = new Date().toISOString().slice(0, 10);
  return (db.aiUsageLogs || []).filter(
    (l) => l && l.userId === userId && l.status === 'success' && String(l.createdAt || '').startsWith(today)
  ).length;
}

function extractInteractionText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data?.steps)) {
    const stepTexts = [];
    for (const step of data.steps) {
      if (!step) continue;
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const part of step.content) {
          if (part && (part.type === 'text' || typeof part.text === 'string') && part.text) {
            stepTexts.push(part.text);
          }
        }
      } else if (typeof step.text === 'string' && step.type !== 'thought') {
        stepTexts.push(step.text);
      }
    }
    if (stepTexts.length) return stepTexts.join('\n').trim();
  }
  if (Array.isArray(data?.outputs)) {
    const texts = data.outputs
      .filter((o) => o && (o.type === 'text' || typeof o.text === 'string'))
      .map((o) => o.text || '')
      .filter(Boolean);
    if (texts.length) return texts.join('\n').trim();
  }
  const candText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof candText === 'string' ? candText.trim() : '';
}

function classifyGeminiError(httpStatus, data, headers = null) {
  const errObj = data?.error || {};
  const rawMsg = String(errObj.message || data?.message || `Gemini Interactions API returned HTTP ${httpStatus}`);
  const statusStr = String(errObj.status || '').toUpperCase();
  const lowerMsg = rawMsg.toLowerCase();

  // Never retry invalid API key, permission, bad request, or invalid model errors
  if (httpStatus === 400 || httpStatus === 401 || httpStatus === 403 || httpStatus === 404) {
    return {
      statusCode: httpStatus,
      retryable: false,
      fallbackEligible: false,
      quotaExceeded: false,
      rawMsg,
      friendlyMsg: httpStatus === 401 || httpStatus === 403
        ? 'Gemini API authentication or permission failed. Please verify GEMINI_API_KEY on the server.'
        : rawMsg,
    };
  }

  // 429: Retry only when transient per-minute rate limit, NOT hard daily/billing quota exhaustion
  if (httpStatus === 429 || statusStr === 'RESOURCE_EXHAUSTED') {
    const isHardQuota = lowerMsg.includes('billing') || lowerMsg.includes('daily') || (lowerMsg.includes('quota') && !lowerMsg.includes('rate'));
    const retryAfterSec = headers?.get ? Number(headers.get('retry-after')) : 0;
    return {
      statusCode: 429,
      retryable: !isHardQuota,
      fallbackEligible: !isHardQuota,
      quotaExceeded: true,
      retryAfterMs: retryAfterSec > 0 && retryAfterSec <= 10 ? retryAfterSec * 1000 : 0,
      rawMsg,
      friendlyMsg: isHardQuota
        ? 'Gemini free-tier daily quota has been reached. Please try again later.'
        : 'Gemini free-tier rate limit reached. Please wait a minute and try again.',
    };
  }

  // 503 UNAVAILABLE (high demand) or 5xx transient server errors
  if (httpStatus === 503 || statusStr === 'UNAVAILABLE' || (httpStatus >= 500 && httpStatus < 600)) {
    return {
      statusCode: httpStatus === 503 ? 503 : httpStatus,
      retryable: true,
      fallbackEligible: true,
      quotaExceeded: false,
      rawMsg,
      friendlyMsg: 'AI service is temporarily experiencing high demand. Please try again in a moment.',
    };
  }

  return {
    statusCode: httpStatus || 502,
    retryable: false,
    fallbackEligible: false,
    quotaExceeded: false,
    rawMsg,
    friendlyMsg: rawMsg,
  };
}

function backoffWithJitterMs(attempt, minOverrideMs = 0) {
  const base = 700 * Math.pow(2, attempt); // 700ms, 1400ms
  const jitter = Math.floor(Math.random() * 350);
  return Math.max(minOverrideMs, base + jitter);
}

async function invokeModelWithRetry({ apiKey, model, input, systemInstruction = '', maxAttempts = MAX_RETRY_ATTEMPTS }) {
  let lastErr = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const bodyPayload = { model, input };
    if (systemInstruction) {
      bodyPayload.system_instruction = String(systemInstruction).slice(0, 4000);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(INTERACTIONS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify(bodyPayload),
      });
      clearTimeout(timeout);
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        const text = extractInteractionText(data);
        if (text) {
          return { ok: true, model, text };
        }
        lastErr = { statusCode: 502, retryable: true, fallbackEligible: true, rawMsg: 'Empty response from Gemini', friendlyMsg: 'AI returned an empty response.' };
      } else {
        lastErr = classifyGeminiError(res.status, data, res.headers);
        if (!lastErr.retryable) {
          return { ok: false, ...lastErr };
        }
      }
    } catch (err) {
      clearTimeout(timeout);
      lastErr = {
        statusCode: err?.name === 'AbortError' ? 504 : 502,
        retryable: true,
        fallbackEligible: true,
        rawMsg: err?.message || 'Network error',
        friendlyMsg: err?.name === 'AbortError' ? 'AI request timed out. Please try again.' : 'Temporary network error reaching AI service.',
      };
    }

    if (attempt < maxAttempts - 1) {
      await new Promise((r) => setTimeout(r, backoffWithJitterMs(attempt, lastErr?.retryAfterMs || 0)));
    }
  }
  return { ok: false, ...(lastErr || { statusCode: 503, fallbackEligible: true, rawMsg: 'All retries failed', friendlyMsg: 'AI service is temporarily unavailable.' }) };
}

async function callGeminiServer({ prompt, imageBase64 = null, mimeType = 'image/jpeg', systemInstruction = '' }) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      statusCode: 503,
      error: 'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Vercel Environment Variables (free Google AI Studio key) to enable live AI responses.',
    };
  }

  const textPrompt = String(prompt || '').slice(0, 20000);
  const input = imageBase64
    ? [
        { type: 'text', text: textPrompt },
        {
          type: 'image',
          data: String(imageBase64).replace(/^data:[^;]+;base64,/, ''),
          mime_type: mimeType || 'image/jpeg',
        },
      ]
    : textPrompt;

  const primaryRes = await invokeModelWithRetry({
    apiKey,
    model: GEMINI_MODEL,
    input,
    systemInstruction,
    maxAttempts: MAX_RETRY_ATTEMPTS,
  });
  if (primaryRes.ok) {
    return { ok: true, configured: true, model: primaryRes.model, text: primaryRes.text };
  }

  if (primaryRes.fallbackEligible && GEMINI_FALLBACK_MODELS.length > 0) {
    for (const fbModel of GEMINI_FALLBACK_MODELS) {
      const fbRes = await invokeModelWithRetry({
        apiKey,
        model: fbModel,
        input,
        systemInstruction,
        maxAttempts: 2,
      });
      if (fbRes.ok) {
        return { ok: true, configured: true, model: fbRes.model, fallbackUsed: true, text: fbRes.text };
      }
      if (fbRes.statusCode === 401 || fbRes.statusCode === 403) {
        return { ok: false, configured: true, statusCode: fbRes.statusCode, error: fbRes.friendlyMsg };
      }
    }
  }

  return {
    ok: false,
    configured: true,
    statusCode: primaryRes.statusCode || 503,
    quotaExceeded: Boolean(primaryRes.quotaExceeded),
    error: primaryRes.statusCode === 503
      ? 'AI service is temporarily experiencing high demand across primary and fallback models. Please try again in a minute.'
      : (primaryRes.friendlyMsg || primaryRes.rawMsg),
    rawError: primaryRes.rawMsg,
  };
}

async function checkGeminiHealth(force = false) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return { configured: false, healthy: false, activeModel: null, statusCode: 503, reason: 'GEMINI_API_KEY not configured' };
  }
  const now = Date.now();
  if (!force && _healthCache.result && now - _healthCache.checkedAt < 60000) {
    return _healthCache.result;
  }
  const candidates = [GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS];
  let lastStatus = 503;
  let lastReason = 'Unavailable';
  for (const m of candidates) {
    const res = await invokeModelWithRetry({ apiKey, model: m, input: 'Reply with OK', maxAttempts: 1 });
    if (res.ok) {
      const out = { configured: true, healthy: true, activeModel: m, statusCode: 200, reason: 'Connected' };
      _healthCache = { checkedAt: now, result: out };
      return out;
    }
    lastStatus = res.statusCode || 503;
    lastReason = res.friendlyMsg || res.rawMsg || 'Unavailable';
    if (lastStatus === 401 || lastStatus === 403) break;
  }
  const failOut = { configured: true, healthy: false, activeModel: null, statusCode: lastStatus, reason: lastReason };
  _healthCache = { checkedAt: now, result: failOut };
  return failOut;
}

async function computeTextEmbedding(text) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text: String(text || '').slice(0, 3000) }] },
        }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.embedding?.values || null;
  } catch {
    return null;
  }
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom ? dot / denom : 0;
}

function jaccardSimilarity(textA, textB) {
  const norm = (s) => new Set(String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
  const setA = norm(textA);
  const setB = norm(textB);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  return inter / (setA.size + setB.size - inter);
}

function buildToolPrompt(toolId, input, db, session, officialSlots = []) {
  const materialsSummary = (db.materials || []).slice(0, 12).map((m) => `- ${m.title} (${m.course}): ${m.summary || m.meta || ''}`).join('\n');
  const noticesSummary = (db.notices || []).slice(0, 8).map((n) => `- [${n.category}] ${n.title}: ${n.body}`).join('\n');
  const asgSummary = (db.assignments || []).slice(0, 10).map((a) => `- ${a.title} (${a.course}, due: ${a.dueLabel}, status: ${a.status})`).join('\n');
  const examsSummary = (db.exams || []).slice(0, 8).map((e) => `- ${e.title} (${e.courseCode || ''}) on ${e.date} at ${e.time}`).join('\n');
  const ttSummary = officialSlots.slice(0, 35).map((s) => `${s.day} P${s.period} (${s.start}-${s.end}): ${s.display} by ${s.facultyText}`).join('\n');

  switch (toolId) {
    case 'study-assistant':
      return `You are the Live AI Classroom Study Assistant. Language: ${input.language || 'English'} (support Tamil and English clearly). Use uploaded materials if relevant:\n${materialsSummary}\n\nQuestion: ${input.prompt}`;
    case 'pdf-summarizer':
      return `Summarize the following extracted PDF study notes into: (1) Executive Summary, (2) Bullet Key Points, (3) Important Exam Questions. If the user asked a question about the PDF, answer it accurately.\nUser Question: ${input.question || 'Provide full summary and key points.'}\n\nExtracted Text:\n${String(input.text || '').slice(0, 14000)}`;
    case 'quiz-generator':
      return `Generate a ${input.difficulty || 'Medium'} difficulty quiz on "${input.topic}" with ${Number(input.count) || 5} questions mixing MCQs, True/False, and Short Answer. Return ONLY valid JSON array of objects: [{"type":"mcq|tf|short","question":"...","options":["A","B","C","D"],"answer":"...","explanation":"..."}].`;
    case 'notes-explainer':
      return `Explain the following topic/notes in simple, beginner-friendly language with real-world examples and 5 key takeaways:\n${input.prompt}`;
    case 'coding-assistant':
      return `You are a ${input.language || 'Python'} Programming Tutor (supports C, C++, Python, Java, JavaScript). Task: ${input.mode || 'Explain & Debug'}. Explain the code, identify any bugs/errors, suggest corrections, and give learning hints.\n\nCode / Question:\n${input.code || input.prompt}`;
    case 'translator':
      return `Translate the following academic text from ${input.fromLang || 'English'} to ${input.toLang || 'Tamil'}. Preserve technical accuracy and provide clean formatting.\n\nText:\n${input.prompt}`;
    case 'flashcards':
      return `Generate ${Number(input.count) || 6} study flashcards from these notes/topic. Return ONLY a valid JSON array: [{"front":"Question/Term","back":"Clear Answer/Definition"}].\n\nTopic/Notes:\n${input.prompt}`;
    case 'exam-planner':
      return `Create a practical day-by-day Exam Preparation Study Plan. Subjects & Syllabus: ${input.subjects}. Exam Dates: ${input.examDates}. Daily Study Hours: ${input.hoursPerDay || 3}. Return structured Markdown schedule that the student can easily edit.`;
    case 'lesson-planner':
      return `Create a structured university Lesson Plan for Subject: "${input.subject}", Topic: "${input.topic}", Duration: ${input.duration || '55 mins'}. Include: Learning Objectives, Prerequisites, Teaching Timeline, Classroom Activities, and Assessment Check.`;
    case 'question-paper':
      return `Generate a formal Model Question Paper for Subject: "${input.subject}", Syllabus/Units: "${input.syllabus}". Include Section A (2-mark questions), Section B (5-mark questions), and Section C (10-mark questions) with a brief Answer Key for teacher review.`;
    case 'assignment-evaluator':
      return `Evaluate this student assignment submission constructively. Assignment: "${input.title}", Max Marks: ${input.maxMarks || 100}. Provide: (1) Suggested Marks (explicitly marked "Pending Teacher Approval"), (2) Strengths, (3) Areas for Improvement, (4) Rubric Breakdown.\n\nSubmission Text:\n${input.submissionText}`;
    case 'lecture-transcription':
      return `Clean up and summarize this lecture transcript into: (1) Clean Transcript Notes, (2) Key Concepts, (3) Action Items / Homework.\n\nRaw Transcript:\n${input.prompt}`;
    case 'ppt-generator':
      return `Generate a ${Number(input.slides) || 8}-slide presentation outline for Topic: "${input.topic}" (Audience: ${input.audience || 'Engineering Students'}). Return ONLY valid JSON array: [{"slideNumber":1,"title":"...","bullets":["...","..."],"speakerNotes":"..."}].`;
    case 'performance-analyzer': {
      const stats = (db.students || []).map((s) => `${s.name} (${s.regNo}, ${s.department}): Attendance ${s.attendance ?? 0}%, CGPA ${s.cgpa || '-'}, Status ${s.status}`).join('\n');
      return `Analyze these authorized college student records & assignments (do not invent records). Identify subjects/students needing academic attention and provide actionable recommendations.\n\nStudents:\n${stats}\n\nAssignments:\n${asgSummary}`;
    }
    case 'attendance-insights': {
      const att = (db.students || []).map((s) => `${s.name} (${s.regNo}, ${s.department}): ${s.attendance ?? 0}%`).join('\n');
      return `Generate an Attendance Insights Report from these official attendance percentages. Flag students below 75% and summarize department trends. Note: Never modify official attendance records.\n\nRecords:\n${att}`;
    }
    case 'college-helpdesk':
      return `You are the Official Live AI Classroom Admin Helpdesk. Answer ONLY using the authorized college data below. If information is missing, state that clearly.\n\nNotices:\n${noticesSummary}\n\nAssignments:\n${asgSummary}\n\nExams:\n${examsSummary}\n\nOfficial CSE 1-A Timetable:\n${ttSummary}\n\nAdmin Query: ${input.prompt}`;
    case 'smart-notifications':
      return `Draft concise, professional SMS and Portal Notice reminders (under 160 chars for SMS) for the following upcoming college items. Clearly mark as DRAFT requiring Admin approval before sending.\n\nExams:\n${examsSummary}\n\nAssignments:\n${asgSummary}\n\nAdmin Request: ${input.prompt || 'Draft reminders for upcoming exams and deadlines.'}`;
    case 'timetable-assistant':
      return `Analyze this official weekly timetable for potential faculty overlaps, heavy consecutive lab blocks, or room conflicts, and suggest optional improvements (explicitly state Admin approval is required before any change).\n\nOfficial Timetable:\n${ttSummary}\n\nCustom Slots:\n${JSON.stringify((db.timetable || []).slice(0, 20))}`;
    case 'voice-assistant':
      return `You are a helpful, concise voice-ready AI Tutor. Answer in clear spoken-friendly sentences (under 140 words, no heavy markdown tables).\n\nUser said: ${input.prompt}`;
    case 'image-solver':
      return `Analyze this educational question/image (and/or OCR text: "${input.ocrText || ''}"). Extract the problem clearly and explain the step-by-step solution.\nAdditional context: ${input.prompt || ''}`;
    case 'career-guidance':
      return `Provide realistic, actionable Career & Learning Path guidance based on these declared skills: "${input.skills}" and interests: "${input.interests}". Suggest 3 concrete projects, free learning resources, and next-step skills. Do not make guaranteed job/salary promises.`;
    case 'plagiarism-checker': {
      const subs = (db.assignments || []).filter((a) => a.submissionFile || a.feedback).map((a) => `${a.title}: ${a.feedback || ''}`).join('\n');
      const maxSim = (db.assignments || []).reduce((mx, a) => Math.max(mx, jaccardSimilarity(input.prompt, `${a.title} ${a.description} ${a.feedback}`)), 0);
      return `Analyze similarity between the submitted text and stored course texts (Computed lexical Jaccard overlap: ${(maxSim * 100).toFixed(1)}%). Highlight matching concepts/phrases and explain clearly. Note: Similarity checks cannot detect all AI-generated content.\n\nStored Context:\n${subs}\n\nSubmitted Text:\n${String(input.prompt || '').slice(0, 8000)}`;
    }
    case 'personalized-learning': {
      const attempts = (db.aiQuizAttempts || []).filter((q) => q.studentId === session.userId).slice(0, 10);
      return `Based on this student's recent quiz attempts and learning goals ("${input.goals || 'Master CSE fundamentals'}"), recommend 4 focused study topics and next practice steps.\n\nRecent Quizzes:\n${JSON.stringify(attempts)}`;
    }
    case 'smart-recommendations':
      return `Recommend the most relevant study materials and upcoming tasks for this student query/interest: "${input.prompt || 'General CSE First Year'}".\n\nAvailable Materials:\n${materialsSummary}\n\nAssignments:\n${asgSummary}`;
    default:
      return input.prompt || '';
  }
}

async function executeAiTool({ db, session, toolId, input = {}, officialSlots = [] }) {
  const tool = TOOL_CATALOG.find((t) => t.id === toolId);
  if (!tool) {
    return { ok: false, statusCode: 400, error: `Unknown AI tool: ${toolId}` };
  }
  if (!tool.roles.includes(session.role)) {
    return { ok: false, statusCode: 403, error: `Access denied: ${tool.name} is restricted to ${tool.roles.join('/')} users.` };
  }

  const rl = checkRateLimit(session.userId);
  if (!rl.allowed) {
    return { ok: false, statusCode: 429, error: rl.error };
  }

  const limit = DAILY_QUOTA[session.role] || 40;
  const used = getDailyUsageCount(db, session.userId);
  if (used >= limit) {
    return { ok: false, statusCode: 429, quotaExceeded: true, error: `Daily free-tier limit reached (${used}/${limit} requests today).` };
  }

  db.aiUsageLogs = Array.isArray(db.aiUsageLogs) ? db.aiUsageLogs : [];
  db.aiConversations = Array.isArray(db.aiConversations) ? db.aiConversations : [];

  // Special handling for Semantic Notes Search (uses embeddings + source citations)
  if (toolId === 'semantic-search') {
    const query = String(input.prompt || '').trim();
    if (!query) return { ok: false, statusCode: 400, error: 'Search query is required.' };
    const docs = [
      ...(db.materials || []).map((m) => ({ id: m.id, title: m.title, type: 'Material', text: `${m.title} ${m.courseTag} ${m.summary || ''} ${m.meta || ''}` })),
      ...(db.notices || []).map((n) => ({ id: n.id, title: n.title, type: 'Notice', text: `${n.category} ${n.title} ${n.body}` })),
      ...officialSlots.slice(0, 15).map((s) => ({ id: s.id, title: `${s.display} (${s.title})`, type: 'Course/Timetable', text: `${s.display} ${s.title} ${s.courseCode || ''} ${s.facultyText}` })),
    ];

    const qEmb = await computeTextEmbedding(query);
    const scored = [];
    for (const d of docs) {
      let score = jaccardSimilarity(query, d.text);
      if (qEmb) {
        const dEmb = await computeTextEmbedding(d.text);
        if (dEmb) score = cosineSimilarity(qEmb, dEmb);
      }
      scored.push({ ...d, score: Number(score.toFixed(3)) });
    }
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 5);

    const gemRes = await callGeminiServer({
      prompt: `Answer the student's search query using ONLY these matched college documents. Cite the source document titles.\n\nQuery: ${query}\n\nMatched Sources:\n${top.map((t) => `[${t.type}: ${t.title}] ${t.text}`).join('\n')}`,
    });

    db.aiUsageLogs.unshift({
      id: 'aiu-' + crypto.randomUUID(),
      userId: session.userId,
      role: session.role,
      toolId,
      model: qEmb ? `text-embedding-004+${GEMINI_MODEL}` : `lexical+${GEMINI_MODEL}`,
      status: gemRes.ok ? 'success' : (gemRes.quotaExceeded ? 'quota_exceeded' : 'error'),
      error: gemRes.error || '',
      createdAt: new Date().toISOString(),
    });

    if (!gemRes.ok) {
      return { ok: false, statusCode: gemRes.statusCode, error: gemRes.error, sources: top };
    }
    return { ok: true, toolId, text: gemRes.text, sources: top, usedToday: used + 1, dailyLimit: limit };
  }

  db.aiChatThreads = Array.isArray(db.aiChatThreads) ? db.aiChatThreads : [];
  const requestedConvId = input.conversationId ? String(input.conversationId).trim() : '';
  let thread = requestedConvId
    ? db.aiChatThreads.find((t) => t && t.id === requestedConvId && t.userId === session.userId)
    : null;

  const historyContext = thread && Array.isArray(thread.messages) && thread.messages.length > 0
    ? '\n\nRecent Conversation Context:\n' + thread.messages.slice(-6).map((m) => {
      const role = (m.role || m.sender) === 'user' ? 'User' : 'Assistant';
      const content = String(m.content ?? m.text ?? '').slice(0, 600);
      return `${role}: ${content}`;
    }).join('\n')
    : '';

  const basePrompt = buildToolPrompt(toolId, input, db, session, officialSlots);
  const prompt = historyContext ? `${basePrompt}${historyContext}` : basePrompt;
  const gemRes = await callGeminiServer({
    prompt,
    imageBase64: input.imageBase64 || null,
    mimeType: input.mimeType || 'image/jpeg',
  });

  db.aiUsageLogs.unshift({
    id: 'aiu-' + crypto.randomUUID(),
    userId: session.userId,
    role: session.role,
    toolId,
    model: gemRes.model || GEMINI_MODEL,
    status: gemRes.ok ? 'success' : (gemRes.quotaExceeded ? 'quota_exceeded' : 'error'),
    error: gemRes.rawError || gemRes.error || '',
    createdAt: new Date().toISOString(),
  });
  if (db.aiUsageLogs.length > 500) db.aiUsageLogs = db.aiUsageLogs.slice(0, 500);

  if (!gemRes.ok || !String(gemRes.text || '').trim()) {
    return {
      ok: false,
      statusCode: gemRes.statusCode || 502,
      quotaExceeded: gemRes.quotaExceeded,
      error: gemRes.error || 'Gemini returned an empty response. Please try again.',
    };
  }

  const userPromptText = String(input.prompt || input.topic || input.subject || input.title || tool.name).trim();
  const assistantText = String(gemRes.text).trim();
  const nowIso = new Date().toISOString();
  if (!thread) {
    thread = {
      id: 'thread-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      userId: session.userId,
      role: session.role,
      toolId,
      toolName: tool.name,
      title: userPromptText.slice(0, 64) || tool.name,
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.aiChatThreads.unshift(thread);
  }
  thread.messages.push(
    { id: 'm-' + Date.now() + '-u', role: 'user', sender: 'user', content: userPromptText, text: userPromptText, createdAt: nowIso },
    { id: 'm-' + Date.now() + '-a', role: 'assistant', sender: 'assistant', content: assistantText, text: assistantText, model: gemRes.model, createdAt: nowIso }
  );
  if (thread.messages.length > 40) thread.messages = thread.messages.slice(-40);
  thread.updatedAt = nowIso;
  // Move updated thread to top
  db.aiChatThreads = [thread, ...db.aiChatThreads.filter((t) => t.id !== thread.id)].slice(0, 120);

  // Save legacy flat entry too for compatibility
  db.aiConversations.unshift({
    id: 'aic-' + Date.now(),
    threadId: thread.id,
    userId: session.userId,
    role: session.role,
    toolId,
    toolName: tool.name,
    prompt: userPromptText.slice(0, 140),
    response: gemRes.text,
    createdAt: nowIso,
  });
  if (db.aiConversations.length > 200) db.aiConversations = db.aiConversations.slice(0, 200);

  return {
    ok: true,
    conversationId: thread.id,
    thread,
    toolId,
    toolName: tool.name,
    model: gemRes.model,
    text: gemRes.text,
    usedToday: used + 1,
    dailyLimit: limit,
  };
}

module.exports = {
  TOOL_CATALOG,
  DAILY_QUOTA,
  getGeminiApiKey,
  getDailyUsageCount,
  checkGeminiHealth,
  callGeminiServer,
  executeAiTool,
};
