import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarCheck, CalendarClock, CalendarX, Info, Plus, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { addDays, dateKey, formatDate, money, todayKey } from '../../lib/utils';
import {
  Badge,
  Button,
  EmptyState,
  FieldRow,
  Input,
  Modal,
  Skeleton,
  StatCard,
  Textarea,
} from '../../components/ui';

export default function MemberLeave() {
  const { user } = useAuth();
  const { data, loading, reload } = useApi('/leaves');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    startDate: dateKey(addDays(new Date(), 1)),
    endDate: dateKey(addDays(new Date(), 1)),
    reason: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const leaves = data?.leaves || [];
  const policy = user?.mess?.settings?.leavePolicy || {};
  const currency = user?.mess?.currency || 'INR';

  const days = useMemo(() => {
    if (!form.startDate || !form.endDate) return 0;
    const diff = Math.floor((new Date(form.endDate) - new Date(form.startDate)) / 86400000) + 1;
    return diff > 0 ? diff : 0;
  }, [form.startDate, form.endDate]);

  const stats = {
    pending: leaves.filter((l) => l.status === 'pending').length,
    approved: leaves.filter((l) => l.status === 'approved').length,
    saved: leaves.filter((l) => l.status === 'approved').reduce((s, l) => s + (l.adjustmentAmount || 0), 0),
    days: leaves.filter((l) => l.status === 'approved').reduce((s, l) => s + l.days, 0),
  };

  const submit = async () => {
    if (!form.reason.trim()) return setError('Tell the owner why you are going home');
    if (new Date(form.endDate) < new Date(form.startDate))
      return setError('End date cannot be before the start date');
    setSaving(true);
    setError('');
    try {
      await api.post('/leaves', form);
      toast.success('Leave request sent for approval');
      setOpen(false);
      setForm({
        startDate: dateKey(addDays(new Date(), 1)),
        endDate: dateKey(addDays(new Date(), 1)),
        reason: '',
      });
      reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not submit leave request'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-ink">Leave</h1>
          <p className="text-xs text-slate-500">Going home? Let the kitchen and your bill know.</p>
        </div>
        <Button variant="brand" size="sm" icon={Plus} onClick={() => setOpen(true)}>
          Apply
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <StatCard label="Pending" value={stats.pending} icon={CalendarClock} tone="amber" />
        <StatCard label="Approved" value={stats.approved} icon={CalendarCheck} tone="green" />
        <StatCard label="Saved" value={money(stats.saved, currency)} icon={Sparkles} tone="brand" />
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-[11px] leading-relaxed text-slate-500 shadow-card">
        <Info className="mr-1 inline h-3.5 w-3.5 text-brand-500" />
        {policy.adjustmentMode === 'none'
          ? 'Your mess does not adjust bills for leave.'
          : policy.adjustmentMode === 'percent'
            ? `Approved leave is deducted from your bill — up to ${policy.maxAdjustDays ?? 10} days per month at ${policy.percentPerDay}% of the monthly fee per day.`
            : `Approved leave is deducted from your bill at 1/30th of the monthly fee per day, up to ${policy.maxAdjustDays ?? 10} days per month.`}
        {policy.minNoticeDays > 0 && ` Apply at least ${policy.minNoticeDays} day(s) in advance.`}
      </div>

      {loading && !data ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : !leaves.length ? (
        <div className="card">
          <EmptyState
            icon={CalendarCheck}
            title="No leave requests"
            description="Apply for leave when you plan to go home. The owner reviews it and your bill adjusts automatically."
            action={
              <Button variant="brand" icon={Plus} onClick={() => setOpen(true)}>
                Apply for leave
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          {leaves.map((l) => (
            <div key={l._id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-ink">
                      {formatDate(l.startDate)} → {formatDate(l.endDate)}
                    </p>
                    <Badge status={l.status} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {l.days} day{l.days === 1 ? '' : 's'} · requested {formatDate(l.createdAt)}
                  </p>
                </div>
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${l.status === 'approved' ? 'bg-emerald-50 text-emerald-600' : l.status === 'rejected' ? 'bg-rose-50 text-rose-500' : 'bg-amber-50 text-amber-600'}`}
                >
                  {l.status === 'approved' ? (
                    <CalendarCheck className="h-5 w-5" />
                  ) : l.status === 'rejected' ? (
                    <CalendarX className="h-5 w-5" />
                  ) : (
                    <CalendarClock className="h-5 w-5" />
                  )}
                </span>
              </div>
              <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                {l.reason}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                {l.adjustmentAmount > 0 && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                    {l.status === 'approved' ? 'Bill adjusted ' : 'Estimated adjustment '}
                    {money(l.adjustmentAmount, currency)}
                    {l.adjustmentApplied ? ' · applied' : ''}
                  </span>
                )}
                {l.adminNote && <span className="text-slate-400">Owner: {l.adminNote}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Apply for leave"
        subtitle="The owner is notified instantly for approval."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={submit}>
              Send request
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FieldRow>
            <Input
              label="From"
              type="date"
              min={todayKey()}
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
            <Input
              label="To"
              type="date"
              min={form.startDate}
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
          </FieldRow>
          <div className="flex items-center justify-between rounded-xl bg-brand-50/70 px-3 py-2 text-[11px] text-brand-800">
            <span>
              {days} day{days === 1 ? '' : 's'} selected
            </span>
            <span className="font-semibold">
              Est. adjustment{' '}
              {money(
                policy.adjustmentMode === 'none'
                  ? 0
                  : Math.min(days, policy.maxAdjustDays ?? 10) *
                      (policy.adjustmentMode === 'percent'
                        ? ((user?.plan?.monthlyFee || 0) * (policy.percentPerDay || 0)) / 100
                        : (user?.plan?.monthlyFee || 0) / 30),
                currency
              )}
            </span>
          </div>
          <Textarea
            label="Reason"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder="Going home for a family function…"
          />
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
