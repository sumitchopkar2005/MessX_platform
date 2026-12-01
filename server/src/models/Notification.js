const mongoose = require('mongoose');

const channelSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['pending', 'sent', 'simulated', 'skipped', 'failed'], default: 'pending' },
    at: Date,
    error: String,
  },
  { _id: false }
);

const notificationSchema = new mongoose.Schema(
  {
    mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true, index: true },
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'PlatformCampaign', index: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    url: { type: String, default: '' },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    channels: {
      inapp: { type: channelSchema, default: () => ({}) },
      push: { type: channelSchema, default: () => ({}) },
      email: { type: channelSchema, default: () => ({}) },
      whatsapp: { type: channelSchema, default: () => ({}) },
    },
    readAt: Date,
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
