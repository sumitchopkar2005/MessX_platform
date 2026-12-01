const express = require('express');
const Mess = require('../models/Mess');
const User = require('../models/User');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Leave = require('../models/Leave');
const Complaint = require('../models/Complaint');
const MealRecord = require('../models/MealRecord');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError, round2 } = require('../utils/helpers');
const { dateKey, lastMonths, monthKey, monthLabel, monthRange, startOfDay } = require('../utils/dates');

const router = express.Router();
router.use(protect);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const mess = await Mess.findById(req.user.mess);
    if (!mess) throw new ApiError(404, 'Mess not found');
    res.json({ mess });
  })
);

router.put(
  '/',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const mess = await Mess.findById(req.user.mess);
    if (!mess) throw new ApiError(404, 'Mess not found');

    ['name', 'address', 'city', 'contactEmail', 'contactPhone', 'logo', 'currency'].forEach((field) => {
      if (req.body[field] !== undefined) mess[field] = req.body[field];
    });

    if (req.body.settings) {
      const s = req.body.settings;
      const current = mess.settings.toObject ? mess.settings.toObject() : mess.settings;
      mess.settings = {
        ...current,
        ...s,
        leavePolicy: { ...current.leavePolicy, ...(s.leavePolicy || {}) },
      };
    }
    await mess.save();
    res.json({ mess });
  })
);

router.get(
  '/dashboard',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const messId = req.user.mess;
    const months = lastMonths(6);
    const trendStart = monthRange(months[0]).start;
    const currentMonth = months[months.length - 1];
    const { start: monthStart, end: monthEnd } = monthRange(currentMonth);

    const [
      activeMembers,
      inactiveMembers,
      pendingPayments,
      pendingLeaves,
      openComplaints,
      collectedAgg,
      billedAgg,
      outstandingAgg,
      expenseAgg,
      paymentsByMonth,
      expensesByMonth,
      joinsByMonth,
      todayMeals,
      upcoming,
      recentPayments,
      recentLeaves,
      currentExpenseAgg,
      currentBilledAgg,
    ] = await Promise.all([
      User.countDocuments({ mess: messId, role: 'member', status: 'active' }),
      User.countDocuments({ mess: messId, role: 'member', status: 'inactive' }),
      Payment.aggregate([
        { $match: { mess: messId, status: 'pending' } },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
      Leave.countDocuments({ mess: messId, status: 'pending' }),
      Complaint.countDocuments({ mess: messId, status: { $in: ['open', 'in_progress'] } }),
      Payment.aggregate([
        { $match: { mess: messId, status: 'approved', reviewedAt: { $gte: monthStart, $lte: monthEnd } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Invoice.aggregate([
        { $match: { mess: messId, month: { $in: months } } },
        { $group: { _id: '$month', billed: { $sum: '$totalAmount' }, paid: { $sum: '$paidAmount' } } },
      ]),
      Invoice.aggregate([
        { $match: { mess: messId, status: { $in: ['pending', 'partial', 'overdue'] } } },
        { $group: { _id: null, due: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
      ]),
      Expense.aggregate([
        { $match: { mess: messId, date: { $gte: monthStart, $lte: monthEnd } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Payment.aggregate([
        { $match: { mess: messId, status: 'approved', reviewedAt: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$reviewedAt', timezone: 'UTC' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Expense.aggregate([
        { $match: { mess: messId, date: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      User.aggregate([
        { $match: { mess: messId, role: 'member', createdAt: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } },
            count: { $sum: 1 },
          },
        },
      ]),
      MealRecord.find({ mess: messId, date: dateKey(startOfDay(new Date())) }),
      Invoice.find({ mess: messId, status: { $in: ['pending', 'partial', 'overdue'] } })
        .populate('member', 'name memberCode avatar phone')
        .sort('dueDate')
        .limit(8),
      Payment.find({ mess: messId }).populate('member', 'name memberCode avatar').sort('-createdAt').limit(5),
      Leave.find({ mess: messId }).populate('member', 'name memberCode').sort('-createdAt').limit(5),
      Expense.aggregate([
        { $match: { mess: messId, date: { $gte: monthStart, $lte: monthEnd } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Invoice.aggregate([
        { $match: { mess: messId, month: currentMonth } },
        { $group: { _id: null, billed: { $sum: '$totalAmount' }, paid: { $sum: '$paidAmount' } } },
      ]),
    ]);

    const collected = round2(collectedAgg[0]?.total || 0);
    const expenses = round2(currentExpenseAgg[0]?.total || 0);
    const paidMap = Object.fromEntries(paymentsByMonth.map((p) => [p._id, round2(p.total)]));
    const expenseMap = Object.fromEntries(expensesByMonth.map((e) => [e._id, round2(e.total)]));
    const joinMap = Object.fromEntries(joinsByMonth.map((j) => [j._id, j.count]));
    const billedMap = Object.fromEntries(billedAgg.map((b) => [b._id, round2(b.billed)]));
    const paidInvoiceMap = Object.fromEntries(billedAgg.map((b) => [b._id, round2(b.paid)]));

    const revenueTrend = months.map((m) => ({
      month: m,
      label: monthLabel(m),
      collected: paidMap[m] || 0,
      expenses: expenseMap[m] || 0,
      billed: billedMap[m] || 0,
      net: round2((paidMap[m] || 0) - (expenseMap[m] || 0)),
    }));

    res.json({
      stats: {
        activeMembers,
        inactiveMembers,
        pendingPaymentCount: pendingPayments[0]?.count || 0,
        pendingPaymentAmount: round2(pendingPayments[0]?.amount || 0),
        pendingLeaves,
        openComplaints,
        month: currentMonth,
        monthLabel: monthLabel(currentMonth),
        billed: round2(currentBilledAgg[0]?.billed || 0),
        collected,
        paidAmount: round2(paidInvoiceMap[currentMonth] || 0),
        expenses,
        net: round2(collected - expenses),
        outstanding: round2(outstandingAgg[0]?.due || 0),
        collectionRate:
          currentBilledAgg[0]?.billed > 0
            ? Math.round(((currentBilledAgg[0]?.paid || 0) / currentBilledAgg[0].billed) * 100)
            : 0,
        todayMeals: {
          breakfast: todayMeals.filter((m) => m.breakfast).length,
          lunch: todayMeals.filter((m) => m.lunch).length,
          dinner: todayMeals.filter((m) => m.dinner).length,
        },
      },
      revenueTrend,
      memberGrowth: months.map((m) => ({ month: m, label: monthLabel(m), joined: joinMap[m] || 0 })),
      upcomingDues: upcoming.map((inv) => ({
        _id: inv._id,
        number: inv.number,
        month: inv.month,
        dueDate: inv.dueDate,
        dueAmount: round2(inv.totalAmount - inv.paidAmount),
        status: inv.status,
        member: inv.member,
      })),
      recentPayments,
      recentLeaves,
    });
  })
);

module.exports = router;
