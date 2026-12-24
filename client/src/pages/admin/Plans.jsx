import { useState } from 'react';
import toast from 'react-hot-toast';
import { BadgeIndianRupee, Check, Pencil, Plus, Power, Trash2, Users, Wallet } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import {
  Button,
  ConfirmDialog,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  StatCard,
  Textarea,
} from '../../components/ui';
import { cn, money } from '../../lib/utils';
import { Panel, SbBadge } from './shared';

const EMPTY_PLAN = {
  name: '',
  code: '',
  description: '',
  monthlyPrice: '',
  quarterlyPrice: '',
  yearlyPrice: '',
  trialDays: 14,
  discountPercent: 0,
  features: '',
  maxMembers: 300,
  maxMesses: 1,
  maxPlans: 10,
  maxStorageGb: 5,
  isActive: true,
  isDefault: false,
  sortOrder: 0,
};

function toForm(plan) {
  return {
    name: plan.name || '',
    code: plan.code || '',
    description: plan.description || '',
    monthlyPrice: plan.monthlyPrice ?? '',
    quarterlyPrice: plan.quarterlyPrice ?? '',
    yearlyPrice: plan.yearlyPrice ?? '',
    trialDays: plan.trialDays ?? 0,
    discountPercent: plan.discountPercent ?? 0,
    features: (plan.features || []).join('\n'),
    maxMembers: plan.limits?.maxMembers ?? 300,
    maxMesses: plan.limits?.maxMesses ?? 1,
    maxPlans: plan.limits?.maxPlans ?? 10,
    maxStorageGb: plan.limits?.maxStorageGb ?? 5,
    isActive: plan.isActive !== false,
    isDefault: Boolean(plan.isDefault),
    sortOrder: plan.sortOrder ?? 0,
  };
}

export default function AdminPlans() {
  const { data, loading, error, reload } = useApi('/admin/platform-plans');
  const [form, setForm] = useState(EMPTY_PLAN);
  const [editing, setEditing] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toggling, setToggling] = useState(null);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_PLAN);
    setModalOpen(true);
  };

  const openEdit = (plan) => {
    setEditing(plan);
    setForm(toForm(plan));
    setModalOpen(true);
  };

  const savePlan = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return toast.error('Plan name is required');
    if (form.monthlyPrice === '' || Number(form.monthlyPrice) < 0)
      return toast.error('Monthly price is required');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        description: form.description,
        monthlyPrice: Number(form.monthlyPrice),
        quarterlyPrice: Number(form.quarterlyPrice || 0),
        yearlyPrice: Number(form.yearlyPrice || 0),
        trialDays: Number(form.trialDays || 0),
        discountPercent: Number(form.discountPercent || 0),
        features: form.features,
        limits: {
          maxMembers: Number(form.maxMembers || 0),
          maxMesses: Number(form.maxMesses || 0),
          maxPlans: Number(form.maxPlans || 0),
          maxStorageGb: Number(form.maxStorageGb || 0),
        },
        isActive: form.isActive,
        isDefault: form.isDefault,
        sortOrder: Number(form.sortOrder || 0),
      };
      if (editing) {
        await api.put(`/admin/platform-plans/${editing._id}`, payload);
        toast.success('Plan updated');
      } else {
        await api.post('/admin/platform-plans', payload);
        toast.success('Plan created');
      }
      setModalOpen(false);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const togglePlan = async (plan) => {
    setToggling(plan._id);
    try {
      await api.put(`/admin/platform-plans/${plan._id}`, { isActive: !plan.isActive });
      toast.success(`Plan ${plan.isActive ? 'deactivated' : 'activated'}`);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setToggling(null);
    }
  };

  const deletePlan = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.delete(`/admin/platform-plans/${deleteTarget._id}`);
      toast.success('Plan deleted');
      setDeleteTarget(null);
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
        <PageHeader eyebrow="Revenue" title="Plans & pricing" />
        <div className="grid gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card h-96">
              <Skeleton className="h-full w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card p-8 text-center text-sm text-rose-600">{error || 'Could not load plans'}</div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Revenue"
        title="Plans & pricing"
        subtitle="Design the commercial packaging that every MessX owner subscribes to."
        actions={
          <Button variant="brand" icon={Plus} onClick={openCreate}>
            Create plan
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Plans"
          value={data.summary.totalPlans}
          hint={`${data.summary.activePlans} active`}
          icon={BadgeIndianRupee}
          tone="brand"
        />
        <StatCard
          label="Active subscribers"
          value={data.summary.activeSubscribers}
          hint="Paid and trialing"
          icon={Users}
          tone="teal"
        />
        <StatCard
          label="Trials running"
          value={data.summary.trials}
          hint="Awaiting conversion"
          icon={Check}
          tone="amber"
        />
        <StatCard
          label="Monthly recurring"
          value={money(data.summary.mrr)}
          hint="Normalized MRR"
          icon={Wallet}
          tone="green"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {data.plans.map((plan) => (
          <div
            key={plan._id}
            className={cn('card relative flex flex-col overflow-hidden p-5', !plan.isActive && 'opacity-70')}
          >
            {plan.isDefault && (
              <span className="absolute right-4 top-4 rounded-full bg-brand-500 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-white">
                Default
              </span>
            )}
            <div className="flex items-start gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <BadgeIndianRupee className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-lg font-extrabold tracking-tight text-ink">{plan.name}</h3>
                <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400">{plan.code}</p>
              </div>
            </div>
            <p className="mt-3 min-h-[36px] text-xs leading-relaxed text-slate-500">
              {plan.description || 'No description'}
            </p>
            <div className="mt-4 flex items-end gap-1">
              <span className="text-3xl font-extrabold tracking-tight text-ink">
                {money(plan.monthlyPrice)}
              </span>
              <span className="mb-1 text-xs text-slate-400">/ month</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500">
              <span className="rounded-full bg-slate-100 px-2 py-1">
                Quarterly {money(plan.quarterlyPrice)}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-1">Yearly {money(plan.yearlyPrice)}</span>
            </div>
            <div className="mt-4 space-y-1.5">
              {(plan.features || []).slice(0, 5).map((feature) => (
                <p key={feature} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" /> {feature}
                </p>
              ))}
              {!plan.features?.length && <p className="text-[11px] text-slate-400">No features listed.</p>}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
              <div>
                <p className="text-sm font-extrabold text-ink">{plan.subscribers}</p>
                <p className="text-[9px] uppercase tracking-wide text-slate-400">Subscribers</p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-ink">{money(plan.revenue)}</p>
                <p className="text-[9px] uppercase tracking-wide text-slate-400">Revenue</p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-ink">{plan.trialDays}d</p>
                <p className="text-[9px] uppercase tracking-wide text-slate-400">Trial</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <SbBadge status={plan.isActive ? 'active' : 'inactive'}>
                {plan.isActive ? 'Active' : 'Inactive'}
              </SbBadge>
              <div className="flex gap-1">
                <button
                  type="button"
                  className="icon-btn h-8 w-8"
                  onClick={() => openEdit(plan)}
                  title="Edit plan"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="icon-btn h-8 w-8"
                  disabled={toggling === plan._id}
                  onClick={() => togglePlan(plan)}
                  title={plan.isActive ? 'Deactivate' : 'Activate'}
                >
                  <Power className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="icon-btn h-8 w-8 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                  onClick={() => setDeleteTarget(plan)}
                  title="Delete plan"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
        {!data.plans.length && (
          <Panel className="lg:col-span-2 xl:col-span-3">
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-ink">No plans yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Create your first plan to start selling MessX subscriptions.
              </p>
              <Button variant="brand" className="mt-4" icon={Plus} onClick={openCreate}>
                Create plan
              </Button>
            </div>
          </Panel>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit plan' : 'Create plan'}
        subtitle={editing ? editing.name : 'Define pricing, limits and features'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={savePlan}>
              {editing ? 'Save changes' : 'Create plan'}
            </Button>
          </>
        }
      >
        <form onSubmit={savePlan} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Plan name"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="Growth"
              required
            />
            <Input
              label="Plan code"
              value={form.code}
              onChange={(e) => set('code', e.target.value)}
              placeholder="growth (auto if blank)"
            />
          </div>
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Built for growing mess operations…"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Monthly price"
              type="number"
              min="0"
              value={form.monthlyPrice}
              onChange={(e) => set('monthlyPrice', e.target.value)}
              required
            />
            <Input
              label="Quarterly price"
              type="number"
              min="0"
              value={form.quarterlyPrice}
              onChange={(e) => set('quarterlyPrice', e.target.value)}
            />
            <Input
              label="Yearly price"
              type="number"
              min="0"
              value={form.yearlyPrice}
              onChange={(e) => set('yearlyPrice', e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Trial days"
              type="number"
              min="0"
              value={form.trialDays}
              onChange={(e) => set('trialDays', e.target.value)}
            />
            <Input
              label="Discount %"
              type="number"
              min="0"
              max="100"
              value={form.discountPercent}
              onChange={(e) => set('discountPercent', e.target.value)}
            />
            <Input
              label="Sort order"
              type="number"
              value={form.sortOrder}
              onChange={(e) => set('sortOrder', e.target.value)}
            />
          </div>
          <Textarea
            label="Features (one per line)"
            value={form.features}
            onChange={(e) => set('features', e.target.value)}
            placeholder={'Unlimited messes\nPriority support\nAdvanced analytics'}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Input
              label="Max members"
              type="number"
              min="0"
              value={form.maxMembers}
              onChange={(e) => set('maxMembers', e.target.value)}
            />
            <Input
              label="Max messes"
              type="number"
              min="0"
              value={form.maxMesses}
              onChange={(e) => set('maxMesses', e.target.value)}
            />
            <Input
              label="Max meal plans"
              type="number"
              min="0"
              value={form.maxPlans}
              onChange={(e) => set('maxPlans', e.target.value)}
            />
            <Input
              label="Storage GB"
              type="number"
              min="0"
              value={form.maxStorageGb}
              onChange={(e) => set('maxStorageGb', e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 p-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => set('isActive', e.target.checked)}
              />{' '}
              Active and available
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => set('isDefault', e.target.checked)}
              />{' '}
              Default plan for new owners
            </label>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={deletePlan}
        title="Delete plan?"
        message={`${deleteTarget?.name || 'This plan'} will be permanently removed. Plans with active or trialing subscriptions cannot be deleted — deactivate them instead.`}
        confirmLabel="Delete plan"
        loading={saving}
      />
    </div>
  );
}
