require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

const { connectDB } = require('./config/db');
const { notFound, errorHandler } = require('./middleware/error');
const { init: initIO } = require('./lib/io');
const { startScheduler } = require('./services/scheduler');
const { startPlatformScheduler } = require('./services/platformJobs');

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.set('trust proxy', 1);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use('/api/webhooks/whatsapp', require('./routes/webhooks/whatsapp.routes'));
app.use(express.json({ limit: '2mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), { maxAge: '7d' }));

const authLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false });

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'MessX API', time: new Date().toISOString() }));
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'MessX API is running'
  });
});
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

const io = new Server(server, {
  cors: {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  },
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorised'));
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = payload;
    return next();
  } catch (err) {
    return next(new Error('Unauthorised'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user:${socket.user.id}`);
  if (socket.user.role === 'owner' && socket.user.mess) socket.join(`mess:${socket.user.mess}`);
  socket.emit('connected', { userId: socket.user.id });
});

initIO(io);

async function start() {
  try {
    await connectDB();
    startScheduler();
    startPlatformScheduler();
    const configured = Number(process.env.MESSX_PORT || process.env.PORT);
    const port = Number.isFinite(configured) && configured > 0 ? configured : 5500;
    server.listen(port, '0.0.0.0', () => {
      console.log(`[api] MessX running on port ${port}`);
    });
  } catch (err) {
    console.error(`[api] failed to start: ${err.message}`);
    process.exit(1);
  }
}

start();

module.exports = { app, server };
