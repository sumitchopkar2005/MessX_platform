const User = require('../models/User');
const { notifyMany } = require('./notify');

async function notifyPlatformAdmins(payload) {
  const admins = await User.find({ role: 'superadmin', status: 'active' }).select(
    'name email phone notificationPrefs fcmTokens'
  );
  if (!admins.length) return [];
  return notifyMany(admins, payload);
}

module.exports = { notifyPlatformAdmins };
