const express = require('express');
const mongoose = require('mongoose');
const SupportTicket = require('../../models/SupportTicket');
const User = require('../../models/User');
const { asyncHandler, ApiError } = require('../../utils/helpers');
const { markAudit } = require('../../services/adminAudit');
const { notifyOwnerOfSupportReply, notifyOwnerOfSupportUpdate } = require('../../services/supportNotify');

const router = express.Router();

function pageParams(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

router.get(
  '/support/agents',
  asyncHandler(async (req, res) => {
    const agents = await User.find({ role: 'superadmin', status: 'active' })
      .select('name email avatar')
      .sort({ name: 1 })
      .lean();
    res.json({ agents });
  })
);

router.get(
  '/support',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { status = 'all', priority = 'all', assignedTo = 'all', search = '' } = req.query;
    const clauses = [];
    if (status !== 'all') clauses.push({ status });
    if (priority !== 'all') clauses.push({ priority });
    if (assignedTo === 'unassigned') clauses.push({ assignedTo: null });
    else if (assignedTo !== 'all' && mongoose.isValidObjectId(assignedTo)) clauses.push({ assignedTo });
    if (search.trim()) {
      const re = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const ownerIds = await User.find({ role: 'owner', $or: [{ name: re }, { email: re }] })
        .select('_id')
        .limit(300)
        .lean();
      clauses.push({
        $or: [{ subject: re }, { description: re }, { owner: { $in: ownerIds.map((o) => o._id) } }],
      });
    }
    const query = clauses.length ? { $and: clauses } : {};

    const [total, items, summaryRows, unassigned] = await Promise.all([
      SupportTicket.countDocuments(query),
      SupportTicket.find(query)
        .populate('owner', 'name email phone')
        .populate('mess', 'name city')
        .populate('assignedTo', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      SupportTicket.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      SupportTicket.countDocuments({ assignedTo: null, status: { $in: ['open', 'in_progress', 'waiting'] } }),
    ]);

    res.json({
      items,
      summary: Object.fromEntries(summaryRows.map((row) => [row._id, row.count])),
      unassigned,
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.get(
  '/support/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid ticket id');
    const ticket = await SupportTicket.findById(req.params.id)
      .populate('owner', 'name email phone avatar')
      .populate('mess', 'name city status')
      .populate('assignedTo', 'name email avatar');
    if (!ticket) throw new ApiError(404, 'Ticket not found');
    const [agents, ownerTickets] = await Promise.all([
      User.find({ role: 'superadmin', status: 'active' }).select('name email avatar').lean(),
      SupportTicket.find({ owner: ticket.owner?._id })
        .sort({ createdAt: -1 })
        .limit(6)
        .select('subject status createdAt'),
    ]);
    res.json({ ticket, agents, ownerTickets });
  })
);

router.patch(
  '/support/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid ticket id');
    const ticket = await SupportTicket.findById(req.params.id).populate(
      'owner',
      'name email notificationPrefs fcmTokens'
    );
    if (!ticket) throw new ApiError(404, 'Ticket not found');
    const body = req.body;
    const previousStatus = ticket.status;

    if (body.status !== undefined) {
      if (!['open', 'in_progress', 'waiting', 'resolved', 'closed'].includes(body.status)) {
        throw new ApiError(400, 'Invalid ticket status');
      }
      ticket.status = body.status;
    }
    if (body.priority !== undefined) {
      if (!['low', 'medium', 'high', 'urgent'].includes(body.priority))
        throw new ApiError(400, 'Invalid priority');
      ticket.priority = body.priority;
    }
    if (body.assignedTo !== undefined) {
      if (!body.assignedTo) {
        ticket.assignedTo = null;
      } else {
        if (!mongoose.isValidObjectId(body.assignedTo)) throw new ApiError(400, 'Invalid assignee');
        const agent = await User.findOne({ _id: body.assignedTo, role: 'superadmin' });
        if (!agent) throw new ApiError(404, 'SuperAdmin agent not found');
        ticket.assignedTo = agent._id;
      }
    }
    if (body.resolutionNote !== undefined) ticket.resolutionNote = String(body.resolutionNote).slice(0, 2000);
    if (ticket.status === 'resolved' && !ticket.resolutionNote) {
      ticket.resolutionNote = 'Resolved by MessX support';
    }
    await ticket.save();

    if (ticket.owner && (body.status !== undefined || body.priority !== undefined)) {
      await notifyOwnerOfSupportUpdate(
        ticket,
        ticket.owner,
        ticket.status,
        body.priority ? `Priority is now ${ticket.priority}.` : ''
      ).catch(() => {});
    }

    markAudit(res, {
      action: 'support_ticket.update',
      targetType: 'SupportTicket',
      targetId: ticket._id,
      metadata: {
        subject: ticket.subject,
        fromStatus: previousStatus,
        status: ticket.status,
        priority: ticket.priority,
        assignedTo: ticket.assignedTo,
      },
    });

    const fresh = await SupportTicket.findById(ticket._id)
      .populate('owner', 'name email phone')
      .populate('mess', 'name city')
      .populate('assignedTo', 'name email');
    res.json({ ticket: fresh, message: 'Ticket updated' });
  })
);

router.post(
  '/support/:id/messages',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid ticket id');
    const message = String(req.body.message || '').trim();
    if (!message) throw new ApiError(400, 'Reply message is required');
    const ticket = await SupportTicket.findById(req.params.id).populate(
      'owner',
      'name email notificationPrefs fcmTokens'
    );
    if (!ticket) throw new ApiError(404, 'Ticket not found');

    ticket.messages.push({
      author: req.user._id,
      authorName: req.user.name,
      authorRole: 'superadmin',
      message,
      at: new Date(),
    });
    ticket.lastReplyAt = new Date();
    ticket.status = 'in_progress';
    if (!ticket.assignedTo) ticket.assignedTo = req.user._id;
    await ticket.save();

    if (ticket.owner) {
      await notifyOwnerOfSupportReply(ticket, ticket.owner, message, req.user.name).catch(() => {});
    }

    markAudit(res, {
      action: 'support_ticket.reply',
      targetType: 'SupportTicket',
      targetId: ticket._id,
      metadata: { subject: ticket.subject, message },
    });

    const fresh = await SupportTicket.findById(ticket._id)
      .populate('owner', 'name email phone')
      .populate('mess', 'name city')
      .populate('assignedTo', 'name email');
    res.json({ ticket: fresh, message: 'Reply sent' });
  })
);

module.exports = router;
