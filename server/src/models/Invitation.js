const mongoose = require('mongoose');
const crypto = require('crypto');

const invitationSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan' },
    joiningDate: { type: Date, default: Date.now },
    token: { type: String, required: true, unique: true },
    status: { type: String, enum: ['pending', 'accepted', 'revoked', 'expired'], default: 'pending' },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    acceptedAt: Date,
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    expiresAt: { type: Date, required: true },
    delivery: {
      email: { status: String, at: Date, error: String },
      whatsapp: { status: String, at: Date, error: String },
    },
  },
  { timestamps: true }
);

invitationSchema.statics.newToken = function newToken() {
  return crypto.randomBytes(24).toString('hex');
};

module.exports = mongoose.model('Invitation', invitationSchema);
