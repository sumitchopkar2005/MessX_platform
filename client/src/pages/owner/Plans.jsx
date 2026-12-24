import { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, Crown, Pencil, Plus, Star, Trash2, Users, Utensils } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { money } from '../../lib/utils';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  Textarea,
  Toggle,
} from '../../components/ui';

const EMPTY = {
  name: '',
  monthlyFee: '',
  description: '',
  mealsIncluded: ['breakfast', 'lunch', 'dinner'],
  isActive: true,
  isDefault: false,
};
const MEALS = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
];

export default function Plans() {
  const { data, loading, reload } = useApi('/plans');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  const plans = data?.plans || [];

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    setError('');
    setOpen(true);
  };

  const openEdit = (plan) => {
    setEditing(plan);
    setForm({
      name: plan.name,
      monthlyFee: String(plan.monthlyFee),
      description: plan.description || '',
      mealsIncluded: plan.mealsIncluded || [],
      isActive: plan.isActive,
      isDefault: plan.isDefault,
    });
    setError('');
    setOpen(true);
  };

  const toggleMeal = (meal) => {
    setForm((prev) => ({
      ...prev,
      mealsIncluded: prev.mealsIncluded.includes(meal)
        ? prev.mealsIncluded.filter((m) => m !== meal)
        : [...prev.mealsIncluded, meal],
    }));
  };

  const submit = async () => {
    if (!form.name.trim()) return setError('Plan name is required');
    if (!(Number(form.monthlyFee) >= 0)) return setError('Enter a valid monthly fee');
    setSaving(true);
    setError('');
    try {
      const payload = { ...form, monthlyFee: Number(form.monthlyFee) };
      if (editing) {
        await api.put(`/plans/${editing._id}`, payload);
        toast.success('Plan updated');
      } else {
        await api.post('/plans', payload);
        toast.success('Plan created');
      }
      setOpen(false);
      reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not save plan'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (plan) => {
    try {
      await api.put(`/plans/${plan._id}`, { isActive: !plan.isActive });
      toast.success(plan.isActive ? 'Plan deactivated' : 'Plan activated');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      const { data: res } = await api.delete(`/plans/${confirm._id}`);
      toast.success(res.message || 'Plan deleted');
      setConfirm(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Finance"
        title="Subscription plans"
        subtitle="Define monthly plans and what each includes. New invoices use the member’s assigned plan."
        actions={
          <Button variant="brand" icon={Plus} onClick={openAdd}>
            Create plan
          </Button>
        }
      />

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : !plans.length ? (
        <div className="card">
          <EmptyState
            icon={Crown}
            title="No plans yet"
            description="Create your first subscription plan to start billing members."
            action={
              <Button variant="brand" icon={Plus} onClick={openAdd}>
                Create plan
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan._id}
              className={`card relative overflow-hidden p-5 ${!plan.isActive ? 'opacity-70' : ''}`}
            >
              {plan.isDefault && (
                <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[10px] font-bold text-brand-700">
                  <Star className="h-3 w-3 fill-current" /> Default
                </span>
              )}
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-50 text-ink-700">
                <Crown className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-base font-bold text-ink">{plan.name}</h3>
              <p className="mt-0.5 line-clamp-2 min-h-[32px] text-xs leading-relaxed text-slate-500">
                {plan.description || 'Monthly mess subscription'}
              </p>
              <div className="mt-4 flex items-end gap-1">
                <span className="text-2xl font-extrabold tracking-tight text-ink">
                  {money(plan.monthlyFee)}
                </span>
                <span className="pb-1 text-[11px] font-medium text-slate-400">/month</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(plan.mealsIncluded || []).map((meal) => (
                  <span
                    key={meal}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-emerald-700"
                  >
                    <Check className="h-2.5 w-2.5" /> {meal}
                  </span>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> {plan.memberCount} member
                  {plan.memberCount === 1 ? '' : 's'}
                </span>
                <Badge status={plan.isActive ? 'active' : 'inactive'} />
              </div>
              <div className="mt-3 flex items-center gap-1.5">
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => openEdit(plan)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" icon={Utensils} onClick={() => toggleActive(plan)}>
                  {plan.isActive ? 'Pause' : 'Activate'}
                </Button>
                <button
                  type="button"
                  className="icon-btn ml-auto text-rose-500"
                  onClick={() => setConfirm(plan)}
                  aria-label="Delete plan"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit plan' : 'Create plan'}
        subtitle="Set the price and meals included."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={submit}>
              {editing ? 'Save plan' : 'Create plan'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Plan name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Standard Mess"
          />
          <Input
            label="Monthly fee (₹)"
            type="number"
            min="0"
            value={form.monthlyFee}
            onChange={(e) => setForm({ ...form, monthlyFee: e.target.value })}
            placeholder="4500"
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="What this plan includes…"
          />
          <div>
            <span className="label">Meals included</span>
            <div className="flex flex-wrap gap-2">
              {MEALS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => toggleMeal(value)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${form.mealsIncluded.includes(value) ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-500'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-3">
            <Toggle
              label="Active plan"
              description="Only active plans can be assigned to new members."
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
            />
            <div className="border-t border-slate-200/60">
              <Toggle
                label="Default plan"
                description="Used automatically for invitations and new members."
                checked={form.isDefault}
                onChange={(v) => setForm({ ...form, isDefault: v })}
              />
            </div>
          </div>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        loading={saving}
        title="Delete this plan?"
        message={
          confirm?.memberCount
            ? `${confirm.name} is assigned to ${confirm.memberCount} member(s), so it will be deactivated instead of deleted. Existing invoices are unaffected.`
            : `${confirm?.name} will be permanently removed. This cannot be undone.`
        }
        confirmLabel={confirm?.memberCount ? 'Deactivate plan' : 'Delete plan'}
      />
    </div>
  );
}
