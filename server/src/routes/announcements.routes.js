const express = require('express');
const Announcement = require('../models/Announcement');
const User = require('../models/User');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields } = require('../utils/helpers');
const { notifyMany } = require('../services/notify');

const router = express.Router();
router.use(protect);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const announcements = await Announcement.find({ mess: req.user.mess })
      .sort('-pinned -createdAt')
      .limit(200);
    res.json({ announcements });
  })
);

router.post(
  '/',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['title', 'body']);
    const announcement = await Announcement.create({
      mess: req.user.mess,
      title: req.body.title,
      body: req.body.body,
      priority: req.body.priority || 'normal',
      pinned: Boolean(req.body.pinned),
      createdBy: req.user._id,
    });

    const members = await User.find({ mess: req.user.mess, role: 'member', status: 'active' });
    if (members.length) {
      await notifyMany(members, {
        messId: req.user.mess,
        type: 'announcement',
        title: announcement.title,
        body: announcement.body,
        url: '/app/notifications',
        meta: { announcementId: announcement._id, priority: announcement.priority },
        channels: ['inapp', 'push', 'email'],
        emailSubject: `${announcement.priority === 'urgent' ? '[Urgent] ' : ''}${announcement.title}`,
      });
    }
    res.status(201).json({ announcement, notified: members.length });
  })
);

router.put(
  '/:id',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const announcement = await Announcement.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!announcement) throw new ApiError(404, 'Announcement not found');
    ['title', 'body', 'priority'].forEach((field) => {
      if (req.body[field] !== undefined) announcement[field] = req.body[field];
    });
    if (req.body.pinned !== undefined) announcement.pinned = Boolean(req.body.pinned);
    await announcement.save();
    res.json({ announcement });
  })
);

router.delete(
  '/:id',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const announcement = await Announcement.findOneAndDelete({ _id: req.params.id, mess: req.user.mess });
    if (!announcement) throw new ApiError(404, 'Announcement not found');
    res.json({ message: 'Announcement deleted' });
  })
);

module.exports = router;
