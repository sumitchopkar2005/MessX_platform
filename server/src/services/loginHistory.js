const LoginEvent = require('../models/LoginEvent');

async function recordLogin(req, { user = null, email, success, reason = '' }) {
  try {
    await LoginEvent.create({
      user: user?._id,
      email: String(email || user?.email || '')
        .toLowerCase()
        .trim(),
      role: user?.role || '',
      success: Boolean(success),
      reason,
      ip: req.ip || req.socket?.remoteAddress || '',
      userAgent: String(req.headers?.['user-agent'] || '').slice(0, 300),
    });
  } catch (err) {
    console.warn('[security] could not record login event', { name: err.name || 'Error' });
  }
}

module.exports = { recordLogin };
