const express = require('express');
const Mess = require('../../models/Mess');
const User = require('../../models/User');
const Payment = require('../../models/Payment');
const Invoice = require('../../models/Invoice');
const PlatformPayment = require('../../models/PlatformPayment');
const PlatformSubscription = require('../../models/PlatformSubscription');
const SupportTicket = require('../../models/SupportTicket');
const AdminAudit = require('../../models/AdminAudit');
const { asyncHandler, round2 } = require('../../utils/helpers');
const { addDays, lastMonths, monthLabel, monthRange } = require('../../utils/dates');

const router = express.Router();

function statusMap(rows) {
  return Object.fromEntries(rows.map((row) => [row._id || 'unknown', row.count]));
}

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const keys = lastMonths(12);
    const currentKey = keys[keys.length - 1];
    const windowStart = monthRange(keys[0]).start;
    const monthStart = monthRange(currentKey).start;
    const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const renewWindowEnd = addDays(now, 30);

    const [
      messStatusRows,
      ownerStatusRows,
      memberStatusRows,
      revenueStatusRows,
      subscriptionStatusRows,
      ticketStatusRows,
      dueRows,
      collectionTotalRows,
      collectionMonthRows,
      platformMonthRows,
      platformYearRows,
      platformRows,
      collectionRows,
      registrationRows,
      messRegistrationRows,
      upcomingRenewals,
      planMixRows,
      recentAudit,
      recentMesses,
      recentPayments,
      newOwners,
      newMembers,
      newMesses,
      pendingInvoiceCount,
      renewalsSoon,
    ] = await Promise.all([
      Mess.aggregate([
        { $match: { status: { $ne: 'deleted' } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      User.aggregate([{ $match: { role: 'owner' } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      User.aggregate([{ $match: { role: 'member' } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      PlatformPayment.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
      PlatformSubscription.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      SupportTicket.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Invoice.aggregate([
        { $match: { status: { $in: ['pending', 'partial', 'overdue'] } } },
        {
          $project: {
            member: 1,
            due: { $max: [0, { $subtract: ['$totalAmount', { $ifNull: ['$paidAmount', 0] }] }] },
          },
        },
        { $match: { due: { $gt: 0 } } },
        { $group: { _id: '$member', due: { $sum: '$due' } } },
        { $group: { _id: null, total: { $sum: '$due' }, members: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        { $match: { status: 'approved' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Payment.aggregate([
        { $match: { status: 'approved', createdAt: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      PlatformPayment.aggregate([
        {
          $match: {
            status: 'success',
            $expr: { $gte: [{ $ifNull: ['$paidAt', '$createdAt'] }, monthStart] },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      PlatformPayment.aggregate([
        {
          $match: {
            status: 'success',
            $expr: { $gte: [{ $ifNull: ['$paidAt', '$createdAt'] }, yearStart] },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      PlatformPayment.aggregate([
        { $match: { status: 'success' } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: { $ifNull: ['$paidAt', '$createdAt'] } } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Payment.aggregate([
        { $match: { status: 'approved', createdAt: { $gte: windowStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      User.aggregate([
        { $match: { role: { $in: ['owner', 'member'] }, createdAt: { $gte: windowStart } } },
        {
          $group: {
            _id: {
              month: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
              role: '$role',
            },
            count: { $sum: 1 },
          },
        },
      ]),
      Mess.aggregate([
        { $match: { createdAt: { $gte: windowStart }, status: { $ne: 'deleted' } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
      PlatformSubscription.find({
        status: { $in: ['active', 'trialing', 'past_due'] },
        currentPeriodEnd: { $lte: renewWindowEnd },
      })
        .populate('owner', 'name email')
        .populate('mess', 'name')
        .populate('plan', 'name')
        .sort({ currentPeriodEnd: 1 })
        .limit(8),
      PlatformSubscription.aggregate([
        { $match: { status: { $in: ['active', 'trialing'] } } },
        { $group: { _id: '$plan', count: { $sum: 1 }, mrr: { $sum: '$price' } } },
        {
          $lookup: { from: 'platformplans', localField: '_id', foreignField: '_id', as: 'plan' },
        },
        { $unwind: '$plan' },
        { $project: { name: '$plan.name', count: 1, mrr: 1 } },
        { $sort: { count: -1 } },
      ]),
      AdminAudit.find().sort({ createdAt: -1 }).limit(10).lean(),
      Mess.find({ status: { $ne: 'deleted' } })
        .sort({ createdAt: -1 })
        .limit(6)
        .populate('owner', 'name email')
        .lean(),
      PlatformPayment.find().populate('owner', 'name').populate('mess', 'name').sort({ paidAt: -1 }).limit(6),
      User.countDocuments({ role: 'owner', createdAt: { $gte: monthStart } }),
      User.countDocuments({ role: 'member', createdAt: { $gte: monthStart } }),
      Mess.countDocuments({ createdAt: { $gte: monthStart }, status: { $ne: 'deleted' } }),
      Invoice.countDocuments({ status: { $in: ['pending', 'partial', 'overdue'] } }),
      PlatformSubscription.countDocuments({
        status: { $in: ['active', 'trialing'] },
        currentPeriodEnd: { $gte: now, $lte: renewWindowEnd },
      }),
    ]);

    const messStatus = statusMap(messStatusRows);
    const ownerStatus = statusMap(ownerStatusRows);
    const memberStatus = statusMap(memberStatusRows);
    const revenueStatus = Object.fromEntries(revenueStatusRows.map((r) => [r._id, r]));
    const subscriptionStatus = statusMap(subscriptionStatusRows);
    const ticketStatus = statusMap(ticketStatusRows);

    const revenueByMonth = Object.fromEntries(platformRows.map((r) => [r._id, r.total]));
    const collectionByMonth = Object.fromEntries(collectionRows.map((r) => [r._id, r.total]));
    const registrationByMonth = {};
    for (const row of registrationRows) {
      const key = row._id.month;
      registrationByMonth[key] = registrationByMonth[key] || { owners: 0, members: 0 };
      registrationByMonth[key][row._id.role === 'owner' ? 'owners' : 'members'] = row.count;
    }
    const messesByMonth = Object.fromEntries(messRegistrationRows.map((r) => [r._id, r.count]));

    const recentMessIds = recentMesses.map((m) => m._id);
    const recentMessMemberCounts = await User.aggregate([
      { $match: { role: 'member', mess: { $in: recentMessIds } } },
      { $group: { _id: '$mess', count: { $sum: 1 } } },
    ]);
    const recentCountMap = Object.fromEntries(recentMessMemberCounts.map((r) => [String(r._id), r.count]));

    const revenueTrend = keys.map((key) => ({
      key,
      label: monthLabel(key),
      platform: round2(revenueByMonth[key] || 0),
      collections: round2(collectionByMonth[key] || 0),
      total: round2((revenueByMonth[key] || 0) + (collectionByMonth[key] || 0)),
    }));

    const registrationTrend = keys.map((key) => ({
      key,
      label: monthLabel(key),
      owners: registrationByMonth[key]?.owners || 0,
      members: registrationByMonth[key]?.members || 0,
      messes: messesByMonth[key] || 0,
    }));

    const ownerTotal = ownerStatusRows.reduce((sum, r) => sum + r.count, 0);
    const memberTotal = memberStatusRows.reduce((sum, r) => sum + r.count, 0);
    const messTotal = messStatusRows.reduce((sum, r) => sum + r.count, 0);
    const successfulRevenue = revenueStatus.success?.amount || 0;
    const refundedRevenue = revenueStatus.refunded?.amount || 0;

    res.json({
      stats: {
        messes: messTotal,
        activeMesses: messStatus.active || 0,
        suspendedMesses: messStatus.suspended || 0,
        inactiveMesses: messStatus.deactivated || 0,
        owners: ownerTotal,
        activeOwners: ownerStatus.active || 0,
        suspendedOwners: ownerStatus.suspended || 0,
        inactiveOwners: ownerStatus.inactive || 0,
        pendingOwners: ownerStatus.pending || 0,
        members: memberTotal,
        activeMembers: memberStatus.active || 0,
        suspendedMembers: memberStatus.suspended || 0,
        inactiveMembers: memberStatus.inactive || 0,
        pendingMembers: memberStatus.pending || 0,
        pendingAccounts: (ownerStatus.pending || 0) + (memberStatus.pending || 0),
        platformRevenueTotal: round2(successfulRevenue),
        platformRevenueMonth: round2(platformMonthRows[0]?.total || 0),
        platformRevenueYear: round2(platformYearRows[0]?.total || 0),
        refundedRevenue: round2(refundedRevenue),
        pendingRevenue: round2(revenueStatus.pending?.amount || 0),
        failedRevenue: round2(revenueStatus.failed?.amount || 0),
        messCollectionsTotal: round2(collectionTotalRows[0]?.total || 0),
        messCollectionsMonth: round2(collectionMonthRows[0]?.total || 0),
        pendingDues: round2(dueRows[0]?.total || 0),
        pendingDueMembers: dueRows[0]?.members || 0,
        pendingInvoices: pendingInvoiceCount,
        activeSubscriptions: subscriptionStatus.active || 0,
        trialingSubscriptions: subscriptionStatus.trialing || 0,
        pastDueSubscriptions: subscriptionStatus.past_due || 0,
        expiredSubscriptions: subscriptionStatus.expired || 0,
        cancelledSubscriptions: subscriptionStatus.cancelled || 0,
        renewalsSoon,
        openTickets: (ticketStatus.open || 0) + (ticketStatus.in_progress || 0) + (ticketStatus.waiting || 0),
        resolvedTickets: ticketStatus.resolved || 0,
        newOwnersThisMonth: newOwners,
        newMembersThisMonth: newMembers,
        newMessesThisMonth: newMesses,
        trialConversionReady: subscriptionStatus.trialing || 0,
      },
      revenueTrend,
      registrationTrend,
      planMix: planMixRows.map((row) => ({ ...row, mrr: round2(row.mrr) })),
      recentActivities: recentAudit,
      recentMesses: recentMesses.map((mess) => ({
        ...mess,
        memberCount: recentCountMap[String(mess._id)] || 0,
      })),
      recentPayments,
      upcomingRenewals,
      revenueStatus: revenueStatusRows.map((row) => ({
        status: row._id,
        count: row.count,
        amount: round2(row.amount),
      })),
      generatedAt: new Date().toISOString(),
    });
  })
);

module.exports = router;
