const express = require('express');
const PlatformSetting = require('../../models/PlatformSetting');
const { asyncHandler, ApiError } = require('../../utils/helpers');
const { markAudit } = require('../../services/adminAudit');
const { clearMaintenanceCache } = require('../../services/tenantStatus');
const emailProvider = require('../../services/providers/email');
const whatsappProvider = require('../../services/providers/whatsapp');
const pushProvider = require('../../services/providers/push');

const router = express.Router();

function assignStrings(target, source = {}, keys = []) {
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null) target[key] = String(source[key]).slice(0, 1000);
  }
}

function channelStatus(settings) {
  return {
    email: {
      configured: emailProvider.isEnabled(),
      from: process.env.MAIL_FROM || 'MessX <no-reply@messx.local>',
    },
    whatsapp: { configured: whatsappProvider.isEnabled() },
    push: { configured: pushProvider.isEnabled() },
    gateway: {
      provider: settings.billing?.gateway || 'manual',
      configured:
        (settings.billing?.gateway || 'manual') === 'manual'
          ? true
          : settings.billing?.gateway === 'razorpay'
            ? Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
            : settings.billing?.gateway === 'stripe'
              ? Boolean(process.env.STRIPE_SECRET_KEY)
              : false,
    },
  };
}

router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const settings = await PlatformSetting.get();
    res.json({ settings, channels: channelStatus(settings) });
  })
);

router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const settings = await PlatformSetting.get();
    const body = req.body || {};

    if (body.brand) {
      assignStrings(settings.brand, body.brand, [
        'name',
        'tagline',
        'supportEmail',
        'supportPhone',
        'logo',
        'primaryColor',
      ]);
      if (!String(settings.brand.name || '').trim()) throw new ApiError(400, 'Brand name is required');
      if (settings.brand.supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.brand.supportEmail)) {
        throw new ApiError(400, 'Support email is invalid');
      }
    }

    if (body.billing) {
      const billing = body.billing;
      if (billing.currency !== undefined)
        settings.billing.currency = String(billing.currency).toUpperCase().slice(0, 3);
      if (billing.gateway !== undefined) {
        if (!['manual', 'razorpay', 'stripe', 'other'].includes(billing.gateway)) {
          throw new ApiError(400, 'Invalid payment gateway');
        }
        settings.billing.gateway = billing.gateway;
      }
      if (billing.gatewayEnabled !== undefined)
        settings.billing.gatewayEnabled = Boolean(billing.gatewayEnabled);
      if (billing.testMode !== undefined) settings.billing.testMode = Boolean(billing.testMode);
      if (billing.publicKey !== undefined)
        settings.billing.publicKey = String(billing.publicKey).slice(0, 500);
      if (billing.invoicePrefix !== undefined) {
        settings.billing.invoicePrefix =
          String(billing.invoicePrefix || 'PLT')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 8) || 'PLT';
      }
      if (billing.graceDays !== undefined)
        settings.billing.graceDays = Math.min(90, Math.max(0, Number(billing.graceDays) || 0));
      if (billing.defaultTrialDays !== undefined) {
        settings.billing.defaultTrialDays = Math.min(365, Math.max(0, Number(billing.defaultTrialDays) || 0));
      }
      if (billing.renewalReminderDays !== undefined) {
        settings.billing.renewalReminderDays = Math.min(
          60,
          Math.max(1, Number(billing.renewalReminderDays) || 7)
        );
      }
    }

    if (body.communication) {
      assignStrings(settings.communication, body.communication, [
        'fromName',
        'replyTo',
        'whatsappSender',
        'defaultCountry',
      ]);
    }

    if (body.policies) {
      assignStrings(settings.policies, body.policies, ['termsUrl', 'privacyUrl', 'refundPolicy']);
      if (body.policies.memberDataRetentionDays !== undefined) {
        settings.policies.memberDataRetentionDays = Math.max(
          0,
          Number(body.policies.memberDataRetentionDays) || 0
        );
      }
    }

    if (body.maintenance) {
      if (body.maintenance.enabled !== undefined)
        settings.maintenance.enabled = Boolean(body.maintenance.enabled);
      if (body.maintenance.message !== undefined) {
        settings.maintenance.message = String(body.maintenance.message).slice(0, 500);
      }
    }

    await settings.save();
    clearMaintenanceCache();

    markAudit(res, {
      action: 'platform_settings.update',
      targetType: 'PlatformSetting',
      targetId: settings._id,
      metadata: {
        sections: Object.keys(body),
        maintenanceEnabled: settings.maintenance.enabled,
        gateway: settings.billing.gateway,
      },
    });
    res.json({ settings, channels: channelStatus(settings), message: 'Platform settings saved' });
  })
);

router.post(
  '/settings/test-email',
  asyncHandler(async (req, res) => {
    const settings = await PlatformSetting.get();
    const html = emailProvider.renderEmail({
      title: 'MessX email test',
      body: `This test confirms the platform email configuration from ${settings.brand.name}.`,
      ctaLabel: 'Open platform',
      ctaUrl: process.env.CLIENT_URL || 'http://localhost:5173',
    });
    const result = await emailProvider.sendEmail({
      to: req.body.to || req.user.email,
      subject: 'MessX platform email test',
      html,
      text: 'This test confirms the MessX platform email configuration.',
    });
    markAudit(res, {
      action: 'platform_settings.test_email',
      targetType: 'PlatformSetting',
      targetId: settings._id,
      metadata: { to: req.body.to || req.user.email, status: result.status },
    });
    res.json({
      status: result.status,
      configured: emailProvider.isEnabled(),
      message:
        result.status === 'sent'
          ? 'Test email sent'
          : `SMTP is not configured. Provider result: ${result.status}${result.error ? ` (${result.error})` : ''}`,
    });
  })
);

router.post(
  '/settings/test-whatsapp',
  asyncHandler(async (req, res) => {
    const to = String(req.body.to || req.user.phone || '').trim();
    if (!to) throw new ApiError(400, 'Add a phone number to send a WhatsApp test');
    const settings = await PlatformSetting.get();
    const result = await whatsappProvider.sendWhatsApp({
      to,
      message: `MessX WhatsApp test from ${settings.brand.name}. Configuration is reachable.`,
    });
    markAudit(res, {
      action: 'platform_settings.test_whatsapp',
      targetType: 'PlatformSetting',
      targetId: settings._id,
      metadata: { to, status: result.status },
    });
    res.json({
      status: result.status,
      configured: whatsappProvider.isEnabled(),
      message:
        result.status === 'sent'
          ? 'WhatsApp test sent'
          : `WhatsApp provider is not configured. Provider result: ${result.status}${result.error ? ` (${result.error})` : ''}`,
    });
  })
);

module.exports = router;
