const mongoose = require('mongoose');

const platformPlanSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    monthlyPrice: { type: Number, required: true, min: 0 },
    quarterlyPrice: { type: Number, default: 0, min: 0 },
    yearlyPrice: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
    trialDays: { type: Number, default: 14, min: 0, max: 365 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    limits: {
      maxMembers: { type: Number, default: 500, min: 0 },
      maxMesses: { type: Number, default: 1, min: 0 },
      maxPlans: { type: Number, default: 10, min: 0 },
      maxStorageGb: { type: Number, default: 5, min: 0 },
    },
    features: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PlatformPlan', platformPlanSchema);
