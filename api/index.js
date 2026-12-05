/**
 * ENORA LIVE AI CLASSROOM PRO - Vercel Serverless Backend API
 *
 * Platform: Vercel Serverless Functions (Node.js runtime)
 * Architecture: (req, res) standard Node.js HTTP handler
 * Security: PBKDF2-HMAC-SHA256 (100,000 iterations, 16-byte salt, constant-time verification)
 * Storage: Multi-tier persistence (priority order):
 *   1. Supabase PostgreSQL (SUPABASE_URL + SUPABASE_SERVICE_KEY) — preferred cloud DB
 *   2. Upstash Redis / Vercel KV (UPSTASH_REDIS_REST_URL + TOKEN) — fallback KV store
 *   3. /tmp writable filesystem cache — local fallback
 *   4. Bundled seed files (data/db.json and data/auth.json) — read-only seed
 *   5. Warm memory cache — in-process cache
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const {
  normalizeIndianPhone,
  getSmsGatewayConfig,
  sendRealSms,
} = require('./sms-service');
const {
  TOOL_CATALOG,
  DAILY_QUOTA,
  getGeminiApiKey,
  getDailyUsageCount,
  checkGeminiHealth,
  executeAiTool,
} = require('./ai-service');
const {
  getVapidConfig,
  getDefaultNotificationTemplates,
  studentMatchesTargetClass,
  sendWebPushNotification,
  broadcastPushToDbSubscribers,
} = require('./push-service');
const {
  getTodayIST,
  computeAttendancePublishAt,
  normalizeDailyStatus,
  normalizeRegNo,
  staffCanAccessStudent,
  computeStudentAcademicProfile,
  computeAdminAnalyticsOverview,
  generateAiAcademicReport,
  validateExcelImportRows,
  applyExcelImport,
  getDailyAttendanceSheet,
} = require('./academic-service');

// Auto-load .env in local development if environment variables are not pre-injected
if (!process.env.SUPABASE_URL) {
  try {
    const envPaths = [
      path.resolve(process.cwd(), '.env'),
      path.resolve(__dirname, '../.env'),
      path.resolve(__dirname, '.env'),
    ];
    for (const ep of envPaths) {
      if (fs.existsSync(ep)) {
        const raw = fs.readFileSync(ep, 'utf8');
        raw.split(/\r?\n/).forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const eq = trimmed.indexOf('=');
          if (eq > 0) {
            const k = trimmed.slice(0, eq).trim();
            const v = trimmed.slice(eq + 1).trim();
            if (!process.env[k]) process.env[k] = v;
          }
        });
        break;
      }
    }
  } catch {}
}

// =========================================================================
// SUPABASE CLIENT (backend-only, service role key — never sent to client)
// =========================================================================
let _supabase = null;
let _supabaseKeyType = null;
function getSupabase() {
  if (_supabase) return _supabase;
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY;
  const anonKey = process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  const hasServiceKey = !!serviceKey;
  const key = serviceKey || anonKey;
  if (!url || !key) {
    console.warn('[Supabase] SUPABASE_URL or key not set — Supabase disabled, falling back to /tmp storage.');
    return null;
  }
  _supabaseKeyType = hasServiceKey ? 'service_role' : 'anon_INSECURE';
  if (!hasServiceKey) {
    console.warn('[Supabase] WARNING: SUPABASE_SERVICE_KEY or SUPABASE_SECRET_KEY not set. Using anon key — backend DB operations will be DENIED by RLS. Set SUPABASE_SECRET_KEY in Vercel Environment Variables.');
  } else {
    console.log('[Supabase] Initializing with service_role / secret key ✓');
  }
  try {
    const { createClient } = require('@supabase/supabase-js');
    _supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { 'x-application-name': 'live-ai-classroom-backend' } }
    });
    console.log(`[Supabase] Client initialized (key type: ${_supabaseKeyType})`);
    return _supabase;
  } catch (e) {
    console.warn('[Supabase] Failed to initialize client:', e?.message);
    return null;
  }
}

async function supabaseGetVersionOnly() {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data, error } = await sb.from('app_state').select('revision, updated_at').eq('id', 'singleton').single();
    if (error || !data) return null;
    return { revision: Number(data.revision) || 1, updatedAt: data.updated_at || new Date().toISOString() };
  } catch {
    return null;
  }
}

async function supabaseGet(table, id = 'singleton') {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data, error } = await sb.from(table).select('data').eq('id', id).single();
    if (error) {
      if (error.code === 'PGRST116') return null; // row not found
      console.warn(`[Supabase] GET ${table} error:`, error.message);
      return null;
    }
    return data?.data || null;
  } catch (e) {
    console.warn(`[Supabase] GET ${table} exception:`, e?.message);
    return null;
  }
}

async function supabaseSet(table, payload, id = 'singleton') {
  const sb = getSupabase();
  if (!sb) return false;
  const upsertObj = { id, data: payload, updated_at: new Date().toISOString() };
  if (table === 'app_state' && payload && payload.revision) {
    upsertObj.revision = Number(payload.revision) || 1;
  }

  // Attempt 1
  try {
    const { error } = await sb.from(table).upsert(upsertObj, { onConflict: 'id' });
    if (!error) return true;
    console.warn(`[Supabase] SET ${table} initial attempt error:`, error.message);
  } catch (e) {
    console.warn(`[Supabase] SET ${table} initial exception:`, e?.message);
  }

  // Retry once with a brief backoff (handles transient HTTP/2 socket drops & keep-alive reuse)
  try {
    await new Promise((r) => setTimeout(r, 500));
    const { error } = await sb.from(table).upsert(upsertObj, { onConflict: 'id' });
    if (!error) {
      console.log(`[Supabase] SET ${table} retry succeeded ✓`);
      return true;
    }
    console.warn(`[Supabase] SET ${table} retry error:`, error.message);
    return false;
  } catch (e) {
    console.warn(`[Supabase] SET ${table} retry exception:`, e?.message);
    return false;
  }
}

// Session management via Supabase (optional — falls back to in-memory)
async function supabaseGetSession(token) {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from('app_sessions')
      .select('*')
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .single();
    if (error || !data) return null;
    return {
      token: data.token,
      role: data.role,
      userId: data.user_id,
      name: data.user_name,
      createdAt: data.created_at,
      expiresAt: data.expires_at
    };
  } catch { return null; }
}

async function supabaseCreateSession(role, userId, name, token) {
  const sb = getSupabase();
  if (!token) token = generateToken(); // fallback if not provided
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  if (sb) {
    try {
      await sb.from('app_sessions').insert({
        token, role, user_id: userId, user_name: name, expires_at: expiresAt
      });
    } catch (e) {
      console.warn('[Supabase] createSession error:', e?.message);
    }
  }
  return { token, role, userId, name, createdAt: new Date().toISOString(), expiresAt };
}

async function supabaseRemoveSession(token) {
  const sb = getSupabase();
  if (!sb) return;
  try { await sb.from('app_sessions').delete().eq('token', token); } catch {}
}

async function supabaseCleanupSessions() {
  const sb = getSupabase();
  if (!sb) return;
  try { await sb.from('app_sessions').delete().lt('expires_at', new Date().toISOString()); } catch {}
}

// =========================================================================
// CRYPTOGRAPHY: PBKDF2-HMAC-SHA256 (100,000 iterations, 16-byte salt)
// 100% compatible with local server.ps1 backend and existing data/auth.json
// =========================================================================
function hashPassword(password, saltBase64 = null, iterations = 100000) {
  const salt = saltBase64 ? Buffer.from(saltBase64, 'base64') : crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  return {
    salt: salt.toString('base64'),
    hash: hash.toString('base64'),
    iterations,
    algo: 'PBKDF2-SHA256'
  };
}

function verifyPassword(password, stored) {
  if (!password || !stored || !stored.salt || !stored.hash) return false;
  try {
    const salt = Buffer.from(stored.salt, 'base64');
    const expected = Buffer.from(stored.hash, 'base64');
    const iterations = stored.iterations || 100000;
    const actual = crypto.pbkdf2Sync(password, salt, iterations, expected.length, 'sha256');
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = process.env.SESSION_SECRET || 'live-ai-classroom-session-key-v2-2026';

function signSessionToken(sessionData) {
  const payload = {
    r: sessionData.role,
    u: sessionData.userId,
    n: sessionData.name,
    exp: sessionData.expiresAt,
    iat: sessionData.createdAt || new Date().toISOString(),
    rnd: crypto.randomBytes(8).toString('hex')
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `sess_${body}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  if (!token.startsWith('sess_')) return null;
  const parts = token.slice(5).split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && new Date(payload.exp) <= new Date()) return null;
    return {
      token,
      role: payload.r,
      userId: payload.u,
      name: payload.n,
      createdAt: payload.iat,
      expiresAt: payload.exp
    };
  } catch {
    return null;
  }
}

function makeInitials(name = '') {
  const clean = String(name || '').replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').trim();
  if (!clean) return 'AD';
  const parts = clean.split(/\s+/);
  const a = parts[0] ? parts[0][0] : 'U';
  const b = parts[1] ? parts[1][0] : (parts[0] && parts[0][1] ? parts[0][1] : '');
  return (a + b).toUpperCase();
}

// =========================================================================
// =========================================================================
// DATA PERSISTENCE & IN-MEMORY CACHE
// =========================================================================
let cachedDb = null;
let cachedDbAt = 0;
const DB_CACHE_TTL_MS = 3000;
let cachedAuth = null;
let cachedSessions = {};
let sessionsLoaded = false;
// In-memory heartbeat store: { [studentId]: { name, sessionId, lastSeen: timestamp } }
// This resets on cold-start but is acceptable for a soft "online presence" indicator
let cachedHeartbeats = {};

function locateFile(filename) {
  const tmpDir = os.tmpdir ? os.tmpdir() : '/tmp';
  const candidates = [
    path.join(tmpDir, filename),
    path.join('/tmp', filename),
    path.resolve(process.cwd(), 'data', filename),
    path.resolve(__dirname, '../data', filename),
    path.resolve(__dirname, 'data', filename),
    path.join(__dirname, filename),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch { }
  }
  return null;
}

function saveLocalFile(filename, data) {
  const content = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const tmpDir = os.tmpdir ? os.tmpdir() : '/tmp';
  try {
    fs.writeFileSync(path.join(tmpDir, filename), content, 'utf8');
  } catch { }
  try {
    if (tmpDir !== '/tmp') fs.writeFileSync(path.join('/tmp', filename), content, 'utf8');
  } catch { }
  try {
    const localData = path.resolve(process.cwd(), 'data');
    if (fs.existsSync(localData)) {
      fs.writeFileSync(path.join(localData, filename), content, 'utf8');
    }
  } catch { }
}

function loadSessions() {
  if (sessionsLoaded) return;
  sessionsLoaded = true;
  const sessPath = locateFile('sessions.json');
  if (sessPath) {
    try {
      const data = JSON.parse(fs.readFileSync(sessPath, 'utf8'));
      if (data && typeof data === 'object') {
        const now = new Date();
        for (const [k, v] of Object.entries(data)) {
          if (v && v.expiresAt && new Date(v.expiresAt) > now) {
            cachedSessions[k] = v;
          }
        }
      }
    } catch { }
  }
}

function saveSessions() {
  saveLocalFile('sessions.json', cachedSessions);
}

function normalizeSearchText(str) {
  return String(str || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function normalizePhone(str) {
  return String(str || '').replace(/[^0-9]/g, '');
}

function findStudentByIdentifier(students, identifier) {
  if (!identifier) return { match: null, multiple: false };
  const ident = String(identifier).trim();
  const lowerIdent = ident.toLowerCase();
  const cleanIdent = normalizeSearchText(ident);
  const digitsIdent = normalizePhone(ident);

  const list = Array.isArray(students) ? students.filter(Boolean) : [];

  // 1. Direct match on register number (case-insensitive, trimmed)
  const regMatch = list.find((s) => String(s.regNo || '').trim().toLowerCase() === lowerIdent);
  if (regMatch) return { match: regMatch, multiple: false };

  // 2. Direct match on email (case-insensitive, trimmed)
  const emailMatch = list.find((s) => String(s.email || '').trim().toLowerCase() === lowerIdent);
  if (emailMatch) return { match: emailMatch, multiple: false };

  // 3. Match on phone number if digits are provided (minimum 7 digits)
  if (digitsIdent.length >= 7) {
    const phoneMatches = list.filter((s) => {
      const sDigits = normalizePhone(s.phone);
      return sDigits && (sDigits === digitsIdent || sDigits.endsWith(digitsIdent) || digitsIdent.endsWith(sDigits));
    });
    if (phoneMatches.length === 1) return { match: phoneMatches[0], multiple: false };
    if (phoneMatches.length > 1) return { match: null, multiple: true, matches: phoneMatches };
  }

  // 4. Match on student full name (whitespace-normalized, case-insensitive)
  const nameMatches = list.filter((s) => normalizeSearchText(s.name) === cleanIdent);
  if (nameMatches.length === 1) return { match: nameMatches[0], multiple: false };
  if (nameMatches.length > 1) return { match: null, multiple: true, matches: nameMatches };

  return { match: null, multiple: false };
}

function findDuplicateStudent(students, { regNo, email, phone }) {
  const list = Array.isArray(students) ? students.filter(Boolean) : [];
  const targetReg = String(regNo || '').trim().toUpperCase();
  const targetEmail = String(email || '').trim().toLowerCase();
  const targetPhoneDigits = normalizePhone(phone);

  for (const s of list) {
    if (targetReg && String(s.regNo || '').trim().toUpperCase() === targetReg) {
      return { duplicate: true, field: 'register number', message: 'A student with that register number already exists' };
    }
    if (targetEmail && String(s.email || '').trim().toLowerCase() === targetEmail) {
      return { duplicate: true, field: 'email', message: 'A student with that email already exists' };
    }
    if (targetPhoneDigits && targetPhoneDigits.length >= 7 && normalizePhone(s.phone) === targetPhoneDigits) {
      return { duplicate: true, field: 'phone', message: 'A student with that phone number already exists' };
    }
  }
  return { duplicate: false };
}

function getInitialDb() {
  return {
    revision: 1,
    updatedAt: new Date().toISOString(),
    emergencyAlert: null,
    settings: {
      collegeName: 'MAHENDRA ENGINEERING COLLEGE',
      shortName: 'Live AI Classroom',
      collegeCode: '2609',
      domain: 'mahendra.info',
      address: 'Tiruchengode - Salem Main Rd, Mahendhirapuri, Mallasamudram West, Tamil Nadu 637503',
      logoDataUrl: '',
      adminProfile: {
        name: 'Naveen Kumar',
        designation: 'Administrator',
        email: '',
        initials: 'NK'
      },
      autoTranscripts: true,
      scanAndSolveEnabled: true,
      aiEngineVersion: 'v4.2',
      lastCloudSync: '',
      departments: [],
      programs: []
    },
    students: [],
    teachers: [],
    liveClasses: [],
    materials: [],
    assignments: [],
    notices: [],
    events: [],
    timetable: [],
    timetableImage: null,
    chatMessages: [],
    activityLog: [],
    exams: [],
    personalReminders: [],
    smsLogs: [],
    notificationTemplates: getDefaultNotificationTemplates(),
    notificationLogs: [],
    sentDeadlineReminders: [],
    attendanceRecords: [],
    attendanceSummaries: {},
    examMarks: [],
    assignmentSubmissions: {},
    academicAuditLogs: [],
    academicReports: [],
    academicImportHistory: [],
    aiConversations: [],
    aiChatThreads: [],
    aiQuizAttempts: [],
    aiUsageLogs: [],
    pushSubscriptions: [],
    inAppNotifications: []
  };
}

function getInitialAuth() {
  const initialAdminHash = hashPassword('Naveen@2008');
  return {
    admin: {
      name: 'Naveen Kumar',
      username: 'Naveen Kumar',
      designation: 'Administrator',
      salt: initialAdminHash.salt,
      hash: initialAdminHash.hash,
      iterations: initialAdminHash.iterations,
      algo: initialAdminHash.algo,
      mustChangePassword: true,
      updatedAt: new Date().toISOString()
    },
    studentCredentials: {}
  };
}

// Cloud Storage (Upstash Redis / Vercel KV REST API)
async function cloudGet(key) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token || typeof fetch !== 'function') return null;
  try {
    const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.result) {
        return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
      }
    }
  } catch { }
  return null;
}

async function cloudSet(key, value) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token || typeof fetch !== 'function') return false;
  try {
    const payload = typeof value === 'string' ? value : JSON.stringify(value);
    await fetch(`${url}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'text/plain' },
      body: payload
    });
    return true;
  } catch {
    return false;
  }
}

function prepareDbForCloud(db) {
  if (!db || typeof db !== 'object') return db;
  const clone = JSON.parse(JSON.stringify(db));
  // If timetableImage base64 is over 100KB, strip dataUrl for cloud sync so it never chokes HTTP2
  if (clone.timetableImage && clone.timetableImage.dataUrl && clone.timetableImage.dataUrl.length > 100000) {
    clone.timetableImage = { ...clone.timetableImage, dataUrl: '' };
  }
  // If materials base64 is over 100KB, strip fileDataUrl for cloud sync
  if (Array.isArray(clone.materials)) {
    clone.materials = clone.materials.map((m) => {
      if (m && m.fileDataUrl && m.fileDataUrl.length > 100000) {
        return { ...m, fileDataUrl: '' };
      }
      return m;
    });
  }
  return clone;
}

async function loadDb() {
  if (cachedDb && (Date.now() - cachedDbAt) < DB_CACHE_TTL_MS) return cachedDb;

  // TIER 1: Supabase PostgreSQL (preferred — persistent across all Vercel regions)
  const fromSupabase = await supabaseGet('app_state');
  if (fromSupabase && typeof fromSupabase === 'object' && (fromSupabase.revision || fromSupabase.settings)) {
    cachedDb = fromSupabase;
    cachedDbAt = Date.now();
    console.log('[Storage] Loaded db from Supabase (revision', fromSupabase.revision, ')');
    return cachedDb;
  }

  // TIER 2: Upstash Redis / Vercel KV
  const fromCloud = await cloudGet('live_classroom_db');
  if (fromCloud && typeof fromCloud === 'object' && fromCloud.revision) {
    cachedDb = fromCloud;
    console.log('[Storage] Loaded db from Upstash/KV');
    return cachedDb;
  }

  // TIER 3: Local files (/tmp or bundled data/db.json)
  const filePath = locateFile('db.json');
  if (filePath) {
    try {
      cachedDb = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      console.log('[Storage] Loaded db from local file:', filePath);
      // Auto-migrate to Supabase
      saveDb(cachedDb).catch(() => {});
      return cachedDb;
    } catch { }
  }

  // TIER 4: Default seed
  console.log('[Storage] Using default initial db seed');
  cachedDb = getInitialDb();
  saveDb(cachedDb).catch(() => {});
  return cachedDb;
}

async function loadAuth() {
  if (cachedAuth) return cachedAuth;

  // TIER 1: Supabase PostgreSQL
  const fromSupabase = await supabaseGet('app_auth');
  if (fromSupabase && typeof fromSupabase === 'object' && (fromSupabase.admin || fromSupabase.studentCredentials)) {
    cachedAuth = fromSupabase;
    if (!cachedAuth.studentCredentials) cachedAuth.studentCredentials = {};
    console.log('[Storage] Loaded auth from Supabase');
    return cachedAuth;
  }

  // TIER 2: Upstash Redis / Vercel KV
  const fromCloud = await cloudGet('live_classroom_auth');
  if (fromCloud && typeof fromCloud === 'object') {
    cachedAuth = fromCloud;
    if (!cachedAuth.studentCredentials) cachedAuth.studentCredentials = {};
    console.log('[Storage] Loaded auth from Upstash/KV');
    return cachedAuth;
  }

  // TIER 3: Local files (/tmp or bundled data/auth.json)
  const filePath = locateFile('auth.json');
  if (filePath) {
    try {
      cachedAuth = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!cachedAuth.studentCredentials) cachedAuth.studentCredentials = {};
      console.log('[Storage] Loaded auth from local file:', filePath);
      saveAuth(cachedAuth).catch(() => {});
      return cachedAuth;
    } catch { }
  }

  // TIER 4: Default seed
  cachedAuth = getInitialAuth();
  saveAuth(cachedAuth).catch(() => {});
  return cachedAuth;
}

async function saveDb(db) {
  cachedDb = db;
  cachedDbAt = Date.now();
  // Always write full state to local filesystem
  saveLocalFile('db.json', db);

  // TIER 1: Supabase PostgreSQL (clean payload so it never chokes HTTP2 limits)
  const cloudPayload = prepareDbForCloud(db);
  let supabaseSaved = false;
  let storageUsed = 'local-tmp';
  try {
    supabaseSaved = await supabaseSet('app_state', cloudPayload);
    if (supabaseSaved) {
      storageUsed = 'supabase-postgresql';
      console.log('[Storage] Saved db to Supabase (revision', db.revision, ') ✓');
    } else {
      console.warn('[Storage] Supabase save returned false for app_state — falling back to /tmp');
    }
  } catch (e) {
    console.warn('[Storage] Supabase saveDb exception:', e?.message);
  }

  // TIER 2: Upstash / KV backup
  cloudSet('live_classroom_db', cloudPayload).catch(() => {});

  return { saved: supabaseSaved, storageUsed };
}

async function saveAuth(auth) {
  cachedAuth = auth;
  // TIER 1: Supabase — AWAIT this
  try {
    const saved = await supabaseSet('app_auth', auth);
    if (saved) {
      console.log('[Storage] Saved auth to Supabase ✓');
    } else {
      console.warn('[Storage] Supabase save returned false for app_auth');
    }
  } catch (e) {
    console.warn('[Storage] Supabase saveAuth exception:', e?.message);
  }
  // Secondary backups
  cloudSet('live_classroom_auth', auth).catch(() => {});
  saveLocalFile('auth.json', auth);
}

// Session Management — hybrid: in-memory (fast) + cryptographic stateless signature (cold-start proof) + Supabase
async function getSession(token) {
  if (!token) return null;
  loadSessions();
  let sess = cachedSessions[token];
  if (sess) {
    if (new Date(sess.expiresAt) <= new Date()) {
      delete cachedSessions[token];
      saveSessions();
      return null;
    }
    return sess;
  }

  // Fast stateless verify (survives cold starts & multi-container serverless without database call)
  const signed = verifySessionToken(token);
  if (signed) {
    cachedSessions[token] = signed;
    return signed;
  }

  // Cross-instance persistent lookup via Supabase PostgreSQL
  try {
    const fromSupabase = await supabaseGetSession(token);
    if (fromSupabase) {
      cachedSessions[token] = fromSupabase;
      return fromSupabase;
    }
  } catch (e) {
    console.warn('[Session] Supabase session lookup error:', e?.message);
  }

  return null;
}

async function createSession(role, userId, name) {
  loadSessions();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days
  const sessionBase = {
    role,
    userId,
    name,
    createdAt: new Date().toISOString(),
    expiresAt
  };
  const token = signSessionToken(sessionBase);
  const session = { ...sessionBase, token };
  cachedSessions[token] = session;
  saveSessions();
  // Persist session to Supabase so all serverless instances immediately recognize it
  try {
    await supabaseCreateSession(role, userId, name, token);
  } catch (e) {
    console.warn('[Session] supabaseCreateSession error:', e?.message);
  }
  return session;
}

function removeSession(token) {
  if (token && cachedSessions[token]) {
    delete cachedSessions[token];
    saveSessions();
  }
  // Also remove from Supabase (fire-and-forget)
  supabaseRemoveSession(token).catch(() => {});
}

function sanitizeDbForClient(db) {
  const copy = JSON.parse(JSON.stringify(db));
  // Strip private & heavy route-specific collections from /api/state (reduces egress by ~70%+)
  delete copy.pushSubscriptions;
  delete copy.aiChatThreads;
  delete copy.aiConversations;
  delete copy.aiUsageLogs;
  delete copy.aiQuizAttempts;
  delete copy.academicAuditLogs;
  delete copy.academicReports;
  delete copy.academicImportHistory;
  delete copy.attendanceRecords;
  delete copy.attendanceSummaries;
  delete copy.examMarks;
  delete copy.notificationLogs;
  delete copy.inAppNotifications;
  delete copy.notificationReads;
  delete copy.sentDeadlineReminders;
  delete copy.personalReminders;
  delete copy.smsLogs;
  if (Array.isArray(copy.students)) {
    copy.students.forEach((s) => {
      if (s) {
        delete s.password;
        delete s._newPassword;
        delete s._phoneOtp;
      }
    });
  }
  return copy;
}

function addActivityLog(db, text) {
  if (!text) return;
  const entry = {
    id: 'act-' + Date.now(),
    time: new Date().toISOString(),
    text
  };
  db.activityLog = [entry, ...(db.activityLog || []).slice(0, 29)];
}

// Helper to send standard JSON response
function sendJson(res, statusCode, data) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Auth-Token, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  if (typeof res.status === 'function') {
    res.status(statusCode);
  } else {
    res.statusCode = statusCode;
  }
  if (typeof res.json === 'function') {
    res.json(data);
  } else {
    res.end(JSON.stringify(data));
  }
}

// Helper to parse request body
function parseRequestBody(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === 'object') {
      return resolve(req.body);
    }
    if (typeof req.body === 'string') {
      try {
        return resolve(JSON.parse(req.body));
      } catch {
        return resolve({});
      }
    }
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 5 * 1024 * 1024) {
        req.destroy();
        resolve({});
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

// Robust path extractor supporting Vercel URL rewrites and query params
function extractReqPath(req) {
  const matchedPath = req.headers['x-matched-path'] || req.headers['x-invoke-path'];
  if (matchedPath && matchedPath.startsWith('/api')) {
    return matchedPath.split('?')[0].replace(/\/+$/, '') || '/api';
  }

  const rawUrl = (req.url || '').split('?')[0];
  if (rawUrl && rawUrl !== '/api' && rawUrl !== '/api/' && rawUrl.startsWith('/api')) {
    return rawUrl.replace(/\/+$/, '');
  }

  if (req.query && req.query.path) {
    const sub = Array.isArray(req.query.path) ? req.query.path.join('/') : req.query.path;
    return ('/api/' + sub).replace(/\/+$/, '');
  }

  try {
    const parsed = new URL(req.url, 'http://localhost');
    if (parsed.searchParams.has('path')) {
      return ('/api/' + parsed.searchParams.get('path')).replace(/\/+$/, '');
    }
  } catch { }

  return rawUrl || '/api';
}

// =========================================================================
// VERCEL SERVERLESS FUNCTION HANDLER (Node.js runtime: req, res)
// =========================================================================
module.exports = async function handler(req, res) {
  // 1. CORS Preflight
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Auth-Token, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (typeof res.status === 'function') {
      return res.status(204).end();
    } else {
      res.statusCode = 204;
      return res.end();
    }
  }

  try {
    const reqPath = extractReqPath(req);
    const method = (req.method || 'GET').toUpperCase();

    // Fast-path lightweight endpoints BEFORE calling loadDb() / loadAuth()
    // 1. Version (80-byte SELECT revision, updated_at — avoids 448KB full app_state read!)
    if (reqPath === '/api/version' && method === 'GET') {
      const ver = (await supabaseGetVersionOnly()) || (cachedDb ? { revision: cachedDb.revision || 1, updatedAt: cachedDb.updatedAt } : null) || { revision: 1, updatedAt: new Date().toISOString() };
      return sendJson(res, 200, {
        revision: ver.revision,
        updatedAt: ver.updatedAt,
        authEnabled: true,
        serverVersion: '3.2-egress-optimized'
      });
    }

    // 2. Public Config
    if (reqPath === '/api/config' && method === 'GET') {
      const url = process.env.SUPABASE_URL || '';
      const anonKey = process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';
      const vapid = getVapidConfig();
      return sendJson(res, 200, {
        ok: true,
        supabaseUrl: url,
        supabaseAnonKey: anonKey,
        realtimeEnabled: Boolean(url && anonKey),
        vapidPublicKey: vapid.configured ? vapid.publicKey : '',
        pushEnabled: vapid.configured,
      });
    }

    // 3. Health (lightweight version query, zero full app_state read)
    if (reqPath === '/api/health' && method === 'GET') {
      const hasSecret = !!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY);
      const hasKey = hasSecret || !!(process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY);
      const sbConfigured = !!(process.env.SUPABASE_URL && hasKey);
      const ver = await supabaseGetVersionOnly();
      return sendJson(res, 200, {
        ok: true,
        authEnabled: true,
        serverVersion: '3.2-egress-optimized',
        revision: ver?.revision || cachedDb?.revision || 1,
        serverTime: new Date().toISOString(),
        storage: {
          supabase: sbConfigured ? 'configured' : 'not-configured',
          supabaseServiceKey: hasSecret,
          upstash: !!(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)
        }
      });
    }

    // Invalidate 3s read cache on all write operations so writes always read fresh state
    if (method !== 'GET') {
      cachedDb = null;
      cachedDbAt = 0;
    }

    // Extract authentication token
    const tokenHeader = req.headers['x-auth-token'] || req.headers['authorization'] || '';
    const token = tokenHeader.replace(/^Bearer\s+/i, '').trim();
    const session = await getSession(token);

    // Parse body for write operations
    let body = {};
    if (method === 'POST' || method === 'PUT') {
      body = await parseRequestBody(req);
    }

    const db = await loadDb();
    const needsAuthDoc = reqPath.startsWith('/api/auth/') || reqPath.startsWith('/api/admin/') || (reqPath === '/api/state' && (method === 'PUT' || method === 'POST'));
    const auth = needsAuthDoc ? await loadAuth() : (cachedAuth || getInitialAuth());

    // =====================================================================
    // ENDPOINTS
    // =====================================================================

    // 1. Health
    if (reqPath === '/api/health') {
      const hasSecret = !!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY);
      const hasKey = hasSecret || !!(process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY);
      const sbConfigured = !!(process.env.SUPABASE_URL && hasKey);
      return sendJson(res, 200, {
        ok: true,
        authEnabled: true,
        serverVersion: '3.1-supabase-realtime',
        revision: db.revision || 1,
        serverTime: new Date().toISOString(),
        storage: {
          supabase: sbConfigured ? 'configured' : 'not-configured',
          supabaseServiceKey: hasSecret,
          upstash: !!(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)
        }
      });
    }

    // 1b. Public Config — GET /api/config (safe public config for Supabase Realtime & Web Push)
    if (reqPath === '/api/config') {
      if (method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      const url = process.env.SUPABASE_URL || '';
      const anonKey = process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';
      const vapid = getVapidConfig();
      return sendJson(res, 200, {
        ok: true,
        supabaseUrl: url,
        supabaseAnonKey: anonKey,
        realtimeEnabled: Boolean(url && anonKey),
        vapidPublicKey: vapid.configured ? vapid.publicKey : '',
        pushEnabled: vapid.configured
      });
    }

    // 1c. Supabase Status — GET /api/supabase/status (admin only)
    if (reqPath === '/api/supabase/status') {
      if (method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      if (!session || session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin only' });
      const sb = getSupabase();
      let connected = false;
      let error = null;
      let storageMode = 'local-files';
      if (sb) {
        try {
          const { data, error: sbErr } = await sb.from('app_state').select('id, revision').eq('id', 'singleton').single();
          if (sbErr) { error = sbErr.message; }
          else { connected = true; storageMode = 'supabase-postgresql'; }
        } catch (e) { error = e?.message; }
      }
      return sendJson(res, 200, {
        ok: true,
        supabase: {
          connected,
          error,
          url: process.env.SUPABASE_URL ? process.env.SUPABASE_URL.replace(/\/\/.*@/, '//<credentials>@') : null,
          serviceKeyConfigured: !!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY),
          anonKeyConfigured: !!(process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY),
          activeKeyType: _supabaseKeyType || (sb ? 'unknown' : 'none')
        },
        storageMode,
        dbRevision: db.revision || 1
      });
    }

    // 1d. Cloud Storage Upload URL — POST /api/upload-url (admin only)
    if (reqPath === '/api/upload-url') {
      if (method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      if (!session || session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Administrator authentication required' });
      const sb = getSupabase();
      if (!sb) return sendJson(res, 500, { ok: false, error: 'Supabase storage not configured' });
      const rawName = String(body.fileName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
      const folder = body.folder === 'timetable' ? 'timetable' : 'materials';
      const cleanPath = `${folder}/${Date.now()}_${rawName}`;
      try {
        const { data, error } = await sb.storage.from('classroom-assets').createSignedUploadUrl(cleanPath);
        if (error) return sendJson(res, 500, { ok: false, error: error.message });
        const { data: pubData } = sb.storage.from('classroom-assets').getPublicUrl(cleanPath);
        return sendJson(res, 200, {
          ok: true,
          signedUrl: data.signedUrl,
          publicUrl: pubData.publicUrl,
          path: cleanPath,
          fileName: rawName
        });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err?.message || 'Failed to create upload URL' });
      }
    }

    // 1e. Robust File Download Endpoint — GET /api/download?id=<matId> or ?url=<fileUrl>&name=<fileName>
    if (reqPath === '/api/download') {
      if (method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      const queryParams = new URL(req.url || '', 'http://localhost').searchParams;
      const matId = String(queryParams.get('id') || '').trim();
      let fileUrl = String(queryParams.get('url') || '').trim();
      let filename = String(queryParams.get('name') || '').trim();
      let mimeType = 'application/octet-stream';
      let buffer = null;

      if (matId) {
        const mat = (db.materials || []).find((m) => m && m.id === matId);
        if (mat) {
          filename = filename || mat.fileName || `${mat.title}.${mat.type || 'pdf'}`;
          mimeType = mat.mimeType || 'application/pdf';
          fileUrl = fileUrl || mat.fileUrl || '';
          if (mat.fileDataUrl && mat.fileDataUrl.includes('base64,')) {
            try {
              const base64Data = mat.fileDataUrl.split('base64,')[1];
              buffer = Buffer.from(base64Data, 'base64');
            } catch {}
          }
        }
      }

      // Redirect directly to Supabase Storage public URL with cache headers instead of buffering through Node
      if (!buffer && fileUrl && /^https?:\/\//i.test(fileUrl)) {
        res.writeHead(302, {
          Location: fileUrl,
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*'
        });
        return res.end();
      }

      if (!buffer) {
        return sendJson(res, 404, { ok: false, error: 'File not found or unavailable' });
      }

      const safeName = (filename || 'download').replace(/["\r\n]/g, '_');
      res.writeHead(200, {
        'Content-Type': mimeType,
        'Content-Disposition': `attachment; filename="${encodeURIComponent(safeName)}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        'Content-Length': buffer.length,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end(buffer);
    }

    // 2. Version
    if (reqPath === '/api/version') {
      if (method !== 'GET') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      return sendJson(res, 200, {
        revision: db.revision || 1,
        updatedAt: db.updatedAt || new Date().toISOString(),
        authEnabled: true,
        serverVersion: '2.0-vercel'
      });
    }

    // 2b. Official CSE 1-A Timetable (Read-Only Single Source of Truth)
    if (reqPath === '/api/official-timetable') {
      if (method !== 'GET') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      try {
        const mod = await import('../public/js/official-timetable.js');
        let source = 'canonical-official';
        let dbRows = null;
        const sb = getSupabase();
        if (sb) {
          try {
            const { data: ttRows, error: ttErr } = await sb
              .from('class_timetable')
              .select('id, weekday, period_number, subject_short, subject_display, subject_code, start_time, end_time, faculty_id, faculty_team_id, session_type, room')
              .order('period_number', { ascending: true });
            if (!ttErr && Array.isArray(ttRows) && ttRows.length === 35) {
              source = 'supabase-postgresql';
              dbRows = ttRows;
            }
          } catch {}
        }
        return sendJson(res, 200, {
          ok: true,
          source,
          meta: mod.OFFICIAL_TIMETABLE_META,
          timings: mod.OFFICIAL_PERIOD_TIMINGS,
          courses: mod.OFFICIAL_COURSES,
          slots: mod.OFFICIAL_TIMETABLE_SLOTS,
          dbRowsCount: dbRows ? dbRows.length : 0,
          validation: mod.validateOfficialTimetable(),
        });
      } catch (e) {
        return sendJson(res, 500, { ok: false, error: e?.message || 'Failed to load official timetable' });
      }
    }

    // 3. Auth: Me
    if (reqPath === '/api/auth/me') {
      if (method !== 'GET') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      if (!session) {
        return sendJson(res, 401, { authenticated: false, error: 'Unauthorized' });
      }
      const mustChange = session.role === 'admin' && Boolean(auth.admin.mustChangePassword);
      return sendJson(res, 200, {
        authenticated: true,
        role: session.role,
        userId: session.userId,
        name: session.name,
        mustChangePassword: mustChange
      });
    }

    // 4. Auth: Logout
    if (reqPath === '/api/auth/logout') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      if (token) removeSession(token);
      return sendJson(res, 200, { ok: true });
    }

    // 5. Auth: Admin Login
    if (reqPath === '/api/auth/admin/login') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      const inName = String(body.name || '').replace(/\s+/g, ' ').trim();
      const inPwd = String(body.password || '');
      if (!inName) {
        return sendJson(res, 400, { ok: false, error: 'Please enter the administrator name' });
      }
      if (!inPwd) {
        return sendJson(res, 400, { ok: false, error: 'Please enter your password' });
      }

      const admin = auth.admin || {};
      const adminEmail = db.settings?.adminProfile?.email ? String(db.settings.adminProfile.email).trim().toLowerCase() : '';
      const normAdminName = String(admin.name || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const normAdminUser = String(admin.username || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const inLower = inName.toLowerCase();

      const nameMatches = inLower === normAdminName || inLower === normAdminUser || (adminEmail && inLower === adminEmail);
      const pwdValid = verifyPassword(inPwd, admin);

      if (!nameMatches || !pwdValid) {
        return sendJson(res, 401, { ok: false, error: 'Invalid administrator name or password' });
      }

      const newSess = await createSession('admin', 'admin-primary', admin.name || inName);
      addActivityLog(db, `Administrator ${admin.name || inName} signed in`);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);

      return sendJson(res, 200, {
        ok: true,
        token: newSess.token,
        role: 'admin',
        admin: {
          name: admin.name,
          designation: admin.designation,
          mustChangePassword: Boolean(admin.mustChangePassword)
        }
      });
    }

    // 6. Auth: Admin Change Password
    if (reqPath === '/api/auth/admin/change-password') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      if (!session || session.role !== 'admin') {
        return sendJson(res, 403, { ok: false, error: 'Administrator authentication required' });
      }
      const curPwd = String(body.currentPassword || '');
      const newPwd = String(body.newPassword || '');
      if (!curPwd || !newPwd) {
        return sendJson(res, 400, { ok: false, error: 'Current password and new password are required' });
      }
      if (newPwd.length < 8) {
        return sendJson(res, 400, { ok: false, error: 'New admin password must be at least 8 characters' });
      }
      if (!verifyPassword(curPwd, auth.admin)) {
        return sendJson(res, 401, { ok: false, error: 'Current password is incorrect' });
      }

      const newH = hashPassword(newPwd);
      auth.admin.salt = newH.salt;
      auth.admin.hash = newH.hash;
      auth.admin.iterations = newH.iterations;
      auth.admin.mustChangePassword = false;
      auth.admin.updatedAt = new Date().toISOString();
      await saveAuth(auth);

      addActivityLog(db, 'Administrator password changed securely');
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);

      return sendJson(res, 200, { ok: true, mustChangePassword: false });
    }

    // 7. Auth: Student Login
    if (reqPath === '/api/auth/student/login') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      const ident = String(body.identifier || '').replace(/\s+/g, ' ').trim();
      const pwd = String(body.password || '');
      if (!ident) {
        return sendJson(res, 400, { ok: false, error: 'Please enter your register number, email, or name' });
      }
      if (!pwd) {
        return sendJson(res, 400, { ok: false, error: 'Please enter your password' });
      }

      const students = Array.isArray(db.students) ? db.students : [];
      const searchResult = findStudentByIdentifier(students, ident);

      if (searchResult.multiple) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Multiple students match that search. Please sign in using your register number or email.'
        });
      }

      const match = searchResult.match;
      if (!match) {
        return sendJson(res, 401, { ok: false, error: 'Student account not found' });
      }
      if (match.status === 'Deactivated') {
        return sendJson(res, 403, { ok: false, error: 'This student account is deactivated. Contact administration.' });
      }

      const cred = auth.studentCredentials[match.id];
      if (!cred) {
        return sendJson(res, 401, {
          ok: false,
          error: 'No password is set for this account. Please ask your administrator to set a password.'
        });
      }

      if (!verifyPassword(pwd, cred)) {
        return sendJson(res, 401, { ok: false, error: 'Incorrect Password' });
      }

      match.hasLoggedIn = true;
      match.lastLoginAt = new Date().toISOString();
      match.status = 'Active';
      delete match.password;
      delete match._newPassword;

      addActivityLog(db, `Student ${match.name} signed in`);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);

      const newSess = await createSession('student', match.id, match.name);
      return sendJson(res, 200, {
        ok: true,
        token: newSess.token,
        role: 'student',
        student: match
      });
    }

    // 7b. Auth: Staff / Teacher Login
    if (reqPath === '/api/auth/staff/login' && method === 'POST') {
      const ident = String(body.identifier || '').trim().toLowerCase();
      const pwd = String(body.password || '');
      if (!ident || !pwd) {
        return sendJson(res, 400, { ok: false, error: 'Staff email/name and password are required.' });
      }
      const teachers = Array.isArray(db.teachers) ? db.teachers : [];
      const teacher = teachers.find((t) => t && (
        String(t.email || '').trim().toLowerCase() === ident ||
        String(t.name || '').trim().toLowerCase() === ident
      ));
      if (!teacher) {
        return sendJson(res, 401, { ok: false, error: 'Staff account not found.' });
      }
      auth.teacherCredentials = auth.teacherCredentials || {};
      const cred = auth.teacherCredentials[teacher.id];
      if (!cred) {
        return sendJson(res, 401, { ok: false, error: 'No staff password set. Ask your Administrator to set your Staff Portal password in Manage Teachers.' });
      }
      if (!verifyPassword(pwd, cred)) {
        return sendJson(res, 401, { ok: false, error: 'Incorrect staff password.' });
      }
      const newSess = await createSession('teacher', teacher.id, teacher.name);
      addActivityLog(db, `Staff ${teacher.name} signed in`);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, {
        ok: true,
        token: newSess.token,
        role: 'teacher',
        teacher: {
          id: teacher.id,
          name: teacher.name,
          email: teacher.email || '',
          department: teacher.department || '',
          designation: teacher.designation || 'Faculty',
          assignedClasses: teacher.assignedClasses || (teacher.department ? [teacher.department] : []),
        },
      });
    }

    // 7c. Admin: Set Staff Password & Assigned Classes
    if (reqPath === '/api/admin/staff/set-password' && method === 'POST') {
      if (!session || session.role !== 'admin') {
        return sendJson(res, 403, { ok: false, error: 'Administrator authentication required' });
      }
      const teacherId = String(body.teacherId || '').trim();
      const newPwd = String(body.password || '');
      if (!teacherId || newPwd.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'Teacher ID and password (min 6 chars) are required.' });
      }
      const teacher = (db.teachers || []).find((t) => t && t.id === teacherId);
      if (!teacher) return sendJson(res, 404, { ok: false, error: 'Teacher not found.' });
      if (Array.isArray(body.assignedClasses)) {
        teacher.assignedClasses = body.assignedClasses.map((c) => String(c).trim()).filter(Boolean);
      }
      auth.teacherCredentials = auth.teacherCredentials || {};
      auth.teacherCredentials[teacher.id] = hashPassword(newPwd);
      await saveAuth(auth);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    // 8. Auth: Student Register
    if (reqPath === '/api/auth/student/register') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const regNo = String(body.regNo || '').trim().toUpperCase();
      const pwd = String(body.password || '');

      if (!name || !email || !regNo) {
        return sendJson(res, 400, { ok: false, error: 'Name, email, and register number are required' });
      }
      if (!pwd || pwd.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'Password must be at least 6 characters' });
      }

      const students = Array.isArray(db.students) ? db.students : [];
      const dupCheck = findDuplicateStudent(students, { regNo, email, phone });
      if (dupCheck.duplicate) {
        return sendJson(res, 409, { ok: false, error: dupCheck.message });
      }

      const stuId = 'stu-' + Date.now();
      const nowIso = new Date().toISOString();
      const newStu = {
        id: stuId,
        name,
        initials: makeInitials(name),
        email,
        phone,
        regNo,
        department: String(body.department || '').trim(),
        program: String(body.program || '').trim(),
        year: body.year || 'Year 1',
        section: body.section ? String(body.section).trim() : 'Sec A',
        semester: 'Semester 1',
        cgpa: '-',
        attendance: 0,
        aiScore: '-',
        creditsCleared: '-',
        status: 'Active',
        hasLoggedIn: true,
        lastLoginAt: nowIso,
        aiProvisioned: true,
        avatarDataUrl: ''
      };

      auth.studentCredentials[stuId] = hashPassword(pwd);
      await saveAuth(auth);

      db.students = [newStu, ...students];
      addActivityLog(db, `Registered student ${name} (${regNo})`);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = nowIso;
      await saveDb(db);

      const newSess = await createSession('student', stuId, name);
      return sendJson(res, 200, {
        ok: true,
        token: newSess.token,
        role: 'student',
        student: newStu
      });
    }

    // 9. Auth: Student Change Password
    if (reqPath === '/api/auth/student/change-password') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      if (!session) {
        return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      }
      const targetId = session.role === 'admin' && body.studentId ? String(body.studentId) : String(session.userId);
      const newPwd = String(body.newPassword || '');
      if (!newPwd || newPwd.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'New password must be at least 6 characters' });
      }
      if (session.role !== 'admin') {
        const curPwd = String(body.currentPassword || '');
        if (!curPwd) {
          return sendJson(res, 400, { ok: false, error: 'Please enter your current password' });
        }
        const stored = auth.studentCredentials[targetId];
        if (!stored || !verifyPassword(curPwd, stored)) {
          return sendJson(res, 401, { ok: false, error: 'Current password is incorrect' });
        }
      }

      auth.studentCredentials[targetId] = hashPassword(newPwd);
      await saveAuth(auth);
      return sendJson(res, 200, { ok: true });
    }

    // 10. Data: State GET
    if (reqPath === '/api/state' && method === 'GET') {
      return sendJson(res, 200, sanitizeDbForClient(db));
    }

    // 11. Data: State PUT / POST
    if (reqPath === '/api/state' && (method === 'PUT' || method === 'POST')) {
      if (!session || session.role !== 'admin') {
        return sendJson(res, 403, { ok: false, error: 'Administrator authentication required' });
      }
      if (!body || typeof body !== 'object') {
        return sendJson(res, 400, { error: 'Empty payload' });
      }

      let authUpdated = false;
      if (Array.isArray(body.students)) {
        body.students.forEach((stu) => {
          if (!stu) return;
          if (stu._newPassword) {
            auth.studentCredentials[stu.id] = hashPassword(String(stu._newPassword));
            authUpdated = true;
            delete stu._newPassword;
          }
          delete stu.password;
        });
      }

      if (body.settings?.adminProfile?.name) {
        const newAdminName = String(body.settings.adminProfile.name).trim();
        if (auth.admin.name !== newAdminName) {
          auth.admin.name = newAdminName;
          auth.admin.designation = String(body.settings.adminProfile.designation || 'Administrator').trim();
          authUpdated = true;
        }
      }
      if (authUpdated) await saveAuth(auth);

      if (Array.isArray(body.timetable)) {
        body.timetable.forEach((slot, idx) => {
          if (slot && !slot.id) {
            slot.id = `tt-${idx + 1}-${Date.now()}`;
          }
        });
      }

      // Preserve server-managed collections so Admin state saves never overwrite them
      body.pushSubscriptions = Array.isArray(db.pushSubscriptions) ? db.pushSubscriptions : [];
      body.aiChatThreads = Array.isArray(db.aiChatThreads) ? db.aiChatThreads : [];
      body.inAppNotifications = Array.isArray(db.inAppNotifications) ? db.inAppNotifications : [];
      body.notificationReads = db.notificationReads && typeof db.notificationReads === 'object' ? db.notificationReads : {};
      body.notificationLogs = Array.isArray(db.notificationLogs) ? db.notificationLogs : [];
      body.notificationTemplates = db.notificationTemplates && typeof db.notificationTemplates === 'object' ? db.notificationTemplates : {};
      body.sentDeadlineReminders = Array.isArray(db.sentDeadlineReminders) ? db.sentDeadlineReminders : [];
      body.attendanceRecords = Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [];
      body.attendanceSummaries = db.attendanceSummaries && typeof db.attendanceSummaries === 'object' ? db.attendanceSummaries : {};
      body.examMarks = Array.isArray(db.examMarks) ? db.examMarks : [];
      body.assignmentSubmissions = db.assignmentSubmissions && typeof db.assignmentSubmissions === 'object' ? db.assignmentSubmissions : {};
      body.academicAuditLogs = Array.isArray(db.academicAuditLogs) ? db.academicAuditLogs : [];
      body.academicReports = Array.isArray(db.academicReports) ? db.academicReports : [];
      body.academicImportHistory = Array.isArray(db.academicImportHistory) ? db.academicImportHistory : [];
      body.smsLogs = Array.isArray(db.smsLogs) ? db.smsLogs : [];
      body.personalReminders = Array.isArray(db.personalReminders) ? db.personalReminders : [];
      body.aiUsageLogs = Array.isArray(db.aiUsageLogs) ? db.aiUsageLogs : [];
      body.aiConversations = Array.isArray(db.aiConversations) ? db.aiConversations : [];
      body.aiQuizAttempts = Array.isArray(db.aiQuizAttempts) ? db.aiQuizAttempts : [];

      body.revision = (db.revision || 1) + 1;
      body.updatedAt = new Date().toISOString();
      const saveResult = await saveDb(body);

      // If Supabase is configured and save to Supabase failed, do NOT claim success!
      const hasSupabase = !!(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY));
      if (hasSupabase && !saveResult?.saved) {
        return sendJson(res, 500, {
          ok: false,
          error: 'Database write to Supabase failed. Changes could not be permanently saved.',
          storageUsed: saveResult?.storageUsed || 'failed',
          supabaseSaved: false
        });
      }

      return sendJson(res, 200, {
        ok: true,
        revision: body.revision,
        updatedAt: body.updatedAt,
        storageUsed: saveResult?.storageUsed || 'unknown',
        supabaseSaved: saveResult?.saved === true,
      });
    }

    // 12. Heartbeat — POST /api/heartbeat (student sends every 30s to signal presence)
    if (reqPath === '/api/heartbeat') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      if (!session) {
        return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      }
      const studentId = session.role === 'student' ? session.userId : null;
      if (!studentId) {
        return sendJson(res, 400, { ok: false, error: 'Heartbeat is for students only' });
      }
      const now = Date.now();
      // Purge stale heartbeats older than 90 seconds
      for (const sid of Object.keys(cachedHeartbeats)) {
        if (now - cachedHeartbeats[sid].lastSeen > 90000) delete cachedHeartbeats[sid];
      }
      cachedHeartbeats[studentId] = { name: session.name, lastSeen: now };
      return sendJson(res, 200, { ok: true, studentId, lastSeen: new Date(now).toISOString() });
    }

    // 12b. Online Students — GET /api/online-students (returns who is online in last 90s)
    if (reqPath === '/api/online-students') {
      if (method !== 'GET') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      const now = Date.now();
      const online = [];
      for (const sid of Object.keys(cachedHeartbeats)) {
        const hb = cachedHeartbeats[sid];
        if (now - hb.lastSeen <= 90000) {
          online.push({ studentId: sid, name: hb.name, lastSeen: new Date(hb.lastSeen).toISOString() });
        } else {
          delete cachedHeartbeats[sid];
        }
      }
      return sendJson(res, 200, { ok: true, online, count: online.length, serverTime: new Date().toISOString() });
    }

    // 13. Student Action
    if (reqPath === '/api/student/action') {
      if (method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      if (!session) {
        return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      }
      const action = String(body.action || '');

      if (action === 'updateAvatar') {
        const targetId = session.role === 'admin' && body.studentId ? String(body.studentId) : String(session.userId);
        const target = (db.students || []).find((s) => s && s.id === targetId);
        if (target) {
          target.avatarDataUrl = String(body.avatarDataUrl || '');
          db.revision = (db.revision || 1) + 1;
          db.updatedAt = new Date().toISOString();
          await saveDb(db);
          return sendJson(res, 200, { ok: true, revision: db.revision });
        }
      }

      if (action === 'submitAssignment') {
        const asg = (db.assignments || []).find((a) => a && a.id === String(body.assignmentId));
        if (asg) {
          asg.status = 'Graded';
          asg.dueLabel = 'Submitted';
          asg.submissionFile = String(body.fileName || '');
          asg.score = Number(body.score) || 0;
          asg.feedback = String(body.feedback || '');
          addActivityLog(db, `${session.name} submitted ${asg.title}`);
          db.revision = (db.revision || 1) + 1;
          db.updatedAt = new Date().toISOString();
          await saveDb(db);
          return sendJson(res, 200, { ok: true, revision: db.revision });
        }
      }

      if (action === 'appendChatMessage') {
        db.chatMessages = [...(db.chatMessages || []), body.message];
        db.revision = (db.revision || 1) + 1;
        db.updatedAt = new Date().toISOString();
        await saveDb(db);
        return sendJson(res, 200, { ok: true, revision: db.revision });
      }

      if (action === 'clearChat') {
        db.chatMessages = [];
        db.revision = (db.revision || 1) + 1;
        db.updatedAt = new Date().toISOString();
        await saveDb(db);
        return sendJson(res, 200, { ok: true, revision: db.revision });
      }

      if (action === 'postLiveQA') {
        const cls = (db.liveClasses || []).find((c) => c && c.id === String(body.classId || ''));
        if (cls) {
          cls.qa = cls.qa || [];
          cls.qa.push({
            id: 'qa-' + Date.now(),
            author: session.name || 'Student',
            regNo: String(body.regNo || ''),
            text: String(body.text || '').trim(),
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          });
          addActivityLog(db, `${session.name} asked a question in live class`);
          db.revision = (db.revision || 1) + 1;
          db.updatedAt = new Date().toISOString();
          await saveDb(db);
          return sendJson(res, 200, { ok: true, revision: db.revision });
        }
        return sendJson(res, 404, { ok: false, error: 'Live class not found' });
      }

      return sendJson(res, 400, { ok: false, error: 'Unknown student action' });
    }

    // 14. AI Automated SMS Reminder System Endpoints
    if (reqPath === '/api/sms/status' && method === 'GET') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const cfg = getSmsGatewayConfig();
      return sendJson(res, 200, {
        ok: true,
        configured: cfg.configured,
        provider: cfg.provider,
        templates: { ...getDefaultSmsTemplates(), ...(db.smsTemplates || {}) },
      });
    }

    if (reqPath === '/api/sms/phone/send-otp' && method === 'POST') {
      if (!session || session.role !== 'student') {
        return sendJson(res, 403, { ok: false, error: 'Student authentication required' });
      }
      const norm = normalizeIndianPhone(body.phone);
      if (!norm.valid) {
        return sendJson(res, 400, { ok: false, error: 'Please enter a valid 10-digit Indian mobile number (or +91 format).' });
      }
      const stu = (db.students || []).find((s) => s && s.id === session.userId);
      if (!stu) return sendJson(res, 404, { ok: false, error: 'Student record not found' });

      const otpCode = String(crypto.randomInt(100000, 999999));
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const smsRes = await sendRealSms({
        to: norm.e164,
        message: `Live AI Classroom: Your mobile verification OTP is ${otpCode}. Valid for 10 minutes.`,
      });

      db.smsLogs = Array.isArray(db.smsLogs) ? db.smsLogs : [];
      db.smsLogs.unshift({
        id: 'sms-' + crypto.randomUUID(),
        dedupeKey: `otp:${stu.id}:${Date.now()}`,
        studentId: stu.id,
        studentName: stu.name,
        phone: norm.e164,
        category: 'otp',
        message: 'OTP Verification Code (redacted)',
        provider: smsRes.provider,
        providerMessageId: smsRes.providerMessageId || '',
        status: smsRes.status,
        error: smsRes.error || '',
        createdAt: new Date().toISOString(),
      });

      if (!smsRes.ok) {
        db.revision = (db.revision || 1) + 1;
        db.updatedAt = new Date().toISOString();
        await saveDb(db);
        return sendJson(res, smsRes.configured ? 502 : 503, {
          ok: false,
          gatewayConfigured: smsRes.configured,
          error: smsRes.error || 'Failed to send verification OTP SMS.',
        });
      }

      stu.phone = norm.e164;
      stu.phoneVerified = false;
      stu._phoneOtp = {
        hash: crypto.createHmac('sha256', SESSION_SECRET).update(`${stu.id}:${norm.e164}:${otpCode}`).digest('hex'),
        expiresAt,
      };
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, phone: norm.e164, message: 'Verification OTP sent to your mobile number.' });
    }

    if (reqPath === '/api/sms/phone/verify-otp' && method === 'POST') {
      if (!session || session.role !== 'student') {
        return sendJson(res, 403, { ok: false, error: 'Student authentication required' });
      }
      const stu = (db.students || []).find((s) => s && s.id === session.userId);
      if (!stu) return sendJson(res, 404, { ok: false, error: 'Student record not found' });

      const otp = String(body.otp || '').trim();
      if (!stu._phoneOtp || !stu._phoneOtp.hash || new Date(stu._phoneOtp.expiresAt) <= new Date()) {
        return sendJson(res, 400, { ok: false, error: 'OTP expired or not requested. Please request a new OTP.' });
      }
      const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`${stu.id}:${stu.phone}:${otp}`).digest('hex');
      if (expected !== stu._phoneOtp.hash) {
        return sendJson(res, 400, { ok: false, error: 'Invalid OTP code.' });
      }
      stu.phoneVerified = true;
      delete stu._phoneOtp;
      addActivityLog(db, `Student ${stu.name} verified mobile number`);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, phone: stu.phone, phoneVerified: true });
    }

    if (reqPath === '/api/notifications/logs' && method === 'GET') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Administrator or Teacher access required.' });
      }
      const vapid = getVapidConfig();
      const subs = Array.isArray(db.pushSubscriptions) ? db.pushSubscriptions : [];
      return sendJson(res, 200, {
        ok: true,
        pushEnabled: vapid.configured,
        subscribedDevicesCount: subs.length,
        templates: { ...getDefaultNotificationTemplates(), ...(db.notificationTemplates || {}) },
        logs: (db.notificationLogs || []).slice(0, 100),
      });
    }

    if (reqPath === '/api/notifications/templates' && method === 'POST') {
      if (!session || session.role !== 'admin') {
        return sendJson(res, 403, { ok: false, error: 'Administrator authentication required' });
      }
      db.notificationTemplates = {
        ...getDefaultNotificationTemplates(),
        ...(db.notificationTemplates || {}),
        ...(body.templates || {}),
      };
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, templates: db.notificationTemplates });
    }

    if ((reqPath === '/api/notifications/run-now' && method === 'POST') || (reqPath === '/api/notifications/cron' && method === 'GET')) {
      const cronSecret = process.env.CRON_SECRET || '';
      const isVercelCron = req.headers['x-vercel-cron'] === '1';
      const hasCronAuth = cronSecret && token === cronSecret;
      const isAdmin = session && session.role === 'admin';
      if (!isVercelCron && !hasCronAuth && !isAdmin) {
        return sendJson(res, 403, { ok: false, error: 'Authorized cron or administrator access required.' });
      }

      // Scheduled Deadline Push & In-App Reminders (3 days, 1 day, 1 hour before in IST)
      db.sentDeadlineReminders = Array.isArray(db.sentDeadlineReminders) ? db.sentDeadlineReminders : [];
      db.inAppNotifications = Array.isArray(db.inAppNotifications) ? db.inAppNotifications : [];
      const sentSet = new Set(db.sentDeadlineReminders);
      const nowMs = Date.now();
      let deadlineRemindersSent = 0;
      let pushSentTotal = 0;
      let pushFailedTotal = 0;
      let pushExpiredTotal = 0;

      const parseDueMs = (item, type) => {
        if (item.dueAt && !Number.isNaN(Date.parse(item.dueAt))) return Date.parse(item.dueAt);
        const datePart = type === 'exam' ? item.date : (item.dueDate || '');
        if (!datePart) return NaN;
        const rawT = String(type === 'exam' ? (item.time || '09:30') : (item.dueTime || '23:59')).trim();
        let time24 = '23:59';
        const m = rawT.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (m) {
          let h = Number(m[1]);
          if (m[3].toUpperCase() === 'PM' && h < 12) h += 12;
          if (m[3].toUpperCase() === 'AM' && h === 12) h = 0;
          time24 = `${String(h).padStart(2, '0')}:${m[2]}`;
        } else if (/^\d{2}:\d{2}/.test(rawT)) {
          time24 = rawT.slice(0, 5);
        }
        return Date.parse(`${datePart}T${time24}:00+05:30`);
      };

      const checkWindows = [
        { key: '3d', maxMs: 72 * 3600000, minMs: 24 * 3600000, label: '3 days left' },
        { key: '1d', maxMs: 24 * 3600000, minMs: 1 * 3600000, label: '1 day left' },
        { key: '1h', maxMs: 1 * 3600000, minMs: 0, label: '1 hour left' },
      ];

      const reminderTargets = [
        ...(db.assignments || []).filter((a) => a && a.status === 'Pending' && !a.cancelled).map((a) => ({ type: 'assignment', item: a })),
        ...(db.exams || []).filter((e) => e && !e.cancelled).map((e) => ({ type: 'exam', item: e })),
      ];

      for (const { type, item } of reminderTargets) {
        const dueMs = parseDueMs(item, type);
        if (Number.isNaN(dueMs) || dueMs <= nowMs) continue;
        const diffMs = dueMs - nowMs;
        const remCfg = item.reminderSettings || { threeDays: true, oneDay: true, oneHour: true };

        for (const win of checkWindows) {
          if (win.key === '3d' && remCfg.threeDays === false) continue;
          if (win.key === '1d' && remCfg.oneDay === false) continue;
          if (win.key === '1h' && remCfg.oneHour === false) continue;
          if (diffMs > win.maxMs || diffMs <= win.minMs) continue;

          const dedupeKey = `${type}:${item.id}:${win.key}:${dueMs}`;
          if (sentSet.has(dedupeKey)) continue;
          sentSet.add(dedupeKey);
          db.sentDeadlineReminders.push(dedupeKey);
          deadlineRemindersSent++;

          const title = type === 'exam' ? `Exam Reminder (${win.label}): ${item.title}` : `Assignment Deadline (${win.label}): ${item.title}`;
          const bodyText = type === 'exam'
            ? `${item.courseCode ? item.courseCode + ' • ' : ''}${item.date} at ${item.time}${item.venue ? ' • ' + item.venue : ''}`
            : `${item.course || 'Course'} • Due ${item.dueDate || item.dueLabel || ''}`;
          const linkHash = type === 'exam' ? '#student/home' : '#student/assignments';

          db.inAppNotifications.unshift({
            id: `rem-${type}-${item.id}-${win.key}-${Date.now()}`,
            userId: 'ALL',
            targetClass: item.targetClass || 'ALL',
            type,
            title,
            body: bodyText,
            url: linkHash,
            read: false,
            createdAt: new Date().toISOString(),
          });

          try {
            const pRes = await broadcastPushToDbSubscribers(db, {
              title,
              body: bodyText,
              url: `/${linkHash}`,
              targetRole: 'student',
              targetClass: item.targetClass || 'ALL',
              category: type,
              eventKey: dedupeKey,
            });
            pushSentTotal += pRes.sent || 0;
            pushFailedTotal += pRes.failed || 0;
            pushExpiredTotal += pRes.expiredRemoved || 0;
          } catch {}
        }
      }

      if (db.sentDeadlineReminders.length > 500) db.sentDeadlineReminders = db.sentDeadlineReminders.slice(-500);
      if (db.inAppNotifications.length > 200) db.inAppNotifications = db.inAppNotifications.slice(0, 200);

      if (deadlineRemindersSent > 0 || pushExpiredTotal > 0 || pushSentTotal > 0 || pushFailedTotal > 0) {
        db.revision = (db.revision || 1) + 1;
        db.updatedAt = new Date().toISOString();
        await saveDb(db);
      }
      return sendJson(res, 200, {
        ok: true,
        processed: deadlineRemindersSent,
        sent: pushSentTotal,
        failed: pushFailedTotal,
        expiredRemoved: pushExpiredTotal,
      });
    }

    // 14b. AI Hub Endpoints (25 Free-First Gemini Capabilities)
    if (reqPath === '/api/ai/status' && method === 'GET') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const roleTools = TOOL_CATALOG.filter((t) => t.roles.includes(session.role));
      const usedToday = getDailyUsageCount(db, session.userId);
      const dailyLimit = DAILY_QUOTA[session.role] || 40;
      const myConvs = (db.aiConversations || []).filter((c) => c.userId === session.userId).slice(0, 25);
      const myThreads = (db.aiChatThreads || []).filter((t) => t.userId === session.userId).slice(0, 30);
      const myQuizzes = (db.aiQuizAttempts || []).filter((q) => q.studentId === session.userId).slice(0, 20);
      const health = await checkGeminiHealth();
      return sendJson(res, 200, {
        ok: true,
        geminiConfigured: health.configured,
        geminiHealthy: health.healthy,
        geminiModel: health.activeModel,
        geminiStatusReason: health.reason,
        role: session.role,
        usedToday,
        dailyLimit,
        tools: roleTools,
        conversations: myConvs,
        threads: myThreads,
        quizAttempts: myQuizzes,
      });
    }

    if (reqPath === '/api/ai/threads') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      if (method === 'GET') {
        const myThreads = (db.aiChatThreads || []).filter((t) => t.userId === session.userId).slice(0, 40);
        return sendJson(res, 200, { ok: true, threads: myThreads });
      }
      if (method === 'DELETE') {
        const id = String(new URL(req.url || '', 'http://localhost').searchParams.get('id') || body.id || '').trim();
        db.aiChatThreads = (db.aiChatThreads || []).filter((t) => !(t.id === id && t.userId === session.userId));
        db.revision = (db.revision || 1) + 1;
        db.updatedAt = new Date().toISOString();
        await saveDb(db);
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
    }

    // 14c. Web Push & In-App Notifications
    if (reqPath === '/api/push/status' && method === 'GET') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const vapid = getVapidConfig();
      const mySubs = (db.pushSubscriptions || []).filter((s) => s && s.userId === session.userId && s.endpoint);
      return sendJson(res, 200, {
        ok: true,
        pushEnabled: vapid.configured,
        subscribed: mySubs.length > 0,
        deviceCount: mySubs.length,
        endpoints: mySubs.map((s) => s.endpoint),
      });
    }

    if (reqPath === '/api/push/subscribe' && method === 'POST') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const sub = body.subscription;
      if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
        return sendJson(res, 400, { ok: false, error: 'Invalid push subscription payload' });
      }
      db.pushSubscriptions = Array.isArray(db.pushSubscriptions) ? db.pushSubscriptions : [];
      db.pushSubscriptions = db.pushSubscriptions.filter((s) => s && s.endpoint !== sub.endpoint);
      db.pushSubscriptions.unshift({
        id: 'push-' + Date.now(),
        userId: session.userId,
        role: session.role,
        endpoint: sub.endpoint,
        keys: sub.keys,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
        createdAt: new Date().toISOString(),
      });
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      const saveResult = await saveDb(db);
      const hasSupabase = !!(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY));
      if (hasSupabase && !saveResult?.saved) {
        console.error(`[Push] Failed to persist subscription in Supabase for userId=${session.userId}`);
        return sendJson(res, 500, { ok: false, error: 'Failed to save push subscription to database.' });
      }
      const userCount = db.pushSubscriptions.filter((s) => s.userId === session.userId).length;
      console.log(`[Push] Subscribed userId=${session.userId} role=${session.role} userDevices=${userCount} totalDevices=${db.pushSubscriptions.length}`);
      return sendJson(res, 200, { ok: true, subscribed: true, deviceCount: userCount });
    }

    if (reqPath === '/api/push/unsubscribe' && method === 'POST') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const endpoint = String(body.endpoint || '');
      db.pushSubscriptions = (db.pushSubscriptions || []).filter((s) => !(s.userId === session.userId && (!endpoint || s.endpoint === endpoint)));
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (reqPath === '/api/push/test' && method === 'POST') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const vapid = getVapidConfig();
      if (!vapid.configured) {
        return sendJson(res, 503, { ok: false, error: 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not configured on Vercel.' });
      }
      const userSubs = (db.pushSubscriptions || []).filter((s) => s && s.userId === session.userId && s.endpoint);
      console.log(`[Push] Test push requested by userId=${session.userId}, matchedDevices=${userSubs.length}, totalInDb=${(db.pushSubscriptions || []).length}`);
      if (userSubs.length === 0) {
        return sendJson(res, 404, {
          ok: false,
          sent: 0,
          deviceCount: 0,
          error: 'No registered push devices found in database for your account. Please click "Enable Push Alerts" first.',
        });
      }
      const resPush = await broadcastPushToDbSubscribers(db, {
        title: 'Live AI Classroom',
        body: `Push notifications are active for ${session.name}!`,
        url: session.role === 'admin' ? '#admin/dashboard' : '#student/home',
        targetUserId: session.userId,
      });
      if (resPush.expiredRemoved > 0) {
        db.revision = (db.revision || 1) + 1;
        db.updatedAt = new Date().toISOString();
        await saveDb(db);
      }
      if (resPush.sent === 0) {
        return sendJson(res, 502, {
          ok: false,
          ...resPush,
          error: resPush.lastError || 'Push delivery failed for all registered devices. Please re-subscribe.',
        });
      }
      return sendJson(res, 200, { ok: true, ...resPush });
    }

    if (reqPath === '/api/notifications' && method === 'GET') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const stu = session.role === 'student' ? (db.students || []).find((s) => s && s.id === session.userId) : null;
      const stored = (db.inAppNotifications || []).filter((n) => {
        if (!n) return false;
        if (n.userId === session.userId) return true;
        if (n.userId !== 'ALL') return false;
        if (session.role === 'student' && n.targetClass && String(n.targetClass).toUpperCase() !== 'ALL') {
          return studentMatchesTargetClass(stu, n.targetClass);
        }
        return true;
      });
      const nowMs = Date.now();
      const dynamicAlerts = [];
      (db.exams || []).forEach((ex) => {
        const ts = Date.parse(`${ex.date}T09:00:00+05:30`);
        if (!Number.isNaN(ts) && ts > nowMs && ts - nowMs <= 7 * 86400000) {
          dynamicAlerts.push({
            id: `dyn-exam-${ex.id}`,
            title: `Upcoming Exam: ${ex.title}`,
            body: `${ex.date} at ${ex.time}${ex.venue ? ` • ${ex.venue}` : ''}`,
            category: 'exam',
            linkHash: session.role === 'admin' ? '#admin/resources' : '#student/home',
            isRead: false,
            createdAt: ex.date,
          });
        }
      });
      (db.assignments || []).filter((a) => a.status === 'Pending').slice(0, 5).forEach((a) => {
        dynamicAlerts.push({
          id: `dyn-asg-${a.id}`,
          title: `Pending Assignment: ${a.title}`,
          body: `${a.course} • Due: ${a.dueLabel}`,
          category: 'assignment',
          linkHash: session.role === 'admin' ? '#admin/resources' : '#student/assignments',
          isRead: false,
          createdAt: a.dueAt || '',
        });
      });
      (db.notices || []).slice(0, 5).forEach((n) => {
        dynamicAlerts.push({
          id: `dyn-not-${n.id}`,
          title: n.title,
          body: n.body,
          category: 'notice',
          linkHash: session.role === 'admin' ? '#admin/resources' : '#student/assignments?tab=notices',
          isRead: false,
          createdAt: n.createdAt || '',
        });
      });
      const readSet = new Set((db.notificationReads?.[session.userId]) || []);
      const combined = [...stored, ...dynamicAlerts].map((item) => ({
        ...item,
        isRead: item.isRead || readSet.has(item.id),
      }));
      const unreadCount = combined.filter((x) => !x.isRead).length;
      return sendJson(res, 200, { ok: true, unreadCount, notifications: combined.slice(0, 25) });
    }

    if (reqPath === '/api/notifications/publish' && method === 'POST') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Administrator or Teacher access required.' });
      }
      const title = String(body.title || 'New Classroom Update').slice(0, 140);
      const msgBody = String(body.body || '').slice(0, 300);
      const type = String(body.type || 'notice');
      const url = String(body.url || '#student/assignments');
      const targetClass = String(body.targetClass || 'ALL');
      const sendPush = body.sendPush !== false;

      db.inAppNotifications = Array.isArray(db.inAppNotifications) ? db.inAppNotifications : [];
      const notif = {
        id: `pub-${type}-${Date.now()}`,
        userId: 'ALL',
        targetClass,
        type,
        title,
        body: msgBody,
        url,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.inAppNotifications.unshift(notif);
      if (db.inAppNotifications.length > 200) db.inAppNotifications = db.inAppNotifications.slice(0, 200);

      let pushResult = { sent: 0, failed: 0, expiredRemoved: 0 };
      if (sendPush) {
        try {
          pushResult = await broadcastPushToDbSubscribers(db, {
            title,
            body: msgBody,
            url: url.startsWith('/') ? url : `/${url}`,
            targetRole: 'student',
            targetClass,
            category: type,
            eventKey: notif.id,
          });
        } catch {}
      }
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, notification: notif, push: pushResult });
    }

    if (reqPath === '/api/notifications/read' && method === 'POST') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      db.notificationReads = db.notificationReads || {};
      const existing = new Set(db.notificationReads[session.userId] || []);
      const ids = Array.isArray(body.ids) ? body.ids : [];
      ids.forEach((id) => existing.add(String(id)));
      db.notificationReads[session.userId] = [...existing].slice(-200);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (reqPath === '/api/ai/execute' && method === 'POST') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      let officialSlots = [];
      try {
        const mod = await import('../public/js/official-timetable.js');
        officialSlots = mod.OFFICIAL_TIMETABLE_SLOTS || [];
      } catch {}
      const result = await executeAiTool({
        db,
        session,
        toolId: String(body.toolId || '').trim(),
        input: body.input || {},
        officialSlots,
      });
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, result.ok ? 200 : (result.statusCode || 400), result);
    }

    if (reqPath === '/api/ai/quiz-attempt' && method === 'POST') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      db.aiQuizAttempts = Array.isArray(db.aiQuizAttempts) ? db.aiQuizAttempts : [];
      const attempt = {
        id: 'quiz-' + Date.now(),
        studentId: session.userId,
        topic: String(body.topic || 'General').slice(0, 120),
        difficulty: String(body.difficulty || 'Medium'),
        score: Number(body.score) || 0,
        totalQuestions: Number(body.totalQuestions) || 0,
        createdAt: new Date().toISOString(),
      };
      db.aiQuizAttempts.unshift(attempt);
      if (db.aiQuizAttempts.length > 200) db.aiQuizAttempts = db.aiQuizAttempts.slice(0, 200);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, attempt });
    }

    if (reqPath === '/api/ai/usage' && method === 'GET') {
      if (!session || session.role !== 'admin') {
        return sendJson(res, 403, { ok: false, error: 'Administrator authentication required' });
      }
      const logs = db.aiUsageLogs || [];
      return sendJson(res, 200, {
        ok: true,
        geminiConfigured: Boolean(getGeminiApiKey()),
        totalLogs: logs.length,
        logs: logs.slice(0, 50),
      });
    }

    // 14d. Student Academic Analytics & Monitoring APIs (Strict Role Isolation)
    if (reqPath === '/api/academic/me' && method === 'GET') {
      if (!session || session.role !== 'student') {
        return sendJson(res, 403, { ok: false, error: 'Student authentication required.' });
      }
      const stu = (db.students || []).find((s) => s && s.id === session.userId);
      if (!stu) return sendJson(res, 404, { ok: false, error: 'Authenticated student record not found.' });
      const profile = computeStudentAcademicProfile(db, stu);
      return sendJson(res, 200, { ok: true, profile });
    }

    if (reqPath === '/api/academic/overview' && method === 'GET') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Administrator or Staff authentication required.' });
      }
      const staffUser = session.role === 'teacher'
        ? (db.teachers || []).find((t) => t && t.id === session.userId) || null
        : null;
      if (session.role === 'teacher' && !staffUser) {
        return sendJson(res, 403, { ok: false, error: 'Staff profile not found.' });
      }
      const overview = computeAdminAnalyticsOverview(db, staffUser);
      return sendJson(res, 200, { ok: true, role: session.role, staffUser, ...overview });
    }

    if (reqPath === '/api/academic/student' && method === 'GET') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const urlObj = new URL(req.url || '', 'http://localhost');
      const requestedId = String(urlObj.searchParams.get('id') || '').trim();
      if (session.role === 'student') {
        if (requestedId && requestedId !== session.userId) {
          return sendJson(res, 403, { ok: false, error: 'Access denied: students can only view their own academic record.' });
        }
        const selfStu = (db.students || []).find((s) => s && s.id === session.userId);
        if (!selfStu) return sendJson(res, 404, { ok: false, error: 'Student not found' });
        return sendJson(res, 200, { ok: true, profile: computeStudentAcademicProfile(db, selfStu) });
      }
      if (session.role !== 'admin' && session.role !== 'teacher') {
        return sendJson(res, 403, { ok: false, error: 'Unauthorized role.' });
      }
      const stu = (db.students || []).find((s) => s && s.id === requestedId);
      if (!stu) return sendJson(res, 404, { ok: false, error: 'Student not found.' });
      if (session.role === 'teacher') {
        const staffUser = (db.teachers || []).find((t) => t && t.id === session.userId);
        if (!staffCanAccessStudent(staffUser, stu)) {
          return sendJson(res, 403, { ok: false, error: 'Access denied: student is outside your assigned classes.' });
        }
      }
      return sendJson(res, 200, { ok: true, profile: computeStudentAcademicProfile(db, stu) });
    }

    if (reqPath === '/api/academic/attendance' && method === 'GET') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Only authorized Admin or Staff can view the daily attendance register.' });
      }
      const staffUser = session.role === 'teacher' ? (db.teachers || []).find((t) => t && t.id === session.userId) : null;
      const u = new URL(req.url || '', 'http://localhost');
      const sheet = getDailyAttendanceSheet(db, {
        date: u.searchParams.get('date') || getTodayIST(),
        className: u.searchParams.get('className') || 'ALL',
        section: u.searchParams.get('section') || 'ALL',
        statusFilter: u.searchParams.get('status') || 'ALL',
        search: u.searchParams.get('search') || '',
        staffUser,
      });
      return sendJson(res, 200, { ok: true, ...sheet });
    }

    if (reqPath === '/api/academic/attendance' && method === 'POST') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Only authorized Admin or Staff can record official daily attendance.' });
      }
      const staffUser = session.role === 'teacher' ? (db.teachers || []).find((t) => t && t.id === session.userId) : null;
      const entries = Array.isArray(body.entries) ? body.entries : [body];
      const dateStr = String(body.date || getTodayIST()).slice(0, 10);
      const nowIso = new Date().toISOString();
      const publishAt = computeAttendancePublishAt(dateStr, nowIso);
      db.attendanceRecords = Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [];
      db.academicAuditLogs = Array.isArray(db.academicAuditLogs) ? db.academicAuditLogs : [];

      let updatedCount = 0;
      for (const item of entries) {
        const studentId = String(item?.studentId || '').trim();
        const status = normalizeDailyStatus(item?.status);
        if (!studentId || !status) continue;
        const stu = (db.students || []).find((s) => s && s.id === studentId);
        if (!stu) continue;
        if (staffUser && !staffCanAccessStudent(staffUser, stu)) {
          return sendJson(res, 403, { ok: false, error: `Access denied for student ${stu.name} (outside assigned classes).` });
        }
        const stuRegNorm = normalizeRegNo(stu.regNo);
        // Unique constraint: 1 official daily attendance record per student + date
        const existingIdx = db.attendanceRecords.findIndex(
          (r) => r && String(r.date || '').slice(0, 10) === dateStr && (r.studentId === studentId || (stuRegNorm && normalizeRegNo(r.regNo) === stuRegNorm))
        );
        const prevStatus = existingIdx >= 0 ? db.attendanceRecords[existingIdx].status : 'NOT_MARKED';
        const rec = {
          id: existingIdx >= 0 ? db.attendanceRecords[existingIdx].id : `att-${studentId}-${dateStr}`,
          studentId,
          regNo: stu.regNo || '',
          className: stu.department || '',
          section: stu.section || '',
          date: dateStr,
          status,
          markedById: session.userId,
          markedBy: session.name || session.userId,
          markedByRole: session.role,
          markedAt: nowIso,
          publishAt,
          updatedAt: nowIso,
        };
        if (existingIdx >= 0) db.attendanceRecords[existingIdx] = rec;
        else db.attendanceRecords.unshift(rec);

        // Recalculate student's aggregate attendance % (1 record per date)
        const stuAtt = db.attendanceRecords.filter((r) => r && r.studentId === studentId && r.status !== 'Holiday');
        const pres = stuAtt.filter((r) => normalizeDailyStatus(r.status) === 'PRESENT').length;
        stu.attendance = stuAtt.length > 0 ? Math.round((pres / stuAtt.length) * 100) : stu.attendance;

        db.academicAuditLogs.unshift({
          id: 'aud-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          action: 'DAILY_ATTENDANCE_UPDATE',
          targetStudentId: studentId,
          targetStudentName: stu.name,
          actorId: session.userId,
          actorName: session.name || session.userId,
          actorRole: session.role,
          summary: `Daily (${dateStr}): ${prevStatus} -> ${status}`,
          createdAt: nowIso,
        });
        updatedCount++;
      }
      if (db.academicAuditLogs.length > 300) db.academicAuditLogs = db.academicAuditLogs.slice(0, 300);
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = nowIso;
      await saveDb(db);
      return sendJson(res, 200, { ok: true, updatedCount, date: dateStr, publishAt });
    }

    if (reqPath === '/api/academic/marks' && method === 'POST') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Only authorized Admin or Staff can enter official examination marks.' });
      }
      const staffUser = session.role === 'teacher' ? (db.teachers || []).find((t) => t && t.id === session.userId) : null;
      const studentId = String(body.studentId || '').trim();
      const subject = String(body.subject || '').trim();
      const examTitle = String(body.examTitle || '').trim();
      const examType = String(body.examType || 'Internal').trim();
      const maxMarks = Math.max(1, Number(body.maxMarks) || 100);
      const marksObtained = Math.max(0, Math.min(maxMarks, Number(body.marksObtained)));
      if (!studentId || !subject || !examTitle || Number.isNaN(marksObtained)) {
        return sendJson(res, 400, { ok: false, error: 'Student, subject, exam title, and valid marks are required.' });
      }
      const stu = (db.students || []).find((s) => s && s.id === studentId);
      if (!stu) return sendJson(res, 404, { ok: false, error: 'Student not found.' });
      if (staffUser && !staffCanAccessStudent(staffUser, stu)) {
        return sendJson(res, 403, { ok: false, error: 'Access denied: student is outside your assigned classes.' });
      }

      db.examMarks = Array.isArray(db.examMarks) ? db.examMarks : [];
      db.academicAuditLogs = Array.isArray(db.academicAuditLogs) ? db.academicAuditLogs : [];
      const existingIdx = db.examMarks.findIndex(
        (m) => m && m.studentId === studentId && m.subject.toLowerCase() === subject.toLowerCase() && m.examTitle.toLowerCase() === examTitle.toLowerCase()
      );
      const prevMarks = existingIdx >= 0 ? `${db.examMarks[existingIdx].marksObtained}/${db.examMarks[existingIdx].maxMarks}` : 'None';
      const entry = {
        id: existingIdx >= 0 ? db.examMarks[existingIdx].id : `mk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        studentId,
        examTitle,
        examType,
        subject,
        maxMarks,
        marksObtained,
        recordedBy: session.name || session.userId,
        recordedByRole: session.role,
        updatedAt: new Date().toISOString(),
      };
      if (existingIdx >= 0) db.examMarks[existingIdx] = entry;
      else db.examMarks.unshift(entry);

      db.academicAuditLogs.unshift({
        id: 'aud-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        action: 'MARKS_UPDATE',
        targetStudentId: studentId,
        targetStudentName: stu.name,
        actorId: session.userId,
        actorName: session.name || session.userId,
        actorRole: session.role,
        summary: `${examTitle} • ${subject}: ${prevMarks} -> ${marksObtained}/${maxMarks}`,
        createdAt: new Date().toISOString(),
      });
      if (db.academicAuditLogs.length > 300) db.academicAuditLogs = db.academicAuditLogs.slice(0, 300);

      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, mark: entry });
    }

    if (reqPath === '/api/academic/assignment-status' && method === 'POST') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Only authorized Admin or Staff can update assignment submission status.' });
      }
      const staffUser = session.role === 'teacher' ? (db.teachers || []).find((t) => t && t.id === session.userId) : null;
      const assignmentId = String(body.assignmentId || '').trim();
      const studentId = String(body.studentId || '').trim();
      const status = String(body.status || 'Graded').trim();
      const score = body.score !== undefined && body.score !== '' ? Number(body.score) : null;
      const feedback = String(body.feedback || '').trim();
      const stu = (db.students || []).find((s) => s && s.id === studentId);
      if (!stu || !assignmentId) return sendJson(res, 400, { ok: false, error: 'Assignment ID and valid Student ID are required.' });
      if (staffUser && !staffCanAccessStudent(staffUser, stu)) {
        return sendJson(res, 403, { ok: false, error: 'Access denied: student is outside your assigned classes.' });
      }
      db.assignmentSubmissions = db.assignmentSubmissions && typeof db.assignmentSubmissions === 'object' ? db.assignmentSubmissions : {};
      db.assignmentSubmissions[`${assignmentId}:${studentId}`] = {
        assignmentId,
        studentId,
        status,
        score,
        feedback,
        updatedBy: session.name || session.userId,
        submittedAt: new Date().toISOString(),
      };
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (reqPath === '/api/academic/ai-analyze' && method === 'POST') {
      if (!session) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
      const scope = body.scope === 'class' ? 'class' : 'student';
      let targetId = String(body.targetId || '').trim();
      if (session.role === 'student') {
        if (scope !== 'student' || (targetId && targetId !== session.userId)) {
          return sendJson(res, 403, { ok: false, error: 'Students can only generate AI analysis for their own academic record.' });
        }
        targetId = session.userId;
      }
      const staffUser = session.role === 'teacher' ? (db.teachers || []).find((t) => t && t.id === session.userId) : null;
      const result = await generateAiAcademicReport({
        db,
        scope,
        targetId,
        staffUser,
        actor: { id: session.userId, name: session.name, role: session.role },
      });
      if (!result.ok) {
        return sendJson(res, result.statusCode || 502, result);
      }
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, result);
    }

    if (reqPath === '/api/academic/import/validate' && method === 'POST') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Only authorized Admin or Staff can validate academic Excel imports.' });
      }
      const type = body.type === 'marks' ? 'marks' : 'attendance';
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length) return sendJson(res, 400, { ok: false, error: 'No rows provided in Excel upload.' });
      const staffUser = session.role === 'teacher' ? (db.teachers || []).find((t) => t && t.id === session.userId) : null;
      const result = validateExcelImportRows({ db, type, rows, staffUser });
      return sendJson(res, 200, result);
    }

    if (reqPath === '/api/academic/import/confirm' && method === 'POST') {
      if (!session || (session.role !== 'admin' && session.role !== 'teacher')) {
        return sendJson(res, 403, { ok: false, error: 'Only authorized Admin or Staff can confirm academic Excel imports.' });
      }
      const type = body.type === 'marks' ? 'marks' : 'attendance';
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length) return sendJson(res, 400, { ok: false, error: 'No rows provided for import.' });
      const staffUser = session.role === 'teacher' ? (db.teachers || []).find((t) => t && t.id === session.userId) : null;
      const result = applyExcelImport({
        db,
        type,
        rows,
        fileName: body.fileName,
        sheetName: body.sheetName,
        overwriteExisting: Boolean(body.overwriteExisting),
        staffUser,
        actor: { id: session.userId, name: session.name, role: session.role },
      });
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, result);
    }

    if (reqPath === '/api/academic/settings' && method === 'POST') {
      if (!session || session.role !== 'admin') {
        return sendJson(res, 403, { ok: false, error: 'Administrator authentication required.' });
      }
      const minAtt = Math.max(0, Math.min(100, Number(body.minAttendanceWarning ?? 75)));
      db.settings = db.settings || {};
      db.settings.minAttendanceWarning = minAtt;
      db.revision = (db.revision || 1) + 1;
      db.updatedAt = new Date().toISOString();
      await saveDb(db);
      return sendJson(res, 200, { ok: true, minAttendanceWarning: minAtt });
    }

    // 15. Route Not Found
    return sendJson(res, 404, { ok: false, error: `API endpoint not found: ${method} ${reqPath}` });

  } catch (err) {
    console.error('Unhandled Vercel API Error:', err);
    return sendJson(res, 500, {
      ok: false,
      error: 'Internal server error: ' + (err?.message || 'Unexpected failure')
    });
  }
};
