const AdminAudit = require('../models/AdminAudit');

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SECRET_KEYS = /password|secret|token|authorization|apikey|api_key/i;

function sanitize(value, depth = 0) {
  if (depth > 2) return '[object]';
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SECRET_KEYS.test(key))
        .slice(0, 40)
        .map(([key, v]) => [key, sanitize(v, depth + 1)])
    );
  }
  if (typeof value === 'string') return value.slice(0, 300);
  return value;
}

function markAudit(res, { action, targetType = '', targetId = '', metadata = {} }) {
  res.locals.audit = { action, targetType, targetId: String(targetId || ''), metadata: sanitize(metadata) };
}

function adminAudit(req, res, next) {
  if (!MUTATING.has(req.method)) return next();

  res.on('finish', () => {
    const detail = res.locals.audit || {};
    AdminAudit.create({
      actor: req.user._id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: detail.action || `${req.method} ${req.originalUrl.split('?')[0]}`,
      targetType: detail.targetType || '',
      targetId: detail.targetId || '',
      method: req.method,
      path: req.originalUrl.split('?')[0],
      statusCode: res.statusCode,
      ip: req.ip || '',
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
      metadata: { ...(detail.metadata || {}), request: sanitize(req.body) },
    }).catch((err) => console.warn('[audit] could not write entry', { name: err.name || 'Error' }));
  });

  return next();
}

module.exports = { adminAudit, markAudit, sanitize };
