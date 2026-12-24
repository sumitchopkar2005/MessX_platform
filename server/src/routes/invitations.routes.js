const express = require('express');
const Invitation = require('../models/Invitation');
const Mess = require('../models/Mess');
const Plan = require('../models/Plan');
const User = require('../models/User');
const { protect, requireRole, signToken } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields, validatePassword } = require('../utils/helpers');
const { notify, notifyOwner } = require('../services/notify');
const { createMember } = require('../services/members');
const { presentUser } = require('../services/present');
const { ensureInvoice } = require('../services/billing');
const { currentCycleStart, monthKey } = require('../utils/dates');
const emailProvider = require('../services/providers/email');
const whatsappProvider = require('../services/providers/whatsapp');

const router = express.Router();
const ownerOnly = [protect, requireRole('owner')];

const inviteLink = (token) =>
  `${(process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '')}/invite/${token}`;

function invitationEmail(mess, name, token, expiresAt) {
  const link = inviteLink(token);
  const title = `You're invited to join ${mess.name} on MessX`;
  const body = `Hi ${name},\n\n${mess.name} has invited you to manage your mess membership on MessX.\n\nOn MessX you can see your monthly bill, pay online, apply for leave, view the food menu, track meal attendance and receive important updates.\n\nSet your password and activate your account using the button below. This invitation is valid until ${new Date(expiresAt).toDateString()}.`;
  return {
    subject: `Invitation to ${mess.name} on MessX`,
    html: emailProvider.renderEmail({ title, body, ctaLabel: 'Accept invitation', ctaUrl: link }),
    text: `${title}\n\n${body}\n\nAccept: ${link}`,
  };
}

function whatsappInvite(mess, name, token) {
  const link = inviteLink(token);
  return `Hi ${name}, you're invited to join *${mess.name}* on MessX.\n\nView your bills, pay online, apply for leave and see the food menu here:\n${link}`;
}

async function deliverInvitation(invitation, mess) {
  const emailContent = invitationEmail(mess, invitation.name, invitation.token, invitation.expiresAt);
  const [emailRes, whatsappRes] = await Promise.all([
    emailProvider.sendEmail({
      to: invitation.email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
    }),
    invitation.phone
      ? whatsappProvider.sendWhatsApp({
          to: invitation.phone,
          message: whatsappInvite(mess, invitation.name, invitation.token),
        })
      : Promise.resolve({ status: 'failed', error: 'No phone number' }),
  ]);
  invitation.delivery = {
    email: { status: emailRes.status, at: new Date(), error: emailRes.error },
    whatsapp: { status: whatsappRes.status, at: new Date(), error: whatsappRes.error },
  };
  await invitation.save();
  return invitation;
}

function presentInvitation(invitation) {
  const obj = invitation.toObject({ virtuals: true });
  obj.inviteUrl = inviteLink(invitation.token);
  const text = encodeURIComponent(
    `Hi ${invitation.name}, you're invited to join ${invitation.mess?.name || 'our mess'} on MessX. View bills, pay online and manage your membership: ${obj.inviteUrl}`
  );
  obj.whatsappShareUrl = `https://wa.me/${whatsappProvider.normalizePhone(invitation.phone) || ''}?text=${text}`;
  return obj;
}

router.get(
  '/',
  ownerOnly,
  asyncHandler(async (req, res) => {
    const invitations = await Invitation.find({ mess: req.user.mess })
      .populate('plan', 'name monthlyFee')
      .populate('mess', 'name')
      .sort('-createdAt')
      .limit(200);
    res.json({ invitations: invitations.map(presentInvitation) });
  })
);

router.post(
  '/',
  ownerOnly,
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['name', 'email']);
    const mess = await Mess.findById(req.user.mess);
    if (!mess) throw new ApiError(404, 'Mess not found');
    const email = String(req.body.email).toLowerCase().trim();
    if (await User.findOne({ email })) throw new ApiError(409, 'This person already has a MessX account');

    const pending = await Invitation.findOne({ mess: mess._id, email, status: 'pending' });
    if (pending) throw new ApiError(409, 'A pending invitation already exists for this email');

    const plan = req.body.plan
      ? await Plan.findOne({ _id: req.body.plan, mess: mess._id })
      : await Plan.findOne({ mess: mess._id, isDefault: true, isActive: true });
    if (req.body.plan && !plan) throw new ApiError(400, 'Selected plan was not found');

    const invitation = await Invitation.create({
      mess: mess._id,
      name: req.body.name,
      email,
      phone: req.body.phone || '',
      plan: plan?._id,
      joiningDate: req.body.joiningDate ? new Date(req.body.joiningDate) : new Date(),
      token: Invitation.newToken(),
      invitedBy: req.user._id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    await deliverInvitation(invitation, mess);
    invitation.mess = mess;
    res.status(201).json({ invitation: presentInvitation(invitation) });
  })
);

router.post(
  '/:id/resend',
  ownerOnly,
  asyncHandler(async (req, res) => {
    const invitation = await Invitation.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!invitation) throw new ApiError(404, 'Invitation not found');
    if (invitation.status === 'accepted')
      throw new ApiError(400, 'This invitation has already been accepted');
    const mess = await Mess.findById(req.user.mess);
    invitation.status = 'pending';
    invitation.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await invitation.save();
    await deliverInvitation(invitation, mess);
    invitation.mess = mess;
    res.json({ invitation: presentInvitation(invitation) });
  })
);

router.delete(
  '/:id',
  ownerOnly,
  asyncHandler(async (req, res) => {
    const invitation = await Invitation.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!invitation) throw new ApiError(404, 'Invitation not found');
    if (invitation.status === 'accepted') throw new ApiError(400, 'Accepted invitations cannot be revoked');
    invitation.status = 'revoked';
    await invitation.save();
    res.json({ message: 'Invitation revoked' });
  })
);

// --- Public invitation acceptance ---
router.get(
  '/token/:token',
  asyncHandler(async (req, res) => {
    const invitation = await Invitation.findOne({ token: req.params.token })
      .populate('mess', 'name address city logo')
      .populate('plan', 'name monthlyFee');
    if (!invitation) throw new ApiError(404, 'This invitation link is invalid');
    if (invitation.status === 'accepted')
      throw new ApiError(400, 'This invitation has already been used. Please sign in.');
    if (invitation.status !== 'pending' || invitation.expiresAt < new Date()) {
      if (invitation.status === 'pending') {
        invitation.status = 'expired';
        await invitation.save();
      }
      throw new ApiError(410, 'This invitation has expired. Ask your mess owner to send a new one.');
    }
    res.json({
      invitation: {
        name: invitation.name,
        email: invitation.email,
        phone: invitation.phone,
        joiningDate: invitation.joiningDate,
        expiresAt: invitation.expiresAt,
        mess: invitation.mess,
        plan: invitation.plan,
      },
    });
  })
);

router.post(
  '/token/:token/accept',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['password']);
    if (!validatePassword(req.body.password))
      throw new ApiError(400, 'Password must be between 10 and 128 characters');

    const invitation = await Invitation.findOne({ token: req.params.token }).populate('mess');
    if (!invitation) throw new ApiError(404, 'This invitation link is invalid');
    if (invitation.status === 'accepted')
      throw new ApiError(400, 'This invitation has already been used. Please sign in.');
    if (invitation.status !== 'pending' || invitation.expiresAt < new Date()) {
      throw new ApiError(410, 'This invitation has expired. Ask your mess owner to send a new one.');
    }

    const { member } = await createMember({
      mess: invitation.mess,
      name: req.body.name || invitation.name,
      email: invitation.email,
      phone: req.body.phone || invitation.phone,
      password: req.body.password,
      plan: invitation.plan,
      joiningDate: invitation.joiningDate,
    });

    invitation.status = 'accepted';
    invitation.acceptedAt = new Date();
    invitation.member = member._id;
    await invitation.save();

    try {
      const { invoice } = await ensureInvoice(member, monthKey(currentCycleStart(member.cycleStart)), {
        mess: invitation.mess,
        generatedBy: 'auto',
      });
      if (invoice) {
        await notify({
          user: member,
          messId: invitation.mess._id,
          type: 'payment_due',
          title: 'Your first mess invoice is ready',
          body: `Welcome ${member.name.split(' ')[0]}! Your ${invoice.month} mess bill is ${invitation.mess.currency === 'INR' ? '₹' : ''}${invoice.totalAmount}. You can pay it from the Payments tab.`,
          url: '/app/payments',
          channels: ['inapp', 'push', 'email'],
        });
      }
    } catch (err) {
      console.error('[invitation] invoice creation failed', { name: err.name || 'Error' });
    }

    await notify({
      user: member,
      messId: invitation.mess._id,
      type: 'welcome',
      title: `Welcome to ${invitation.mess.name}!`,
      body: 'Your MessX account is active. Explore your dashboard for bills, leave, menus and meal attendance.',
      url: '/app',
      channels: ['inapp', 'push', 'email'],
    });

    await notifyOwner(invitation.mess._id, {
      type: 'member_joined',
      title: `${member.name} accepted the invitation`,
      body: `${member.name} (${member.memberCode}) joined ${invitation.mess.name}. Their subscription is now active.`,
      url: '/owner/members',
      channels: ['inapp', 'email'],
    });

    res.status(201).json({ token: signToken(member), user: await presentUser(member) });
  })
);

module.exports = router;
