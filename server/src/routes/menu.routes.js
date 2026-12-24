const express = require('express');
const Menu = require('../models/Menu');
const User = require('../models/User');
const Mess = require('../models/Mess');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError } = require('../utils/helpers');
const { notifyMany } = require('../services/notify');
const { dateKey, addDays, startOfDay } = require('../utils/dates');

const router = express.Router();
router.use(protect);

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

function weekStartOf(value = new Date()) {
  const d = startOfDay(value);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return dateKey(addDays(d, diff));
}

function normaliseDays(days = []) {
  return days
    .filter((d) => d && d.date && DATE_RX.test(d.date))
    .map((d) => ({
      date: d.date,
      breakfast: d.breakfast || '',
      lunch: d.lunch || '',
      dinner: d.dinner || '',
      special: d.special || '',
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

async function broadcastMenu(messId, menu, action = 'published') {
  const members = await User.find({ mess: messId, role: 'member', status: 'active' });
  if (!members.length) return;
  await notifyMany(members, {
    messId,
    type: 'menu_updated',
    title: action === 'published' ? 'This week’s menu is live' : 'Menu updated',
    body: `The food menu for the week of ${menu.weekStart} has been ${action}. Check what’s cooking and plan your meals.`,
    url: '/app/menu',
    meta: { menuId: menu._id },
    channels: ['inapp', 'push'],
  });
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const mess = await Mess.findById(req.user.mess);
    if (req.user.role === 'owner') {
      const menus = await Menu.find({ mess: req.user.mess }).sort('-weekStart').limit(12);
      res.json({ menus, weekStart: weekStartOf(new Date()) });
      return;
    }
    const current = weekStartOf(new Date());
    const next = dateKey(addDays(new Date(`${current}T00:00:00.000Z`), 7));
    const menus = await Menu.find({
      mess: req.user.mess,
      weekStart: { $in: [current, next, dateKey(addDays(new Date(`${current}T00:00:00.000Z`), -7))] },
    }).sort('-weekStart');
    res.json({
      menus,
      weekStart: current,
      today: dateKey(new Date()),
      mealTypes: mess?.settings?.mealTypes || [],
    });
  })
);

router.post(
  '/',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const days = normaliseDays(req.body.days);
    if (!days.length) throw new ApiError(400, 'Add menu entries for at least one day');
    const weekStart =
      req.body.weekStart && DATE_RX.test(req.body.weekStart) ? req.body.weekStart : weekStartOf(new Date());

    const menu = await Menu.findOneAndUpdate(
      { mess: req.user.mess, weekStart },
      { $set: { days, publishedBy: req.user._id, mess: req.user.mess, weekStart } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    );
    await broadcastMenu(req.user.mess, menu, 'published');
    res.status(201).json({ menu });
  })
);

router.put(
  '/:id',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const menu = await Menu.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!menu) throw new ApiError(404, 'Menu not found');
    const days = normaliseDays(req.body.days || menu.days);
    if (!days.length) throw new ApiError(400, 'Add menu entries for at least one day');
    menu.days = days;
    menu.publishedBy = req.user._id;
    await menu.save();
    await broadcastMenu(req.user.mess, menu, 'updated');
    res.json({ menu });
  })
);

router.delete(
  '/:id',
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const menu = await Menu.findOneAndDelete({ _id: req.params.id, mess: req.user.mess });
    if (!menu) throw new ApiError(404, 'Menu not found');
    res.json({ message: 'Menu deleted' });
  })
);

module.exports = router;
