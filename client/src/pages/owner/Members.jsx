import { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  Check,
  ChevronRight,
  Copy,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  Plus,
  Power,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage, uploadFile } from '../../lib/api';
import { dateKey, formatDate, money, monthLabel, todayKey } from '../../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  Drawer,
  EmptyState,
  FieldRow,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  Tabs,
} from '../../components/ui';

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  plan: '',
  joiningDate: todayKey(),
  cycleStart: todayKey(),
  discount: '',
  status: 'active',
  avatar: '',
};
const EMPTY_MEMBER_LIST = [];

export default function Members() {
  const { data, loading, reload } = useApi('/members');
  const { data: plansData } = useApi('/plans');
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [detailId, setDetailId] = useState(null);
  const [created, setCreated] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const fileRef = useRef(null);

  const members = data?.members ?? EMPTY_MEMBER_LIST;
  const plans = plansData?.plans || [];

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (tab !== 'all' && m.status !== tab) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return [m.name, m.email, m.phone, m.memberCode].some((v) =>
        String(v || '')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [members, tab, search]);

  const totals = useMemo(
    () => ({
      active: members.filter((m) => m.status === 'active').length,
      inactive: members.filter((m) => m.status === 'inactive').length,
      due: members.reduce((s, m) => s + (m.dueAmount || 0), 0),
    }),
    [members]
  );

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      plan: plans.find((p) => p.isDefault && p.isActive)?._id || plans.find((p) => p.isActive)?._id || '',
    });
    setError('');
    setFormOpen(true);
  };

  const openEdit = (member) => {
    setEditing(member);
    setForm({
      name: member.name,
      email: member.email,
      phone: member.phone || '',
      password: '',
      plan: member.plan?._id || member.plan || '',
      joiningDate: dateKey(member.joiningDate),
      cycleStart: dateKey(member.cycleStart || member.joiningDate),
      discount: member.discount || '',
      status: member.status,
      avatar: member.avatar || '',
    });
    setError('');
    setFormOpen(true);
  };

  const uploadAvatar = async (file) => {
    if (!file) return;
    try {
      const res = await uploadFile(file);
      setForm((prev) => ({ ...prev, avatar: res.url }));
      toast.success('Photo uploaded');
    } catch (err) {
      toast.error(errorMessage(err, 'Upload failed'));
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        plan: form.plan || null,
        discount: form.discount === '' ? 0 : Number(form.discount),
      };
      if (editing) {
        delete payload.password;
        await api.put(`/members/${editing._id}`, payload);
        toast.success('Member updated');
      } else {
        if (!payload.password) delete payload.password;
        const { data: res } = await api.post('/members', payload);
        toast.success(`${res.member.name} added`);
        if (res.tempPassword) setCreated({ member: res.member, password: res.tempPassword });
      }
      setFormOpen(false);
      reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not save member'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (member) => {
    const next = member.status === 'active' ? 'inactive' : 'active';
    setSaving(true);
    try {
      await api.patch(`/members/${member._id}/status`, { status: next });
      toast.success(next === 'active' ? 'Member reactivated' : 'Member deactivated');
      setConfirm(null);
      setDetailId(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async () => {
    if (newPassword.length < 10) return toast.error('Password must be at least 10 characters');
    try {
      await api.post(`/members/${resetTarget._id}/reset-password`, { password: newPassword });
      toast.success('Password updated');
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const copyCredentials = (member, password) => {
    navigator.clipboard?.writeText(`${member.email} / ${password}`);
    toast.success('Credentials copied');
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="People"
        title="Members"
        subtitle="Manage profiles, subscriptions, dues and access for everyone in your mess."
        actions={
          <Button variant="brand" icon={Plus} onClick={openAdd}>
            Add member
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total members" value={members.length} icon={Users} tone="ink" />
        <StatCard label="Active" value={totals.active} icon={Check} tone="green" />
        <StatCard label="Inactive" value={totals.inactive} icon={Power} tone="slate" />
        <StatCard
          label="Total dues"
          value={money(totals.due)}
          icon={Wallet}
          tone={totals.due ? 'amber' : 'green'}
        />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'all', label: 'All', count: members.length },
              { value: 'active', label: 'Active', count: totals.active },
              { value: 'inactive', label: 'Inactive', count: totals.inactive },
            ]}
          />
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, email, code…"
            className="sm:w-72"
          />
        </div>

        {loading && !data ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : !filtered.length ? (
          <EmptyState
            icon={Users}
            title={members.length ? 'No members match' : 'No members yet'}
            description={
              members.length
                ? 'Try a different search or filter.'
                : 'Add your first member or send an invitation to get started.'
            }
            action={
              !members.length && (
                <Button variant="brand" icon={Plus} onClick={openAdd}>
                  Add member
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[760px] border-collapse">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-3">Member</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Joining</th>
                    <th className="px-4 py-3">Dues</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((m) => (
                    <tr key={m._id} className="group transition hover:bg-slate-50/70">
                      <td className="table-cell">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.name} src={m.avatar} size="md" />
                          <div>
                            <p className="font-semibold text-ink">{m.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {m.memberCode} · {m.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="table-cell">
                        {m.plan ? (
                          <div>
                            <p className="font-medium text-slate-700">{m.plan.name}</p>
                            <p className="text-[11px] text-slate-400">{money(m.plan.monthlyFee)}/mo</p>
                          </div>
                        ) : (
                          <span className="text-slate-400">No plan</span>
                        )}
                      </td>
                      <td className="table-cell">{formatDate(m.joiningDate)}</td>
                      <td className="table-cell">
                        {m.dueAmount > 0 ? (
                          <span className="font-semibold text-amber-700">{money(m.dueAmount)}</span>
                        ) : (
                          <span className="text-emerald-600">Clear</span>
                        )}
                      </td>
                      <td className="table-cell">
                        <Badge status={m.status} />
                      </td>
                      <td className="table-cell text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => openEdit(m)}
                            aria-label="Edit member"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            onClick={() => setDetailId(m._id)}
                          >
                            View <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 lg:hidden">
              {filtered.map((m) => (
                <button
                  key={m._id}
                  type="button"
                  onClick={() => setDetailId(m._id)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50"
                >
                  <Avatar name={m.name} src={m.avatar} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{m.name}</p>
                      <Badge status={m.status} />
                    </div>
                    <p className="truncate text-[11px] text-slate-400">
                      {m.memberCode} · {m.plan?.name || 'No plan'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {m.dueAmount > 0 ? (
                        <span className="font-semibold text-amber-700">{money(m.dueAmount)} due</span>
                      ) : (
                        'No dues'
                      )}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit member' : 'Add a member'}
        subtitle={
          editing
            ? 'Update profile, plan and billing cycle.'
            : 'Create a member account directly. They can sign in immediately.'
        }
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={submit}>
              {editing ? 'Save changes' : 'Add member'}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={form.name || 'New member'} src={form.avatar} size="xl" />
            <div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" /> Upload photo
              </button>
              <p className="mt-1 text-[10px] text-slate-400">JPG or PNG, up to 4 MB</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => uploadAvatar(e.target.files?.[0])}
              />
            </div>
          </div>

          <FieldRow>
            <Input
              label="Full name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Aditya Sharma"
            />
            <Input
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="member@example.com"
            />
          </FieldRow>
          <FieldRow>
            <Input
              label="Phone (WhatsApp)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="98765 43210"
            />
            <Input
              label={editing ? 'New password (optional)' : 'Password (optional)'}
              type="password"
              minLength={10}
              maxLength={128}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Leave blank to auto-generate"
              hint="Minimum 10 characters"
            />
          </FieldRow>
          <FieldRow>
            <Select
              label="Subscription plan"
              value={form.plan}
              onChange={(e) => setForm({ ...form, plan: e.target.value })}
            >
              <option value="">No plan</option>
              {plans
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} — {money(p.monthlyFee)}/mo
                  </option>
                ))}
            </Select>
            <Select
              label="Account status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </FieldRow>
          <FieldRow>
            <Input
              label="Joining date"
              type="date"
              value={form.joiningDate}
              onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
            />
            <Input
              label="Billing cycle start"
              type="date"
              value={form.cycleStart}
              onChange={(e) => setForm({ ...form, cycleStart: e.target.value })}
              hint="Monthly invoices follow this date"
            />
          </FieldRow>
          <FieldRow>
            <Input
              label="Flat discount per month (₹)"
              type="number"
              min="0"
              value={form.discount}
              onChange={(e) => setForm({ ...form, discount: e.target.value })}
              placeholder="0"
            />
          </FieldRow>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </form>
      </Modal>

      <MemberDetail
        id={detailId}
        onClose={() => setDetailId(null)}
        onEdit={(m) => {
          setDetailId(null);
          openEdit(m);
        }}
        onToggle={(m) => setConfirm(m)}
        onReset={(m) => {
          setResetTarget(m);
          setNewPassword('');
        }}
      />

      <Modal
        open={!!created}
        onClose={() => setCreated(null)}
        title="Member account created"
        subtitle="Share these credentials with the member."
        size="sm"
        footer={
          <Button variant="brand" onClick={() => setCreated(null)}>
            Done
          </Button>
        }
      >
        {created && (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <p className="font-semibold text-ink">{created.member.name}</p>
              <p className="mt-1 text-slate-500">{created.member.email}</p>
              <p className="text-slate-500">
                Password: <span className="font-mono font-semibold text-ink">{created.password}</span>
              </p>
            </div>
            <Button
              variant="ghost"
              icon={Copy}
              className="w-full"
              onClick={() => copyCredentials(created.member, created.password)}
            >
              Copy credentials
            </Button>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Ask the member to change their password after signing in.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={!!resetTarget}
        onClose={() => setResetTarget(null)}
        title="Reset password"
        subtitle={resetTarget?.name}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button variant="brand" onClick={resetPassword}>
              Update password
            </Button>
          </>
        }
      >
        <Input
          label="New password"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="At least 10 characters"
        />
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => toggleStatus(confirm)}
        loading={saving}
        danger={confirm?.status === 'active'}
        title={confirm?.status === 'active' ? 'Deactivate member?' : 'Reactivate member?'}
        message={
          confirm?.status === 'active'
            ? `${confirm?.name} will no longer be able to sign in and will stop receiving bills. Their history is kept.`
            : `${confirm?.name} will regain access to their account and billing.`
        }
        confirmLabel={confirm?.status === 'active' ? 'Deactivate' : 'Reactivate'}
      />
    </div>
  );
}

function MemberDetail({ id, onClose, onEdit, onToggle, onReset }) {
  const { data, loading } = useApi(id ? `/members/${id}` : null);
  const [tab, setTab] = useState('overview');

  return (
    <Drawer open={!!id} onClose={onClose} title="Member profile" subtitle={data?.member?.memberCode}>
      {loading || !data ? (
        <div className="space-y-3 p-5">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : (
        <div>
          <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-5">
            <div className="flex items-start gap-3">
              <Avatar name={data.member.name} src={data.member.avatar} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-lg font-bold text-ink">{data.member.name}</h3>
                  <Badge status={data.member.status} />
                </div>
                <p className="text-xs text-slate-500">
                  {data.member.plan?.name || 'No plan'}{' '}
                  {data.member.plan ? `· ${money(data.member.plan.monthlyFee)}/mo` : ''}
                </p>
                <div className="mt-1.5 space-y-1 text-[11px] text-slate-500">
                  <p className="flex items-center gap-1.5">
                    <Mail className="h-3 w-3" /> {data.member.email}
                  </p>
                  {data.member.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3" /> {data.member.phone}
                    </p>
                  )}
                  <p className="flex items-center gap-1.5">
                    <CalendarDays className="h-3 w-3" /> Joined {formatDate(data.member.joiningDate)} · cycle{' '}
                    {formatDate(data.member.cycleStart)}
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-slate-100">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Paid</div>
                <div className="text-sm font-bold text-ink">{money(data.stats.totalPaid)}</div>
              </div>
              <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-slate-100">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Outstanding</div>
                <div className="text-sm font-bold text-amber-700">{money(data.stats.outstanding)}</div>
              </div>
              <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-slate-100">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Meals (30d)</div>
                <div className="text-sm font-bold text-ink">
                  {data.stats.mealStats.breakfast + data.stats.mealStats.lunch + data.stats.mealStats.dinner}
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => onEdit(data.member)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" icon={KeyRound} onClick={() => onReset(data.member)}>
                Reset password
              </Button>
              <Button
                size="sm"
                variant={data.member.status === 'active' ? 'danger' : 'soft'}
                icon={Power}
                onClick={() => onToggle(data.member)}
              >
                {data.member.status === 'active' ? 'Deactivate' : 'Reactivate'}
              </Button>
            </div>
          </div>

          <div className="px-5 pt-4">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'overview', label: 'Invoices', count: data.invoices.length },
                { value: 'payments', label: 'Payments', count: data.payments.length },
                { value: 'leaves', label: 'Leaves', count: data.leaves.length },
              ]}
            />
          </div>

          <div className="divide-y divide-slate-100 px-5 py-2">
            {tab === 'overview' &&
              (data.invoices.length ? (
                data.invoices.map((inv) => (
                  <div key={inv._id} className="flex items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">{monthLabel(inv.month)}</p>
                      <p className="text-[11px] text-slate-400">
                        {inv.number} · due {formatDate(inv.dueDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-ink">{money(inv.totalAmount)}</p>
                      <Badge status={inv.status} className="mt-0.5" />
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState icon={Wallet} title="No invoices" />
              ))}

            {tab === 'payments' &&
              (data.payments.length ? (
                data.payments.map((p) => (
                  <div key={p._id} className="flex items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {money(p.amount)} · {p.method?.toUpperCase()}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {p.receiptNumber || 'No receipt'} · {formatDate(p.createdAt)}
                      </p>
                    </div>
                    <Badge status={p.status} />
                  </div>
                ))
              ) : (
                <EmptyState icon={Wallet} title="No payments yet" />
              ))}

            {tab === 'leaves' &&
              (data.leaves.length ? (
                data.leaves.map((l) => (
                  <div key={l._id} className="flex items-start justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {formatDate(l.startDate)} → {formatDate(l.endDate)}
                      </p>
                      <p className="line-clamp-2 text-[11px] text-slate-400">{l.reason}</p>
                      {l.adjustmentAmount > 0 && (
                        <p className="mt-0.5 text-[11px] font-semibold text-emerald-600">
                          Billing adjustment {money(l.adjustmentAmount)}
                        </p>
                      )}
                    </div>
                    <Badge status={l.status} />
                  </div>
                ))
              ) : (
                <EmptyState icon={CalendarDays} title="No leave requests" />
              ))}
          </div>
        </div>
      )}
    </Drawer>
  );
}
