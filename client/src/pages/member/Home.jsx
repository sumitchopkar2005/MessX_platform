import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  Check,
  ChefHat,
  Clock,
  CreditCard,
  MessageSquareWarning,
  ReceiptText,
  Sparkles,
  Sunrise,
  Sunset,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { dateKey, formatDate, money, monthLabel } from '../../lib/utils';
import { EmptyState, Skeleton } from '../../components/ui';

const MEALS = [
  ['breakfast', 'Breakfast', Sunrise],
  ['lunch', 'Lunch', UtensilsCrossed],
  ['dinner', 'Dinner', Sunset],
];

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function MemberHome() {
  const { user } = useAuth();
  const summary = useApi('/billing/summary');
  const meals = useApi('/meals/today');
  const menu = useApi('/menu');
  const announcements = useApi('/announcements');
  const leaves = useApi('/leaves');
  const [record, setRecord] = useState({ breakfast: false, lunch: false, dinner: false });
  const [savingMeal, setSavingMeal] = useState(false);

  useEffect(() => {
    if (meals.data?.record) {
      setRecord({
        breakfast: meals.data.record.breakfast,
        lunch: meals.data.record.lunch,
        dinner: meals.data.record.dinner,
      });
    }
  }, [meals.data]);

  const s = summary.data || {};
  const outstanding = s.outstanding || 0;
  const currency = user?.mess?.currency || 'INR';
  const today = dateKey(new Date());
  const todayMenu = menu.data?.menus?.flatMap((m) => m.days || []).find((d) => d.date === today);
  const activeLeave = (leaves.data?.leaves || []).find(
    (l) => l.status === 'approved' && new Date(l.endDate) >= new Date(today)
  );

  const toggleMeal = async (key) => {
    const next = { ...record, [key]: !record[key] };
    setRecord(next);
    setSavingMeal(true);
    try {
      await api.post('/meals/me', next);
      toast.success(
        next[key]
          ? `${key[0].toUpperCase() + key.slice(1)} marked`
          : `${key[0].toUpperCase() + key.slice(1)} removed`
      );
      meals.reload();
    } catch (err) {
      setRecord(record);
      toast.error(errorMessage(err, 'Could not update meal'));
    } finally {
      setSavingMeal(false);
    }
  };

  const loading = summary.loading || meals.loading || menu.loading;

  if (loading && !summary.data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-48" />
        <Skeleton className="h-24" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">{greeting()}</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">
            {user?.name?.split(' ')[0]}
          </h1>
          <p className="text-xs text-slate-500">
            {user?.memberCode} · {user?.plan?.name || 'No plan'}{' '}
            {user?.plan ? `· ${money(user.plan.monthlyFee, currency)}/mo` : ''}
          </p>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-3xl bg-ink-900 p-5 text-white shadow-lift">
        <div className="surface-grid absolute inset-0 opacity-40" />
        <div className="absolute -right-12 -top-14 h-48 w-48 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="relative">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">
              {outstanding > 0 ? 'Amount due' : 'Membership'}
            </span>
            {outstanding > 0 ? (
              <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-300">
                {s.currentInvoice ? monthLabel(s.currentInvoice.month) : 'Unpaid'}
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                <Check className="h-3 w-3" /> All settled
              </span>
            )}
          </div>
          <div className="mt-2 text-[36px] font-extrabold leading-none tracking-tight">
            {outstanding > 0 ? money(outstanding, currency) : money(user?.plan?.monthlyFee || 0, currency)}
          </div>
          <p className="mt-2 text-xs text-white/40">
            {outstanding > 0
              ? `Due ${formatDate(s.currentInvoice?.dueDate || s.nextDueDate)} · ${s.unpaidCount || 1} unpaid invoice${(s.unpaidCount || 1) === 1 ? '' : 's'}`
              : `Next billing ${formatDate(s.nextDueDate)} · nothing to pay`}
          </p>
          <div className="mt-4 flex gap-2">
            <Link to="/app/payments" className="btn-brand flex-1 py-2.5 text-xs">
              {outstanding > 0 ? (
                <>
                  <CreditCard className="h-4 w-4" /> Pay now
                </>
              ) : (
                <>
                  <ReceiptText className="h-4 w-4" /> View bills
                </>
              )}
            </Link>
            <Link
              to="/app/leave"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white/80 transition hover:bg-white/10"
            >
              <CalendarCheck className="h-4 w-4" /> Leave
            </Link>
          </div>
        </div>
      </div>

      {s.pendingPayments?.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="text-xs text-amber-800">
            <p className="font-bold">Payment awaiting approval</p>
            <p className="mt-0.5 text-amber-700">
              {money(s.pendingPayments[0].amount, currency)} submitted · the owner will verify it shortly.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        <Link
          to="/app/payments"
          className="card flex flex-col items-center gap-1.5 px-2 py-3 text-center transition hover:border-brand-200"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Wallet className="h-4 w-4" />
          </span>
          <span className="text-[11px] font-semibold text-ink">Pay bill</span>
        </Link>
        <Link
          to="/app/leave"
          className="card flex flex-col items-center gap-1.5 px-2 py-3 text-center transition hover:border-brand-200"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
            <CalendarClock className="h-4 w-4" />
          </span>
          <span className="text-[11px] font-semibold text-ink">Apply leave</span>
        </Link>
        <Link
          to="/app/complaints"
          className="card flex flex-col items-center gap-1.5 px-2 py-3 text-center transition hover:border-brand-200"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <MessageSquareWarning className="h-4 w-4" />
          </span>
          <span className="text-[11px] font-semibold text-ink">Complaint</span>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="card p-3.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total paid</div>
          <div className="mt-1 text-lg font-extrabold text-ink">{money(s.totalPaid, currency)}</div>
          <div className="text-[10px] text-slate-400">{s.invoiceCount || 0} invoices</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Advance credit
          </div>
          <div className="mt-1 text-lg font-extrabold text-ink">{money(s.creditBalance, currency)}</div>
          <div className="text-[10px] text-slate-400">Applied to next bill</div>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <ChefHat className="h-4 w-4 text-brand-500" /> Today’s meals
            </h2>
            <p className="text-[11px] text-slate-400">Tell the kitchen if you’re eating</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500">
            {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
          </span>
        </div>
        {meals.data?.allowSelfAttendance === false ? (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500">
            Meal attendance is marked by the mess owner.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {MEALS.map(([key, label, Icon]) => {
              const active = record[key];
              return (
                <button
                  key={key}
                  type="button"
                  disabled={savingMeal}
                  onClick={() => toggleMeal(key)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-[11px] font-semibold transition ${
                    active
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  {active ? <Check className="h-[18px] w-[18px]" /> : <Icon className="h-[18px] w-[18px]" />}
                  {label}
                </button>
              );
            })}
          </div>
        )}
        {todayMenu && (
          <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            {todayMenu.breakfast && (
              <p>
                <span className="font-semibold text-slate-600">Breakfast:</span> {todayMenu.breakfast}
              </p>
            )}
            {todayMenu.lunch && (
              <p>
                <span className="font-semibold text-slate-600">Lunch:</span> {todayMenu.lunch}
              </p>
            )}
            {todayMenu.dinner && (
              <p>
                <span className="font-semibold text-slate-600">Dinner:</span> {todayMenu.dinner}
              </p>
            )}
            {todayMenu.special && <p className="text-brand-600">★ {todayMenu.special}</p>}
          </div>
        )}
      </div>

      {activeLeave && (
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
            <CalendarCheck className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <p className="text-xs font-bold text-ink">You’re on approved leave</p>
            <p className="text-[11px] text-slate-500">
              {formatDate(activeLeave.startDate)} → {formatDate(activeLeave.endDate)}
            </p>
          </div>
          <Link to="/app/leave" className="text-[11px] font-semibold text-brand-600">
            View
          </Link>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Sparkles className="h-4 w-4 text-brand-500" /> Announcements
          </h2>
          <Link
            to="/app/notifications"
            className="flex items-center gap-0.5 text-[11px] font-semibold text-brand-600"
          >
            All updates <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        {announcements.loading ? (
          <div className="p-4">
            <Skeleton className="h-16" />
          </div>
        ) : !(announcements.data?.announcements || []).length ? (
          <EmptyState
            icon={Sparkles}
            title="No announcements"
            description="Important mess updates will show up here."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {announcements.data.announcements.slice(0, 3).map((a) => (
              <div key={a._id} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-ink">{a.title}</p>
                  {a.priority === 'urgent' && <span className="badge-red">Urgent</span>}
                  {a.pinned && <span className="badge-brand">Pinned</span>}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{a.body}</p>
                <p className="mt-1 text-[10px] text-slate-400">{formatDate(a.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 pb-2">
        <Link to="/app/menu" className="card flex items-center gap-2.5 p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <UtensilsCrossed className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[11px] font-bold text-ink">Food menu</p>
            <p className="text-[10px] text-slate-400">This week</p>
          </div>
        </Link>
        <Link to="/app/attendance" className="card flex items-center gap-2.5 p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink-50 text-ink-700">
            <ChefHat className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[11px] font-bold text-ink">Attendance</p>
            <p className="text-[10px] text-slate-400">Meal history</p>
          </div>
        </Link>
      </div>
    </div>
  );
}
