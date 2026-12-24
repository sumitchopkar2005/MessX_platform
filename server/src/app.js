const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function corsOptions() {
  return {
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  };
}

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
app.use(cors(corsOptions()));
app.use('/api/webhooks/whatsapp', require('./routes/webhooks/whatsapp.routes'));
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  if (
    req.body !== undefined &&
    (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body))
  ) {
    return res.status(400).json({ success: false, message: 'Request body must be a JSON object' });
  }
  return next();
});
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), { maxAge: '7d' }));

const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

app.get('/api/health', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    ok: ready,
    service: 'MessX API',
    database: ready ? 'ready' : 'unavailable',
    time: new Date().toISOString(),
  });
});
app.get('/', (req, res) => res.status(200).json({ success: true, message: 'MessX API is running' }));

app.use('/api/auth', authLimiter, require('./routes/auth.routes'));
app.use('/api/mess', require('./routes/mess.routes'));
app.use('/api/plans', require('./routes/plans.routes'));
app.use('/api/members', require('./routes/members.routes'));
app.use('/api/invitations', require('./routes/invitations.routes'));
app.use('/api/billing', require('./routes/billing.routes'));
app.use('/api/payments', require('./routes/payments.routes'));
app.use('/api/leaves', require('./routes/leaves.routes'));
app.use('/api/meals', require('./routes/meals.routes'));
app.use('/api/menu', require('./routes/menu.routes'));
app.use('/api/expenses', require('./routes/expenses.routes'));
app.use('/api/complaints', require('./routes/complaints.routes'));
app.use('/api/announcements', require('./routes/announcements.routes'));
app.use('/api/notifications', require('./routes/notifications.routes'));
app.use('/api/uploads', require('./routes/uploads.routes'));
app.use('/api/support', require('./routes/support.routes'));
app.use('/api/admin', require('./routes/admin'));
app.use(notFound);
app.use(errorHandler);

module.exports = { app, allowedOrigins, corsOptions };
