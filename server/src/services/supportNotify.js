const Mess = require('../models/Mess');
const { notify } = require('./notify');
const { notifyPlatformAdmins } = require('./platformNotify');

async function notifyAdminsOfTicket(ticket, owner) {
  const mess = ticket.mess ? await Mess.findById(ticket.mess).select('name') : null;
  return notifyPlatformAdmins({
    type: 'support_ticket',
    title: `New ${ticket.priority} priority ticket`,
    body: `${owner.name}${mess ? ` · ${mess.name}` : ''}: ${ticket.subject}`,
    url: '/admin/support',
    meta: { ticketId: ticket._id },
    channels: ['inapp', 'email'],
    emailSubject: `[Support] ${ticket.subject}`,
  });
}

async function notifyOwnerOfSupportReply(ticket, owner, reply, actorName) {
  return notify({
    user: owner,
    messId: ticket.mess,
    type: 'support_reply',
    title: `Support replied to “${ticket.subject}”`,
    body: `${actorName}: ${reply}`,
    url: '/owner/support',
    meta: { ticketId: ticket._id },
    channels: ['inapp', 'email'],
    emailSubject: `Re: ${ticket.subject}`,
  });
}

async function notifyOwnerOfSupportUpdate(ticket, owner, status, note = '') {
  return notify({
    user: owner,
    messId: ticket.mess,
    type: 'support_update',
    title: `Support ticket ${status.replace('_', ' ')}`,
    body: `Your ticket “${ticket.subject}” is now ${status.replace('_', ' ')}.${note ? ` ${note}` : ''}`,
    url: '/owner/support',
    meta: { ticketId: ticket._id },
    channels: ['inapp', 'email'],
    emailSubject: `Update on ${ticket.subject}`,
  });
}

module.exports = { notifyAdminsOfTicket, notifyOwnerOfSupportReply, notifyOwnerOfSupportUpdate };

