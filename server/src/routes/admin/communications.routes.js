const express = require('express');
const mongoose = require('mongoose');
const PlatformCampaign = require('../../models/PlatformCampaign');
const Notification = require('../../models/Notification');
const Mess = require('../../models/Mess');
const { asyncHandler, ApiError } = require('../../utils/helpers');
const { markAudit } = require('../../services/adminAudit');
const { sendCampaign, campaignStats, listCampaignRecipients } = require('../../services/campaigns');

const router = express.Router();

const CHANNELS = ['inapp', 'email', 'whatsapp', 'push'];
const AUDIENCES = ['all_owners', 'selected_messes', 'all_members'];

function pageParams(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function cleanChannels(channels) {
  if (!Array.isArray(channels)) return [];
  return [...new Set(channels.filter((c) => CHANNELS.includes(c)))];
}

async function summarize(campaignIds) {
  if (!campaignIds.length) return {};
  const rows = await Notification.aggregate([
    { $match: { campaign: { $in: campaignIds } } },
    {
      $group: {
        _id: '$campaign',
        recipients: { $sum: 1 },
        delivered: { $sum: { $cond: [{ $eq: ['$channels.inapp.status', 'sent'] }, 1, 0] } },
        read: { $sum: { $cond: [{ $ne: ['$readAt', null] }, 1, 0] } },
        emailSent: {
          $sum: { $cond: [{ $in: ['$channels.email.status', ['sent', 'simulated']] }, 1, 0] },
        },
        emailFailed: { $sum: { $cond: [{ $eq: ['$channels.email.status', 'failed'] }, 1, 0] } },
        whatsappSent: {
          $sum: { $cond: [{ $in: ['$channels.whatsapp.status', ['sent', 'simulated']] }, 1, 0] },
        },
        pushSent: {
          $sum: { $cond: [{ $in: ['$channels.push.status', ['sent', 'simulated']] }, 1, 0] },
        },
      },
    },
  ]);
  return Object.fromEntries(rows.map((row) => [String(row._id), row]));
}

router.get(
  '/communications',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', status = 'all' } = req.query;
    const query = {};
    if (status !== 'all') query.status = status;
    if (search.trim()) {
      const re = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ title: re }, { body: re }];
    }

    const [total, items, summaryRows] = await Promise.all([
      PlatformCampaign.countDocuments(query),
      PlatformCampaign.find(query)
        .populate('createdBy', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PlatformCampaign.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);
    const stats = await summarize(items.map((item) => item._id));

    res.json({
      items: items.map((item) => ({ ...item, stats: stats[String(item._id)] || null })),
      summary: Object.fromEntries(summaryRows.map((row) => [row._id, row.count])),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.get(
  '/communications/targets/messes',
  asyncHandler(async (req, res) => {
    const messes = await Mess.find({ status: 'active' })
      .populate('owner', 'name email')
      .select('name city owner')
      .sort({ name: 1 })
      .limit(500)
      .lean();
    res.json({ items: messes });
  })
);

router.get(
  '/communications/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid campaign id');
    const campaign = await PlatformCampaign.findById(req.params.id)
      .populate('messes', 'name city')
      .populate('createdBy', 'name email');
    if (!campaign) throw new ApiError(404, 'Campaign not found');
    const [stats, recipients] = await Promise.all([
      campaignStats(campaign._id),
      listCampaignRecipients(campaign._id, 100),
    ]);
    res.json({ campaign, stats, recipients });
  })
);

router.post(
  '/communications',
  asyncHandler(async (req, res) => {
    const { title, body, type = 'announcement', audience = 'all_owners', scheduledAt } = req.body;
    if (!String(title || '').trim() || !String(body || '').trim()) {
      throw new ApiError(400, 'Title and message body are required');
    }
    const channels = cleanChannels(req.body.channels?.length ? req.body.channels : ['inapp', 'email']);
    if (!channels.length) throw new ApiError(400, 'Choose at least one delivery channel');
    if (!['announcement', 'maintenance', 'billing', 'update'].includes(type))
      throw new ApiError(400, 'Invalid campaign type');
    if (!AUDIENCES.includes(audience)) throw new ApiError(400, 'Invalid audience');

    let messes = [];
    if (audience === 'selected_messes') {
      messes = (Array.isArray(req.body.messes) ? req.body.messes : []).filter((id) =>
        mongoose.isValidObjectId(id)
      );
      if (!messes.length) throw new ApiError(400, 'Select at least one mess for this audience');
    }

    const scheduled = scheduledAt ? new Date(scheduledAt) : null;
    if (scheduledAt && Number.isNaN(scheduled.getTime())) throw new ApiError(400, 'Invalid scheduled date');

    const campaign = await PlatformCampaign.create({
      title: String(title).trim(),
      body: String(body).trim(),
      type,
      audience,
      messes,
      channels,
      status: scheduled && scheduled > new Date() ? 'scheduled' : 'draft',
      scheduledAt: scheduled,
      createdBy: req.user._id,
    });

    if (req.body.sendNow || (scheduled && scheduled <= new Date())) {
      await sendCampaign(campaign, req.user._id);
    }

    markAudit(res, {
      action: 'campaign.create',
      targetType: 'PlatformCampaign',
      targetId: campaign._id,
      metadata: { title: campaign.title, audience, channels, status: campaign.status },
    });

    const fresh = await PlatformCampaign.findById(campaign._id).populate('createdBy', 'name');
    res
      .status(201)
      .json({ campaign: fresh, message: fresh.status === 'sent' ? 'Campaign sent' : 'Campaign saved' });
  })
);

router.put(
  '/communications/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid campaign id');
    const campaign = await PlatformCampaign.findById(req.params.id);
    if (!campaign) throw new ApiError(404, 'Campaign not found');
    if (!['draft', 'scheduled'].includes(campaign.status)) {
      throw new ApiError(400, 'Only draft or scheduled campaigns can be edited');
    }
    const body = req.body;
    if (body.title !== undefined) campaign.title = String(body.title).trim();
    if (body.body !== undefined) campaign.body = String(body.body).trim();
    if (body.type !== undefined) campaign.type = body.type;
    if (body.audience !== undefined) campaign.audience = body.audience;
    if (body.messes !== undefined) {
      campaign.messes = (Array.isArray(body.messes) ? body.messes : []).filter((id) =>
        mongoose.isValidObjectId(id)
      );
    }
    if (body.channels !== undefined) campaign.channels = cleanChannels(body.channels);
    if (body.scheduledAt !== undefined) {
      campaign.scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
      campaign.status =
        campaign.scheduledAt && new Date(campaign.scheduledAt) > new Date() ? 'scheduled' : 'draft';
    }
    if (!campaign.title || !campaign.body) throw new ApiError(400, 'Title and message body are required');
    if (!campaign.channels.length) throw new ApiError(400, 'Choose at least one delivery channel');
    await campaign.save();

    markAudit(res, {
      action: 'campaign.update',
      targetType: 'PlatformCampaign',
      targetId: campaign._id,
      metadata: { title: campaign.title, status: campaign.status },
    });
    res.json({ campaign, message: 'Campaign updated' });
  })
);

router.post(
  '/communications/:id/send',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid campaign id');
    const campaign = await PlatformCampaign.findById(req.params.id);
    if (!campaign) throw new ApiError(404, 'Campaign not found');
    if (!['draft', 'scheduled', 'failed'].includes(campaign.status)) {
      throw new ApiError(400, 'This campaign cannot be sent again');
    }
    await sendCampaign(campaign, req.user._id);
    markAudit(res, {
      action: 'campaign.send',
      targetType: 'PlatformCampaign',
      targetId: campaign._id,
      metadata: { title: campaign.title, recipients: campaign.recipientCount },
    });
    res.json({ campaign, message: `Campaign sent to ${campaign.recipientCount} recipients` });
  })
);

router.post(
  '/communications/:id/cancel',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid campaign id');
    const campaign = await PlatformCampaign.findById(req.params.id);
    if (!campaign) throw new ApiError(404, 'Campaign not found');
    if (!['draft', 'scheduled'].includes(campaign.status)) {
      throw new ApiError(400, 'Only draft or scheduled campaigns can be cancelled');
    }
    campaign.status = 'cancelled';
    await campaign.save();
    markAudit(res, {
      action: 'campaign.cancel',
      targetType: 'PlatformCampaign',
      targetId: campaign._id,
      metadata: { title: campaign.title },
    });
    res.json({ campaign, message: 'Campaign cancelled' });
  })
);

router.delete(
  '/communications/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid campaign id');
    const campaign = await PlatformCampaign.findById(req.params.id);
    if (!campaign) throw new ApiError(404, 'Campaign not found');
    if (!['draft', 'scheduled', 'cancelled'].includes(campaign.status)) {
      throw new ApiError(400, 'Only unsent campaigns can be deleted');
    }
    await campaign.deleteOne();
    markAudit(res, {
      action: 'campaign.delete',
      targetType: 'PlatformCampaign',
      targetId: campaign._id,
      metadata: { title: campaign.title },
    });
    res.json({ message: 'Campaign deleted' });
  })
);

module.exports = router;
