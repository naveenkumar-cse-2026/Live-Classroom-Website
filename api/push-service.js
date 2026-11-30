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
  try {
    wp.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
    await wp.sendNotification(subscription, JSON.stringify(payload));
    return { ok: true, configured: true };
  } catch (err) {
    const gone = err?.statusCode === 404 || err?.statusCode === 410;
    return { ok: false, configured: true, expired: gone, error: err?.message || 'Push send failed' };
  }
}

async function broadcastPushToDbSubscribers(db, { title, body, url = '#student/home', targetRole = 'all', targetUserId = null }) {
  const subs = Array.isArray(db.pushSubscriptions) ? db.pushSubscriptions : [];
  const targets = subs.filter((s) => {
    if (!s || !s.endpoint) return false;
    if (targetUserId && s.userId !== targetUserId) return false;
    if (targetRole !== 'all' && s.role !== targetRole) return false;
    return true;
  });

  if (targets.length === 0) return { sent: 0, failed: 0, expiredRemoved: 0 };

  let sent = 0;
  let failed = 0;
  let lastError = '';
  const expiredEndpoints = new Set();

  for (const sub of targets) {
    const res = await sendWebPushNotification(
      { endpoint: sub.endpoint, keys: sub.keys },
      { title, body, url, tag: `live-ai-${Date.now()}` }
    );
    if (res.ok) sent++;
    else {
      failed++;
      lastError = res.error || lastError;
      console.warn(`[Push] Delivery failed for userId=${sub.userId} expired=${Boolean(res.expired)}: ${res.error}`);
      if (res.expired) expiredEndpoints.add(sub.endpoint);
    }
  }

  if (expiredEndpoints.size > 0) {
    db.pushSubscriptions = subs.filter((s) => !expiredEndpoints.has(s.endpoint));
  }

  return { sent, failed, expiredRemoved: expiredEndpoints.size, lastError };
}

module.exports = {
  getVapidConfig,
  sendWebPushNotification,
  broadcastPushToDbSubscribers,
};
