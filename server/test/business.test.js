const { test } = require('node:test');
const assert = require('node:assert/strict');
const { round2, requireFields, finiteNumber, ApiError, validatePassword } = require('../src/utils/helpers');
const { discountForMember, leaveAdjustmentFor, recalcInvoice } = require('../src/services/billing');
const {
  dateKey,
  monthKey,
  startOfDay,
  addDays,
  addMonths,
  anniversaryInMonth,
  nextCycleDate,
  currentCycleStart,
  daysBetween,
  monthRange,
} = require('../src/utils/dates');

test('payment and billing money values round to cents', async (t) => {
  const cases = [
    [1.005, 1],
    [1.006, 1.01],
    [-2.345, -2.35],
    [0, 0],
    ['12.349', 12.35],
    [NaN, 0],
  ];
  for (const [input, expected] of cases)
    await t.test(`${input} rounds to ${expected}`, () => assert.equal(round2(input), expected));
});

test('member discount calculations cap discounts at the bill amount', async (t) => {
  const cases = [
    [{ type: 'none', value: 0 }, 1000, 0],
    [null, 1000, 0],
    [{ type: 'percent', value: 10 }, 1000, 100],
    [{ type: 'percent', value: 12.5 }, 1000, 125],
    [{ type: 'percent', value: 150 }, 1000, 1000],
    [{ type: 'flat', value: 80 }, 1000, 80],
    [{ type: 'flat', value: 1200 }, 1000, 1000],
  ];
  for (const [discount, base, expected] of cases) {
    await t.test(`${discount?.type || 'no'} discount on ${base}`, () =>
      assert.equal(discountForMember({ discount }, base), expected)
    );
  }
});

test('leave billing adjustments follow mess policy and caps', async (t) => {
  const cases = [
    [{ adjustmentMode: 'none' }, 3000, 3, 0],
    [{ adjustmentMode: 'daily' }, 3000, 0, 0],
    [{ adjustmentMode: 'daily' }, 3000, 3, 300],
    [{ adjustmentMode: 'daily', maxAdjustDays: 2 }, 3000, 5, 200],
    [{ adjustmentMode: 'daily', maxAdjustDays: 0 }, 3000, 4, 0],
    [{ adjustmentMode: 'percent', percentPerDay: 2 }, 3000, 3, 180],
    [{ adjustmentMode: 'percent', percentPerDay: 5, maxAdjustDays: 2 }, 1000, 4, 100],
  ];
  for (const [leavePolicy, fee, days, expected] of cases) {
    await t.test(`${leavePolicy.adjustmentMode} adjustment for ${days} day(s)`, () =>
      assert.equal(leaveAdjustmentFor({ settings: { leavePolicy } }, fee, days), expected)
    );
  }
});

test('invoice recalculation sets correct balances and statuses', async (t) => {
  const future = new Date(Date.now() + 86400000 * 10);
  const past = new Date(Date.now() - 86400000 * 10);
  const cases = [
    [{ status: 'waived', baseAmount: 100, paidAmount: 0 }, { settings: {} }, 'waived', 100],
    [{ status: 'pending', baseAmount: 100, paidAmount: 100, dueDate: future }, { settings: {} }, 'paid', 100],
    [
      { status: 'pending', baseAmount: 100, paidAmount: 30, dueDate: future },
      { settings: {} },
      'partial',
      100,
    ],
    [
      { status: 'pending', baseAmount: 100, paidAmount: 0, dueDate: future },
      { settings: {} },
      'pending',
      100,
    ],
    [
      { status: 'pending', baseAmount: 100, paidAmount: 0, dueDate: past },
      { settings: { graceDays: 0 } },
      'overdue',
      100,
    ],
    [
      {
        status: 'pending',
        baseAmount: 500,
        discount: 50,
        leaveAdjustment: 20,
        creditApplied: 30,
        lateFee: 10,
        paidAmount: 0,
        dueDate: future,
      },
      { settings: {} },
      'pending',
      410,
    ],
  ];
  for (const [invoice, mess, expectedStatus, expectedTotal] of cases) {
    await t.test(`${expectedStatus} invoice totals ${expectedTotal}`, () => {
      recalcInvoice(invoice, mess);
      assert.equal(invoice.status, expectedStatus);
      assert.equal(invoice.totalAmount, expectedTotal);
    });
  }
});

test('UTC billing date helpers handle boundaries', async (t) => {
  const cases = [
    ['date key', () => dateKey('2026-12-24T21:00:00Z'), '2026-12-24'],
    ['month key', () => monthKey('2026-12-24T21:00:00Z'), '2026-12'],
    ['start of day', () => startOfDay('2026-02-03T12:00:00Z').toISOString(), '2026-02-03T00:00:00.000Z'],
    ['add days', () => dateKey(addDays('2026-02-28T00:00:00Z', 1)), '2026-03-01'],
    ['month clamp non leap', () => dateKey(addMonths('2025-01-31T00:00:00Z', 1)), '2025-02-28'],
    ['month clamp leap', () => dateKey(addMonths('2024-01-31T00:00:00Z', 1)), '2024-02-29'],
    [
      'anniversary clamp',
      () => dateKey(anniversaryInMonth('2024-01-31T00:00:00Z', '2025-02-01T00:00:00Z')),
      '2025-02-28',
    ],
    [
      'next cycle',
      () => dateKey(nextCycleDate('2020-01-15T00:00:00Z', '2026-12-14T00:00:00Z')),
      '2026-12-15',
    ],
    [
      'current cycle',
      () => dateKey(currentCycleStart('2020-01-15T00:00:00Z', '2026-12-14T00:00:00Z')),
      '2026-11-15',
    ],
    ['days between', () => daysBetween('2026-12-01T00:00:00Z', '2026-12-05T20:00:00Z'), 4],
    ['month range starts', () => monthRange('2024-02').start.toISOString(), '2024-02-01T00:00:00.000Z'],
    ['month range ends', () => monthRange('2024-02').end.toISOString(), '2024-02-29T23:59:59.000Z'],
  ];
  for (const [label, actual, expected] of cases) await t.test(label, () => assert.equal(actual(), expected));
});

test('request field and password validators reject unsafe inputs', async (t) => {
  const cases = [
    ['password too short', () => assert.equal(validatePassword('short123'), false)],
    ['password length 10 accepted', () => assert.equal(validatePassword('longpass12'), true)],
    ['password max length enforced', () => assert.equal(validatePassword('a'.repeat(129)), false)],
    ['non-string password rejected', () => assert.equal(validatePassword(1234567890), false)],
    [
      'missing request field gives a 400',
      () =>
        assert.throws(
          () => requireFields({}, ['email']),
          (err) => err instanceof ApiError && err.status === 400
        ),
    ],
    [
      'present request field accepted',
      () => assert.doesNotThrow(() => requireFields({ email: 'a@b.co' }, ['email'])),
    ],
  ];
  for (const [label, assertion] of cases) await t.test(label, assertion);
});

test('JSON object and finite monetary validators reject invalid values', async (t) => {
  const cases = [
    ['null object body', () => requireFields(null, ['name'])],
    ['array body', () => requireFields([], ['name'])],
    ['positive infinity', () => finiteNumber(Infinity, 'Amount')],
    ['negative infinity', () => finiteNumber(-Infinity, 'Amount')],
    ['NaN', () => finiteNumber(NaN, 'Amount')],
    ['negative amount', () => finiteNumber(-1, 'Amount', { min: 0 })],
  ];
  for (const [label, action] of cases) {
    await t.test(label, () => assert.throws(action, ApiError));
  }
  assert.equal(finiteNumber('12.50', 'Amount', { min: 0 }), 12.5);
});
