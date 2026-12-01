const mongoose = require('mongoose');

const daySchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    breakfast: { type: String, default: '' },
    lunch: { type: String, default: '' },
    dinner: { type: String, default: '' },
    special: { type: String, default: '' },
  },
  { _id: false }
);

const menuSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
    weekStart: { type: String, required: true }, // Monday YYYY-MM-DD
    days: { type: [daySchema], default: [] },
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

menuSchema.index({ mess: 1, weekStart: 1 }, { unique: true });

module.exports = mongoose.model('Menu', menuSchema);
