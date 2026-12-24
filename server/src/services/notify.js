const Notification = require('../models/Notification');
const User = require('../models/User');
const Mess = require('../models/Mess');
const emailProvider = require('./providers/email');
const whatsappProvider = require('./providers/whatsapp');
const pushProvider = require('./providers/push');
const { emitToUser } = require('../lib/io');

const DEFAULT_PREFS = { inapp: true, email: true, whatsapp: true, push: true };

function clientUrl(path = '') {
  const base = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
  if (!path) return base;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function resolveChannelState(channel, allowed, recipient, requested, reason) {
  if (!requested) return { status: 'skipped', error: 'Not requested for this event' };
  if (!allowed) return { status: 'skipped', error: 'Disabled in member preferences' };
  if (reason) return { status: 'skipped', error: reason };
  return { status: 'pending' };
}

/**
 * Create a notification and fan it out over in-app, push, email and WhatsApp.
 * Provider failures never break the calling workflow; they are recorded per channel.
 */
async function notify(options) {
  const {
    user,
    messId,
    type,
    title,
    body = '',
    url = '',
    meta = {},
    campaign = null,
    channels = ['inapp', 'push', 'email', 'whatsapp'],
    emailSubject,
    emailBody,
    whatsappText,
  } = options;

  const recipient =
    user && user.notificationPrefs !== undefined ? user : await User.findById(user?._id || user);
  if (!recipient) return null;

  const prefs = {
    ...DEFAULT_PREFS,
    ...(recipient.notificationPrefs?.toObject?.() || recipient.notificationPrefs || {}),
  };
  const requested = new Set(channels);
  const canEmail = Boolean(recipient.email);
  const canWhatsapp = Boolean(recipient.phone);
  const canPush = (recipient.fcmTokens || []).length > 0;

  const notification = await Notification.create({
    mess: messId || recipient.mess,
    user: recipient._id,
    type,
    title,
    body,
    url,
    meta,
    campaign,
    channels: {
      inapp: resolveChannelState('inapp', prefs.inapp, recipient, requested.has('inapp')),
      push: resolveChannelState(
        'push',
        prefs.push,
        recipient,
        requested.has('push'),
        canPush ? null : 'No device registered'
      ),
      email: resolveChannelState(
        'email',
        prefs.email,
        recipient,
        requested.has('email'),
        canEmail ? null : 'No email address'
      ),
      whatsapp: resolveChannelState(
        'whatsapp',
        prefs.whatsapp,
        recipient,
        requested.has('whatsapp'),
        canWhatsapp ? null : 'No phone number'
      ),
    },
  });

  const payload = {
    _id: notification._id,
    type,
    title,
    body,
    url,
    createdAt: notification.createdAt,
    readAt: null,
  };
  emitToUser(recipient._id, 'notification:new', payload);

  const updates = {};
  if (notification.channels.inapp.status === 'pending') {
    updates['channels.inapp'] = { status: 'sent', at: new Date() };
  }

  const jobs = [];

  if (notification.channels.push.status === 'pending') {
    jobs.push(
      pushProvider
        .sendPush({
          tokens: (recipient.fcmTokens || []).map((t) => t.token),
          title,
          body,
          url: clientUrl(url),
          data: { type, ...meta },
        })
        .then((res) => {
          updates['channels.push'] = { status: res.status, at: new Date(), error: res.error };
          if (res.invalidTokens?.length) {
            User.updateOne(
              { _id: recipient._id },
              { $pull: { fcmTokens: { token: { $in: res.invalidTokens } } } }
            ).catch(() => {});
          }
        })
    );
  }

  if (notification.channels.email.status === 'pending') {
    const html = emailProvider.renderEmail({
      title,
      body: emailBody || body,
      ctaLabel: 'Open MessX',
      ctaUrl: clientUrl(url),
    });
    jobs.push(
      emailProvider
        .sendEmail({
          to: recipient.email,
          subject: emailSubject || title,
          html,
          text: `${title}\n\n${body}\n\n${clientUrl(url)}`,
        })
        .then((res) => {
          updates['channels.email'] = { status: res.status, at: new Date(), error: res.error };
        })
    );
  }

  if (notification.channels.whatsapp.status === 'pending') {
    jobs.push(
      whatsappProvider
        .sendWhatsApp({
          to: recipient.phone,
          message: whatsappText || `${title}\n\n${body}\n\nOpen MessX: ${clientUrl(url)}`,
        })
        .then((res) => {
          updates['channels.whatsapp'] = { status: res.status, at: new Date(), error: res.error };
        })
    );
  }

  if (jobs.length) {
    await Promise.allSettled(jobs);
    await Notification.updateOne({ _id: notification._id }, { $set: updates });
    Object.assign(notification.channels, {
      inapp: updates['channels.inapp'] || notification.channels.inapp,
      ...Object.fromEntries(
        ['push', 'email', 'whatsapp']
          .filter((c) => updates[`channels.${c}`])
          .map((c) => [c, updates[`channels.${c}`]])
      ),
    });
  } else if (updates['channels.inapp']) {
    await Notification.updateOne({ _id: notification._id }, { $set: updates });
  }

  return notification;
}

async function notifyOwner(messId, payload) {
  const mess = await Mess.findById(messId).select('owner name');
  if (!mess) return null;
  return notify({ ...payload, user: mess.owner, messId });
}

async function notifyMany(users, payload) {
  const results = await Promise.allSettled(users.map((u) => notify({ ...payload, user: u })));
  return results;
}

module.exports = { notify, notifyOwner, notifyMany, clientUrl };
