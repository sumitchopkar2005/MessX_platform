const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    idempotencyKey: { type: String, default: undefined, trim: true, maxlength: 128 },
    requestFingerprint: { type: String, default: undefined, select: false },
    amount: { type: Number, required: true, min: 0.01 },
    method: { type: String, enum: ['upi', 'bank', 'cash', 'card', 'other'], default: 'upi' },
    reference: { type: String, default: '', maxlength: 200 },
    screenshot: { type: String, default: '', maxlength: 2048 },
    note: { type: String, default: '', maxlength: 500 },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    receiptNumber: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    reviewNote: { type: String, default: '' },
    creditUsed: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.idempotencyKey;
        delete ret.requestFingerprint;
        return ret;
      },
    },
  }
);

paymentSchema.index(
  { member: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
paymentSchema.index({ mess: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Payment', paymentSchema);
