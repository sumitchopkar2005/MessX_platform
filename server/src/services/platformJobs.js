const PlatformSubscription = require('../models/PlatformSubscription');
const PlatformCampaign = require('../models/PlatformCampaign');
const { notify } = require('./notify');
const { sendCampaign } = require('./campaigns');

const MAX_READ_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

function isTransientMongoReadError(error) {
  return (
    ['MongoNetworkError', 'MongoServerSelectionError', 'MongoPoolClearedError'].includes(error?.name) ||
    error?.hasErrorLabel?.('RetryableReadError')
  );
}

async function retryMongoRead(read) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await read();
    } catch (error) {
      if (!isTransientMongoReadError(error) || attempt >= MAX_READ_ATTEMPTS) throw error;
      console.warn(
        `[platform-jobs] transient MongoDB read failure; retry ${attempt + 1}/${MAX_READ_ATTEMPTS}`
      );
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
    }
  }
}

function money(amount, currency = 'INR') {
  const value = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(amount || 0));
  return currency === 'INR' ? `₹${value}` : `${currency} ${value}`;
}

async function runPlatformJobs({ today = new Date() } = {}) {
  const summary = { expired: 0, reminders: 0, campaignsSent: 0, errors: [] };
  const now = new Date(today);

  // Expire ended subscriptions and tell the owner once.
  const expired = await retryMongoRead(() =>
    PlatformSubscription.find({
      status: { $in: ['active', 'trialing', 'past_due'] },
      currentPeriodEnd: { $lt: now },
    })
      .populate('owner', 'name email phone notificationPrefs fcmTokens')
      .populate('plan', 'name')
      .exec()
  );

  for (const subscription of expired) {
    try {
      if (subscription.owner) {
        // eslint-disable-next-line no-await-in-loop
        await notify({
          user: subscription.owner,
          messId: subscription.mess,
          type: 'platform_subscription_expired',
          title: 'Your MessX subscription has expired',
          body: `The ${subscription.plan?.name || 'MessX'} plan for your mess expired on ${new Date(
            subscription.currentPeriodEnd
          ).toDateString()}. Renew it to keep platform access active.`,
          url: '/owner/settings',
          meta: { subscriptionId: subscription._id },
          channels: ['inapp', 'email'],
          emailSubject: 'Your MessX subscription has expired',
        });
      }
      subscription.status = 'expired';
      // eslint-disable-next-line no-await-in-loop
      await subscription.save();
      summary.expired += 1;
    } catch (err) {
      summary.errors.push(`expire:${subscription._id}:${err.message}`);
    }
  }

  // Send renewal reminders for subscriptions nearing their period end.
  const reminderWindow = new Date(now.getTime() + 7 * 86400000);
  const dueSoon = await retryMongoRead(() =>
    PlatformSubscription.find({
      status: { $in: ['active', 'trialing'] },
      currentPeriodEnd: { $gte: now, $lte: reminderWindow },
      $or: [{ lastReminderAt: null }, { lastReminderAt: { $lt: new Date(now.getTime() - 2 * 86400000) } }],
    })
      .populate('owner', 'name email phone notificationPrefs fcmTokens')
      .populate('plan', 'name')
      .exec()
  );

  for (const subscription of dueSoon) {
    try {
      const days = Math.max(1, Math.ceil((new Date(subscription.currentPeriodEnd) - now) / 86400000));
      if (subscription.owner) {
        // eslint-disable-next-line no-await-in-loop
        await notify({
          user: subscription.owner,
          messId: subscription.mess,
          type: 'platform_subscription_renewal',
          title: 'MessX subscription renewal coming up',
          body: `Your ${subscription.plan?.name || 'MessX'} plan (${money(
            subscription.price,
            subscription.currency
          )}/${subscription.billingCycle}) renews in ${days} day${days === 1 ? '' : 's'}.`,
          url: '/owner/settings',
          meta: { subscriptionId: subscription._id },
          channels: ['inapp', 'email'],
          emailSubject: 'Your MessX subscription renews soon',
        });
      }
      subscription.lastReminderAt = new Date();
      // eslint-disable-next-line no-await-in-loop
      await subscription.save();
      summary.reminders += 1;
    } catch (err) {
      summary.errors.push(`reminder:${subscription._id}:${err.message}`);
    }
  }

  // Dispatch scheduled platform communications.
  const dueCampaigns = await retryMongoRead(() =>
    PlatformCampaign.find({ status: 'scheduled', scheduledAt: { $lte: now } }).exec()
  );
  for (const campaign of dueCampaigns) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await sendCampaign(campaign);
      summary.campaignsSent += 1;
    } catch (err) {
      summary.errors.push(`campaign:${campaign._id}:${err.message}`);
    }
  }

  return summary;
}

let timer = null;
let running = false;

function startPlatformScheduler(intervalMs = 5 * 60 * 1000) {
  if (timer) return timer;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const summary = await runPlatformJobs();
      if (summary.expired || summary.reminders || summary.campaignsSent || summary.errors.length) {
        console.log(
          `[platform-jobs] expired=${summary.expired} reminders=${summary.reminders} campaigns=${summary.campaignsSent} errors=${summary.errors.length}`
        );
      }
    } catch (err) {
      console.error('[platform-jobs] run failed:', err.message);
    } finally {
      running = false;
    }
  };
  timer = setInterval(tick, intervalMs);
  tick();
  console.log('[platform-jobs] subscription and campaign scheduler active');
  return timer;
}

module.exports = { runPlatformJobs, startPlatformScheduler };
