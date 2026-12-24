const mongoose = require('mongoose');

const platformSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'platform', unique: true },
    brand: {
      name: { type: String, default: 'MessX' },
      tagline: { type: String, default: 'The operating system for mess management' },
      supportEmail: { type: String, default: 'support@messx.app' },
      supportPhone: { type: String, default: '' },
      logo: { type: String, default: '' },
      primaryColor: { type: String, default: '#f97316' },
    },
    billing: {
      currency: { type: String, default: 'INR' },
      gateway: { type: String, enum: ['manual', 'razorpay', 'stripe', 'other'], default: 'manual' },
      gatewayEnabled: { type: Boolean, default: false },
      testMode: { type: Boolean, default: true },
      publicKey: { type: String, default: '' },
      invoicePrefix: { type: String, default: 'PLT' },
      graceDays: { type: Number, default: 3, min: 0, max: 90 },
      defaultTrialDays: { type: Number, default: 14, min: 0, max: 365 },
      renewalReminderDays: { type: Number, default: 7, min: 1, max: 60 },
    },
    communication: {
      fromName: { type: String, default: 'MessX' },
      replyTo: { type: String, default: 'support@messx.app' },
      whatsappSender: { type: String, default: 'MessX' },
      defaultCountry: { type: String, default: '91' },
    },
    policies: {
      termsUrl: { type: String, default: '' },
      privacyUrl: { type: String, default: '' },
      refundPolicy: { type: String, default: '' },
      memberDataRetentionDays: { type: Number, default: 365, min: 0 },
    },
    maintenance: {
      enabled: { type: Boolean, default: false },
      message: {
        type: String,
        default: 'MessX is undergoing scheduled maintenance. Please check back shortly.',
      },
    },
  },
  { timestamps: true }
);

platformSettingSchema.statics.get = async function get() {
  let doc = await this.findOne({ key: 'platform' });
  if (!doc) doc = await this.create({ key: 'platform' });
  return doc;
};

module.exports = mongoose.model('PlatformSetting', platformSettingSchema);
