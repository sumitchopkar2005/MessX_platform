const express = require('express');
const mongoose = require('mongoose');
const Mess = require('../../models/Mess');
const User = require('../../models/User');
const Plan = require('../../models/Plan');
const Invoice = require('../../models/Invoice');
const Payment = require('../../models/Payment');
const Expense = require('../../models/Expense');
const Leave = require('../../models/Leave');
const Complaint = require('../../models/Complaint');
const SupportTicket = require('../../models/SupportTicket');
const PlatformSubscription = require('../../models/PlatformSubscription');
const PlatformPayment = require('../../models/PlatformPayment');
const AdminAudit = require('../../models/AdminAudit');
const { asyncHandler, ApiError, round2 } = require('../../utils/helpers');
const { markAudit } = require('../../services/adminAudit');
const { notify } = require('../../services/notify');
const { lastMonths, monthKey, monthLabel, monthRange } = require('../../utils/dates');

const router = express.Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pageParams(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

async function duesFor(messIds) {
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

router.get(
  '/messes',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', status = 'all' } = req.query;
    const clauses = [];

    if (!status || status === 'all') clauses.push({ status: { $ne: 'deleted' } });
    else clauses.push({ status });

    if (search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      const ownerIds = await User.find({
        role: 'owner',
        $or: [{ name: re }, { email: re }, { phone: re }],
      })
        .select('_id')
        .limit(300)
        .lean();
      clauses.push({
        $or: [
          { name: re },
          { city: re },
          { address: re },
          { contactEmail: re },
          { contactPhone: re },
          { owner: { $in: ownerIds.map((o) => o._id) } },
        ],
      });
    }

    const query = clauses.length > 1 ? { $and: clauses } : clauses[0] || {};
    const [total, messes] = await Promise.all([
      Mess.countDocuments(query),
      Mess.find(query)
        .populate('owner', 'name email phone avatar status')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const ids = messes.map((m) => m._id);
    const monthStart = monthRange(monthKey(new Date())).start;
    const [memberRows, dues, collectionRows, subscriptions] = await Promise.all([
      User.aggregate([
        { $match: { role: 'member', mess: { $in: ids } } },
        {
          $group: {
            _id: '$mess',
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            suspended: { $sum: { $cond: [{ $eq: ['$status', 'suspended'] }, 1, 0] } },
            pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          },
        },
      ]),
      duesFor(ids),
      Payment.aggregate([
        { $match: { mess: { $in: ids }, status: 'approved', createdAt: { $gte: monthStart } } },
        { $group: { _id: '$mess', total: { $sum: '$amount' } } },
      ]),
      PlatformSubscription.find({
        mess: { $in: ids },
        status: { $in: ['active', 'trialing', 'past_due'] },
      })
        .populate('plan', 'name monthlyPrice billingCycle')
        .sort({ currentPeriodEnd: -1 })
        .lean(),
    ]);

    const memberMap = Object.fromEntries(memberRows.map((r) => [String(r._id), r]));
    const collectionMap = Object.fromEntries(collectionRows.map((r) => [String(r._id), r.total]));
    const subscriptionMap = {};
    for (const sub of subscriptions) {
      if (!subscriptionMap[String(sub.mess)]) subscriptionMap[String(sub.mess)] = sub;
    }

    res.json({
      items: messes.map((mess) => ({
        ...mess,
        memberCount: memberMap[String(mess._id)]?.total || 0,
        activeMembers: memberMap[String(mess._id)]?.active || 0,
        suspendedMembers: memberMap[String(mess._id)]?.suspended || 0,
        pendingMembers: memberMap[String(mess._id)]?.pending || 0,
        dues: dues[String(mess._id)] || 0,
        monthCollections: round2(collectionMap[String(mess._id)] || 0),
        subscription: subscriptionMap[String(mess._id)] || null,
      })),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.get(
  '/messes/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid mess id');
    const mess = await Mess.findById(req.params.id).populate(
      'owner',
      'name email phone avatar status createdAt lastLoginAt'
    );
    if (!mess) throw new ApiError(404, 'Mess not found');

    const monthStart = monthRange(monthKey(new Date())).start;
    const trendKeys = lastMonths(6);
    const trendStart = monthRange(trendKeys[0]).start;

    const [
      memberRows,
      subscriptions,
      invoices,
      dues,
      collectionTotal,
      collectionMonth,
      paymentTrend,
      expenseTrend,
      recentPayments,
      recentMembers,
      expenseTotal,
      expenseMonth,
      planCount,
      pendingLeaves,
      openComplaints,
      supportCount,
      platformPayments,
      auditTrail,
    ] = await Promise.all([
      User.aggregate([
        { $match: { mess: mess._id, role: 'member' } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            suspended: { $sum: { $cond: [{ $eq: ['$status', 'suspended'] }, 1, 0] } },
            pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
            inactive: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } },
          },
        },
      ]),
      PlatformSubscription.find({ mess: mess._id }).populate('plan').sort({ createdAt: -1 }).limit(10),
      Invoice.aggregate([
        { $match: { mess: mess._id } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            billed: { $sum: '$totalAmount' },
            paid: { $sum: '$paidAmount' },
          },
        },
      ]),
      duesFor([mess._id]),
      Payment.aggregate([
        { $match: { mess: mess._id, status: 'approved' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Payment.aggregate([
        { $match: { mess: mess._id, status: 'approved', createdAt: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Payment.aggregate([
        { $match: { mess: mess._id, status: 'approved', createdAt: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Expense.aggregate([
        { $match: { mess: mess._id, date: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Payment.find({ mess: mess._id }).populate('member', 'name email').sort({ createdAt: -1 }).limit(8),
      User.find({ mess: mess._id, role: 'member' })
        .sort({ createdAt: -1 })
        .limit(8)
        .select('name email phone plan status createdAt memberCode'),
      Expense.aggregate([
        { $match: { mess: mess._id } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Expense.aggregate([
        { $match: { mess: mess._id, date: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Plan.countDocuments({ mess: mess._id }),
      Leave.countDocuments({ mess: mess._id, status: 'pending' }),
      Complaint.countDocuments({ mess: mess._id, status: { $in: ['open', 'in_progress'] } }),
      SupportTicket.countDocuments({ mess: mess._id }),
      PlatformPayment.find({ mess: mess._id }).sort({ paidAt: -1 }).limit(8),
      AdminAudit.find({ targetId: String(mess._id) })
        .sort({ createdAt: -1 })
        .limit(10),
    ]);

    const paymentMap = Object.fromEntries(paymentTrend.map((r) => [r._id, r.total]));
    const expenseMap = Object.fromEntries(expenseTrend.map((r) => [r._id, r.total]));

    res.json({
      mess,
      members: memberRows[0] || { total: 0, active: 0, suspended: 0, pending: 0, inactive: 0 },
      subscriptions,
      platformPayments,
      finance: {
        dues: dues[String(mess._id)] || 0,
        collectionTotal: round2(collectionTotal[0]?.total || 0),
        collectionMonth: round2(collectionMonth[0]?.total || 0),
        expenseTotal: round2(expenseTotal[0]?.total || 0),
        expenseMonth: round2(expenseMonth[0]?.total || 0),
        invoices,
      },
      operations: {
        planCount,
        pendingLeaves,
        openComplaints,
        supportCount,
        recentPayments,
        recentMembers,
      },
      trend: trendKeys.map((key) => ({
        key,
        label: monthLabel(key),
        collections: round2(paymentMap[key] || 0),
        expenses: round2(expenseMap[key] || 0),
      })),
      auditTrail,
    });
  })
);

async function applyStatus(req, res, next, forcedStatus = null) {
  const status = forcedStatus || req.body.status;
  if (!['active', 'suspended', 'deactivated', 'deleted'].includes(status)) {
    return next(new ApiError(400, 'Status must be active, suspended, deactivated or deleted'));
  }
  const mess = await Mess.findById(req.params.id).populate(
    'owner',
    'name email phone notificationPrefs fcmTokens'
  );
  if (!mess) return next(new ApiError(404, 'Mess not found'));

  mess.status = status;
  mess.statusReason = String(req.body.reason || '').slice(0, 300);
  mess.statusChangedAt = new Date();
  mess.deletedAt = status === 'deleted' ? new Date() : null;
  await mess.save();

  markAudit(res, {
    action: status === 'deleted' ? 'mess.delete' : 'mess.status',
    targetType: 'Mess',
    targetId: mess._id,
    metadata: { name: mess.name, status, reason: mess.statusReason },
  });

  if (mess.owner) {
    const copy = {
      active: {
        title: `${mess.name} is active again`,
        body: 'Your mess has been reactivated on MessX. Owner and member access is restored.',
      },
      suspended: {
        title: `${mess.name} has been suspended`,
        body: req.body.reason
          ? `Your mess was suspended by MessX. Reason: ${req.body.reason}`
          : 'Your mess was suspended by MessX. Contact platform support for help.',
      },
      deactivated: {
        title: `${mess.name} has been deactivated`,
        body: 'Your mess has been deactivated by MessX. Contact platform support to restore access.',
      },
      deleted: {
        title: `${mess.name} has been removed`,
        body: 'This mess has been removed from MessX. Contact platform support if you believe this was a mistake.',
      },
    }[status];
    await notify({
      user: mess.owner,
      messId: mess._id,
      type: 'platform_mess_status',
      title: copy.title,
      body: copy.body,
      url: '/owner/settings',
      channels: ['inapp', 'email'],
      emailSubject: copy.title,
    }).catch((err) => console.warn('[admin] mess status notification failed', { name: err.name || 'Error' }));
  }

  return res.json({ mess, message: `Mess ${status === 'deleted' ? 'deleted' : `marked ${status}`}` });
}

router.patch(
  '/messes/:id/status',
  asyncHandler(async (req, res, next) => applyStatus(req, res, next))
);

router.delete(
  '/messes/:id',
  asyncHandler(async (req, res, next) => applyStatus(req, res, next, 'deleted'))
);

module.exports = router;
