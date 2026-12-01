const DAY = 24 * 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');

function dateKey(d) {
  const date = new Date(d);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function monthKey(d) {
  const date = new Date(d);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

function fromDateKey(key) {
  return new Date(`${key}T00:00:00.000Z`);
}

function startOfDay(d = new Date()) {
  const date = new Date(d);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDays(d, n) {
  return new Date(new Date(d).getTime() + n * DAY);
}

function addMonths(d, n) {
  const date = new Date(d);
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + n, 1));
  const dim = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, dim));
  return target;
}

function daysInMonthOf(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Anniversary (same day-of-month as anchor) inside the month of `monthDate`. */
function anniversaryInMonth(anchor, monthDate) {
  const a = new Date(anchor);
  const m = new Date(monthDate);
  const day = Math.min(a.getUTCDate(), daysInMonthOf(m.getUTCFullYear(), m.getUTCMonth()));
  return new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), day));
}

/** Next monthly anniversary on or after `today`. */
function nextCycleDate(anchor, today = new Date()) {
  let candidate = anniversaryInMonth(anchor, today);
  if (candidate < startOfDay(today)) candidate = anniversaryInMonth(anchor, addMonths(today, 1));
  return candidate;
}

/** Monthly anniversary on or before `today`, which is the current billing cycle. */
function currentCycleStart(anchor, today = new Date()) {
  let candidate = anniversaryInMonth(anchor, today);
  if (candidate > startOfDay(today)) candidate = anniversaryInMonth(anchor, addMonths(today, -1));
  return candidate;
}

function daysBetween(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY);
}

function monthLabel(key) {
  const [y, m] = String(key).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function monthRange(key) {
  const [y, m] = String(key).split('-').map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 0, 23, 59, 59)) };
}

function lastMonths(count, from = new Date()) {
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = addMonths(from, -i);
    keys.push(monthKey(d));
  }
  return keys;
}

function humanDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

module.exports = {
  DAY,
  dateKey,
  monthKey,
  fromDateKey,
  startOfDay,
  addDays,
  addMonths,
  anniversaryInMonth,
  nextCycleDate,
  currentCycleStart,
  daysBetween,
  monthLabel,
  monthRange,
  lastMonths,
  humanDate,
};
