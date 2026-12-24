const cron = require('node-cron');
const Mess = require('../models/Mess');
const User = require('../models/User');
const Invoice = require('../models/Invoice');
const Invitation = require('../models/Invitation');
const { ensureInvoice, recalcInvoice } = require('./billing');
const { notify } = require('./notify');
const {
  currentCycleStart,
  daysBetween,
  monthKey,
  monthLabel,
  nextCycleDate,
  startOfDay,
} = require('../utils/dates');
const { round2 } = require('../utils/helpers');

function money(amount, currency = 'INR') {
  const value = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(amount || 0));
  return currency === 'INR' ? `₹${value}` : `${currency} ${value}`;
}

async function runBillingJobs({ messId = null, today = new Date() } = {}) {
  const todayStart = startOfDay(today);
  const messQuery = messId ? { _id: messId } : {};
  const messes = await Mess.find(messQuery);
  const summary = { messes: messes.length, invoicesCreated: 0, reminders: 0, overdueMarked: 0, errors: [] };

  for (const mess of messes) {
    const settings = mess.settings || {};
    const advanceDays = settings.advanceBillingDays ?? 7;
    const reminderDays = settings.reminderDaysBefore?.length ? settings.reminderDaysBefore : [3, 1, 0];

    // 1. Create invoices for the current and (when close) the upcoming cycle.
    let members = [];
    try {
      members = await User.find({ mess: mess._id, role: 'member', status: 'active', plan: { $ne: null } });
    } catch (err) {
      summary.errors.push(`members:${mess._id}:failed`);
    }
    for (const member of members) {
      const anchor = member.cycleStart || member.joiningDate;
      if (!anchor) continue;
      try {
        const cycleStart = currentCycleStart(anchor, todayStart);
        const upcoming = nextCycleDate(anchor, todayStart);
        const upcomingIn = daysBetween(todayStart, upcoming);
        const months = new Set([monthKey(cycleStart)]);
        if (upcomingIn <= advanceDays) months.add(monthKey(upcoming));
        for (const month of months) {
          // eslint-disable-next-line no-await-in-loop
          const { created } = await ensureInvoice(member, month, { mess, generatedBy: 'auto' });
          if (created) summary.invoicesCreated += 1;
        }
      } catch (err) {
        summary.errors.push(`invoice:${member._id}:failed`);
      }
    }

    // 2. Reminders, renewal notices and overdue handling.
    const invoices = await Invoice.find({
      mess: mess._id,
      status: { $in: ['pending', 'partial', 'overdue'] },
    }).populate('member', 'name email phone status notificationPrefs fcmTokens');

    for (const invoice of invoices) {
      const member = invoice.member;
      if (!member || member.status !== 'active') continue;
      const beforeStatus = invoice.status;
      recalcInvoice(invoice, mess);

      if (invoice.status === 'overdue' && beforeStatus !== 'overdue') {
        summary.overdueMarked += 1;
        if ((settings.lateFeePercent || 0) > 0 && !invoice.lateFee) {
          invoice.lateFee = round2(((invoice.totalAmount || 0) * settings.lateFeePercent) / 100);
          recalcInvoice(invoice, mess);
        }
      }
      await invoice.save();

      const due = Math.max(0, round2(invoice.totalAmount - invoice.paidAmount));
      if (due <= 0) continue;

      const labels = monthLabel(invoice.month);
      const dueIn = daysBetween(todayStart, invoice.dueDate);
      const overdue = invoice.status === 'overdue';

      if (overdue) {
        const weekKey = `overdue-w${Math.floor(new Date(todayStart).getUTCDate() / 7)}`;
        if (!invoice.reminderKeys.includes(weekKey)) {
          invoice.reminderKeys.push(weekKey);
          await invoice.save();
          await notify({
            user: member,
            messId: mess._id,
            type: 'payment_overdue',
            title: `Payment overdue — ${labels}`,
            body: `${money(due, mess.currency)} for ${labels} is overdue. Please clear it to keep your mess services active.`,
            url: '/app/payments',
            meta: { invoiceId: invoice._id, amount: due, month: invoice.month },
            channels: ['inapp', 'push', 'email', 'whatsapp'],
          });
          summary.reminders += 1;
        }
        continue;
      }

      if (dueIn >= 0 && reminderDays.includes(dueIn)) {
        const reminderKey = `due-${dueIn}`;
        if (!invoice.reminderKeys.includes(reminderKey)) {
          invoice.reminderKeys.push(reminderKey);
          await invoice.save();
          await notify({
            user: member,
            messId: mess._id,
            type: 'payment_due',
            title: `Payment due for ${labels}`,
            body: `${money(due, mess.currency)} is due on ${new Date(invoice.dueDate).toDateString()}. Pay early from MessX to avoid late fees.`,
            url: '/app/payments',
            meta: { invoiceId: invoice._id, amount: due, month: invoice.month },
            channels: ['inapp', 'push', 'email', 'whatsapp'],
          });
          summary.reminders += 1;
        }
      }

      // Renewal reminder goes out a week ahead of the next billing cycle.
      if (dueIn === 7) {
        const renewalKey = `renewal-${invoice.month}`;
        if (!invoice.reminderKeys.includes(renewalKey)) {
          invoice.reminderKeys.push(renewalKey);
          await invoice.save();
          await notify({
            user: member,
            messId: mess._id,
            type: 'renewal',
            title: `Mess subscription renews in a week`,
            body: `Your ${labels} subscription renews on ${new Date(invoice.periodStart).toDateString()}. The invoice is now available in your app.`,
            url: '/app/payments',
            meta: { invoiceId: invoice._id, month: invoice.month },
            channels: ['inapp', 'push', 'email', 'whatsapp'],
          });
          summary.reminders += 1;
        }
      }
    }
  }

  // Expire stale invitations.
  await Invitation.updateMany(
    { status: 'pending', expiresAt: { $lt: new Date() } },
    { $set: { status: 'expired' } }
  );

  if (summary.invoicesCreated || summary.reminders || summary.overdueMarked) {
    console.log(
      `[jobs] created=${summary.invoicesCreated} reminders=${summary.reminders} overdue=${summary.overdueMarked}`
    );
  }
  return summary;
}

function startScheduler() {
  if (String(process.env.ENABLE_CRON) !== 'true') {
    console.log('[jobs] scheduler disabled (ENABLE_CRON != true)');
    return null;
  }
  const expression = process.env.CRON_SCHEDULE || '0 9 * * *';
  const task = cron.schedule(
    expression,
    async () => {
      try {
        await runBillingJobs();
      } catch (err) {
        console.error('[jobs] run failed', { name: err.name || 'Error' });
      }
    },
    { timezone: process.env.CRON_TIMEZONE || 'Asia/Kolkata' }
  );
  console.log(
    `[jobs] billing scheduler active "${expression}" (${process.env.CRON_TIMEZONE || 'Asia/Kolkata'})`
  );
  return task;
}

module.exports = { runBillingJobs, startScheduler, money };
