const mongoose = require('mongoose');

const planSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
    name: { type: String, required: true, trim: true },
    monthlyFee: { type: Number, required: true, min: 0 },
    description: { type: String, default: '' },
    mealsIncluded: { type: [String], default: ['breakfast', 'lunch', 'dinner'] },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

planSchema.index({ mess: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Plan', planSchema);
