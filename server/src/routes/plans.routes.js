const express = require('express');
const Plan = require('../models/Plan');
const User = require('../models/User');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields } = require('../utils/helpers');

const router = express.Router();
router.use(protect, requireRole('owner'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const plans = await Plan.find({ mess: req.user.mess }).sort('-isActive monthlyFee');
    const counts = await User.aggregate([
      { $match: { mess: req.user.mess, role: 'member', plan: { $ne: null } } },
      { $group: { _id: '$plan', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
    res.json({ plans: plans.map((p) => ({ ...p.toObject(), memberCount: countMap[String(p._id)] || 0 })) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['name', 'monthlyFee']);
    const monthlyFee = Number(req.body.monthlyFee);
    if (!(monthlyFee >= 0)) throw new ApiError(400, 'Monthly fee must be a positive number');

    const planCount = await Plan.countDocuments({ mess: req.user.mess });
    if (req.body.isDefault) {
      await Plan.updateMany({ mess: req.user.mess }, { $set: { isDefault: false } });
    }
    const plan = await Plan.create({
      mess: req.user.mess,
      name: req.body.name,
      monthlyFee,
      description: req.body.description || '',
      mealsIncluded: req.body.mealsIncluded || ['breakfast', 'lunch', 'dinner'],
      isDefault: Boolean(req.body.isDefault) || planCount === 0,
      isActive: true,
    });
    res.status(201).json({ plan });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const plan = await Plan.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!plan) throw new ApiError(404, 'Plan not found');

    if (req.body.isDefault) {
      await Plan.updateMany({ mess: req.user.mess }, { $set: { isDefault: false } });
    }
    ['name', 'description'].forEach((field) => {
      if (req.body[field] !== undefined) plan[field] = req.body[field];
    });
    if (req.body.monthlyFee !== undefined) {
      const fee = Number(req.body.monthlyFee);
      if (!(fee >= 0)) throw new ApiError(400, 'Monthly fee must be a positive number');
      plan.monthlyFee = fee;
    }
    if (req.body.mealsIncluded) plan.mealsIncluded = req.body.mealsIncluded;
    if (req.body.isActive !== undefined) plan.isActive = Boolean(req.body.isActive);
    if (req.body.isDefault !== undefined) plan.isDefault = Boolean(req.body.isDefault);
    await plan.save();
    res.json({ plan });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const plan = await Plan.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!plan) throw new ApiError(404, 'Plan not found');
    const assigned = await User.countDocuments({ mess: req.user.mess, plan: plan._id });
    if (assigned > 0) {
      plan.isActive = false;
      plan.isDefault = false;
      await plan.save();
      return res.json({ plan, message: `Plan deactivated — ${assigned} member(s) still use it` });
    }
    await plan.deleteOne();
    return res.json({ message: 'Plan deleted' });
  })
);

module.exports = router;
