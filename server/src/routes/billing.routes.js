const express = require('express');
const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Mess = require('../models/Mess');
const Plan = require('../models/Plan');
const { protect } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields, round2 } = require('../utils/helpers');
const { ensureInvoice, generateInvoicesForMonth, recalcInvoice } = require('../services/billing');
const { runBillingJobs } = require('../services/scheduler');
const { notify } = require('../services/notify');
const { invoicePdf } = require('../utils/pdf');
const { monthKey, monthRange, monthLabel, nextCycleDate, currentCycleStart } = require('../utils/dates');

const router = express.Router();
router.use(protect);

function ownerGuard(req, res, next) {
  if (req.user.role !== 'owner') return next(new ApiError(403, 'Owner access required'));
  next();
}

async function loadInvoice(req) {
  const invoice = await Invoice.findById(req.params.id).populate(
    'member',
    'name email phone memberCode plan joiningDate'
  );
  if (!invoice) throw new ApiError(404, 'Invoice not found');
  if (req.user.role === 'owner') {
    if (String(invoice.mess) !== String(req.user.mess)) throw new ApiError(404, 'Invoice not found');
  } else if (String(invoice.member._id) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only view your own invoices');
  }
  return invoice;
}

router.get(
  '/invoices',
  asyncHandler(async (req, res) => {
    const { month, status, memberId } = req.query;
    const query = req.user.role === 'owner' ? { mess: req.user.mess } : { member: req.user._id };
    if (month) query.month = month;
    if (status) query.status = status;
    if (memberId && req.user.role === 'owner') query.member = memberId;

    const invoices = await Invoice.find(query)
      .populate('member', 'name email phone memberCode status')
      .populate('plan', 'name monthlyFee')
      .sort('-month -createdAt')
      .limit(500);

    res.json({ invoices });
  })
);

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const month = req.query.month || monthKey(new Date());
    const { start, end } = monthRange(month);

    if (req.user.role === 'owner') {
      const [collected, outstandingAgg, invoiceCounts, memberCount] = await Promise.all([
        Payment.aggregate([
          { $match: { mess: req.user.mess, status: 'approved', reviewedAt: { $gte: start, $lte: end } } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        Invoice.aggregate([
          { $match: { mess: req.user.mess, status: { $in: ['pending', 'partial', 'overdue'] } } },
          {
            $group: {
              _id: null,
              due: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } },
              count: { $sum: 1 },
              overdue: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] } },
            },
          },
        ]),
        Invoice.aggregate([
          { $match: { mess: req.user.mess, month } },
          {
            $group: {
              _id: null,
              billed: { $sum: '$totalAmount' },
              paid: { $sum: '$paidAmount' },
              count: { $sum: 1 },
              paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
            },
          },
        ]),
        User.countDocuments({ mess: req.user.mess, role: 'member', status: 'active' }),
      ]);

      res.json({
        month,
        label: monthLabel(month),
        collected: round2(collected[0]?.total || 0),
        outstanding: round2(outstandingAgg[0]?.due || 0),
        outstandingCount: outstandingAgg[0]?.count || 0,
        overdueCount: outstandingAgg[0]?.overdue || 0,
        billed: round2(invoiceCounts[0]?.billed || 0),
        billedPaid: round2(invoiceCounts[0]?.paid || 0),
        invoiceCount: invoiceCounts[0]?.count || 0,
        paidInvoiceCount: invoiceCounts[0]?.paidCount || 0,
        activeMembers: memberCount,
      });
      return;
    }

    const [paymentsAgg, invoices] = await Promise.all([
      Payment.aggregate([
        { $match: { member: req.user._id, status: 'approved' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Invoice.find({ member: req.user._id }).sort('month'),
    ]);

    const unpaid = invoices.filter((i) => ['pending', 'partial', 'overdue'].includes(i.status));
    const current = unpaid[0] || invoices[invoices.length - 1] || null;
    const pendingPayments = await Payment.find({ member: req.user._id, status: 'pending' }).sort(
      '-createdAt'
    );

    res.json({
      month,
      totalPaid: round2(paymentsAgg[0]?.total || 0),
      creditBalance: req.user.creditBalance || 0,
      outstanding: round2(unpaid.reduce((s, i) => s + (i.totalAmount - i.paidAmount), 0)),
      currentInvoice: current,
      unpaidCount: unpaid.length,
      nextDueDate: nextCycleDate(req.user.cycleStart || req.user.joiningDate || new Date()),
      cycleStart: currentCycleStart(req.user.cycleStart || req.user.joiningDate || new Date()),
      pendingPayments,
      invoiceCount: invoices.length,
    });
  })
);

router.get(
  '/invoices/:id',
  asyncHandler(async (req, res) => {
    const invoice = await loadInvoice(req);
    const payments = await Payment.find({ invoice: invoice._id, status: 'approved' }).sort('createdAt');
    res.json({ invoice, payments });
  })
);

router.get(
  '/invoices/:id/pdf',
  asyncHandler(async (req, res) => {
    const invoice = await loadInvoice(req);
    const [member, mess, plan] = await Promise.all([
      User.findById(invoice.member._id),
      Mess.findById(invoice.mess),
      invoice.plan ? Plan.findById(invoice.plan) : null,
    ]);
    const payments = await Payment.find({ invoice: invoice._id, status: 'approved' });
    const buffer = await invoicePdf({ invoice, member, mess, plan, payments });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.number}.pdf"`);
    res.send(buffer);
  })
);

router.post(
  '/invoices',
  ownerGuard,
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['memberId', 'month']);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(req.body.month)))
      throw new ApiError(400, 'Month must use YYYY-MM with a valid month');
    const member = await User.findOne({ _id: req.body.memberId, mess: req.user.mess, role: 'member' });
    if (!member) throw new ApiError(404, 'Member not found');
    const mess = await Mess.findById(req.user.mess);
    const { invoice, created, reason } = await ensureInvoice(member, req.body.month, {
      mess,
      generatedBy: 'manual',
    });
    if (!created) throw new ApiError(409, reason || 'An invoice already exists for this member and month');
    if (req.body.dueDate) {
      invoice.dueDate = new Date(req.body.dueDate);
      recalcInvoice(invoice, mess);
      await invoice.save();
    }
    await notify({
      user: member,
      messId: req.user.mess,
      type: 'invoice',
      title: `New invoice — ${monthLabel(invoice.month)}`,
      body: `Your mess bill of ${invoice.totalAmount} is ready. Due date: ${new Date(invoice.dueDate).toDateString()}.`,
      url: '/app/payments',
      meta: { invoiceId: invoice._id },
      channels: ['inapp', 'push', 'email'],
    });
    res.status(201).json({ invoice });
  })
);

router.post(
  '/generate',
  ownerGuard,
  asyncHandler(async (req, res) => {
    const month = req.body.month || monthKey(new Date());
    const mess = await Mess.findById(req.user.mess);
    const result = await generateInvoicesForMonth(mess, month, { generatedBy: 'manual' });
    res.json({ month, ...result });
  })
);

router.patch(
  '/invoices/:id',
  ownerGuard,
  asyncHandler(async (req, res) => {
    const session = await mongoose.startSession();
    let invoice;
    try {
      await session.withTransaction(async () => {
        invoice = await Invoice.findOne({ _id: req.params.id, mess: req.user.mess }).session(session);
        if (!invoice) throw new ApiError(404, 'Invoice not found');
        const mess = await Mess.findById(req.user.mess).session(session);

        for (const field of ['discount', 'leaveAdjustment', 'lateFee']) {
          if (req.body[field] === undefined) continue;
          const value = Number(req.body[field]);
          if (!Number.isFinite(value) || value < 0)
            throw new ApiError(400, `${field} must be a non-negative number`);
          invoice[field] = round2(value);
        }
        if (req.body.notes !== undefined) {
          if (typeof req.body.notes !== 'string' || req.body.notes.length > 1000)
            throw new ApiError(400, 'notes must be a string of at most 1000 characters');
          invoice.notes = req.body.notes;
        }
        if (req.body.dueDate !== undefined) {
          const dueDate = new Date(req.body.dueDate);
          if (Number.isNaN(dueDate.getTime())) throw new ApiError(400, 'Invalid due date');
          invoice.dueDate = dueDate;
        }
        recalcInvoice(invoice, mess);
        if (invoice.paidAmount > invoice.totalAmount) {
          const excess = round2(invoice.paidAmount - invoice.totalAmount);
          invoice.paidAmount = invoice.totalAmount;
          await User.updateOne(
            { _id: invoice.member, mess: req.user.mess },
            { $inc: { creditBalance: excess } },
            { session }
          );
        }
        await invoice.save({ session });
      });
    } finally {
      await session.endSession();
    }
    res.json({ invoice });
  })
);

router.post(
  '/invoices/:id/waive',
  ownerGuard,
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!invoice) throw new ApiError(404, 'Invoice not found');
    const member = await User.findOne({ _id: invoice.member, mess: req.user.mess });
    invoice.totalAmount = invoice.paidAmount;
    invoice.status = 'waived';
    invoice.notes = req.body.note || invoice.notes || 'Balance waived by mess owner';
    await invoice.save();
    await notify({
      user: member,
      messId: req.user.mess,
      type: 'invoice',
      title: `Balance waived for ${monthLabel(invoice.month)}`,
      body: 'The remaining balance on your invoice has been waived by the mess owner.',
      url: '/app/payments',
      channels: ['inapp', 'email'],
    });
    res.json({ invoice });
  })
);

router.post(
  '/run-jobs',
  ownerGuard,
  asyncHandler(async (req, res) => {
    const summary = await runBillingJobs({ messId: req.user.mess });
    res.json({ summary });
  })
);

module.exports = router;
