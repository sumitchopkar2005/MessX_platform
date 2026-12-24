import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  CheckCircle2,
  ChevronRight,
  Clock,
  Mail,
  Megaphone,
  MessageCircle,
  MessageSquareWarning,
  ReceiptText,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  UtensilsCrossed,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { cn, relativeTime, statusTone } from '../lib/utils';
import { Drawer, EmptyState, Spinner } from './ui';

const TYPE_META = {
  payment_due: { icon: Wallet, tone: 'amber', label: 'Payment due' },
  payment_overdue: { icon: Wallet, tone: 'red', label: 'Overdue' },
  payment_submitted: { icon: Clock, tone: 'amber', label: 'Payment submitted' },
  payment_approved: { icon: CheckCircle2, tone: 'green', label: 'Payment approved' },
  payment_rejected: { icon: XCircle, tone: 'red', label: 'Payment rejected' },
  invoice: { icon: ReceiptText, tone: 'brand', label: 'Invoice' },
  leave_requested: { icon: CalendarClock, tone: 'amber', label: 'Leave request' },
  leave_approved: { icon: CalendarCheck, tone: 'green', label: 'Leave approved' },
  leave_rejected: { icon: CalendarX, tone: 'red', label: 'Leave rejected' },
  renewal: { icon: RefreshCw, tone: 'brand', label: 'Renewal' },
  menu_updated: { icon: UtensilsCrossed, tone: 'brand', label: 'Menu' },
  announcement: { icon: Megaphone, tone: 'brand', label: 'Announcement' },
  complaint_update: { icon: MessageSquareWarning, tone: 'amber', label: 'Complaint' },
  welcome: { icon: Sparkles, tone: 'brand', label: 'Welcome' },
  member_joined: { icon: UserPlus, tone: 'green', label: 'New member' },
  account: { icon: Shield, tone: 'slate', label: 'Account' },
  test: { icon: BellRing, tone: 'slate', label: 'Test' },
};

const TONES = {
  brand: 'bg-brand-50 text-brand-600',
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-rose-50 text-rose-600',
  slate: 'bg-slate-100 text-slate-500',
};

function TypeIcon({ type, tone, className }) {
  const meta = TYPE_META[type] || { icon: Bell, tone: 'slate' };
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
        TONES[tone || meta.tone],
        className
      )}
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

function ChannelDots({ channels }) {
  if (!channels) return null;
  const items = [
    ['inapp', Bell],
    ['email', Mail],
    ['whatsapp', MessageCircle],
    ['push', BellRing],
  ];
  return (
    <div className="mt-1.5 flex items-center gap-2">
      {items.map(([key, Icon]) => {
        const state = channels[key];
        if (!state || state.status === 'skipped') return null;
        const tone =
          state.status === 'sent'
            ? 'text-emerald-500'
            : state.status === 'simulated'
              ? 'text-amber-500'
              : 'text-rose-400';
        return (
          <span
            key={key}
            title={`${key}: ${state.status}`}
            className={cn('inline-flex items-center gap-0.5 text-[10px]', tone)}
          >
            <Icon className="h-3 w-3" />
          </span>
        );
      })}
    </div>
  );
}

export function NotificationBell({ dark = false }) {
  const { unread, setDrawerOpen } = useNotifications();
  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      className={cn(
        'relative inline-flex h-10 w-10 items-center justify-center rounded-xl border transition',
        dark
          ? 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
          : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-ink'
      )}
      aria-label="Notifications"
    >
      <Bell className="h-[18px] w-[18px]" />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  );
}

export function NotificationDrawer() {
  const {
    drawerOpen,
    setDrawerOpen,
    notifications,
    fetchAll,
    loading,
    error,
    markRead,
    markAllRead,
    unread,
  } = useNotifications();
  const navigate = useNavigate();

  useEffect(() => {
    if (drawerOpen) fetchAll();
  }, [drawerOpen, fetchAll]);

  return (
    <Drawer
      open={drawerOpen}
      onClose={() => setDrawerOpen(false)}
      title="Notifications"
      subtitle={unread ? `${unread} unread update${unread === 1 ? '' : 's'}` : 'You are all caught up'}
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className="text-xs font-semibold text-slate-500 hover:text-ink"
            onClick={() => setDrawerOpen(false)}
          >
            Close
          </button>
          <button
            type="button"
            className="text-xs font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
            disabled={!unread}
            onClick={markAllRead}
          >
            Mark all as read
          </button>
        </div>
      }
    >
      {error && (
        <div
          role="alert"
          className="mx-4 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}
      {loading && !notifications.length ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : !notifications.length ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Bills, payment updates, leave decisions and announcements will appear here."
        />
      ) : (
        <div className="divide-y divide-slate-100">
          {notifications.map((n) => (
            <button
              key={n._id}
              type="button"
              onClick={() => {
                markRead(n._id);
                setDrawerOpen(false);
                if (n.url) navigate(n.url);
              }}
              className={cn(
                'flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-slate-50',
                !n.readAt && 'bg-brand-50/40'
              )}
            >
              <TypeIcon type={n.type} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={cn(
                      'text-sm leading-snug',
                      n.readAt ? 'font-semibold text-slate-700' : 'font-bold text-ink'
                    )}
                  >
                    {n.title}
                  </p>
                  {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                </div>
                {n.body && (
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">{n.body}</p>
                )}
                <div className="mt-1 flex items-end justify-between gap-2">
                  <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    {relativeTime(n.createdAt)}
                  </span>
                  <ChannelDots channels={n.channels} />
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </Drawer>
  );
}

export function NotificationHistory() {
  const { notifications, fetchAll, loading, error, markRead, markAllRead, remove, unread } =
    useNotifications();
  const navigate = useNavigate();

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="section-title">All notifications</h2>
          <p className="text-xs text-slate-500">Delivery status across in-app, email, WhatsApp and push.</p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          disabled={!unread}
          className="text-xs font-semibold text-brand-600 disabled:text-slate-300"
        >
          Mark all read
        </button>
      </div>
      {error && (
        <div role="alert" className="px-5 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {loading && !notifications.length ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : !notifications.length ? (
        <EmptyState
          icon={Bell}
          title="Nothing here yet"
          description="Notifications will appear as soon as activity happens in your mess."
        />
      ) : (
        <div className="divide-y divide-slate-100">
          {notifications.map((n) => (
            <div
              key={n._id}
              className={cn(
                'group flex cursor-pointer items-start gap-3 px-5 py-4 transition hover:bg-slate-50',
                !n.readAt && 'bg-brand-50/30'
              )}
              onClick={() => {
                markRead(n._id);
                if (n.url) navigate(n.url);
              }}
            >
              <TypeIcon type={n.type} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className={cn(
                      'text-sm',
                      n.readAt ? 'font-semibold text-slate-700' : 'font-bold text-ink'
                    )}
                  >
                    {n.title}
                  </p>
                  <span className={cn('badge', `badge-${statusTone('open')}`)}>
                    {TYPE_META[n.type]?.label || 'Update'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{n.body}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] uppercase tracking-wide text-slate-400">
                  <span>{relativeTime(n.createdAt)}</span>
                  {['email', 'whatsapp', 'push'].map((ch) => {
                    const state = n.channels?.[ch];
                    if (!state || state.status === 'skipped') return null;
                    return (
                      <span
                        key={ch}
                        className={cn(
                          state.status === 'sent'
                            ? 'text-emerald-600'
                            : state.status === 'simulated'
                              ? 'text-amber-600'
                              : 'text-rose-500'
                        )}
                      >
                        {ch}: {state.status}
                      </span>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                {!n.readAt && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                <button
                  type="button"
                  className="rounded-lg p-1.5 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(n._id);
                  }}
                  aria-label="Delete notification"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
