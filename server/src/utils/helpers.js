const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireFields(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Request body must be a JSON object');
  }
  const missing = fields.filter((f) => body[f] === undefined || body[f] === null || body[f] === '');
  if (missing.length) {
    const err = new ApiError(
      400,
      `Missing required field${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`
    );
    throw err;
  }
}

function finiteNumber(value, label, { min = -Infinity, max = Infinity } = {}) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new ApiError(400, `${label} must be a valid number`);
  }
  return number;
}

function validatePassword(password) {
  return typeof password === 'string' && password.length >= 10 && password.length <= 128;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = {
  round2,
  asyncHandler,
  ApiError,
  requireFields,
  finiteNumber,
  validatePassword,
  escapeHtml,
};
