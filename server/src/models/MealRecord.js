const mongoose = require('mongoose');

const mealRecordSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    breakfast: { type: Boolean, default: false },
    lunch: { type: Boolean, default: false },
    dinner: { type: Boolean, default: false },
    markedBy: { type: String, enum: ['owner', 'member'], default: 'owner' },
  },
  { timestamps: true }
);

mealRecordSchema.index({ member: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('MealRecord', mealRecordSchema);
