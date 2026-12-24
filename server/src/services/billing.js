const Invoice = require('../models/Invoice');
const Counter = require('../models/Counter');
const Leave = require('../models/Leave');
const User = require('../models/User');
const Plan = require('../models/Plan');
const Mess = require('../models/Mess');
const mongoose = require('mongoose');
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

async function nextInvoiceNumber(messId, year, session) {
  const seq = await Counter.next(messId, `invoice-${year}`, { session });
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
  const [year, monthIndex] = String(month).split('-').map(Number);
  if (!year || monthIndex < 1 || monthIndex > 12 || !/^\d{4}-\d{2}$/.test(String(month)))
    throw new Error('Invalid billing month');
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const existing = await Invoice.findOne({ member: member._id, month }).session(session);
      if (existing) {
        result = { invoice: existing, created: false };
        return;
      }
      const freshMember = await User.findById(member._id).session(session);
      if (!freshMember) throw new Error('Member not found while generating invoice');
      const messDoc = mess || (await Mess.findById(freshMember.mess).session(session));
      const plan = freshMember.plan ? await Plan.findById(freshMember.plan).session(session) : null;
      if (!plan) {
        result = { invoice: null, created: false, reason: 'Member has no plan' };
        return;
      }
      const baseAmount = round2(plan.monthlyFee || 0);
      const anchor = freshMember.cycleStart || freshMember.joiningDate || new Date();
      const periodStart = anniversaryInMonth(anchor, new Date(Date.UTC(year, monthIndex - 1, 1)));
      const periodEnd = addMonths(periodStart, 1);
      const joining = freshMember.joiningDate ? startOfDay(freshMember.joiningDate) : null;
      if (joining && periodEnd <= joining) {
        result = { invoice: null, created: false, reason: 'Billing period is before the joining date' };
        return;
      }

      const discount = discountForMember(freshMember, baseAmount);
      const pendingLeaves = await Leave.find({
        member: freshMember._id,
        status: 'approved',
        adjustmentApplied: false,
        adjustmentAmount: { $gt: 0 },
        startDate: { $lt: periodEnd },
        endDate: { $gte: periodStart },
      }).session(session);
      const leaveAdjustment = round2(
        pendingLeaves.reduce((sum, leave) => sum + (leave.adjustmentAmount || 0), 0)
      );
      const tentative = Math.max(0, round2(baseAmount - discount - leaveAdjustment));
      const creditApplied = round2(Math.min(freshMember.creditBalance || 0, tentative));
      const invoice = new Invoice({
        mess: freshMember.mess,
        member: freshMember._id,
        plan: plan._id,
        number: await nextInvoiceNumber(freshMember.mess, year, session),
        month,
        periodStart,
        periodEnd,
        dueDate: periodStart,
        baseAmount,
        discount,
        leaveAdjustment,
        creditApplied,
        totalAmount: round2(tentative - creditApplied),
        paidAmount: creditApplied,
        status: 'pending',
        generatedBy,
      });
      recalcInvoice(invoice, messDoc);
      await invoice.save({ session });
      if (creditApplied > 0) {
        await User.updateOne(
          { _id: freshMember._id, creditBalance: { $gte: creditApplied } },
          { $inc: { creditBalance: -creditApplied } },
          { session }
        );
        freshMember.creditBalance = round2((freshMember.creditBalance || 0) - creditApplied);
      }
      if (pendingLeaves.length) {
        await Leave.updateMany(
          { _id: { $in: pendingLeaves.map((leave) => leave._id) }, adjustmentApplied: false },
          { adjustmentApplied: true, adjustmentNote: `Adjusted on invoice ${invoice.number}` },
          { session }
        );
      }
      result = { invoice, created: true, mess: messDoc, plan };
    });
  } catch (error) {
    if (error.code === 11000) {
      const existing = await Invoice.findOne({ member: member._id, month });
      if (existing) return { invoice: existing, created: false };
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return result;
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
      console.error('[billing] invoice generation failed', { name: err.name || 'Error' });
      result.failed += 1;
    }
  }
  return result;
}

/** Applies an approved leave's monetary adjustment to the invoice for its month. */
async function applyLeaveAdjustment(leave, { session: suppliedSession } = {}) {
  if (!leave.adjustmentAmount || leave.adjustmentApplied) return { applied: false };
  const ownsSession = !suppliedSession;
  const session = suppliedSession || (await mongoose.startSession());
  let result;
  try {
    const apply = async () => {
      const currentLeave = await Leave.findOne({ _id: leave._id, adjustmentApplied: false }).session(session);
      if (!currentLeave || !currentLeave.adjustmentAmount) {
        result = { applied: false };
        return;
      }
      const month = monthKey(currentLeave.startDate);
      const invoice = await Invoice.findOne({
        member: currentLeave.member,
        mess: currentLeave.mess,
        month,
      }).session(session);
      const mess = await Mess.findById(currentLeave.mess).session(session);
      if (invoice && invoice.status !== 'waived' && invoice.status !== 'paid') {
        invoice.leaveAdjustment = round2((invoice.leaveAdjustment || 0) + currentLeave.adjustmentAmount);
        recalcInvoice(invoice, mess);
        await invoice.save({ session });
        currentLeave.adjustmentApplied = true;
        currentLeave.adjustmentNote = `Adjusted on invoice ${invoice.number}`;
        await currentLeave.save({ session });
        result = { applied: true, invoice };
      } else if (invoice && invoice.status === 'paid') {
        await User.updateOne(
          { _id: currentLeave.member },
          { $inc: { creditBalance: currentLeave.adjustmentAmount } },
          { session }
        );
        currentLeave.adjustmentApplied = true;
        currentLeave.adjustmentNote = `Invoice ${invoice.number} already paid — amount added as credit`;
        await currentLeave.save({ session });
        result = { applied: true, credited: true };
      } else {
        currentLeave.adjustmentNote = 'Will be applied to the invoice for this month';
        await currentLeave.save({ session });
        result = { applied: false, deferred: true };
      }
    };
    if (ownsSession) await session.withTransaction(apply);
    else await apply();
  } finally {
    if (ownsSession) await session.endSession();
  }
  return result;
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
