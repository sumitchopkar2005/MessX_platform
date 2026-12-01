const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['groceries', 'vegetables', 'gas', 'utilities', 'staff', 'maintenance', 'rent', 'other'],
      default: 'groceries',
    },
    amount: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true },
    notes: { type: String, default: '' },
    receipt: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Expense', expenseSchema);
