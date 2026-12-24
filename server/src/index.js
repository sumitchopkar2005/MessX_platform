require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const { assertTenantAccess } = require('./services/tenantStatus');

const { app, corsOptions } = require('./app');
const { connectDB } = require('./config/db');
const { init: initIO } = require('./lib/io');
const { startScheduler } = require('./services/scheduler');
const { startPlatformScheduler } = require('./services/platformJobs');

const server = http.createServer(app);

const io = new Server(server, {
  cors: corsOptions(),
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorised'));
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id);
    if (!user || user.status !== 'active') return next(new Error('Unauthorised'));
    await assertTenantAccess(user);
    socket.user = { id: String(user._id), role: user.role, mess: user.mess ? String(user.mess) : null };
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
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be configured with at least 32 characters');
    }
    await connectDB();
    await require('./models/Payment').createIndexes();
    startScheduler();
    startPlatformScheduler();
    const configured = Number(process.env.MESSX_PORT || process.env.PORT);
    const port = Number.isFinite(configured) && configured > 0 ? configured : 5500;
    server.listen(port, '0.0.0.0', () => {
      console.log(`[api] MessX running on port ${port}`);
    });
    const shutdown = (signal) => {
      console.log(`[api] ${signal} received; shutting down`);
      server.close(async () => {
        try {
          await require('mongoose').disconnect();
        } finally {
          process.exit(0);
        }
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };
    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[api] failed to start', {
      name: String(err.name || 'Error').slice(0, 80),
      code: typeof err.code === 'string' || typeof err.code === 'number' ? err.code : undefined,
    });
    process.exit(1);
  }
}

start();

module.exports = { app, server };
