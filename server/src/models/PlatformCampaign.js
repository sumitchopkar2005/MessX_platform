const mongoose = require('mongoose');

const platformCampaignSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    type: {
      type: String,
      enum: ['announcement', 'maintenance', 'billing', 'update'],
      default: 'announcement',
    },
    audience: { type: String, enum: ['all_owners', 'selected_messes', 'all_members'], default: 'all_owners' },
    messes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Mess' }],
    channels: { type: [String], default: ['inapp', 'email'] },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'sending', 'sent', 'cancelled', 'failed'],
      default: 'draft',
    },
    scheduledAt: Date,
    sentAt: Date,
    recipientCount: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lastError: { type: String, default: '' },
  },
  { timestamps: true }
);

platformCampaignSchema.index({ status: 1, scheduledAt: 1 });

module.exports = mongoose.model('PlatformCampaign', platformCampaignSchema);
