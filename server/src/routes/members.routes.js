const express = require('express');
const User = require('../models/User');
const Plan = require('../models/Plan');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Leave = require('../models/Leave');
const MealRecord = require('../models/MealRecord');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields, validatePassword } = require('../utils/helpers');
const { createMember } = require('../services/members');
const { notify } = require('../services/notify');
const { ensureInvoice } = require('../services/billing');
const { currentCycleStart, monthKey, startOfDay, dateKey } = require('../utils/dates');

const router = express.Router();
router.use(protect, requireRole('owner'));

async function validatePlan(planId, messId) {
  if (!planId) return null;
  const plan = await Plan.findOne({ _id: planId, mess: messId });
  if (!plan) throw new ApiError(400, 'Subscription plan not found');
  return plan;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search = '', status = '' } = req.query;
    const query = { mess: req.user.mess, role: 'member' };
    if (status) query.status = status;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ name: rx }, { email: rx }, { phone: rx }, { memberCode: rx }];
    }
    const members = await User.find(query).populate('plan', 'name monthlyFee').sort('name').limit(500);

    const dues = await Invoice.aggregate([
      { $match: { mess: req.user.mess, status: { $in: ['pending', 'partial', 'overdue'] } } },
      { $group: { _id: '$member', due: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
    ]);
    const dueMap = Object.fromEntries(
      dues.map((d) => [String(d._id), Math.max(0, Math.round(d.due * 100) / 100)])
    );

    res.json({
      members: members.map((m) => {
        const obj = m.toSafeJSON();
        obj.dueAmount = dueMap[String(m._id)] || 0;
        return obj;
      }),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['name', 'email']);
    if (req.body.password && !validatePassword(req.body.password)) {
      throw new ApiError(400, 'Password must be between 10 and 128 characters');
    }
    const plan = await validatePlan(req.body.plan, req.user.mess);
    const { member, tempPassword } = await createMember({
      mess: { _id: req.user.mess },
      name: req.body.name,
      email: req.body.email,
      phone: req.body.phone,
      password: req.body.password,
      plan: plan?._id,
      joiningDate: req.body.joiningDate || new Date(),
      cycleStart: req.body.cycleStart || req.body.joiningDate || new Date(),
      discount: req.body.discount,
      status: req.body.status === 'inactive' ? 'inactive' : 'active',
    });

    if (member.status === 'active' && plan) {
      try {
        await ensureInvoice(member, monthKey(currentCycleStart(member.cycleStart)), { generatedBy: 'auto' });
      } catch (err) {
        console.error('[members] invoice failed', { name: err.name || 'Error' });
      }
    }

    await notify({
      user: member,
      messId: req.user.mess,
      type: 'welcome',
      title: 'Your MessX account is ready',
      body: `You were added to ${req.body.messName || 'your mess'} by the owner. Sign in to view your bills, menu and attendance.`,
      url: '/app',
      channels: ['inapp', 'email'],
      emailSubject: 'Your MessX account is ready',
    });

    res.status(201).json({ member: member.toSafeJSON(), tempPassword });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const member = await User.findOne({ _id: req.params.id, mess: req.user.mess, role: 'member' }).populate(
      'plan',
      'name monthlyFee description'
    );
    if (!member) throw new ApiError(404, 'Member not found');

    const [invoices, payments, leaves, paidAgg, dueAgg] = await Promise.all([
      Invoice.find({ member: member._id }).sort('-month').limit(12),
      Payment.find({ member: member._id }).sort('-createdAt').limit(10),
      Leave.find({ member: member._id }).sort('-createdAt').limit(10),
      Payment.aggregate([
        { $match: { member: member._id, status: 'approved' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Invoice.aggregate([
        { $match: { member: member._id, status: { $in: ['pending', 'partial', 'overdue'] } } },
        { $group: { _id: null, due: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
      ]),
    ]);

    const since = startOfDay(new Date(Date.now() - 29 * 86400000));
    const meals = await MealRecord.find({ member: member._id, date: { $gte: dateKey(since) } });
    const mealStats = {
      breakfast: meals.filter((m) => m.breakfast).length,
      lunch: meals.filter((m) => m.lunch).length,
      dinner: meals.filter((m) => m.dinner).length,
      days: meals.length,
    };

    res.json({
      member: member.toSafeJSON(),
      invoices,
      payments,
      leaves,
      stats: {
        totalPaid: paidAgg[0]?.total || 0,
        outstanding: dueAgg[0]?.due || 0,
        mealStats,
      },
    });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const member = await User.findOne({ _id: req.params.id, mess: req.user.mess, role: 'member' });
    if (!member) throw new ApiError(404, 'Member not found');

    const { name, phone, email, avatar, plan, joiningDate, cycleStart, discount, status } = req.body;
    if (email && email.toLowerCase() !== member.email) {
      const exists = await User.findOne({ email: email.toLowerCase() });
      if (exists) throw new ApiError(409, 'Another account already uses this email');
      member.email = email.toLowerCase();
    }
    if (name) member.name = name;
    if (phone !== undefined) member.phone = phone;
    if (avatar !== undefined) member.avatar = avatar;
    if (plan !== undefined) {
      const planDoc = await validatePlan(plan || null, req.user.mess);
      member.plan = planDoc?._id || null;
    }
    if (joiningDate) member.joiningDate = startOfDay(joiningDate);
    if (cycleStart) member.cycleStart = startOfDay(cycleStart);
    if (discount) member.discount = discount;
    if (status) member.status = status;

    await member.save();
    res.json({ member: member.toSafeJSON() });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!['active', 'inactive'].includes(status))
      throw new ApiError(400, 'Status must be active or inactive');
    const member = await User.findOne({ _id: req.params.id, mess: req.user.mess, role: 'member' });
    if (!member) throw new ApiError(404, 'Member not found');

    if (status === 'inactive') {
      await notify({
        user: member,
        messId: req.user.mess,
        type: 'account',
        title: 'Your mess membership is on hold',
        body: 'Your membership has been deactivated by the mess owner. Please contact the mess office for details.',
        url: '/app/profile',
        channels: ['inapp', 'email'],
      });
    }
    member.status = status;
    await member.save();
    res.json({ member: member.toSafeJSON() });
  })
);

router.post(
  '/:id/reset-password',
  asyncHandler(async (req, res) => {
    const { password } = req.body;
    if (!validatePassword(password))
      throw new ApiError(400, 'Password must be between 10 and 128 characters');
    const member = await User.findOne({ _id: req.params.id, mess: req.user.mess, role: 'member' });
    if (!member) throw new ApiError(404, 'Member not found');
    member.password = password;
    await member.save();
    res.json({ message: 'Member password updated' });
  })
);

module.exports = router;
