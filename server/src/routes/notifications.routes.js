const express = require('express');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { asyncHandler, ApiError } = require('../utils/helpers');
const { notify } = require('../services/notify');

const router = express.Router();
router.use(protect);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = { user: req.user._id };
    if (req.query.filter === 'unread') query.readAt = null;
    if (req.query.type) query.type = req.query.type;
    const notifications = await Notification.find(query).sort('-createdAt').limit(200);
    res.json({ notifications });
  })
);

router.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    const count = await Notification.countDocuments({ user: req.user._id, readAt: null });
    res.json({ count });
  })
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: { readAt: new Date(), 'channels.inapp.status': 'sent' } },
      { returnDocument: 'after' }
    );
    if (!notification) throw new ApiError(404, 'Notification not found');
    res.json({ notification });
  })
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ user: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
    res.json({ message: 'All notifications marked as read' });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!notification) throw new ApiError(404, 'Notification not found');
    res.json({ message: 'Notification deleted' });
  })
);

router.get(
  '/preferences',
  asyncHandler(async (req, res) => {
    res.json({
      preferences: {
        inapp: true,
        email: true,
        whatsapp: true,
        push: true,
        ...(req.user.notificationPrefs?.toObject?.() || req.user.notificationPrefs || {}),
      },
    });
  })
);

router.put(
  '/preferences',
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id);
    const next = { ...(user.notificationPrefs?.toObject?.() || {}) };
    ['inapp', 'email', 'whatsapp', 'push'].forEach((channel) => {
      if (req.body[channel] !== undefined) next[channel] = Boolean(req.body[channel]);
    });
    user.notificationPrefs = next;
    await user.save();
    res.json({ preferences: user.notificationPrefs });
  })
);

router.post(
  '/test',
  asyncHandler(async (req, res) => {
    const requested =
      Array.isArray(req.body.channels) && req.body.channels.length
        ? req.body.channels.filter((c) => ['inapp', 'email', 'whatsapp', 'push'].includes(c))
        : ['inapp', 'push', 'email', 'whatsapp'];
    const notification = await notify({
      user: req.user,
      messId: req.user.mess,
      type: 'test',
      title: 'MessX test notification',
      body: 'This is a test notification from your MessX settings. If you can read this, the channel is working.',
      url: req.user.role === 'owner' ? '/owner/notifications' : '/app/notifications',
      channels: requested,
      emailSubject: 'MessX test notification',
    });
    res.json({ notification });
  })
);

module.exports = router;
