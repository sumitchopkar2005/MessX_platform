export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

export function money(amount, currency = 'INR') {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function compactNumber(value) {
  return new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value || 0);
}

export function formatDate(value, opts = {}) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...opts,
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function relativeTime(value) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value);
}

export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dateKey(value) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function monthKey(value = new Date()) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key) {
  if (!key) return '—';
  const [y, m] = String(key).split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function addDays(value, days) {
  const d = new Date(value);
  d.setDate(d.getDate() + days);
  return d;
}

export function mondayOf(value = new Date()) {
  const d = new Date(value);
  const day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  d.setHours(0, 0, 0, 0);
  return d;
}

export function weekDays(start, count = 7) {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function statusTone(status) {
  const map = {
    paid: 'green',
    approved: 'green',
    success: 'green',
    active: 'green',
    resolved: 'green',
    sent: 'green',
    delivered: 'green',
    accepted: 'green',
    trialing: 'brand',
    scheduled: 'brand',
    medium: 'brand',
    open: 'brand',
    pending: 'amber',
    partial: 'amber',
    in_progress: 'amber',
    inprogress: 'amber',
    waiting: 'amber',
    sending: 'amber',
    refunded: 'amber',
    high: 'amber',
    overdue: 'red',
    rejected: 'red',
    suspended: 'red',
    failed: 'red',
    urgent: 'red',
    revoked: 'red',
    deactivated: 'slate',
    inactive: 'slate',
    waived: 'slate',
    closed: 'slate',
    expired: 'slate',
    cancelled: 'slate',
    deleted: 'slate',
    draft: 'slate',
    low: 'slate',
  };
  return map[String(status || '').toLowerCase()] || 'slate';
}

export function prettyStatus(status = '') {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ticketRef(ticket) {
  if (!ticket) return '';
  return (
    ticket.ticketNumber ||
    `MX-${String(ticket._id || '')
      .slice(-6)
      .toUpperCase()}`
  );
}

export function fileUrl(url) {
  if (!url) return '';
  return url.startsWith('http') ? url : url;
}

export function avatarUrl(url) {
  return url || '';
}
