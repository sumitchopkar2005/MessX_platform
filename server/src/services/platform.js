const PlatformSetting = require('../models/PlatformSetting');
const PlatformCounter = require('../models/PlatformCounter');
const PlatformPlan = require('../models/PlatformPlan');
const PlatformSubscription = require('../models/PlatformSubscription');
const { addMonths } = require('../utils/dates');

const CYCLES = ['monthly', 'quarterly', 'yearly'];

function normalizeCycle(cycle) {
  return CYCLES.includes(cycle) ? cycle : 'monthly';
}

function planPrice(plan, cycle = 'monthly') {
  const normalized = normalizeCycle(cycle);
  if (normalized === 'yearly') return Number(plan.yearlyPrice) || Number(plan.monthlyPrice) * 12;
  if (normalized === 'quarterly') return Number(plan.quarterlyPrice) || Number(plan.monthlyPrice) * 3;
  return Number(plan.monthlyPrice) || 0;
}

function periodFor(cycle, start = new Date()) {
  const normalized = normalizeCycle(cycle);
  const months = normalized === 'yearly' ? 12 : normalized === 'quarterly' ? 3 : 1;
  return addMonths(start, months);
}

async function platformSettings() {
  return PlatformSetting.get();
}

async function nextPlatformInvoiceNumber() {
  const settings = await platformSettings();
  const prefix = (settings.billing?.invoicePrefix || 'PLT').toUpperCase();
  const year = new Date().getFullYear();
  const seq = await PlatformCounter.next(`subscription-${year}`);
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

async function startTrialForOwner(owner, messId) {
  const plan = await PlatformPlan.findOne({ isActive: true }).sort({ isDefault: -1, sortOrder: 1 });
  if (!plan) return null;
  const settings = await platformSettings();
  const trialDays = plan.trialDays || settings.billing?.defaultTrialDays || 14;
  const startedAt = new Date();
  const trialEndsAt = new Date(startedAt.getTime() + trialDays * 86400000);
  return PlatformSubscription.create({
    owner: owner._id,
    mess: messId,
    plan: plan._id,
    status: 'trialing',
    billingCycle: 'monthly',
    price: planPrice(plan, 'monthly'),
    currency: plan.currency || settings.billing?.currency || 'INR',
    startedAt,
    currentPeriodStart: startedAt,
    currentPeriodEnd: trialEndsAt,
    trialEndsAt,
    autoRenew: true,
    notes: 'Auto-created trial for a new mess owner',
  });
}

module.exports = {
  CYCLES,
  normalizeCycle,
  planPrice,
  periodFor,
  platformSettings,
  nextPlatformInvoiceNumber,
  startTrialForOwner,
};
