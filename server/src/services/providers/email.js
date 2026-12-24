const nodemailer = require('nodemailer');
const { escapeHtml } = require('../../utils/helpers');

let transporter = null;
let mode = null;

function isEnabled() {
  return Boolean(process.env.SMTP_HOST);
}

function getTransport() {
  if (transporter) return transporter;
  if (isEnabled()) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE) === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    mode = 'smtp';
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
    mode = 'simulated';
  }
  return transporter;
}

function renderEmail({ title, body, ctaLabel, ctaUrl, footnote }) {
  const appName = process.env.APP_NAME || 'MessX';
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f6f5f2;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #ebe8e2;">
        <tr><td style="padding:28px 32px 8px;">
          <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;">${appName}<span style="color:#f97316;">.</span></div>
          <div style="font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#94a3b8;margin-top:4px;">Mess Operations CRM</div>
        </td></tr>
        <tr><td style="padding:20px 32px 8px;">
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;">${escapeHtml(title)}</h1>
          <div style="font-size:14px;line-height:1.7;color:#475569;white-space:pre-line;">${escapeHtml(body)}</div>
          ${
            ctaUrl
              ? `<div style="margin:24px 0 8px;"><a href="${ctaUrl}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:12px;">${escapeHtml(ctaLabel || 'Open MessX')}</a></div>
                 <div style="font-size:12px;color:#94a3b8;word-break:break-all;">${escapeHtml(ctaUrl)}</div>`
              : ''
          }
        </td></tr>
        <tr><td style="padding:24px 32px 28px;">
          <div style="border-top:1px solid #ebe8e2;padding-top:16px;font-size:11px;line-height:1.6;color:#94a3b8;">
            ${escapeHtml(footnote || 'You are receiving this because your mess uses MessX for billing and member communication.')}
          </div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

async function sendEmail({ to, subject, html, text, replyTo }) {
  if (!to) return { status: 'skipped', error: 'No email address' };
  try {
    const info = await getTransport().sendMail({
      from: process.env.MAIL_FROM || 'MessX <no-reply@messx.local>',
      to,
      subject,
      html,
      text,
      replyTo,
    });
    if (mode === 'simulated') {
      console.log(`[email:simulated] to=${to} subject="${subject}"`);
      return { status: 'simulated', messageId: info.messageId };
    }
    console.log(`[email:sent] to=${to} subject="${subject}"`);
    return { status: 'sent', messageId: info.messageId };
  } catch (err) {
    console.error('[email:failed]', { name: err.name || 'Error' });
    return { status: 'failed', error: 'Email delivery failed' };
  }
}

module.exports = { isEnabled, sendEmail, renderEmail };
