const express = require('express');
const Payment = require('../models/Payment');
const Invoice = require('../models/Invoice');
const User = require('../models/User');
const Mess = require('../models/Mess');
const Counter = require('../models/Counter');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields, round2 } = require('../utils/helpers');
const { notify, notifyOwner } = require('../services/notify');
const { recalcInvoice } = require('../services/billing');
const { receiptPdf } = require('../utils/pdf');
const { monthLabel } = require('../utils/dates');

const router = express.Router();
router.use(protect);

router.post(
  '/',
  requireRole('member'),
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['invoiceId', 'amount']);
    const amount = round2(req.body.amount);
    if (!(amount > 0)) throw new ApiError(400, 'Enter a valid payment amount');

    const invoice = await Invoice.findOne({ _id: req.body.invoiceId, member: req.user._id });
    if (!invoice) throw new ApiError(404, 'Invoice not found');
    if (invoice.status === 'waived') throw new ApiError(400, 'This invoice has been waived');
    if (invoice.paidAmount >= invoice.totalAmount - 0.01) throw new ApiError(400, 'This invoice is already fully paid');

    const method = req.body.method || 'upi';
    if (['upi', 'bank', 'card'].includes(method) && !req.body.reference && !req.body.screenshot) {
      throw new ApiError(400, 'Add a transaction reference or screenshot so the mess owner can verify');
    }

    const payment = await Payment.create({
      mess: req.user.mess,
      member: req.user._id,
      invoice: invoice._id,
      amount,
      method,
      reference: req.body.reference || '',
      screenshot: req.body.screenshot || '',
      note: req.body.note || '',
      status: 'pending',
    });

    const mess = await Mess.findById(req.user.mess);
    await notifyOwner(req.user.mess, {
      type: 'payment_submitted',
      title: `Payment submitted by ${req.user.name}`,
      body: `${req.user.name} submitted ${mess?.currency === 'INR' ? '₹' : ''}${amount} for ${monthLabel(
        invoice.month
      )} via ${method.toUpperCase()}. Verify and approve the transaction.`,
      url: '/owner/payments',
      meta: { paymentId: payment._id, invoiceId: invoice._id, amount },
      channels: ['inapp', 'push', 'email'],
    });

    await notify({
      user: req.user,
      messId: req.user.mess,
      type: 'payment_submitted',
      title: 'Payment submitted for verification',
      body: `We received your payment details for ${monthLabel(invoice.month)}. The owner will verify it shortly.`,
      url: '/app/payments',
      meta: { paymentId: payment._id },
      channels: ['inapp'],
    });

    res.status(201).json({ payment });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = req.user.role === 'owner' ? { mess: req.user.mess } : { member: req.user._id };
    if (req.query.status) query.status = req.query.status;
    if (req.query.memberId && req.user.role === 'owner') query.member = req.query.memberId;
    const payments = await Payment.find(query)
      .populate('member', 'name email phone memberCode avatar')
      .populate('invoice', 'number month totalAmount paidAmount status')
      .sort('-createdAt')
      .limit(300);
    res.json({ payments });
  })
);

router.get(
  '/:id/receipt',
  asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id).populate('invoice').populate('member');
    if (!payment) throw new ApiError(404, 'Payment not found');
    if (req.user.role === 'owner') {
      if (String(payment.mess) !== String(req.user.mess)) throw new ApiError(404, 'Payment not found');
    } else if (String(payment.member._id) !== String(req.user._id)) {
      throw new ApiError(403, 'You can only download your own receipts');
    }
    if (payment.status !== 'approved') throw new ApiError(400, 'Receipt is available after approval');
    const mess = await Mess.findById(payment.mess);
    const buffer = await receiptPdf({ payment, invoice: payment.invoice, member: payment.member, mess });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${payment.receiptNumber || 'receipt'}.pdf"`);
    res.send(buffer);
  })
);

router.post(
  '/:id/review',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const { action, note = '' } = req.body;
    if (!['approve', 'reject'].includes(action)) throw new ApiError(400, 'Action must be approve or reject');

    const payment = await Payment.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!payment) throw new ApiError(404, 'Payment not found');
    if (payment.status !== 'pending') throw new ApiError(400, 'This payment has already been reviewed');

    const invoice = await Invoice.findOne({ _id: payment.invoice, mess: req.user.mess });
    if (!invoice) throw new ApiError(404, 'Linked invoice not found');
    const member = await User.findById(payment.member);
    const mess = await Mess.findById(req.user.mess);

    if (action === 'reject') {
      payment.status = 'rejected';
      payment.reviewNote = note;
      payment.reviewedBy = req.user._id;
      payment.reviewedAt = new Date();
      await payment.save();
      await notify({
        user: member,
        messId: req.user.mess,
        type: 'payment_rejected',
        title: 'Payment could not be verified',
        body: `${note || 'The transaction details could not be verified.'} Please check your payment and submit again.`,
        url: '/app/payments',
        meta: { paymentId: payment._id },
        channels: ['inapp', 'push', 'email', 'whatsapp'],
      });
      return res.json({ payment });
    }

    const remaining = round2(invoice.totalAmount - invoice.paidAmount);
    const excess = round2(Math.max(0, payment.amount - remaining));
    const applied = round2(payment.amount - excess);
    invoice.paidAmount = round2(Math.min(invoice.totalAmount, invoice.paidAmount + payment.amount));
    recalcInvoice(invoice, mess);
    await invoice.save();

    if (excess > 0) {
      await User.updateOne({ _id: member._id }, { $inc: { creditBalance: excess } });
      payment.creditUsed = excess;
    }

    const year = new Date().getFullYear();
    const seq = await Counter.next(req.user.mess, `receipt-${year}`);
    payment.receiptNumber = `RCP-${year}-${String(seq).padStart(4, '0')}`;
    payment.status = 'approved';
    payment.reviewNote = note;
    payment.reviewedBy = req.user._id;
    payment.reviewedAt = new Date();
    await payment.save();

    await notify({
      user: member,
      messId: req.user.mess,
      type: 'payment_approved',
      title: 'Payment approved',
      body: `${mess?.currency === 'INR' ? '₹' : ''}${applied} for ${monthLabel(invoice.month)} was verified and approved.${
        excess > 0 ? ` ${mess?.currency === 'INR' ? '₹' : ''}${excess} was added as advance credit for your next bill.` : ''
      } Receipt: ${payment.receiptNumber}.`,
      url: '/app/payments',
      meta: { paymentId: payment._id, invoiceId: invoice._id, receipt: payment.receiptNumber },
      channels: ['inapp', 'push', 'email', 'whatsapp'],
    });

    res.json({ payment, invoice });
  })
);

module.exports = router;
