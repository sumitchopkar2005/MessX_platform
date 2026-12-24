import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { BellRing, CalendarClock, Plus, RefreshCw, Repeat, XCircle } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import {
  Button,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  StatCard,
  Tabs,
  Textarea,
} from '../../components/ui';
import { cn, formatDate, money } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, useDebounced } from './shared';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'trialing', label: 'Trialing' },
  { value: 'past_due', label: 'Past due' },
  { value: 'expired', label: 'Expired' },
  { value: 'pending', label: 'Pending' },
  { value: 'cancelled', label: 'Cancelled' },
];

const emptyCreate = {
  ownerId: '',
  messId: '',
  planId: '',
  billingCycle: 'monthly',
  trialDays: 0,
  price: '',
  discount: 0,
  recordPayment: false,
  paymentMethod: 'manual',
  paymentStatus: 'success',
  autoRenew: true,
  notes: '',
};

export default function AdminSubscriptions() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState('all');
  const [expiring, setExpiring] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreate);
  const [renewTarget, setRenewTarget] = useState(null);
  const [renewForm, setRenewForm] = useState({
    billingCycle: 'monthly',
    amount: '',
    method: 'manual',
    reference: '',
    status: 'success',
    notes: '',
  });
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [reminding, setReminding] = useState(null);

  const query = new URLSearchParams({
    page,
    limit: 15,
    status,
    search: debouncedSearch,
    expiring,
  }).toString();
  const { data, loading, error, reload } = useApi(`/admin/subscriptions?${query}`);
  const { data: ownerData } = useApi('/admin/owners?limit=100&status=all');
  const { data: planData } = useApi('/admin/platform-plans');

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, expiring]);

  const summary = useMemo(() => data?.summary || {}, [data]);
  const selectedOwner = useMemo(
    () => ownerData?.items?.find((owner) => owner._id === createForm.ownerId),
    [ownerData, createForm.ownerId]
  );

  const createSubscription = async () => {
    if (!createForm.ownerId) return toast.error('Choose an owner');
    if (!createForm.planId) return toast.error('Choose a plan');
    if (!createForm.messId) return toast.error('Choose a mess');
    setSaving(true);
    try {
      await api.post('/admin/subscriptions', {
        ownerId: createForm.ownerId,
        messId: createForm.messId,
        planId: createForm.planId,
        billingCycle: createForm.billingCycle,
        trialDays: Number(createForm.trialDays || 0),
        ...(createForm.price !== '' ? { price: Number(createForm.price) } : {}),
        discount: Number(createForm.discount || 0),
        recordPayment: createForm.recordPayment,
        paymentMethod: createForm.paymentMethod,
        paymentStatus: createForm.paymentStatus,
        autoRenew: createForm.autoRenew,
        notes: createForm.notes,
      });
      toast.success('Subscription created');
      setCreateOpen(false);
      setCreateForm(emptyCreate);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openRenew = (sub) => {
    setRenewTarget(sub);
    setRenewForm({
      billingCycle: sub.billingCycle || 'monthly',
      amount: sub.price || '',
      method: 'manual',
      reference: '',
      status: 'success',
      notes: '',
    });
  };

  const renewSubscription = async () => {
    if (!renewTarget) return;
    setSaving(true);
    try {
      await api.post(`/admin/subscriptions/${renewTarget._id}/renew`, {
        billingCycle: renewForm.billingCycle,
        amount: Number(renewForm.amount || 0),
        method: renewForm.method,
        reference: renewForm.reference,
        status: renewForm.status,
        notes: renewForm.notes,
      });
      toast.success('Subscription renewed and invoice recorded');
      setRenewTarget(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remind = async (sub) => {
    setReminding(sub._id);
    try {
      const { data: result } = await api.post(`/admin/subscriptions/${sub._id}/remind`);
      toast.success(result.message || 'Reminder sent');
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setReminding(null);
    }
  };

  const cancelSubscription = async () => {
    if (!cancelTarget) return;
    setSaving(true);
    try {
      await api.post(`/admin/subscriptions/${cancelTarget._id}/cancel`, { reason: cancelReason });
      toast.success('Subscription cancelled');
      setCancelTarget(null);
      setCancelReason('');
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Revenue"
        title="Subscriptions"
        subtitle="Every MessX plan lifecycle: trials, renewals, overdue accounts and cancellations."
        actions={
          <Button variant="brand" icon={Plus} onClick={() => setCreateOpen(true)}>
            New subscription
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active"
          value={summary.active || 0}
          hint="Paying subscribers"
          icon={RefreshCw}
          tone="green"
        />
        <StatCard
          label="Trialing"
          value={summary.trialing || 0}
          hint="Conversion pipeline"
          icon={CalendarClock}
          tone="brand"
        />
        <StatCard
          label="Expiring soon"
          value={data?.expiringSoon || 0}
          hint="Next 30 days"
          icon={Repeat}
          tone="amber"
        />
        <StatCard
          label="Past due / expired"
          value={(summary.past_due || 0) + (summary.expired || 0)}
          hint="Needs attention"
          icon={XCircle}
          tone="red"
        />
      </div>

      <div className="card mb-5 space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search owner or mess…"
            className="lg:w-[340px]"
          />
          <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} className="w-fit" />
        </div>
        <div className="border-t border-slate-100 pt-3">
          <label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={expiring === 'yes'}
              onChange={(e) => setExpiring(e.target.checked ? 'yes' : '')}
            />
            Only subscriptions expiring in the next 30 days
          </label>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Owner / mess</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Cycle</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Period ends</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Auto-renew</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                <tr>
                  <td colSpan="8">
                    <LoadingRows rows={6} cols={6} />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="8" className="px-5 py-12 text-center text-sm text-rose-600">
                    {error}
                  </td>
                </tr>
              ) : !data?.items?.length ? (
                <tr>
                  <td colSpan="8">
                    <NoRows
                      title="No subscriptions found"
                      description="Try a different status, search term or expiry filter."
                    />
                  </td>
                </tr>
              ) : (
                data.items.map((sub) => {
                  const days = sub.daysLeft;
                  return (
                    <tr key={sub._id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-bold text-ink">{sub.owner?.name || 'Missing owner'}</p>
                        <p className="text-[11px] text-slate-500">
                          {sub.mess?.name} · {sub.owner?.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                        {sub.plan?.name || 'Deleted plan'}
                      </td>
                      <td className="px-4 py-3.5 text-xs capitalize text-slate-500">{sub.billingCycle}</td>
                      <td className="px-4 py-3.5 text-xs font-bold text-ink">{money(sub.price)}</td>
                      <td className="px-4 py-3.5">
                        <p className="text-[11px] font-semibold text-slate-700">
                          {formatDate(sub.currentPeriodEnd)}
                        </p>
                        <p
                          className={cn(
                            'text-[10px]',
                            days < 0 ? 'text-rose-600' : days <= 7 ? 'text-amber-600' : 'text-slate-400'
                          )}
                        >
                          {days < 0 ? `${Math.abs(days)} days overdue` : `${days} days left`}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <SbBadge status={sub.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            'text-[11px] font-semibold',
                            sub.autoRenew ? 'text-emerald-600' : 'text-slate-400'
                          )}
                        >
                          {sub.autoRenew ? 'On' : 'Off'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            className="icon-btn h-8 w-8"
                            title="Renew subscription"
                            onClick={() => openRenew(sub)}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn h-8 w-8"
                            title="Send renewal reminder"
                            disabled={reminding === sub._id}
                            onClick={() => remind(sub)}
                          >
                            <BellRing className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn h-8 w-8 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            title="Cancel subscription"
                            onClick={() => {
                              setCancelReason('');
                              setCancelTarget(sub);
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager pagination={data?.pagination} onPage={setPage} />
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New platform subscription"
        subtitle="Attach an owner and mess to a MessX plan."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={createSubscription}>
              Create subscription
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Owner</p>
              <Select
                value={createForm.ownerId}
                onChange={(e) => {
                  const owner = ownerData?.items?.find((o) => o._id === e.target.value);
                  setCreateForm((f) => ({
                    ...f,
                    ownerId: e.target.value,
                    messId: owner?.messes?.[0]?._id || '',
                  }));
                }}
              >
                <option value="">Choose owner…</option>
                {(ownerData?.items || [])
                  .filter((owner) => owner.messes?.length)
                  .map((owner) => (
                    <option key={owner._id} value={owner._id}>
                      {owner.name} · {owner.email}
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <p className="label">Mess workspace</p>
              <Select
                value={createForm.messId}
                onChange={(e) => setCreateForm((f) => ({ ...f, messId: e.target.value }))}
              >
                <option value="">Choose mess…</option>
                {(selectedOwner?.messes || []).map((mess) => (
                  <option key={mess._id} value={mess._id}>
                    {mess.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Plan</p>
              <Select
                value={createForm.planId}
                onChange={(e) => setCreateForm((f) => ({ ...f, planId: e.target.value }))}
              >
                <option value="">Choose plan…</option>
                {(planData?.plans || [])
                  .filter((plan) => plan.isActive)
                  .map((plan) => (
                    <option key={plan._id} value={plan._id}>
                      {plan.name} · {money(plan.monthlyPrice)}/mo
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <p className="label">Billing cycle</p>
              <Select
                value={createForm.billingCycle}
                onChange={(e) => setCreateForm((f) => ({ ...f, billingCycle: e.target.value }))}
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Trial days"
              type="number"
              min="0"
              value={createForm.trialDays}
              onChange={(e) => setCreateForm((f) => ({ ...f, trialDays: e.target.value }))}
            />
            <Input
              label="Override price"
              type="number"
              min="0"
              value={createForm.price}
              onChange={(e) => setCreateForm((f) => ({ ...f, price: e.target.value }))}
              placeholder="Plan price"
            />
            <Input
              label="Discount"
              type="number"
              min="0"
              value={createForm.discount}
              onChange={(e) => setCreateForm((f) => ({ ...f, discount: e.target.value }))}
            />
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={createForm.recordPayment}
                onChange={(e) => setCreateForm((f) => ({ ...f, recordPayment: e.target.checked }))}
              />
              Record the first payment now
            </label>
            {createForm.recordPayment && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Select
                  value={createForm.paymentMethod}
                  onChange={(e) => setCreateForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                >
                  {['manual', 'upi', 'bank', 'card', 'netbanking', 'gateway', 'other'].map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </Select>
                <Select
                  value={createForm.paymentStatus}
                  onChange={(e) => setCreateForm((f) => ({ ...f, paymentStatus: e.target.value }))}
                >
                  <option value="success">Paid</option>
                  <option value="pending">Pending</option>
                </Select>
              </div>
            )}
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={createForm.autoRenew}
              onChange={(e) => setCreateForm((f) => ({ ...f, autoRenew: e.target.checked }))}
            />{' '}
            Enable auto-renew
          </label>
          <Textarea
            label="Internal notes"
            value={createForm.notes}
            onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Optional context for this subscription…"
          />
          <p className="text-[11px] text-slate-400">
            Creating a plan replaces any other active subscription for this mess.
          </p>
        </div>
      </Modal>

      <Modal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        title="Renew subscription"
        subtitle={renewTarget ? `${renewTarget.owner?.name} · ${renewTarget.mess?.name}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenewTarget(null)}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={renewSubscription}>
              Renew & record payment
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Billing cycle</p>
              <Select
                value={renewForm.billingCycle}
                onChange={(e) => setRenewForm((f) => ({ ...f, billingCycle: e.target.value }))}
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
            <Input
              label="Amount"
              type="number"
              min="0"
              value={renewForm.amount}
              onChange={(e) => setRenewForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Payment method</p>
              <Select
                value={renewForm.method}
                onChange={(e) => setRenewForm((f) => ({ ...f, method: e.target.value }))}
              >
                {['manual', 'upi', 'bank', 'card', 'netbanking', 'gateway', 'other'].map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <p className="label">Payment status</p>
              <Select
                value={renewForm.status}
                onChange={(e) => setRenewForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="success">Paid</option>
                <option value="pending">Pending</option>
              </Select>
            </div>
          </div>
          <Input
            label="Reference"
            value={renewForm.reference}
            onChange={(e) => setRenewForm((f) => ({ ...f, reference: e.target.value }))}
            placeholder="UPI / bank reference"
          />
          <Textarea
            label="Notes"
            value={renewForm.notes}
            onChange={(e) => setRenewForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel subscription"
        subtitle={cancelTarget ? `${cancelTarget.owner?.name} · ${cancelTarget.plan?.name}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelTarget(null)}>
              Keep subscription
            </Button>
            <Button variant="danger" loading={saving} onClick={cancelSubscription}>
              Cancel subscription
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          The owner is notified immediately. Platform records and historical invoices remain intact.
        </p>
        <Textarea
          label="Cancellation reason"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          className="mt-4"
          placeholder="Why is this subscription being cancelled?"
        />
      </Modal>
    </div>
  );
}
