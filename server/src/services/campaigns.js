const Notification = require('../models/Notification');
const PlatformCampaign = require('../models/PlatformCampaign');
const User = require('../models/User');
const { notify } = require('./notify');

const TYPE_TO_NOTIFICATION = {
  announcement: 'platform_announcement',
  maintenance: 'platform_maintenance',
  billing: 'platform_billing',
  update: 'platform_update',
};

async function resolveRecipients(campaign) {
  if (campaign.audience === 'all_members') {
    return User.find({ role: 'member', status: 'active' }).select(
      'name email phone role mess notificationPrefs fcmTokens'
    );
  }
  if (campaign.audience === 'selected_messes') {
    return User.find({
      role: 'owner',
      status: 'active',
      mess: { $in: campaign.messes || [] },
    }).select('name email phone role mess notificationPrefs fcmTokens');
  }
  return User.find({ role: 'owner', status: 'active' }).select(
    'name email phone role mess notificationPrefs fcmTokens'
  );
}

async function sendCampaign(campaign, actorId = null) {
  if (campaign.status === 'sent' || campaign.status === 'sending') return campaign;

  campaign.status = 'sending';
  campaign.lastError = '';
  await campaign.save();

  try {
    const recipients = await resolveRecipients(campaign);
    const channels = (campaign.channels || []).filter((c) =>
      ['inapp', 'email', 'whatsapp', 'push'].includes(c)
    );
    if (!channels.length) channels.push('inapp');

    const type = TYPE_TO_NOTIFICATION[campaign.type] || 'platform_announcement';
    for (const recipient of recipients) {
      const url = recipient.role === 'member' ? '/app/notifications' : '/owner/notifications';
      // Sequential delivery keeps provider rate limits predictable for large audiences.
      // eslint-disable-next-line no-await-in-loop
      await notify({
        user: recipient,
        messId: recipient.mess,
        type,
        title: campaign.title,
        body: campaign.body,
        url,
        campaign: campaign._id,
        meta: { campaignId: campaign._id, campaignType: campaign.type },
        channels,
        emailSubject: `${campaign.title} · MessX`,
        whatsappText: `*${campaign.title}*\n\n${campaign.body}`,
      }).catch((err) => {
        console.warn('[campaign] delivery failed', { name: err.name || 'Error' });
      });
    }

    campaign.status = 'sent';
    campaign.sentAt = new Date();
    campaign.recipientCount = recipients.length;
    campaign.createdBy = campaign.createdBy || actorId;
    await campaign.save();
    return campaign;
  } catch (err) {
    campaign.status = 'failed';
    campaign.lastError = 'Campaign delivery failed';
    await campaign.save();
    throw err;
  }
}

async function campaignStats(campaignId) {
  const [row] = await Notification.aggregate([
    { $match: { campaign: campaignId } },
    {
      $group: {
        _id: null,
        recipients: { $sum: 1 },
        delivered: {
          $sum: { $cond: [{ $eq: ['$channels.inapp.status', 'sent'] }, 1, 0] },
        },
        read: { $sum: { $cond: [{ $ne: ['$readAt', null] }, 1, 0] } },
        emailSent: {
          $sum: { $cond: [{ $in: ['$channels.email.status', ['sent', 'simulated']] }, 1, 0] },
        },
        emailFailed: { $sum: { $cond: [{ $eq: ['$channels.email.status', 'failed'] }, 1, 0] } },
        whatsappSent: {
          $sum: { $cond: [{ $in: ['$channels.whatsapp.status', ['sent', 'simulated']] }, 1, 0] },
        },
        whatsappFailed: {
          $sum: { $cond: [{ $eq: ['$channels.whatsapp.status', 'failed'] }, 1, 0] },
        },
        pushSent: {
          $sum: { $cond: [{ $in: ['$channels.push.status', ['sent', 'simulated']] }, 1, 0] },
        },
        pushFailed: { $sum: { $cond: [{ $eq: ['$channels.push.status', 'failed'] }, 1, 0] } },
      },
    },
  ]);
  return (
    row || {
      recipients: 0,
      delivered: 0,
      read: 0,
      emailSent: 0,
      emailFailed: 0,
      whatsappSent: 0,
      whatsappFailed: 0,
      pushSent: 0,
      pushFailed: 0,
    }
  );
}

async function listCampaignRecipients(campaignId, limit = 100) {
  return Notification.find({ campaign: campaignId })
    .populate('user', 'name email role')
    .sort({ createdAt: -1 })
    .limit(limit)
    .select('user title channels readAt createdAt');
}

async function refreshCampaignCount(campaignId) {
  const count = await Notification.countDocuments({ campaign: campaignId });
  await PlatformCampaign.updateOne({ _id: campaignId }, { $set: { recipientCount: count } });
}

module.exports = { sendCampaign, campaignStats, listCampaignRecipients, refreshCampaignCount };
