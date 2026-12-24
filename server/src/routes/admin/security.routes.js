const express = require('express');
const AdminAudit = require('../../models/AdminAudit');
const LoginEvent = require('../../models/LoginEvent');
const { asyncHandler } = require('../../utils/helpers');
const { markAudit } = require('../../services/adminAudit');
const { runPlatformJobs } = require('../../services/platformJobs');

const router = express.Router();

function pageParams(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function dateRange(from, to) {
  const range = {};
  if (from) {
    const start = new Date(from);
    if (!Number.isNaN(start.getTime())) range.$gte = start;
  }
  if (to) {
    const end = new Date(to);
    if (!Number.isNaN(end.getTime())) {
      end.setUTCHours(23, 59, 59, 999);
      range.$lte = end;
    }
  }
  return Object.keys(range).length ? range : null;
}

router.get(
  '/audit-logs',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', action = 'all', from = '', to = '' } = req.query;
    const query = {};
    if (action !== 'all')
      query.action = { $regex: `^${String(action).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` };
    if (search.trim()) {
      const re = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ actorName: re }, { actorEmail: re }, { action: re }, { path: re }, { targetId: re }];
    }
    const createdAt = dateRange(from, to);
    if (createdAt) query.createdAt = createdAt;

    const [total, items, actionRows] = await Promise.all([
      AdminAudit.countDocuments(query),
      AdminAudit.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AdminAudit.aggregate([{ $group: { _id: '$action', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    ]);

    res.json({
      items,
      actions: actionRows.map((row) => ({ action: row._id, count: row.count })),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.get(
  '/login-history',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req);
    const { search = '', result = 'all', role = 'all' } = req.query;
    const query = {};
    if (result === 'success') query.success = true;
    if (result === 'failed') query.success = false;
    if (role !== 'all') query.role = role;
    if (search.trim()) {
      const re = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ email: re }, { ip: re }, { reason: re }];
    }

    const since24 = new Date(Date.now() - 86400000);
    const [total, items, summaryRows, last24] = await Promise.all([
      LoginEvent.countDocuments(query),
      LoginEvent.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      LoginEvent.aggregate([{ $group: { _id: '$success', count: { $sum: 1 } } }]),
      LoginEvent.aggregate([
        { $match: { createdAt: { $gte: since24 } } },
        { $group: { _id: '$success', count: { $sum: 1 } } },
      ]),
    ]);

    const summary = Object.fromEntries(summaryRows.map((row) => [row._id ? 'success' : 'failed', row.count]));
    const today = Object.fromEntries(last24.map((row) => [row._id ? 'success' : 'failed', row.count]));
    res.json({
      items,
      summary: { ...summary, last24Success: today.success || 0, last24Failed: today.failed || 0 },
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

router.get(
  '/security',
  asyncHandler(async (req, res) => {
    const since24 = new Date(Date.now() - 86400000);
    const since7 = new Date(Date.now() - 7 * 86400000);
    const [counts24, counts7, suspiciousEmails, suspiciousIps, recentFailures, superadminLogins] =
      await Promise.all([
        LoginEvent.aggregate([
          { $match: { createdAt: { $gte: since24 } } },
          { $group: { _id: '$success', count: { $sum: 1 } } },
        ]),
        LoginEvent.aggregate([
          { $match: { createdAt: { $gte: since7 } } },
          { $group: { _id: '$success', count: { $sum: 1 } } },
        ]),
        LoginEvent.aggregate([
          { $match: { success: false, createdAt: { $gte: since7 }, email: { $nin: [''] } } },
          {
            $group: {
              _id: '$email',
              count: { $sum: 1 },
              lastAttempt: { $max: '$createdAt' },
              ips: { $addToSet: '$ip' },
            },
          },
          { $match: { count: { $gte: 3 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
        ]),
        LoginEvent.aggregate([
          { $match: { success: false, createdAt: { $gte: since7 }, ip: { $nin: [''] } } },
          {
            $group: {
              _id: '$ip',
              count: { $sum: 1 },
              lastAttempt: { $max: '$createdAt' },
              emails: { $addToSet: '$email' },
            },
          },
          { $match: { count: { $gte: 5 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
        ]),
        LoginEvent.find({ success: false }).sort({ createdAt: -1 }).limit(10).lean(),
        LoginEvent.find({ role: 'superadmin', success: true }).sort({ createdAt: -1 }).limit(10).lean(),
      ]);

    const map = (rows) => Object.fromEntries(rows.map((row) => [row._id ? 'success' : 'failed', row.count]));
    res.json({
      summary: {
        last24Total: counts24.reduce((sum, row) => sum + row.count, 0),
        last24Failed: map(counts24).failed || 0,
        last7Total: counts7.reduce((sum, row) => sum + row.count, 0),
        last7Failed: map(counts7).failed || 0,
      },
      suspiciousEmails,
      suspiciousIps,
      recentFailures,
      superadminLogins,
    });
  })
);

router.post(
  '/jobs/run',
  asyncHandler(async (req, res) => {
    const summary = await runPlatformJobs();
    markAudit(res, {
      action: 'platform_jobs.run',
      targetType: 'Platform',
      targetId: 'platform-jobs',
      metadata: summary,
    });
    res.json({ summary, message: 'Platform jobs completed' });
  })
);

module.exports = router;
