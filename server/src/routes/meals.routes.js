const express = require('express');
const MealRecord = require('../models/MealRecord');
const User = require('../models/User');
const Mess = require('../models/Mess');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError } = require('../utils/helpers');
const { dateKey, monthKey, monthRange } = require('../utils/dates');

const router = express.Router();
router.use(protect);

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

router.get(
  '/today',
  asyncHandler(async (req, res) => {
    const date = req.query.date && DATE_RX.test(req.query.date) ? req.query.date : dateKey(new Date());
    const record = await MealRecord.findOne({ member: req.user._id, date });
    const mess = await Mess.findById(req.user.mess);

    if (req.user.role === 'owner') {
      const members = await User.find({ mess: req.user.mess, role: 'member', status: 'active' }).sort('name');
      const records = await MealRecord.find({ mess: req.user.mess, date });
      const byMember = Object.fromEntries(records.map((r) => [String(r.member), r]));
      res.json({
        date,
        allowSelfAttendance: false,
        members: members.map((m) => {
          const r = byMember[String(m._id)];
          return {
            member: { _id: m._id, name: m.name, memberCode: m.memberCode, avatar: m.avatar },
            breakfast: Boolean(r?.breakfast),
            lunch: Boolean(r?.lunch),
            dinner: Boolean(r?.dinner),
          };
        }),
        stats: {
          breakfast: records.filter((r) => r.breakfast).length,
          lunch: records.filter((r) => r.lunch).length,
          dinner: records.filter((r) => r.dinner).length,
          totalMembers: members.length,
        },
      });
      return;
    }

    res.json({
      date,
      record: record || { date, breakfast: false, lunch: false, dinner: false },
      allowSelfAttendance: mess?.settings?.allowSelfAttendance !== false,
      mealTypes: mess?.settings?.mealTypes || ['breakfast', 'lunch', 'dinner'],
    });
  })
);

router.post(
  '/me',
  requireRole('member'),
  asyncHandler(async (req, res) => {
    const mess = await Mess.findById(req.user.mess);
    if (mess?.settings?.allowSelfAttendance === false) {
      throw new ApiError(403, 'Meal attendance is marked by the mess owner');
    }
    const date = dateKey(new Date());
    if (req.body.date && req.body.date !== date) {
      throw new ApiError(400, 'You can only update today’s meals');
    }
    const record = await MealRecord.findOneAndUpdate(
      { member: req.user._id, date },
      {
        $set: {
          mess: req.user.mess,
          breakfast: Boolean(req.body.breakfast),
          lunch: Boolean(req.body.lunch),
          dinner: Boolean(req.body.dinner),
          markedBy: 'member',
        },
      },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    );
    res.json({ record });
  })
);

router.post(
  '/bulk',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const date = req.body.date;
    if (!date || !DATE_RX.test(date)) throw new ApiError(400, 'Valid date (YYYY-MM-DD) is required');
    const records = Array.isArray(req.body.records) ? req.body.records : [];
    if (!records.length) throw new ApiError(400, 'No attendance records provided');

    const memberIds = records.map((r) => r.memberId);
    const members = await User.find({ _id: { $in: memberIds }, mess: req.user.mess, role: 'member' }).select(
      '_id'
    );
    const allowed = new Set(members.map((m) => String(m._id)));

    const ops = records
      .filter((r) => allowed.has(String(r.memberId)))
      .map((r) => ({
        updateOne: {
          filter: { member: r.memberId, date },
          update: {
            $set: {
              mess: req.user.mess,
              breakfast: Boolean(r.breakfast),
              lunch: Boolean(r.lunch),
              dinner: Boolean(r.dinner),
              markedBy: 'owner',
            },
          },
          upsert: true,
        },
      }));
    if (ops.length) await MealRecord.bulkWrite(ops);
    res.json({ message: `Attendance saved for ${ops.length} member(s)`, count: ops.length });
  })
);

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const month = req.query.month || monthKey(new Date());
    const { start, end } = monthRange(month);

    if (req.user.role === 'owner') {
      const records = await MealRecord.find({
        mess: req.user.mess,
        date: { $gte: dateKey(start), $lte: dateKey(end) },
      });
      const memberCount = await User.countDocuments({
        mess: req.user.mess,
        role: 'member',
        status: 'active',
      });
      res.json({
        month,
        stats: {
          breakfast: records.filter((r) => r.breakfast).length,
          lunch: records.filter((r) => r.lunch).length,
          dinner: records.filter((r) => r.dinner).length,
          daysRecorded: new Set(records.map((r) => r.date)).size,
          memberCount,
        },
      });
      return;
    }

    const records = await MealRecord.find({
      member: req.user._id,
      date: { $gte: dateKey(start), $lte: dateKey(end) },
    }).sort('date');
    const stats = {
      breakfast: records.filter((r) => r.breakfast).length,
      lunch: records.filter((r) => r.lunch).length,
      dinner: records.filter((r) => r.dinner).length,
      daysRecorded: records.length,
      totalMeals: records.reduce(
        (sum, r) => sum + Number(r.breakfast) + Number(r.lunch) + Number(r.dinner),
        0
      ),
    };
    res.json({ month, stats, records });
  })
);

module.exports = router;
