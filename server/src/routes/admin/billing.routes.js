const express = require('express');
const mongoose = require('mongoose');
const PlatformPlan = require('../../models/PlatformPlan');
const PlatformSubscription = require('../../models/PlatformSubscription');
const PlatformPayment = require('../../models/PlatformPayment');
const User = require('../../models/User');
const Mess = require('../../models/Mess');
const Payment = require('../../models/Payment');
const { asyncHandler, ApiError, finiteNumber, round2 } = require('../../utils/helpers');
const { markAudit } = require('../../services/adminAudit');
const { notify } = require('../../services/notify');
const {
  normalizeCycle,
  planPrice,
  periodFor,
  nextPlatformInvoiceNumber,
  platformSettings,
} = require('../../services/platform');
const { lastMonths, monthKey, monthLabel } = require('../../utils/dates');

const router = express.Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pageParams(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function parseFeatures(features) {
  if (Array.isArray(features)) return features.map((f) => String(f).trim()).filter(Boolean);
  if (typeof features === 'string') {
    return features
      .split(/[\n,]/)
      .map((f) => f.trim())
      .filter(Boolean);
  }
  return [];
}

function monthlyEquivalent(price, cycle) {
  if (cycle === 'yearly') return Number(price) / 12;
  if (cycle === 'quarterly') return Number(price) / 3;
  return Number(price);
}

function numericInput(value, label, options = {}) {
  return value === undefined ? (options.defaultValue ?? 0) : finiteNumber(value, label, options);
}

function daysLeft(end) {
  return Math.ceil((new Date(end).getTime() - Date.now()) / 86400000);
}

router.get(
  '/platform-plans',
  asyncHandler(async (req, res) => {
    const [plans, subscriberRows, revenueRows] = await Promise.all([
      PlatformPlan.find().sort({ sortOrder: 1, monthlyPrice: 1 }).lean(),
      PlatformSubscription.aggregate([
        { $match: { status: { $in: ['active', 'trialing'] } } },
        {
          $group: {
            _id: '$plan',
            count: { $sum: 1 },
            mrr: { $sum: '$price' },
            cycle: { $first: '$billingCycle' },
          },
        },
      ]),
      PlatformPayment.aggregate([
        { $match: { status: 'success' } },
        { $group: { _id: '$plan', total: { $sum: '$amount' } } },
      ]),
    ]);

    const subscribers = Object.fromEntries(subscriberRows.map((r) => [String(r._id), r]));
    const revenue = Object.fromEntries(revenueRows.map((r) => [String(r._id), r.total]));
    const [settings, trialCount] = await Promise.all([
      platformSettings(),
      PlatformSubscription.countDocuments({ status: 'trialing' }),
    ]);

    res.json({
      plans: plans.map((plan) => ({
        ...plan,
        subscribers: subscribers[String(plan._id)]?.count || 0,
        revenue: round2(revenue[String(plan._id)] || 0),
      })),
      summary: {
        totalPlans: plans.length,
        activePlans: plans.filter((p) => p.isActive).length,
        activeSubscribers: subscriberRows.reduce((sum, r) => sum + r.count, 0),
        trials: trialCount,
        mrr: round2(
          plans.reduce((sum, plan) => {
            const row = subscribers[String(plan._id)];
            return sum + (row ? monthlyEquivalent(row.mrr, row.cycle) : 0);
          }, 0)
        ),
        currency: settings.billing?.currency || 'INR',
      },
    });
  })
);

router.post(
  '/platform-plans',
  asyncHandler(async (req, res) => {
    const {
      name,
      code,
      description = '',
      monthlyPrice,
      quarterlyPrice,
      yearlyPrice,
      trialDays,
      discountPercent,
    } = req.body;
    if (!name || monthlyPrice === undefined)
      throw new ApiError(400, 'Plan name and monthly price are required');
    const normalizedCode = String(code || name)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (await PlatformPlan.findOne({ code: normalizedCode })) {
      throw new ApiError(409, 'A plan with this code already exists');
    }
    const settings = await platformSettings();
    const plan = await PlatformPlan.create({
      name,
      code: normalizedCode,
      description,
      monthlyPrice: numericInput(monthlyPrice, 'Monthly price', { min: 0 }),
      quarterlyPrice: numericInput(quarterlyPrice, 'Quarterly price', { min: 0 }),
      yearlyPrice: numericInput(yearlyPrice, 'Yearly price', { min: 0 }),
      currency: settings.billing?.currency || 'INR',
      trialDays: numericInput(trialDays, 'Trial days', { min: 0, max: 365 }),
      discountPercent: numericInput(discountPercent, 'Discount percent', { min: 0, max: 100 }),
      features: parseFeatures(req.body.features),
      limits: {
        maxMembers: numericInput(req.body.limits?.maxMembers, 'Member limit', { min: 0, defaultValue: 500 }),
        maxMesses: numericInput(req.body.limits?.maxMesses, 'Mess limit', { min: 0, defaultValue: 1 }),
        maxPlans: numericInput(req.body.limits?.maxPlans, 'Plan limit', { min: 0, defaultValue: 10 }),
        maxStorageGb: numericInput(req.body.limits?.maxStorageGb, 'Storage limit', {
          min: 0,
          defaultValue: 5,
        }),
      },
      isActive: req.body.isActive !== false,
      isDefault: Boolean(req.body.isDefault),
      sortOrder: numericInput(req.body.sortOrder, 'Sort order'),
    });
    if (plan.isDefault) {
      await PlatformPlan.updateMany({ _id: { $ne: plan._id } }, { $set: { isDefault: false } });
    }
    markAudit(res, {
      action: 'platform_plan.create',
      targetType: 'PlatformPlan',
      targetId: plan._id,
      metadata: { name: plan.name, monthlyPrice: plan.monthlyPrice },
    });
    res.status(201).json({ plan });
  })
);

router.put(
  '/platform-plans/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid plan id');
    const plan = await PlatformPlan.findById(req.params.id);
    if (!plan) throw new ApiError(404, 'Plan not found');
    const body = req.body;

    if (body.name !== undefined) plan.name = body.name;
    if (body.code !== undefined) {
      const code = String(body.code)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-');
      const duplicate = await PlatformPlan.findOne({ code, _id: { $ne: plan._id } });
      if (duplicate) throw new ApiError(409, 'A plan with this code already exists');
      plan.code = code;
    }
    if (body.description !== undefined) plan.description = body.description;
    if (body.monthlyPrice !== undefined)
      plan.monthlyPrice = numericInput(body.monthlyPrice, 'Monthly price', { min: 0 });
    if (body.quarterlyPrice !== undefined)
      plan.quarterlyPrice = numericInput(body.quarterlyPrice, 'Quarterly price', { min: 0 });
    if (body.yearlyPrice !== undefined)
      plan.yearlyPrice = numericInput(body.yearlyPrice, 'Yearly price', { min: 0 });
    if (body.trialDays !== undefined)
      plan.trialDays = numericInput(body.trialDays, 'Trial days', { min: 0, max: 365 });
    if (body.discountPercent !== undefined) {
      plan.discountPercent = numericInput(body.discountPercent, 'Discount percent', { min: 0, max: 100 });
    }
    if (body.features !== undefined) plan.features = parseFeatures(body.features);
    if (body.isActive !== undefined) plan.isActive = Boolean(body.isActive);
    if (body.isDefault !== undefined) plan.isDefault = Boolean(body.isDefault);
    if (body.sortOrder !== undefined) plan.sortOrder = numericInput(body.sortOrder, 'Sort order');
    if (body.limits) {
      for (const key of ['maxMembers', 'maxMesses', 'maxPlans', 'maxStorageGb']) {
        if (body.limits[key] !== undefined)
          plan.limits[key] = numericInput(body.limits[key], 'Plan limit', { min: 0 });
      }
    }
    await plan.save();
    if (plan.isDefault) {
      await PlatformPlan.updateMany({ _id: { $ne: plan._id } }, { $set: { isDefault: false } });
    }
    markAudit(res, {
      action: 'platform_plan.update',
      targetType: 'PlatformPlan',
      targetId: plan._id,
      metadata: { name: plan.name, isActive: plan.isActive },
    });
    res.json({ plan });
  })
);

router.delete(
  '/platform-plans/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid plan id');
    const plan = await PlatformPlan.findById(req.params.id);
    if (!plan) throw new ApiError(404, 'Plan not found');
    const active = await PlatformSubscription.countDocuments({
      plan: plan._id,
      status: { $in: ['active', 'trialing', 'past_due', 'pending'] },
    });
    if (active)
      throw new ApiError(409, `This plan has ${active} active subscription(s). Deactivate it instead.`);
    await plan.deleteOne();
    markAudit(res, {
      action: 'platform_plan.delete',
      targetType: 'PlatformPlan',
      targetId: plan._id,
      metadata: { name: plan.name },
    });
    res.json({ message: 'Plan deleted' });
  })
);

router.get(
  '/subscriptions',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', status = 'all', expiring = '' } = req.query;
    const clauses = [];
    if (status !== 'all') clauses.push({ status });
    if (expiring === 'yes') {
      clauses.push({
        status: { $in: ['active', 'trialing'] },
        currentPeriodEnd: { $gte: new Date(), $lte: new Date(Date.now() + 30 * 86400000) },
      });
    }
    if (search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      const [owners, messes] = await Promise.all([
        User.find({ role: 'owner', $or: [{ name: re }, { email: re }] })
          .select('_id')
          .limit(300)
          .lean(),
        Mess.find({ name: re }).select('_id').limit(300).lean(),
      ]);
      clauses.push({
        $or: [{ owner: { $in: owners.map((o) => o._id) } }, { mess: { $in: messes.map((m) => m._id) } }],
      });
    }
    const query = clauses.length ? { $and: clauses } : {};

    const [total, items, summaryRows, expiringSoon] = await Promise.all([
      PlatformSubscription.countDocuments(query),
      PlatformSubscription.find(query)
        .populate('owner', 'name email phone')
        .populate('mess', 'name city')
        .populate('plan', 'name monthlyPrice quarterlyPrice yearlyPrice currency')
        .sort({ currentPeriodEnd: 1 })
        .skip(skip)
        .limit(limit),
      PlatformSubscription.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      PlatformSubscription.countDocuments({
        status: { $in: ['active', 'trialing'] },
        currentPeriodEnd: { $gte: new Date(), $lte: new Date(Date.now() + 30 * 86400000) },
      }),
    ]);

    res.json({
      items: items.map((sub) => ({ ...sub.toObject(), daysLeft: daysLeft(sub.currentPeriodEnd) })),
      summary: Object.fromEntries(summaryRows.map((r) => [r._id, r.count])),
      expiringSoon,
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.post(
  '/subscriptions',
  asyncHandler(async (req, res) => {
    const { ownerId, messId, planId } = req.body;
    if (!mongoose.isValidObjectId(ownerId) || !mongoose.isValidObjectId(planId)) {
      throw new ApiError(400, 'Owner and plan are required');
    }
    const [owner, plan] = await Promise.all([
      User.findOne({ _id: ownerId, role: 'owner' }),
      PlatformPlan.findById(planId),
    ]);
    if (!owner) throw new ApiError(404, 'Owner not found');
    if (!plan || !plan.isActive) throw new ApiError(400, 'Choose an active platform plan');

    let mess = null;
    if (messId && mongoose.isValidObjectId(messId)) mess = await Mess.findById(messId);
    if (!mess && owner.mess) mess = await Mess.findById(owner.mess);
    if (!mess) throw new ApiError(400, 'This owner has no mess to attach a subscription to');
    if (String(mess.owner) !== String(owner._id))
      throw new ApiError(400, 'The mess does not belong to this owner');

    const cycle = normalizeCycle(req.body.billingCycle);
    const trialDays = numericInput(req.body.trialDays, 'Trial days', { min: 0, max: 365 });
    const isTrial = req.body.status === 'trialing' || trialDays > 0;
    const start = new Date();
    const end = isTrial
      ? new Date(start.getTime() + (trialDays || plan.trialDays || 14) * 86400000)
      : periodFor(cycle, start);
    const price = numericInput(req.body.price ?? planPrice(plan, cycle), 'Price', { min: 0 });

    await PlatformSubscription.updateMany(
      { mess: mess._id, status: { $in: ['active', 'trialing', 'past_due', 'pending'] } },
      {
        $set: {
          status: 'cancelled',
          cancelledAt: new Date(),
          notes: 'Replaced by a new platform subscription',
        },
      }
    );

    const subscription = await PlatformSubscription.create({
      owner: owner._id,
      mess: mess._id,
      plan: plan._id,
      status: isTrial ? 'trialing' : req.body.status === 'pending' ? 'pending' : 'active',
      billingCycle: cycle,
      price,
      discount: numericInput(req.body.discount, 'Discount', { min: 0 }),
      currency: plan.currency,
      startedAt: start,
      currentPeriodStart: start,
      currentPeriodEnd: end,
      trialEndsAt: isTrial ? end : null,
      autoRenew: req.body.autoRenew !== false,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    if (req.body.recordPayment && price > 0) {
      const invoiceNumber = await nextPlatformInvoiceNumber();
      await PlatformPayment.create({
        invoiceNumber,
        owner: owner._id,
        mess: mess._id,
        subscription: subscription._id,
        plan: plan._id,
        amount: price,
        currency: plan.currency,
        status: req.body.paymentStatus === 'pending' ? 'pending' : 'success',
        method: req.body.paymentMethod || 'manual',
        periodStart: start,
        periodEnd: end,
        paidAt: new Date(),
        recordedBy: req.user._id,
        notes: 'Recorded with subscription creation',
      });
    }

    await notify({
      user: owner,
      messId: mess._id,
      type: 'platform_subscription',
      title: `${plan.name} plan ${isTrial ? 'trial started' : 'activated'}`,
      body: `Your ${plan.name} plan is ${isTrial ? `on trial until ${end.toDateString()}` : `active until ${end.toDateString()}`}.`,
      url: '/owner/settings',
      channels: ['inapp', 'email'],
      emailSubject: `Your MessX ${plan.name} plan`,
    }).catch(() => {});

    markAudit(res, {
      action: 'platform_subscription.create',
      targetType: 'PlatformSubscription',
      targetId: subscription._id,
      metadata: { owner: owner.email, plan: plan.name, cycle, trial: isTrial },
    });

    const populated = await PlatformSubscription.findById(subscription._id)
      .populate('owner', 'name email')
      .populate('mess', 'name')
      .populate('plan');
    res.status(201).json({ subscription: populated });
  })
);

router.put(
  '/subscriptions/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid subscription id');
    const subscription = await PlatformSubscription.findById(req.params.id).populate('plan');
    if (!subscription) throw new ApiError(404, 'Subscription not found');
    const body = req.body;

    if (body.planId && mongoose.isValidObjectId(body.planId)) {
      const plan = await PlatformPlan.findById(body.planId);
      if (!plan) throw new ApiError(404, 'Plan not found');
      subscription.plan = plan._id;
      if (body.price === undefined)
        subscription.price = planPrice(plan, body.billingCycle || subscription.billingCycle);
    }
    if (body.billingCycle !== undefined) subscription.billingCycle = normalizeCycle(body.billingCycle);
    if (body.price !== undefined) subscription.price = numericInput(body.price, 'Price', { min: 0 });
    if (body.status !== undefined) {
      if (!['trialing', 'active', 'past_due', 'expired', 'cancelled', 'pending'].includes(body.status)) {
        throw new ApiError(400, 'Invalid subscription status');
      }
      subscription.status = body.status;
      if (body.status === 'cancelled') {
        subscription.cancelledAt = new Date();
        subscription.autoRenew = false;
      }
      if (body.status === 'active') subscription.cancelledAt = null;
    }
    if (body.autoRenew !== undefined) subscription.autoRenew = Boolean(body.autoRenew);
    if (body.currentPeriodEnd !== undefined) {
      const end = new Date(body.currentPeriodEnd);
      if (Number.isNaN(end.getTime())) throw new ApiError(400, 'Invalid period end date');
      subscription.currentPeriodEnd = end;
    }
    if (body.notes !== undefined) subscription.notes = body.notes;
    if (body.trialEndsAt !== undefined) {
      subscription.trialEndsAt = body.trialEndsAt ? new Date(body.trialEndsAt) : null;
    }
    await subscription.save();

    markAudit(res, {
      action: 'platform_subscription.update',
      targetType: 'PlatformSubscription',
      targetId: subscription._id,
      metadata: {
        status: subscription.status,
        plan: subscription.plan?._id,
        cycle: subscription.billingCycle,
      },
    });

    const populated = await PlatformSubscription.findById(subscription._id)
      .populate('owner', 'name email')
      .populate('mess', 'name')
      .populate('plan');
    res.json({ subscription: { ...populated.toObject(), daysLeft: daysLeft(populated.currentPeriodEnd) } });
  })
);

router.post(
  '/subscriptions/:id/renew',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid subscription id');
    const subscription = await PlatformSubscription.findById(req.params.id)
      .populate('plan')
      .populate('owner', 'name email notificationPrefs fcmTokens phone')
      .populate('mess', 'name');
    if (!subscription) throw new ApiError(404, 'Subscription not found');
    if (!subscription.plan) throw new ApiError(400, 'Subscription has no plan');
    const cycle = normalizeCycle(req.body.billingCycle || subscription.billingCycle);
    const start =
      new Date(subscription.currentPeriodEnd) > new Date()
        ? new Date(subscription.currentPeriodEnd)
        : new Date();
    const end = periodFor(cycle, start);
    const amount = numericInput(req.body.amount ?? planPrice(subscription.plan, cycle), 'Amount', { min: 0 });
    const status = req.body.status === 'pending' ? 'pending' : 'success';

    subscription.status = 'active';
    subscription.billingCycle = cycle;
    subscription.price = amount;
    subscription.currentPeriodStart = start;
    subscription.currentPeriodEnd = end;
    subscription.trialEndsAt = null;
    subscription.cancelledAt = null;
    subscription.lastReminderAt = null;
    await subscription.save();

    const invoiceNumber = await nextPlatformInvoiceNumber();
    const payment = await PlatformPayment.create({
      invoiceNumber,
      owner: subscription.owner._id,
      mess: subscription.mess?._id,
      subscription: subscription._id,
      plan: subscription.plan._id,
      amount,
      currency: subscription.currency,
      status,
      method: req.body.method || 'manual',
      reference: req.body.reference || '',
      periodStart: start,
      periodEnd: end,
      paidAt: new Date(),
      recordedBy: req.user._id,
      notes: req.body.notes || `Renewal for ${cycle} cycle`,
    });

    if (subscription.owner) {
      await notify({
        user: subscription.owner,
        messId: subscription.mess?._id,
        type: 'platform_subscription_renewed',
        title: 'MessX subscription renewed',
        body: `Your ${subscription.plan.name} plan has been renewed until ${end.toDateString()}. Invoice ${invoiceNumber}.`,
        url: '/owner/settings',
        channels: ['inapp', 'email'],
        emailSubject: `Subscription renewed — ${invoiceNumber}`,
      }).catch(() => {});
    }

    markAudit(res, {
      action: 'platform_subscription.renew',
      targetType: 'PlatformSubscription',
      targetId: subscription._id,
      metadata: { amount, status, invoiceNumber, cycle },
    });

    res.json({
      subscription: { ...subscription.toObject(), daysLeft: daysLeft(end) },
      payment,
      message: 'Subscription renewed',
    });
  })
);

router.post(
  '/subscriptions/:id/cancel',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid subscription id');
    const subscription = await PlatformSubscription.findById(req.params.id)
      .populate('plan', 'name')
      .populate('owner', 'name email notificationPrefs fcmTokens')
      .populate('mess', 'name');
    if (!subscription) throw new ApiError(404, 'Subscription not found');
    subscription.status = 'cancelled';
    subscription.cancelledAt = new Date();
    subscription.autoRenew = false;
    subscription.notes = String(req.body.reason || subscription.notes || 'Cancelled by platform admin').slice(
      0,
      500
    );
    await subscription.save();

    if (subscription.owner) {
      await notify({
        user: subscription.owner,
        messId: subscription.mess?._id,
        type: 'platform_subscription_cancelled',
        title: 'MessX subscription cancelled',
        body: `Your ${subscription.plan?.name || 'MessX'} subscription has been cancelled. Contact support if you need help.`,
        url: '/owner/settings',
        channels: ['inapp', 'email'],
        emailSubject: 'Your MessX subscription was cancelled',
      }).catch(() => {});
    }

    markAudit(res, {
      action: 'platform_subscription.cancel',
      targetType: 'PlatformSubscription',
      targetId: subscription._id,
      metadata: { reason: subscription.notes },
    });
    res.json({ subscription, message: 'Subscription cancelled' });
  })
);

router.post(
  '/subscriptions/:id/remind',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid subscription id');
    const subscription = await PlatformSubscription.findById(req.params.id)
      .populate('plan', 'name')
      .populate('owner', 'name email notificationPrefs fcmTokens phone')
      .populate('mess', 'name');
    if (!subscription) throw new ApiError(404, 'Subscription not found');
    if (!subscription.owner) throw new ApiError(400, 'Subscription owner is missing');

    await notify({
      user: subscription.owner,
      messId: subscription.mess?._id,
      type: 'platform_subscription_reminder',
      title: 'MessX subscription renewal reminder',
      body: `Your ${subscription.plan?.name || 'MessX'} plan renews on ${new Date(
        subscription.currentPeriodEnd
      ).toDateString()}. Contact MessX support if you need help with renewal.`,
      url: '/owner/settings',
      channels: ['inapp', 'email'],
      emailSubject: 'Your MessX subscription renews soon',
    });
    subscription.lastReminderAt = new Date();
    await subscription.save();
    markAudit(res, {
      action: 'platform_subscription.remind',
      targetType: 'PlatformSubscription',
      targetId: subscription._id,
      metadata: { owner: subscription.owner.email },
    });
    res.json({ message: `Reminder sent to ${subscription.owner.email}` });
  })
);

router.get(
  '/platform-payments',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', status = 'all' } = req.query;
    const clauses = [];
    if (status !== 'all') clauses.push({ status });
    if (search.trim()) {
      const re = new RegExp(escapeRegex(search.trim()), 'i');
      const [owners, messes] = await Promise.all([
        User.find({ role: 'owner', $or: [{ name: re }, { email: re }] })
          .select('_id')
          .limit(300)
          .lean(),
        Mess.find({ name: re }).select('_id').limit(300).lean(),
      ]);
      clauses.push({
        $or: [
          { invoiceNumber: re },
          { reference: re },
          { owner: { $in: owners.map((o) => o._id) } },
          { mess: { $in: messes.map((m) => m._id) } },
        ],
      });
    }
    const query = clauses.length ? { $and: clauses } : {};

    const [total, items, summaryRows] = await Promise.all([
      PlatformPayment.countDocuments(query),
      PlatformPayment.find(query)
        .populate('owner', 'name email')
        .populate('mess', 'name')
        .populate('plan', 'name')
        .populate('subscription', 'billingCycle status')
        .sort({ paidAt: -1 })
        .skip(skip)
        .limit(limit),
      PlatformPayment.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
    ]);

    res.json({
      items,
      summary: Object.fromEntries(
        summaryRows.map((row) => [row._id, { count: row.count, amount: round2(row.amount) }])
      ),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.post(
  '/platform-payments',
  asyncHandler(async (req, res) => {
    const { ownerId, subscriptionId, amount, status = 'success', method = 'manual' } = req.body;
    if (!mongoose.isValidObjectId(ownerId)) throw new ApiError(400, 'Valid owner is required');
    if (!['success', 'pending', 'failed', 'refunded'].includes(status))
      throw new ApiError(400, 'Invalid payment status');
    if (!['manual', 'upi', 'bank', 'card', 'netbanking', 'gateway', 'other'].includes(method)) {
      throw new ApiError(400, 'Invalid payment method');
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0)
      throw new ApiError(400, 'Amount must be greater than zero');

    const owner = await User.findOne({ _id: ownerId, role: 'owner' });
    if (!owner) throw new ApiError(404, 'Owner not found');
    let subscription = null;
    if (subscriptionId && mongoose.isValidObjectId(subscriptionId)) {
      subscription = await PlatformSubscription.findOne({ _id: subscriptionId, owner: owner._id });
    }
    const messId = req.body.messId || subscription?.mess || owner.mess;
    const invoiceNumber = await nextPlatformInvoiceNumber();
    const payment = await PlatformPayment.create({
      invoiceNumber,
      owner: owner._id,
      mess: messId,
      subscription: subscription?._id,
      plan: subscription?.plan || req.body.planId,
      amount: numericAmount,
      status,
      method,
      reference: req.body.reference || '',
      gateway: req.body.gateway || '',
      periodStart: req.body.periodStart ? new Date(req.body.periodStart) : undefined,
      periodEnd: req.body.periodEnd ? new Date(req.body.periodEnd) : undefined,
      paidAt: req.body.paidAt ? new Date(req.body.paidAt) : new Date(),
      notes: req.body.notes || '',
      recordedBy: req.user._id,
    });

    await notify({
      user: owner,
      messId,
      type: status === 'success' ? 'platform_payment_received' : 'platform_payment_update',
      title: status === 'success' ? `Payment receipt ${invoiceNumber}` : `Platform payment ${status}`,
      body: `A platform payment of ₹${numericAmount.toLocaleString('en-IN')} was recorded against your MessX account (${invoiceNumber}).`,
      url: '/owner/settings',
      channels: ['inapp', 'email'],
      emailSubject: `MessX payment ${invoiceNumber}`,
    }).catch(() => {});

    markAudit(res, {
      action: 'platform_payment.create',
      targetType: 'PlatformPayment',
      targetId: payment._id,
      metadata: { invoiceNumber, amount: numericAmount, status, owner: owner.email },
    });

    const populated = await PlatformPayment.findById(payment._id)
      .populate('owner', 'name email')
      .populate('mess', 'name');
    res.status(201).json({ payment: populated });
  })
);

router.patch(
  '/platform-payments/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid payment id');
    const payment = await PlatformPayment.findById(req.params.id)
      .populate('owner', 'name email notificationPrefs fcmTokens')
      .populate('mess', 'name');
    if (!payment) throw new ApiError(404, 'Payment not found');
    if (req.body.status !== undefined) {
      if (!['success', 'pending', 'failed', 'refunded'].includes(req.body.status)) {
        throw new ApiError(400, 'Invalid payment status');
      }
      payment.status = req.body.status;
      if (req.body.status === 'refunded') {
        payment.refundedAt = new Date();
        payment.refundedAmount = numericInput(req.body.refundedAmount ?? payment.amount, 'Refunded amount', {
          min: 0,
          max: payment.amount,
        });
      }
    }
    if (req.body.notes !== undefined) payment.notes = req.body.notes;
    if (req.body.reference !== undefined) payment.reference = req.body.reference;
    await payment.save();

    if (payment.owner) {
      await notify({
        user: payment.owner,
        messId: payment.mess?._id,
        type: 'platform_payment_update',
        title: `Payment ${payment.invoiceNumber} marked ${payment.status}`,
        body: `Your platform payment ${payment.invoiceNumber} is now marked ${payment.status}.`,
        url: '/owner/settings',
        channels: ['inapp', 'email'],
        emailSubject: `Payment ${payment.invoiceNumber} updated`,
      }).catch(() => {});
    }

    markAudit(res, {
      action: 'platform_payment.update',
      targetType: 'PlatformPayment',
      targetId: payment._id,
      metadata: { invoiceNumber: payment.invoiceNumber, status: payment.status },
    });
    res.json({ payment });
  })
);

router.get(
  '/revenue',
  asyncHandler(async (req, res) => {
    const platformRows = await PlatformPayment.aggregate([
      { $match: { status: 'success' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: { $ifNull: ['$paidAt', '$createdAt'] } } },
          total: { $sum: '$amount' },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    const collectionRows = await Payment.aggregate([
      { $match: { status: 'approved' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          total: { $sum: '$amount' },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    const [statusRows, methodRows, topOwnerRows] = await Promise.all([
      PlatformPayment.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
      PlatformPayment.aggregate([
        { $match: { status: 'success' } },
        { $group: { _id: '$method', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
      PlatformPayment.aggregate([
        { $match: { status: 'success' } },
        { $group: { _id: '$owner', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $limit: 6 },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'owner' } },
        { $unwind: '$owner' },
        { $project: { total: 1, count: 1, name: '$owner.name', email: '$owner.email' } },
      ]),
    ]);

    const platform = Object.fromEntries(platformRows.map((r) => [r._id, round2(r.total)]));
    const collections = Object.fromEntries(collectionRows.map((r) => [r._id, round2(r.total)]));
    const months = lastMonths(12);
    const monthly = months.map((key) => ({
      key,
      label: monthLabel(key),
      platform: platform[key] || 0,
      collections: collections[key] || 0,
    }));

    const quarters = [];
    const now = new Date();
    const currentQuarterStart = new Date(
      Date.UTC(now.getUTCFullYear(), Math.floor(now.getUTCMonth() / 3) * 3, 1)
    );
    for (let i = 7; i >= 0; i -= 1) {
      const date = new Date(
        Date.UTC(currentQuarterStart.getUTCFullYear(), currentQuarterStart.getUTCMonth() - i * 3, 1)
      );
      const qMonths = [0, 1, 2].map((offset) =>
        monthKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1)))
      );
      const q = Math.floor(date.getUTCMonth() / 3) + 1;
      quarters.push({
        key: `${date.getUTCFullYear()}-Q${q}`,
        label: `Q${q} ${date.getUTCFullYear()}`,
        platform: round2(qMonths.reduce((sum, key) => sum + (platform[key] || 0), 0)),
        collections: round2(qMonths.reduce((sum, key) => sum + (collections[key] || 0), 0)),
      });
    }

    const years = [];
    for (let i = 4; i >= 0; i -= 1) {
      const year = new Date().getUTCFullYear() - i;
      const prefix = `${year}-`;
      years.push({
        key: String(year),
        label: String(year),
        platform: round2(
          Object.entries(platform).reduce(
            (sum, [key, value]) => sum + (key.startsWith(prefix) ? value : 0),
            0
          )
        ),
        collections: round2(
          Object.entries(collections).reduce(
            (sum, [key, value]) => sum + (key.startsWith(prefix) ? value : 0),
            0
          )
        ),
      });
    }

    const status = Object.fromEntries(
      statusRows.map((row) => [row._id, { count: row.count, amount: round2(row.amount) }])
    );
    const currentMonth = monthKey(new Date());
    const currentYear = String(new Date().getUTCFullYear());
    const totalPlatform = round2(Object.values(platform).reduce((sum, value) => sum + value, 0));

    res.json({
      summary: {
        totalPlatform,
        totalCollections: round2(Object.values(collections).reduce((sum, value) => sum + value, 0)),
        thisMonth: platform[currentMonth] || 0,
        thisYear: round2(
          Object.entries(platform).reduce(
            (sum, [key, value]) => sum + (key.startsWith(currentYear) ? value : 0),
            0
          )
        ),
        pending: status.pending?.amount || 0,
        failed: status.failed?.amount || 0,
        refunded: status.refunded?.amount || 0,
        successfulPayments: status.success?.count || 0,
      },
      monthly,
      quarterly: quarters,
      yearly: years,
      status: statusRows.map((row) => ({ status: row._id, count: row.count, amount: round2(row.amount) })),
      methods: methodRows.map((row) => ({ method: row._id, count: row.count, amount: round2(row.amount) })),
      topOwners: topOwnerRows,
    });
  })
);

module.exports = router;
