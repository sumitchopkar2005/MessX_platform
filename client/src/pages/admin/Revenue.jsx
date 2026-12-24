import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, BadgeIndianRupee, CircleDollarSign, ReceiptText, Wallet } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { Button, PageHeader, Skeleton, StatCard, Tabs } from '../../components/ui';
import { compactNumber, money } from '../../lib/utils';
import { CHART_COLORS, ChartTip, NoRows, Panel } from './shared';

const PERIOD_TABS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

const METHOD_LABELS = {
  manual: 'Manual',
  upi: 'UPI',
  bank: 'Bank transfer',
  card: 'Card',
  netbanking: 'Net banking',
  gateway: 'Gateway',
  other: 'Other',
};

export default function AdminRevenue() {
  const { data, loading, error } = useApi('/admin/revenue');
  const [period, setPeriod] = useState('monthly');
  const navigate = useNavigate();

  const series = useMemo(() => {
    if (!data) return [];
    if (period === 'quarterly') return data.quarterly;
    if (period === 'yearly') return data.yearly;
    return data.monthly;
  }, [data, period]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader eyebrow="Revenue" title="Revenue intelligence" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card h-28">
              <Skeleton className="h-full w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (error || !data)
    return (
      <div className="card p-8 text-center text-sm text-rose-600">{error || 'Could not load revenue'}</div>
    );

  const { summary } = data;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Revenue"
        title="Revenue intelligence"
        subtitle="MessX subscription income and member collections — deliberately separated, never blended."
        actions={
          <Button variant="brand" icon={ReceiptText} onClick={() => navigate('/admin/payments')}>
            Open payments
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Platform revenue"
          value={money(summary.totalPlatform)}
          hint="Lifetime successful MessX invoices"
          icon={BadgeIndianRupee}
          tone="brand"
        />
        <StatCard
          label="This month"
          value={money(summary.thisMonth)}
          hint={`${money(summary.thisYear)} this year`}
          icon={CircleDollarSign}
          tone="green"
        />
        <StatCard
          label="Mess collections"
          value={money(summary.totalCollections)}
          hint="Member payments, not MessX revenue"
          icon={Wallet}
          tone="teal"
        />
        <StatCard
          label="Successful payments"
          value={summary.successfulPayments}
          hint={`${money(summary.pending)} pending · ${money(summary.failed)} failed`}
          icon={ReceiptText}
          tone="ink"
        />
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-xs leading-relaxed text-teal-800">
        <Wallet className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <span className="font-bold">Accounting note:</span> platform revenue is money paid to MessX for
          owner subscriptions. Mess collections are member-to-mess payments and are shown here only for
          ecosystem visibility.
        </p>
      </div>

      <Panel
        title="Revenue trend"
        subtitle="Compare MessX income with total member collection volume."
        actions={<Tabs tabs={PERIOD_TABS} value={period} onChange={setPeriod} className="w-fit" />}
      >
        <div className="h-[330px] px-3 pb-4 pt-5">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 4, right: 15, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10, fill: '#94a3b8' }}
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
              <Line
                type="monotone"
                dataKey="platform"
                name="MessX platform revenue"
                stroke="#f97316"
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
              />
              <Line
                type="monotone"
                dataKey="collections"
                name="Mess collections"
                stroke="#0d9488"
                strokeWidth={2}
                dot={{ r: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Platform revenue by period"
          subtitle="Invoiced subscription revenue only."
          bodyClass="overflow-x-auto"
        >
          <table className="w-full min-w-[500px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Period</th>
                <th className="px-4 py-3 text-right">Platform revenue</th>
                <th className="px-4 py-3 text-right">Mess collections</th>
                <th className="px-4 py-3 text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...series].reverse().map((row) => {
                const total = row.platform + row.collections;
                return (
                  <tr key={row.key} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs font-semibold text-ink">{row.label}</td>
                    <td className="px-4 py-3 text-right text-xs font-bold text-ink">{money(row.platform)}</td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600">{money(row.collections)}</td>
                    <td className="px-4 py-3 text-right text-[11px] text-slate-400">
                      {total ? `${Math.round((row.platform / total) * 100)}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>

        <Panel title="Payment methods" subtitle="Successful platform payments by channel.">
          <div className="h-[210px] px-4 pt-3">
            {data.methods.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.methods}
                    dataKey="amount"
                    nameKey="method"
                    innerRadius={50}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {data.methods.map((entry, index) => (
                      <Cell key={entry.method} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value, name) => [money(value), METHOD_LABELS[name] || name]} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No successful payments yet
              </div>
            )}
          </div>
          <div className="space-y-2 px-5 pb-5">
            {data.methods.map((method, index) => (
              <div key={method.method} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-600">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                  />
                  {METHOD_LABELS[method.method] || method.method}
                </span>
                <span className="font-semibold text-ink">
                  {money(method.amount)} <span className="font-normal text-slate-400">({method.count})</span>
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel
          title="Top revenue owners"
          subtitle="Highest lifetime platform contribution."
          bodyClass="divide-y divide-slate-100"
        >
          {data.topOwners.length ? (
            data.topOwners.map((owner, index) => (
              <div key={owner._id} className="flex items-center gap-3 px-5 py-3.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-ink">{owner.name}</p>
                  <p className="truncate text-[10px] text-slate-400">
                    {owner.email} · {owner.count} payment{owner.count === 1 ? '' : 's'}
                  </p>
                </div>
                <span className="text-xs font-bold text-ink">{money(owner.total)}</span>
              </div>
            ))
          ) : (
            <NoRows title="No owner revenue yet" />
          )}
        </Panel>

        <Panel
          title="Payment exceptions"
          subtitle="Amounts requiring reconciliation."
          bodyClass="p-5 space-y-3"
        >
          {[
            ['Pending', summary.pending, 'amber'],
            ['Failed', summary.failed, 'red'],
            ['Refunded', summary.refunded, 'slate'],
          ].map(([label, value, tone]) => (
            <div
              key={label}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${tone === 'red' ? 'bg-rose-500' : tone === 'amber' ? 'bg-amber-500' : 'bg-slate-400'}`}
                />
                <span className="text-xs font-semibold text-slate-700">{label}</span>
              </div>
              <span className="text-sm font-extrabold text-ink">{money(value)}</span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => navigate('/admin/payments')}
            className="flex items-center gap-1 pt-1 text-xs font-semibold text-brand-600"
          >
            Reconcile in payments <ArrowUpRight className="h-3 w-3" />
          </button>
        </Panel>
      </div>

      <Panel title="Revenue mix" subtitle="Platform revenue as a share of total money movement.">
        <div className="h-[260px] px-3 pb-4 pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series.slice(-6)} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10, fill: '#94a3b8' }}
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
              <Bar
                dataKey="platform"
                name="Platform revenue"
                stackId="a"
                fill="#f97316"
                radius={[0, 0, 0, 0]}
                maxBarSize={48}
              />
              <Bar
                dataKey="collections"
                name="Mess collections"
                stackId="a"
                fill="#0d9488"
                radius={[4, 4, 0, 0]}
                maxBarSize={48}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  );
}
