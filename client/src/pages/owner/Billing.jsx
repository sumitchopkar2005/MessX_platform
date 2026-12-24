import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FileText,
  Pencil,
  Plus,
  Play,
  ReceiptText,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { downloadFile, errorMessage } from '../../lib/api';
import { addDays, dateKey, formatDate, money, monthKey, monthLabel } from '../../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  FieldRow,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  Tabs,
  Textarea,
} from '../../components/ui';

export default function Billing() {
  const [month, setMonth] = useState(monthKey());
  const [tab, setTab] = useState('all');
  const query = `/billing/invoices?month=${month}`;
  const { data, loading, reload } = useApi(query);
  const { data: summaryData, reload: reloadSummary } = useApi(`/billing/summary?month=${month}`);
  const { data: membersData } = useApi('/members');
  const [genOpen, setGenOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [editInvoice, setEditInvoice] = useState(null);
  const [waive, setWaive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [addForm, setAddForm] = useState({ memberId: '', month, dueDate: '' });
  const [editForm, setEditForm] = useState({
    discount: '',
    leaveAdjustment: '',
    lateFee: '',
    notes: '',
    dueDate: '',
  });

  const invoices = data?.invoices || [];
  const summary = summaryData || {};
  const members = membersData?.members || [];
  const filtered = invoices.filter((inv) => tab === 'all' || inv.status === tab);

  const shiftMonth = (delta) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(monthKey(d));
  };

  const refresh = () => {
    reload();
    reloadSummary();
  };

  const generate = async () => {
    setBusy(true);
    try {
      const { data: res } = await api.post('/billing/generate', { month });
      toast.success(
        `${res.created || 0} invoice(s) generated${res.skipped ? `, ${res.skipped} skipped` : ''}`
      );
      setGenOpen(false);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not generate invoices'));
    } finally {
      setBusy(false);
    }
  };

  const runJobs = async () => {
    setBusy(true);
    try {
      const { data: res } = await api.post('/billing/run-jobs');
      toast.success(
        `Jobs finished · ${res.summary?.invoicesCreated || 0} invoices · ${res.summary?.reminders || 0} reminders`
      );
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async (inv) => {
    try {
      await downloadFile(`/billing/invoices/${inv._id}/pdf`, `${inv.number}.pdf`);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not download invoice'));
    }
  };

  const openAdd = () => {
    setAddForm({ memberId: members[0]?._id || '', month, dueDate: dateKey(addDays(new Date(), 5)) });
    setError('');
    setAddOpen(true);
  };

  const createInvoice = async () => {
    if (!addForm.memberId) return setError('Select a member');
    setBusy(true);
    setError('');
    try {
      await api.post('/billing/invoices', { ...addForm, dueDate: addForm.dueDate || undefined });
      toast.success('Invoice created and member notified');
      setAddOpen(false);
      refresh();
    } catch (err) {
      setError(errorMessage(err, 'Could not create invoice'));
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (inv) => {
    setEditInvoice(inv);
    setEditForm({
      discount: String(inv.discount || 0),
      leaveAdjustment: String(inv.leaveAdjustment || 0),
      lateFee: String(inv.lateFee || 0),
      notes: inv.notes || '',
      dueDate: dateKey(inv.dueDate),
    });
  };

  const saveInvoice = async () => {
    setBusy(true);
    try {
      await api.patch(`/billing/invoices/${editInvoice._id}`, {
        discount: Number(editForm.discount) || 0,
        leaveAdjustment: Number(editForm.leaveAdjustment) || 0,
        lateFee: Number(editForm.lateFee) || 0,
        notes: editForm.notes,
        dueDate: editForm.dueDate,
      });
      toast.success('Invoice updated');
      setEditInvoice(null);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmWaive = async () => {
    setBusy(true);
    try {
      await api.post(`/billing/invoices/${waive._id}/waive`, { note: 'Balance waived by mess owner' });
      toast.success('Invoice balance waived');
      setWaive(null);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Finance"
        title="Billing & invoices"
        subtitle="Automated monthly invoices with leave adjustments, discounts, credits and reminders."
        actions={
          <>
            <Button variant="ghost" icon={Play} onClick={runJobs} loading={busy}>
              Run jobs
            </Button>
            <Button variant="ghost" icon={Plus} onClick={openAdd}>
              Manual invoice
            </Button>
            <Button variant="brand" icon={Sparkles} onClick={() => setGenOpen(true)}>
              Generate invoices
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-card">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="icon-btn"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-[130px] text-center text-sm font-bold text-ink">{monthLabel(month)}</div>
          <button type="button" className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Next month">
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value || monthKey())}
            className="input-sm w-[150px]"
          />
          <Button size="sm" variant="ghost" icon={RefreshCw} onClick={refresh}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={`Billed · ${monthLabel(month)}`}
          value={money(summary.billed)}
          icon={FileText}
          tone="ink"
          hint={`${summary.invoiceCount || 0} invoices`}
        />
        <StatCard
          label="Paid · this month"
          value={money(summary.billedPaid)}
          icon={Wallet}
          tone="green"
          hint={`${summary.paidInvoiceCount || 0} fully paid`}
        />
        <StatCard
          label="Collected payments"
          value={money(summary.collected)}
          icon={ReceiptText}
          tone="brand"
          hint="Approved this month"
        />
        <StatCard
          label="Outstanding"
          value={money(summary.outstanding)}
          icon={Wallet}
          tone={summary.outstanding ? 'amber' : 'green'}
          hint={`${summary.outstandingCount || 0} unpaid · ${summary.overdueCount || 0} overdue`}
        />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'all', label: 'All', count: invoices.length },
              {
                value: 'pending',
                label: 'Pending',
                count: invoices.filter((i) => i.status === 'pending').length,
              },
              {
                value: 'partial',
                label: 'Partial',
                count: invoices.filter((i) => i.status === 'partial').length,
              },
              {
                value: 'overdue',
                label: 'Overdue',
                count: invoices.filter((i) => i.status === 'overdue').length,
              },
              { value: 'paid', label: 'Paid', count: invoices.filter((i) => i.status === 'paid').length },
            ]}
          />
        </div>

        {loading && !data ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : !filtered.length ? (
          <EmptyState
            icon={ReceiptText}
            title={`No invoices for ${monthLabel(month)}`}
            description="Generate the month's invoices automatically, or add a single invoice manually."
            action={
              <Button variant="brand" icon={Sparkles} onClick={() => setGenOpen(true)}>
                Generate invoices
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Due date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((inv) => (
                  <tr key={inv._id} className="transition hover:bg-slate-50/70">
                    <td className="table-cell">
                      <button type="button" className="text-left" onClick={() => setDetail(inv)}>
                        <p className="font-semibold text-ink">{inv.number}</p>
                        <p className="text-[11px] text-slate-400">{monthLabel(inv.month)}</p>
                      </button>
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center gap-2">
                        <Avatar name={inv.member?.name} src={inv.member?.avatar} size="sm" />
                        <div>
                          <p className="text-sm font-medium text-ink">{inv.member?.name}</p>
                          <p className="text-[11px] text-slate-400">{inv.member?.memberCode}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell font-semibold text-ink">{money(inv.totalAmount)}</td>
                    <td className="table-cell text-emerald-600">{money(inv.paidAmount)}</td>
                    <td className="table-cell font-semibold text-amber-700">
                      {money(inv.totalAmount - inv.paidAmount)}
                    </td>
                    <td className="table-cell">{formatDate(inv.dueDate)}</td>
                    <td className="table-cell">
                      <Badge status={inv.status} />
                    </td>
                    <td className="table-cell">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => downloadPdf(inv)}
                          title="Download PDF"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => openEdit(inv)}
                          title="Adjust invoice"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {['pending', 'partial', 'overdue'].includes(inv.status) && (
                          <button
                            type="button"
                            className="btn-ghost btn-sm text-slate-500"
                            onClick={() => setWaive(inv)}
                          >
                            Waive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title={`Generate invoices for ${monthLabel(month)}`}
        subtitle="Only active members with a plan and no existing invoice are billed."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setGenOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="brand" icon={Sparkles} loading={busy} onClick={generate}>
              Generate
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>MessX will:</p>
          <ul className="space-y-1.5 text-xs">
            <li className="flex gap-2">
              <span className="text-brand-500">•</span> Prorate the first month from the joining date
            </li>
            <li className="flex gap-2">
              <span className="text-brand-500">•</span> Apply the member’s discount and approved leave
              adjustments
            </li>
            <li className="flex gap-2">
              <span className="text-brand-500">•</span> Use any advance credit toward the bill
            </li>
            <li className="flex gap-2">
              <span className="text-brand-500">•</span> Notify members in-app, by email and push
            </li>
          </ul>
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-700">
            Existing invoices for this month are skipped, so it is safe to run again.
          </p>
        </div>
      </Modal>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Create a manual invoice"
        subtitle="For a specific member and month."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="brand" loading={busy} onClick={createInvoice}>
              Create invoice
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Member"
            value={addForm.memberId}
            onChange={(e) => setAddForm({ ...addForm, memberId: e.target.value })}
          >
            <option value="">Select a member</option>
            {members
              .filter((m) => m.status === 'active')
              .map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name} · {m.plan?.name || 'No plan'}
                </option>
              ))}
          </Select>
          <FieldRow>
            <Input
              label="Month"
              type="month"
              value={addForm.month}
              onChange={(e) => setAddForm({ ...addForm, month: e.target.value })}
            />
            <Input
              label="Due date"
              type="date"
              value={addForm.dueDate}
              onChange={(e) => setAddForm({ ...addForm, dueDate: e.target.value })}
            />
          </FieldRow>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={!!editInvoice}
        onClose={() => setEditInvoice(null)}
        title={`Adjust ${editInvoice?.number || 'invoice'}`}
        subtitle={editInvoice ? `${editInvoice.member?.name} · ${monthLabel(editInvoice.month)}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditInvoice(null)}>
              Cancel
            </Button>
            <Button variant="brand" loading={busy} onClick={saveInvoice}>
              Save invoice
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            Base {money(editInvoice?.baseAmount)} · current total {money(editInvoice?.totalAmount)} · paid{' '}
            {money(editInvoice?.paidAmount)}
          </div>
          <FieldRow>
            <Input
              label="Discount (₹)"
              type="number"
              min="0"
              value={editForm.discount}
              onChange={(e) => setEditForm({ ...editForm, discount: e.target.value })}
            />
            <Input
              label="Leave adjustment (₹)"
              type="number"
              min="0"
              value={editForm.leaveAdjustment}
              onChange={(e) => setEditForm({ ...editForm, leaveAdjustment: e.target.value })}
            />
          </FieldRow>
          <FieldRow>
            <Input
              label="Late fee (₹)"
              type="number"
              min="0"
              value={editForm.lateFee}
              onChange={(e) => setEditForm({ ...editForm, lateFee: e.target.value })}
            />
            <Input
              label="Due date"
              type="date"
              value={editForm.dueDate}
              onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
            />
          </FieldRow>
          <Textarea
            label="Internal note"
            value={editForm.notes}
            onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            placeholder="Optional note for this invoice"
          />
        </div>
      </Modal>

      <InvoiceDetail invoice={detail} onClose={() => setDetail(null)} onPdf={downloadPdf} />
      <ConfirmDialog
        open={!!waive}
        onClose={() => setWaive(null)}
        onConfirm={confirmWaive}
        loading={busy}
        danger={false}
        title="Waive remaining balance?"
        message={`The outstanding ${money((waive?.totalAmount || 0) - (waive?.paidAmount || 0))} on ${waive?.number} will be waived and the member notified.`}
        confirmLabel="Waive balance"
      />
    </div>
  );
}

function InvoiceDetail({ invoice, onClose, onPdf }) {
  const { data, loading } = useApi(invoice ? `/billing/invoices/${invoice._id}` : null);
  const inv = data?.invoice || invoice;
  return (
    <Modal
      open={!!invoice}
      onClose={onClose}
      title={inv?.number || 'Invoice'}
      subtitle={inv ? `${inv.member?.name} · ${monthLabel(inv.month)}` : ''}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="brand" icon={Download} onClick={() => onPdf(inv)}>
            Download PDF
          </Button>
        </>
      }
    >
      {loading && !data ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Badge status={inv?.status} />
            <span className="text-xs text-slate-500">Due {formatDate(inv?.dueDate)}</span>
          </div>
          <div className="rounded-xl border border-slate-100">
            {[
              ['Base amount', inv?.baseAmount],
              ['Discount', -(inv?.discount || 0)],
              ['Leave adjustment', -(inv?.leaveAdjustment || 0)],
              ['Advance credit', -(inv?.creditApplied || 0)],
              ['Late fee', inv?.lateFee || 0],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between border-b border-slate-50 px-3.5 py-2 text-xs last:border-0"
              >
                <span className="text-slate-500">{label}</span>
                <span className={value < 0 ? 'font-semibold text-emerald-600' : 'font-semibold text-ink'}>
                  {value < 0 ? `−${money(Math.abs(value))}` : money(value)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5 text-sm">
              <span className="font-semibold text-ink">Total</span>
              <span className="font-extrabold text-ink">{money(inv?.totalAmount)}</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2 text-xs">
              <span className="text-slate-500">Paid</span>
              <span className="font-semibold text-emerald-600">{money(inv?.paidAmount)}</span>
            </div>
            <div className="flex items-center justify-between px-3.5 pb-2.5 text-xs">
              <span className="text-slate-500">Balance</span>
              <span className="font-bold text-amber-700">
                {money((inv?.totalAmount || 0) - (inv?.paidAmount || 0))}
              </span>
            </div>
          </div>
          {inv?.notes && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-700">Note: {inv.notes}</p>
          )}
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              Payments applied
            </h4>
            {data?.payments?.length ? (
              data.payments.map((p) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between border-b border-slate-50 py-2 text-xs last:border-0"
                >
                  <span className="text-slate-500">
                    {p.receiptNumber || 'Payment'} · {formatDate(p.reviewedAt || p.createdAt)}
                  </span>
                  <span className="font-semibold text-ink">{money(p.amount)}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400">No approved payments yet.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
