import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  CalendarClock,
  ChefHat,
  CircleDollarSign,
  Clock,
  CreditCard,
  Play,
  ReceiptText,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { formatDate, money, monthLabel } from '../../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  PageHeader,
  ProgressBar,
  Skeleton,
  StatCard,
} from '../../components/ui';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 12px 30px -12px rgba(15,23,42,.25)',
  fontSize: 12,
};

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, reload } = useApi('/mess/dashboard');
  const [running, setRunning] = useState(false);

  const stats = data?.stats;
  const trend = data?.revenueTrend || [];
  const growth = data?.memberGrowth || [];
  const currency = user?.mess?.currency || 'INR';

  const runJobs = async () => {
    setRunning(true);
    try {
      const { data: res } = await api.post('/billing/run-jobs');
      const s = res.summary || {};
      toast.success(
        `Billing jobs complete · ${s.invoicesCreated || 0} invoices · ${s.reminders || 0} reminders`
      );
      reload();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not run billing jobs'));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow={stats?.monthLabel ? `Billing cycle · ${stats.monthLabel}` : 'Overview'}
        title={`${greeting()}, ${user?.name?.split(' ')[0] || 'there'}`}
        subtitle={`Here's how ${user?.mess?.name || 'your mess'} is performing today.`}
        actions={
          <>
            <Button variant="ghost" icon={Play} loading={running} onClick={runJobs}>
              Run billing jobs
            </Button>
            <Link to="/owner/billing" className="btn-brand">
              Billing <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        }
      />

      {loading && !data ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-64 lg:col-span-5" />
          <Skeleton className="h-64 lg:col-span-7" />
          <Skeleton className="h-72 lg:col-span-8" />
          <Skeleton className="h-72 lg:col-span-4" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="relative overflow-hidden rounded-2xl bg-ink-900 p-5 text-white shadow-lift lg:col-span-5 sm:p-6">
              <div className="surface-grid absolute inset-0 opacity-40" />
              <div className="absolute -right-14 -top-16 h-52 w-52 rounded-full bg-brand-500/25 blur-3xl" />
              <div className="relative">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">
                    Collected · {stats?.monthLabel}
                  </span>
                  <span className="flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-1 text-[10px] font-bold text-emerald-300">
                    <TrendingUp className="h-3 w-3" /> {stats?.collectionRate || 0}% collected
                  </span>
                </div>
                <div className="mt-3 text-[34px] font-extrabold tracking-tight">
                  {money(stats?.collected, currency)}
                </div>
                <p className="mt-1 text-xs text-white/40">
                  of {money(stats?.billed, currency)} billed this month
                </p>
                <div className="mt-5">
                  <ProgressBar value={stats?.collectionRate || 0} tone="brand" className="bg-white/10" />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-xs">
                  <div>
                    <div className="text-white/40">Paid</div>
                    <div className="mt-0.5 font-bold">{money(stats?.paidAmount, currency)}</div>
                  </div>
                  <div>
                    <div className="text-white/40">Expenses</div>
                    <div className="mt-0.5 font-bold">{money(stats?.expenses, currency)}</div>
                  </div>
                  <div>
                    <div className="text-white/40">Net</div>
                    <div
                      className={`mt-0.5 font-bold ${(stats?.net || 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}
                    >
                      {(stats?.net || 0) >= 0 ? '+' : ''}
                      {money(stats?.net, currency)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:col-span-7">
              <StatCard
                label="Active members"
                value={stats?.activeMembers ?? 0}
                hint={`${stats?.inactiveMembers ?? 0} inactive`}
                icon={Users}
                tone="ink"
              />
              <StatCard
                label="Outstanding dues"
                value={money(stats?.outstanding, currency)}
                hint="Across all unpaid invoices"
                icon={CircleDollarSign}
                tone={stats?.outstanding > 0 ? 'amber' : 'green'}
              />
              <StatCard
                label="Pending payments"
                value={stats?.pendingPaymentCount ?? 0}
                hint={`${money(stats?.pendingPaymentAmount, currency)} awaiting review`}
                icon={Wallet}
                tone={stats?.pendingPaymentCount ? 'brand' : 'green'}
              />
              <StatCard
                label="Open complaints"
                value={stats?.openComplaints ?? 0}
                hint={`${stats?.pendingLeaves ?? 0} leave request${stats?.pendingLeaves === 1 ? '' : 's'} pending`}
                icon={ReceiptText}
                tone={stats?.openComplaints ? 'red' : 'green'}
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="card p-5 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="section-title">Revenue vs expenses</h2>
                  <p className="text-xs text-slate-500">Last 6 billing cycles</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-brand-500" /> Collected
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-ink-700" /> Expenses
                  </span>
                </div>
              </div>
              <div className="mt-5 h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f97316" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="exp" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#182234" stopOpacity={0.16} />
                        <stop offset="100%" stopColor="#182234" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value, name) => [
                        money(value, currency),
                        name === 'collected' ? 'Collected' : 'Expenses',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="collected"
                      stroke="#f97316"
                      strokeWidth={2.5}
                      fill="url(#rev)"
                    />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      stroke="#182234"
                      strokeWidth={2}
                      fill="url(#exp)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-4">
              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="section-title">Today’s meals</h2>
                  <span className="badge-slate">
                    {new Date().toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                </div>
                <div className="mt-4 space-y-3">
                  {[
                    ['Breakfast', stats?.todayMeals?.breakfast, 'bg-amber-400'],
                    ['Lunch', stats?.todayMeals?.lunch, 'bg-brand-500'],
                    ['Dinner', stats?.todayMeals?.dinner, 'bg-teal-500'],
                  ].map(([label, value, color]) => (
                    <div key={label}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-semibold text-slate-600">
                          <span className={`h-2 w-2 rounded-full ${color}`} />
                          {label}
                        </span>
                        <span className="font-bold text-ink">
                          {value || 0} / {stats?.activeMembers || 0}
                        </span>
                      </div>
                      <ProgressBar
                        value={stats?.activeMembers ? ((value || 0) / stats.activeMembers) * 100 : 0}
                        tone="brand"
                        className="mt-1.5"
                      />
                    </div>
                  ))}
                </div>
                <Link
                  to="/owner/attendance"
                  className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                >
                  <span className="flex items-center gap-2">
                    <ChefHat className="h-4 w-4 text-brand-500" /> Mark attendance
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="section-title">New members</h2>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    6 months
                  </span>
                </div>
                <div className="mt-3 h-[110px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={growth} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 9, fill: '#94a3b8' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(v) => [`${v} joined`, '']}
                        labelStyle={{ display: 'none' }}
                      />
                      <Bar dataKey="joined" fill="#f97316" radius={[5, 5, 0, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="card overflow-hidden lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="section-title">Upcoming dues</h2>
                  <p className="text-xs text-slate-500">Invoices waiting for payment</p>
                </div>
                <Link
                  to="/owner/billing"
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  View all
                </Link>
              </div>
              {!data?.upcomingDues?.length ? (
                <EmptyState
                  icon={CircleDollarSign}
                  title="No pending dues"
                  description="Every invoice is settled. Nice work!"
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.upcomingDues.map((inv) => (
                    <div key={inv._id} className="flex items-center gap-3 px-5 py-3">
                      <Avatar name={inv.member?.name} src={inv.member?.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {inv.member?.name || 'Member'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {monthLabel(inv.month)} · due {formatDate(inv.dueDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-ink">{money(inv.dueAmount, currency)}</div>
                        <Badge status={inv.status} className="mt-0.5" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card overflow-hidden lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="section-title">Latest payments</h2>
                  <p className="text-xs text-slate-500">Fresh activity from members</p>
                </div>
                <Link
                  to="/owner/payments"
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  Review
                </Link>
              </div>
              {!data?.recentPayments?.length ? (
                <EmptyState
                  icon={CreditCard}
                  title="No payments yet"
                  description="Payments submitted by members will show up here."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentPayments.slice(0, 4).map((p) => (
                    <div key={p._id} className="flex items-center gap-3 px-5 py-3">
                      <Avatar name={p.member?.name} src={p.member?.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {p.member?.name || 'Member'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {p.method?.toUpperCase()} · {formatDate(p.createdAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-ink">{money(p.amount, currency)}</div>
                        <Badge status={p.status} className="mt-0.5" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5" /> {data?.recentLeaves?.length || 0} recent leave updates
                  </span>
                  <Link to="/owner/leaves" className="font-semibold text-brand-600">
                    Manage
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {!!data?.recentLeaves?.length && (
            <div className="card px-5 py-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="section-title">Recent leave requests</h2>
                <Link to="/owner/leaves" className="text-xs font-semibold text-brand-600">
                  All leaves
                </Link>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.recentLeaves.slice(0, 3).map((l) => (
                  <div
                    key={l._id}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-brand-500">
                      <CalendarClock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink">{l.member?.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {l.days} day{l.days === 1 ? '' : 's'} · {formatDate(l.startDate)}
                      </p>
                    </div>
                    <Badge status={l.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
