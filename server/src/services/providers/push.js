const fs = require('fs');

let messaging = null;
let enabled = false;
let initTried = false;

function loadServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  const value = raw.trim();
  if (value.startsWith('{')) return JSON.parse(value);
  if (fs.existsSync(value)) return JSON.parse(fs.readFileSync(value, 'utf8'));
  return null;
}

function init() {
  if (initTried) return enabled;
  initTried = true;
  try {
    const account = loadServiceAccount();
    if (!account) return false;
    // eslint-disable-next-line global-require
    const admin = require('firebase-admin');
    if (!admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(account) });
    }
    messaging = admin.messaging();
    enabled = true;
    console.log('[push] Firebase Cloud Messaging initialized');
  } catch (err) {
    console.error('[push] init failed', { name: err.name || 'Error' });
    enabled = false;
  }
  return enabled;
}

const isEnabled = () => init();

async function sendPush({ tokens, title, body, url, data }) {
  if (!isEnabled()) {
    console.log(`[push:simulated] "${title}" -> ${tokens?.length || 0} device(s)`);
    return { status: 'simulated', error: 'FCM not configured' };
  }
  const valid = (tokens || []).filter(Boolean);
  if (!valid.length) return { status: 'skipped', error: 'No registered devices' };
  try {
    const res = await messaging.sendEachForMulticast({
      tokens: valid,
      notification: { title, body },
      data: {
        url: url || '/',
        ...(data ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])) : {}),
      },
      webpush: {
        notification: { title, body, icon: '/icons/icon-192.png' },
        fcmOptions: { link: url || '/' },
      },
    });
    const invalidTokens = [];
    res.responses.forEach((r, i) => {
      if (!r.success) invalidTokens.push(valid[i]);
    });
    return {
      status: res.successCount > 0 ? 'sent' : 'failed',
      error: res.successCount === 0 ? 'All push deliveries failed' : undefined,
      invalidTokens,
    };
  } catch (err) {
    console.error('[push:failed]', { name: err.name || 'Error' });
    return { status: 'failed', error: 'Push delivery failed' };
  }
}

module.exports = { isEnabled, sendPush };
