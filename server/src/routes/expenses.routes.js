const express = require('express');
const Expense = require('../models/Expense');
const { protect, requireRole } = require('../middleware/auth');
const { asyncHandler, ApiError, requireFields, round2 } = require('../utils/helpers');
const { monthRange, monthKey } = require('../utils/dates');

const router = express.Router();
router.use(protect, requireRole('owner'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const month = req.query.month || monthKey(new Date());
    const { start, end } = monthRange(month);
    const query = { mess: req.user.mess, date: { $gte: start, $lte: end } };
    if (req.query.category) query.category = req.query.category;

    const [expenses, grouped] = await Promise.all([
      Expense.find(query).sort('-date').limit(500),
      Expense.aggregate([
        { $match: { mess: req.user.mess, date: { $gte: start, $lte: end } } },
        { $group: { _id: '$category', total: { $sum: '$amount' } } },
        { $sort: { total: -1 } },
      ]),
    ]);

    res.json({
      month,
      expenses,
      total: round2(expenses.reduce((s, e) => s + e.amount, 0)),
      byCategory: grouped.map((g) => ({ category: g._id, total: round2(g.total) })),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['title', 'amount']);
    const amount = Number(req.body.amount);
    if (!(amount > 0)) throw new ApiError(400, 'Amount must be greater than zero');
    const expense = await Expense.create({
      mess: req.user.mess,
      title: req.body.title,
      category: req.body.category || 'groceries',
      amount,
      date: req.body.date ? new Date(req.body.date) : new Date(),
      notes: req.body.notes || '',
      receipt: req.body.receipt || '',
      createdBy: req.user._id,
    });
    res.status(201).json({ expense });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const expense = await Expense.findOne({ _id: req.params.id, mess: req.user.mess });
    if (!expense) throw new ApiError(404, 'Expense not found');
    ['title', 'category', 'notes', 'receipt'].forEach((field) => {
      if (req.body[field] !== undefined) expense[field] = req.body[field];
    });
    if (req.body.amount !== undefined) {
      if (!(Number(req.body.amount) > 0)) throw new ApiError(400, 'Amount must be greater than zero');
      expense.amount = Number(req.body.amount);
    }
    if (req.body.date) expense.date = new Date(req.body.date);
    await expense.save();
    res.json({ expense });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const expense = await Expense.findOneAndDelete({ _id: req.params.id, mess: req.user.mess });
    if (!expense) throw new ApiError(404, 'Expense not found');
    res.json({ message: 'Expense deleted' });
  })
);

module.exports = router;
