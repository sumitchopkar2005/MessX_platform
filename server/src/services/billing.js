const Invoice = require('../models/Invoice');
const Counter = require('../models/Counter');
const Leave = require('../models/Leave');
const User = require('../models/User');
const Plan = require('../models/Plan');
const Mess = require('../models/Mess');
const { addMonths, anniversaryInMonth, monthKey, addDays, startOfDay } = require('../utils/dates');
const { round2 } = require('../utils/helpers');

function discountForMember(member, baseAmount) {
  const d = member.discount || {};
  if (d.type === 'percent') return round2(Math.min(baseAmount, (baseAmount * (d.value || 0)) / 100));
  if (d.type === 'flat') return round2(Math.min(baseAmount, d.value || 0));
  return 0;
}

function leaveAdjustmentFor(mess, monthlyFee, days) {
  const policy = mess?.settings?.leavePolicy || {};
  if (policy.adjustmentMode === 'none' || !days) return 0;
  const capped = Math.min(days, policy.maxAdjustDays ?? 10);
  if (policy.adjustmentMode === 'percent') {
    return round2((monthlyFee * (policy.percentPerDay || 0) * capped) / 100);
  }
  return round2((monthlyFee / 30) * capped);
}

async function nextInvoiceNumber(messId, year) {
  const seq = await Counter.next(messId, `invoice-${year}`);
  return `INV-${year}-${String(seq).padStart(4, '0')}`;
}

function recalcInvoice(invoice, mess) {
  const gross =
    (invoice.baseAmount || 0) -
    (invoice.discount || 0) -
    (invoice.leaveAdjustment || 0) -
    (invoice.creditApplied || 0) +
    (invoice.lateFee || 0);
  invoice.totalAmount = Math.max(0, round2(gross));
  if (invoice.status === 'waived') return invoice;
  const graceDays = mess?.settings?.graceDays ?? 3;
  const overdueAt = addDays(invoice.dueDate, graceDays);
  if (invoice.paidAmount >= invoice.totalAmount - 0.01) invoice.status = 'paid';
  else if (new Date() > overdueAt) invoice.status = 'overdue';
  else if (invoice.paidAmount > 0) invoice.status = 'partial';
  else invoice.status = 'pending';
  return invoice;
}

/**
 * Creates the monthly invoice for a member if it does not exist yet.
 * Applies member discount, approved leave adjustments and available credit.
 */
async function ensureInvoice(member, month, { generatedBy = 'auto', mess } = {}) {
  const existing = await Invoice.findOne({ member: member._id, month });
  if (existing) return { invoice: existing, created: false };

  const [year, monthIndex] = String(month).split('-').map(Number);
  if (!year || !monthIndex) throw new Error(`Invalid month "${month}"`);
  const messDoc = mess || (await Mess.findById(member.mess));
  const plan = member.plan ? await Plan.findById(member.plan) : null;
  if (!plan) return { invoice: null, created: false, reason: 'Member has no plan' };
  const baseAmount = round2(plan.monthlyFee || 0);
  const anchor = member.cycleStart || member.joiningDate || new Date();
  const anniversary = anniversaryInMonth(anchor, new Date(Date.UTC(year, monthIndex - 1, 1)));
  const periodStart = anniversary;
  const periodEnd = addMonths(periodStart, 1);

  const joining = member.joiningDate ? startOfDay(member.joiningDate) : null;
  if (joining && periodEnd <= joining) {
    return { invoice: null, created: false, reason: 'Billing period is before the joining date' };
  }

  const discount = discountForMember(member, baseAmount);

  const pendingLeaves = await Leave.find({
    member: member._id,
    status: 'approved',
    adjustmentApplied: false,
    adjustmentAmount: { $gt: 0 },
    startDate: { $lt: periodEnd },
    endDate: { $gte: periodStart },
  });
  const leaveAdjustment = round2(pendingLeaves.reduce((sum, l) => sum + (l.adjustmentAmount || 0), 0));

  const tentative = Math.max(0, round2(baseAmount - discount - leaveAdjustment));
  const creditApplied = round2(Math.min(member.creditBalance || 0, tentative));
  const totalAmount = round2(tentative - creditApplied);

  const invoice = await Invoice.create({
    mess: member.mess,
    member: member._id,
    plan: plan._id,
    number: await nextInvoiceNumber(member.mess, year),
    month,
    periodStart,
    periodEnd,
    dueDate: periodStart,
    baseAmount,
    discount,
    leaveAdjustment,
    creditApplied,
    totalAmount,
    paidAmount: creditApplied,
    status: 'pending',
    generatedBy,
    notes: '',
  });
  recalcInvoice(invoice, messDoc);
  await invoice.save();

  if (creditApplied > 0) {
    await User.updateOne({ _id: member._id }, { $inc: { creditBalance: -creditApplied } });
    member.creditBalance = Math.max(0, (member.creditBalance || 0) - creditApplied);
  }
  if (pendingLeaves.length) {
    await Leave.updateMany(
      { _id: { $in: pendingLeaves.map((l) => l._id) } },
      { adjustmentApplied: true, adjustmentNote: `Adjusted on invoice ${invoice.number}` }
    );
  }

  return { invoice, created: true, mess: messDoc, plan };
}

async function generateInvoicesForMonth(mess, month, { generatedBy = 'manual' } = {}) {
  const members = await User.find({ mess: mess._id, role: 'member', status: 'active', plan: { $ne: null } });
  const result = { created: 0, skipped: 0, failed: 0, invoices: [] };
  for (const member of members) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const { invoice, created } = await ensureInvoice(member, month, { generatedBy, mess });
      if (invoice) {
        if (created) {
          result.created += 1;
          result.invoices.push(invoice);
        } else result.skipped += 1;
      } else result.failed += 1;
    } catch (err) {
      console.error('[billing] invoice generation failed:', err.message);
      result.failed += 1;
    }
  }
  return result;
}

/** Applies an approved leave's monetary adjustment to the invoice for its month. */
async function applyLeaveAdjustment(leave) {
  if (!leave.adjustmentAmount || leave.adjustmentApplied) return { applied: false };
  const month = monthKey(leave.startDate);
  const invoice = await Invoice.findOne({ member: leave.member, month });
  const mess = await Mess.findById(leave.mess);

  if (invoice && invoice.status !== 'waived' && invoice.status !== 'paid') {
    invoice.leaveAdjustment = round2((invoice.leaveAdjustment || 0) + leave.adjustmentAmount);
    recalcInvoice(invoice, mess);
    await invoice.save();
    leave.adjustmentApplied = true;
    leave.adjustmentNote = `Adjusted on invoice ${invoice.number}`;
    await leave.save();
    return { applied: true, invoice };
  }

  if (invoice && invoice.status === 'paid') {
    await User.updateOne({ _id: leave.member }, { $inc: { creditBalance: leave.adjustmentAmount } });
    leave.adjustmentApplied = true;
    leave.adjustmentNote = `Invoice ${invoice.number} already paid — amount added as credit`;
    await leave.save();
    return { applied: true, credited: true };
  }

  leave.adjustmentNote = 'Will be applied to the invoice for this month';
  await leave.save();
  return { applied: false, deferred: true };
}

async function invoiceForMemberMonth(memberId, month) {
  return Invoice.findOne({ member: memberId, month });
}

module.exports = {
  discountForMember,
  leaveAdjustmentFor,
  ensureInvoice,
  generateInvoicesForMonth,
  applyLeaveAdjustment,
  recalcInvoice,
  invoiceForMemberMonth,
  nextInvoiceNumber,
};
