/**
 * WhatsApp Business Cloud API provider.
 * Requires WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID.
 * Business-initiated messages outside a 24h customer window need an approved
 * template on Meta's side; when WHATSAPP_TEMPLATE_NAME is set we send a template.
 */
const isEnabled = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

function normalizePhone(phone) {
  let digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10) digits = `${process.env.WHATSAPP_DEFAULT_COUNTRY || '91'}${digits}`;
  return digits;
}

async function sendWhatsApp({ to, message, templateParams }) {
  const phone = normalizePhone(to);
  if (!phone) return { status: 'skipped', error: 'No phone number' };
  if (!isEnabled()) {
    console.log(`[whatsapp:simulated] to=+${phone}`);
    return { status: 'simulated', error: 'WhatsApp API not configured' };
  }
  const version = process.env.WHATSAPP_API_VERSION || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const body = process.env.WHATSAPP_TEMPLATE_NAME
    ? {
        messaging_product: 'whatsapp',
        to: phone,
        type: 'template',
        template: {
          name: process.env.WHATSAPP_TEMPLATE_NAME,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
          components: templateParams
            ? [{ type: 'body', parameters: templateParams.map((p) => ({ type: 'text', text: String(p) })) }]
            : [],
        },
      }
    : { messaging_product: 'whatsapp', to: phone, type: 'text', text: { preview_url: true, body: message } };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = data?.error?.message || `HTTP ${res.status}`;
      console.error('[whatsapp:failed]', { name: error?.name || 'Error' });
      return { status: 'failed', error };
    }
    return { status: 'sent', messageId: data?.messages?.[0]?.id };
  } catch (err) {
    console.error('[whatsapp:failed]', { name: err.name || 'Error' });
    return { status: 'failed', error: 'WhatsApp delivery failed' };
  }
}

module.exports = { isEnabled, sendWhatsApp, normalizePhone };
