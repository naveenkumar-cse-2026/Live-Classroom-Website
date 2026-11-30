/**
 * Mobile OTP Verification Helper (OTP-only — academic notifications use Web Push + In-App)
 * Supports MSG91 and Twilio for phone OTP verification.
 * Fast2SMS has been completely removed.
 */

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
  const msg91Key = (process.env.MSG91_AUTH_KEY || '').trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();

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
      error: 'OTP SMS gateway is not configured. Set MSG91_AUTH_KEY or TWILIO_ACCOUNT_SID in Vercel Environment Variables.',
    };
  }

  try {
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
      const auth = Buffer.from(`${cfg.sid}:${cfg.token}`).toString('base64');
      const form = new URLSearchParams({
        To: phone.e164,
        From: cfg.from,
        Body: String(message).slice(0, 480),
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.sid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.sid) {
        return {
          ok: true,
          configured: true,
          provider: 'twilio',
          status: 'sent',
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

    return {
      ok: false,
      configured: false,
      provider: cfg.provider,
      status: 'failed',
      error: `Unsupported OTP SMS provider: ${cfg.provider}`,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      provider: cfg.provider,
      status: 'failed',
      error: err?.message || 'Network error while contacting OTP SMS gateway',
    };
  }
}

module.exports = {
  normalizeIndianPhone,
  getSmsGatewayConfig,
  sendRealSms,
};
