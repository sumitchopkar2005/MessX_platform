import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  ExternalLink,
  MessageSquareWarning,
  PauseCircle,
  PlayCircle,
  ReceiptText,
  Users,
  Wallet,
} from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { Button, Modal, PageHeader, Skeleton, StatCard, Textarea } from '../../components/ui';
import { cn, compactNumber, formatDate, money, relativeTime } from '../../lib/utils';
import { ChartTip, NoRows, Panel, SbBadge } from './shared';

export default function AdminMessDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi(`/admin/messes/${id}`);
  const [statusModal, setStatusModal] = useState(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const changeStatus = async () => {
    setSaving(true);
    try {
      await api.patch(`/admin/messes/${id}/status`, { status: statusModal, reason });
      toast.success(`Mess marked ${statusModal}`);
      setStatusModal(null);
      setReason('');
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div>
        <PageHeader eyebrow="Mess workspace" title="Loading workspace…" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card h-28 p-5">
              <Skeleton className="h-full w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-semibold text-rose-600">{error || 'Mess not found'}</p>
        <Button className="mt-4" onClick={() => navigate('/admin/messes')}>
          Back to messes
        </Button>
      </div>
    );
  }

  const { mess, members, finance, operations, subscriptions, platformPayments, trend, auditTrail } = data;
  const invoiceTotal = (finance.invoices || []).reduce((sum, row) => sum + (row.count || 0), 0);
  const subscription = subscriptions?.[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => navigate('/admin/messes')}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All messes
        </button>
        <div className="flex flex-wrap gap-2">
          {mess.status === 'active' ? (
            <Button variant="ghost" icon={PauseCircle} onClick={() => setStatusModal('suspended')}>
              Suspend
            </Button>
          ) : (
            <Button variant="brand" icon={PlayCircle} onClick={() => setStatusModal('active')}>
              Activate
            </Button>
          )}
          <Button
            variant="ghost"
            icon={ExternalLink}
            onClick={() => navigate(`/admin/owners?owner=${mess.owner?._id}`)}
          >
            Owner profile
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl bg-ink p-6 text-white shadow-lift sm:p-7">
        <div className="relative">
          <div className="absolute -right-12 -top-20 h-48 w-48 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-300">
                <Building2 className="h-3.5 w-3.5" /> Tenant workspace
              </p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{mess.name}</h1>
              <p className="mt-1 text-sm text-white/45">
                {mess.city || 'No city'} · {mess.address || 'No address on file'}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <SbBadge status={mess.status} />
                {subscription ? (
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white/70">
                    {subscription.plan?.name} · {subscription.status}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
                    No active plan
                  </span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-5 text-right sm:gap-8">
              <div>
                <p className="text-[10px] uppercase tracking-[0.12em] text-white/35">Members</p>
                <p className="mt-1 text-2xl font-extrabold">{members.total}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.12em] text-white/35">This month</p>
                <p className="mt-1 text-2xl font-extrabold">{money(finance.collectionMonth)}</p>
              </div>
            </div>
          </div>
          {mess.statusReason && mess.status !== 'active' && (
            <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200">
              Status note: {mess.statusReason} · {formatDate(mess.statusChangedAt)}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active members"
          value={members.active}
          hint={`${members.suspended} suspended · ${members.inactive} inactive`}
          icon={Users}
          tone="teal"
        />
        <StatCard
          label="Outstanding dues"
          value={money(finance.dues)}
          hint={`${invoiceTotal} invoices generated`}
          icon={ReceiptText}
          tone={finance.dues > 0 ? 'amber' : 'green'}
        />
        <StatCard
          label="Collections this month"
          value={money(finance.collectionMonth)}
          hint={`${money(finance.collectionTotal)} lifetime`}
          icon={Wallet}
          tone="green"
        />
        <StatCard
          label="Expenses this month"
          value={money(finance.expenseMonth)}
          hint={`${money(finance.expenseTotal)} lifetime`}
          icon={CalendarClock}
          tone="ink"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Collections vs expenses"
          subtitle="Six-month operating performance for this mess."
        >
          <div className="h-[300px] px-3 pb-4 pt-5">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend}>
                <defs>
                  <linearGradient id="messCollections" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.23} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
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
                  width={45}
                />
                <Tooltip content={<ChartTip />} />
                <Area
                  type="monotone"
                  dataKey="collections"
                  name="Collections"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  fill="url(#messCollections)"
                />
                <Line
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="#f97316"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Owner & operations"
          subtitle="Accountability and current operational load."
          bodyClass="p-5 space-y-4"
        >
          <div className="rounded-2xl bg-slate-50 p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">
                {mess.owner?.name?.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{mess.owner?.name}</p>
                <p className="truncate text-[11px] text-slate-500">{mess.owner?.email}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">Owner status</span>
              <SbBadge status={mess.owner?.status} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Pending leaves</p>
              <p className="mt-1 text-lg font-extrabold text-ink">{operations.pendingLeaves}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Open complaints</p>
              <p className="mt-1 text-lg font-extrabold text-ink">{operations.openComplaints}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Mess plans</p>
              <p className="mt-1 text-lg font-extrabold text-ink">{operations.planCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Support tickets</p>
              <p className="mt-1 text-lg font-extrabold text-ink">{operations.supportCount}</p>
            </div>
          </div>
          {operations.openComplaints > 0 && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[11px] text-amber-700">
              <MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0" /> This mess has unresolved member
              complaints.
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel
          title="Subscription"
          subtitle="Platform plan and renewal health."
          actions={
            subscription && (
              <Link className="text-xs font-semibold text-brand-600" to="/admin/subscriptions">
                Manage
              </Link>
            )
          }
        >
          {subscription ? (
            <div className="space-y-4 p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-lg font-extrabold text-ink">{subscription.plan?.name}</p>
                  <p className="text-xs capitalize text-slate-500">
                    {subscription.billingCycle} · {subscription.status}
                  </p>
                </div>
                <p className="text-lg font-extrabold text-ink">{money(subscription.price)}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Period start</p>
                  <p className="mt-1 font-semibold text-slate-700">
                    {formatDate(subscription.currentPeriodStart)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Renews / expires</p>
                  <p className="mt-1 font-semibold text-slate-700">
                    {formatDate(subscription.currentPeriodEnd)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Auto-renew is {subscription.autoRenew ? 'enabled' : 'disabled'}.
              </p>
            </div>
          ) : (
            <NoRows
              title="No platform subscription"
              description="Create a plan for this owner from the subscriptions page."
            />
          )}
        </Panel>

        <Panel
          title="Recent member payments"
          subtitle="Latest approved or submitted collections."
          bodyClass="divide-y divide-slate-100"
        >
          {operations.recentPayments?.length ? (
            operations.recentPayments.map((payment) => (
              <div key={payment._id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">
                    {payment.member?.name || 'Member'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {formatDate(payment.createdAt)} · {payment.method}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-ink">{money(payment.amount)}</p>
                  <SbBadge status={payment.status} />
                </div>
              </div>
            ))
          ) : (
            <NoRows title="No payments yet" />
          )}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel
          title="Recent members"
          subtitle={`${members.active} active · ${members.suspended} suspended · ${members.pending} pending`}
          actions={
            <button
              type="button"
              className="text-xs font-semibold text-brand-600"
              onClick={() => navigate(`/admin/members?mess=${mess._id}`)}
            >
              View all
            </button>
          }
          bodyClass="divide-y divide-slate-100"
        >
          {operations.recentMembers?.length ? (
            operations.recentMembers.map((member) => (
              <div key={member._id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                  {member.name?.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">{member.name}</p>
                  <p className="truncate text-[10px] text-slate-400">
                    {member.memberCode} · {member.email}
                  </p>
                </div>
                <SbBadge status={member.status} />
              </div>
            ))
          ) : (
            <NoRows title="No members" />
          )}
        </Panel>

        <Panel
          title="Platform payment history"
          subtitle="MessX subscription charges for this tenant."
          bodyClass="divide-y divide-slate-100"
        >
          {platformPayments?.length ? (
            platformPayments.map((payment) => (
              <div key={payment._id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-xs font-semibold text-ink">{payment.invoiceNumber}</p>
                  <p className="text-[10px] text-slate-400">
                    {formatDate(payment.paidAt || payment.createdAt)} · {payment.method}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-ink">{money(payment.amount)}</p>
                  <SbBadge status={payment.status} />
                </div>
              </div>
            ))
          ) : (
            <NoRows title="No platform payments" />
          )}
        </Panel>
      </div>

      <Panel
        title="Audit trail"
        subtitle="Recent administrative changes affecting this mess."
        bodyClass="divide-y divide-slate-100"
      >
        {auditTrail?.length ? (
          auditTrail.map((entry) => (
            <div key={entry._id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="text-xs font-semibold text-ink">{entry.action.replace(/[._]/g, ' ')}</p>
                <p className="text-[10px] text-slate-400">
                  {entry.actorName || entry.actorEmail} · {entry.method} {entry.path}
                </p>
              </div>
              <span className="text-[10px] text-slate-400">{relativeTime(entry.createdAt)}</span>
            </div>
          ))
        ) : (
          <NoRows title="No audit events" description="Changes to this mess will be recorded here." />
        )}
      </Panel>

      <Modal
        open={Boolean(statusModal)}
        onClose={() => setStatusModal(null)}
        title={statusModal === 'active' ? 'Reactivate mess' : 'Suspend mess'}
        subtitle={mess.name}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStatusModal(null)}>
              Cancel
            </Button>
            <Button
              variant={statusModal === 'active' ? 'brand' : 'danger'}
              loading={saving}
              onClick={changeStatus}
            >
              {statusModal === 'active' ? 'Restore access' : 'Suspend mess'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {statusModal === 'active'
            ? 'Restore owner and member access to this workspace.'
            : 'Access will be blocked while platform records remain intact.'}
        </p>
        <Textarea
          label="Reason / note"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-4"
        />
      </Modal>

      <div className={cn('text-center text-[10px] text-slate-400', !auditTrail?.length && 'pt-1')}>
        Mess ID {mess._id} · created {formatDate(mess.createdAt)}
      </div>
    </div>
  );
}
