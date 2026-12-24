import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { BadgeCheck, CreditCard, Plus, ReceiptText, Wallet } from 'lucide-react';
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
import { formatDate, money } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, useDebounced } from './shared';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'success', label: 'Successful' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
];

const METHODS = ['manual', 'upi', 'bank', 'card', 'netbanking', 'gateway', 'other'];

const emptyCreate = {
  ownerId: '',
  subscriptionId: '',
  amount: '',
  status: 'success',
  method: 'manual',
  reference: '',
  paidAt: new Date().toISOString().slice(0, 10),
  notes: '',
};

export default function AdminPayments() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreate);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({
    status: 'success',
    reference: '',
    notes: '',
    refundedAmount: '',
  });
  const [saving, setSaving] = useState(false);

  const query = new URLSearchParams({ page, limit: 15, status, search: debouncedSearch }).toString();
  const { data, loading, error, reload } = useApi(`/admin/platform-payments?${query}`);
  const { data: ownerData } = useApi('/admin/owners?limit=100&status=all');
  const { data: subData } = useApi('/admin/subscriptions?limit=100&status=all');

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const summary = useMemo(() => data?.summary || {}, [data]);
  const ownerSubscriptions = useMemo(
    () => (subData?.items || []).filter((sub) => sub.owner?._id === createForm.ownerId),
    [subData, createForm.ownerId]
  );

  const createPayment = async () => {
    if (!createForm.ownerId) return toast.error('Choose an owner');
    if (!createForm.amount || Number(createForm.amount) <= 0) return toast.error('Enter a valid amount');
    setSaving(true);
    try {
      await api.post('/admin/platform-payments', {
        ownerId: createForm.ownerId,
        subscriptionId: createForm.subscriptionId || undefined,
        amount: Number(createForm.amount),
        status: createForm.status,
        method: createForm.method,
        reference: createForm.reference,
        paidAt: createForm.paidAt || undefined,
        notes: createForm.notes,
      });
      toast.success('Platform payment recorded');
      setCreateOpen(false);
      setCreateForm(emptyCreate);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (payment) => {
    setEditing(payment);
    setEditForm({
      status: payment.status,
      reference: payment.reference || '',
      notes: payment.notes || '',
      refundedAmount: payment.refundedAmount || payment.amount,
    });
  };

  const updatePayment = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await api.patch(`/admin/platform-payments/${editing._id}`, {
        status: editForm.status,
        reference: editForm.reference,
        notes: editForm.notes,
        ...(editForm.status === 'refunded'
          ? { refundedAmount: Number(editForm.refundedAmount || editing.amount) }
          : {}),
      });
      toast.success('Payment updated');
      setEditing(null);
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
        title="Platform payments"
        subtitle="MessX subscription receipts, manual collections and payment reconciliation."
        actions={
          <Button variant="brand" icon={Plus} onClick={() => setCreateOpen(true)}>
            Record payment
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Successful"
          value={money(summary.success?.amount || 0)}
          hint={`${summary.success?.count || 0} payments`}
          icon={BadgeCheck}
          tone="green"
        />
        <StatCard
          label="Pending"
          value={money(summary.pending?.amount || 0)}
          hint={`${summary.pending?.count || 0} awaiting settlement`}
          icon={Wallet}
          tone="amber"
        />
        <StatCard
          label="Failed"
          value={money(summary.failed?.amount || 0)}
          hint={`${summary.failed?.count || 0} failed attempts`}
          icon={CreditCard}
          tone="red"
        />
        <StatCard
          label="Refunded"
          value={money(summary.refunded?.amount || 0)}
          hint={`${summary.refunded?.count || 0} refunds issued`}
          icon={ReceiptText}
          tone="ink"
        />
      </div>

      <div className="card mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search invoice, owner, mess or reference…"
            className="lg:w-[370px]"
          />
          <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} className="w-fit" />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Invoice</th>
                <th className="px-4 py-3">Owner / mess</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Paid</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Manage</th>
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
                      title="No platform payments"
                      description="Try a different search term or record a payment."
                    />
                  </td>
                </tr>
              ) : (
                data.items.map((payment) => (
                  <tr key={payment._id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="text-xs font-bold text-ink">{payment.invoiceNumber}</p>
                      <p className="text-[10px] text-slate-400">{payment.reference || 'No reference'}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-slate-700">{payment.owner?.name || '—'}</p>
                      <p className="text-[10px] text-slate-400">{payment.mess?.name || 'No mess'}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{payment.plan?.name || '—'}</td>
                    <td className="px-4 py-3.5 text-xs font-bold text-ink">{money(payment.amount)}</td>
                    <td className="px-4 py-3.5 text-[11px] capitalize text-slate-500">{payment.method}</td>
                    <td className="px-4 py-3.5 text-[11px] text-slate-500">
                      {formatDate(payment.paidAt || payment.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <SbBadge status={payment.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                        onClick={() => openEdit(payment)}
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pagination={data?.pagination} onPage={setPage} />
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record platform payment"
        subtitle="Creates an invoice and notifies the owner."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={createPayment}>
              Record payment
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Owner</p>
              <Select
                value={createForm.ownerId}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, ownerId: e.target.value, subscriptionId: '' }))
                }
              >
                <option value="">Choose owner…</option>
                {(ownerData?.items || []).map((owner) => (
                  <option key={owner._id} value={owner._id}>
                    {owner.name} · {owner.email}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <p className="label">Subscription (optional)</p>
              <Select
                value={createForm.subscriptionId}
                onChange={(e) => setCreateForm((f) => ({ ...f, subscriptionId: e.target.value }))}
              >
                <option value="">No subscription</option>
                {ownerSubscriptions.map((sub) => (
                  <option key={sub._id} value={sub._id}>
                    {sub.plan?.name} · {sub.mess?.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Amount"
              type="number"
              min="1"
              value={createForm.amount}
              onChange={(e) => setCreateForm((f) => ({ ...f, amount: e.target.value }))}
              required
            />
            <div>
              <p className="label">Status</p>
              <Select
                value={createForm.status}
                onChange={(e) => setCreateForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="success">Success</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Method</p>
              <Select
                value={createForm.method}
                onChange={(e) => setCreateForm((f) => ({ ...f, method: e.target.value }))}
              >
                {METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </Select>
            </div>
            <Input
              label="Payment date"
              type="date"
              value={createForm.paidAt}
              onChange={(e) => setCreateForm((f) => ({ ...f, paidAt: e.target.value }))}
            />
          </div>
          <Input
            label="Reference"
            value={createForm.reference}
            onChange={(e) => setCreateForm((f) => ({ ...f, reference: e.target.value }))}
            placeholder="Bank / UPI / card reference"
          />
          <Textarea
            label="Notes"
            value={createForm.notes}
            onChange={(e) => setCreateForm((f) => ({ ...f, notes: e.target.value }))}
          />
          <p className="text-[11px] text-slate-400">
            The owner receives an in-app notification and email receipt.
          </p>
        </div>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Update platform payment"
        subtitle={editing ? `${editing.invoiceNumber} · ${editing.owner?.name}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={updatePayment}>
              Save payment
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <p className="label">Payment status</p>
            <Select
              value={editForm.status}
              onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </Select>
          </div>
          {editForm.status === 'refunded' && (
            <Input
              label="Refunded amount"
              type="number"
              min="0"
              value={editForm.refundedAmount}
              onChange={(e) => setEditForm((f) => ({ ...f, refundedAmount: e.target.value }))}
            />
          )}
          <Input
            label="Reference"
            value={editForm.reference}
            onChange={(e) => setEditForm((f) => ({ ...f, reference: e.target.value }))}
          />
          <Textarea
            label="Notes"
            value={editForm.notes}
            onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
          />
          <p className="text-[11px] text-slate-400">
            Status changes notify the owner and are recorded in the audit log.
          </p>
        </div>
      </Modal>
    </div>
  );
}
