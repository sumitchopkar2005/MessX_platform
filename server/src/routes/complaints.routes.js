const express = require('express');
const Complaint = require('../models/Complaint');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields } = require('../utils/helpers');
const { notify, notifyOwner } = require('../services/notify');

const router = express.Router();
router.use(protect);

function canAccess(complaint, user) {
  if (user.role === 'owner') return String(complaint.mess) === String(user.mess);
  return String(complaint.member) === String(user._id);
}

router.post(
  '/',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'member') throw new ApiError(403, 'Only members can raise complaints');
    requireFields(req.body, ['subject', 'description']);
    const complaint = await Complaint.create({
      mess: req.user.mess,
      member: req.user._id,
      category: req.body.category || 'other',
      subject: req.body.subject,
      description: req.body.description,
      priority: req.body.priority || 'medium',
    });

    await notifyOwner(req.user.mess, {
      type: 'complaint_update',
      title: `New complaint: ${complaint.subject}`,
      body: `${req.user.name} raised a ${complaint.priority} priority complaint (${complaint.category.replace(/_/g, ' ')}).`,
      url: '/owner/complaints',
      meta: { complaintId: complaint._id },
      channels: ['inapp', 'push', 'email'],
    });
    await notify({
      user: req.user,
      messId: req.user.mess,
      type: 'complaint_update',
      title: 'Complaint received',
      body: 'Your complaint has been sent to the mess owner. You will be notified when it is updated.',
      url: '/app/complaints',
      meta: { complaintId: complaint._id },
      channels: ['inapp'],
    });
    res.status(201).json({ complaint });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = req.user.role === 'owner' ? { mess: req.user.mess } : { member: req.user._id };
    if (req.query.status) query.status = req.query.status;
    const complaints = await Complaint.find(query)
      .populate('member', 'name email phone memberCode avatar')
      .sort('-createdAt')
      .limit(300);
    res.json({ complaints });
  })
);

router.post(
  '/:id/messages',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['message']);
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint || !canAccess(complaint, req.user)) throw new ApiError(404, 'Complaint not found');

    complaint.messages.push({
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      message: req.body.message,
    });
    if (req.user.role === 'owner' && complaint.status === 'open') complaint.status = 'in_progress';
    await complaint.save();

    const member = await User.findById(complaint.member);
    if (req.user.role === 'owner') {
      await notify({
        user: member,
        messId: complaint.mess,
        type: 'complaint_update',
        title: `Update on your complaint: ${complaint.subject}`,
        body: req.body.message,
        url: '/app/complaints',
        meta: { complaintId: complaint._id },
        channels: ['inapp', 'push', 'email'],
      });
    } else {
      await notifyOwner(complaint.mess, {
        type: 'complaint_update',
        title: `New reply from ${req.user.name}`,
        body: req.body.message,
        url: '/owner/complaints',
        meta: { complaintId: complaint._id },
        channels: ['inapp', 'push'],
      });
    }
    res.json({ complaint });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'owner') throw new ApiError(403, 'Only the owner can change complaint status');
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint || !canAccess(complaint, req.user)) throw new ApiError(404, 'Complaint not found');
    const allowed = ['open', 'in_progress', 'resolved', 'closed'];
    if (!allowed.includes(req.body.status)) throw new ApiError(400, 'Invalid status');
    complaint.status = req.body.status;
    await complaint.save();

    const member = await User.findById(complaint.member);
    await notify({
      user: member,
      messId: complaint.mess,
      type: 'complaint_update',
      title: `Complaint ${req.body.status.replace('_', ' ')}`,
      body: `Your complaint "${complaint.subject}" is now ${req.body.status.replace('_', ' ')}.`,
      url: '/app/complaints',
      meta: { complaintId: complaint._id },
      channels: ['inapp', 'push', 'email'],
    });
    res.json({ complaint });
  })
);

module.exports = router;
