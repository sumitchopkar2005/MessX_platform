const express = require('express');
const mongoose = require('mongoose');
const Leave = require('../models/Leave');
const User = require('../models/User');
const Mess = require('../models/Mess');
const Plan = require('../models/Plan');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields } = require('../utils/helpers');
const { notify, notifyOwner } = require('../services/notify');
const { applyLeaveAdjustment, leaveAdjustmentFor } = require('../services/billing');
const { startOfDay, daysBetween } = require('../utils/dates');

const router = express.Router();
router.use(protect);

router.post(
  '/',
  requireRole('member'),
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['startDate', 'endDate', 'reason']);
    const start = startOfDay(req.body.startDate);
    const end = startOfDay(req.body.endDate);
    if (end < start) throw new ApiError(400, 'End date cannot be before the start date');
    if (start < startOfDay(new Date())) throw new ApiError(400, 'Leave start date cannot be in the past');

    const days = daysBetween(start, end) + 1;
    const mess = await Mess.findById(req.user.mess);
    const noticeDays = mess?.settings?.leavePolicy?.minNoticeDays || 0;
    if (noticeDays > 0 && daysBetween(startOfDay(new Date()), start) < noticeDays) {
      throw new ApiError(
        400,
        `Leave must be applied at least ${noticeDays} day(s) in advance as per mess policy`
      );
    }

    const overlap = await Leave.findOne({
      member: req.user._id,
      status: { $in: ['pending', 'approved'] },
      startDate: { $lte: end },
      endDate: { $gte: start },
    });
    if (overlap) throw new ApiError(409, 'You already have a leave request covering these dates');

    const plan = req.user.plan ? await Plan.findById(req.user.plan) : null;
    const adjustment = leaveAdjustmentFor(mess, plan?.monthlyFee || 0, days);

    const leave = await Leave.create({
      mess: req.user.mess,
      member: req.user._id,
      startDate: start,
      endDate: end,
      days,
      reason: req.body.reason,
      adjustmentAmount: adjustment,
    });

    await notifyOwner(req.user.mess, {
      type: 'leave_requested',
      title: `Leave request from ${req.user.name}`,
      body: `${req.user.name} requested ${days} day(s) leave from ${start.toDateString()} to ${end.toDateString()}. Reason: ${req.body.reason}`,
      url: '/owner/leaves',
      meta: { leaveId: leave._id },
      channels: ['inapp', 'push', 'email'],
    });

    await notify({
      user: req.user,
      messId: req.user.mess,
      type: 'leave_requested',
      title: 'Leave request submitted',
      body: `Your leave from ${start.toDateString()} to ${end.toDateString()} is pending owner approval.`,
      url: '/app/leave',
      meta: { leaveId: leave._id },
      channels: ['inapp'],
    });

    res.status(201).json({ leave });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = req.user.role === 'owner' ? { mess: req.user.mess } : { member: req.user._id };
    if (req.query.status) query.status = req.query.status;
    const leaves = await Leave.find(query)
      .populate('member', 'name email phone memberCode plan')
      .sort('-createdAt')
      .limit(300);
    res.json({ leaves });
  })
);

router.post(
  '/:id/review',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const { action, note = '' } = req.body;
    if (!['approve', 'reject'].includes(action)) throw new ApiError(400, 'Action must be approve or reject');

    const leave = await Leave.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!leave) throw new ApiError(404, 'Leave request not found');
    if (leave.status !== 'pending') throw new ApiError(400, 'This leave request has already been reviewed');

    const member = await User.findOne({ _id: leave.member, mess: req.user.mess, role: 'member' });
    const mess = await Mess.findById(req.user.mess);
    if (!member || !mess) throw new ApiError(404, 'Leave request owner or mess not found');

    if (action === 'reject') {
      leave.status = 'rejected';
      leave.adminNote = note;
      leave.reviewedBy = req.user._id;
      leave.reviewedAt = new Date();
      await leave.save();
      await notify({
        user: member,
        messId: req.user.mess,
        type: 'leave_rejected',
        title: 'Leave request declined',
        body: `Your leave request for ${leave.startDate.toDateString()} – ${leave.endDate.toDateString()} was declined.${
          note ? ` Note: ${note}` : ''
        }`,
        url: '/app/leave',
        meta: { leaveId: leave._id },
        channels: ['inapp', 'push', 'email', 'whatsapp'],
      });
      return res.json({ leave });
    }

    const session = await mongoose.startSession();
    let appliedInfo = '';
    let alreadyApproved = false;
    try {
      await session.withTransaction(async () => {
        const currentLeave = await Leave.findOne({
          _id: req.params.id,
          mess: req.user.mess,
          status: 'pending',
        }).session(session);
        if (!currentLeave) {
          const approvedLeave = await Leave.findOne({
            _id: req.params.id,
            mess: req.user.mess,
            status: 'approved',
          }).session(session);
          if (!approvedLeave) throw new ApiError(409, 'This leave request has already been reviewed');
          alreadyApproved = true;
          leave.status = approvedLeave.status;
          leave.adjustmentAmount = approvedLeave.adjustmentAmount;
          leave.adjustmentApplied = approvedLeave.adjustmentApplied;
          leave.adjustmentNote = approvedLeave.adjustmentNote;
          leave.adminNote = approvedLeave.adminNote;
          return;
        }
        const currentMember = await User.findOne({
          _id: currentLeave.member,
          mess: req.user.mess,
          role: 'member',
        }).session(session);
        if (!currentMember) throw new ApiError(404, 'Leave request owner not found');
        const currentMess = await Mess.findById(req.user.mess).session(session);
        if (!currentMess) throw new ApiError(404, 'Mess not found');
        const plan = currentMember.plan ? await Plan.findById(currentMember.plan).session(session) : null;
        currentLeave.status = 'approved';
        currentLeave.adminNote = note;
        currentLeave.reviewedBy = req.user._id;
        currentLeave.reviewedAt = new Date();
        currentLeave.adjustmentAmount = leaveAdjustmentFor(
          currentMess,
          plan?.monthlyFee || 0,
          currentLeave.days
        );
        await currentLeave.save({ session });
        const result = await applyLeaveAdjustment(currentLeave, { session });
        if (result.applied)
          appliedInfo = ` A billing adjustment of ${currentLeave.adjustmentAmount} was applied.`;
        else if (result.deferred)
          appliedInfo = ` A billing adjustment of ${currentLeave.adjustmentAmount} will be applied on this month's invoice.`;
        leave.status = currentLeave.status;
        leave.adjustmentAmount = currentLeave.adjustmentAmount;
        leave.adjustmentApplied = currentLeave.adjustmentApplied;
        leave.adjustmentNote = currentLeave.adjustmentNote;
        leave.adminNote = currentLeave.adminNote;
      });
    } finally {
      await session.endSession();
    }

    if (!alreadyApproved)
      await notify({
        user: member,
        messId: req.user.mess,
        type: 'leave_approved',
        title: 'Leave approved',
        body: `Your leave from ${leave.startDate.toDateString()} to ${leave.endDate.toDateString()} was approved.${appliedInfo}${
          note ? ` Note: ${note}` : ''
        }`,
        url: '/app/leave',
        meta: { leaveId: leave._id },
        channels: ['inapp', 'push', 'email', 'whatsapp'],
      });

    res.json({ leave });
  })
);

module.exports = router;
