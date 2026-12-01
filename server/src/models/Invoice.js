const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan' },
    number: { type: String, required: true },
    month: { type: String, required: true }, // YYYY-MM
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    baseAmount: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0 }, // flat discount amount
    leaveAdjustment: { type: Number, default: 0 },
    creditApplied: { type: Number, default: 0 },
    lateFee: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['pending', 'partial', 'paid', 'overdue', 'waived'], default: 'pending' },
    notes: { type: String, default: '' },
    generatedBy: { type: String, enum: ['auto', 'manual'], default: 'auto' },
    reminderKeys: { type: [String], default: [] },
    overdueNotifiedAt: Date,
  },
  { timestamps: true }
);

invoiceSchema.index({ member: 1, month: 1 }, { unique: true });
invoiceSchema.index({ mess: 1, number: 1 }, { unique: true });

invoiceSchema.virtual('dueAmount').get(function dueAmount() {
  return Math.max(0, Math.round((this.totalAmount - this.paidAmount) * 100) / 100);
});

module.exports = mongoose.model('Invoice', invoiceSchema);
