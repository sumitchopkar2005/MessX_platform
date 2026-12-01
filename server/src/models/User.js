const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const notificationPrefsSchema = new mongoose.Schema(
  {
    inapp: { type: Boolean, default: true },
    email: { type: Boolean, default: true },
    whatsapp: { type: Boolean, default: true },
    push: { type: Boolean, default: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['owner', 'member', 'superadmin'], default: 'member' },
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', index: true },
    avatar: { type: String, default: '' },

    // Member profile
    memberCode: { type: String, default: '' },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan' },
    joiningDate: { type: Date },
    cycleStart: { type: Date }, // monthly renewal anchor
    discount: {
      type: { type: String, enum: ['none', 'percent', 'flat'], default: 'none' },
      value: { type: Number, default: 0 },
    },
    creditBalance: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['active', 'inactive', 'suspended', 'pending'], default: 'active' },
    suspendedReason: { type: String, default: '' },

    notificationPrefs: { type: notificationPrefsSchema, default: () => ({}) },
    fcmTokens: [
      {
        token: String,
        platform: { type: String, default: 'web' },
        updatedAt: { type: Date, default: Date.now },
      },
    ],
    lastLoginAt: Date,
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const obj = this.toObject({ virtuals: true });
  delete obj.password;
  delete obj.fcmTokens;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
