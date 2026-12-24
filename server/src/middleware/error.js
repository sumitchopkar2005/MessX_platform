const multer = require('multer');

function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, next) {
  let status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  let message =
    err.type === 'entity.parse.failed'
      ? 'Malformed JSON request body'
      : err.message || 'Something went wrong';

  if (message === 'Origin not allowed by CORS') status = 403;

  if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
  }
  if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  }
  if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'value';
    message = `That ${field} is already in use`;
  }
  if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5 MB)' : err.message;
  }
  if (status >= 500) {
    console.error('[error]', {
      name: String(err.name || 'Error').slice(0, 80),
      code: typeof err.code === 'string' || typeof err.code === 'number' ? err.code : undefined,
      method: req.method,
      path: req.path,
    });
    message = 'Internal server error';
  }

  res.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
