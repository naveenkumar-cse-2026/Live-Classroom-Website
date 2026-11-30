/**
 * AI Automated SMS Reminder System — Real SMS Gateway & Scheduler
 * Supports Indian SMS Providers: Fast2SMS, MSG91, and Twilio.
 * NEVER fakes SMS delivery. Reports exact provider status or unconfigured error.
 */

const crypto = require('crypto');

function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return { valid: true, local10: digits, e164: `+91${digits}` };
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return { valid: true, local10: digits.slice(2), e164: `+${digits}` };
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return { valid: true, local10: digits.slice(-10), e164: `+${digits}` };
  }
  return { valid: false, local10: '', e164: '' };
}

function getSmsGatewayConfig() {
  const explicit = (process.env.SMS_PROVIDER || '').trim().toLowerCase();
  const fast2smsKey = (process.env.FAST2SMS_API_KEY || '').trim();
  const msg91Key = (process.env.MSG91_AUTH_KEY || '').trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();

  if (explicit === 'fast2sms' || (!explicit && fast2smsKey)) {
    return {
      configured: Boolean(fast2smsKey),
      provider: 'fast2sms',
      route: (process.env.FAST2SMS_ROUTE || 'q').trim(),
      senderId: (process.env.FAST2SMS_SENDER_ID || '').trim(),
      apiKey: fast2smsKey,
    };
  }
  if (explicit === 'msg91' || (!explicit && msg91Key)) {
    return {
      configured: Boolean(msg91Key && process.env.MSG91_TEMPLATE_ID),
      provider: 'msg91',
      senderId: (process.env.MSG91_SENDER_ID || 'ENORAI').trim(),
      templateId: (process.env.MSG91_TEMPLATE_ID || '').trim(),
      apiKey: msg91Key,
    };
  }
  if (explicit === 'twilio' || (!explicit && twilioSid && twilioToken && twilioFrom)) {
    return {
      configured: Boolean(twilioSid && twilioToken && twilioFrom),
      provider: 'twilio',
      sid: twilioSid,
      token: twilioToken,
      from: twilioFrom,
    };
  }
  return {
    configured: false,
    provider: explicit || 'unconfigured',
  };
}

async function sendRealSms({ to, message, dltTemplateId = '' }) {
  const phone = normalizeIndianPhone(to);
  if (!phone.valid) {
    return {
      ok: false,
      configured: true,
      provider: 'validation',
      status: 'failed',
      error: 'Invalid mobile phone number format.',
    };
  }

  const cfg = getSmsGatewayConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      provider: cfg.provider,
      status: 'failed',
      error: 'Real SMS gateway is not configured. Set FAST2SMS_API_KEY, MSG91_AUTH_KEY, or TWILIO_ACCOUNT_SID in Vercel Environment Variables.',
    };
  }

  try {
    if (cfg.provider === 'fast2sms') {
      const payload = {
        route: cfg.route || 'q',
        message: String(message).slice(0, 480),
        numbers: phone.local10,
      };
      if (cfg.route === 'dlt') {
        if (cfg.senderId) payload.sender_id = cfg.senderId;
        if (dltTemplateId || process.env.FAST2SMS_TEMPLATE_ID) {
          payload.template_id = dltTemplateId || process.env.FAST2SMS_TEMPLATE_ID;
        }
      }
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: cfg.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.return === true) {
        return {
          ok: true,
          configured: true,
          provider: 'fast2sms',
          status: 'sent',
          providerMessageId: data.request_id || '',
        };
      }
      return {
        ok: false,
        configured: true,
        provider: 'fast2sms',
        status: 'failed',
        error: data.message || `Fast2SMS HTTP ${res.status}`,
      };
    }

    if (cfg.provider === 'msg91') {
      const res = await fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: {
          authkey: cfg.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: dltTemplateId || cfg.templateId,
          sender: cfg.senderId,
          short_url: '0',
          recipients: [{ mobiles: `91${phone.local10}`, message: String(message) }],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.type === 'success') {
        return {
          ok: true,
          configured: true,
          provider: 'msg91',
          status: 'sent',
          providerMessageId: data.message || '',
        };
      }
      return {
        ok: false,
        configured: true,
        provider: 'msg91',
        status: 'failed',
        error: data.message || `MSG91 HTTP ${res.status}`,
      };
    }

    if (cfg.provider === 'twilio') {
      const params = new URLSearchParams({
        To: phone.e164,
        From: cfg.from,
        Body: String(message).slice(0, 480),
      });
      const auth = Buffer.from(`${cfg.sid}:${cfg.token}`).toString('base64');
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${cfg.sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.sid) {
        return {
          ok: true,
          configured: true,
          provider: 'twilio',
          status: data.status === 'delivered' ? 'delivered' : 'sent',
          providerMessageId: data.sid,
        };
      }
      return {
        ok: false,
        configured: true,
        provider: 'twilio',
        status: 'failed',
        error: data.message || `Twilio HTTP ${res.status}`,
      };
    }

    return { ok: false, configured: false, provider: cfg.provider, status: 'failed', error: 'Unsupported SMS provider' };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      provider: cfg.provider,
      status: 'failed',
      error: err?.message || 'SMS network request failed',
    };
  }
}

function getDefaultSmsTemplates() {
  return {
    exam: 'Live AI Classroom: Reminder for {subject} ({code}) exam on {date} at {time}. Venue: {venue}.',
    assignment: 'Live AI Classroom: Assignment "{title}" ({course}) is due on {due}. Please submit before deadline.',
    class: 'Live AI Classroom: Upcoming class {subject} ({code}) starts at {time} ({faculty}).',
  };
}

function formatTemplate(tpl, vars) {
  let out = String(tpl || '');
  for (const [k, v] of Object.entries(vars || {})) {
    out = out.replaceAll(`{${k}}`, String(v ?? ''));
  }
  return out;
}

function getISTNowParts() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const dateIso = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = parseInt(get('hour'), 10) || 0;
  const minute = parseInt(get('minute'), 10) || 0;
  return {
    nowMs: now.getTime(),
    dateIso,
    weekday: get('weekday'),
    currentMinutes: hour * 60 + minute,
  };
}

function parseISTDateTimeMs(dateStr, timeStr = '09:00') {
  if (!dateStr) return null;
  const m = String(timeStr || '09:00').match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  let h = m ? parseInt(m[1], 10) : 9;
  const min = m ? parseInt(m[2], 10) : 0;
  const ampm = m?.[3]?.toUpperCase();
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  const iso = `${dateStr}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+05:30`;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? null : ts;
}

function defaultStudentSmsPrefs(stu) {
  const s = stu?.smsSettings || {};
  return {
    enabled: Boolean(s.enabled),
    examEnabled: s.examEnabled !== false,
    examOffsets: Array.isArray(s.examOffsets) && s.examOffsets.length ? s.examOffsets.map(Number) : [1440],
    assignmentEnabled: s.assignmentEnabled !== false,
    assignmentOffsets: Array.isArray(s.assignmentOffsets) && s.assignmentOffsets.length ? s.assignmentOffsets.map(Number) : [1440],
    classEnabled: Boolean(s.classEnabled),
    classMinutesBefore: Number(s.classMinutesBefore) || 15,
  };
}

async function runSmsScheduler(db, officialSlots = []) {
  if (!db) return { processed: 0, sent: 0, failed: 0, skipped: 0 };
  db.smsLogs = Array.isArray(db.smsLogs) ? db.smsLogs : [];
  db.exams = Array.isArray(db.exams) ? db.exams : [];
  db.personalReminders = Array.isArray(db.personalReminders) ? db.personalReminders : [];
  db.smsTemplates = { ...getDefaultSmsTemplates(), ...(db.smsTemplates || {}) };

  const existingKeys = new Set(db.smsLogs.map((l) => l.dedupeKey));
  const ist = getISTNowParts();
  let processed = 0;
  let sent = 0;
  let failed = 0;

  async function dispatchOnce({ dedupeKey, student, category, message }) {
    if (existingKeys.has(dedupeKey)) return null;
    existingKeys.add(dedupeKey);
    processed += 1;

    const result = await sendRealSms({ to: student.phone, message });
    if (result.ok) sent += 1;
    else failed += 1;

    const logEntry = {
      id: 'sms-' + crypto.randomUUID(),
      dedupeKey,
      studentId: student.id,
      studentName: student.name,
      phone: student.phone,
      category,
      message,
      provider: result.provider,
      providerMessageId: result.providerMessageId || '',
      status: result.status,
      error: result.error || '',
      createdAt: new Date().toISOString(),
    };
    db.smsLogs.unshift(logEntry);
    if (db.smsLogs.length > 500) db.smsLogs = db.smsLogs.slice(0, 500);
    return logEntry;
  }

  const students = (db.students || []).filter(
    (s) => s && s.status !== 'Deactivated' && s.phone && s.phoneVerified === true
  );

  for (const stu of students) {
    const prefs = defaultStudentSmsPrefs(stu);
    if (!prefs.enabled) continue;

    // 1. Exam Reminders
    if (prefs.examEnabled) {
      for (const exam of db.exams) {
        const examTs = parseISTDateTimeMs(exam.date, exam.time);
        if (!examTs || examTs <= ist.nowMs) continue;
        const minsUntil = Math.round((examTs - ist.nowMs) / 60000);
        for (const offset of prefs.examOffsets) {
          if (minsUntil <= offset && minsUntil >= Math.max(0, offset - 60)) {
            const msg = formatTemplate(db.smsTemplates.exam, {
              name: stu.name,
              subject: exam.title,
              code: exam.courseCode || '',
              date: exam.date,
              time: exam.time,
              venue: exam.venue || 'Campus',
            });
            await dispatchOnce({
              dedupeKey: `exam:${exam.id}:${stu.id}:${offset}`,
              student: stu,
              category: 'exam',
              message: msg,
            });
          }
        }
      }
    }

    // 2. Assignment Deadline Reminders
    if (prefs.assignmentEnabled) {
      for (const asg of (db.assignments || [])) {
        if (asg.status !== 'Pending' || !asg.dueAt) continue;
        const dueTs = Date.parse(asg.dueAt);
        if (Number.isNaN(dueTs) || dueTs <= ist.nowMs) continue;
        const minsUntil = Math.round((dueTs - ist.nowMs) / 60000);
        for (const offset of prefs.assignmentOffsets) {
          if (minsUntil <= offset && minsUntil >= Math.max(0, offset - 60)) {
            const msg = formatTemplate(db.smsTemplates.assignment, {
              name: stu.name,
              title: asg.title,
              course: asg.course || '',
              due: asg.dueLabel || asg.dueAt,
            });
            await dispatchOnce({
              dedupeKey: `asg:${asg.id}:${stu.id}:${offset}`,
              student: stu,
              category: 'assignment',
              message: msg,
            });
          }
        }
      }
    }

    // 3. Class Schedule Reminders (Official CSE 1-A Timetable)
    if (prefs.classEnabled && officialSlots.length > 0) {
      const todaySlots = officialSlots.filter((sl) => sl.day === ist.weekday);
      for (const sl of todaySlots) {
        const diff = sl.startMin - ist.currentMinutes;
        if (diff > 0 && diff <= prefs.classMinutesBefore) {
          const msg = formatTemplate(db.smsTemplates.class, {
            name: stu.name,
            subject: sl.display,
            code: sl.courseCode || '',
            time: `${sl.start} - ${sl.end}`,
            faculty: sl.facultyText || '',
          });
          await dispatchOnce({
            dedupeKey: `class:${sl.id}:${ist.dateIso}:${stu.id}`,
            student: stu,
            category: 'class',
            message: msg,
          });
        }
      }
    }

    // 4. Personal Student Reminders
    for (const rem of db.personalReminders) {
      if (rem.studentId !== stu.id || rem.status !== 'pending') continue;
      const schedTs = Date.parse(rem.scheduledAt);
      if (Number.isNaN(schedTs) || schedTs > ist.nowMs) continue;
      const log = await dispatchOnce({
        dedupeKey: `personal:${rem.id}`,
        student: stu,
        category: 'personal',
        message: `Live AI Classroom Reminder: ${rem.message}`,
      });
      if (log) {
        rem.status = log.status;
        rem.sentAt = log.createdAt;
      }
    }
  }

  return { processed, sent, failed };
}

module.exports = {
  normalizeIndianPhone,
  getSmsGatewayConfig,
  sendRealSms,
  getDefaultSmsTemplates,
  runSmsScheduler,
};
