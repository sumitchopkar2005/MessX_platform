const mongoose = require('mongoose');

const loginEventSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    email: { type: String, required: true, lowercase: true, index: true },
    role: { type: String, default: '' },
    success: { type: Boolean, required: true, index: true },
    reason: { type: String, default: '' },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { timestamps: true }
);

loginEventSchema.index({ createdAt: -1 });
loginEventSchema.index({ success: 1, createdAt: -1 });

module.exports = mongoose.model('LoginEvent', loginEventSchema);
