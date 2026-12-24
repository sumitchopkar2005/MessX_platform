const mongoose = require('mongoose');

const messSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    contactPhone: { type: String, default: '' },
    logo: { type: String, default: '' },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['active', 'suspended', 'deactivated', 'deleted'],
      default: 'active',
      index: true,
    },
    statusReason: { type: String, default: '' },
    statusChangedAt: Date,
    deletedAt: Date,
    settings: {
      invoiceDueDay: { type: Number, default: 5, min: 1, max: 28 },
      advanceBillingDays: { type: Number, default: 7, min: 0, max: 30 },
      graceDays: { type: Number, default: 3, min: 0, max: 30 },
      reminderDaysBefore: { type: [Number], default: [3, 1, 0] },
      lateFeePercent: { type: Number, default: 0, min: 0, max: 100 },
      leavePolicy: {
        adjustmentMode: { type: String, enum: ['none', 'per_day', 'percent'], default: 'per_day' },
        percentPerDay: { type: Number, default: 3, min: 0, max: 100 },
        maxAdjustDays: { type: Number, default: 10, min: 0, max: 31 },
        minNoticeDays: { type: Number, default: 1, min: 0, max: 30 },
        requiresApproval: { type: Boolean, default: true },
      },
      mealTypes: { type: [String], default: ['breakfast', 'lunch', 'dinner'] },
      allowSelfAttendance: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Mess', messSchema);
