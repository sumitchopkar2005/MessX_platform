import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarCheck, CalendarClock, CalendarX, Check, IndianRupee, X } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { formatDate, money } from '../../lib/utils';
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

const EMPTY_LEAVE_LIST = [];

export default function Leaves() {
  const { data, loading, reload } = useApi('/leaves');
  const [tab, setTab] = useState('pending');
  const [review, setReview] = useState(null);
  const [action, setAction] = useState('approve');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const leaves = data?.leaves ?? EMPTY_LEAVE_LIST;
  const filtered = tab === 'all' ? leaves : leaves.filter((l) => l.status === tab);

  const stats = useMemo(
    () => ({
      pending: leaves.filter((l) => l.status === 'pending').length,
      approved: leaves.filter((l) => l.status === 'approved').length,
      rejected: leaves.filter((l) => l.status === 'rejected').length,
      adjustment: leaves
        .filter((l) => l.status === 'approved')
        .reduce((s, l) => s + (l.adjustmentAmount || 0), 0),
    }),
    [leaves]
  );

  const openReview = (leave, next) => {
    setReview(leave);
    setAction(next);
    setNote('');
  };

  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/leaves/${review._id}/review`, { action, note });
      toast.success(action === 'approve' ? 'Leave approved and billing adjusted' : 'Leave request rejected');
      setReview(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not review leave'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Operations"
        title="Leave requests"
        subtitle="Review home visits. Approved leave automatically adjusts the member’s bill."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Pending"
          value={stats.pending}
          icon={CalendarClock}
          tone={stats.pending ? 'amber' : 'green'}
        />
        <StatCard label="Approved" value={stats.approved} icon={CalendarCheck} tone="green" />
        <StatCard label="Rejected" value={stats.rejected} icon={CalendarX} tone="red" />
        <StatCard
          label="Billing adjustments"
          value={money(stats.adjustment)}
          icon={IndianRupee}
          tone="brand"
        />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'pending', label: 'Pending', count: stats.pending },
              { value: 'approved', label: 'Approved', count: stats.approved },
              { value: 'rejected', label: 'Rejected', count: stats.rejected },
              { value: 'all', label: 'All', count: leaves.length },
            ]}
          />
        </div>

        {loading && !data ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : !filtered.length ? (
          <EmptyState
            icon={CalendarCheck}
            title="No leave requests"
            description="When a member plans a home visit, their request will show up here."
          />
        ) : (
          <div className="grid gap-3 p-4 lg:grid-cols-2">
            {filtered.map((l) => (
              <div key={l._id} className="rounded-2xl border border-slate-200/80 p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={l.member?.name} src={l.member?.avatar} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink">{l.member?.name}</p>
                      <Badge status={l.status} />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {l.member?.memberCode} · requested {formatDate(l.createdAt)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-brand-50 px-2.5 py-1.5 text-center">
                    <div className="text-base font-extrabold leading-none text-brand-700">{l.days}</div>
                    <div className="text-[9px] font-bold uppercase tracking-wide text-brand-500">
                      day{l.days === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                  <CalendarClock className="h-3.5 w-3.5 text-brand-500" />
                  {formatDate(l.startDate)} <span className="text-slate-300">→</span> {formatDate(l.endDate)}
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{l.reason}</p>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                  {l.adjustmentAmount > 0 && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                      Adjustment {money(l.adjustmentAmount)}{' '}
                      {l.adjustmentApplied ? '· applied' : '· pending invoice'}
                    </span>
                  )}
                  {l.adminNote && <span className="text-slate-400">Note: {l.adminNote}</span>}
                </div>

                {l.status === 'pending' && (
                  <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                    <Button size="sm" variant="brand" icon={Check} onClick={() => openReview(l, 'approve')}>
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={X}
                      className="text-rose-600"
                      onClick={() => openReview(l, 'reject')}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!review}
        onClose={() => setReview(null)}
        title={action === 'approve' ? 'Approve leave' : 'Reject leave'}
        subtitle={review ? `${review.member?.name} · ${review.days} day(s)` : ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReview(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant={action === 'approve' ? 'brand' : 'danger'} loading={busy} onClick={submit}>
              {action === 'approve' ? 'Approve leave' : 'Reject request'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-slate-600">
            {action === 'approve'
              ? `Approving will deduct ${money(review?.adjustmentAmount || 0)} from the member’s current or next invoice based on your leave policy, and notify them.`
              : 'The member will be notified that their leave was declined. No billing changes are made.'}
          </p>
          <Textarea
            label="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={action === 'approve' ? 'Travel approved' : 'Please apply earlier next time'}
          />
        </div>
      </Modal>
    </div>
  );
}
