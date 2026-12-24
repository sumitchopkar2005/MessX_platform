const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { assertTenantAccess } = require('../services/tenantStatus');

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role, mess: user.mess }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new ApiError(401, 'Please sign in to continue');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new ApiError(401, 'Your session expired. Please sign in again.');
  }

  const user = await User.findById(payload.id);
  if (!user) throw new ApiError(401, 'Account no longer exists');
  if (user.status === 'suspended')
    throw new ApiError(403, 'This account is suspended. Contact platform support.');
  if (user.status === 'pending') throw new ApiError(403, 'This account is pending activation.');
  if (user.status !== 'active') throw new ApiError(403, 'This account has been deactivated');

  await assertTenantAccess(user);

  req.user = user;
  next();
});

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required'));
    if (!roles.includes(req.user.role))
      return next(new ApiError(403, 'You do not have access to this action'));
    next();
  };
}

const ownerOnly = [protect, requireRole('owner')];
const memberOnly = [protect, requireRole('member')];
const superAdminOnly = [protect, requireRole('superadmin')];

module.exports = { signToken, protect, requireRole, ownerOnly, memberOnly, superAdminOnly };
