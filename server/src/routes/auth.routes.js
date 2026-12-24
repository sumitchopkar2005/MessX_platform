const express = require('express');
const Mess = require('../models/Mess');
const Plan = require('../models/Plan');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { protect, signToken } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields, validatePassword } = require('../utils/helpers');
const { notify } = require('../services/notify');
const { presentUser } = require('../services/present');
const { recordLogin } = require('../services/loginHistory');
const { assertTenantAccess } = require('../services/tenantStatus');
const { startTrialForOwner } = require('../services/platform');
const emailProvider = require('../services/providers/email');

const router = express.Router();

router.post(
  '/register-owner',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['name', 'email', 'password', 'messName']);
    const { name, email, password, phone = '', messName, address = '', city = '', monthlyFee } = req.body;
    if (!validatePassword(password))
      throw new ApiError(400, 'Password must be between 10 and 128 characters');

    const normalizedEmail = String(email).toLowerCase().trim();
    if (await User.findOne({ email: normalizedEmail })) {
      throw new ApiError(409, 'An account with this email already exists');
    }

    const owner = await User.create({
      name,
      email: normalizedEmail,
      phone,
      password,
      role: 'owner',
    });

    const mess = await Mess.create({
      name: messName.trim(),
      address,
      city,
      contactEmail: normalizedEmail,
      contactPhone: phone,
      currency: process.env.CURRENCY || 'INR',
      owner: owner._id,
    });

    owner.mess = mess._id;
    await owner.save({ validateBeforeSave: false });

    await Plan.create({
      mess: mess._id,
      name: 'Standard Mess',
      monthlyFee: Number(monthlyFee) > 0 ? Number(monthlyFee) : 3500,
      description: 'Full monthly mess subscription',
      isDefault: true,
      mealsIncluded: mess.settings.mealTypes,
    });

    await startTrialForOwner(owner, mess._id).catch((err) => {
      console.warn('[auth] could not create platform trial', { name: err.name || 'Error' });
    });

    await notify({
      user: owner,
      messId: mess._id,
      type: 'welcome',
      title: `Welcome to MessX, ${name.split(' ')[0]}!`,
      body: `Your mess "${mess.name}" is ready. Add your subscription plans, invite members and MessX will take care of billing, reminders and payments.`,
      url: '/owner',
      channels: ['inapp', 'email'],
      emailSubject: `Your mess "${mess.name}" is live on MessX`,
    });

    const token = signToken(owner);
    res.status(201).json({ token, user: await presentUser(owner) });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['email', 'password']);
    const submittedEmail = String(req.body.email).toLowerCase().trim();
    const user = await User.findOne({ email: submittedEmail }).select('+password');
    if (!user) {
      await recordLogin(req, { email: submittedEmail, success: false, reason: 'Unknown email' });
      throw new ApiError(401, 'Invalid email or password');
    }
    const ok = await user.comparePassword(req.body.password);
    if (!ok) {
      await recordLogin(req, { user, email: user.email, success: false, reason: 'Incorrect password' });
      throw new ApiError(401, 'Invalid email or password');
    }
    if (user.status !== 'active') {
      const reason =
        user.status === 'suspended'
          ? 'Account suspended'
          : user.status === 'pending'
            ? 'Account pending activation'
            : 'Account deactivated';
      await recordLogin(req, { user, email: user.email, success: false, reason });
      if (user.status === 'suspended')
        throw new ApiError(403, 'This account is suspended. Contact platform support.');
      if (user.status === 'pending') throw new ApiError(403, 'This account is pending activation by MessX.');
      throw new ApiError(403, 'This account has been deactivated. Contact your mess owner.');
    }

    try {
      await assertTenantAccess(user);
    } catch (err) {
      await recordLogin(req, { user, email: user.email, success: false, reason: err.message });
      throw err;
    }

    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });
    await recordLogin(req, { user, email: user.email, success: true, reason: '' });

    res.json({ token: signToken(user), user: await presentUser(user) });
  })
);

router.get(
  '/me',
  protect,
  asyncHandler(async (req, res) => {
    const unread = await Notification.countDocuments({ user: req.user._id, readAt: null });
    res.json({ user: await presentUser(req.user), unread });
  })
);

router.put(
  '/profile',
  protect,
  asyncHandler(async (req, res) => {
    const { name, phone, avatar } = req.body;
    const user = await User.findById(req.user._id);
    if (name) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (avatar !== undefined) user.avatar = avatar;
    await user.save();
    res.json({ user: await presentUser(user) });
  })
);

router.post(
  '/change-password',
  protect,
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['currentPassword', 'newPassword']);
    if (!validatePassword(req.body.newPassword))
      throw new ApiError(400, 'New password must be between 10 and 128 characters');
    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.comparePassword(req.body.currentPassword))) {
      throw new ApiError(400, 'Current password is incorrect');
    }
    user.password = req.body.newPassword;
    await user.save();
    res.json({ message: 'Password updated' });
  })
);

router.post(
  '/fcm-token',
  protect,
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['token']);
    const { token } = req.body;
    const user = await User.findById(req.user._id);
    const existing = user.fcmTokens.find((t) => t.token === token);
    if (existing) {
      existing.updatedAt = new Date();
    } else {
      user.fcmTokens.push({ token, platform: req.body.platform || 'web' });
    }
    await user.save({ validateBeforeSave: false });
    res.json({ message: 'Device registered for push notifications' });
  })
);

router.delete(
  '/fcm-token',
  protect,
  asyncHandler(async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $pull: { fcmTokens: { token: req.body.token } } });
    res.json({ message: 'Device unregistered' });
  })
);

router.get(
  '/channel-status',
  protect,
  asyncHandler(async (req, res) => {
    res.json({
      email: {
        configured: emailProvider.isEnabled(),
        from: process.env.MAIL_FROM || 'MessX <no-reply@messx.local>',
      },
      whatsapp: { configured: require('../services/providers/whatsapp').isEnabled() },
      push: { configured: require('../services/providers/push').isEnabled() },
    });
  })
);

module.exports = router;
