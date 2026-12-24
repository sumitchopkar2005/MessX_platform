const express = require('express');
const mongoose = require('mongoose');
const SupportTicket = require('../models/SupportTicket');
const { ownerOnly } = require('../middleware/auth');
const { asyncHandler, ApiError } = require('../utils/helpers');
const { notifyAdminsOfTicket } = require('../services/supportNotify');
const { notifyPlatformAdmins } = require('../services/platformNotify');

const router = express.Router();

router.use(ownerOnly);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const tickets = await SupportTicket.find({ owner: req.user._id })
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 })
      .limit(100);
    const open = tickets.filter((t) => ['open', 'in_progress', 'waiting'].includes(t.status)).length;
    res.json({
      items: tickets,
      summary: {
        total: tickets.length,
        open,
        resolved: tickets.filter((t) => ['resolved', 'closed'].includes(t.status)).length,
      },
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid ticket id');
    const ticket = await SupportTicket.findOne({ _id: req.params.id, owner: req.user._id }).populate(
      'assignedTo',
      'name email'
    );
    if (!ticket) throw new ApiError(404, 'Ticket not found');
    res.json({ ticket });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { subject, description, category = 'other', priority = 'medium' } = req.body;
    if (!String(subject || '').trim() || !String(description || '').trim()) {
      throw new ApiError(400, 'Subject and description are required');
    }
    if (!['billing', 'technical', 'account', 'feature', 'other'].includes(category)) {
      throw new ApiError(400, 'Invalid category');
    }
    if (!['low', 'medium', 'high', 'urgent'].includes(priority)) throw new ApiError(400, 'Invalid priority');

    const ticket = await SupportTicket.create({
      owner: req.user._id,
      mess: req.user.mess,
      subject: String(subject).trim(),
      description: String(description).trim(),
      category,
      priority,
      status: 'open',
      messages: [
        {
          author: req.user._id,
          authorName: req.user.name,
          authorRole: 'owner',
          message: String(description).trim(),
          at: new Date(),
        },
      ],
      lastReplyAt: new Date(),
    });

    await notifyAdminsOfTicket(ticket, req.user).catch((err) =>
      console.warn('[support] admin notification failed', { name: err.name || 'Error' })
    );
    res.status(201).json({ ticket, message: 'Ticket submitted to MessX support' });
  })
);

router.post(
  '/:id/messages',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid ticket id');
    const message = String(req.body.message || '').trim();
    if (!message) throw new ApiError(400, 'Message is required');
    const ticket = await SupportTicket.findOne({ _id: req.params.id, owner: req.user._id });
    if (!ticket) throw new ApiError(404, 'Ticket not found');
    if (ticket.status === 'closed')
      throw new ApiError(400, 'This ticket is closed. Create a new ticket for further help.');

    ticket.messages.push({
      author: req.user._id,
      authorName: req.user.name,
      authorRole: 'owner',
      message,
      at: new Date(),
    });
    ticket.lastReplyAt = new Date();
    ticket.status = 'open';
    await ticket.save();

    await notifyPlatformAdmins({
      type: 'support_ticket_reply',
      title: `Owner replied to “${ticket.subject}”`,
      body: `${req.user.name}: ${message}`,
      url: '/admin/support',
      meta: { ticketId: ticket._id },
      channels: ['inapp', 'email'],
      emailSubject: `Re: ${ticket.subject}`,
    }).catch(() => {});

    res.json({ ticket, message: 'Reply sent to MessX support' });
  })
);

router.patch(
  '/:id/close',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid ticket id');
    const ticket = await SupportTicket.findOne({ _id: req.params.id, owner: req.user._id });
    if (!ticket) throw new ApiError(404, 'Ticket not found');
    if (ticket.status === 'closed') return res.json({ ticket, message: 'Ticket already closed' });
    ticket.status = 'closed';
    ticket.resolutionNote = ticket.resolutionNote || 'Closed by owner';
    await ticket.save();
    res.json({ ticket, message: 'Ticket closed' });
  })
);

module.exports = router;
