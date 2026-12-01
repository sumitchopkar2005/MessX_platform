const crypto = require('crypto');
const User = require('../models/User');
const Counter = require('../models/Counter');
const { ApiError } = require('../utils/helpers');
const { startOfDay } = require('../utils/dates');

async function generateMemberCode(messId) {
  const seq = await Counter.next(messId, 'member');
  return `MX-${String(seq).padStart(4, '0')}`;
}

function tempPassword() {
  return `MessX@${crypto.randomBytes(3).toString('hex')}`;
}

async function createMember({
  mess,
  name,
  email,
  phone = '',
  password,
  plan = null,
  joiningDate = new Date(),
  cycleStart,
  discount,
  status = 'active',
}) {
  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) throw new ApiError(409, 'A MessX account already exists with this email');

  const finalPassword = password || tempPassword();
  const joining = startOfDay(joiningDate);

  const member = await User.create({
    name,
    email: normalizedEmail,
    phone,
    password: finalPassword,
    role: 'member',
    mess: mess._id,
    memberCode: await generateMemberCode(mess._id),
    plan: plan || null,
    joiningDate: joining,
    cycleStart: cycleStart ? startOfDay(cycleStart) : joining,
    discount: discount || { type: 'none', value: 0 },
    status,
  });

  return { member, tempPassword: password ? null : finalPassword };
}

module.exports = { createMember, generateMemberCode, tempPassword };
