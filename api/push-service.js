/**
 * Web Push Notification Service (Desktop + Android Mobile Chrome)
 * Uses VAPID keys stored in environment variables.
 * NEVER exposes VAPID_PRIVATE_KEY to the frontend.
 */

let _webpush = null;
async function getWebPushLib() {
  if (_webpush) return _webpush;
  try {
    const mod = await import('web-push');
    _webpush = mod.default || mod;
    return _webpush;
  } catch (esmErr) {
    try {
      _webpush = require('web-push');
      return _webpush;
    } catch (cjsErr) {
      console.error('[Push] Failed to load web-push package:', esmErr?.message || cjsErr?.message);
      return null;
    }
  }
}

function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@live-ai-classroom.vercel.app').trim();
  return {
    configured: Boolean(publicKey && privateKey),
    publicKey,
    privateKey,
    subject,
  };
}

function getDefaultNotificationTemplates() {
  return {
    exam: 'Live AI Classroom: {subject} ({code}) exam on {date} at {time}. Venue: {venue}.',
    assignment: 'Live AI Classroom: New assignment "{title}" ({course}) due {due}. Please submit before deadline.',
    class: 'Live AI Classroom: Upcoming class {subject} ({code}) starts at {time} ({faculty}).',
    notice: 'Important College Notice: {title} — {body}',
    material: 'New Study Material Available: {subject} — {title}. Open Study Materials to view.',
  };
}

function studentMatchesTargetClass(student, targetClass) {
  const tc = String(targetClass || 'ALL').trim().toUpperCase();
  if (!tc || tc === 'ALL') return true;
  if (!student) return false;
  const hay = `${student.department || ''} ${student.program || ''} ${student.section || ''} ${student.className || ''}`.toUpperCase();
  return hay.includes(tc);
}

async function sendWebPushNotification(subscription, payload) {
  const wp = await getWebPushLib();
  const cfg = getVapidConfig();
  if (!wp) return { ok: false, error: 'web-push package failed to load on server' };
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      error: 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not configured in Vercel Environment Variables.',
    };
  }
  wp.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
  const bodyStr = JSON.stringify(payload);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await wp.sendNotification(subscription, bodyStr);
      return { ok: true, configured: true, statusCode: resp?.statusCode || 201 };
    } catch (err) {
      const statusCode = err?.statusCode || 0;
      const gone = statusCode === 404 || statusCode === 410;
      const transient = statusCode >= 500 || statusCode === 429 || !statusCode;
      if (!transient || attempt === 1) {
        return { ok: false, configured: true, expired: gone, statusCode, error: err?.message || 'Push send failed' };
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  return { ok: false, configured: true, error: 'Push send failed after retry' };
}

async function broadcastPushToDbSubscribers(
  db,
  { title, body, url = '#student/home', targetRole = 'all', targetUserId = null, targetClass = 'ALL', category = 'general', eventKey = '' }
) {
  const subs = Array.isArray(db.pushSubscriptions) ? db.pushSubscriptions : [];
  const studentsById = new Map((db.students || []).map((s) => [s.id, s]));
  db.notificationLogs = Array.isArray(db.notificationLogs) ? db.notificationLogs : [];

  const targets = subs.filter((s) => {
    if (!s || !s.endpoint) return false;
    if (targetUserId && s.userId !== targetUserId) return false;
    if (targetRole !== 'all' && s.role !== targetRole) return false;
    if (targetClass && String(targetClass).toUpperCase() !== 'ALL' && s.role === 'student') {
      const stu = studentsById.get(s.userId);
      if (!studentMatchesTargetClass(stu, targetClass)) return false;
    }
    return true;
  });

  if (targets.length === 0) return { sent: 0, failed: 0, expiredRemoved: 0, lastError: '' };

  let sent = 0;
  let failed = 0;
  let lastError = '';
  const expiredEndpoints = new Set();

  for (const sub of targets) {
    const dedupeId = eventKey ? `${eventKey}:${sub.endpoint}` : '';
    if (dedupeId && db.notificationLogs.some((l) => l.eventKey === dedupeId && l.status === 'delivered')) {
      continue;
    }

    const res = await sendWebPushNotification(
      { endpoint: sub.endpoint, keys: sub.keys },
      { title, body, url, tag: eventKey || `live-ai-${Date.now()}` }
    );
    const stu = studentsById.get(sub.userId);
    const shortDevice = (() => {
      try { return new URL(sub.endpoint).hostname + ' • ' + sub.endpoint.slice(-10); } catch { return 'Web Push Device'; }
    })();

    db.notificationLogs.unshift({
      id: 'nlog-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      eventKey: dedupeId,
      studentId: sub.userId,
      studentName: stu?.name || (sub.role === 'admin' ? 'Administrator' : sub.userId),
      type: category,
      device: shortDevice,
      message: `${title}: ${body}`,
      status: res.ok ? 'delivered' : (res.expired ? 'expired' : 'failed'),
      httpStatus: res.statusCode || 0,
      error: res.error || '',
      createdAt: new Date().toISOString(),
    });

    if (res.ok) {
      sent++;
    } else {
      failed++;
      lastError = res.error || lastError;
      console.warn(`[Push] Delivery failed for userId=${sub.userId} expired=${Boolean(res.expired)}: ${res.error}`);
      if (res.expired) expiredEndpoints.add(sub.endpoint);
    }
  }

  if (db.notificationLogs.length > 300) {
    db.notificationLogs = db.notificationLogs.slice(0, 300);
  }
  if (expiredEndpoints.size > 0) {
    db.pushSubscriptions = subs.filter((s) => !expiredEndpoints.has(s.endpoint));
  }

  return { sent, failed, expiredRemoved: expiredEndpoints.size, lastError };
}

module.exports = {
  getVapidConfig,
  getDefaultNotificationTemplates,
  studentMatchesTargetClass,
  sendWebPushNotification,
  broadcastPushToDbSubscribers,
};
