const crypto = require('node:crypto');
const express = require('express');
const WhatsAppWebhookEvent = require('../../models/WhatsAppWebhookEvent');
const { asyncHandler, ApiError } = require('../../utils/helpers');

const router = express.Router();
const DEFAULT_RETENTION_DAYS = 30;

function safeEqual(actual, expected) {
  const actualBuffer = Buffer.from(String(actual || ''));
  const expectedBuffer = Buffer.from(String(expected || ''));
  return (
    actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

function getRetentionDays() {
  const days = Number(process.env.WHATSAPP_WEBHOOK_RETENTION_DAYS || DEFAULT_RETENTION_DAYS);
  return Number.isInteger(days) && days > 0 ? days : DEFAULT_RETENTION_DAYS;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
    if (!verifyToken) throw new ApiError(503, 'WhatsApp webhook verification is not configured');

    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode !== 'subscribe' || !safeEqual(token, verifyToken) || typeof challenge !== 'string') {
      throw new ApiError(403, 'WhatsApp webhook verification failed');
    }

    res.status(200).type('text/plain').send(challenge);
  })
);

router.post(
  '/',
  express.raw({ type: 'application/json', limit: '1mb' }),
  asyncHandler(async (req, res) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (!appSecret) throw new ApiError(503, 'WhatsApp webhook signature verification is not configured');
    if (!Buffer.isBuffer(req.body)) throw new ApiError(400, 'Expected an application/json webhook payload');

    const signature = req.get('x-hub-signature-256') || '';
    const expectedSignature = `sha256=${crypto.createHmac('sha256', appSecret).update(req.body).digest('hex')}`;
    if (!safeEqual(signature, expectedSignature)) {
      throw new ApiError(401, 'WhatsApp webhook signature is invalid');
    }

    let payload;
    try {
      payload = JSON.parse(req.body.toString('utf8'));
    } catch {
      throw new ApiError(400, 'WhatsApp webhook payload is not valid JSON');
    }
    if (payload.object !== 'whatsapp_business_account' || !Array.isArray(payload.entry)) {
      throw new ApiError(400, 'Unsupported WhatsApp webhook payload');
    }

    const eventId = crypto.createHash('sha256').update(req.body).digest('hex');
    const expiresAt = new Date(Date.now() + getRetentionDays() * 24 * 60 * 60 * 1000);
    try {
      await WhatsAppWebhookEvent.create({
        eventId,
        object: payload.object,
        payload,
        expiresAt,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }

    res.sendStatus(200);
  })
);

module.exports = router;
