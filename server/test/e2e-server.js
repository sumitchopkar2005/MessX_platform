const http = require('node:http');
const fs = require('node:fs');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'messx-e2e-only-secret-with-32-plus-characters';
process.env.CLIENT_URL = 'http://127.0.0.1:5180';
const localMongoBinary = 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
if (!process.env.MONGOMS_SYSTEM_BINARY && fs.existsSync(localMongoBinary)) {
  process.env.MONGOMS_SYSTEM_BINARY = localMongoBinary;
  process.env.MONGOMS_VERSION = '8.2.0';
}

const { app } = require('../src/app');
const User = require('../src/models/User');
const Mess = require('../src/models/Mess');
const Plan = require('../src/models/Plan');
const Invoice = require('../src/models/Invoice');
const Payment = require('../src/models/Payment');
const SupportTicket = require('../src/models/SupportTicket');
const Leave = require('../src/models/Leave');
const Complaint = require('../src/models/Complaint');
const PlatformPlan = require('../src/models/PlatformPlan');
const PlatformSubscription = require('../src/models/PlatformSubscription');

const credentials = {
  admin: { email: 'e2e-admin@example.test', password: 'E2E-Admin-Password-2026' },
  owner: { email: 'e2e-owner@example.test', password: 'E2E-Owner-Password-2026' },
  member: { email: 'e2e-member@example.test', password: 'E2E-Member-Password-2026' },
};

let replicaSet;
let server;

async function seed() {
  const admin = await User.create({
    ...credentials.admin,
    name: 'E2E Super Admin',
    role: 'superadmin',
  });
  const owner = await User.create({ ...credentials.owner, name: 'E2E Owner', role: 'owner' });
  const mess = await Mess.create({ name: 'E2E Test Mess', owner: owner._id, city: 'Test City' });
  owner.mess = mess._id;
  await owner.save();
  const plan = await Plan.create({
    mess: mess._id,
    name: 'E2E Monthly',
    monthlyFee: 3000,
    isDefault: true,
    isActive: true,
  });
  const member = await User.create({
    ...credentials.member,
    name: 'E2E Member',
    role: 'member',
    mess: mess._id,
    plan: plan._id,
    joiningDate: new Date(),
    cycleStart: new Date(),
  });
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const invoice = await Invoice.create({
    mess: mess._id,
    member: member._id,
    number: `E2E-${month}`,
    month,
    periodStart: new Date(now.getFullYear(), now.getMonth(), 1),
    periodEnd: new Date(now.getFullYear(), now.getMonth() + 1, 1),
    dueDate: new Date(now.getFullYear(), now.getMonth(), 5),
    baseAmount: 3000,
    totalAmount: 3000,
  });
  await Payment.create({
    mess: mess._id,
    member: member._id,
    invoice: invoice._id,
    amount: 25,
    method: 'cash',
    reference: 'E2E seeded payment',
    status: 'pending',
  });
  const leaveStart = new Date(Date.now() + 3 * 86400000);
  await Leave.create({
    mess: mess._id,
    member: member._id,
    startDate: leaveStart,
    endDate: leaveStart,
    days: 1,
    reason: 'E2E seeded leave review',
  });
  await Complaint.create({
    mess: mess._id,
    member: member._id,
    subject: 'E2E seeded complaint',
    description: 'Disposable test complaint for owner review',
  });
  await SupportTicket.create({
    owner: owner._id,
    mess: mess._id,
    subject: 'E2E support ticket',
    description: 'Disposable test support request',
    category: 'technical',
  });
  const platformPlan = await PlatformPlan.create({
    name: 'E2E Platform Plan',
    code: 'e2e-platform-plan',
    monthlyPrice: 199,
    isActive: true,
  });
  await PlatformSubscription.create({
    owner: owner._id,
    mess: mess._id,
    plan: platformPlan._id,
    price: 199,
    status: 'active',
    currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
  });
  return { admin, owner, member, mess, invoice, plan };
}

async function main() {
  replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replicaSet.getUri(), { dbName: 'messx_playwright_isolated' });
  await seed();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(5500, '127.0.0.1', resolve));
  process.stdout.write('E2E API ready with isolated MongoDB replica set\n');
}

async function shutdown() {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (replicaSet) await replicaSet.stop();
}

main().catch((error) => {
  process.stderr.write(`E2E server startup failed: ${error.message}\n`);
  process.exitCode = 1;
  shutdown();
});

process.on('SIGINT', async () => {
  await shutdown();
  process.exit(0);
});
process.on('SIGTERM', async () => {
  await shutdown();
  process.exit(0);
});
