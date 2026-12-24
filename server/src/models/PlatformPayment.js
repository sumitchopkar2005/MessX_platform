const mongoose = require('mongoose');

const platformPaymentSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', index: true },
    subscription: { type: mongoose.Schema.Types.ObjectId, ref: 'PlatformSubscription', index: true },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: 'PlatformPlan' },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['success', 'failed', 'pending', 'refunded'],
      default: 'success',
      index: true,
    },
    method: {
      type: String,
      enum: ['manual', 'upi', 'bank', 'card', 'netbanking', 'gateway', 'other'],
      default: 'manual',
    },
    reference: { type: String, default: '' },
    gateway: { type: String, default: '' },
    periodStart: Date,
    periodEnd: Date,
    paidAt: { type: Date, default: Date.now },
    refundedAt: Date,
    refundedAmount: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

platformPaymentSchema.index({ status: 1, paidAt: -1 });

module.exports = mongoose.model('PlatformPayment', platformPaymentSchema);
