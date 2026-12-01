const mongoose = require('mongoose');

const platformSubscriptionSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', index: true },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: 'PlatformPlan', required: true },
    status: {
      type: String,
      enum: ['trialing', 'active', 'past_due', 'expired', 'cancelled', 'pending'],
      default: 'active',
      index: true,
    },
    billingCycle: { type: String, enum: ['monthly', 'quarterly', 'yearly'], default: 'monthly' },
    price: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
    startedAt: { type: Date, default: Date.now },
    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd: { type: Date, required: true },
    trialEndsAt: Date,
    autoRenew: { type: Boolean, default: true },
    cancelledAt: Date,
    lastReminderAt: Date,
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

platformSubscriptionSchema.index({ status: 1, currentPeriodEnd: 1 });
platformSubscriptionSchema.index({ owner: 1, mess: 1, status: 1 });
platformSubscriptionSchema.virtual('daysLeft').get(function daysLeft() {
  return Math.ceil((new Date(this.currentPeriodEnd).getTime() - Date.now()) / 86400000);
});

module.exports = mongoose.model('PlatformSubscription', platformSubscriptionSchema);
