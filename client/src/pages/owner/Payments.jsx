import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { BadgeCheck, Check, Download, ExternalLink, Receipt, Wallet, X } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { downloadFile, errorMessage } from '../../lib/api';
import { formatDate, formatDateTime, money, monthLabel } from '../../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Modal,
  PageHeader,
  Skeleton,
  StatCard,
  Tabs,
  Textarea,
} from '../../components/ui';

const EMPTY_PAYMENT_LIST = [];

export default function Payments() {
  const { data, loading, reload } = useApi('/payments');
  const [tab, setTab] = useState('pending');
  const [review, setReview] = useState(null);
  const [action, setAction] = useState('approve');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  const payments = data?.payments ?? EMPTY_PAYMENT_LIST;
  const pending = payments.filter((p) => p.status === 'pending');
  const filtered = tab === 'all' ? payments : payments.filter((p) => p.status === tab);

  const stats = useMemo(
    () => ({
      pendingAmount: pending.reduce((s, p) => s + p.amount, 0),
      approved: payments.filter((p) => p.status === 'approved').reduce((s, p) => s + p.amount, 0),
      rejected: payments.filter((p) => p.status === 'rejected').length,
    }),
    [payments, pending]
  );

  const openReview = (payment, nextAction) => {
    setReview(payment);
    setAction(nextAction);
    setNote('');
  };

  const submitReview = async () => {
    setBusy(true);
    try {
      await api.post(`/payments/${review._id}/review`, { action, note });
      toast.success(action === 'approve' ? 'Payment approved and receipt issued' : 'Payment rejected');
      setReview(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not review payment'));
    } finally {
      setBusy(false);
    }
  };

  const receipt = async (payment) => {
    try {
      await downloadFile(`/payments/${payment._id}/receipt`, `${payment.receiptNumber || 'receipt'}.pdf`);
    } catch (err) {
      toast.error(errorMessage(err, 'Receipt is available after approval'));
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        subtitle="Verify member transactions, approve with one click and issue receipts automatically."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Awaiting review"
          value={pending.length}
          icon={Wallet}
          tone={pending.length ? 'amber' : 'green'}
          hint={money(stats.pendingAmount)}
        />
        <StatCard label="Approved volume" value={money(stats.approved)} icon={BadgeCheck} tone="green" />
        <StatCard
          label="Receipts issued"
          value={payments.filter((p) => p.status === 'approved').length}
          icon={Receipt}
          tone="brand"
        />
        <StatCard label="Rejected" value={stats.rejected} icon={X} tone="red" />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'pending', label: 'Needs review', count: pending.length },
              {
                value: 'approved',
                label: 'Approved',
                count: payments.filter((p) => p.status === 'approved').length,
              },
              { value: 'rejected', label: 'Rejected', count: stats.rejected },
              { value: 'all', label: 'All', count: payments.length },
            ]}
          />
        </div>

        {loading && !data ? (
          <div className="grid gap-3 p-4 lg:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : !filtered.length ? (
          <EmptyState
            icon={Wallet}
            title={tab === 'pending' ? 'No payments to review' : 'No payments here'}
            description="Member payment submissions will appear here for verification."
          />
        ) : (
          <div className="grid gap-3 p-4 lg:grid-cols-2">
            {filtered.map((p) => (
              <div key={p._id} className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={p.member?.name} src={p.member?.avatar} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink">{p.member?.name || 'Member'}</p>
                      <Badge status={p.status} />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {p.member?.memberCode} ·{' '}
                      {p.invoice ? `${monthLabel(p.invoice.month)} · ${p.invoice.number}` : 'No invoice'}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-ink">{money(p.amount)}</div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">{p.method}</div>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500 sm:grid-cols-2">
                  <div>
                    <span className="text-slate-400">Reference</span>
                    <p className="font-semibold text-slate-700">{p.reference || '—'}</p>
                  </div>
                  <div>
                    <span className="text-slate-400">Submitted</span>
                    <p className="font-semibold text-slate-700">{formatDateTime(p.createdAt)}</p>
                  </div>
                  {p.note && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Member note</span>
                      <p className="text-slate-700">{p.note}</p>
                    </div>
                  )}
                  {p.reviewNote && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Review note</span>
                      <p className="text-slate-700">{p.reviewNote}</p>
                    </div>
                  )}
                  {p.creditUsed > 0 && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Extra credit</span>
                      <p className="font-semibold text-emerald-600">
                        {money(p.creditUsed)} added to advance balance
                      </p>
                    </div>
                  )}
                </div>

                {p.screenshot && (
                  <button
                    type="button"
                    onClick={() => setLightbox(p.screenshot)}
                    className="mt-2 flex w-full items-center gap-2 rounded-xl border border-dashed border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-500 transition hover:border-brand-300 hover:text-brand-600"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> View payment screenshot
                    <img
                      src={p.screenshot}
                      alt="Transaction screenshot"
                      className="ml-auto h-9 w-9 rounded-md object-cover"
                    />
                  </button>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {p.status === 'pending' ? (
                    <>
                      <Button size="sm" variant="brand" icon={Check} onClick={() => openReview(p, 'approve')}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={X}
                        className="text-rose-600"
                        onClick={() => openReview(p, 'reject')}
                      >
                        Reject
                      </Button>
                    </>
                  ) : p.status === 'approved' ? (
                    <Button size="sm" variant="ghost" icon={Download} onClick={() => receipt(p)}>
                      Receipt
                    </Button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Reviewed {formatDate(p.reviewedAt)}</span>
                  )}
                  <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    {p.receiptNumber || ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!review}
        onClose={() => setReview(null)}
        title={action === 'approve' ? 'Approve payment' : 'Reject payment'}
        subtitle={review ? `${review.member?.name} · ${money(review.amount)}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReview(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant={action === 'approve' ? 'brand' : 'danger'} loading={busy} onClick={submitReview}>
              {action === 'approve' ? 'Approve & issue receipt' : 'Reject payment'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-slate-600">
            {action === 'approve'
              ? 'This marks the invoice paid (or partially paid), creates a receipt number and notifies the member on all enabled channels.'
              : 'The member will be notified and can submit a corrected payment. The invoice balance stays unchanged.'}
          </p>
          <Textarea
            label={action === 'approve' ? 'Note (optional)' : 'Reason for rejection'}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              action === 'approve'
                ? 'Verified against bank statement'
                : 'Transaction reference could not be found'
            }
          />
        </div>
      </Modal>

      <Modal open={!!lightbox} onClose={() => setLightbox(null)} title="Payment screenshot" size="lg">
        {lightbox && (
          <img
            src={lightbox}
            alt="Payment screenshot"
            className="max-h-[70vh] w-full rounded-xl object-contain"
          />
        )}
      </Modal>
    </div>
  );
}
