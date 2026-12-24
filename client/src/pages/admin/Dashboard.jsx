import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  BadgeIndianRupee,
  Building2,
  CircleDollarSign,
  LifeBuoy,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { Button, PageHeader, Select, Skeleton, StatCard } from '../../components/ui';
import { cn, compactNumber, formatDate, money, relativeTime } from '../../lib/utils';
import { CHART_COLORS, ChartTip, NoRows, Panel, SbBadge, humanizeAction } from './shared';

function KpiSkeleton() {
  return (
    <div className="card space-y-3 p-5">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-8 w-16" />
      <Skeleton className="h-3 w-32" />
    </div>
  );
}

export default function AdminDashboard() {
  const { data, loading, error, reload } = useApi('/admin/overview');
  const [chartMonths, setChartMonths] = useState('6');
  const [running, setRunning] = useState(false);
  const navigate = useNavigate();

  const revenueTrend = useMemo(() => {
    if (!data?.revenueTrend) return [];
    return data.revenueTrend.slice(-Number(chartMonths));
  }, [data, chartMonths]);

  const registrationTrend = useMemo(() => {
    if (!data?.registrationTrend) return [];
    return data.registrationTrend.slice(-Number(chartMonths));
  }, [data, chartMonths]);

  const mrr = useMemo(
    () => (data?.planMix || []).reduce((sum, plan) => sum + (Number(plan.mrr) || 0), 0),
    [data]
  );

  const runJobs = async () => {
    setRunning(true);
    try {
      const { data: result } = await api.post('/admin/jobs/run');
      const summary = result.summary || {};
      toast.success(
        `Jobs complete · ${summary.expired || 0} expired, ${summary.reminders || 0} reminders, ${summary.campaigns || 0} campaigns`
      );
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader
          eyebrow="SuperAdmin"
          title="Platform overview"
          subtitle="Loading live platform intelligence…"
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          <div className="card h-80 xl:col-span-2">
            <Skeleton className="h-full w-full" />
          </div>
          <div className="card h-80">
            <Skeleton className="h-full w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-rose-400" />
        <h2 className="mt-3 text-lg font-bold text-ink">Could not load the platform overview</h2>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
        <Button className="mt-4" onClick={reload}>
          Try again
        </Button>
      </div>
    );
  }

  const stats = data.stats;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="SuperAdmin command centre"
        title="Platform overview"
        subtitle="Live revenue, tenant health and account activity across every MessX workspace."
        actions={
          <>
            <Button variant="ghost" icon={RefreshCw} onClick={runJobs} loading={running}>
              Run billing checks
            </Button>
            <Button variant="brand" icon={Sparkles} onClick={() => navigate('/admin/communications')}>
              New announcement
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Messes"
          value={stats.messes}
          hint={`${stats.activeMesses} active · ${stats.suspendedMesses} suspended`}
          icon={Building2}
          tone="brand"
        />
        <StatCard
          label="Owners"
          value={stats.owners}
          hint={`${stats.activeOwners} active · ${stats.pendingOwners} pending`}
          icon={UserRound}
          tone="teal"
        />
        <StatCard
          label="Members"
          value={stats.members}
          hint={`${stats.activeMembers} active across all messes`}
          icon={Users}
          tone="ink"
        />
        <StatCard
          label="Platform revenue"
          value={money(stats.platformRevenueMonth)}
          hint={`${money(stats.platformRevenueYear)} this year`}
          icon={BadgeIndianRupee}
          tone="green"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
            <Wallet className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
              Mess collections
            </p>
            <p className="text-lg font-extrabold text-ink">{money(stats.messCollectionsMonth)}</p>
            <p className="text-[11px] text-slate-500">{money(stats.pendingDues)} pending dues</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <CircleDollarSign className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
              Monthly recurring revenue
            </p>
            <p className="text-lg font-extrabold text-ink">{money(mrr)}</p>
            <p className="text-[11px] text-slate-500">
              {stats.activeSubscriptions} active · {stats.trialingSubscriptions} trials
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <RefreshCw className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
              Renewals next 30 days
            </p>
            <p className="text-lg font-extrabold text-ink">{stats.renewalsSoon}</p>
            <p className="text-[11px] text-slate-500">
              {stats.expiredSubscriptions} expired · {stats.trialConversionReady} trials ready
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <LifeBuoy className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">Support queue</p>
            <p className="text-lg font-extrabold text-ink">{stats.openTickets} open</p>
            <p className="text-[11px] text-slate-500">{stats.resolvedTickets} resolved tickets</p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Revenue movement"
          subtitle="MessX subscription revenue and member collection volume."
          actions={
            <Select
              value={chartMonths}
              onChange={(e) => setChartMonths(e.target.value)}
              className="input-sm w-28"
            >
              <option value="6">6 months</option>
              <option value="12">12 months</option>
            </Select>
          }
        >
          <div className="h-[310px] px-3 pb-4 pt-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrend} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="platformFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="collectionFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  tickFormatter={(v) => compactNumber(v)}
                  width={48}
                />
                <Tooltip content={<ChartTip />} />
                <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Area
                  type="monotone"
                  dataKey="collections"
                  name="Mess collections"
                  stroke="#0d9488"
                  strokeWidth={2}
                  fill="url(#collectionFill)"
                />
                <Area
                  type="monotone"
                  dataKey="platform"
                  name="Platform revenue"
                  stroke="#f97316"
                  strokeWidth={2.5}
                  fill="url(#platformFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Plan mix" subtitle="Active and trial subscriptions by plan.">
          <div className="flex h-[220px] items-center justify-center px-4 pt-2">
            {data.planMix.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.planMix}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {data.planMix.map((item, index) => (
                      <Cell key={item._id} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTip />} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-400">No active subscriptions yet</p>
            )}
          </div>
          <div className="space-y-2.5 px-5 pb-5">
            {data.planMix.map((plan, index) => (
              <div key={plan._id} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-600">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                  />
                  <span className="truncate">{plan.name}</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  {plan.count} · {money(plan.mrr)} MRR
                </span>
              </div>
            ))}
            <Link
              to="/admin/subscriptions"
              className="mt-3 flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Manage subscriptions <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Registration growth"
          subtitle="New owners, members and messes joining the platform."
        >
          <div className="h-[280px] px-3 pb-4 pt-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={registrationTrend} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  width={28}
                />
                <Tooltip content={<ChartTip />} />
                <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Bar dataKey="owners" name="Owners" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="members" name="Members" fill="#0d9488" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="messes" name="Messes" fill="#0e1726" radius={[4, 4, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Payment health"
          subtitle="Platform payment status across all invoices."
          bodyClass="divide-y divide-slate-100"
        >
          {data.revenueStatus.length ? (
            data.revenueStatus.map((row) => (
              <div key={row.status} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <SbBadge status={row.status} />
                  <span className="text-xs text-slate-500">
                    {row.count} payment{row.count === 1 ? '' : 's'}
                  </span>
                </div>
                <span
                  className={cn(
                    'text-sm font-bold',
                    row.status === 'success' ? 'text-ink' : 'text-slate-500'
                  )}
                >
                  {money(row.amount)}
                </span>
              </div>
            ))
          ) : (
            <NoRows title="No payments yet" />
          )}
          <div className="px-5 py-4">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
                Refunded / failed exposure
              </p>
              <p className="mt-1 text-lg font-extrabold text-ink">
                {money(stats.refundedRevenue + stats.failedRevenue)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Review payment exceptions before month-end close.
              </p>
              <Link
                to="/admin/payments"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-600"
              >
                Review payments <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Recent platform activity"
          subtitle="Every sensitive administrative action is audited."
          actions={
            <Link to="/admin/security" className="text-xs font-semibold text-brand-600">
              Full audit log
            </Link>
          }
          bodyClass="divide-y divide-slate-100"
        >
          {data.recentActivities.length ? (
            data.recentActivities.slice(0, 7).map((activity) => (
              <div key={activity._id} className="flex items-start gap-3 px-5 py-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[10px] font-bold text-slate-500">
                  {activity.actorName?.slice(0, 2).toUpperCase() || 'SA'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{humanizeAction(activity.action)}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {activity.actorName || activity.actorEmail} · {activity.method} {activity.path}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400">
                  {relativeTime(activity.createdAt)}
                </span>
              </div>
            ))
          ) : (
            <NoRows
              title="No audit activity yet"
              description="Admin actions will appear here as soon as they happen."
            />
          )}
        </Panel>

        <Panel
          title="Upcoming renewals"
          subtitle="Subscriptions expiring in the next 30 days."
          actions={
            <Link to="/admin/subscriptions" className="text-xs font-semibold text-brand-600">
              View all
            </Link>
          }
          bodyClass="divide-y divide-slate-100"
        >
          {data.upcomingRenewals.length ? (
            data.upcomingRenewals.slice(0, 6).map((sub) => (
              <div key={sub._id} className="flex items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{sub.owner?.name || 'Owner'}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {sub.mess?.name} · {sub.plan?.name}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={cn(
                      'text-xs font-bold',
                      new Date(sub.currentPeriodEnd) < new Date() ? 'text-rose-600' : 'text-amber-600'
                    )}
                  >
                    {formatDate(sub.currentPeriodEnd, { year: undefined })}
                  </p>
                  <p className="text-[10px] text-slate-400">{money(sub.price)}</p>
                </div>
              </div>
            ))
          ) : (
            <NoRows
              title="No renewals soon"
              description="No subscriptions are expiring in the next 30 days."
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Recently added messes"
        subtitle="The newest workspaces on the platform."
        actions={
          <Link to="/admin/messes" className="text-xs font-semibold text-brand-600">
            Manage messes
          </Link>
        }
        bodyClass="overflow-x-auto"
      >
        <table className="w-full min-w-[640px]">
          <thead className="table-head">
            <tr>
              <th className="px-5 py-3">Mess</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3">Members</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.recentMesses.map((mess) => (
              <tr
                key={mess._id}
                className="cursor-pointer transition hover:bg-slate-50/70"
                onClick={() => navigate(`/admin/messes/${mess._id}`)}
              >
                <td className="px-5 py-3.5">
                  <p className="text-sm font-bold text-ink">{mess.name}</p>
                  <p className="text-[11px] text-slate-500">{mess.city}</p>
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-600">{mess.owner?.name || '—'}</td>
                <td className="px-4 py-3.5 text-xs font-semibold text-ink">{mess.memberCount}</td>
                <td className="px-4 py-3.5">
                  <SbBadge status={mess.status} />
                </td>
                <td className="px-4 py-3.5 text-[11px] text-slate-500">{formatDate(mess.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
