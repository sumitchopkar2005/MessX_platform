const Mess = require('../models/Mess');
const PlatformSetting = require('../models/PlatformSetting');
const { ApiError } = require('../utils/helpers');

let maintenanceCache = { at: 0, value: null };

async function maintenanceState() {
  if (Date.now() - maintenanceCache.at < 30000 && maintenanceCache.value) return maintenanceCache.value;
  const settings = await PlatformSetting.get();
  maintenanceCache.value = {
    enabled: Boolean(settings.maintenance?.enabled),
    message: settings.maintenance?.message || 'MessX is undergoing maintenance. Please check back shortly.',
  };
  maintenanceCache.at = Date.now();
  return maintenanceCache.value;
}

function clearMaintenanceCache() {
  maintenanceCache = { at: 0, value: null };
}

/**
 * Tenant access guard used by both login and every authenticated request.
 * SuperAdmins are platform-level and are never scoped to a mess.
 */
async function assertTenantAccess(user) {
  if (!user || user.role === 'superadmin') return null;

  const maintenance = await maintenanceState();
  if (maintenance.enabled) {
    throw new ApiError(503, maintenance.message);
  }

  if (!user.mess) throw new ApiError(403, 'Your account is not linked to a mess. Contact platform support.');

  const mess = await Mess.findById(user.mess).select('name status');
  if (!mess || mess.status === 'deleted')
    throw new ApiError(403, 'This mess is no longer available on MessX.');
  if (mess.status === 'suspended')
    throw new ApiError(403, 'This mess is suspended. Contact platform support.');
  if (mess.status === 'deactivated')
    throw new ApiError(403, 'This mess has been deactivated. Contact platform support.');
  return mess;
}

module.exports = { assertTenantAccess, maintenanceState, clearMaintenanceCache };
