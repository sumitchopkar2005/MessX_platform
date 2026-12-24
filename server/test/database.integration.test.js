const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'isolated-integration-secret-at-least-32-characters';
process.env.CLIENT_URL = 'http://localhost:5173';
const localMongoBinary = 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
process.env.MONGOMS_VERSION = '8.2.0';
if (!process.env.MONGOMS_SYSTEM_BINARY && fs.existsSync(localMongoBinary)) {
  process.env.MONGOMS_SYSTEM_BINARY = localMongoBinary;
}

const { app } = require('../src/app');
const { signToken } = require('../src/middleware/auth');
const User = require('../src/models/User');
const Mess = require('../src/models/Mess');
const Invoice = require('../src/models/Invoice');
const Payment = require('../src/models/Payment');
const Counter = require('../src/models/Counter');
const MealRecord = require('../src/models/MealRecord');
const Menu = require('../src/models/Menu');
const Complaint = require('../src/models/Complaint');
const Leave = require('../src/models/Leave');
const Plan = require('../src/models/Plan');
const Invitation = require('../src/models/Invitation');
const Announcement = require('../src/models/Announcement');
const Expense = require('../src/models/Expense');
const Notification = require('../src/models/Notification');
const SupportTicket = require('../src/models/SupportTicket');

let replicaSet;
let server;
let baseUrl;
let orgA;
let orgB;
let superAdmin;

async function request(path, { user, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(user ? { Authorization: `Bearer ${signToken(user)}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const contentType = response.headers.get('content-type') || '';
  return {
    status: response.status,
    headers: response.headers,
    body: contentType.includes('application/json') ? await response.json() : await response.arrayBuffer(),
  };
}

async function createOrg(label) {
  const owner = await User.create({
    name: `${label} Owner`,
    email: `${label.toLowerCase()}-owner@example.test`,
    password: 'IntegrationPassword123',
    role: 'owner',
  });
  const mess = await Mess.create({ name: `${label} Mess`, owner: owner._id });
  owner.mess = mess._id;
  await owner.save();
  const member = await User.create({
    name: `${label} Member`,
    email: `${label.toLowerCase()}-member@example.test`,
    password: 'IntegrationPassword123',
    role: 'member',
    mess: mess._id,
  });
  return { owner, member, mess };
}

async function createInvoice(org, month, totalAmount = 100) {
  return Invoice.create({
    mess: org.mess._id,
    member: org.member._id,
    number: `INV-${month}-${org.member._id.toString().slice(-5)}`,
    month,
    periodStart: new Date(`${month}-01T00:00:00.000Z`),
    periodEnd: new Date(`${month}-28T00:00:00.000Z`),
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
    baseAmount: totalAmount,
    totalAmount,
  });
}

before(async () => {
  replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replicaSet.getUri(), { dbName: 'messx_integration' });
  await Promise.all([User.init(), Mess.init(), Invoice.init(), Payment.init(), Counter.init()]);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  orgA = await createOrg('Alpha');
  orgB = await createOrg('Beta');
  superAdmin = await User.create({
    name: 'Integration Super Admin',
    email: 'integration-admin@example.test',
    password: 'IntegrationPassword123',
    role: 'superadmin',
  });
});

after(async () => {
  if (server)
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  await mongoose.disconnect();
  if (replicaSet) await replicaSet.stop();
});

test('integration database is an isolated transaction-capable replica set with two tenant fixtures', async () => {
  assert.equal(mongoose.connection.readyState, 1);
  assert.equal(mongoose.connection.name, 'messx_integration');
  assert.notEqual(String(orgA.mess._id), String(orgB.mess._id));
  assert.notEqual(String(orgA.owner._id), String(orgB.owner._id));
  const status = await request('/api/health');
  assert.equal(status.status, 200);
  assert.equal(status.body.database, 'ready');
});

test('duplicate payment submissions replay one persisted payment and reject payload changes', async () => {
  const invoice = await createInvoice(orgA, '2026-02');
  const body = { invoiceId: invoice._id, amount: 40, method: 'cash', reference: 'cash-receipt-1' };
  const first = await request('/api/payments', {
    user: orgA.member,
    method: 'POST',
    body,
    headers: { 'Idempotency-Key': 'alpha-submit-1' },
  });
  const replay = await request('/api/payments', {
    user: orgA.member,
    method: 'POST',
    body,
    headers: { 'Idempotency-Key': 'alpha-submit-1' },
  });
  const mismatch = await request('/api/payments', {
    user: orgA.member,
    method: 'POST',
    body: { ...body, amount: 41 },
    headers: { 'Idempotency-Key': 'alpha-submit-1' },
  });

  assert.equal(first.status, 201);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.idempotentReplay, true);
  assert.equal(String(first.body.payment._id), String(replay.body.payment._id));
  assert.equal(mismatch.status, 409);
  assert.equal(
    await Payment.countDocuments({ member: orgA.member._id, idempotencyKey: 'alpha-submit-1' }),
    1
  );
});

test('payment, plan and expense endpoints reject non-finite monetary input', async () => {
  const invoice = await createInvoice(orgA, '2026-10');
  const payment = await request('/api/payments', {
    user: orgA.member,
    method: 'POST',
    body: { invoiceId: invoice._id, amount: null, method: 'cash' },
    headers: { 'Idempotency-Key': 'alpha-non-finite-amount' },
  });
  const plan = await request('/api/plans', {
    user: orgA.owner,
    method: 'POST',
    body: { name: 'Invalid plan', monthlyFee: 'Infinity' },
  });
  const expense = await request('/api/expenses', {
    user: orgA.owner,
    method: 'POST',
    body: { title: 'Invalid expense', amount: 'NaN' },
  });
  assert.equal(payment.status, 400);
  assert.equal(plan.status, 400);
  assert.equal(expense.status, 400);
});

test('Super Admin platform billing rejects non-finite prices and payment amounts', async () => {
  const plan = await request('/api/admin/platform-plans', {
    user: superAdmin,
    method: 'POST',
    body: { name: 'Invalid platform plan', monthlyPrice: 'Infinity' },
  });
  const platformPayment = await request('/api/admin/platform-payments', {
    user: superAdmin,
    method: 'POST',
    body: { ownerId: orgA.owner._id, amount: 'NaN', status: 'success', method: 'manual' },
  });
  assert.equal(plan.status, 400);
  assert.equal(platformPayment.status, 400);
});

test('concurrent approvals atomically update invoices, credit, and unique receipt sequence', async () => {
  const invoice1 = await createInvoice(orgA, '2026-03', 100);
  const invoice2 = await createInvoice(orgA, '2026-04', 50);
  const submissions = await Promise.all([
    request('/api/payments', {
      user: orgA.member,
      method: 'POST',
      body: { invoiceId: invoice1._id, amount: 120, method: 'cash' },
      headers: { 'Idempotency-Key': 'alpha-concurrent-1' },
    }),
    request('/api/payments', {
      user: orgA.member,
      method: 'POST',
      body: { invoiceId: invoice2._id, amount: 50, method: 'cash' },
      headers: { 'Idempotency-Key': 'alpha-concurrent-2' },
    }),
  ]);
  assert.deepEqual(
    submissions.map((result) => result.status),
    [201, 201]
  );
  const paymentIds = submissions.map((result) => result.body.payment._id);
  const reviews = await Promise.all(
    paymentIds.map((id) =>
      request(`/api/payments/${id}/review`, {
        user: orgA.owner,
        method: 'POST',
        body: { action: 'approve' },
      })
    )
  );
  assert.deepEqual(
    reviews.map((result) => result.status),
    [200, 200]
  );

  const [updated1, updated2, member, payments, counter] = await Promise.all([
    Invoice.findById(invoice1._id),
    Invoice.findById(invoice2._id),
    User.findById(orgA.member._id),
    Payment.find({ _id: { $in: paymentIds } }).sort('receiptNumber'),
    Counter.findOne({ mess: orgA.mess._id, type: `receipt-${new Date().getFullYear()}` }),
  ]);
  assert.equal(updated1.paidAmount, 100);
  assert.equal(updated1.status, 'paid');
  assert.equal(updated2.paidAmount, 50);
  assert.equal(updated2.status, 'paid');
  assert.equal(member.creditBalance, 20);
  assert.equal(payments.length, 2);
  assert.ok(payments.every((payment) => payment.status === 'approved' && payment.receiptNumber));
  assert.notEqual(payments[0].receiptNumber, payments[1].receiptNumber);
  assert.equal(counter.seq, 2);

  const receipt = await request(`/api/payments/${payments[0]._id}/receipt`, { user: orgA.member });
  assert.equal(receipt.status, 200);
  assert.match(receipt.headers.get('content-type'), /application\/pdf/);
  const replay = await request(`/api/payments/${payments[0]._id}/review`, {
    user: orgA.owner,
    method: 'POST',
    body: { action: 'approve' },
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.idempotentReplay, true);
  assert.equal((await Counter.findById(counter._id)).seq, 2);

  const invoice3 = await createInvoice(orgA, '2026-09', 30);
  const submission = await request('/api/payments', {
    user: orgA.member,
    method: 'POST',
    body: { invoiceId: invoice3._id, amount: 30, method: 'cash' },
    headers: { 'Idempotency-Key': 'alpha-same-payment-race' },
  });
  const samePaymentReviews = await Promise.all(
    [0, 1].map(() =>
      request(`/api/payments/${submission.body.payment._id}/review`, {
        user: orgA.owner,
        method: 'POST',
        body: { action: 'approve' },
      })
    )
  );
  assert.ok(samePaymentReviews.every((result) => result.status === 200));
  assert.equal(samePaymentReviews.filter((result) => result.body.idempotentReplay).length, 1);
  assert.equal((await Invoice.findById(invoice3._id)).paidAmount, 30);
  assert.equal((await Counter.findById(counter._id)).seq, 3);
});

test('concurrent payments for one invoice serialize paid balance and excess credit', async () => {
  const invoice = await createInvoice(orgB, '2026-10', 100);
  const submissions = await Promise.all(
    [60, 70].map((amount, index) =>
      request('/api/payments', {
        user: orgB.member,
        method: 'POST',
        body: { invoiceId: invoice._id, amount, method: 'cash' },
        headers: { 'Idempotency-Key': `beta-same-invoice-${index}` },
      })
    )
  );
  assert.ok(submissions.every((response) => response.status === 201));
  const responses = await Promise.all(
    submissions.map((submission) =>
      request(`/api/payments/${submission.body.payment._id}/review`, {
        user: orgB.owner,
        method: 'POST',
        body: { action: 'approve' },
      })
    )
  );
  assert.ok(responses.every((response) => response.status === 200));
  const [updated, member, payments] = await Promise.all([
    Invoice.findById(invoice._id),
    User.findById(orgB.member._id),
    Payment.find({ _id: { $in: submissions.map((item) => item.body.payment._id) } }),
  ]);
  assert.equal(updated.paidAmount, 100);
  assert.equal(updated.status, 'paid');
  assert.equal(member.creditBalance, 30);
  assert.equal(
    payments.reduce((sum, payment) => sum + payment.creditUsed, 0),
    30
  );
  assert.equal(new Set(payments.map((payment) => payment.receiptNumber)).size, 2);
});

test('invoice adjustments atomically credit overpayment once and tenant-scoped waiver closes balance', async () => {
  const invoice = await createInvoice(orgB, '2026-11', 100);
  await Invoice.updateOne({ _id: invoice._id }, { $set: { paidAmount: 80, status: 'partial' } });
  const adjustment = await request(`/api/billing/invoices/${invoice._id}`, {
    user: orgB.owner,
    method: 'PATCH',
    body: { discount: 50 },
  });
  assert.equal(adjustment.status, 200);
  assert.equal(adjustment.body.invoice.totalAmount, 50);
  assert.equal(adjustment.body.invoice.paidAmount, 50);
  assert.equal((await User.findById(orgB.member._id)).creditBalance, 60);
  const repeat = await request(`/api/billing/invoices/${invoice._id}`, {
    user: orgB.owner,
    method: 'PATCH',
    body: { notes: 'No second credit' },
  });
  assert.equal(repeat.status, 200);
  assert.equal((await User.findById(orgB.member._id)).creditBalance, 60);
  const crossTenantAdjustment = await request(`/api/billing/invoices/${invoice._id}`, {
    user: orgA.owner,
    method: 'PATCH',
    body: { discount: 0 },
  });
  const crossTenantWaiver = await request(`/api/billing/invoices/${invoice._id}/waive`, {
    user: orgA.owner,
    method: 'POST',
  });
  assert.equal(crossTenantAdjustment.status, 404);
  assert.equal(crossTenantWaiver.status, 404);
  assert.equal((await Invoice.findById(invoice._id)).discount, 50);

  const waiverInvoice = await createInvoice(orgB, '2026-12', 100);
  await Invoice.updateOne({ _id: waiverInvoice._id }, { $set: { paidAmount: 25, status: 'partial' } });
  const waived = await request(`/api/billing/invoices/${waiverInvoice._id}/waive`, {
    user: orgB.owner,
    method: 'POST',
    body: { note: 'Approved balance relief' },
  });
  assert.equal(waived.status, 200);
  assert.equal(waived.body.invoice.status, 'waived');
  assert.equal(waived.body.invoice.totalAmount, 25);
  assert.equal((await User.findById(orgB.member._id)).creditBalance, 60);
});

test('concurrent approval of a leave adjustment credits a paid invoice only once', async () => {
  const month = new Date().toISOString().slice(0, 7);
  const plan = await Plan.create({ mess: orgA.mess._id, name: 'Leave credit plan', monthlyFee: 300 });
  await User.updateOne({ _id: orgA.member._id }, { $set: { plan: plan._id } });
  const invoice = await createInvoice(orgA, month, 300);
  await Invoice.updateOne({ _id: invoice._id }, { $set: { paidAmount: 300, status: 'paid' } });
  const leave = await Leave.create({
    mess: orgA.mess._id,
    member: orgA.member._id,
    startDate: new Date(),
    endDate: new Date(),
    days: 1,
    reason: 'One day billing adjustment',
    adjustmentAmount: 10,
  });
  const approvals = await Promise.all(
    [0, 1].map(() =>
      request(`/api/leaves/${leave._id}/review`, {
        user: orgA.owner,
        method: 'POST',
        body: { action: 'approve' },
      })
    )
  );
  assert.ok(approvals.every((response) => response.status === 200));
  assert.equal((await User.findById(orgA.member._id)).creditBalance, 30);
  assert.equal((await Leave.findById(leave._id)).adjustmentApplied, true);
});

test('failed leave credit adjustment rolls back the approval state', async () => {
  const rollbackMember = await User.create({
    name: 'Rollback Member',
    email: 'rollback-member@example.test',
    password: 'IntegrationPassword123',
    role: 'member',
    mess: orgB.mess._id,
  });
  const rollbackPlan = await Plan.create({
    mess: orgB.mess._id,
    name: 'Rollback billing plan',
    monthlyFee: 750,
  });
  await User.updateOne({ _id: rollbackMember._id }, { $set: { plan: rollbackPlan._id } });
  await Mess.updateOne(
    { _id: orgB.mess._id },
    { $set: { 'settings.leavePolicy.adjustmentMode': 'daily', 'settings.leavePolicy.maxAdjustDays': 10 } }
  );
  const month = new Date().toISOString().slice(0, 7);
  const invoice = await Invoice.create({
    mess: orgB.mess._id,
    member: rollbackMember._id,
    number: `INV-ROLLBACK-${Date.now()}`,
    month,
    periodStart: new Date(`${month}-01T00:00:00.000Z`),
    periodEnd: new Date(`${month}-28T00:00:00.000Z`),
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
    baseAmount: 200,
    totalAmount: 200,
    paidAmount: 200,
    status: 'paid',
  });
  await Invoice.updateOne({ _id: invoice._id }, { $set: { paidAmount: 200, status: 'paid' } });
  const leave = await Leave.create({
    mess: orgB.mess._id,
    member: rollbackMember._id,
    startDate: new Date(),
    endDate: new Date(),
    days: 1,
    reason: 'Rollback test',
    adjustmentAmount: 25,
  });
  const originalUpdateOne = User.updateOne;
  User.updateOne = function failCreditUpdate(filter, update, ...args) {
    if (String(filter?._id) === String(rollbackMember._id) && update?.$inc?.creditBalance) {
      throw new Error('simulated credit write failure');
    }
    return originalUpdateOne.call(this, filter, update, ...args);
  };
  try {
    const response = await request(`/api/leaves/${leave._id}/review`, {
      user: orgB.owner,
      method: 'POST',
      body: { action: 'approve' },
    });
    assert.equal(response.status, 500);
  } finally {
    User.updateOne = originalUpdateOne;
  }
  const persistedLeave = await Leave.findById(leave._id);
  assert.equal(persistedLeave.status, 'pending');
  assert.equal(persistedLeave.adjustmentApplied, false);
  assert.equal((await User.findById(rollbackMember._id)).creditBalance, 0);
});

test('owner invoice generation persists monthly plan charges and applies existing member credit', async () => {
  const plan = await Plan.create({
    mess: orgA.mess._id,
    name: 'Alpha monthly billing plan',
    monthlyFee: 100,
    isDefault: true,
  });
  await User.updateOne({ _id: orgA.member._id }, { $set: { plan: plan._id } });
  const date = new Date();
  date.setMonth(date.getMonth() + 1);
  const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  const generated = await request('/api/billing/invoices', {
    user: orgA.owner,
    method: 'POST',
    body: { memberId: orgA.member._id, month },
  });
  assert.equal(generated.status, 201);
  assert.equal(generated.body.invoice.baseAmount, 100);
  assert.equal(generated.body.invoice.creditApplied, 30);
  assert.equal(generated.body.invoice.paidAmount, 30);
  assert.equal(generated.body.invoice.totalAmount, 70);
  assert.equal((await User.findById(orgA.member._id)).creditBalance, 0);
  const duplicate = await request('/api/billing/invoices', {
    user: orgA.owner,
    method: 'POST',
    body: { memberId: orgA.member._id, month },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(await Invoice.countDocuments({ mess: orgA.mess._id, member: orgA.member._id, month }), 1);
});

test('concurrent invoice generation consumes available member credit once', async () => {
  const plan = await Plan.create({
    mess: orgA.mess._id,
    name: 'Concurrent invoice plan',
    monthlyFee: 200,
  });
  await User.updateOne({ _id: orgA.member._id }, { $set: { plan: plan._id, creditBalance: 50 } });
  const date = new Date();
  date.setMonth(date.getMonth() + 4);
  const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  const results = await Promise.all(
    [0, 1].map(() =>
      request('/api/billing/invoices', {
        user: orgA.owner,
        method: 'POST',
        body: { memberId: orgA.member._id, month },
      })
    )
  );
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  const invoices = await Invoice.find({ mess: orgA.mess._id, member: orgA.member._id, month });
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].creditApplied, 50);
  assert.equal(invoices[0].paidAmount, 50);
  assert.equal((await User.findById(orgA.member._id)).creditBalance, 0);
});

test('failed approval rolls back the pending payment status', async () => {
  const receiptCounterBefore = await Counter.countDocuments({
    mess: orgB.mess._id,
    type: `receipt-${new Date().getFullYear()}`,
  });
  const invoice = await createInvoice(orgB, '2026-05', 80);
  const missingMemberId = new mongoose.Types.ObjectId();
  const payment = await Payment.create({
    mess: orgB.mess._id,
    member: missingMemberId,
    invoice: invoice._id,
    amount: 80,
    method: 'cash',
    status: 'pending',
  });
  const response = await request(`/api/payments/${payment._id}/review`, {
    user: orgB.owner,
    method: 'POST',
    body: { action: 'approve' },
  });
  assert.equal(response.status, 404);
  assert.equal((await Payment.findById(payment._id)).status, 'pending');
  assert.equal((await Invoice.findById(invoice._id)).paidAmount, 0);
  assert.equal(
    await Counter.countDocuments({ mess: orgB.mess._id, type: `receipt-${new Date().getFullYear()}` }),
    receiptCounterBefore
  );
});

test('payment, invoice, attendance, leave, menu, and complaint reads stay inside their tenant', async () => {
  await createInvoice(orgA, '2026-06');
  const invoiceB = await createInvoice(orgB, '2026-07');
  await Payment.create({
    mess: orgB.mess._id,
    member: orgB.member._id,
    invoice: invoiceB._id,
    amount: 10,
    method: 'cash',
  });
  await MealRecord.create({ mess: orgB.mess._id, member: orgB.member._id, date: '2026-12-24', lunch: true });
  await Menu.create({
    mess: orgB.mess._id,
    weekStart: '2026-12-21',
    days: [{ date: '2026-12-24', lunch: 'Soup' }],
  });
  await Complaint.create({
    mess: orgB.mess._id,
    member: orgB.member._id,
    subject: 'Beta issue',
    description: 'Tenant fixture',
  });
  await Leave.create({
    mess: orgB.mess._id,
    member: orgB.member._id,
    startDate: new Date('2026-12-25'),
    endDate: new Date('2026-12-25'),
    days: 1,
    reason: 'Tenant fixture',
  });

  const [payments, invoices, attendance, menus, complaints, leaves, crossReview] = await Promise.all([
    request('/api/payments', { user: orgA.owner }),
    request('/api/billing/invoices', { user: orgA.owner }),
    request('/api/meals/today?date=2026-12-24', { user: orgA.owner }),
    request('/api/menu', { user: orgA.member }),
    request('/api/complaints', { user: orgA.owner }),
    request('/api/leaves', { user: orgA.owner }),
    request(`/api/payments/${(await Payment.findOne({ invoice: invoiceB._id }))._id}/review`, {
      user: orgA.owner,
      method: 'POST',
      body: { action: 'approve' },
    }),
  ]);

  assert.equal(payments.status, 200);
  assert.ok(payments.body.payments.every((payment) => String(payment.mess) === String(orgA.mess._id)));
  assert.equal(invoices.status, 200);
  assert.ok(invoices.body.invoices.every((invoice) => String(invoice.mess) === String(orgA.mess._id)));
  assert.equal(attendance.body.members.length, 1);
  assert.equal(menus.body.menus.length, 0);
  assert.equal(complaints.body.complaints.length, 0);
  assert.ok(leaves.body.leaves.every((leave) => String(leave.mess) === String(orgA.mess._id)));
  assert.ok(leaves.body.leaves.some((leave) => leave.reason === 'One day billing adjustment'));
  assert.equal(crossReview.status, 404);
});

test('members cannot read another tenant or member receipt', async () => {
  const invoice = await createInvoice(orgB, '2026-08');
  const payment = await Payment.create({
    mess: orgB.mess._id,
    member: orgB.member._id,
    invoice: invoice._id,
    amount: 10,
    method: 'cash',
    status: 'approved',
    receiptNumber: 'RCP-TEST-0001',
  });
  const response = await request(`/api/payments/${payment._id}/receipt`, { user: orgA.member });
  assert.equal(response.status, 403);
});

test('tenant-scoped members, plans, invitations, announcements, expenses, support, and notifications stay isolated', async () => {
  const now = new Date();
  const alphaPlan = await Plan.create({ mess: orgA.mess._id, name: 'Alpha plan', monthlyFee: 100 });
  const betaPlan = await Plan.create({ mess: orgB.mess._id, name: 'Beta plan', monthlyFee: 200 });
  const alphaInvite = await Invitation.create({
    mess: orgA.mess._id,
    name: 'Alpha invite',
    email: 'alpha-invite@example.test',
    token: Invitation.newToken(),
    plan: alphaPlan._id,
    invitedBy: orgA.owner._id,
    expiresAt: new Date(Date.now() + 86400000),
  });
  await Invitation.create({
    mess: orgB.mess._id,
    name: 'Beta invite',
    email: 'beta-invite@example.test',
    token: Invitation.newToken(),
    plan: betaPlan._id,
    invitedBy: orgB.owner._id,
    expiresAt: new Date(Date.now() + 86400000),
  });
  await Announcement.create({
    mess: orgA.mess._id,
    title: 'Alpha notice',
    body: 'Only alpha',
    createdBy: orgA.owner._id,
  });
  await Announcement.create({
    mess: orgB.mess._id,
    title: 'Beta notice',
    body: 'Only beta',
    createdBy: orgB.owner._id,
  });
  await Expense.create({
    mess: orgA.mess._id,
    title: 'Alpha groceries',
    amount: 10,
    date: now,
    createdBy: orgA.owner._id,
  });
  await Expense.create({
    mess: orgB.mess._id,
    title: 'Beta groceries',
    amount: 20,
    date: now,
    createdBy: orgB.owner._id,
  });
  await SupportTicket.create({
    owner: orgA.owner._id,
    mess: orgA.mess._id,
    subject: 'Alpha support',
    description: 'Only alpha',
  });
  await SupportTicket.create({
    owner: orgB.owner._id,
    mess: orgB.mess._id,
    subject: 'Beta support',
    description: 'Only beta',
  });
  await Notification.create({
    mess: orgA.mess._id,
    user: orgA.member._id,
    type: 'test',
    title: 'Alpha notification',
  });
  await Notification.create({
    mess: orgB.mess._id,
    user: orgB.member._id,
    type: 'test',
    title: 'Beta notification',
  });

  const [me, members, plans, invitations, announcements, expenses, support, notifications, betaResource] =
    await Promise.all([
      request('/api/auth/me', { user: orgA.member }),
      request('/api/members', { user: orgA.owner }),
      request('/api/plans', { user: orgA.owner }),
      request('/api/invitations', { user: orgA.owner }),
      request('/api/announcements', { user: orgA.member }),
      request('/api/expenses', { user: orgA.owner }),
      request('/api/support', { user: orgA.owner }),
      request('/api/notifications', { user: orgA.member }),
      request(`/api/plans/${betaPlan._id}`, { user: orgA.owner, method: 'PUT', body: { name: 'Hijacked' } }),
    ]);

  assert.equal(me.status, 200);
  assert.equal(String(me.body.user.mess._id), String(orgA.mess._id));
  assert.ok(members.body.members.every((member) => String(member.mess) === String(orgA.mess._id)));
  assert.deepEqual(plans.body.plans.map((plan) => plan.name).sort(), [
    'Alpha monthly billing plan',
    'Alpha plan',
    'Concurrent invoice plan',
    'Leave credit plan',
  ]);
  assert.deepEqual(
    invitations.body.invitations.map((invite) => invite.email),
    [alphaInvite.email]
  );
  assert.deepEqual(
    announcements.body.announcements.map((notice) => notice.title),
    ['Alpha notice']
  );
  assert.deepEqual(
    expenses.body.expenses.map((expense) => expense.title),
    ['Alpha groceries']
  );
  assert.deepEqual(
    support.body.items.map((ticket) => ticket.subject),
    ['Alpha support']
  );
  assert.ok(notifications.body.notifications.some((notice) => notice.title === 'Alpha notification'));
  assert.ok(notifications.body.notifications.every((notice) => notice.title !== 'Beta notification'));
  assert.equal(betaResource.status, 404);
  assert.equal((await Plan.findById(betaPlan._id)).name, 'Beta plan');
});
