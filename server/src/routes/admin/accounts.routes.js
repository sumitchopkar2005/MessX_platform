const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../../models/User');
const Mess = require('../../models/Mess');
const Invoice = require('../../models/Invoice');
const Payment = require('../../models/Payment');
const Leave = require('../../models/Leave');
const PlatformSubscription = require('../../models/PlatformSubscription');
const PlatformPayment = require('../../models/PlatformPayment');
const SupportTicket = require('../../models/SupportTicket');
const AdminAudit = require('../../models/AdminAudit');
const { asyncHandler, ApiError, round2, validatePassword } = require('../../utils/helpers');
const { markAudit } = require('../../services/adminAudit');
const { notify } = require('../../services/notify');
const { monthKey, monthRange } = require('../../utils/dates');

const router = express.Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pageParams(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

async function duesByMess(messIds) {
  if (!messIds.length) return {};
  const rows = await Invoice.aggregate([
    { $match: { mess: { $in: messIds }, status: { $in: ['pending', 'partial', 'overdue'] } } },
    {
      $project: {
        mess: 1,
        due: { $max: [0, { $subtract: ['$totalAmount', { $ifNull: ['$paidAmount', 0] }] }] },
      },
    },
    { $match: { due: { $gt: 0 } } },
    { $group: { _id: '$mess', dues: { $sum: '$due' } } },
  ]);
  return Object.fromEntries(rows.map((row) => [String(row._id), round2(row.dues)]));
}

async function duesByMember(memberIds) {
  if (!memberIds.length) return {};
  const rows = await Invoice.aggregate([
    { $match: { member: { $in: memberIds }, status: { $in: ['pending', 'partial', 'overdue'] } } },
    {
      $project: {
        member: 1,
        due: { $max: [0, { $subtract: ['$totalAmount', { $ifNull: ['$paidAmount', 0] }] }] },
      },
    },
    { $match: { due: { $gt: 0 } } },
    { $group: { _id: '$member', dues: { $sum: '$due' } } },
  ]);
  return Object.fromEntries(rows.map((row) => [String(row._id), round2(row.dues)]));
}

router.get(
  '/owners',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', status = 'all' } = req.query;
    const query = { role: 'owner' };
    if (status !== 'all') query.status = status;
    if (search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [{ name: re }, { email: re }, { phone: re }];
    }

    const [total, owners, summaryRows] = await Promise.all([
      User.countDocuments(query),
      User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.aggregate([{ $match: { role: 'owner' } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);

    const ids = owners.map((o) => o._id);
    const [messes, subscriptions, platformPaid] = await Promise.all([
      Mess.find({ owner: { $in: ids }, status: { $ne: 'deleted' } })
        .select('name owner city status currency createdAt')
        .lean(),
      PlatformSubscription.find({ owner: { $in: ids } })
        .populate('plan', 'name monthlyPrice')
        .sort({ createdAt: -1 })
        .lean(),
      PlatformPayment.aggregate([
        { $match: { owner: { $in: ids }, status: 'success' } },
        { $group: { _id: '$owner', total: { $sum: '$amount' } } },
      ]),
    ]);
    const summaryRow = await User.aggregate([
      { $match: { role: 'member', mess: { $in: messes.map((m) => m._id) } } },
      { $group: { _id: '$mess', count: { $sum: 1 } } },
    ]);

    const messesByOwner = {};
    for (const mess of messes) {
      const key = String(mess.owner);
      messesByOwner[key] = messesByOwner[key] || [];
      messesByOwner[key].push(mess);
    }
    const subscriptionByOwner = {};
    for (const sub of subscriptions) {
      if (!subscriptionByOwner[String(sub.owner)]) subscriptionByOwner[String(sub.owner)] = sub;
    }
    const paidMap = Object.fromEntries(platformPaid.map((r) => [String(r._id), r.total]));
    const memberCountByMess = Object.fromEntries(summaryRow.map((r) => [String(r._id), r.count]));
    const dues = await duesByMess(messes.map((m) => m._id));

    res.json({
      items: owners.map((owner) => {
        const ownMesses = messesByOwner[String(owner._id)] || [];
        return {
          ...owner,
          messes: ownMesses,
          messCount: ownMesses.length,
          memberCount: ownMesses.reduce((sum, m) => sum + (memberCountByMess[String(m._id)] || 0), 0),
          totalDues: round2(ownMesses.reduce((sum, m) => sum + (dues[String(m._id)] || 0), 0)),
          platformPaid: round2(paidMap[String(owner._id)] || 0),
          subscription: subscriptionByOwner[String(owner._id)] || null,
        };
      }),
      summary: Object.fromEntries(summaryRows.map((r) => [r._id, r.count])),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.get(
  '/owners/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid owner id');
    const owner = await User.findOne({ _id: req.params.id, role: 'owner' }).lean();
    if (!owner) throw new ApiError(404, 'Owner not found');

    const messes = await Mess.find({ owner: owner._id, status: { $ne: 'deleted' } }).lean();
    const messIds = messes.map((m) => m._id);
    const monthStart = monthRange(monthKey(new Date())).start;
    const [
      subscriptions,
      platformPayments,
      supportTickets,
      dues,
      collections,
      platformPaid,
      memberRows,
      audits,
    ] = await Promise.all([
      PlatformSubscription.find({ owner: owner._id }).populate('plan').sort({ createdAt: -1 }),
      PlatformPayment.find({ owner: owner._id }).populate('plan', 'name').sort({ paidAt: -1 }).limit(20),
      SupportTicket.find({ owner: owner._id }).sort({ createdAt: -1 }).limit(10),
      duesByMess(messIds),
      Payment.aggregate([
        { $match: { mess: { $in: messIds }, status: 'approved' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      PlatformPayment.aggregate([
        { $match: { owner: owner._id, status: 'success' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      User.aggregate([
        { $match: { role: 'member', mess: { $in: messIds } } },
        { $group: { _id: '$mess', count: { $sum: 1 } } },
      ]),
      AdminAudit.find({ targetId: String(owner._id) })
        .sort({ createdAt: -1 })
        .limit(10),
    ]);

    const memberMap = Object.fromEntries(memberRows.map((r) => [String(r._id), r.count]));
    res.json({
      owner,
      messes: messes.map((m) => ({
        ...m,
        memberCount: memberMap[String(m._id)] || 0,
        dues: dues[String(m._id)] || 0,
      })),
      subscriptions,
      platformPayments,
      supportTickets,
      stats: {
        messCount: messes.length,
        memberCount: memberRows.reduce((sum, row) => sum + row.count, 0),
        totalDues: round2(Object.values(dues).reduce((sum, value) => sum + value, 0)),
        messCollections: round2(collections[0]?.total || 0),
        platformPaid: round2(platformPaid[0]?.total || 0),
        collectionsThisMonth: round2(
          (
            await Payment.aggregate([
              { $match: { mess: { $in: messIds }, status: 'approved', createdAt: { $gte: monthStart } } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ])
          )[0]?.total || 0
        ),
      },
      auditTrail: audits,
    });
  })
);

router.patch(
  '/owners/:id/status',
  asyncHandler(async (req, res) => {
    const { status, reason = '' } = req.body;
    if (!['active', 'inactive', 'suspended', 'pending'].includes(status)) {
      throw new ApiError(400, 'Status must be active, inactive, suspended or pending');
    }
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid owner id');
    const owner = await User.findOne({ _id: req.params.id, role: 'owner' });
    if (!owner) throw new ApiError(404, 'Owner not found');
    owner.status = status;
    owner.suspendedReason = String(reason).slice(0, 300);
    await owner.save({ validateBeforeSave: false });

    markAudit(res, {
      action: 'owner.status',
      targetType: 'User',
      targetId: owner._id,
      metadata: { email: owner.email, status, reason: owner.suspendedReason },
    });

    const copy = {
      active: ['Your MessX owner account is active', 'Your owner account has been reactivated.'],
      inactive: [
        'Your MessX owner account was deactivated',
        'Your owner account was marked inactive by MessX.',
      ],
      suspended: [
        'Your MessX owner account was suspended',
        reason ? `Your account was suspended. Reason: ${reason}` : 'Your account was suspended by MessX.',
      ],
      pending: ['Your MessX owner account is pending', 'Your account is pending activation by MessX.'],
    }[status];
    await notify({
      user: owner,
      messId: owner.mess,
      type: 'platform_account_status',
      title: copy[0],
      body: copy[1],
      url: '/owner/settings',
      channels: ['inapp', 'email'],
      emailSubject: copy[0],
    }).catch(() => {});

    res.json({ user: owner.toSafeJSON(), message: `Owner marked ${status}` });
  })
);

router.get(
  '/members',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', status = 'all', mess: messId = '', dues: duesFilter = 'all' } = req.query;
    const query = { role: 'member' };
    if (status !== 'all') query.status = status;
    if (messId && mongoose.isValidObjectId(messId)) query.mess = messId;
    if (search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [{ name: re }, { email: re }, { phone: re }, { memberCode: re }];
    }

    if (duesFilter === 'yes') {
      const rows = await Invoice.aggregate([
        { $match: { status: { $in: ['pending', 'partial', 'overdue'] } } },
        {
          $project: {
            member: 1,
            due: { $max: [0, { $subtract: ['$totalAmount', { $ifNull: ['$paidAmount', 0] }] }] },
          },
        },
        { $match: { due: { $gt: 0 } } },
        { $group: { _id: '$member' } },
      ]);
      query._id = { $in: rows.map((row) => row._id) };
    }
    if (duesFilter === 'no') {
      const rows = await Invoice.aggregate([
        { $match: { status: { $in: ['pending', 'partial', 'overdue'] } } },
        {
          $project: {
            member: 1,
            due: { $max: [0, { $subtract: ['$totalAmount', { $ifNull: ['$paidAmount', 0] }] }] },
          },
        },
        { $match: { due: { $gt: 0 } } },
        { $group: { _id: '$member' } },
      ]);
      query._id = { $nin: rows.map((row) => row._id) };
    }

    const [total, members, summaryRows, messDocs] = await Promise.all([
      User.countDocuments(query),
      User.find(query)
        .populate('mess', 'name city status')
        .populate('plan', 'name monthlyFee')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.aggregate([{ $match: { role: 'member' } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Mess.find({ status: { $ne: 'deleted' } })
        .select('name city')
        .sort({ name: 1 })
        .lean(),
    ]);

    const dues = await duesByMember(members.map((m) => m._id));
    res.json({
      items: members.map((member) => ({ ...member, dues: dues[String(member._id)] || 0 })),
      summary: Object.fromEntries(summaryRows.map((r) => [r._id, r.count])),
      messes: messDocs,
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.get(
  '/members/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid member id');
    const member = await User.findOne({ _id: req.params.id, role: 'member' })
      .populate('mess', 'name city status owner currency')
      .populate('plan', 'name monthlyFee')
      .lean();
    if (!member) throw new ApiError(404, 'Member not found');

    const [invoices, payments, dues, paid, leaveRows, mealCount] = await Promise.all([
      Invoice.find({ member: member._id }).sort({ month: -1 }).limit(12),
      Payment.find({ member: member._id }).sort({ createdAt: -1 }).limit(10),
      duesByMember([member._id]),
      Payment.aggregate([
        { $match: { member: member._id, status: 'approved' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Leave.aggregate([
        { $match: { member: member._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      require('../../models/MealRecord').countDocuments({ member: member._id }),
    ]);

    res.json({
      member,
      invoices,
      payments,
      stats: {
        dues: dues[String(member._id)] || 0,
        paid: round2(paid[0]?.total || 0),
        leaveSummary: Object.fromEntries(leaveRows.map((r) => [r._id, r.count])),
        mealRecords: mealCount,
      },
    });
  })
);

router.patch(
  '/members/:id/status',
  asyncHandler(async (req, res) => {
    const { status, reason = '' } = req.body;
    if (!['active', 'inactive', 'suspended', 'pending'].includes(status)) {
      throw new ApiError(400, 'Status must be active, inactive, suspended or pending');
    }
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid member id');
    const member = await User.findOne({ _id: req.params.id, role: 'member' });
    if (!member) throw new ApiError(404, 'Member not found');
    member.status = status;
    member.suspendedReason = String(reason).slice(0, 300);
    await member.save({ validateBeforeSave: false });

    markAudit(res, {
      action: 'member.status',
      targetType: 'User',
      targetId: member._id,
      metadata: { email: member.email, status, reason: member.suspendedReason },
    });

    const copy = {
      active: ['Your MessX account is active', 'Your member access has been restored.'],
      inactive: ['Your MessX account was deactivated', 'Your member account was marked inactive by MessX.'],
      suspended: [
        'Your MessX account was suspended',
        reason
          ? `Your account was suspended. Reason: ${reason}`
          : 'Your member account was suspended by MessX.',
      ],
      pending: ['Your MessX account is pending', 'Your member account is pending activation by MessX.'],
    }[status];
    await notify({
      user: member,
      messId: member.mess,
      type: 'platform_account_status',
      title: copy[0],
      body: copy[1],
      url: '/app/profile',
      channels: ['inapp', 'email'],
      emailSubject: copy[0],
    }).catch(() => {});

    res.json({ user: member.toSafeJSON(), message: `Member marked ${status}` });
  })
);

router.post(
  '/members/:id/reset-password',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid member id');
    const member = await User.findOne({ _id: req.params.id, role: 'member' });
    if (!member) throw new ApiError(404, 'Member not found');
    const temporaryPassword =
      String(req.body.newPassword || '').trim() || `Mx-${crypto.randomBytes(4).toString('hex')}`;
    if (!validatePassword(temporaryPassword))
      throw new ApiError(400, 'Password must be between 10 and 128 characters');
    member.password = temporaryPassword;
    await member.save();

    markAudit(res, {
      action: 'member.password.reset',
      targetType: 'User',
      targetId: member._id,
      metadata: { email: member.email },
    });

    res.json({ message: 'Temporary password generated', temporaryPassword });
  })
);

module.exports = router;
