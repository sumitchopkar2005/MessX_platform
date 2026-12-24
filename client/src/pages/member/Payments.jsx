import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  ImagePlus,
  Receipt,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import api, { downloadFile, errorMessage, uploadFile } from '../../lib/api';
import { formatDate, formatDateTime, money, monthLabel } from '../../lib/utils';
import {
  Badge,
  Button,
  EmptyState,
  FieldRow,
  Input,
  Modal,
  Select,
  Skeleton,
  Tabs,
  Textarea,
} from '../../components/ui';

const METHODS = [
  ['upi', 'UPI'],
  ['bank', 'Bank transfer'],
  ['card', 'Card'],
  ['cash', 'Cash'],
];

function createPaymentRequestKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function MemberPayments() {
  const { user } = useAuth();
  const summary = useApi('/billing/summary');
  const invoicesApi = useApi('/billing/invoices');
  const paymentsApi = useApi('/payments');
  const [tab, setTab] = useState('unpaid');
  const [payTarget, setPayTarget] = useState(null);
  const [form, setForm] = useState({ amount: '', method: 'upi', reference: '', screenshot: '', note: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const submitKeyRef = useRef(null);

  const currency = user?.mess?.currency || 'INR';
  const s = summary.data || {};
  const invoices = invoicesApi.data?.invoices || [];
  const payments = paymentsApi.data?.payments || [];
  const unpaid = invoices.filter((i) => ['pending', 'partial', 'overdue'].includes(i.status));
  const paid = invoices.filter((i) => ['paid', 'waived'].includes(i.status));

  useEffect(() => {
    if (payTarget) {
      const due = Math.max(0, payTarget.totalAmount - payTarget.paidAmount);
      setForm({ amount: String(due), method: 'upi', reference: '', screenshot: '', note: '' });
      setError('');
    }
  }, [payTarget]);

  const openPay = (invoice) => {
    submitKeyRef.current = createPaymentRequestKey();
    setPayTarget(invoice);
  };

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadFile(file);
      setForm((prev) => ({ ...prev, screenshot: res.url }));
      toast.success('Screenshot attached');
    } catch (err) {
      toast.error(errorMessage(err, 'Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    const amount = Number(form.amount);
    if (!(amount > 0)) return setError('Enter a valid amount');
    if (['upi', 'bank', 'card'].includes(form.method) && !form.reference.trim() && !form.screenshot) {
      return setError('Add a transaction reference or screenshot so the owner can verify');
    }
    setSaving(true);
    setError('');
    try {
      await api.post(
        '/payments',
        { invoiceId: payTarget._id, ...form, amount },
        { headers: { 'Idempotency-Key': submitKeyRef.current } }
      );
      toast.success('Payment submitted for approval');
      setPayTarget(null);
      invoicesApi.reload();
      paymentsApi.reload();
      summary.reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not submit payment'));
    } finally {
      setSaving(false);
    }
  };

  const downloadInvoice = async (inv) => {
    try {
      await downloadFile(`/billing/invoices/${inv._id}/pdf`, `${inv.number}.pdf`);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not download invoice'));
    }
  };

  const downloadReceipt = async (p) => {
    try {
      await downloadFile(`/payments/${p._id}/receipt`, `${p.receiptNumber || 'receipt'}.pdf`);
    } catch (err) {
      toast.error(errorMessage(err, 'Receipt available after approval'));
    }
  };

  const loading = (summary.loading || invoicesApi.loading) && !invoicesApi.data;

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-ink-900 p-5 text-white">
        <div className="surface-grid absolute inset-0 opacity-40" />
        <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="relative">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">
            Outstanding balance
          </p>
          <div className="mt-1.5 text-[34px] font-extrabold tracking-tight">
            {money(s.outstanding, currency)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-white/40">
            <span>
              {s.unpaidCount || 0} unpaid invoice{(s.unpaidCount || 0) === 1 ? '' : 's'}
            </span>
            <span>·</span>
            <span>Next due {formatDate(s.nextDueDate)}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-xs">
            <div>
              <div className="text-white/40">Total paid</div>
              <div className="mt-0.5 font-bold">{money(s.totalPaid, currency)}</div>
            </div>
            <div>
              <div className="text-white/40">Advance credit</div>
              <div className="mt-0.5 font-bold text-emerald-300">{money(s.creditBalance, currency)}</div>
            </div>
          </div>
        </div>
      </div>

      {s.pendingPayments?.length > 0 && (
        <div className="card p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Clock className="h-4 w-4 text-amber-500" /> Awaiting approval
          </h2>
          <div className="mt-2 space-y-2">
            {s.pendingPayments.map((p) => (
              <div
                key={p._id}
                className="flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-amber-800">
                    {money(p.amount, currency)} · {p.method?.toUpperCase()}
                  </p>
                  <p className="text-[10px] text-amber-600">Submitted {formatDateTime(p.createdAt)}</p>
                </div>
                <Badge status="pending" />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-3">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'unpaid', label: 'To pay', count: unpaid.length },
              { value: 'paid', label: 'Invoices', count: paid.length },
              { value: 'history', label: 'Payment history', count: payments.length },
            ]}
          />
        </div>

        {loading ? (
          <div className="space-y-2 p-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : tab === 'history' ? (
          !payments.length ? (
            <EmptyState
              icon={Wallet}
              title="No payments yet"
              description="Your payment history and receipts will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {payments.map((p) => (
                <div key={p._id} className="flex items-center gap-3 px-4 py-3.5">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      p.status === 'approved'
                        ? 'bg-emerald-50 text-emerald-600'
                        : p.status === 'rejected'
                          ? 'bg-rose-50 text-rose-500'
                          : 'bg-amber-50 text-amber-600'
                    }`}
                  >
                    {p.status === 'approved' ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : p.status === 'rejected' ? (
                      <XCircle className="h-5 w-5" />
                    ) : (
                      <Clock className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-ink">{money(p.amount, currency)}</p>
                      <Badge status={p.status} />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {p.method?.toUpperCase()} · {p.invoice ? monthLabel(p.invoice.month) : ''} ·{' '}
                      {formatDate(p.createdAt)}
                    </p>
                    {p.reviewNote && <p className="mt-0.5 text-[10px] text-rose-500">{p.reviewNote}</p>}
                  </div>
                  {p.status === 'approved' && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => downloadReceipt(p)}
                      title="Download receipt"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        ) : !(tab === 'unpaid' ? unpaid : paid).length ? (
          <EmptyState
            icon={tab === 'unpaid' ? CheckCircle2 : FileText}
            title={tab === 'unpaid' ? 'You’re all paid up' : 'No invoices yet'}
            description={
              tab === 'unpaid'
                ? 'No pending bills right now. Your next invoice will appear here.'
                : 'Your monthly invoices will be available to download here.'
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {(tab === 'unpaid' ? unpaid : paid).map((inv) => {
              const due = inv.totalAmount - inv.paidAmount;
              return (
                <div key={inv._id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-ink">{monthLabel(inv.month)}</p>
                        <Badge status={inv.status} />
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {inv.number} · due {formatDate(inv.dueDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold text-ink">{money(inv.totalAmount, currency)}</p>
                      {inv.paidAmount > 0 && (
                        <p className="text-[10px] text-emerald-600">{money(inv.paidAmount, currency)} paid</p>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                    {inv.leaveAdjustment > 0 && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        Leave −{money(inv.leaveAdjustment, currency)}
                      </span>
                    )}
                    {inv.discount > 0 && (
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                        Discount −{money(inv.discount, currency)}
                      </span>
                    )}
                    {inv.creditApplied > 0 && (
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 font-semibold text-teal-700">
                        Credit −{money(inv.creditApplied, currency)}
                      </span>
                    )}
                    {inv.status === 'partial' && (
                      <span className="font-semibold text-amber-600">{money(due, currency)} remaining</span>
                    )}
                  </div>
                  <div className="mt-3 flex gap-2">
                    {['pending', 'partial', 'overdue'].includes(inv.status) && (
                      <Button
                        size="sm"
                        variant="brand"
                        icon={CreditCard}
                        onClick={() => openPay(inv)}
                        className="flex-1"
                      >
                        Pay {money(due, currency)}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Download}
                      onClick={() => downloadInvoice(inv)}
                      className={['pending', 'partial', 'overdue'].includes(inv.status) ? '' : 'flex-1'}
                    >
                      Invoice PDF
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={!!payTarget}
        onClose={() => setPayTarget(null)}
        title="Pay your mess bill"
        subtitle={payTarget ? `${monthLabel(payTarget.month)} · ${payTarget.number}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPayTarget(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" icon={Upload} loading={saving} onClick={submit}>
              Submit payment
            </Button>
          </>
        }
      >
        {payTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-[10px]">
              <div>
                <div className="uppercase tracking-wide text-slate-400">Total</div>
                <div className="mt-0.5 text-sm font-bold text-ink">
                  {money(payTarget.totalAmount, currency)}
                </div>
              </div>
              <div>
                <div className="uppercase tracking-wide text-slate-400">Paid</div>
                <div className="mt-0.5 text-sm font-bold text-emerald-600">
                  {money(payTarget.paidAmount, currency)}
                </div>
              </div>
              <div>
                <div className="uppercase tracking-wide text-slate-400">Balance</div>
                <div className="mt-0.5 text-sm font-bold text-amber-700">
                  {money(payTarget.totalAmount - payTarget.paidAmount, currency)}
                </div>
              </div>
            </div>

            <FieldRow>
              <Input
                label="Amount (₹)"
                type="number"
                min="1"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
              <Select
                label="Payment method"
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value })}
              >
                {METHODS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </FieldRow>
            {Number(form.amount) > payTarget.totalAmount - payTarget.paidAmount + 0.01 && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[10px] font-semibold text-emerald-700">
                {money(Number(form.amount) - (payTarget.totalAmount - payTarget.paidAmount), currency)} extra
                will be added as advance credit for your next bill.
              </p>
            )}
            <Input
              label="Transaction reference"
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              placeholder="UPI / UTR / cheque number"
              hint={
                form.method === 'cash'
                  ? 'Optional for cash payments'
                  : 'Required unless you attach a screenshot'
              }
            />

            <div>
              <span className="label">Payment screenshot</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="btn-ghost btn-sm"
                  disabled={uploading}
                >
                  <ImagePlus className="h-3.5 w-3.5" /> {uploading ? 'Uploading…' : 'Attach screenshot'}
                </button>
                {form.screenshot && (
                  <img
                    src={form.screenshot}
                    alt="Payment proof"
                    className="h-12 w-12 rounded-lg object-cover ring-1 ring-slate-200"
                  />
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => upload(e.target.files?.[0])}
                />
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                Screenshots help the owner verify your payment faster.
              </p>
            </div>

            <Textarea
              label="Note for the owner"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Optional message"
              className="min-h-[70px]"
            />

            <div className="rounded-xl border border-brand-100 bg-brand-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-brand-800">
              <Receipt className="mr-1 inline h-3.5 w-3.5" />
              Your payment is recorded as pending. Once approved, the invoice updates and a receipt is issued
              automatically.
            </div>
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
